import {
  DeformationHotspot,
  EpochSample,
  ObservationPoint,
  RegionDataset,
  WorkflowStage,
} from '../types/insar';

export const ASSET_IMAGES = {
  satelliteBackdrop: '/src/assets/images/satellite_urban_backdrop_1797050774040.jpg',
  sarSensor: '/src/assets/images/insar_sar_orbital_sensor_1797050774404.jpg',
  interferogram: '/src/assets/images/mintpy_interferogram_preview_1797050774174.jpg',
};

// Deterministic pseudo-random generator for reproducible scientific demonstration curves
function seededNoise(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

const EPOCH_DATES: string[] = [
  '2022-02-14', '2022-04-15', '2022-06-14', '2022-08-13', '2022-10-12', '2022-12-11',
  '2023-02-09', '2023-04-10', '2023-06-09', '2023-08-08', '2023-10-07', '2023-12-06',
  '2024-02-04', '2024-04-04', '2024-06-03', '2024-08-02', '2024-10-01', '2024-11-30',
  '2025-01-29', '2025-03-30', '2025-05-29', '2025-07-28', '2025-09-26', '2025-11-25',
];

function buildTimeSeries(
  seedOffset: number,
  velocityVerticalMmYr: number,
  incidenceAngleDeg: number,
  seasonalAmplitudeMm: number,
  accelerationMmYr2: number,
  baseCoherence: number
): EpochSample[] {
  const cosInc = Math.cos((incidenceAngleDeg * Math.PI) / 180);
  const startTime = new Date(EPOCH_DATES[0]).getTime();

  return EPOCH_DATES.map((date, idx) => {
    const years = (new Date(date).getTime() - startTime) / (365.25 * 24 * 3600 * 1000);
    const seasonal =
      idx === 0 ? 0 : seasonalAmplitudeMm * Math.sin(2 * Math.PI * years + seedOffset * 0.4);
    const noise = idx === 0 ? 0 : seededNoise(seedOffset * 37 + idx * 13) * 1.8;
    const vertical =
      idx === 0
        ? 0
        : velocityVerticalMmYr * years + 0.5 * accelerationMmYr2 * years * years + seasonal + noise;
    const los = vertical * cosInc;
    const atmDelay =
      idx === 0
        ? 0
        : (Math.sin(2 * Math.PI * years + 1.1) * 5.2 + seededNoise(seedOffset * 19 + idx * 7) * 3.4);
    const rawUnwrapped = los + atmDelay;
    const coh = Math.max(
      0.42,
      Math.min(0.99, baseCoherence - years * 0.015 + seededNoise(seedOffset * 11 + idx) * 0.025)
    );

    return {
      date,
      losMm: Number(los.toFixed(2)),
      verticalMm: Number(vertical.toFixed(2)),
      rawUnwrappedMm: Number(rawUnwrapped.toFixed(2)),
      atmosphericDelayMm: Number(atmDelay.toFixed(2)),
      coherence: Number(coh.toFixed(3)),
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
  coh: number;
  elev: number;
  seasonal: number;
  accel: number;
  anomalyFlag?: ObservationPoint['anomalyFlag'];
  isRef?: boolean;
}

function createPoints(seeds: StationSeed[], incidenceAngleDeg: number, regionSalt: number): ObservationPoint[] {
  const cosInc = Math.cos((incidenceAngleDeg * Math.PI) / 180);
  return seeds.map((s, idx) => {
    const ts = buildTimeSeries(regionSalt * 100 + idx + 1, s.velV, incidenceAngleDeg, s.seasonal, s.accel, s.coh);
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

const JAKARTA_SEEDS: StationSeed[] = [
  { id: 'JKT-01', name: 'Muara Baru Seawall', district: 'Penjaringan', lat: -6.1045, lng: 106.7985, landUse: 'Coastal Fill', velV: -114.6, coh: 0.87, elev: 1.2, seasonal: 5.4, accel: -4.2, anomalyFlag: 'Accelerating Subsidence' },
  { id: 'JKT-02', name: 'Pluit Pumping Station', district: 'Penjaringan', lat: -6.1152, lng: 106.7912, landUse: 'Dense Urban', velV: -98.4, coh: 0.91, elev: 1.8, seasonal: 4.8, accel: -2.6, anomalyFlag: 'Accelerating Subsidence' },
  { id: 'JKT-03', name: 'Pantai Indah Kapuk East', district: 'Kamal Muara', lat: -6.1094, lng: 106.7438, landUse: 'Coastal Fill', velV: -86.2, coh: 0.84, elev: 2.1, seasonal: 6.1, accel: -1.9 },
  { id: 'JKT-04', name: 'Cengkareng Industrial Hub', district: 'Cengkareng', lat: -6.1482, lng: 106.7321, landUse: 'Industrial', velV: -74.5, coh: 0.89, elev: 5.4, seasonal: 4.2, accel: -1.5 },
  { id: 'JKT-05', name: 'Tanjung Priok Terminal', district: 'Tanjung Priok', lat: -6.1058, lng: 106.8824, landUse: 'Industrial', velV: -68.9, coh: 0.92, elev: 2.6, seasonal: 3.5, accel: -0.9 },
  { id: 'JKT-06', name: 'Sunter Basin South', district: 'Tanjung Priok', lat: -6.1425, lng: 106.8672, landUse: 'Residential', velV: -54.2, coh: 0.88, elev: 4.0, seasonal: 4.6, accel: -0.6 },
  { id: 'JKT-07', name: 'Ancol Coastal Viaduct', district: 'Pademangan', lat: -6.1228, lng: 106.8355, landUse: 'Transit Corridor', velV: -62.7, coh: 0.86, elev: 2.3, seasonal: 3.9, accel: -1.4, anomalyFlag: 'Differential Gradient' },
  { id: 'JKT-08', name: 'Kota Tua Heritage Block', district: 'Tamansari', lat: -6.1352, lng: 106.8133, landUse: 'Historic Core', velV: -43.8, coh: 0.93, elev: 4.8, seasonal: 3.1, accel: -0.4 },
  { id: 'JKT-09', name: 'Kelapa Gading Depot', district: 'Kelapa Gading', lat: -6.1614, lng: 106.9042, landUse: 'Dense Urban', velV: -49.5, coh: 0.9, elev: 3.7, seasonal: 4.1, accel: -0.7 },
  { id: 'JKT-10', name: 'Cakung Logistics Park', district: 'Cakung', lat: -6.1782, lng: 106.9425, landUse: 'Industrial', velV: -58.3, coh: 0.82, elev: 6.2, seasonal: 5.2, accel: -1.2 },
  { id: 'JKT-11', name: 'Grogol Transit Interchange', district: 'Grogol', lat: -6.1667, lng: 106.7892, landUse: 'Transit Corridor', velV: -39.1, coh: 0.91, elev: 7.5, seasonal: 3.2, accel: -0.2 },
  { id: 'JKT-12', name: 'Monas Civic Plaza', district: 'Gambir', lat: -6.1754, lng: 106.8272, landUse: 'Dense Urban', velV: -22.4, coh: 0.95, elev: 8.9, seasonal: 2.4, accel: 0.1 },
  { id: 'JKT-13', name: 'Sudirman CBD Spine', district: 'Setiabudi', lat: -6.2145, lng: 106.8214, landUse: 'Dense Urban', velV: -17.6, coh: 0.96, elev: 13.5, seasonal: 2.1, accel: 0.0 },
  { id: 'JKT-14', name: 'Kemayoran Runway Axis', district: 'Kemayoran', lat: -6.1538, lng: 106.8511, landUse: 'Residential', velV: -34.2, coh: 0.89, elev: 5.8, seasonal: 3.6, accel: -0.5 },
  { id: 'JKT-15', name: 'Kebayoran Baru Terrace', district: 'Kebayoran Baru', lat: -6.2442, lng: 106.7981, landUse: 'Residential', velV: -9.8, coh: 0.94, elev: 21.0, seasonal: 1.9, accel: 0.2 },
  { id: 'JKT-16', name: 'Depok Bedrock Reference', district: 'Jagakarsa', lat: -6.3185, lng: 106.8254, landUse: 'Residential', velV: -0.4, coh: 0.97, elev: 54.0, seasonal: 0.8, accel: 0.0, isRef: true },
  { id: 'JKT-17', name: 'Marunda Wetland Edge', district: 'Cilincing', lat: -6.1012, lng: 106.9588, landUse: 'Coastal Fill', velV: -79.4, coh: 0.64, elev: 1.5, seasonal: 6.4, accel: -2.1, anomalyFlag: 'Low Coherence Warning' },
  { id: 'JKT-18', name: 'Bekasi West Aquifer Well', district: 'Pondok Ungu', lat: -6.1885, lng: 106.9812, landUse: 'Industrial', velV: -44.7, coh: 0.85, elev: 9.4, seasonal: 4.5, accel: -0.8 },
];

const MEXICO_CITY_SEEDS: StationSeed[] = [
  { id: 'MEX-01', name: 'AICM Terminal 2 Apron', district: 'Venustiano Carranza', lat: 19.4231, lng: -99.0764, landUse: 'Transit Corridor', velV: -178.5, coh: 0.89, elev: 2230, seasonal: 6.8, accel: -5.1, anomalyFlag: 'Accelerating Subsidence' },
  { id: 'MEX-02', name: 'Nezahualcoyotl Lakebed', district: 'Nezahualcoyotl', lat: 19.4024, lng: -99.0145, landUse: 'Dense Urban', velV: -194.2, coh: 0.86, elev: 2228, seasonal: 7.4, accel: -4.8, anomalyFlag: 'Accelerating Subsidence' },
  { id: 'MEX-03', name: 'Iztapalapa Fault Zone', district: 'Iztapalapa', lat: 19.3572, lng: -99.0628, landUse: 'Residential', velV: -146.3, coh: 0.84, elev: 2234, seasonal: 6.2, accel: -3.9, anomalyFlag: 'Differential Gradient' },
  { id: 'MEX-04', name: 'Chalco Lacustrine Core', district: 'Valle de Chalco', lat: 19.2914, lng: -98.9432, landUse: 'Residential', velV: -162.8, coh: 0.79, elev: 2232, seasonal: 7.0, accel: -3.2 },
  { id: 'MEX-05', name: 'Zocalo Cathedral Plaza', district: 'Cuauhtemoc', lat: 19.4326, lng: -99.1332, landUse: 'Historic Core', velV: -88.4, coh: 0.94, elev: 2238, seasonal: 4.5, accel: -1.1 },
  { id: 'MEX-06', name: 'Reforma Angel Corridor', district: 'Cuauhtemoc', lat: 19.4270, lng: -99.1677, landUse: 'Dense Urban', velV: -61.2, coh: 0.95, elev: 2244, seasonal: 3.4, accel: -0.5 },
  { id: 'MEX-07', name: 'Roma Norte Alluvial Rim', district: 'Cuauhtemoc', lat: 19.4184, lng: -99.1628, landUse: 'Dense Urban', velV: -74.6, coh: 0.92, elev: 2241, seasonal: 3.8, accel: -0.8 },
  { id: 'MEX-08', name: 'Tlahuac Metro Viaduct', district: 'Tlahuac', lat: 19.2965, lng: -99.0355, landUse: 'Transit Corridor', velV: -129.4, coh: 0.87, elev: 2233, seasonal: 5.9, accel: -2.4, anomalyFlag: 'Differential Gradient' },
  { id: 'MEX-09', name: 'Gustavo A. Madero Basin', district: 'GAM', lat: 19.4842, lng: -99.1082, landUse: 'Industrial', velV: -112.1, coh: 0.88, elev: 2235, seasonal: 5.1, accel: -1.7 },
  { id: 'MEX-10', name: 'Ecatepec East Plain', district: 'Ecatepec', lat: 19.5528, lng: -99.0264, landUse: 'Industrial', velV: -138.9, coh: 0.83, elev: 2231, seasonal: 5.5, accel: -2.2 },
  { id: 'MEX-11', name: 'Polanco Transition Shelf', district: 'Miguel Hidalgo', lat: 19.4335, lng: -99.1942, landUse: 'Dense Urban', velV: -26.4, coh: 0.96, elev: 2262, seasonal: 2.1, accel: 0.0 },
  { id: 'MEX-12', name: 'Coyoacan Basalt Edge', district: 'Coyoacan', lat: 19.3498, lng: -99.1621, landUse: 'Historic Core', velV: -14.2, coh: 0.95, elev: 2258, seasonal: 1.7, accel: 0.2 },
  { id: 'MEX-13', name: 'Xochimilco Canal Belt', district: 'Xochimilco', lat: 19.2634, lng: -99.1045, landUse: 'Coastal Fill', velV: -98.7, coh: 0.66, elev: 2235, seasonal: 6.5, accel: -1.9, anomalyFlag: 'Low Coherence Warning' },
  { id: 'MEX-14', name: 'UNAM Pedregal Bedrock Ref', district: 'Coyoacan', lat: 19.3264, lng: -99.1815, landUse: 'Dense Urban', velV: -0.3, coh: 0.98, elev: 2296, seasonal: 0.6, accel: 0.0, isRef: true },
  { id: 'MEX-15', name: 'Azcapotzalco Rail Yard', district: 'Azcapotzalco', lat: 19.4864, lng: -99.1842, landUse: 'Industrial', velV: -48.5, coh: 0.91, elev: 2248, seasonal: 3.1, accel: -0.6 },
  { id: 'MEX-16', name: 'Texcoco Lakebed North', district: 'Texcoco', lat: 19.4712, lng: -99.0024, landUse: 'Coastal Fill', velV: -184.0, coh: 0.74, elev: 2226, seasonal: 7.9, accel: -4.1 },
];

const SF_BAY_SEEDS: StationSeed[] = [
  { id: 'SFB-01', name: 'Treasure Island South Fill', district: 'San Francisco', lat: 37.8214, lng: -122.3705, landUse: 'Coastal Fill', velV: -19.8, coh: 0.92, elev: 3.4, seasonal: 2.3, accel: -0.6, anomalyFlag: 'Differential Gradient' },
  { id: 'SFB-02', name: 'Mission Bay Engineered Fill', district: 'San Francisco', lat: 37.7706, lng: -122.3912, landUse: 'Dense Urban', velV: -11.4, coh: 0.95, elev: 4.1, seasonal: 1.8, accel: -0.2 },
  { id: 'SFB-03', name: 'SFO Runway 28R Reclaimed', district: 'San Mateo', lat: 37.6213, lng: -122.3790, landUse: 'Transit Corridor', velV: -15.6, coh: 0.94, elev: 3.8, seasonal: 2.1, accel: -0.4, anomalyFlag: 'Accelerating Subsidence' },
  { id: 'SFB-04', name: 'Foster City Levee Margin', district: 'Foster City', lat: 37.5585, lng: -122.2711, landUse: 'Coastal Fill', velV: -14.2, coh: 0.91, elev: 2.2, seasonal: 2.4, accel: -0.3 },
  { id: 'SFB-05', name: 'Redwood Shores Basin', district: 'Redwood City', lat: 37.5304, lng: -122.2482, landUse: 'Residential', velV: -12.7, coh: 0.9, elev: 2.5, seasonal: 2.6, accel: -0.1 },
  { id: 'SFB-06', name: 'Oakland Port Container Quay', district: 'Oakland', lat: 37.7955, lng: -122.3095, landUse: 'Industrial', velV: -9.8, coh: 0.94, elev: 4.6, seasonal: 1.5, accel: -0.1 },
  { id: 'SFB-07', name: 'Alameda Bay Farm Fill', district: 'Alameda', lat: 37.7345, lng: -122.2442, landUse: 'Coastal Fill', velV: -11.9, coh: 0.91, elev: 2.9, seasonal: 2.0, accel: -0.3 },
  { id: 'SFB-08', name: 'San Jose Aquifer Core', district: 'Santa Clara', lat: 37.3688, lng: -121.9642, landUse: 'Dense Urban', velV: 3.8, coh: 0.93, elev: 21.0, seasonal: 8.4, accel: 0.7, anomalyFlag: 'Seasonal Rebound' },
  { id: 'SFB-09', name: 'Sunnyvale Tech Campus', district: 'Sunnyvale', lat: 37.3964, lng: -122.0256, landUse: 'Industrial', velV: 1.4, coh: 0.95, elev: 14.5, seasonal: 6.9, accel: 0.4, anomalyFlag: 'Seasonal Rebound' },
  { id: 'SFB-10', name: 'Palo Alto Baylands Edge', district: 'Palo Alto', lat: 37.4562, lng: -122.1065, landUse: 'Coastal Fill', velV: -8.6, coh: 0.73, elev: 2.1, seasonal: 3.1, accel: -0.2, anomalyFlag: 'Low Coherence Warning' },
  { id: 'SFB-11', name: 'Financial District High-Rise', district: 'San Francisco', lat: 37.7902, lng: -122.3988, landUse: 'Dense Urban', velV: -7.9, coh: 0.97, elev: 6.8, seasonal: 1.2, accel: -0.1 },
  { id: 'SFB-12', name: 'Hayward Fault Creep Strip', district: 'Fremont', lat: 37.5528, lng: -121.9842, landUse: 'Transit Corridor', velV: -5.4, coh: 0.92, elev: 18.2, seasonal: 2.2, accel: -0.3 },
  { id: 'SFB-13', name: 'Emeryville Marina Fill', district: 'Emeryville', lat: 37.8384, lng: -122.3012, landUse: 'Dense Urban', velV: -10.3, coh: 0.93, elev: 3.1, seasonal: 1.7, accel: -0.2 },
  { id: 'SFB-14', name: 'Twin Peaks Franciscan Ref', district: 'San Francisco', lat: 37.7544, lng: -122.4477, landUse: 'Residential', velV: 0.1, coh: 0.98, elev: 278.0, seasonal: 0.5, accel: 0.0, isRef: true },
  { id: 'SFB-15', name: 'Milpitas Transit Hub', district: 'Milpitas', lat: 37.4104, lng: -121.8912, landUse: 'Transit Corridor', velV: -4.2, coh: 0.91, elev: 12.6, seasonal: 5.8, accel: 0.2 },
  { id: 'SFB-16', name: 'Daly City Coastal Bluff', district: 'Daly City', lat: 37.6879, lng: -122.4702, landUse: 'Residential', velV: -6.1, coh: 0.89, elev: 88.0, seasonal: 1.9, accel: -0.1 },
];

const VENICE_SEEDS: StationSeed[] = [
  { id: 'VCE-01', name: 'San Marco Piazza Quay', district: 'San Marco', lat: 45.4342, lng: 12.3388, landUse: 'Historic Core', velV: -3.9, coh: 0.96, elev: 0.9, seasonal: 1.4, accel: -0.1 },
  { id: 'VCE-02', name: 'Tronchetto Reclaimed Island', district: 'Santa Croce', lat: 45.4414, lng: 12.3065, landUse: 'Coastal Fill', velV: -9.8, coh: 0.93, elev: 1.6, seasonal: 1.9, accel: -0.4, anomalyFlag: 'Differential Gradient' },
  { id: 'VCE-03', name: 'Porto Marghera Terminal', district: 'Marghera', lat: 45.4538, lng: 12.2484, landUse: 'Industrial', velV: -6.4, coh: 0.95, elev: 2.3, seasonal: 1.6, accel: -0.2 },
  { id: 'VCE-04', name: 'Lido Malamocco Barrier', district: 'Lido', lat: 45.3442, lng: 12.3175, landUse: 'Coastal Fill', velV: -11.6, coh: 0.88, elev: 1.4, seasonal: 2.2, accel: -0.6, anomalyFlag: 'Accelerating Subsidence' },
  { id: 'VCE-05', name: 'Chioggia South Lagoon', district: 'Chioggia', lat: 45.2206, lng: 12.2794, landUse: 'Historic Core', velV: -13.2, coh: 0.89, elev: 1.1, seasonal: 2.4, accel: -0.5, anomalyFlag: 'Accelerating Subsidence' },
  { id: 'VCE-06', name: 'Murano Glassworks Quay', district: 'Murano', lat: 45.4585, lng: 12.3568, landUse: 'Historic Core', velV: -5.1, coh: 0.94, elev: 1.2, seasonal: 1.5, accel: -0.1 },
  { id: 'VCE-07', name: 'Burano Northern Shoal', district: 'Burano', lat: 45.4854, lng: 12.4167, landUse: 'Historic Core', velV: -7.4, coh: 0.9, elev: 1.0, seasonal: 1.8, accel: -0.2 },
  { id: 'VCE-08', name: 'Ponte della Liberta Causeway', district: 'Cannaregio', lat: 45.4582, lng: 12.2952, landUse: 'Transit Corridor', velV: -4.8, coh: 0.95, elev: 2.8, seasonal: 1.2, accel: -0.1 },
  { id: 'VCE-09', name: 'Marco Polo Airport Apron', district: 'Tessera', lat: 45.5053, lng: 12.3519, landUse: 'Transit Corridor', velV: -8.3, coh: 0.94, elev: 2.1, seasonal: 2.0, accel: -0.3 },
  { id: 'VCE-10', name: 'Giudecca Maritime Basin', district: 'Dorsoduro', lat: 45.4258, lng: 12.3228, landUse: 'Historic Core', velV: -4.3, coh: 0.96, elev: 1.3, seasonal: 1.3, accel: -0.1 },
  { id: 'VCE-11', name: 'Punta Sabbioni MOSE Inlet', district: 'Cavallino', lat: 45.4426, lng: 12.4264, landUse: 'Coastal Fill', velV: -10.5, coh: 0.85, elev: 1.5, seasonal: 2.5, accel: -0.4 },
  { id: 'VCE-12', name: 'Mestre Mainland Core', district: 'Mestre', lat: 45.4908, lng: 12.2425, landUse: 'Dense Urban', velV: -2.1, coh: 0.96, elev: 4.5, seasonal: 1.1, accel: 0.0 },
  { id: 'VCE-13', name: 'Mogliano Veneto Stable Ref', district: 'Treviso Border', lat: 45.5582, lng: 12.2381, landUse: 'Residential', velV: -0.2, coh: 0.98, elev: 8.4, seasonal: 0.6, accel: 0.0, isRef: true },
  { id: 'VCE-14', name: 'Sant Erasmo Tidal Flat', district: 'Lagoon East', lat: 45.4622, lng: 12.4095, landUse: 'Coastal Fill', velV: -8.9, coh: 0.67, elev: 0.9, seasonal: 2.8, accel: -0.3, anomalyFlag: 'Low Coherence Warning' },
];

const HOUSTON_SEEDS: StationSeed[] = [
  { id: 'HOU-01', name: 'Katy Aquifer Depression', district: 'Katy', lat: 29.7858, lng: -95.8245, landUse: 'Residential', velV: -31.4, coh: 0.91, elev: 43.0, seasonal: 4.8, accel: -1.3, anomalyFlag: 'Accelerating Subsidence' },
  { id: 'HOU-02', name: 'Jersey Village Bowl', district: 'NW Harris', lat: 29.8877, lng: -95.5630, landUse: 'Residential', velV: -28.6, coh: 0.92, elev: 34.2, seasonal: 4.5, accel: -1.1, anomalyFlag: 'Accelerating Subsidence' },
  { id: 'HOU-03', name: 'Cypress Creek Corridor', district: 'Cypress', lat: 29.9691, lng: -95.6972, landUse: 'Residential', velV: -24.2, coh: 0.89, elev: 46.5, seasonal: 4.2, accel: -0.9 },
  { id: 'HOU-04', name: 'The Woodlands South', district: 'Montgomery', lat: 30.1412, lng: -95.4613, landUse: 'Dense Urban', velV: -22.8, coh: 0.87, elev: 41.0, seasonal: 3.9, accel: -0.8 },
  { id: 'HOU-05', name: 'Long Point Fault Scarp', district: 'Spring Branch', lat: 29.7985, lng: -95.5242, landUse: 'Transit Corridor', velV: -17.9, coh: 0.94, elev: 24.5, seasonal: 3.1, accel: -0.7, anomalyFlag: 'Differential Gradient' },
  { id: 'HOU-06', name: 'Energy Corridor West', district: 'West Houston', lat: 29.7824, lng: -95.6312, landUse: 'Dense Urban', velV: -20.5, coh: 0.95, elev: 28.4, seasonal: 3.6, accel: -0.6 },
  { id: 'HOU-07', name: 'Baytown Coastal Industrial', district: 'Baytown', lat: 29.7355, lng: -94.9774, landUse: 'Industrial', velV: -11.4, coh: 0.93, elev: 8.5, seasonal: 2.5, accel: -0.2 },
  { id: 'HOU-08', name: 'Pasadena Ship Channel', district: 'Pasadena', lat: 29.7112, lng: -95.1825, landUse: 'Industrial', velV: -9.2, coh: 0.94, elev: 9.8, seasonal: 2.3, accel: -0.1 },
  { id: 'HOU-09', name: 'Clear Lake / NASA Basin', district: 'Clear Lake', lat: 29.5588, lng: -95.0932, landUse: 'Dense Urban', velV: -8.6, coh: 0.92, elev: 6.4, seasonal: 2.1, accel: -0.1 },
  { id: 'HOU-10', name: 'Galveston Causeway', district: 'Galveston', lat: 29.2982, lng: -94.8895, landUse: 'Transit Corridor', velV: -10.9, coh: 0.86, elev: 2.4, seasonal: 2.8, accel: -0.3 },
  { id: 'HOU-11', name: 'Downtown Houston Core', district: 'Central', lat: 29.7604, lng: -95.3698, landUse: 'Dense Urban', velV: -4.8, coh: 0.97, elev: 15.2, seasonal: 1.7, accel: 0.0 },
  { id: 'HOU-12', name: 'Sugar Land Alluvial Fan', district: 'Fort Bend', lat: 29.6197, lng: -95.6349, landUse: 'Residential', velV: -14.3, coh: 0.91, elev: 29.8, seasonal: 3.4, accel: -0.4 },
  { id: 'HOU-13', name: 'Brazos Bend Marsh Fringe', district: 'Fort Bend South', lat: 29.5125, lng: -95.5521, landUse: 'Coastal Fill', velV: -13.1, coh: 0.65, elev: 19.0, seasonal: 4.1, accel: -0.3, anomalyFlag: 'Low Coherence Warning' },
  { id: 'HOU-14', name: 'Houston East Stable Ref', district: 'Northeast Harris', lat: 29.8452, lng: -95.1528, landUse: 'Residential', velV: -0.3, coh: 0.97, elev: 16.5, seasonal: 0.7, accel: 0.0, isRef: true },
];

export const INITIAL_REGIONS: RegionDataset[] = [
  {
    id: 'jakarta-basin',
    name: 'Jakarta Metropolitan Basin',
    city: 'Jakarta',
    country: 'Indonesia',
    provenance: 'demonstration',
    satelliteSource: 'Sentinel-1A/B IW (C-band, 5.55 cm)',
    orbitTrack: 'Ascending Track 098 / Frame 1165',
    incidenceAngleDeg: 38.4,
    wavelengthCm: 5.55,
    center: [-6.165, 106.845],
    defaultZoom: 11,
    monitoredAreaKm2: 662.4,
    monitoringStart: EPOCH_DATES[0],
    monitoringEnd: EPOCH_DATES[EPOCH_DATES.length - 1],
    epochCount: EPOCH_DATES.length,
    interferogramCount: 84,
    processingStatus: 'Demonstration Baseline',
    fileName: 'jakarta_s1_asc098_demo_mintpy.h5',
    fileFormat: 'HDF5 / MintPy SBAS Schema (Demonstration)',
    fileSizeMb: 412.6,
    geologicalSummary:
      'Quaternary alluvial and marine clay deposits subject to deep aquifer groundwater extraction and coastal infrastructure loading across North Jakarta.',
    referencePointId: 'JKT-16',
    points: createPoints(JAKARTA_SEEDS, 38.4, 1),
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
        geophysicalContext: 'Intensive deep aquifer depletion combined with Holocene marine clay consolidation behind coastal flood defenses.',
      },
      {
        id: 'HS-JKT-2',
        name: 'Cengkareng–PIK Industrial Sector',
        lat: -6.1288,
        lng: 106.7380,
        radiusMeters: 2900,
        maxVelocityMmYr: -86.2,
        maxCumulativeMm: -332.1,
        affectedAreaKm2: 26.4,
        priority: 'Elevated',
        geophysicalContext: 'Industrial groundwater pumping and compressible reclaimed coastal plain deposits.',
      },
      {
        id: 'HS-JKT-3',
        name: 'Tanjung Priok–Marunda Port Corridor',
        lat: -6.1035,
        lng: 106.9206,
        radiusMeters: 3100,
        maxVelocityMmYr: -79.4,
        maxCumulativeMm: -311.5,
        affectedAreaKm2: 29.8,
        priority: 'Elevated',
        geophysicalContext: 'Port terminal surcharge loading over soft coastal estuarine sediments.',
      },
    ],
  },
  {
    id: 'mexico-city-basin',
    name: 'Mexico City Lacustrine Basin',
    city: 'Mexico City',
    country: 'Mexico',
    provenance: 'demonstration',
    satelliteSource: 'Sentinel-1A/B IW (C-band, 5.55 cm)',
    orbitTrack: 'Descending Track 143 / Frame 526',
    incidenceAngleDeg: 39.2,
    wavelengthCm: 5.55,
    center: [19.405, -99.085],
    defaultZoom: 11,
    monitoredAreaKm2: 1485.0,
    monitoringStart: EPOCH_DATES[0],
    monitoringEnd: EPOCH_DATES[EPOCH_DATES.length - 1],
    epochCount: EPOCH_DATES.length,
    interferogramCount: 92,
    processingStatus: 'Demonstration Baseline',
    fileName: 'cdmx_s1_dsc143_demo_mintpy.h5',
    fileFormat: 'HDF5 / MintPy SBAS Schema (Demonstration)',
    fileSizeMb: 538.2,
    geologicalSummary:
      'Former Lake Texcoco high-porosity volcanic clay aquitard undergoing sustained pore-pressure reduction and inelastic compaction.',
    referencePointId: 'MEX-14',
    points: createPoints(MEXICO_CITY_SEEDS, 39.2, 2),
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
        geophysicalContext: 'Thick lacustrine montmorillonite clay consolidation driven by regional aquifer overdraft.',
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
        geophysicalContext: 'Sharp transition between rigid volcanic foothills and compressible lakebed clays creating high horizontal strain gradients.',
      },
      {
        id: 'HS-MEX-3',
        name: 'Historic Zocalo Basin Center',
        lat: 19.4326,
        lng: -99.1332,
        radiusMeters: 2600,
        maxVelocityMmYr: -88.4,
        maxCumulativeMm: -341.2,
        affectedAreaKm2: 21.2,
        priority: 'Elevated',
        geophysicalContext: 'Ongoing consolidation beneath historic masonry urban core.',
      },
    ],
  },
  {
    id: 'sf-bay-silicon-valley',
    name: 'San Francisco Bay & Silicon Valley',
    city: 'San Francisco',
    country: 'USA',
    provenance: 'demonstration',
    satelliteSource: 'Sentinel-1A IW (C-band, 5.55 cm)',
    orbitTrack: 'Descending Track 042 / Frame 467',
    incidenceAngleDeg: 36.8,
    wavelengthCm: 5.55,
    center: [37.645, -122.24],
    defaultZoom: 10,
    monitoredAreaKm2: 1840.5,
    monitoringStart: EPOCH_DATES[0],
    monitoringEnd: EPOCH_DATES[EPOCH_DATES.length - 1],
    epochCount: EPOCH_DATES.length,
    interferogramCount: 78,
    processingStatus: 'Demonstration Baseline',
    fileName: 'sfbay_s1_dsc042_demo_mintpy.h5',
    fileFormat: 'HDF5 / MintPy SBAS Schema (Demonstration)',
    fileSizeMb: 486.0,
    geologicalSummary:
      'Holocene Bay Mud and engineered coastal landfills experiencing localized consolidation alongside seasonal elastic aquifer cycling in Santa Clara Valley.',
    referencePointId: 'SFB-14',
    points: createPoints(SF_BAY_SEEDS, 36.8, 3),
    hotspots: [
      {
        id: 'HS-SFB-1',
        name: 'Treasure Island & Mission Bay Engineered Fill',
        lat: 37.7960,
        lng: -122.3808,
        radiusMeters: 2800,
        maxVelocityMmYr: -19.8,
        maxCumulativeMm: -78.4,
        affectedAreaKm2: 24.6,
        priority: 'Moderate',
        geophysicalContext: 'Secondary compression of hydraulic sand fill overlying soft Holocene Bay Mud.',
      },
      {
        id: 'HS-SFB-2',
        name: 'SFO–Foster City Perimeter Levee',
        lat: 37.5899,
        lng: -122.3250,
        radiusMeters: 3500,
        maxVelocityMmYr: -15.6,
        maxCumulativeMm: -61.8,
        affectedAreaKm2: 38.4,
        priority: 'Moderate',
        geophysicalContext: 'Reclaimed tidal marsh consolidation relevant to long-term coastal flood exposure modeling.',
      },
      {
        id: 'HS-SFB-3',
        name: 'Santa Clara Valley Elastic Aquifer Zone',
        lat: 37.3826,
        lng: -121.9949,
        radiusMeters: 4200,
        maxVelocityMmYr: 3.8,
        maxCumulativeMm: 16.5,
        affectedAreaKm2: 55.2,
        priority: 'Low',
        geophysicalContext: 'Managed groundwater recharge producing net minor uplift with prominent +/-8 mm seasonal oscillation.',
      },
    ],
  },
  {
    id: 'venice-lagoon',
    name: 'Venice Lagoon & Mestre Corridor',
    city: 'Venice',
    country: 'Italy',
    provenance: 'demonstration',
    satelliteSource: 'Sentinel-1A/B + COSMO-SkyMed Reference Profile',
    orbitTrack: 'Ascending Track 117 / Frame 144',
    incidenceAngleDeg: 34.5,
    wavelengthCm: 5.55,
    center: [45.438, 12.318],
    defaultZoom: 11,
    monitoredAreaKm2: 550.2,
    monitoringStart: EPOCH_DATES[0],
    monitoringEnd: EPOCH_DATES[EPOCH_DATES.length - 1],
    epochCount: EPOCH_DATES.length,
    interferogramCount: 88,
    processingStatus: 'Demonstration Baseline',
    fileName: 'venice_s1_asc117_demo_mintpy.h5',
    fileFormat: 'HDF5 / MintPy SBAS Schema (Demonstration)',
    fileSizeMb: 324.8,
    geologicalSummary:
      'Northern Adriatic alluvial lagoon exhibiting millimetric natural compaction with higher localized rates along barrier islands and recent fill margins.',
    referencePointId: 'VCE-13',
    points: createPoints(VENICE_SEEDS, 34.5, 4),
    hotspots: [
      {
        id: 'HS-VCE-1',
        name: 'Chioggia–Malamocco Barrier Margin',
        lat: 45.2824,
        lng: 12.2984,
        radiusMeters: 3400,
        maxVelocityMmYr: -13.2,
        maxCumulativeMm: -53.0,
        affectedAreaKm2: 36.0,
        priority: 'Moderate',
        geophysicalContext: 'Natural consolidation of young Holocene lagoon-edge sediments and coastal inlet structures.',
      },
      {
        id: 'HS-VCE-2',
        name: 'Tronchetto & Maritime Port Margin',
        lat: 45.4414,
        lng: 12.3065,
        radiusMeters: 1800,
        maxVelocityMmYr: -9.8,
        maxCumulativeMm: -39.4,
        affectedAreaKm2: 10.2,
        priority: 'Moderate',
        geophysicalContext: 'Localized differential settlement on 20th-century artificial island fill relative to historic timber-pile core.',
      },
    ],
  },
  {
    id: 'houston-galveston',
    name: 'Houston–Galveston Coastal Corridor',
    city: 'Houston',
    country: 'USA',
    provenance: 'demonstration',
    satelliteSource: 'Sentinel-1A IW (C-band, 5.55 cm)',
    orbitTrack: 'Ascending Track 034 / Frame 092',
    incidenceAngleDeg: 37.9,
    wavelengthCm: 5.55,
    center: [29.775, -95.485],
    defaultZoom: 10,
    monitoredAreaKm2: 2410.0,
    monitoringStart: EPOCH_DATES[0],
    monitoringEnd: EPOCH_DATES[EPOCH_DATES.length - 1],
    epochCount: EPOCH_DATES.length,
    interferogramCount: 80,
    processingStatus: 'Demonstration Baseline',
    fileName: 'houston_s1_asc034_demo_mintpy.h5',
    fileFormat: 'HDF5 / MintPy SBAS Schema (Demonstration)',
    fileSizeMb: 512.4,
    geologicalSummary:
      'Chicot and Evangeline aquifer-system clay compaction in northwest suburban corridors intersected by active Gulf Coast growth faults.',
    referencePointId: 'HOU-14',
    points: createPoints(HOUSTON_SEEDS, 37.9, 5),
    hotspots: [
      {
        id: 'HS-HOU-1',
        name: 'Katy–Jersey Village Aquifer Bowl',
        lat: 29.8368,
        lng: -95.6938,
        radiusMeters: 5200,
        maxVelocityMmYr: -31.4,
        maxCumulativeMm: -126.5,
        affectedAreaKm2: 84.9,
        priority: 'Elevated',
        geophysicalContext: 'Ongoing Chicot/Evangeline groundwater withdrawal causing inelastic clay bed compaction across rapidly urbanizing northwest Harris County.',
      },
      {
        id: 'HS-HOU-2',
        name: 'Long Point Active Growth Fault Corridor',
        lat: 29.7985,
        lng: -95.5242,
        radiusMeters: 2800,
        maxVelocityMmYr: -17.9,
        maxCumulativeMm: -72.1,
        affectedAreaKm2: 24.6,
        priority: 'Moderate',
        geophysicalContext: 'Differential aseismic creep across the Long Point–Eureka Heights fault trace.',
      },
    ],
  },
];

export const INSAR_WORKFLOW_STAGES: WorkflowStage[] = [
  {
    step: 1,
    id: 'sar-acquisition',
    title: 'SAR Data Acquisition',
    mintpyModule: 'prep_hyp3.py / prep_aria.py',
    inputProduct: 'Sentinel-1 IW SLC Stack (VV Polarization)',
    outputProduct: 'Coregistered SLC Burst Archive',
    equation: 'R(t) = c · τ(t) / 2',
    scientificExplanation:
      'Spaceborne Synthetic Aperture Radar transmits coherent microwave pulses (C-band, λ = 5.55 cm for Sentinel-1) along a repeat-pass sun-synchronous orbit. Each pixel records both backscatter amplitude and radar phase proportional to two-way sensor-to-target slant range.',
    qualityMetric: 'Perpendicular Baseline |B⊥| < 200 m',
    typicalDuration: '12–18 min (ASF HyP3 / ARIA ingest)',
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
      'Complex conjugate multiplication of two coregistered SAR scenes yields an interferogram whose phase difference captures ground motion, topography, atmospheric delay, and orbital ramps. Topographic phase is removed using a high-resolution DEM (Copernicus GLO-30 / SRTM).',
    qualityMetric: 'Spatial Coherence γ̄ ≥ 0.65 across urban blocks',
    typicalDuration: '8–14 min per 80-pair SBAS network',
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
      'Because radar phase wraps every half-wavelength (2.77 cm for C-band), SNAPHU or MCF resolves integer 2π ambiguities across coherent scatterers. MintPy then repairs residual unwrapping jumps using connected-component bridging and triangular phase-closure checks.',
    qualityMetric: 'Zero Closure Phase Triplets > 94%',
    typicalDuration: '4–7 min (bridging + phase_closure)',
  },
  {
    step: 4,
    id: 'atmospheric-correction',
    title: 'Atmospheric & Topographic Correction',
    mintpyModule: 'correct_tropo.py / correct_topography.py',
    inputProduct: 'Raw Inverted Time-Series + ERA5 Reanalysis',
    outputProduct: 'timeseries_ERA5_demErr.h5',
    equation: 'φ_clean = φ_raw − φ_tropo(ERA5) − φ_ramp − K_topo · Δz',
    scientificExplanation:
      'Tropospheric water vapor and pressure gradients introduce centimeter-scale phase delays that mimic ground motion. MintPy integrates PyAPS with ECMWF ERA5 weather reanalysis models, removes residual orbital phase ramps, and estimates DEM elevation errors.',
    qualityMetric: 'Tropospheric RMS Reduction: 35–58%',
    typicalDuration: '3–6 min (ERA5 delay integration)',
  },
  {
    step: 5,
    id: 'timeseries-analysis',
    title: 'SBAS Time-Series Inversion',
    mintpyModule: 'invert_network.py / reference_point.py',
    inputProduct: 'Redundant Unwrapped Network Stack',
    outputProduct: 'timeseries.h5 & temporalCoherence.h5',
    equation: 'd̂ = (Aᵀ W A)⁻¹ Aᵀ W Δφ_unw',
    scientificExplanation:
      'MintPy solves an overdetermined weighted least-squares inversion across the redundant interferogram network relative to a stable bedrock reference point. Temporal coherence is computed from phase inversion residuals to mask unreliable pixels.',
    qualityMetric: 'Temporal Coherence γ_temp ≥ 0.70',
    typicalDuration: '2–5 min (var-weighted WLS)',
  },
  {
    step: 6,
    id: 'velocity-estimation',
    title: 'Velocity & Projection Estimation',
    mintpyModule: 'timeseries2velocity.py',
    inputProduct: 'Corrected Time-Series Displacement Cube',
    outputProduct: 'velocity.h5 (LOS & Vertical mm/yr)',
    equation: 'v_vert ≈ v_LOS / cos(θ_inc)   (assuming negligible horizontal motion)',
    scientificExplanation:
      'Linear regression (with optional annual/semi-annual seasonal harmonics and step functions) fits mean Line-of-Sight displacement velocity and formal standard deviation per pixel. Vertical velocity is approximated via incidence angle cos(θ) projection when horizontal motion is minor.',
    qualityMetric: 'Velocity Std Error σ_v < 1.8 mm/yr',
    typicalDuration: '< 1 min',
  },
  {
    step: 7,
    id: 'deformation-visualization',
    title: 'Deformation Visualization & Intelligence',
    mintpyModule: 'save_kmz.py / save_gdal.py / GEOINSIGHT UI',
    inputProduct: 'velocity.h5, timeseries.h5, geometryRadar.h5',
    outputProduct: 'GeoTIFF, GeoJSON, Interactive Maps & 3D Mesh',
    equation: 'Geo-referenced PS/SBAS Grids + AI Anomaly Diagnostics',
    scientificExplanation:
      'Geocoded displacement products are exported via GDAL/Rasterio/GeoPandas into web-ready spatial layers, comparative multi-station time-series charts, 3D urban elevation meshes, and AI-assisted hotspot priority assessments for decision support.',
    qualityMetric: 'WGS84 EPSG:4326 Geocoding Accuracy < 15 m',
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
      avgVelocityMmYr: 0,
      avgCoherence: 0,
      hotspotCount: region.hotspots.length,
    };
  }
  const minVel = Math.min(...pts.map((p) => p.velocityVerticalMmYr));
  const minCum = Math.min(...pts.map((p) => p.cumulativeVerticalMm));
  const avgVel = pts.reduce((acc, p) => acc + p.velocityVerticalMmYr, 0) / count;
  const avgCoh = pts.reduce((acc, p) => acc + p.temporalCoherence, 0) / count;

  return {
    maxCumulativeMm: Number(minCum.toFixed(1)),
    maxSubsidenceVelMmYr: Number(minVel.toFixed(1)),
    avgVelocityMmYr: Number(avgVel.toFixed(1)),
    avgCoherence: Number(avgCoh.toFixed(3)),
    hotspotCount: region.hotspots.length,
  };
}
