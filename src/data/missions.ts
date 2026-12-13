import { RegionDataset, SensorMissionId, SensorMissionPreset } from '../types/insar';

export const SENSOR_MISSION_PRESETS: SensorMissionPreset[] = [
  {
    id: 'nisar-l',
    name: 'NISAR (L-Band SweepSAR)',
    shortName: 'NISAR L-Band',
    agency: 'NASA / ISRO',
    band: 'L-Band',
    frequencyGhz: 1.257,
    wavelengthCm: 23.84,
    halfWavelengthFringeCm: 11.92,
    repeatCycleDays: 12,
    swathWidthKm: 240,
    nominalIncidenceDeg: 38.5,
    polarization: 'HH + HV / Dual-Pol',
    coherenceBonus: 0.06,
    mintpyProcessor: 'isce',
    operationalRole:
      'Deep foliage & Himalayan slope penetration; superior temporal coherence over high-gradient deformation bowls without rapid phase aliasing.',
  },
  {
    id: 'nisar-s',
    name: 'NISAR (ISRO S-Band Payload)',
    shortName: 'NISAR S-Band',
    agency: 'ISRO / SAC Ahmedabad',
    band: 'S-Band',
    frequencyGhz: 3.2,
    wavelengthCm: 9.37,
    halfWavelengthFringeCm: 4.68,
    repeatCycleDays: 12,
    swathWidthKm: 240,
    nominalIncidenceDeg: 38.5,
    polarization: 'HH + HV / Compact-Pol',
    coherenceBonus: 0.03,
    mintpyProcessor: 'isce',
    operationalRole:
      'Balanced urban & coastal subsidence sensitivity bridging L-band penetration and C-band millimetric phase precision.',
  },
  {
    id: 'eos04-c',
    name: 'EOS-04 / RISAT-1A (C-Band MRS)',
    shortName: 'EOS-04 / RISAT-1A',
    agency: 'ISRO / NRSC Hyderabad',
    band: 'C-Band',
    frequencyGhz: 5.35,
    wavelengthCm: 5.6,
    halfWavelengthFringeCm: 2.8,
    repeatCycleDays: 17,
    swathWidthKm: 115,
    nominalIncidenceDeg: 36.2,
    polarization: 'HH + HV / Hybrid Circular',
    coherenceBonus: 0.0,
    mintpyProcessor: 'isce',
    operationalRole:
      'ISRO operational C-band all-weather radar for high-resolution urban infrastructure, metro corridor, and coastal monitoring.',
  },
  {
    id: 'eos05-geo',
    name: 'EOS-05 / GISAT-1A (GEO Rapid Imaging, Sept 2026)',
    shortName: 'EOS-05 (GEO)',
    agency: 'ISRO / SAC & NRSC',
    band: 'GEO-EO/SAR',
    frequencyGhz: 5.35,
    wavelengthCm: 5.6,
    halfWavelengthFringeCm: 2.8,
    repeatCycleDays: 0.04,
    swathWidthKm: 650,
    nominalIncidenceDeg: 34.5,
    polarization: 'GEO Multispectral + NISAR Cue',
    coherenceBonus: 0.04,
    mintpyProcessor: 'isce',
    operationalRole:
      'Geosynchronous Continuous Imaging Satellite (launched Sept 2026) delivering sub-daily 30-min disaster, Himalayan slope crack & flood trigger alerts fused with MintPy InSAR.',
    rapidAlertCadence: 'Sub-daily · 30 min GEO revisit',
  },
  {
    id: 'sentinel1-c',
    name: 'Sentinel-1A/B (IW SLC C-Band)',
    shortName: 'Sentinel-1 IW',
    agency: 'ESA Copernicus',
    band: 'C-Band',
    frequencyGhz: 5.405,
    wavelengthCm: 5.55,
    halfWavelengthFringeCm: 2.77,
    repeatCycleDays: 12,
    swathWidthKm: 250,
    nominalIncidenceDeg: 38.0,
    polarization: 'VV + VH',
    coherenceBonus: 0.0,
    mintpyProcessor: 'hyp3',
    operationalRole:
      'Global free-archive baseline C-band interferometry via ASF HyP3 / ARIA for long-term SBAS and PS-InSAR time-series.',
  },
];

export function getMissionById(id: SensorMissionId): SensorMissionPreset {
  return SENSOR_MISSION_PRESETS.find((m) => m.id === id) ?? SENSOR_MISSION_PRESETS[0];
}

/**
 * Projects a region dataset cleanly onto the selected SAR sensor geometry
 * (updating incidence angle cos(theta) LOS projection, wavelength, and band-dependent
 * coherence retention without altering underlying vertical physical ground motion).
 */
export function applyMissionGeometryToRegion(
  region: RegionDataset,
  mission: SensorMissionPreset
): RegionDataset {
  const cosInc = Math.cos((mission.nominalIncidenceDeg * Math.PI) / 180);
  // L-band/S-band exhibit slightly higher phase stability in vegetated terrain
  const uncertScale = mission.band === 'L-Band' ? 1.15 : mission.band === 'S-Band' ? 1.05 : 1.0;

  const projectedPoints = region.points.map((pt) => {
    const cohAdjust =
      pt.landUse === 'Himalayan Slope' || pt.landUse === 'Coastal Fill'
        ? mission.coherenceBonus
        : mission.coherenceBonus * 0.4;
    const adjustedCoh = Number(
      Math.max(0.45, Math.min(0.99, pt.temporalCoherence + cohAdjust)).toFixed(3)
    );
    const velLos = Number((pt.velocityVerticalMmYr * cosInc).toFixed(2));
    const cumLos = Number((pt.cumulativeVerticalMm * cosInc).toFixed(2));
    const sigma = Number((pt.velocityUncertaintyMmYr * uncertScale).toFixed(2));

    const ts = pt.timeSeries.map((ep) => {
      const los = Number((ep.verticalMm * cosInc).toFixed(2));
      const linLos = Number((ep.linearTrendLosMm * (cosInc / Math.cos((region.incidenceAngleDeg * Math.PI) / 180))).toFixed(2));
      const seasLos = Number((ep.seasonalLosMm * (cosInc / Math.cos((region.incidenceAngleDeg * Math.PI) / 180))).toFixed(2));
      const fitLos = Number((linLos + seasLos).toFixed(2));
      return {
        ...ep,
        losMm: los,
        linearTrendLosMm: linLos,
        seasonalLosMm: seasLos,
        modelFitLosMm: fitLos,
        rawUnwrappedMm: Number((los + ep.atmosphericDelayMm).toFixed(2)),
        coherence: Number(Math.max(0.4, Math.min(0.99, ep.coherence + cohAdjust)).toFixed(3)),
      };
    });

    return {
      ...pt,
      velocityLosMmYr: velLos,
      cumulativeLosMm: cumLos,
      velocityUncertaintyMmYr: sigma,
      temporalCoherence: adjustedCoh,
      timeSeries: ts,
    };
  });

  const projectedIfgrams = region.interferograms.map((pair) => ({
    ...pair,
    meanCoherence: Number(
      Math.max(0.35, Math.min(0.98, pair.meanCoherence + mission.coherenceBonus * 0.7)).toFixed(3)
    ),
  }));

  return {
    ...region,
    satelliteSource: `${mission.name} (${mission.band}, λ = ${mission.wavelengthCm} cm)`,
    incidenceAngleDeg: mission.nominalIncidenceDeg,
    wavelengthCm: mission.wavelengthCm,
    points: projectedPoints,
    interferograms: projectedIfgrams,
  };
}
