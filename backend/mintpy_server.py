"""
GEOINSIGHT AI — Production-Ready Python FastAPI + MintPy Integration Backend
============================================================================
Connect this service by setting MINTPY_BACKEND_URL=http://localhost:8000 in
the Express server environment.

Requirements:
    pip install -r requirements.txt
    conda install -c conda-forge mintpy gdal rasterio geopandas pyaps3

Run:
    uvicorn mintpy_server:app --host 0.0.0.0 --port 8000
"""

from __future__ import annotations

import os
import subprocess
import tempfile
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

try:
    import mintpy
    from mintpy.utils import readfile
    MINTPY_INSTALLED = True
    MINTPY_VERSION = getattr(mintpy, "__version__", "installed")
except ImportError:
    MINTPY_INSTALLED = False
    MINTPY_VERSION = None

try:
    import numpy as np
    import geopandas as gpd
    import rasterio
    GEOSPATIAL_STACK_READY = True
except ImportError:
    GEOSPATIAL_STACK_READY = False


app = FastAPI(
    title="GEOINSIGHT AI — MintPy Processing Backend",
    version="1.0.0",
    description="FastAPI orchestration layer for MintPy SBAS InSAR time-series processing.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class MintPyRunRequest(BaseModel):
    regionId: str
    regionName: str
    workDir: Optional[str] = None
    referencePoint: dict
    troposphericMethod: str = "pyaps_ERA5"
    inversionWeight: str = "var"
    unwrapCorrection: str = "bridging+phase_closure"
    coherenceThreshold: float = 0.70
    deramp: str = "linear"
    topographicResidual: bool = True


@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "mintpy_installed": MINTPY_INSTALLED,
        "mintpy_version": MINTPY_VERSION,
        "geospatial_stack_ready": GEOSPATIAL_STACK_READY,
    }


@app.post("/api/v1/mintpy/process")
def run_mintpy_pipeline(req: MintPyRunRequest):
    """
    Generates smallbaselineApp.cfg and invokes MintPy's smallbaselineApp.py
    when a valid working directory and MintPy environment are available.
    """
    if not MINTPY_INSTALLED:
        raise HTTPException(
            status_code=503,
            detail="MintPy is not installed in this Python environment.",
        )

    work_dir = Path(req.workDir or tempfile.mkdtemp(prefix="geoinsight_mintpy_"))
    work_dir.mkdir(parents=True, exist_ok=True)
    cfg_path = work_dir / "smallbaselineApp.cfg"

    ref_lat = req.referencePoint.get("lat", 0.0)
    ref_lng = req.referencePoint.get("lng", 0.0)

    cfg_lines = [
        "mintpy.load.processor                 = hyp3",
        "mintpy.network.coherenceBased         = yes",
        f"mintpy.network.minCoherence           = {req.coherenceThreshold:.2f}",
        f"mintpy.reference.lalo                 = {ref_lat:.4f}, {ref_lng:.4f}",
        f"mintpy.unwrapError.method             = {req.unwrapCorrection}",
        f"mintpy.networkInversion.weightFunc    = {req.inversionWeight}",
        f"mintpy.networkInversion.minTempCoh    = {req.coherenceThreshold:.2f}",
        f"mintpy.troposphericDelay.method       = {req.troposphericMethod}",
        f"mintpy.deramp                         = {req.deramp}",
        f"mintpy.topographicResidual            = {'yes' if req.topographicResidual else 'no'}",
        "mintpy.velocity.startDate             = auto",
        "mintpy.velocity.endDate               = auto",
    ]
    cfg_text = "\n".join(cfg_lines)
    cfg_path.write_text(cfg_text, encoding="utf-8")

    # Execute MintPy smallbaselineApp.py in the configured working directory
    proc = subprocess.run(
        ["smallbaselineApp.py", str(cfg_path)],
        cwd=str(work_dir),
        capture_output=True,
        text=True,
        timeout=600,
    )

    if proc.returncode != 0:
        raise HTTPException(status_code=500, detail=proc.stderr[-1500:])

    return {
        "runId": f"MINTPY-{os.getpid()}",
        "cfgText": cfg_text,
        "logs": proc.stdout.splitlines()[-40:],
        "workDir": str(work_dir),
    }


@app.post("/api/v1/mintpy/inspect-h5")
async def inspect_hdf5_product(file: UploadFile = File(...)):
    """Reads metadata and velocity summary statistics from a MintPy HDF5 product."""
    if not MINTPY_INSTALLED or not GEOSPATIAL_STACK_READY:
        raise HTTPException(
            status_code=503,
            detail="MintPy and NumPy/GDAL/Rasterio are required to inspect HDF5 products.",
        )

    suffix = Path(file.filename or "product.h5").suffix or ".h5"
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        tmp.write(await file.read())
        tmp_path = tmp.name

    try:
        data, atr = readfile.read(tmp_path)
        valid = data[np.isfinite(data)]
        return {
            "filename": file.filename,
            "shape": list(data.shape),
            "attributes": {k: str(v) for k, v in list(atr.items())[:25]},
            "min": float(np.min(valid)) if valid.size else None,
            "max": float(np.max(valid)) if valid.size else None,
            "mean": float(np.mean(valid)) if valid.size else None,
            "std": float(np.std(valid)) if valid.size else None,
        }
    finally:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)
