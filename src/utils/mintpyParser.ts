import {
  DeformationHotspot,
  EpochSample,
  InfrastructureRiskClass,
  ObservationPoint,
  RegionDataset,
} from '../types/insar';
import { buildInterferogramNetwork } from '../data/regions';

export interface ParsedUploadResult {
  dataset?: RegionDataset;
  h5Metadata?: {
    fileName: string;
    fileSizeMb: number;
    validHdf5Signature: boolean;
    detectedHint: string;
  };
  cfgContent?: string;
  error?: string;
}

const DEFAULT_EPOCHS = [
  '2023-01-15', '2023-04-15', '2023-07-15', '2023-10-15',
  '2024-01-15', '2024-04-15', '2024-07-15', '2024-10-15',
  '2025-01-15', '2025-04-15', '2025-07-15', '2025-10-15',
];

export function classifyInfrastructureRisk(velVerticalMmYr: number): InfrastructureRiskClass {
  if (velVerticalMmYr <= -18) return 'Critical';
  if (velVerticalMmYr <= -5) return 'Moderate';
  return 'Stable';
}

function synthesizeEpochsFromVelocity(
  velVertical: number,
  incidenceDeg: number,
  coherence: number
): EpochSample[] {
  const cosInc = Math.cos((incidenceDeg * Math.PI) / 180);
  const t0 = new Date(DEFAULT_EPOCHS[0]).getTime();
  return DEFAULT_EPOCHS.map((date, i) => {
    const years = (new Date(date).getTime() - t0) / (365.25 * 24 * 3600 * 1000);
    const linearVert = i === 0 ? 0 : velVertical * years;
    const seasonalVert = i === 0 ? 0 : 2.2 * Math.sin(2 * Math.PI * years + 0.9);
    const vert = linearVert + seasonalVert;
    const los = vert * cosInc;
    const linLos = linearVert * cosInc;
    const seasLos = seasonalVert * cosInc;
    const atm = i === 0 ? 0 : Math.sin(i * 1.1) * 3.1;
    return {
      date,
      verticalMm: Number(vert.toFixed(2)),
      losMm: Number(los.toFixed(2)),
      linearTrendLosMm: Number(linLos.toFixed(2)),
      seasonalLosMm: Number(seasLos.toFixed(2)),
      modelFitLosMm: Number((linLos + seasLos).toFixed(2)),
      rawUnwrappedMm: Number((los + atm).toFixed(2)),
      atmosphericDelayMm: Number(atm.toFixed(2)),
      coherence: Number(coherence.toFixed(3)),
      perpendicularBaselineM: Number((Math.sin(i * 0.9) * 85).toFixed(1)),
    };
  });
}

function buildHotspotsFromPoints(
  points: ObservationPoint[],
  regionName: string
): DeformationHotspot[] {
  const sorted = [...points].sort((a, b) => a.velocityVerticalMmYr - b.velocityVerticalMmYr);
  const top = sorted.slice(0, Math.min(2, sorted.length)).filter((p) => p.velocityVerticalMmYr < -5);
  return top.map((p, idx) => ({
    id: `HS-UP-${idx + 1}`,
    name: `${p.district || p.name} Deformation Zone`,
    lat: p.lat,
    lng: p.lng,
    radiusMeters: 2200,
    maxVelocityMmYr: p.velocityVerticalMmYr,
    maxCumulativeMm: p.cumulativeVerticalMm,
    affectedAreaKm2: 15.2,
    priority:
      p.velocityVerticalMmYr <= -50
        ? 'High Priority'
        : p.velocityVerticalMmYr <= -18
          ? 'Elevated'
          : 'Moderate',
    infrastructureRisk: classifyInfrastructureRisk(p.velocityVerticalMmYr),
    geophysicalContext: `Automatically flagged from uploaded dataset (${regionName}) based on peak vertical subsidence velocity (${p.velocityVerticalMmYr.toFixed(1)} mm/yr).`,
    correlatedStationIds: [p.id],
  }));
}

export async function parseUploadedMintPyFile(file: File): Promise<ParsedUploadResult> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const sizeMb = Number((file.size / (1024 * 1024)).toFixed(3));

  if (ext === 'h5' || ext === 'he5' || ext === 'hdf5') {
    const headerBuf = await file.slice(0, 8).arrayBuffer();
    const bytes = new Uint8Array(headerBuf);
    const isHdf5 =
      bytes.length >= 4 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x48 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46;

    return {
      h5Metadata: {
        fileName: file.name,
        fileSizeMb: sizeMb,
        validHdf5Signature: isHdf5,
        detectedHint: isHdf5
          ? 'Valid HDF5 binary signature detected. Connect /backend/mintpy_server.py (h5py + MintPy readfile) to invert full multi-gigabyte HDF5 cubes server-side, or upload an exported MintPy CSV/GeoJSON point table for immediate browser visualization.'
          : 'File has .h5 extension but standard HDF5 magic header was not detected. Verify file integrity or upload CSV/GeoJSON.',
      },
    };
  }

  if (ext === 'cfg' || ext === 'txt') {
    const text = await file.text();
    return { cfgContent: text };
  }

  if (ext === 'geojson' || ext === 'json') {
    try {
      const json = JSON.parse(await file.text()) as {
        type?: string;
        features?: Array<{
          geometry?: { type?: string; coordinates?: [number, number] };
          properties?: Record<string, unknown>;
        }>;
      };

      if (json.type !== 'FeatureCollection' || !Array.isArray(json.features) || json.features.length === 0) {
        return { error: 'GeoJSON must be a FeatureCollection containing at least one Point feature.' };
      }

      const incidenceDeg = 38.0;
      const cosInc = Math.cos((incidenceDeg * Math.PI) / 180);
      const points: ObservationPoint[] = [];

      json.features.forEach((f, idx) => {
        if (f.geometry?.type !== 'Point' || !Array.isArray(f.geometry.coordinates)) return;
        const [lng, lat] = f.geometry.coordinates;
        if (typeof lat !== 'number' || typeof lng !== 'number' || Number.isNaN(lat) || Number.isNaN(lng)) return;
        const props = f.properties || {};
        const velV = Number(props.velocity_mm_yr ?? props.velocityVerticalMmYr ?? props.vel ?? -10);
        const coh = Math.max(0.4, Math.min(1, Number(props.coherence ?? props.temporalCoherence ?? 0.88)));
        const sigma = Number(props.velocity_uncertainty_mm_yr ?? props.sigma ?? 1.4);
        const elevRes = Number(props.elevation_residual_m ?? 2.1);
        const ts = synthesizeEpochsFromVelocity(velV, incidenceDeg, coh);
        const last = ts[ts.length - 1];

        points.push({
          id: String(props.id ?? `UP-${String(idx + 1).padStart(2, '0')}`),
          name: String(props.name ?? `Uploaded Point ${idx + 1}`),
          district: String(props.district ?? 'Uploaded Sector'),
          lat,
          lng,
          landUse: 'Dense Urban',
          velocityVerticalMmYr: Number(velV.toFixed(2)),
          velocityLosMmYr: Number((velV * cosInc).toFixed(2)),
          velocityUncertaintyMmYr: Number(sigma.toFixed(2)),
          elevationResidualM: Number(elevRes.toFixed(2)),
          infrastructureRisk: classifyInfrastructureRisk(velV),
          infrastructureAsset: String(props.asset ?? 'User Uploaded PS Target'),
          primaryMechanism: 'Groundwater Extraction',
          cumulativeVerticalMm: last.verticalMm,
          cumulativeLosMm: last.losMm,
          temporalCoherence: coh,
          elevationM: Number(props.elevation ?? 12),
          seasonalAmplitudeMm: 2.2,
          accelerationMmYr2: 0,
          isReferencePoint: idx === 0,
          timeSeries: ts,
        });
      });

      if (points.length === 0) {
        return { error: 'No valid Point coordinates found in GeoJSON.' };
      }

      const avgLat = points.reduce((a, p) => a + p.lat, 0) / points.length;
      const avgLng = points.reduce((a, p) => a + p.lng, 0) / points.length;
      const cleanName = file.name.replace(/\.[^.]+$/, '');

      return {
        dataset: {
          id: `uploaded-${Date.now()}`,
          name: `${cleanName} (Uploaded)`,
          city: cleanName,
          country: 'User Uploaded GeoJSON',
          provenance: 'uploaded',
          defaultMissionId: 'eos04-c',
          satelliteSource: 'User-Provided InSAR Product (GeoJSON)',
          orbitTrack: 'User Specified',
          incidenceAngleDeg: incidenceDeg,
          wavelengthCm: 5.6,
          center: [Number(avgLat.toFixed(4)), Number(avgLng.toFixed(4))],
          defaultZoom: 11,
          monitoredAreaKm2: Number((points.length * 14.5).toFixed(1)),
          monitoringStart: DEFAULT_EPOCHS[0],
          monitoringEnd: DEFAULT_EPOCHS[DEFAULT_EPOCHS.length - 1],
          epochCount: DEFAULT_EPOCHS.length,
          interferogramCount: 32,
          processingStatus: 'Uploaded & Validated',
          fileName: file.name,
          fileFormat: 'GeoJSON Point Velocity Export',
          fileSizeMb: Math.max(0.01, sizeMb),
          geologicalSummary:
            'User-uploaded geospatial point dataset validated in-browser. Time-series projections derived from uploaded velocity attributes.',
          referencePointId: points[0].id,
          points,
          hotspots: buildHotspotsFromPoints(points, cleanName),
          interferograms: buildInterferogramNetwork(41, 0.88),
        },
      };
    } catch {
      return { error: 'Failed to parse JSON/GeoJSON file. Ensure valid JSON syntax.' };
    }
  }

  if (ext === 'csv') {
    const text = (await file.text()).trim();
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      return { error: 'CSV must include a header row and at least one observation row.' };
    }

    const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
    const idxLat = headers.findIndex((h) => h === 'lat' || h === 'latitude');
    const idxLng = headers.findIndex((h) => h === 'lng' || h === 'lon' || h === 'longitude');
    const idxVel = headers.findIndex((h) => h.includes('vel') || h.includes('rate') || h.includes('disp'));
    const idxId = headers.findIndex((h) => h === 'id' || h === 'station_id' || h === 'point_id');
    const idxName = headers.findIndex((h) => h === 'name' || h === 'label' || h === 'location');
    const idxDist = headers.findIndex((h) => h === 'district' || h === 'zone' || h === 'sector');
    const idxCoh = headers.findIndex((h) => h.includes('coh'));
    const idxSigma = headers.findIndex((h) => h.includes('sigma') || h.includes('uncert'));
    const idxElevRes = headers.findIndex((h) => h.includes('residual'));

    if (idxLat === -1 || idxLng === -1) {
      return { error: 'CSV must include "lat" (or latitude) and "lng" (or lon/longitude) columns.' };
    }

    const incidenceDeg = 38.0;
    const cosInc = Math.cos((incidenceDeg * Math.PI) / 180);
    const points: ObservationPoint[] = [];

    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.trim());
      const lat = Number(cols[idxLat]);
      const lng = Number(cols[idxLng]);
      if (Number.isNaN(lat) || Number.isNaN(lng)) continue;

      const velV = idxVel >= 0 && !Number.isNaN(Number(cols[idxVel])) ? Number(cols[idxVel]) : -12.0;
      const coh =
        idxCoh >= 0 && !Number.isNaN(Number(cols[idxCoh]))
          ? Math.max(0.35, Math.min(1, Number(cols[idxCoh])))
          : 0.9;
      const sigma =
        idxSigma >= 0 && !Number.isNaN(Number(cols[idxSigma])) ? Number(cols[idxSigma]) : 1.5;
      const elevRes =
        idxElevRes >= 0 && !Number.isNaN(Number(cols[idxElevRes])) ? Number(cols[idxElevRes]) : 2.0;
      const ts = synthesizeEpochsFromVelocity(velV, incidenceDeg, coh);
      const last = ts[ts.length - 1];

      points.push({
        id: idxId >= 0 && cols[idxId] ? cols[idxId] : `CSV-${String(i).padStart(2, '0')}`,
        name: idxName >= 0 && cols[idxName] ? cols[idxName] : `Observation Point ${i}`,
        district: idxDist >= 0 && cols[idxDist] ? cols[idxDist] : 'Uploaded Corridor',
        lat,
        lng,
        landUse: 'Dense Urban',
        velocityVerticalMmYr: Number(velV.toFixed(2)),
        velocityLosMmYr: Number((velV * cosInc).toFixed(2)),
        velocityUncertaintyMmYr: Number(sigma.toFixed(2)),
        elevationResidualM: Number(elevRes.toFixed(2)),
        infrastructureRisk: classifyInfrastructureRisk(velV),
        infrastructureAsset: 'User Uploaded PS Target',
        primaryMechanism: 'Groundwater Extraction',
        cumulativeVerticalMm: last.verticalMm,
        cumulativeLosMm: last.losMm,
        temporalCoherence: coh,
        elevationM: 15,
        seasonalAmplitudeMm: 2.2,
        accelerationMmYr2: 0,
        anomalyFlag: velV <= -25 ? 'Accelerating Subsidence' : undefined,
        isReferencePoint: i === 1,
        timeSeries: ts,
      });
    }

    if (points.length === 0) {
      return { error: 'No valid numeric coordinate rows were found in the uploaded CSV.' };
    }

    const avgLat = points.reduce((a, p) => a + p.lat, 0) / points.length;
    const avgLng = points.reduce((a, p) => a + p.lng, 0) / points.length;
    const cleanName = file.name.replace(/\.[^.]+$/, '');

    return {
      dataset: {
        id: `uploaded-${Date.now()}`,
        name: `${cleanName} (Uploaded)`,
        city: cleanName,
        country: 'User Uploaded CSV',
        provenance: 'uploaded',
        defaultMissionId: 'eos04-c',
        satelliteSource: 'User-Provided MintPy CSV Table',
        orbitTrack: 'User Specified',
        incidenceAngleDeg: incidenceDeg,
        wavelengthCm: 5.6,
        center: [Number(avgLat.toFixed(4)), Number(avgLng.toFixed(4))],
        defaultZoom: 11,
        monitoredAreaKm2: Number((points.length * 12.8).toFixed(1)),
        monitoringStart: DEFAULT_EPOCHS[0],
        monitoringEnd: DEFAULT_EPOCHS[DEFAULT_EPOCHS.length - 1],
        epochCount: DEFAULT_EPOCHS.length,
        interferogramCount: 32,
        processingStatus: 'Uploaded & Validated',
        fileName: file.name,
        fileFormat: 'CSV MintPy Point Velocity Table',
        fileSizeMb: Math.max(0.01, sizeMb),
        geologicalSummary:
          'User-uploaded CSV displacement dataset validated client-side. Marked explicitly as Uploaded Dataset across all analytical modules.',
        referencePointId: points[0].id,
        points,
        hotspots: buildHotspotsFromPoints(points, cleanName),
        interferograms: buildInterferogramNetwork(42, 0.9),
      },
    };
  }

  return {
    error: `Unsupported file extension ".${ext}". Please upload .csv, .geojson, .cfg, or .h5 MintPy products.`,
  };
}

export const SAMPLE_UPLOAD_CSV = [
  'id,name,district,lat,lng,velocity_mm_yr,coherence,sigma_mm_yr,elevation_residual_m',
  'DEL-01,Dwarka Sector 14 Aquifer,Dwarka,28.5921,77.0460,-52.4,0.91,1.5,3.2',
  'DEL-02,IGI Airport Terminal 3 Fill,Kapashera,28.5562,77.1000,-38.6,0.93,1.3,2.8',
  'DEL-03,Faridabad Industrial Belt,Faridabad,28.4089,77.3178,-44.1,0.88,1.7,3.9',
  'DEL-04,Gurugram Cyber City Corridor,Gurugram,28.4949,77.0895,-36.2,0.92,1.4,4.4',
  'DEL-05,Yamuna Floodplain East,Mayur Vihar,28.6092,77.2914,-24.8,0.85,1.9,-2.6',
  'DEL-REF,Delhi Ridge Quartzite Ref,Chanakyapuri,28.5994,77.1856,-0.3,0.98,0.5,0.1',
].join('\n');

export function velocityColorHex(velocityMmYr: number): string {
  if (velocityMmYr <= -60) return '#EF4444';
  if (velocityMmYr <= -25) return '#F97316';
  if (velocityMmYr <= -12) return '#F59E0B';
  if (velocityMmYr <= -4) return '#06B6D4';
  if (velocityMmYr <= 3) return '#10B981';
  return '#38BDF8';
}

export function velocitySeverityLabel(velocityMmYr: number): string {
  if (velocityMmYr <= -60) return 'Severe Subsidence';
  if (velocityMmYr <= -25) return 'High Subsidence';
  if (velocityMmYr <= -12) return 'Moderate Subsidence';
  if (velocityMmYr <= -4) return 'Mild Subsidence';
  if (velocityMmYr <= 3) return 'Stable';
  return 'Uplift / Rebound';
}

export function riskClassColor(risk: InfrastructureRiskClass): string {
  if (risk === 'Critical') return 'text-rose-400';
  if (risk === 'Moderate') return 'text-amber-300';
  return 'text-emerald-400';
}
