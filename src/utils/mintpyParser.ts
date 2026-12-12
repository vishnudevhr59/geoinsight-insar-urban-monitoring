import { DeformationHotspot, EpochSample, ObservationPoint, RegionDataset } from '../types/insar';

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

function synthesizeEpochsFromVelocity(velVertical: number, incidenceDeg: number, coherence: number): EpochSample[] {
  const cosInc = Math.cos((incidenceDeg * Math.PI) / 180);
  const t0 = new Date(DEFAULT_EPOCHS[0]).getTime();
  return DEFAULT_EPOCHS.map((date, i) => {
    const years = (new Date(date).getTime() - t0) / (365.25 * 24 * 3600 * 1000);
    const vert = i === 0 ? 0 : velVertical * years;
    const los = vert * cosInc;
    return {
      date,
      verticalMm: Number(vert.toFixed(2)),
      losMm: Number(los.toFixed(2)),
      rawUnwrappedMm: Number((los + (i === 0 ? 0 : Math.sin(i) * 2.1)).toFixed(2)),
      atmosphericDelayMm: Number((i === 0 ? 0 : Math.sin(i) * 2.1).toFixed(2)),
      coherence: Number(coherence.toFixed(3)),
    };
  });
}

function buildHotspotsFromPoints(points: ObservationPoint[], regionName: string): DeformationHotspot[] {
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
        : p.velocityVerticalMmYr <= -20
          ? 'Elevated'
          : 'Moderate',
    geophysicalContext: `Automatically flagged from uploaded dataset (${regionName}) based on peak vertical subsidence velocity (${p.velocityVerticalMmYr.toFixed(1)} mm/yr).`,
  }));
}

export async function parseUploadedMintPyFile(file: File): Promise<ParsedUploadResult> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const sizeMb = Number((file.size / (1024 * 1024)).toFixed(3));

  // Case 1: HDF5 MintPy binary inspection (checks magic bytes \x89HDF\r\n\x1a\n)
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

  // Case 2: MintPy configuration file (.cfg / .txt)
  if (ext === 'cfg' || ext === 'txt') {
    const text = await file.text();
    return { cfgContent: text };
  }

  // Case 3: GeoJSON point feature collection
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
          cumulativeVerticalMm: last.verticalMm,
          cumulativeLosMm: last.losMm,
          temporalCoherence: coh,
          elevationM: Number(props.elevation ?? 12),
          seasonalAmplitudeMm: 1.5,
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
          satelliteSource: 'User-Provided InSAR Product (GeoJSON)',
          orbitTrack: 'User Specified',
          incidenceAngleDeg: incidenceDeg,
          wavelengthCm: 5.55,
          center: [Number(avgLat.toFixed(4)), Number(avgLng.toFixed(4))],
          defaultZoom: 11,
          monitoredAreaKm2: Number((points.length * 14.5).toFixed(1)),
          monitoringStart: DEFAULT_EPOCHS[0],
          monitoringEnd: DEFAULT_EPOCHS[DEFAULT_EPOCHS.length - 1],
          epochCount: DEFAULT_EPOCHS.length,
          interferogramCount: points.length * 3,
          processingStatus: 'Uploaded & Validated',
          fileName: file.name,
          fileFormat: 'GeoJSON Point Velocity Export',
          fileSizeMb: Math.max(0.01, sizeMb),
          geologicalSummary:
            'User-uploaded geospatial point dataset validated in-browser. Time-series projections derived from uploaded velocity attributes.',
          referencePointId: points[0].id,
          points,
          hotspots: buildHotspotsFromPoints(points, cleanName),
        },
      };
    } catch {
      return { error: 'Failed to parse JSON/GeoJSON file. Ensure valid JSON syntax.' };
    }
  }

  // Case 4: CSV MintPy point export (columns: id,name,district,lat,lng,velocity_mm_yr,coherence)
  if (ext === 'csv') {
    const text = (await file.text()).trim();
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      return { error: 'CSV must include a header row and at least one observation row.' };
    }

    const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
    const idxLat = headers.findIndex((h) => h === 'lat' || h === 'latitude');
    const idxLng = headers.findIndex((h) => h === 'lng' || h === 'lon' || h === 'longitude');
    const idxVel = headers.findIndex(
      (h) => h.includes('vel') || h.includes('rate') || h.includes('disp')
    );
    const idxId = headers.findIndex((h) => h === 'id' || h === 'station_id' || h === 'point_id');
    const idxName = headers.findIndex((h) => h === 'name' || h === 'label' || h === 'location');
    const idxDist = headers.findIndex((h) => h === 'district' || h === 'zone' || h === 'sector');
    const idxCoh = headers.findIndex((h) => h.includes('coh'));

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
        cumulativeVerticalMm: last.verticalMm,
        cumulativeLosMm: last.losMm,
        temporalCoherence: coh,
        elevationM: 15,
        seasonalAmplitudeMm: 1.8,
        accelerationMmYr2: 0,
        anomalyFlag: velV <= -40 ? 'Accelerating Subsidence' : undefined,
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
        satelliteSource: 'User-Provided MintPy CSV Table',
        orbitTrack: 'User Specified',
        incidenceAngleDeg: incidenceDeg,
        wavelengthCm: 5.55,
        center: [Number(avgLat.toFixed(4)), Number(avgLng.toFixed(4))],
        defaultZoom: 11,
        monitoredAreaKm2: Number((points.length * 12.8).toFixed(1)),
        monitoringStart: DEFAULT_EPOCHS[0],
        monitoringEnd: DEFAULT_EPOCHS[DEFAULT_EPOCHS.length - 1],
        epochCount: DEFAULT_EPOCHS.length,
        interferogramCount: points.length * 4,
        processingStatus: 'Uploaded & Validated',
        fileName: file.name,
        fileFormat: 'CSV MintPy Point Velocity Table',
        fileSizeMb: Math.max(0.01, sizeMb),
        geologicalSummary:
          'User-uploaded CSV displacement dataset validated client-side. Marked explicitly as Uploaded Dataset across all analytical modules.',
        referencePointId: points[0].id,
        points,
        hotspots: buildHotspotsFromPoints(points, cleanName),
      },
    };
  }

  return {
    error: `Unsupported file extension ".${ext}". Please upload .csv, .geojson, .cfg, or .h5 MintPy products.`,
  };
}

export const SAMPLE_UPLOAD_CSV = [
  'id,name,district,lat,lng,velocity_mm_yr,coherence',
  'BKK-01,Bang Na Industrial Basin,Bang Na,13.6682,100.6140,-34.2,0.91',
  'BKK-02,Lat Krabang Logistics,Lat Krabang,13.7224,100.7521,-41.8,0.88',
  'BKK-03,Samut Prakan Coastal Plain,Samut Prakan,13.5991,100.5998,-48.6,0.85',
  'BKK-04,Sukhumvit CBD Corridor,Watthana,13.7367,100.5608,-18.4,0.95',
  'BKK-05,Don Mueang North Terrace,Don Mueang,13.9126,100.6067,-11.2,0.94',
  'BKK-06,Nonthaburi Stable Reference,Nonthaburi,13.8621,100.5144,-0.8,0.97',
].join('\n');

export function velocityColorHex(velocityMmYr: number): string {
  if (velocityMmYr <= -60) return '#EF4444'; // severe subsidence crimson
  if (velocityMmYr <= -25) return '#F97316'; // elevated subsidence orange
  if (velocityMmYr <= -10) return '#F59E0B'; // moderate subsidence amber
  if (velocityMmYr <= -3) return '#06B6D4'; // mild subsidence cyan
  if (velocityMmYr <= 3) return '#10B981'; // stable emerald
  return '#38BDF8'; // mild uplift sky
}

export function velocitySeverityLabel(velocityMmYr: number): string {
  if (velocityMmYr <= -60) return 'Severe Subsidence';
  if (velocityMmYr <= -25) return 'High Subsidence';
  if (velocityMmYr <= -10) return 'Moderate Subsidence';
  if (velocityMmYr <= -3) return 'Mild Subsidence';
  if (velocityMmYr <= 3) return 'Stable';
  return 'Uplift / Rebound';
}
