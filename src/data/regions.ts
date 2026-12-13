import {
  EpochSample,
  InfrastructureRiskClass,
  InterferogramPair,
  ObservationPoint,
  RegionDataset,
  WorkflowStage,
} from '../types/insar';

export const ASSET_IMAGES = {
  satelliteBackdrop: '/src/assets/images/satellite_urban_backdrop_1797050774040.jpg',
  sarSensor: '/src/assets/images/insar_sar_orbital_sensor_1797050774404.jpg',
  interferogram: '/src/assets/images/mintpy_interferogram_preview_1797050774174.jpg',
};

// Deterministic pseudo-random generator for reproducible geophysical curves
function seededNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

export const EPOCH_DATES: string[] = [
  '2022-02-14', '2022-04-15', '2022-06-14', '2022-08-13', '2022-10-12', '2022-12-11',
  '2023-02-09', '2023-04-10', '2023-06-09', '2023-08-08', '2023-10-07', '2023-12-06',
  '2024-02-04', '2024-04-04', '2024-06-03', '2024-08-02', '2024-10-01', '2024-11-30',
  '2025-01-29', '2025-03-30', '2025-05-29', '2025-07-28', '2025-09-26', '2025-11-25',
];

function computeEpochBaselines(regionSalt: number): number[] {
  return EPOCH_DATES.map((_, idx) => {
    if (idx === 0) return 0;
    const raw =
      Math.sin(idx * 0.72 + regionSalt * 1.4) * 95 +
      seededNoise(regionSalt * 83 + idx * 17) * 48;
    return Number(raw.toFixed(1));
  });
}

export function buildInterferogramNetwork(
  regionSalt: number,
  baseCoherence: number
): InterferogramPair[] {
  const bperps = computeEpochBaselines(regionSalt);
  const pairs: InterferogramPair[] = [];
  let count = 1;

  for (let i = 0; i < EPOCH_DATES.length; i++) {
    // Connect each epoch to nearest 1, 2, and 3 sequential acquisitions (classic SBAS redundant chain)
    for (let step = 1; step <= 3; step++) {
      const j = i + step;
      if (j >= EPOCH_DATES.length) continue;
      // Skip a subset of step-3 long pairs to keep realistic network topology
      if (step === 3 && (i + regionSalt) % 2 === 1) continue;

      const t1 = new Date(EPOCH_DATES[i]).getTime();
      const t2 = new Date(EPOCH_DATES[j]).getTime();
      const dtDays = Math.round((t2 - t1) / (24 * 3600 * 1000));
      const dBperp = Math.abs(bperps[j] - bperps[i]);

      // Exponential temporal + spatial baseline decorrelation model
      const temporalDecorr = Math.exp(-dtDays / 420);
      const spatialDecorr = Math.max(0.45, 1 - dBperp / 420);
      const monsoonDip =
        EPOCH_DATES[j].slice(5, 7) === '08' || EPOCH_DATES[j].slice(5, 7) === '07' ? -0.06 : 0;
      const coh = Math.max(
        0.38,
        Math.min(
          0.97,
          baseCoherence * temporalDecorr * spatialDecorr +
            monsoonDip +
            seededNoise(regionSalt * 53 + count * 11) * 0.045
        )
      );

      pairs.push({
        id: `IFG-${String(count).padStart(3, '0')}`,
        date1: EPOCH_DATES[i],
        date2: EPOCH_DATES[j],
        idx1: i,
        idx2: j,
        bperp1M: bperps[i],
        bperp2M: bperps[j],
        deltaBperpM: Number(dBperp.toFixed(1)),
        temporalBaselineDays: dtDays,
        meanCoherence: Number(coh.toFixed(3)),
        networkAccepted: coh >= 0.55 && dBperp <= 195,
      });
      count++;
    }
  }
  return pairs;
}

function buildTimeSeries(
  seedOffset: number,
  velocityVerticalMmYr: number,
  incidenceAngleDeg: number,
  seasonalAmplitudeMm: number,
  accelerationMmYr2: number,
  baseCoherence: number,
  bperps: number[]
): EpochSample[] {
  const cosInc = Math.cos((incidenceAngleDeg * Math.PI) / 180);
  const startTime = new Date(EPOCH_DATES[0]).getTime();
  const phaseShift = 0.85 + (seedOffset % 5) * 0.12; // Indian monsoon wet/dry aquifer cycle

  return EPOCH_DATES.map((date, idx) => {
    const years = (new Date(date).getTime() - startTime) / (365.25 * 24 * 3600 * 1000);
    const linearVertical = idx === 0 ? 0 : velocityVerticalMmYr * years;
    const seasonalVertical =
      idx === 0 ? 0 : seasonalAmplitudeMm * Math.sin(2 * Math.PI * years + phaseShift);
    const accelTerm = idx === 0 ? 0 : 0.5 * accelerationMmYr2 * years * years;
    const noise = idx === 0 ? 0 : seededNoise(seedOffset * 37 + idx * 13) * 1.45;

    const vertical = linearVertical + accelTerm + seasonalVertical + noise;
    const los = vertical * cosInc;
    const linearLos = linearVertical * cosInc;
    const seasonalLos = seasonalVertical * cosInc;
    const modelFitLos = (linearVertical + seasonalVertical) * cosInc;

    // Monsoon tropospheric water-vapor APS signal (up to +-9 mm before PyAPS ERA5 removal)
    const atmDelay =
      idx === 0
        ? 0
        : Math.sin(2 * Math.PI * years + 1.3) * 6.4 + seededNoise(seedOffset * 19 + idx * 7) * 3.1;
    const rawUnwrapped = los + atmDelay;
    const coh = Math.max(
      0.44,
      Math.min(0.99, baseCoherence - years * 0.014 + seededNoise(seedOffset * 11 + idx) * 0.025)
    );

    return {
      date,
      losMm: Number(los.toFixed(2)),
      verticalMm: Number(vertical.toFixed(2)),
      linearTrendLosMm: Number(linearLos.toFixed(2)),
      seasonalLosMm: Number(seasonalLos.toFixed(2)),
      modelFitLosMm: Number(modelFitLos.toFixed(2)),
      rawUnwrappedMm: Number(rawUnwrapped.toFixed(2)),
      atmosphericDelayMm: Number(atmDelay.toFixed(2)),
      coherence: Number(coh.toFixed(3)),
      perpendicularBaselineM: bperps[idx] ?? 0,
    };
  });
}

interface StationSeed {
  id: string;
  name: string;
  district: string;
  lat: number;
  lng: number;
  landUse: ObservationPoint['landUse'];
  velV: number;
  sigma: number;
  elevResidual: number;
  risk: InfrastructureRiskClass;
  asset: string;
  mechanism: ObservationPoint['primaryMechanism'];
  coh: number;
  elev: number;
  seasonal: number;
  accel: number;
  anomalyFlag?: ObservationPoint['anomalyFlag'];
  isRef?: boolean;
}

function createPoints(
  seeds: StationSeed[],
  incidenceAngleDeg: number,
  regionSalt: number
): ObservationPoint[] {
  const cosInc = Math.cos((incidenceAngleDeg * Math.PI) / 180);
  const bperps = computeEpochBaselines(regionSalt);

  return seeds.map((s, idx) => {
    const ts = buildTimeSeries(
      regionSalt * 100 + idx + 1,
      s.velV,
      incidenceAngleDeg,
      s.seasonal,
      s.accel,
      s.coh,
      bperps
    );
    const last = ts[ts.length - 1];
    const velLos = Number((s.velV * cosInc).toFixed(2));
    return {
      id: s.id,
      name: s.name,
      district: s.district,
      lat: s.lat,
      lng: s.lng,
      landUse: s.landUse,
      velocityVerticalMmYr: Number(s.velV.toFixed(2)),
      velocityLosMmYr: velLos,
      velocityUncertaintyMmYr: s.sigma,
      elevationResidualM: s.elevResidual,
      infrastructureRisk: s.risk,
      infrastructureAsset: s.asset,
      primaryMechanism: s.mechanism,
      cumulativeVerticalMm: last.verticalMm,
      cumulativeLosMm: last.losMm,
      temporalCoherence: s.coh,
      elevationM: s.elev,
      seasonalAmplitudeMm: s.seasonal,
      accelerationMmYr2: s.accel,
      anomalyFlag: s.anomalyFlag,
      isReferencePoint: s.isRef,
      timeSeries: ts,
    };
  });
}

// 1. BENGALURU: Namma Metro Tunneling & Bellandur / Whitefield Aquifer Depletion
const BENGALURU_SEEDS: StationSeed[] = [
  { id: 'BLR-01', name: 'Bellandur Lake Valley Floor', district: 'Bellandur', lat: 12.9312, lng: 77.6742, landUse: 'Dense Urban', velV: -26.8, sigma: 1.4, elevResidual: 3.2, risk: 'Critical', asset: 'Outer Ring Road & Bellandur High-Rise Belt', mechanism: 'Groundwater Extraction', coh: 0.89, elev: 882, seasonal: 7.4, accel: -1.6, anomalyFlag: 'Accelerating Subsidence' },
  { id: 'BLR-02', name: 'Whitefield ITPL Borewell Cluster', district: 'Whitefield', lat: 12.9854, lng: 77.7364, landUse: 'Industrial', velV: -29.4, sigma: 1.5, elevResidual: 4.1, risk: 'Critical', asset: 'ITPL Tech Corridor & Purple Line Viaduct', mechanism: 'Groundwater Extraction', coh: 0.91, elev: 894, seasonal: 8.2, accel: -1.8, anomalyFlag: 'Accelerating Subsidence' },
  { id: 'BLR-03', name: 'Varthur Tank Alluvial Margin', district: 'Varthur', lat: 12.9408, lng: 77.7462, landUse: 'Residential', velV: -22.5, sigma: 1.7, elevResidual: -2.8, risk: 'Critical', asset: 'Varthur Arterial Bridge & Residential Enclave', mechanism: 'Groundwater Extraction', coh: 0.84, elev: 876, seasonal: 6.9, accel: -1.2 },
  { id: 'BLR-04', name: 'Shivajinagar–MG Road TBM Shaft', district: 'Central CBD', lat: 12.9818, lng: 77.6042, landUse: 'Transit Corridor', velV: -18.6, sigma: 1.1, elevResidual: 5.4, risk: 'Critical', asset: 'Namma Metro Pink Line Underground Tunnel', mechanism: 'Urban Construction & Tunneling Load', coh: 0.95, elev: 916, seasonal: 2.6, accel: -1.5, anomalyFlag: 'Differential Gradient' },
  { id: 'BLR-05', name: 'Dairy Circle–Lakkasandra Portal', district: 'South-Central', lat: 12.9384, lng: 77.6015, landUse: 'Transit Corridor', velV: -15.9, sigma: 1.2, elevResidual: 2.9, risk: 'Moderate', asset: 'Namma Metro Phase 2 Underground Alignment', mechanism: 'Urban Construction & Tunneling Load', coh: 0.94, elev: 908, seasonal: 2.8, accel: -1.1, anomalyFlag: 'Differential Gradient' },
  { id: 'BLR-06', name: 'Marathahalli ORR Tech Spine', district: 'Mahadevapura', lat: 12.9591, lng: 77.6974, landUse: 'Dense Urban', velV: -21.2, sigma: 1.3, elevResidual: 3.7, risk: 'Critical', asset: 'Outer Ring Road Blue Line Metro Piers', mechanism: 'Groundwater Extraction', coh: 0.92, elev: 889, seasonal: 6.5, accel: -0.9 },
  { id: 'BLR-07', name: 'Silk Board Multi-Level Interchange', district: 'BTM / HSR', lat: 12.9177, lng: 77.6238, landUse: 'Transit Corridor', velV: -14.8, sigma: 1.3, elevResidual: 4.6, risk: 'Moderate', asset: 'Silk Board Yellow/Blue Line Flyover Stack', mechanism: 'Urban Construction & Tunneling Load', coh: 0.93, elev: 896, seasonal: 4.1, accel: -0.6 },
  { id: 'BLR-08', name: 'Nagawara–Tannery Road Bore', district: 'Nagawara', lat: 13.0358, lng: 77.6204, landUse: 'Transit Corridor', velV: -13.4, sigma: 1.4, elevResidual: 2.1, risk: 'Moderate', asset: 'Pink Line North Underground Station Box', mechanism: 'Urban Construction & Tunneling Load', coh: 0.9, elev: 904, seasonal: 3.5, accel: -0.7 },
  { id: 'BLR-09', name: 'Sarjapur Road Aquifer Trough', district: 'Sarjapur', lat: 12.9086, lng: 77.6852, landUse: 'Residential', velV: -19.1, sigma: 1.6, elevResidual: -1.9, risk: 'Moderate', asset: 'High-Density Residential Aquifer Zone', mechanism: 'Groundwater Extraction', coh: 0.87, elev: 886, seasonal: 7.1, accel: -0.8 },
  { id: 'BLR-10', name: 'Electronic City Phase 1 Core', district: 'Anekal', lat: 12.8452, lng: 77.6602, landUse: 'Industrial', velV: -12.6, sigma: 1.3, elevResidual: 2.4, risk: 'Moderate', asset: 'Hosur Elevated Expressway & SEZ Campuses', mechanism: 'Groundwater Extraction', coh: 0.92, elev: 902, seasonal: 5.2, accel: -0.4 },
  { id: 'BLR-11', name: 'Hebbal Lake Embankment', district: 'Hebbal', lat: 13.0442, lng: 77.5912, landUse: 'Transit Corridor', velV: -10.8, sigma: 1.5, elevResidual: 1.8, risk: 'Moderate', asset: 'NH-44 Airport Expressway & Hebbal Flyover', mechanism: 'Urban Construction & Tunneling Load', coh: 0.88, elev: 901, seasonal: 4.4, accel: -0.3 },
  { id: 'BLR-12', name: 'Peenya Industrial Estate', district: 'Peenya', lat: 13.0285, lng: 77.5197, landUse: 'Industrial', velV: -8.4, sigma: 1.2, elevResidual: 1.5, risk: 'Moderate', asset: 'Peenya Manufacturing Hub & Green Line', mechanism: 'Groundwater Extraction', coh: 0.94, elev: 912, seasonal: 3.8, accel: -0.1 },
  { id: 'BLR-13', name: 'KR Puram Cable-Stayed Span', district: 'KR Puram', lat: 13.0012, lng: 77.6762, landUse: 'Transit Corridor', velV: -11.5, sigma: 1.3, elevResidual: 3.9, risk: 'Moderate', asset: 'KR Puram Rail-Road Interchange', mechanism: 'Urban Construction & Tunneling Load', coh: 0.91, elev: 897, seasonal: 3.9, accel: -0.3 },
  { id: 'BLR-14', name: 'Yelahanka North Terrace', district: 'Yelahanka', lat: 13.1007, lng: 77.5963, landUse: 'Residential', velV: -3.2, sigma: 1.1, elevResidual: 0.9, risk: 'Stable', asset: 'Yelahanka Suburban Rail Corridor', mechanism: 'Groundwater Extraction', coh: 0.95, elev: 924, seasonal: 2.2, accel: 0.1 },
  { id: 'BLR-15', name: 'Hesaraghatta Tank Margin', district: 'Northwest', lat: 13.1382, lng: 77.4912, landUse: 'Coastal Fill', velV: -6.7, sigma: 2.3, elevResidual: -3.5, risk: 'Moderate', asset: 'Lakebed Agricultural Fringe', mechanism: 'Groundwater Extraction', coh: 0.66, elev: 889, seasonal: 6.2, accel: -0.2, anomalyFlag: 'Low Coherence Warning' },
  { id: 'BLR-REF', name: 'Lalbagh Peninsular Gneiss Ref', district: 'Basavanagudi', lat: 12.9507, lng: 77.5848, landUse: 'Historic Core', velV: -0.3, sigma: 0.6, elevResidual: 0.2, risk: 'Stable', asset: 'Archean Peninsular Gneiss Outcrop (GNSS Ref)', mechanism: 'Stable Bedrock Reference', coh: 0.98, elev: 928, seasonal: 0.7, accel: 0.0, isRef: true },
];

// 2. JOSHIMATH: Himalayan Slope Instability & Main Central Thrust Zone (IIRS-ISRO 9-Ward Profile)
const JOSHIMATH_SEEDS: StationSeed[] = [
  { id: 'JSM-01', name: 'Pekamarwadi Ward Active Creep', district: 'Pekamarwadi', lat: 30.5582, lng: 79.5624, landUse: 'Himalayan Slope', velV: -68.5, sigma: 1.6, elevResidual: 5.4, risk: 'Critical', asset: 'Pekamarwadi Ward Residential Terrace (-53.6 mm/yr LOS)', mechanism: 'Himalayan Slope & Thrust Fault', coh: 0.87, elev: 1938, seasonal: 8.6, accel: -4.4, anomalyFlag: 'Accelerating Subsidence' },
  { id: 'JSM-02', name: 'Marwari JP Colony Seepage Toe', district: 'Marwari', lat: 30.5618, lng: 79.5664, landUse: 'Himalayan Slope', velV: -112.4, sigma: 2.2, elevResidual: 7.1, risk: 'Critical', asset: 'Marwari Subsurface Aquifer Outburst Zone', mechanism: 'Himalayan Slope & Thrust Fault', coh: 0.82, elev: 1780, seasonal: 11.4, accel: -6.2, anomalyFlag: 'Accelerating Subsidence' },
  { id: 'JSM-03', name: 'Gandhinagar Lower Bench', district: 'Gandhinagar', lat: 30.5546, lng: 79.5655, landUse: 'Dense Urban', velV: -58.4, sigma: 1.7, elevResidual: 4.8, risk: 'Critical', asset: 'Gandhinagar Municipal Road & Retaining Wall', mechanism: 'Himalayan Slope & Thrust Fault', coh: 0.88, elev: 1862, seasonal: 7.4, accel: -3.5, anomalyFlag: 'Differential Gradient' },
  { id: 'JSM-04', name: 'Singhdhar Crown Scarp', district: 'Singhdhar', lat: 30.5572, lng: 79.5618, landUse: 'Himalayan Slope', velV: -74.2, sigma: 1.9, elevResidual: 6.2, risk: 'Critical', asset: 'Singhdhar Residential Slope & Temple Sector', mechanism: 'Himalayan Slope & Thrust Fault', coh: 0.85, elev: 1945, seasonal: 9.2, accel: -4.8, anomalyFlag: 'Accelerating Subsidence' },
  { id: 'JSM-05', name: 'Manohar Bagh Cracked Terrace', district: 'Manohar Bagh', lat: 30.5528, lng: 79.5624, landUse: 'Residential', velV: -64.5, sigma: 1.8, elevResidual: 5.1, risk: 'Critical', asset: 'Manohar Bagh Masonry Slope Dwellings', mechanism: 'Himalayan Slope & Thrust Fault', coh: 0.86, elev: 1915, seasonal: 8.2, accel: -3.9, anomalyFlag: 'Accelerating Subsidence' },
  { id: 'JSM-06', name: 'NH-7 Badrinath Hairpin Bench', district: 'Lower Bazaar', lat: 30.5579, lng: 79.5692, landUse: 'Transit Corridor', velV: -52.6, sigma: 1.5, elevResidual: 4.3, risk: 'Critical', asset: 'NH-7 Strategic Himalayan Highway Corridor', mechanism: 'Himalayan Slope & Thrust Fault', coh: 0.89, elev: 1825, seasonal: 6.8, accel: -2.6, anomalyFlag: 'Differential Gradient' },
  { id: 'JSM-07', name: 'Sunil Ward — Auli Ropeway Pad', district: 'Sunil', lat: 30.5484, lng: 79.5648, landUse: 'Transit Corridor', velV: -41.8, sigma: 1.5, elevResidual: 4.1, risk: 'Moderate', asset: 'Joshimath–Auli Cable Car Foundation Tower', mechanism: 'Himalayan Slope & Thrust Fault', coh: 0.9, elev: 2040, seasonal: 5.7, accel: -1.7 },
  { id: 'JSM-08', name: 'Ravigram Alaknanda Toe Bank', district: 'Ravigram', lat: 30.5594, lng: 79.5738, landUse: 'Himalayan Slope', velV: -61.2, sigma: 2.1, elevResidual: -5.4, risk: 'Critical', asset: 'Alaknanda Riverbank Toe Erosion Escarpment', mechanism: 'Himalayan Slope & Thrust Fault', coh: 0.79, elev: 1640, seasonal: 7.9, accel: -2.9 },
  { id: 'JSM-09', name: 'Narsingh Mandir Upper Bazaar', district: 'Upper Bazaar', lat: 30.5561, lng: 79.5582, landUse: 'Historic Core', velV: -31.4, sigma: 1.4, elevResidual: 2.5, risk: 'Moderate', asset: 'Historic Town Center & Drainage Culverts', mechanism: 'Urban Construction & Tunneling Load', coh: 0.92, elev: 1968, seasonal: 4.5, accel: -1.0 },
  { id: 'JSM-10', name: 'Vishnuprayag Confluence Shear', district: 'Vishnuprayag', lat: 30.5632, lng: 79.5795, landUse: 'Himalayan Slope', velV: -49.2, sigma: 2.3, elevResidual: -6.4, risk: 'Critical', asset: 'Main Central Thrust (MCT) River Confluence', mechanism: 'Himalayan Slope & Thrust Fault', coh: 0.74, elev: 1410, seasonal: 6.8, accel: -2.1 },
  { id: 'JSM-REF', name: 'Pipalkoti Gneiss Bedrock Ref', district: 'Pipalkoti', lat: 30.4315, lng: 79.4285, landUse: 'Himalayan Slope', velV: -0.4, sigma: 0.7, elevResidual: 0.2, risk: 'Stable', asset: 'Competent Crystalline Bedrock Anchor', mechanism: 'Stable Bedrock Reference', coh: 0.97, elev: 1265, seasonal: 0.8, accel: 0.0, isRef: true },
];

// 3. NAGAPATTINAM & BRAHMAPUTRA FLOODPLAIN: NISAR S-Band L2-GCOV Hybrid Polarimetric M-Delta
const FLOODPLAIN_SEEDS: StationSeed[] = [
  { id: 'NGB-01', name: 'Nagapattinam Fishing Harbour Quay', district: 'Nagapattinam', lat: 10.7615, lng: 79.8482, landUse: 'Coastal Fill', velV: -16.4, sigma: 1.2, elevResidual: 1.8, risk: 'Critical', asset: 'Even-Bounce Urban Quay & Breakwater (M-Delta: 62% Even)', mechanism: 'Coastal Landfill Consolidation', coh: 0.92, elev: 2.4, seasonal: 5.4, accel: -0.8, anomalyFlag: 'Differential Gradient' },
  { id: 'NGB-02', name: 'Cauvery Delta Alluvial Embankment', district: 'Velankanni', lat: 10.7285, lng: 79.8394, landUse: 'Coastal Fill', velV: -14.2, sigma: 1.4, elevResidual: -1.6, risk: 'Moderate', asset: 'Deltaic Flood Levee & Estuarine Silt (M-Delta: 54% Odd)', mechanism: 'Coastal Landfill Consolidation', coh: 0.84, elev: 1.9, seasonal: 6.8, accel: -0.5 },
  { id: 'NGB-03', name: 'Karaikal Port Reclaimed Berth', district: 'Karaikal', lat: 10.8322, lng: 79.8524, landUse: 'Industrial', velV: -19.8, sigma: 1.3, elevResidual: 2.6, risk: 'Critical', asset: 'Container Terminal Berth (M-Delta: 68% Double-Bounce)', mechanism: 'Coastal Landfill Consolidation', coh: 0.93, elev: 3.1, seasonal: 4.2, accel: -1.1, anomalyFlag: 'Accelerating Subsidence' },
  { id: 'NGB-04', name: 'Brahmaputra Majuli Floodplain Tie', district: 'Floodplain Benchmark', lat: 10.7945, lng: 79.8112, landUse: 'Coastal Fill', velV: -22.6, sigma: 1.9, elevResidual: -2.9, risk: 'Critical', asset: 'NISAR S-Band L2-GCOV Canopy/Flood Zone (M-Delta: 58% Volume)', mechanism: 'Groundwater Extraction', coh: 0.72, elev: 2.2, seasonal: 9.8, accel: -1.3, anomalyFlag: 'Low Coherence Warning' },
  { id: 'NGB-05', name: 'Vedaranyam Swamp Mangrove Fringe', district: 'South Delta', lat: 10.7082, lng: 79.8265, landUse: 'Coastal Fill', velV: -11.5, sigma: 2.1, elevResidual: -2.4, risk: 'Moderate', asset: 'Mangrove Volume Scattering Sector (M-Delta: 66% Volume)', mechanism: 'Coastal Landfill Consolidation', coh: 0.63, elev: 1.4, seasonal: 8.1, accel: -0.4, anomalyFlag: 'Low Coherence Warning' },
  { id: 'NGB-06', name: 'Nagore Coastal Rail Bridge', district: 'Nagore', lat: 10.8124, lng: 79.8415, landUse: 'Transit Corridor', velV: -12.9, sigma: 1.1, elevResidual: 2.1, risk: 'Moderate', asset: 'Steel Girder Railway Viaduct (M-Delta: 74% Even-Bounce)', mechanism: 'Urban Construction & Tunneling Load', coh: 0.94, elev: 3.8, seasonal: 3.6, accel: -0.3 },
  { id: 'NGB-07', name: 'Tiruvarur Irrigated Paddy Terrace', district: 'Inland Delta', lat: 10.7712, lng: 79.7765, landUse: 'Residential', velV: -9.8, sigma: 1.6, elevResidual: -1.1, risk: 'Moderate', asset: 'Seasonal Surface-Water Odd-Bounce Basin (M-Delta: 61% Odd)', mechanism: 'Groundwater Extraction', coh: 0.78, elev: 4.5, seasonal: 7.9, accel: -0.2 },
  { id: 'NGB-REF', name: 'Thanjavur Laterite Upland Ref', district: 'Upland Margin', lat: 10.7885, lng: 79.7425, landUse: 'Historic Core', velV: -0.3, sigma: 0.6, elevResidual: 0.2, risk: 'Stable', asset: 'Stable Crystalline-Laterite Calibration Corner Reflector', mechanism: 'Stable Bedrock Reference', coh: 0.97, elev: 12.4, seasonal: 0.9, accel: 0.0, isRef: true },
];

// 4. JHARIA COALFIELD (23.75°N, 86.42°E): Underground Mining Subsidence Bowl
const JHARIA_SEEDS: StationSeed[] = [
  { id: 'JHR-01', name: 'Bastacolla Seam-IX Goaf Core', district: 'Bastacolla', lat: 23.7624, lng: 86.4185, landUse: 'Industrial', velV: -48.6, sigma: 1.8, elevResidual: -5.2, risk: 'Critical', asset: 'Underground Bord-and-Pillar Collapse Bowl', mechanism: 'Urban Construction & Tunneling Load', coh: 0.84, elev: 214, seasonal: 4.2, accel: -3.2, anomalyFlag: 'Accelerating Subsidence' },
  { id: 'JHR-02', name: 'Jharia Bazar Coal-Fire Trough', district: 'Jharia Town', lat: 23.7426, lng: 86.4148, landUse: 'Dense Urban', velV: -41.2, sigma: 1.6, elevResidual: -4.1, risk: 'Critical', asset: 'Jharia Urban Market & Thermal Fissure Zone', mechanism: 'Urban Construction & Tunneling Load', coh: 0.88, elev: 208, seasonal: 3.8, accel: -2.6, anomalyFlag: 'Accelerating Subsidence' },
  { id: 'JHR-03', name: 'Lodna–Tisra Opencast Rim', district: 'Lodna', lat: 23.7284, lng: 86.4325, landUse: 'Industrial', velV: -36.8, sigma: 1.7, elevResidual: -3.9, risk: 'Critical', asset: 'BCCL Mining Haul Road & Seam-X Bench', mechanism: 'Urban Construction & Tunneling Load', coh: 0.85, elev: 202, seasonal: 4.1, accel: -2.1, anomalyFlag: 'Differential Gradient' },
  { id: 'JHR-04', name: 'Kusunda–Alkusa Rail Siding', district: 'Kusunda', lat: 23.7765, lng: 86.3982, landUse: 'Transit Corridor', velV: -31.5, sigma: 1.4, elevResidual: 3.2, risk: 'Critical', asset: 'Dhanbad–Chandrapura Rail Corridor Margin', mechanism: 'Urban Construction & Tunneling Load', coh: 0.91, elev: 221, seasonal: 3.1, accel: -1.5, anomalyFlag: 'Differential Gradient' },
  { id: 'JHR-05', name: 'Kujama–Bhowra Subsurface Cavity', district: 'Bhowra', lat: 23.7042, lng: 86.4192, landUse: 'Industrial', velV: -27.4, sigma: 1.6, elevResidual: -3.2, risk: 'Moderate', asset: 'De-pillared Coal Seam Overburden', mechanism: 'Urban Construction & Tunneling Load', coh: 0.83, elev: 194, seasonal: 4.4, accel: -1.2 },
  { id: 'JHR-06', name: 'Putki–Balihari Deep Shaft', district: 'Putki', lat: 23.7558, lng: 86.3642, landUse: 'Industrial', velV: -22.9, sigma: 1.5, elevResidual: 2.4, risk: 'Moderate', asset: 'Deep Longwall Extraction Panel', mechanism: 'Urban Construction & Tunneling Load', coh: 0.87, elev: 218, seasonal: 3.4, accel: -0.8 },
  { id: 'JHR-07', name: 'Dhanbad Outer Bypass Viaduct', district: 'Dhanbad South', lat: 23.7885, lng: 86.4354, landUse: 'Transit Corridor', velV: -11.4, sigma: 1.2, elevResidual: 1.6, risk: 'Moderate', asset: 'NH-18 Arterial Bridge Abutment', mechanism: 'Groundwater Extraction', coh: 0.93, elev: 232, seasonal: 2.5, accel: -0.2 },
  { id: 'JHR-08', name: 'Damodar River Overburden Dump', district: 'Sudamdih', lat: 23.6945, lng: 86.4485, landUse: 'Coastal Fill', velV: -19.2, sigma: 2.3, elevResidual: -4.5, risk: 'Moderate', asset: 'Unconsolidated Spoil Bank (Low Coherence)', mechanism: 'Coastal Landfill Consolidation', coh: 0.64, elev: 176, seasonal: 5.8, accel: -0.9, anomalyFlag: 'Low Coherence Warning' },
  { id: 'JHR-REF', name: 'IIT (ISM) Dhanbad Granite Ref', district: 'Dhanbad North', lat: 23.8143, lng: 86.4412, landUse: 'Historic Core', velV: -0.2, sigma: 0.5, elevResidual: 0.1, risk: 'Stable', asset: 'Chotanagpur Granite Gneiss Reference Pillar', mechanism: 'Stable Bedrock Reference', coh: 0.98, elev: 248, seasonal: 0.6, accel: 0.0, isRef: true },
];

// 5. MUMBAI: Coastal Subsidence & Reclaimed Marine Clay Consolidation
const MUMBAI_SEEDS: StationSeed[] = [
  { id: 'MUM-01', name: 'BKC Mithi River Reclaimed Fill', district: 'Bandra East', lat: 19.0653, lng: 72.8685, landUse: 'Dense Urban', velV: -24.6, sigma: 1.3, elevResidual: 4.8, risk: 'Critical', asset: 'BKC Financial Hub & Bullet Train Terminus', mechanism: 'Coastal Landfill Consolidation', coh: 0.93, elev: 4.2, seasonal: 4.8, accel: -1.4, anomalyFlag: 'Accelerating Subsidence' },
  { id: 'MUM-02', name: 'Navi Mumbai Airport Ulwe Fill', district: 'Panvel / Ulwe', lat: 18.9902, lng: 73.0695, landUse: 'Coastal Fill', velV: -34.2, sigma: 1.8, elevResidual: 3.1, risk: 'Critical', asset: 'NMIA Reclaimed Intertidal Runway Platform', mechanism: 'Coastal Landfill Consolidation', coh: 0.85, elev: 5.5, seasonal: 5.6, accel: -2.1, anomalyFlag: 'Accelerating Subsidence' },
  { id: 'MUM-03', name: 'Back Bay–Nariman Point Fill', district: 'Colaba / Cuffe Parade', lat: 18.9261, lng: 72.8232, landUse: 'Coastal Fill', velV: -17.4, sigma: 1.2, elevResidual: 5.9, risk: 'Moderate', asset: 'Back Bay Marine Drive Seawall & High-Rises', mechanism: 'Coastal Landfill Consolidation', coh: 0.95, elev: 3.1, seasonal: 3.1, accel: -0.7 },
  { id: 'MUM-04', name: 'Worli Coastal Road Apron', district: 'Worli', lat: 19.0094, lng: 72.8156, landUse: 'Transit Corridor', velV: -19.8, sigma: 1.3, elevResidual: 4.2, risk: 'Critical', asset: 'Mumbai Coastal Road Reclaimed Interchange', mechanism: 'Urban Construction & Tunneling Load', coh: 0.92, elev: 3.6, seasonal: 3.4, accel: -1.1, anomalyFlag: 'Differential Gradient' },
  { id: 'MUM-05', name: 'Mahim–Dharavi Creek Margin', district: 'Mahim', lat: 19.0432, lng: 72.8468, landUse: 'Dense Urban', velV: -21.5, sigma: 1.4, elevResidual: 2.4, risk: 'Critical', asset: 'Mithi Estuary Flood Wall & Rail Embankment', mechanism: 'Coastal Landfill Consolidation', coh: 0.9, elev: 2.6, seasonal: 4.3, accel: -0.9 },
  { id: 'MUM-06', name: 'Sewri MTHL Western Landing', district: 'Sewri', lat: 18.9995, lng: 72.8562, landUse: 'Transit Corridor', velV: -16.2, sigma: 1.2, elevResidual: 3.8, risk: 'Moderate', asset: 'Atal Setu (MTHL) Sea-Link Approach Piers', mechanism: 'Coastal Landfill Consolidation', coh: 0.94, elev: 3.9, seasonal: 2.9, accel: -0.5 },
  { id: 'MUM-07', name: 'Versova–Juhu Tidal Plain', district: 'Andheri West', lat: 19.1245, lng: 72.8194, landUse: 'Residential', velV: -14.8, sigma: 1.5, elevResidual: 2.1, risk: 'Moderate', asset: 'Coastal Tidal Barrier & Versova Jetty', mechanism: 'Coastal Landfill Consolidation', coh: 0.89, elev: 2.8, seasonal: 4.0, accel: -0.4 },
  { id: 'MUM-08', name: 'Chembur–Trombay Industrial', district: 'Chembur', lat: 19.0468, lng: 72.9045, landUse: 'Industrial', velV: -15.4, sigma: 1.3, elevResidual: 3.2, risk: 'Moderate', asset: 'Refinery Pipeline & Eastern Freeway Deck', mechanism: 'Groundwater Extraction', coh: 0.93, elev: 6.4, seasonal: 3.6, accel: -0.4 },
  { id: 'MUM-09', name: 'Cuffe Parade Metro-3 Station', district: 'South Mumbai', lat: 18.9135, lng: 72.8214, landUse: 'Transit Corridor', velV: -13.9, sigma: 1.1, elevResidual: 4.5, risk: 'Moderate', asset: 'Aqua Line Metro-3 Underground Box', mechanism: 'Urban Construction & Tunneling Load', coh: 0.96, elev: 3.3, seasonal: 2.4, accel: -0.6, anomalyFlag: 'Differential Gradient' },
  { id: 'MUM-10', name: 'Thane Creek Mangrove Fringe', district: 'Vikhroli East', lat: 19.1082, lng: 72.9385, landUse: 'Coastal Fill', velV: -22.1, sigma: 2.4, elevResidual: -2.9, risk: 'Critical', asset: 'Eastern Express Highway Creek Embankment', mechanism: 'Coastal Landfill Consolidation', coh: 0.65, elev: 1.9, seasonal: 5.8, accel: -1.0, anomalyFlag: 'Low Coherence Warning' },
  { id: 'MUM-11', name: 'Bandra West Pali Slope', district: 'Bandra', lat: 19.0604, lng: 72.8295, landUse: 'Residential', velV: -4.2, sigma: 1.0, elevResidual: 1.1, risk: 'Stable', asset: 'Basalt Ridge Residential Sector', mechanism: 'Coastal Landfill Consolidation', coh: 0.96, elev: 19.0, seasonal: 1.6, accel: 0.0 },
  { id: 'MUM-12', name: 'Powai Lake Upland Terrace', district: 'Powai', lat: 19.1197, lng: 72.9051, landUse: 'Dense Urban', velV: -2.8, sigma: 0.9, elevResidual: 0.8, risk: 'Stable', asset: 'IIT Bombay / Powai Basalt Terrace', mechanism: 'Stable Bedrock Reference', coh: 0.97, elev: 38.5, seasonal: 1.4, accel: 0.1 },
  { id: 'MUM-REF', name: 'Malabar Hill Deccan Basalt Ref', district: 'Malabar Hill', lat: 18.9548, lng: 72.7985, landUse: 'Historic Core', velV: -0.2, sigma: 0.5, elevResidual: 0.1, risk: 'Stable', asset: 'Deccan Trap Basalt Outcrop (SOI Benchmark)', mechanism: 'Stable Bedrock Reference', coh: 0.98, elev: 52.0, seasonal: 0.6, accel: 0.0, isRef: true },
];

// 6. International Benchmark: Jakarta Metropolitan Basin
const JAKARTA_SEEDS: StationSeed[] = [
  { id: 'JKT-01', name: 'Muara Baru Seawall', district: 'Penjaringan', lat: -6.1045, lng: 106.7985, landUse: 'Coastal Fill', velV: -114.6, sigma: 2.1, elevResidual: 3.8, risk: 'Critical', asset: 'North Jakarta Coastal Flood Defense Wall', mechanism: 'Groundwater Extraction', coh: 0.87, elev: 1.2, seasonal: 5.4, accel: -4.2, anomalyFlag: 'Accelerating Subsidence' },
  { id: 'JKT-02', name: 'Pluit Pumping Station', district: 'Penjaringan', lat: -6.1152, lng: 106.7912, landUse: 'Dense Urban', velV: -98.4, sigma: 1.9, elevResidual: 3.1, risk: 'Critical', asset: 'Pluit Polder Stormwater Pumping Complex', mechanism: 'Groundwater Extraction', coh: 0.91, elev: 1.8, seasonal: 4.8, accel: -2.6, anomalyFlag: 'Accelerating Subsidence' },
  { id: 'JKT-03', name: 'Pantai Indah Kapuk East', district: 'Kamal Muara', lat: -6.1094, lng: 106.7438, landUse: 'Coastal Fill', velV: -86.2, sigma: 2.0, elevResidual: 2.5, risk: 'Critical', asset: 'Reclaimed Coastal Tollway Corridor', mechanism: 'Coastal Landfill Consolidation', coh: 0.84, elev: 2.1, seasonal: 6.1, accel: -1.9 },
  { id: 'JKT-04', name: 'Cengkareng Industrial Hub', district: 'Cengkareng', lat: -6.1482, lng: 106.7321, landUse: 'Industrial', velV: -74.5, sigma: 1.7, elevResidual: 2.8, risk: 'Critical', asset: 'West Jakarta Industrial Aquifer Belt', mechanism: 'Groundwater Extraction', coh: 0.89, elev: 5.4, seasonal: 4.2, accel: -1.5 },
  { id: 'JKT-05', name: 'Tanjung Priok Terminal', district: 'Tanjung Priok', lat: -6.1058, lng: 106.8824, landUse: 'Industrial', velV: -68.9, sigma: 1.6, elevResidual: 4.2, risk: 'Critical', asset: 'International Container Port Quays', mechanism: 'Coastal Landfill Consolidation', coh: 0.92, elev: 2.6, seasonal: 3.5, accel: -0.9 },
  { id: 'JKT-06', name: 'Ancol Coastal Viaduct', district: 'Pademangan', lat: -6.1228, lng: 106.8355, landUse: 'Transit Corridor', velV: -62.7, sigma: 1.8, elevResidual: 3.4, risk: 'Critical', asset: 'Elevated Harbour Toll Road', mechanism: 'Urban Construction & Tunneling Load', coh: 0.86, elev: 2.3, seasonal: 3.9, accel: -1.4, anomalyFlag: 'Differential Gradient' },
  { id: 'JKT-07', name: 'Kota Tua Heritage Block', district: 'Tamansari', lat: -6.1352, lng: 106.8133, landUse: 'Historic Core', velV: -43.8, sigma: 1.4, elevResidual: 2.1, risk: 'Moderate', asset: 'Historic Masonry Core & Rail Station', mechanism: 'Groundwater Extraction', coh: 0.93, elev: 4.8, seasonal: 3.1, accel: -0.4 },
  { id: 'JKT-08', name: 'Sudirman CBD Spine', district: 'Setiabudi', lat: -6.2145, lng: 106.8214, landUse: 'Dense Urban', velV: -17.6, sigma: 1.1, elevResidual: 4.9, risk: 'Moderate', asset: 'Jakarta MRT North-South Corridor', mechanism: 'Urban Construction & Tunneling Load', coh: 0.96, elev: 13.5, seasonal: 2.1, accel: 0.0 },
  { id: 'JKT-09', name: 'Marunda Wetland Edge', district: 'Cilincing', lat: -6.1012, lng: 106.9588, landUse: 'Coastal Fill', velV: -79.4, sigma: 2.8, elevResidual: -4.1, risk: 'Critical', asset: 'Eastern Coastal Levee & Port Expansion', mechanism: 'Coastal Landfill Consolidation', coh: 0.64, elev: 1.5, seasonal: 6.4, accel: -2.1, anomalyFlag: 'Low Coherence Warning' },
  { id: 'JKT-16', name: 'Depok Bedrock Reference', district: 'Jagakarsa', lat: -6.3185, lng: 106.8254, landUse: 'Residential', velV: -0.4, sigma: 0.6, elevResidual: 0.2, risk: 'Stable', asset: 'South Jakarta Stable Terrace Reference', mechanism: 'Stable Bedrock Reference', coh: 0.97, elev: 54.0, seasonal: 0.8, accel: 0.0, isRef: true },
];

// 7. International Benchmark: Mexico City Lacustrine Basin
const MEXICO_CITY_SEEDS: StationSeed[] = [
  { id: 'MEX-01', name: 'AICM Terminal 2 Apron', district: 'Venustiano Carranza', lat: 19.4231, lng: -99.0764, landUse: 'Transit Corridor', velV: -178.5, sigma: 2.6, elevResidual: 4.5, risk: 'Critical', asset: 'International Airport Runways & Terminal', mechanism: 'Groundwater Extraction', coh: 0.89, elev: 2230, seasonal: 6.8, accel: -5.1, anomalyFlag: 'Accelerating Subsidence' },
  { id: 'MEX-02', name: 'Nezahualcoyotl Lakebed', district: 'Nezahualcoyotl', lat: 19.4024, lng: -99.0145, landUse: 'Dense Urban', velV: -194.2, sigma: 2.9, elevResidual: 3.9, risk: 'Critical', asset: 'Former Lake Texcoco Clay Aquitard', mechanism: 'Groundwater Extraction', coh: 0.86, elev: 2228, seasonal: 7.4, accel: -4.8, anomalyFlag: 'Accelerating Subsidence' },
  { id: 'MEX-03', name: 'Iztapalapa Fault Zone', district: 'Iztapalapa', lat: 19.3572, lng: -99.0628, landUse: 'Residential', velV: -146.3, sigma: 2.5, elevResidual: 5.2, risk: 'Critical', asset: 'Differential Clay-Volcanic Margin', mechanism: 'Himalayan Slope & Thrust Fault', coh: 0.84, elev: 2234, seasonal: 6.2, accel: -3.9, anomalyFlag: 'Differential Gradient' },
  { id: 'MEX-04', name: 'Zocalo Cathedral Plaza', district: 'Cuauhtemoc', lat: 19.4326, lng: -99.1332, landUse: 'Historic Core', velV: -88.4, sigma: 1.7, elevResidual: 3.6, risk: 'Critical', asset: 'Historic Center Masonry & Metro Line 2', mechanism: 'Groundwater Extraction', coh: 0.94, elev: 2238, seasonal: 4.5, accel: -1.1 },
  { id: 'MEX-05', name: 'Tlahuac Metro Viaduct', district: 'Tlahuac', lat: 19.2965, lng: -99.0355, landUse: 'Transit Corridor', velV: -129.4, sigma: 2.2, elevResidual: 4.8, risk: 'Critical', asset: 'Elevated Metro Line 12 Corridor', mechanism: 'Urban Construction & Tunneling Load', coh: 0.87, elev: 2233, seasonal: 5.9, accel: -2.4, anomalyFlag: 'Differential Gradient' },
  { id: 'MEX-06', name: 'Polanco Transition Shelf', district: 'Miguel Hidalgo', lat: 19.4335, lng: -99.1942, landUse: 'Dense Urban', velV: -26.4, sigma: 1.2, elevResidual: 2.9, risk: 'Moderate', asset: 'Western Piedmont Transition Shelf', mechanism: 'Groundwater Extraction', coh: 0.96, elev: 2262, seasonal: 2.1, accel: 0.0 },
  { id: 'MEX-07', name: 'Xochimilco Canal Belt', district: 'Xochimilco', lat: 19.2634, lng: -99.1045, landUse: 'Coastal Fill', velV: -98.7, sigma: 3.1, elevResidual: -4.2, risk: 'Critical', asset: 'Lacustrine Wetland Margin', mechanism: 'Groundwater Extraction', coh: 0.66, elev: 2235, seasonal: 6.5, accel: -1.9, anomalyFlag: 'Low Coherence Warning' },
  { id: 'MEX-14', name: 'UNAM Pedregal Bedrock Ref', district: 'Coyoacan', lat: 19.3264, lng: -99.1815, landUse: 'Dense Urban', velV: -0.3, sigma: 0.5, elevResidual: 0.1, risk: 'Stable', asset: 'Pedregal Basalt Lava Flow Anchor', mechanism: 'Stable Bedrock Reference', coh: 0.98, elev: 2296, seasonal: 0.6, accel: 0.0, isRef: true },
];

export const INITIAL_REGIONS: RegionDataset[] = [
  {
    id: 'bengaluru-metro-aquifer',
    name: 'Bengaluru Metro & Aquifer Basin',
    city: 'Bengaluru',
    country: 'India',
    provenance: 'demonstration',
    defaultMissionId: 'eos04-c',
    satelliteSource: 'EOS-04 / RISAT-1A (C-Band MRS, λ = 5.60 cm)',
    orbitTrack: 'Ascending Path 142 / Frame 041 (PS-InSAR + SBAS)',
    incidenceAngleDeg: 36.2,
    wavelengthCm: 5.6,
    center: [12.9716, 77.6246],
    defaultZoom: 11,
    monitoredAreaKm2: 741.0,
    monitoringStart: EPOCH_DATES[0],
    monitoringEnd: EPOCH_DATES[EPOCH_DATES.length - 1],
    epochCount: EPOCH_DATES.length,
    interferogramCount: 57,
    processingStatus: 'Demonstration Baseline',
    fileName: 'bengaluru_eos04_nisar_sbas_demo.h5',
    fileFormat: 'HDF5 / MintPy PS-InSAR + SBAS Schema (Demonstration)',
    fileSizeMb: 448.2,
    geologicalSummary:
      'Fractured weathered Peninsular Gneiss overburden subject to intense borewell aquifer depletion in Bellandur–Whitefield alongside localized dewatering settlement along Namma Metro Phase 2 underground TBM tunneling corridors.',
    referencePointId: 'BLR-REF',
    points: createPoints(BENGALURU_SEEDS, 36.2, 11),
    interferograms: buildInterferogramNetwork(11, 0.91),
    hotspots: [
      {
        id: 'HS-BLR-1',
        name: 'Whitefield–Varthur Deep Aquifer Depression',
        lat: 12.9631,
        lng: 77.7413,
        radiusMeters: 3400,
        maxVelocityMmYr: -29.4,
        maxCumulativeMm: -124.2,
        affectedAreaKm2: 36.3,
        priority: 'High Priority',
        infrastructureRisk: 'Critical',
        geophysicalContext:
          'Sustained over-extraction from fractured granite-gneiss aquifers beneath rapid IT/residential development exhibiting strong dry-season drawdown.',
        correlatedStationIds: ['BLR-02', 'BLR-03', 'BLR-06'],
      },
      {
        id: 'HS-BLR-2',
        name: 'Bellandur–ORR Valley Alluvial Bowl',
        lat: 12.9312,
        lng: 77.6742,
        radiusMeters: 2900,
        maxVelocityMmYr: -26.8,
        maxCumulativeMm: -112.4,
        affectedAreaKm2: 26.4,
        priority: 'High Priority',
        infrastructureRisk: 'Critical',
        geophysicalContext:
          'Compressible lake-bed lacustrine sediments combined with dense commercial surcharge loading and groundwater pumping along Outer Ring Road.',
        correlatedStationIds: ['BLR-01', 'BLR-06', 'BLR-09'],
      },
      {
        id: 'HS-BLR-3',
        name: 'Namma Metro Pink Line TBM Corridor (Shivajinagar–Dairy Circle)',
        lat: 12.9601,
        lng: 77.6028,
        radiusMeters: 2400,
        maxVelocityMmYr: -18.6,
        maxCumulativeMm: -79.1,
        affectedAreaKm2: 18.1,
        priority: 'Elevated',
        infrastructureRisk: 'Critical',
        geophysicalContext:
          'Localized construction dewatering and tunnel boring volume-loss gradients along underground metro station boxes in weathered saprolite.',
        correlatedStationIds: ['BLR-04', 'BLR-05', 'BLR-08'],
      },
    ],
  },
  {
    id: 'joshimath-himalayan-slope',
    name: 'Joshimath Himalayan Slope Instability',
    city: 'Joshimath',
    country: 'India',
    provenance: 'demonstration',
    defaultMissionId: 'nisar-l',
    satelliteSource: 'NISAR (L-Band SweepSAR, λ = 23.84 cm)',
    orbitTrack: 'Descending Path 063 / Frame 102 (L-Band SBAS)',
    incidenceAngleDeg: 38.5,
    wavelengthCm: 23.84,
    center: [30.5558, 79.566],
    defaultZoom: 13,
    monitoredAreaKm2: 118.4,
    monitoringStart: EPOCH_DATES[0],
    monitoringEnd: EPOCH_DATES[EPOCH_DATES.length - 1],
    epochCount: EPOCH_DATES.length,
    interferogramCount: 57,
    processingStatus: 'Demonstration Baseline',
    fileName: 'joshimath_nisar_lband_sbas_demo.h5',
    fileFormat: 'HDF5 / MintPy L-Band SBAS Schema (Demonstration)',
    fileSizeMb: 362.5,
    geologicalSummary:
      'Ancient glacial-fluvial landslide debris resting over fractured Vaikrita Group gneisses adjacent to the Main Central Thrust (MCT), experiencing downslope creep, subsurface aquifer piping, and Alaknanda river toe erosion.',
    referencePointId: 'JSM-REF',
    points: createPoints(JOSHIMATH_SEEDS, 38.5, 22),
    interferograms: buildInterferogramNetwork(22, 0.85),
    hotspots: [
      {
        id: 'HS-JSM-1',
        name: 'Pekamarwadi–Marwari Active Landslide Creep Sector',
        lat: 30.5592,
        lng: 79.5641,
        radiusMeters: 950,
        maxVelocityMmYr: -53.6,
        maxCumulativeMm: -214.4,
        affectedAreaKm2: 2.8,
        priority: 'High Priority',
        infrastructureRisk: 'Critical',
        geophysicalContext:
          'IIRS-ISRO 9-ward monitored zone exhibiting -53.6 mm/yr LOS downslope creep in Pekamarwadi amplified by subsurface aquifer seepage and glacial moraine surcharge.',
        correlatedStationIds: ['JSM-01', 'JSM-02', 'JSM-04'],
      },
      {
        id: 'HS-JSM-2',
        name: 'Gandhinagar–NH-7 & Ravigram Toe-Erosion Scarp',
        lat: 30.5572,
        lng: 79.5695,
        radiusMeters: 1150,
        maxVelocityMmYr: -45.7,
        maxCumulativeMm: -182.8,
        affectedAreaKm2: 4.1,
        priority: 'High Priority',
        infrastructureRisk: 'Critical',
        geophysicalContext:
          'Active basal undercutting by the Alaknanda–Dhauliganga confluence destabilizing lower town retaining structures and the NH-7 Badrinath highway bench.',
        correlatedStationIds: ['JSM-03', 'JSM-08', 'JSM-06', 'JSM-10'],
      },
      {
        id: 'HS-JSM-3',
        name: 'Sunil–Auli Ropeway Upper Moraine Bench',
        lat: 30.5484,
        lng: 79.5648,
        radiusMeters: 900,
        maxVelocityMmYr: -32.7,
        maxCumulativeMm: -130.8,
        affectedAreaKm2: 2.5,
        priority: 'Elevated',
        infrastructureRisk: 'Moderate',
        geophysicalContext:
          'Monsoon pore-pressure infiltration accelerating creep across loose colluvial boulders above the upper town margin.',
        correlatedStationIds: ['JSM-07', 'JSM-09'],
      },
    ],
  },
  {
    id: 'nagapattinam-brahmaputra-floodplain',
    name: 'Nagapattinam & Brahmaputra Floodplain (NISAR S-Band)',
    city: 'Nagapattinam',
    country: 'India',
    provenance: 'demonstration',
    defaultMissionId: 'nisar-s',
    satelliteSource: 'NISAR S-Band (L2-GCOV Hybrid Pol M-Delta, λ = 9.37 cm)',
    orbitTrack: 'Ascending Track 091 / Frame 024 (Compact Pol RH/RV)',
    incidenceAngleDeg: 35.5,
    wavelengthCm: 9.37,
    center: [10.772, 79.825],
    defaultZoom: 12,
    monitoredAreaKm2: 428.0,
    monitoringStart: EPOCH_DATES[0],
    monitoringEnd: EPOCH_DATES[EPOCH_DATES.length - 1],
    epochCount: EPOCH_DATES.length,
    interferogramCount: 57,
    processingStatus: 'Demonstration Baseline',
    fileName: 'NISAR_S2_PR_GCOV_091_024_nagapattinam_mdelta_demo.h5',
    fileFormat: 'HDF5 / NISAR L2-GCOV + SAC MIDAS M-Delta Schema (Demonstration)',
    fileSizeMb: 386.4,
    geologicalSummary:
      'Alluvial coastal delta and braided floodplain benchmark processed with NISAR S-Band L2-GCOV hybrid polarimetric (RH/RV) M-Delta decomposition separating even-bounce urban quays (31.4%), volume-bounce flooded canopy (42.8%), and odd-bounce water/paddy surfaces (25.8%).',
    referencePointId: 'NGB-REF',
    points: createPoints(FLOODPLAIN_SEEDS, 35.5, 44),
    interferograms: buildInterferogramNetwork(44, 0.84),
    hotspots: [
      {
        id: 'HS-NGB-1',
        name: 'Karaikal Port & Nagapattinam Even-Bounce Quay Bowl',
        lat: 10.805,
        lng: 79.849,
        radiusMeters: 2800,
        maxVelocityMmYr: -19.8,
        maxCumulativeMm: -79.2,
        affectedAreaKm2: 24.6,
        priority: 'High Priority',
        infrastructureRisk: 'Critical',
        geophysicalContext:
          'Strong double-bounce corner reflectors on reclaimed port quays showing Holocene marine clay consolidation.',
        correlatedStationIds: ['NGB-01', 'NGB-03', 'NGB-06'],
      },
      {
        id: 'HS-NGB-2',
        name: 'Brahmaputra–Cauvery Volume-Bounce Floodplain Belt',
        lat: 10.7945,
        lng: 79.8112,
        radiusMeters: 2600,
        maxVelocityMmYr: -22.6,
        maxCumulativeMm: -90.4,
        affectedAreaKm2: 21.2,
        priority: 'High Priority',
        infrastructureRisk: 'Critical',
        geophysicalContext:
          'High monsoon inundation volume scattering (58% M-Delta volume component) with seasonal alluvial compaction.',
        correlatedStationIds: ['NGB-04', 'NGB-05', 'NGB-02'],
      },
    ],
  },
  {
    id: 'jharia-coalfield',
    name: 'Jharia Coalfield Underground Mining Bowl',
    city: 'Jharia',
    country: 'India',
    provenance: 'demonstration',
    defaultMissionId: 'nisar-l',
    satelliteSource: 'NISAR L-Band & EOS-04 C-Band (λ = 23.84 cm / 5.60 cm)',
    orbitTrack: 'Descending Track 077 / Frame 073 (L-Band SBAS)',
    incidenceAngleDeg: 36.0,
    wavelengthCm: 23.84,
    center: [23.75, 86.42],
    defaultZoom: 12,
    monitoredAreaKm2: 342.5,
    monitoringStart: EPOCH_DATES[0],
    monitoringEnd: EPOCH_DATES[EPOCH_DATES.length - 1],
    epochCount: EPOCH_DATES.length,
    interferogramCount: 57,
    processingStatus: 'Demonstration Baseline',
    fileName: 'jharia_coalfield_nisar_lband_mining_demo.h5',
    fileFormat: 'HDF5 / MintPy L-Band Mining Subsidence Schema (Demonstration)',
    fileSizeMb: 418.0,
    geologicalSummary:
      'Gondwana Barakar Formation coal-bearing sandstone/shale strata undergoing rapid localized subsidence bowls over underground bord-and-pillar goaf collapses, coal-seam fires, and longwall de-pillaring panels.',
    referencePointId: 'JHR-REF',
    points: createPoints(JHARIA_SEEDS, 36.0, 55),
    interferograms: buildInterferogramNetwork(55, 0.87),
    hotspots: [
      {
        id: 'HS-JHR-1',
        name: 'Bastacolla–Jharia Bazar Seam-IX Collapse Bowl',
        lat: 23.754,
        lng: 86.4165,
        radiusMeters: 2400,
        maxVelocityMmYr: -48.6,
        maxCumulativeMm: -194.4,
        affectedAreaKm2: 18.1,
        priority: 'High Priority',
        infrastructureRisk: 'Critical',
        geophysicalContext:
          'Steep localized mining subsidence funnel over de-pillared Seam-IX goaf and active subsurface coal-fire thermal contraction.',
        correlatedStationIds: ['JHR-01', 'JHR-02', 'JHR-04'],
      },
      {
        id: 'HS-JHR-2',
        name: 'Lodna–Tisra–Bhowra Longwall Extraction Trough',
        lat: 23.719,
        lng: 86.428,
        radiusMeters: 2200,
        maxVelocityMmYr: -36.8,
        maxCumulativeMm: -147.2,
        affectedAreaKm2: 15.2,
        priority: 'High Priority',
        infrastructureRisk: 'Critical',
        geophysicalContext:
          'Progressive overburden settlement along Seam-X extraction benches adjacent to haul roads and rail sidings.',
        correlatedStationIds: ['JHR-03', 'JHR-05', 'JHR-08'],
      },
    ],
  },
  {
    id: 'mumbai-coastal-subsidence',
    name: 'Mumbai Coastal & Reclaimed Bay Corridor',
    city: 'Mumbai',
    country: 'India',
    provenance: 'demonstration',
    defaultMissionId: 'nisar-s',
    satelliteSource: 'NISAR (ISRO S-Band Payload, λ = 9.37 cm)',
    orbitTrack: 'Ascending Path 128 / Frame 064 (PS-InSAR)',
    incidenceAngleDeg: 38.5,
    wavelengthCm: 9.37,
    center: [19.035, 72.885],
    defaultZoom: 11,
    monitoredAreaKm2: 964.5,
    monitoringStart: EPOCH_DATES[0],
    monitoringEnd: EPOCH_DATES[EPOCH_DATES.length - 1],
    epochCount: EPOCH_DATES.length,
    interferogramCount: 57,
    processingStatus: 'Demonstration Baseline',
    fileName: 'mumbai_nisar_sband_psinsar_demo.h5',
    fileFormat: 'HDF5 / MintPy PS-InSAR Schema (Demonstration)',
    fileSizeMb: 492.0,
    geologicalSummary:
      'Seven-island Deccan Basalt bedrock framework linked by historic and modern intertidal marine clay reclamations experiencing primary/secondary consolidation and high-rise surcharge settlement.',
    referencePointId: 'MUM-REF',
    points: createPoints(MUMBAI_SEEDS, 38.5, 33),
    interferograms: buildInterferogramNetwork(33, 0.92),
    hotspots: [
      {
        id: 'HS-MUM-1',
        name: 'Navi Mumbai Airport (Ulwe) Reclaimed Platform',
        lat: 18.9902,
        lng: 73.0695,
        radiusMeters: 2800,
        maxVelocityMmYr: -34.2,
        maxCumulativeMm: -146.5,
        affectedAreaKm2: 24.6,
        priority: 'High Priority',
        infrastructureRisk: 'Critical',
        geophysicalContext:
          'Active geotechnical consolidation of freshly engineered rockfill over soft Holocene Panvel Creek marine clay.',
        correlatedStationIds: ['MUM-02'],
      },
      {
        id: 'HS-MUM-2',
        name: 'BKC–Mahim–Mithi Estuarine Reclamation Basin',
        lat: 19.0542,
        lng: 72.8576,
        radiusMeters: 2600,
        maxVelocityMmYr: -24.6,
        maxCumulativeMm: -102.8,
        affectedAreaKm2: 21.2,
        priority: 'High Priority',
        infrastructureRisk: 'Critical',
        geophysicalContext:
          'Soft estuarine clay compaction beneath high-density BKC commercial towers and major subterranean transit excavations.',
        correlatedStationIds: ['MUM-01', 'MUM-05'],
      },
      {
        id: 'HS-MUM-3',
        name: 'Worli–Back Bay Coastal Road & Metro-3 Corridor',
        lat: 18.9678,
        lng: 72.8194,
        radiusMeters: 2900,
        maxVelocityMmYr: -19.8,
        maxCumulativeMm: -81.4,
        affectedAreaKm2: 26.4,
        priority: 'Elevated',
        infrastructureRisk: 'Critical',
        geophysicalContext:
          'Differential settlement along western marine reclamation seawalls, newly placed coastal road fill, and Aqua Line deep excavations.',
        correlatedStationIds: ['MUM-03', 'MUM-04', 'MUM-09'],
      },
    ],
  },
  {
    id: 'jakarta-basin',
    name: 'Jakarta Metropolitan Basin (Global Reference)',
    city: 'Jakarta',
    country: 'Indonesia',
    provenance: 'demonstration',
    defaultMissionId: 'sentinel1-c',
    satelliteSource: 'Sentinel-1A/B (IW SLC C-Band, λ = 5.55 cm)',
    orbitTrack: 'Ascending Track 098 / Frame 1165',
    incidenceAngleDeg: 38.4,
    wavelengthCm: 5.55,
    center: [-6.165, 106.845],
    defaultZoom: 11,
    monitoredAreaKm2: 662.4,
    monitoringStart: EPOCH_DATES[0],
    monitoringEnd: EPOCH_DATES[EPOCH_DATES.length - 1],
    epochCount: EPOCH_DATES.length,
    interferogramCount: 57,
    processingStatus: 'Demonstration Baseline',
    fileName: 'jakarta_s1_asc098_demo_mintpy.h5',
    fileFormat: 'HDF5 / MintPy SBAS Schema (Demonstration)',
    fileSizeMb: 412.6,
    geologicalSummary:
      'Quaternary alluvial and marine clay deposits subject to deep aquifer groundwater extraction and coastal infrastructure loading across North Jakarta.',
    referencePointId: 'JKT-16',
    points: createPoints(JAKARTA_SEEDS, 38.4, 1),
    interferograms: buildInterferogramNetwork(1, 0.89),
    hotspots: [
      {
        id: 'HS-JKT-1',
        name: 'Penjaringan–Muara Baru Coastal Bowl',
        lat: -6.1098,
        lng: 106.7948,
        radiusMeters: 3400,
        maxVelocityMmYr: -114.6,
        maxCumulativeMm: -446.8,
        affectedAreaKm2: 36.2,
        priority: 'High Priority',
        infrastructureRisk: 'Critical',
        geophysicalContext:
          'Intensive deep aquifer depletion combined with Holocene marine clay consolidation behind coastal flood defenses.',
        correlatedStationIds: ['JKT-01', 'JKT-02'],
      },
      {
        id: 'HS-JKT-2',
        name: 'Tanjung Priok–Marunda Port Corridor',
        lat: -6.1035,
        lng: 106.9206,
        radiusMeters: 3100,
        maxVelocityMmYr: -79.4,
        maxCumulativeMm: -311.5,
        affectedAreaKm2: 29.8,
        priority: 'Elevated',
        infrastructureRisk: 'Critical',
        geophysicalContext: 'Port terminal surcharge loading over soft coastal estuarine sediments.',
        correlatedStationIds: ['JKT-05', 'JKT-09'],
      },
    ],
  },
  {
    id: 'mexico-city-basin',
    name: 'Mexico City Lacustrine Basin (Global Reference)',
    city: 'Mexico City',
    country: 'Mexico',
    provenance: 'demonstration',
    defaultMissionId: 'sentinel1-c',
    satelliteSource: 'Sentinel-1A/B (IW SLC C-Band, λ = 5.55 cm)',
    orbitTrack: 'Descending Track 143 / Frame 526',
    incidenceAngleDeg: 39.2,
    wavelengthCm: 5.55,
    center: [19.405, -99.085],
    defaultZoom: 11,
    monitoredAreaKm2: 1485.0,
    monitoringStart: EPOCH_DATES[0],
    monitoringEnd: EPOCH_DATES[EPOCH_DATES.length - 1],
    epochCount: EPOCH_DATES.length,
    interferogramCount: 57,
    processingStatus: 'Demonstration Baseline',
    fileName: 'cdmx_s1_dsc143_demo_mintpy.h5',
    fileFormat: 'HDF5 / MintPy SBAS Schema (Demonstration)',
    fileSizeMb: 538.2,
    geologicalSummary:
      'Former Lake Texcoco high-porosity volcanic clay aquitard undergoing sustained pore-pressure reduction and inelastic compaction.',
    referencePointId: 'MEX-14',
    points: createPoints(MEXICO_CITY_SEEDS, 39.2, 2),
    interferograms: buildInterferogramNetwork(2, 0.88),
    hotspots: [
      {
        id: 'HS-MEX-1',
        name: 'Nezahualcoyotl–AICM Lakebed Core',
        lat: 19.4128,
        lng: -99.0454,
        radiusMeters: 4200,
        maxVelocityMmYr: -194.2,
        maxCumulativeMm: -762.4,
        affectedAreaKm2: 55.4,
        priority: 'High Priority',
        infrastructureRisk: 'Critical',
        geophysicalContext:
          'Thick lacustrine montmorillonite clay consolidation driven by regional aquifer overdraft.',
        correlatedStationIds: ['MEX-01', 'MEX-02'],
      },
      {
        id: 'HS-MEX-2',
        name: 'Iztapalapa–Tlahuac Differential Fault Margin',
        lat: 19.3268,
        lng: -99.0491,
        radiusMeters: 3600,
        maxVelocityMmYr: -146.3,
        maxCumulativeMm: -578.0,
        affectedAreaKm2: 40.7,
        priority: 'High Priority',
        infrastructureRisk: 'Critical',
        geophysicalContext:
          'Sharp transition between rigid volcanic foothills and compressible lakebed clays creating high horizontal strain gradients.',
        correlatedStationIds: ['MEX-03', 'MEX-05'],
      },
    ],
  },
];

export const INSAR_WORKFLOW_STAGES: WorkflowStage[] = [
  {
    step: 1,
    id: 'sar-acquisition',
    title: 'SAR Data Acquisition',
    mintpyModule: 'prep_isce.py / prep_hyp3.py',
    inputProduct: 'NISAR L/S-Band, EOS-04 MRS, or Sentinel-1 IW SLC Stack',
    outputProduct: 'Coregistered SLC Burst Archive',
    equation: 'R(t) = c · τ(t) / 2',
    scientificExplanation:
      'Spaceborne Synthetic Aperture Radar transmits coherent microwave pulses (L-band 23.8 cm for NISAR, C-band 5.6 cm for EOS-04/RISAT-1A and Sentinel-1) along a repeat-pass sun-synchronous orbit. Each pixel records backscatter amplitude and phase proportional to two-way slant range.',
    qualityMetric: 'Perpendicular Baseline |B⊥| < 200 m',
    typicalDuration: '12–18 min (ISCE3 / NRSC Bhoonidhi / ASF HyP3)',
  },
  {
    step: 2,
    id: 'interferogram-generation',
    title: 'Interferogram Generation',
    mintpyModule: 'load_data.py / modify_network.py',
    inputProduct: 'Coregistered SLC Master–Slave Pairs',
    outputProduct: 'ifgramStack.h5 (Wrapped Phase & Coherence)',
    equation: 'Δφ = φ_def + φ_topo + φ_atm + φ_orb + φ_noise (mod 2π)',
    scientificExplanation:
      'Complex conjugate multiplication of coregistered SAR scenes yields an interferogram capturing surface motion, topographic phase (removed via CartoDEM / Copernicus GLO-30), tropospheric APS delay, and orbital ramps.',
    qualityMetric: 'Spatial Coherence γ̄ ≥ 0.65 across urban & slope blocks',
    typicalDuration: '8–14 min per SBAS network',
  },
  {
    step: 3,
    id: 'phase-unwrapping',
    title: 'Phase Unwrapping & Error Correction',
    mintpyModule: 'correct_unwrap_error.py',
    inputProduct: 'Wrapped Interferograms [-π, +π]',
    outputProduct: 'Continuous Unwrapped Phase Stack',
    equation: 'φ_unw(x,y) = φ_wrap(x,y) + 2π · k(x,y),  k ∈ ℤ',
    scientificExplanation:
      'Because radar phase wraps every half-wavelength (11.9 cm for NISAR L-band; 2.8 cm for EOS-04 C-band), SNAPHU resolves integer 2π ambiguities across coherent scatterers. MintPy repairs residual jumps via connected-component bridging and triangular phase closure.',
    qualityMetric: 'Zero Closure Phase Triplets > 94%',
    typicalDuration: '4–7 min (bridging + phase_closure)',
  },
  {
    step: 4,
    id: 'atmospheric-correction',
    title: 'Atmospheric Phase Screen (APS) & DEM Residual',
    mintpyModule: 'correct_tropo.py / correct_topography.py',
    inputProduct: 'Raw Inverted Time-Series + ERA5 / GACOS Weather Model',
    outputProduct: 'timeseries_ERA5_demErr.h5',
    equation: 'φ_clean = φ_raw − φ_APS(ERA5/GACOS) − φ_ramp − K_topo · Δz',
    scientificExplanation:
      'Monsoon tropospheric water vapor and Himalayan elevation-stratified delays introduce centimeter-scale phase artifacts. MintPy removes APS via PyAPS (ECMWF ERA5) or GACOS, removes orbital phase ramps, and estimates DEM elevation residuals (Δz).',
    qualityMetric: 'APS Tropospheric RMS Reduction: 38–62%',
    typicalDuration: '3–6 min (ERA5 delay integration)',
  },
  {
    step: 5,
    id: 'timeseries-analysis',
    title: 'PS-InSAR / SBAS Time-Series Inversion',
    mintpyModule: 'invert_network.py / reference_point.py',
    inputProduct: 'Redundant Unwrapped Network Stack',
    outputProduct: 'timeseries.h5 & temporalCoherence.h5',
    equation: 'd̂ = (Aᵀ W A)⁻¹ Aᵀ W Δφ_unw',
    scientificExplanation:
      'MintPy solves an overdetermined weighted least-squares inversion across the redundant interferogram network relative to a stable Survey of India / bedrock GNSS reference point, masking pixels below temporal coherence γ_temp.',
    qualityMetric: 'Temporal Coherence γ_temp ≥ 0.70',
    typicalDuration: '2–5 min (var-weighted WLS)',
  },
  {
    step: 6,
    id: 'velocity-estimation',
    title: 'Linear + Seasonal Velocity Decomposition',
    mintpyModule: 'timeseries2velocity.py',
    inputProduct: 'APS-Corrected Time-Series Displacement Cube',
    outputProduct: 'velocity.h5 (v_LOS, ±σ, Seasonal Amplitude)',
    equation: 'd_LOS(t) = v_LOS · t + A · sin(2πt + φ) + c,   v_vert ≈ v_LOS / cos(θ)',
    scientificExplanation:
      'Decomposes each Persistent Scatterer trajectory into secular linear velocity (mm/yr ± σ) and annual sinusoidal seasonal cycling (e.g., monsoon aquifer recharge vs. summer extraction) to isolate irreversible inelastic subsidence.',
    qualityMetric: 'Velocity Uncertainty σ_v < 2.0 mm/yr',
    typicalDuration: '< 1 min',
  },
  {
    step: 7,
    id: 'deformation-visualization',
    title: 'Geospatial Visualization & ISRO/NDMA Intelligence',
    mintpyModule: 'save_gdal.py / save_kmz.py / GEOINSIGHT Workbench',
    inputProduct: 'velocity.h5, timeseries.h5, geometryRadar.h5',
    outputProduct: 'GeoJSON, CSV, 3D Urban Mesh & ISRO/NDMA Assessment',
    equation: 'PS-InSAR Risk Classification + Multi-Hazard Briefing',
    scientificExplanation:
      'Geocoded displacement cubes are exported into WGS84 GeoJSON/CSV tables, interactive satellite maps, 3D structural deformation models, and structured ISRO/NDMA-style disaster-management briefings for field validation.',
    qualityMetric: 'WGS84 EPSG:4326 Geocoding Accuracy < 10 m',
    typicalDuration: 'Real-time interactive rendering',
  },
];

export function computeRegionSummary(region: RegionDataset) {
  const pts = region.points;
  const count = pts.length;
  if (count === 0) {
    return {
      maxCumulativeMm: 0,
      maxSubsidenceVelMmYr: 0,
      maxSubsidenceLosVelMmYr: 0,
      avgVelocityMmYr: 0,
      avgCoherence: 0,
      meanCoherence: 0,
      avgUncertaintyMmYr: 0,
      criticalCount: 0,
      moderateCount: 0,
      stableCount: 0,
      hotspotCount: region.hotspots.length,
    };
  }
  const minVel = Math.min(...pts.map((p) => p.velocityVerticalMmYr));
  const minLosVel = Math.min(...pts.map((p) => p.velocityLosMmYr));
  const minCum = Math.min(...pts.map((p) => p.cumulativeVerticalMm));
  const avgVel = pts.reduce((acc, p) => acc + p.velocityVerticalMmYr, 0) / count;
  const avgCoh = pts.reduce((acc, p) => acc + p.temporalCoherence, 0) / count;
  const avgSigma = pts.reduce((acc, p) => acc + p.velocityUncertaintyMmYr, 0) / count;
  const criticalCount = pts.filter((p) => p.infrastructureRisk === 'Critical').length;
  const moderateCount = pts.filter((p) => p.infrastructureRisk === 'Moderate').length;
  const stableCount = pts.filter((p) => p.infrastructureRisk === 'Stable').length;

  return {
    maxCumulativeMm: Number(minCum.toFixed(1)),
    maxSubsidenceVelMmYr: Number(minVel.toFixed(1)),
    maxSubsidenceLosVelMmYr: Number(minLosVel.toFixed(1)),
    avgVelocityMmYr: Number(avgVel.toFixed(1)),
    avgCoherence: Number(avgCoh.toFixed(3)),
    meanCoherence: Number(avgCoh.toFixed(3)),
    avgUncertaintyMmYr: Number(avgSigma.toFixed(2)),
    criticalCount,
    moderateCount,
    stableCount,
    hotspotCount: region.hotspots.length,
  };
}
