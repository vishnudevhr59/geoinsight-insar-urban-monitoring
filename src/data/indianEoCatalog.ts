import { SensorMissionId } from '../types/insar';

export type BhoonidhiProductLevel =
  | 'L1-RSLC'
  | 'L2-GSLC'
  | 'L2-GCOV'
  | 'L2-GUNW'
  | 'MRS-SLC'
  | 'GEO-L2A'
  | 'IW-TOPSAR';

export interface BhoonidhiGranule {
  id: string;
  granuleName: string;
  missionLabel:
    | 'NISAR L-Band'
    | 'NISAR S-Band'
    | 'EOS-04 (RISAT-1A)'
    | 'EOS-05 (GEO Sept 2026)'
    | 'Sentinel-1 IW TOPSAR';
  missionId: SensorMissionId;
  productLevel: BhoonidhiProductLevel;
  baselineVersion: string;
  regionId: string;
  corridorName: string;
  pathFrame: string;
  incidenceDeg: number;
  polarization: 'HH/HV' | 'VV/VH' | 'HH/VV' | 'RH/RV' | 'GEO-VNIR/SWIR';
  orbitDirection: 'Ascending' | 'Descending' | 'Geosynchronous';
  acquisitionDate: string;
  fileSizeGb: number;
  cloudFreeRadar: boolean;
  bhoonidhiCollection: string;
  polDecompNote?: string;
}

export const BHOONIDHI_GRANULES: BhoonidhiGranule[] = [
  {
    id: 'BHN-01',
    granuleName: 'NISAR_L2_PR_GUNW_042_142_A_041_2005_DHDH_A_20250214T004218_v1.4.0.h5',
    missionLabel: 'NISAR L-Band',
    missionId: 'nisar-l',
    productLevel: 'L2-GUNW',
    baselineVersion: 'Baseline v1.4.0',
    regionId: 'bengaluru-metro-aquifer',
    corridorName: 'Bengaluru Urban Corridor (Metro & Aquifer)',
    pathFrame: 'Track 142 / Frame 041',
    incidenceDeg: 35.8,
    polarization: 'HH/HV',
    orbitDirection: 'Ascending',
    acquisitionDate: '2025-02-14',
    fileSizeGb: 3.12,
    cloudFreeRadar: true,
    bhoonidhiCollection: 'NISAR_L2_GUNW_IMGEOS',
  },
  {
    id: 'BHN-02',
    granuleName: 'EOS04_MRS_SLC_089_214_A_20250209_RHRV_NRSC_IMGEOS.h5',
    missionLabel: 'EOS-04 (RISAT-1A)',
    missionId: 'eos04-c',
    productLevel: 'MRS-SLC',
    baselineVersion: 'IMGEOS v3.2',
    regionId: 'bengaluru-metro-aquifer',
    corridorName: 'Bengaluru Namma Metro Phase 2/3 ZOI',
    pathFrame: 'Path 089 / Row 214',
    incidenceDeg: 35.4,
    polarization: 'RH/RV',
    orbitDirection: 'Ascending',
    acquisitionDate: '2025-02-09',
    fileSizeGb: 2.18,
    cloudFreeRadar: true,
    bhoonidhiCollection: 'EOS04_RISAT1A_MRS',
  },
  {
    id: 'BHN-03',
    granuleName: 'NISAR_L2_PR_GUNW_063_102_D_088_2005_DHDH_A_20250211T125804_v1.4.0.h5',
    missionLabel: 'NISAR L-Band',
    missionId: 'nisar-l',
    productLevel: 'L2-GUNW',
    baselineVersion: 'Baseline v1.4.0',
    regionId: 'joshimath-himalayan-slope',
    corridorName: 'Joshimath–Badrinath 9-Ward Slope Sector',
    pathFrame: 'Track 063 / Frame 102',
    incidenceDeg: 36.3,
    polarization: 'HH/HV',
    orbitDirection: 'Descending',
    acquisitionDate: '2025-02-11',
    fileSizeGb: 4.24,
    cloudFreeRadar: true,
    bhoonidhiCollection: 'NISAR_L2_GUNW_IMGEOS',
  },
  {
    id: 'BHN-04',
    granuleName: 'NISAR_S2_PR_GCOV_091_024_A_018_4005_CHCV_S_20250213T002811_v1.4.0.h5',
    missionLabel: 'NISAR S-Band',
    missionId: 'nisar-s',
    productLevel: 'L2-GCOV',
    baselineVersion: 'Baseline v1.4.0',
    regionId: 'nagapattinam-brahmaputra-floodplain',
    corridorName: 'Nagapattinam & Brahmaputra Floodplain',
    pathFrame: 'Track 091 / Frame 024',
    incidenceDeg: 35.5,
    polarization: 'RH/RV',
    orbitDirection: 'Ascending',
    acquisitionDate: '2025-02-13',
    fileSizeGb: 3.74,
    cloudFreeRadar: true,
    bhoonidhiCollection: 'NISAR_S_L2_GCOV_SAC',
    polDecompNote: 'Compact Hybrid Pol (RH/RV) ready for SAC MIDAS M-Delta Even/Volume/Odd decomposition.',
  },
  {
    id: 'BHN-05',
    granuleName: 'NISAR_L1_PR_RSLC_077_073_D_044_2005_DHDH_A_20250210T124109_v1.4.0.h5',
    missionLabel: 'NISAR L-Band',
    missionId: 'nisar-l',
    productLevel: 'L1-RSLC',
    baselineVersion: 'Baseline v1.4.0',
    regionId: 'jharia-coalfield',
    corridorName: 'Jharia Coalfield Underground Mining Bowl',
    pathFrame: 'Track 077 / Frame 073',
    incidenceDeg: 36.0,
    polarization: 'HH/HV',
    orbitDirection: 'Descending',
    acquisitionDate: '2025-02-10',
    fileSizeGb: 4.65,
    cloudFreeRadar: true,
    bhoonidhiCollection: 'NISAR_L1_RSLC_IMGEOS',
  },
  {
    id: 'BHN-06',
    granuleName: 'EOS04_MRS_SLC_108_165_A_20250208_VVVH_NRSC_IMGEOS.h5',
    missionLabel: 'EOS-04 (RISAT-1A)',
    missionId: 'eos04-c',
    productLevel: 'MRS-SLC',
    baselineVersion: 'IMGEOS v3.2',
    regionId: 'jharia-coalfield',
    corridorName: 'Jharia Coalfield Bastacolla–Lodna Seam',
    pathFrame: 'Path 108 / Row 165',
    incidenceDeg: 35.3,
    polarization: 'VV/VH',
    orbitDirection: 'Ascending',
    acquisitionDate: '2025-02-08',
    fileSizeGb: 2.41,
    cloudFreeRadar: true,
    bhoonidhiCollection: 'EOS04_RISAT1A_MRS',
  },
  {
    id: 'BHN-07',
    granuleName: 'S1A_IW_SLC__1SDV_20250212T005114_P129_F098_TOPSAR_VVVH.zip',
    missionLabel: 'Sentinel-1 IW TOPSAR',
    missionId: 'sentinel1-c',
    productLevel: 'IW-TOPSAR',
    baselineVersion: 'IPF v3.81',
    regionId: 'joshimath-himalayan-slope',
    corridorName: 'Joshimath–Vishnuprayag Alaknanda Basin',
    pathFrame: 'Path 129 / Frame 098',
    incidenceDeg: 35.6,
    polarization: 'VV/VH',
    orbitDirection: 'Descending',
    acquisitionDate: '2025-02-12',
    fileSizeGb: 4.36,
    cloudFreeRadar: true,
    bhoonidhiCollection: 'COPERNICUS_S1_IW_MIRROR',
  },
  {
    id: 'BHN-08',
    granuleName: 'NISAR_S2_PR_GSLC_118_057_A_019_4005_DHDH_S_20250213T011402_v1.4.0.h5',
    missionLabel: 'NISAR S-Band',
    missionId: 'nisar-s',
    productLevel: 'L2-GSLC',
    baselineVersion: 'Baseline v1.4.0',
    regionId: 'mumbai-coastal-subsidence',
    corridorName: 'Mumbai BKC, Ulwe & Back Bay Reclaimed Fill',
    pathFrame: 'Track 118 / Frame 057',
    incidenceDeg: 35.9,
    polarization: 'HH/HV',
    orbitDirection: 'Ascending',
    acquisitionDate: '2025-02-13',
    fileSizeGb: 3.68,
    cloudFreeRadar: true,
    bhoonidhiCollection: 'NISAR_S_L2_GSLC_SAC',
  },
  {
    id: 'BHN-09',
    granuleName: 'EOS05_GISAT_GEO_L2A_JOSHIMATH_TRIGGER_20261018T0630Z_IMGEOS.h5',
    missionLabel: 'EOS-05 (GEO Sept 2026)',
    missionId: 'eos05-geo',
    productLevel: 'GEO-L2A',
    baselineVersion: 'GEO Ops v1.2 (Sept 2026)',
    regionId: 'joshimath-himalayan-slope',
    corridorName: 'Joshimath–Badrinath Sub-Daily Slope Trigger',
    pathFrame: 'GEO Slot 82.5°E / Frame UK-04',
    incidenceDeg: 34.5,
    polarization: 'GEO-VNIR/SWIR',
    orbitDirection: 'Geosynchronous',
    acquisitionDate: '2026-10-18',
    fileSizeGb: 1.42,
    cloudFreeRadar: false,
    bhoonidhiCollection: 'EOS05_GEO_RAPID_ALERT',
    polDecompNote: '30-min geosynchronous optical/SWIR disaster alert cross-cued with NISAR L2-GUNW slope creep.',
  },
  {
    id: 'BHN-10',
    granuleName: 'EOS05_GISAT_GEO_L2A_JHARIA_THERMAL_20261019T0800Z_IMGEOS.h5',
    missionLabel: 'EOS-05 (GEO Sept 2026)',
    missionId: 'eos05-geo',
    productLevel: 'GEO-L2A',
    baselineVersion: 'GEO Ops v1.2 (Sept 2026)',
    regionId: 'jharia-coalfield',
    corridorName: 'Jharia Coalfield Sub-Daily Crack & Thermal Cue',
    pathFrame: 'GEO Slot 82.5°E / Frame JH-02',
    incidenceDeg: 34.5,
    polarization: 'GEO-VNIR/SWIR',
    orbitDirection: 'Geosynchronous',
    acquisitionDate: '2026-10-19',
    fileSizeGb: 1.28,
    cloudFreeRadar: false,
    bhoonidhiCollection: 'EOS05_GEO_RAPID_ALERT',
    polDecompNote: 'Sub-daily coal-seam thermal anomaly & surface fissure monitoring paired with NISAR L1-RSLC.',
  },
];

// =============================================================================
// BHUVAN / VEDAS INFRASTRUCTURE & HYDRO-CORRIDOR OVERLAY GEOMETRIES
// =============================================================================

export interface BhuvanPolylineOverlay {
  id: string;
  name: string;
  portalSource: 'Bhuvan WMS' | 'VEDAS Hydro' | 'SAC MIDAS';
  color: string;
  dashArray?: string;
  coordinates: [number, number][];
  detail: string;
}

export interface BhuvanPolygonOverlay {
  id: string;
  name: string;
  portalSource: 'Bhuvan WMS' | 'VEDAS Hydro' | 'SAC MIDAS';
  fillColor: string;
  strokeColor: string;
  coordinates: [number, number][];
  detail: string;
}

export interface MosdacPwvCell {
  id: string;
  label: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  pwvMm: number;
  zenithWetDelayCm: number;
}

export interface MDeltaPolarimetricProfile {
  evenBouncePct: number;
  volumeBouncePct: number;
  oddBouncePct: number;
  productCode: string;
  summary: string;
  c3T3Matrix: {
    t11Db: number;
    t22Db: number;
    t33Db: number;
    entropyH: number;
    anisotropyA: number;
    meanAlphaDeg: number;
  };
}

export interface RegionIndianEoLayers {
  polylines: BhuvanPolylineOverlay[];
  polygons: BhuvanPolygonOverlay[];
  mosdacPwv: MosdacPwvCell[];
  pwvSummary: {
    meanPwvMm: number;
    maxWetDelayCm: number;
    sensorSource: string;
  };
  mDeltaProfile?: MDeltaPolarimetricProfile;
}

export const REGION_INDIAN_EO_LAYERS: Record<string, RegionIndianEoLayers> = {
  'bengaluru-metro-aquifer': {
    polylines: [
      {
        id: 'blr-pink-line',
        name: 'Namma Metro Phase 2 Pink Line Tunnel (Nagawara–Dairy Circle)',
        portalSource: 'Bhuvan WMS',
        color: '#EC4899',
        dashArray: '8 5',
        coordinates: [
          [13.0445, 77.6212],
          [13.0212, 77.6145],
          [12.9998, 77.6088],
          [12.9818, 77.6042],
          [12.9712, 77.6024],
          [12.9524, 77.6018],
          [12.9384, 77.6015],
          [12.9125, 77.5992],
        ],
        detail: '13.9 km underground twin-bore TBM tunnel in weathered gneiss saprolite (-18.6 mm/yr ZOI).',
      },
      {
        id: 'blr-blue-orr',
        name: 'Namma Metro Phase 2A/3 ORR Blue Line Corridor',
        portalSource: 'Bhuvan WMS',
        color: '#38BDF8',
        coordinates: [
          [12.9177, 77.6238],
          [12.9228, 77.6552],
          [12.9312, 77.6742],
          [12.9591, 77.6974],
          [12.9854, 77.7022],
          [13.0012, 77.6762],
          [13.0442, 77.5912],
        ],
        detail: 'Outer Ring Road elevated viaduct traversing compressible Bellandur–Marathahalli fill.',
      },
      {
        id: 'blr-phase3-orange',
        name: 'Namma Metro Phase 3 Orange Line (Kempapura–JP Nagar)',
        portalSource: 'Bhuvan WMS',
        color: '#FB923C',
        dashArray: '4 4',
        coordinates: [
          [13.0488, 77.5924],
          [13.0285, 77.5421],
          [12.9885, 77.5354],
          [12.9445, 77.5425],
          [12.9092, 77.5842],
        ],
        detail: 'Approved Phase 3 western ring alignment mapped for pre-construction PS baseline.',
      },
    ],
    polygons: [
      {
        id: 'vedas-bellandur-lake',
        name: 'VEDAS Bellandur Lake Bed & Alluvial Clay Basin',
        portalSource: 'VEDAS Hydro',
        fillColor: '#06B6D4',
        strokeColor: '#22D3EE',
        coordinates: [
          [12.9425, 77.6562],
          [12.9442, 77.6815],
          [12.9308, 77.6884],
          [12.9235, 77.6698],
          [12.9284, 77.6538],
        ],
        detail: 'VEDAS wetland hydro-boundary: compressible lacustrine silt correlating with Bellandur bowl.',
      },
      {
        id: 'vedas-varthur-lake',
        name: 'VEDAS Varthur Tank Lake Bed & Aquifer Trough',
        portalSource: 'VEDAS Hydro',
        fillColor: '#0EA5E9',
        strokeColor: '#38BDF8',
        coordinates: [
          [12.9532, 77.7282],
          [12.9554, 77.7495],
          [12.9408, 77.7524],
          [12.9346, 77.7355],
          [12.9432, 77.7251],
        ],
        detail: 'VEDAS hydro-corridor: rapid urban drawdown & monsoon water-table oscillation.',
      },
    ],
    mosdacPwv: [
      { id: 'pwv-blr-1', label: 'MOSDAC PWV East Cell', lat: 12.958, lng: 77.725, radiusMeters: 5200, pwvMm: 44.6, zenithWetDelayCm: 28.5 },
      { id: 'pwv-blr-2', label: 'MOSDAC PWV Central Urban', lat: 12.972, lng: 77.605, radiusMeters: 4800, pwvMm: 39.2, zenithWetDelayCm: 25.1 },
      { id: 'pwv-blr-3', label: 'MOSDAC PWV South-East Lake', lat: 12.912, lng: 77.672, radiusMeters: 5000, pwvMm: 46.8, zenithWetDelayCm: 29.9 },
    ],
    pwvSummary: {
      meanPwvMm: 43.5,
      maxWetDelayCm: 29.9,
      sensorSource: 'MOSDAC INSAT-3DR Sounder + PyAPS ERA5 Wet Delay Grid',
    },
  },
  'joshimath-himalayan-slope': {
    polylines: [
      {
        id: 'jsm-nh7',
        name: 'Bhuvan NH-7 Badrinath Strategic Corridor',
        portalSource: 'Bhuvan WMS',
        color: '#F59E0B',
        coordinates: [
          [30.5455, 79.5522],
          [30.5515, 79.5565],
          [30.5561, 79.5582],
          [30.5579, 79.5692],
          [30.5632, 79.5795],
        ],
        detail: 'Primary Himalayan highway crossing active creep shear benches.',
      },
      {
        id: 'jsm-mct-trace',
        name: 'VEDAS Main Central Thrust (MCT) Structural Lineament',
        portalSource: 'VEDAS Hydro',
        color: '#F43F5E',
        dashArray: '6 5',
        coordinates: [
          [30.544, 79.549],
          [30.553, 79.561],
          [30.562, 79.575],
          [30.569, 79.586],
        ],
        detail: 'Vaikrita Thrust / MCT fractured gneiss boundary mapped via Bhuvan/VEDAS.',
      },
    ],
    polygons: [
      {
        id: 'bhuvan-jsm-w1',
        name: 'Ward 1–3 (Pekamarwadi · Marwari · Singhdhar) — Severe Zonation',
        portalSource: 'Bhuvan WMS',
        fillColor: '#E11D48',
        strokeColor: '#FB7185',
        coordinates: [
          [30.5635, 79.5602],
          [30.5642, 79.5688],
          [30.5565, 79.5682],
          [30.5558, 79.5598],
        ],
        detail: 'IIRS-ISRO 9-Ward Hazard Zonation: Pekamarwadi (-53.6 mm/yr LOS) & Marwari seepage toe.',
      },
      {
        id: 'bhuvan-jsm-w4',
        name: 'Ward 4–6 (Gandhinagar · Manohar Bagh · Ravigram) — High Zonation',
        portalSource: 'Bhuvan WMS',
        fillColor: '#F97316',
        strokeColor: '#FDBA74',
        coordinates: [
          [30.5562, 79.5605],
          [30.5608, 79.5752],
          [30.5522, 79.5745],
          [30.5515, 79.5608],
        ],
        detail: 'IIRS-ISRO 9-Ward Hazard Zonation: Zone-B active retaining-wall & Alaknanda toe creep.',
      },
      {
        id: 'bhuvan-jsm-w7',
        name: 'Ward 7–9 (Sunil · Upper Bazaar · Lower Bazaar) — Moderate Zonation',
        portalSource: 'Bhuvan WMS',
        fillColor: '#FACC15',
        strokeColor: '#FEF08A',
        coordinates: [
          [30.5555, 79.5542],
          [30.5558, 79.5635],
          [30.5435, 79.5665],
          [30.5432, 79.5558],
        ],
        detail: 'IIRS-ISRO 9-Ward Hazard Zonation: Zone-C upper moraine & Auli ropeway monitoring.',
      },
    ],
    mosdacPwv: [
      { id: 'pwv-jsm-1', label: 'MOSDAC Alaknanda Valley PWV', lat: 30.561, lng: 79.572, radiusMeters: 1450, pwvMm: 28.4, zenithWetDelayCm: 18.2 },
      { id: 'pwv-jsm-2', label: 'MOSDAC Upper Ridge PWV', lat: 30.546, lng: 79.558, radiusMeters: 1350, pwvMm: 21.6, zenithWetDelayCm: 13.8 },
    ],
    pwvSummary: {
      meanPwvMm: 25.0,
      maxWetDelayCm: 18.2,
      sensorSource: 'MOSDAC INSAT-3DR Orographic Tropospheric Water Vapor',
    },
  },
  'nagapattinam-brahmaputra-floodplain': {
    polylines: [
      {
        id: 'ngb-coast-dyke',
        name: 'Bhuvan Coastal Protection & Tidal Dyke Corridor',
        portalSource: 'Bhuvan WMS',
        color: '#22D3EE',
        coordinates: [
          [10.842, 79.855],
          [10.812, 79.848],
          [10.761, 79.849],
          [10.728, 79.841],
          [10.701, 79.832],
        ],
        detail: 'Coastal breakwater & double-bounce urban shoreline tracked by NISAR S-Band L2-GCOV.',
      },
      {
        id: 'ngb-delta-channel',
        name: 'VEDAS Cauvery–Estuarine Floodplain Distributary',
        portalSource: 'VEDAS Hydro',
        color: '#38BDF8',
        dashArray: '6 4',
        coordinates: [
          [10.798, 79.752],
          [10.792, 79.795],
          [10.778, 79.825],
          [10.764, 79.846],
        ],
        detail: 'Low-backscatter specular odd-bounce floodway monitored with SAC MIDAS.',
      },
    ],
    polygons: [
      {
        id: 'midas-volume-canopy',
        name: 'SAC MIDAS Volume-Bounce Wetland & Canopy Belt (M-Delta)',
        portalSource: 'SAC MIDAS',
        fillColor: '#10B981',
        strokeColor: '#34D399',
        coordinates: [
          [10.808, 79.798],
          [10.806, 79.828],
          [10.776, 79.826],
          [10.778, 79.796],
        ],
        detail: 'Hybrid-pol RH/RV volume scattering (58%) isolating flooded vegetation & Brahmaputra analog wetlands.',
      },
      {
        id: 'midas-even-urban',
        name: 'SAC MIDAS Even-Bounce Port & Urban Core (M-Delta)',
        portalSource: 'SAC MIDAS',
        fillColor: '#F43F5E',
        strokeColor: '#FB7185',
        coordinates: [
          [10.838, 79.838],
          [10.838, 79.858],
          [10.806, 79.856],
          [10.806, 79.836],
        ],
        detail: 'Strong dihedral double-bounce (68%) from Karaikal port cranes, coastal rail & masonry.',
      },
    ],
    mosdacPwv: [
      { id: 'pwv-ngb-1', label: 'MOSDAC Bay of Bengal Marine PWV', lat: 10.775, lng: 79.842, radiusMeters: 4200, pwvMm: 58.2, zenithWetDelayCm: 37.3 },
      { id: 'pwv-ngb-2', label: 'MOSDAC Delta Inland PWV', lat: 10.765, lng: 79.775, radiusMeters: 3800, pwvMm: 52.4, zenithWetDelayCm: 33.5 },
    ],
    pwvSummary: {
      meanPwvMm: 55.3,
      maxWetDelayCm: 37.3,
      sensorSource: 'MOSDAC INSAT-3DR + Oceansat-3 Tropical Cyclone Moisture Grid',
    },
    mDeltaProfile: {
      evenBouncePct: 31.4,
      volumeBouncePct: 42.8,
      oddBouncePct: 25.8,
      productCode: 'SAC MIDAS C3/T3 & M-Delta · NISAR S-Band L2-GCOV',
      summary: 'M-Delta compact-pol & T3 coherency decomposition separates double-bounce urban quays (31.4%), inundated floodplain volume scatter (42.8%), and open-water odd bounce (25.8%).',
      c3T3Matrix: {
        t11Db: -7.4,
        t22Db: -10.8,
        t33Db: -14.2,
        entropyH: 0.74,
        anisotropyA: 0.41,
        meanAlphaDeg: 46.8,
      },
    },
  },
  'jharia-coalfield': {
    polylines: [
      {
        id: 'jhr-dc-rail',
        name: 'Bhuvan Dhanbad–Chandrapura Strategic Rail Alignment',
        portalSource: 'Bhuvan WMS',
        color: '#F59E0B',
        dashArray: '8 4',
        coordinates: [
          [23.792, 86.432],
          [23.776, 86.398],
          [23.758, 86.364],
          [23.742, 86.342],
        ],
        detail: 'Critical rail alignment monitored for underground coal-seam subsidence gradients.',
      },
      {
        id: 'jhr-seam-outcrop',
        name: 'VEDAS Barakar Seam-IX / X Underground Goaf Axis',
        portalSource: 'VEDAS Hydro',
        color: '#F43F5E',
        dashArray: '5 5',
        coordinates: [
          [23.771, 86.425],
          [23.758, 86.418],
          [23.742, 86.415],
          [23.726, 86.431],
        ],
        detail: 'Active underground bord-and-pillar collapse axis driving -48.6 mm/yr bowl.',
      },
    ],
    polygons: [
      {
        id: 'jhr-subsidence-bowl',
        name: 'Bastacolla–Jharia Bazar Subsidence & Coal-Fire Trough',
        portalSource: 'Bhuvan WMS',
        fillColor: '#E11D48',
        strokeColor: '#FB7185',
        coordinates: [
          [23.772, 86.404],
          [23.771, 86.434],
          [23.726, 86.438],
          [23.728, 86.402],
        ],
        detail: 'Primary underground coal extraction collapse & thermal subsidence zone.',
      },
      {
        id: 'jhr-lodna-panel',
        name: 'Lodna–Bhowra Longwall De-Pillaring Panel',
        portalSource: 'VEDAS Hydro',
        fillColor: '#F97316',
        strokeColor: '#FDBA74',
        coordinates: [
          [23.726, 86.408],
          [23.728, 86.442],
          [23.698, 86.439],
          [23.701, 86.405],
        ],
        detail: 'Secondary mining subsidence trough adjacent to Damodar River spoil banks.',
      },
    ],
    mosdacPwv: [
      { id: 'pwv-jhr-1', label: 'MOSDAC Chotanagpur Basin PWV', lat: 23.754, lng: 86.414, radiusMeters: 3600, pwvMm: 36.4, zenithWetDelayCm: 23.3 },
      { id: 'pwv-jhr-2', label: 'MOSDAC Damodar Valley PWV', lat: 23.712, lng: 86.435, radiusMeters: 3200, pwvMm: 38.9, zenithWetDelayCm: 24.9 },
    ],
    pwvSummary: {
      meanPwvMm: 37.6,
      maxWetDelayCm: 24.9,
      sensorSource: 'MOSDAC INSAT-3DR Continental Tropospheric Grid + ERA5',
    },
  },
  'mumbai-coastal-subsidence': {
    polylines: [
      {
        id: 'mum-metro3',
        name: 'Bhuvan Mumbai Metro-3 Aqua Line Tunnel Corridor',
        portalSource: 'Bhuvan WMS',
        color: '#22D3EE',
        dashArray: '8 5',
        coordinates: [
          [18.9135, 72.8214],
          [18.9548, 72.8195],
          [19.0094, 72.8156],
          [19.0432, 72.8468],
          [19.0653, 72.8685],
          [19.1045, 72.8742],
        ],
        detail: 'Underground coastal transit alignment traversing basalt and reclaimed bay fills.',
      },
    ],
    polygons: [
      {
        id: 'vedas-mithi-estuary',
        name: 'VEDAS Mithi Estuary & BKC Reclaimed Clay Basin',
        portalSource: 'VEDAS Hydro',
        fillColor: '#06B6D4',
        strokeColor: '#22D3EE',
        coordinates: [
          [19.076, 72.858],
          [19.074, 72.882],
          [19.046, 72.874],
          [19.041, 72.846],
        ],
        detail: 'VEDAS intertidal marine clay reclamation zone correlating with -24.6 mm/yr consolidation.',
      },
    ],
    mosdacPwv: [
      { id: 'pwv-mum-1', label: 'MOSDAC Arabian Sea Marine PWV', lat: 19.01, lng: 72.82, radiusMeters: 6200, pwvMm: 56.4, zenithWetDelayCm: 36.1 },
    ],
    pwvSummary: {
      meanPwvMm: 55.1,
      maxWetDelayCm: 36.1,
      sensorSource: 'MOSDAC INSAT-3DR + Oceansat-3 Coastal Water Vapor Grid',
    },
  },
};

// =============================================================================
// INDIAN EO DATA ECOSYSTEM REFERENCE PORTALS (BHOONIDHI, INDUS, MIDAS, BHUVAN, VEDAS, MOSDAC)
// =============================================================================

export interface IndianEoPortalSpec {
  id: string;
  name: string;
  agency: string;
  portalUrl: string;
  endpointTemplate: string;
  products: string[];
  workflowRole: string;
  accentColor: string;
}

export const INDIAN_EO_PORTALS: IndianEoPortalSpec[] = [
  {
    id: 'bhoonidhi',
    name: 'ISRO Bhoonidhi / IMGEOS',
    agency: 'NRSC Hyderabad',
    portalUrl: 'https://bhoonidhi.nrsc.gov.in',
    endpointTemplate: 'GET /bhoonidhi/api/v1/granules?collection=NISAR_L2_GUNW,NISAR_S2_GCOV&v=1.4.0',
    products: ['NISAR L1-RSLC / L2-GUNW / L2-GCOV (v1.4.0)', 'EOS-04 / RISAT-1A MRS & FRS-1', 'Sentinel-1 IW Mirror'],
    workflowRole: 'Primary SAR granule discovery, HDF5 ingestion, and ISCE2/MintPy smallbaselineApp.py input staging.',
    accentColor: '#22D3EE',
  },
  {
    id: 'indus',
    name: 'SAC INDUS (InSAR Suite)',
    agency: 'SAC Ahmedabad (ISRO)',
    portalUrl: 'https://www.sac.gov.in',
    endpointTemplate: 'indus-insar --slc-stack eos04_mrs.h5 --dem cartodem10m.tif --unwrap snaphu --out ifgramStack.h5',
    products: ['EOS-04 / NISAR Interferogram Generation', 'Coherence & DInSAR Coregistration', 'MintPy HDF5 Stack Export'],
    workflowRole: 'Indigenous ISRO interferometric SAR processing suite for phase unwrapping, baseline estimation, and SBAS/PS deformation products.',
    accentColor: '#38BDF8',
  },
  {
    id: 'midas',
    name: 'SAC MIDAS (PolSAR Suite)',
    agency: 'SAC Ahmedabad (ISRO)',
    portalUrl: 'https://www.sac.gov.in',
    endpointTemplate: 'midas-polsar --in NISAR_S2_PR_GCOV.h5 --matrix C3_T3 --decomp m_delta_hybrid --out pol_rgb.tif',
    products: ['C3 / T3 Coherency Matrix Extraction', 'M-Delta Hybrid Pol (Even/Volume/Odd)', 'Freeman-Durden & H-Alpha'],
    workflowRole: 'Polarimetric SAR analysis suite separating urban double-bounce infrastructure from vegetated volume scatterers in NISAR S-Band L2-GCOV.',
    accentColor: '#EC4899',
  },
  {
    id: 'bhuvan',
    name: 'NRSC Bhuvan Geoportal WMS',
    agency: 'NRSC / ISRO',
    portalUrl: 'https://bhuvan.nrsc.gov.in',
    endpointTemplate: 'WMS /bhuvan/wms?service=WMS&layers=urban:metro_zoi,hazard:joshimath_9ward,mining:jharia',
    products: ['Joshimath 9-Ward Hazard Zonation', 'Namma Metro Phase 2/3 Alignments', 'CartoDEM 10m Reference'],
    workflowRole: 'Supplies topographic CartoDEM for Δz residual removal and thematic infrastructure/ward hazard overlays.',
    accentColor: '#F59E0B',
  },
  {
    id: 'vedas',
    name: 'SAC VEDAS Hydro-Analytics',
    agency: 'SAC Ahmedabad',
    portalUrl: 'https://vedas.sac.gov.in',
    endpointTemplate: 'GET /vedas/ogc/hydro?layer=wetland_lakebeds,floodplain_channels&basin=india',
    products: ['Bellandur–Varthur Lake Bed Polygons', 'Floodplain Channel Boundaries', 'MCT Structural Lineaments'],
    workflowRole: 'Correlates PS-InSAR subsidence bowls against compressible alluvial lake beds, coal seams, and floodplain inundation.',
    accentColor: '#10B981',
  },
  {
    id: 'mosdac',
    name: 'SAC MOSDAC Atmospheric Grid',
    agency: 'SAC Ahmedabad',
    portalUrl: 'https://www.mosdac.gov.in',
    endpointTemplate: 'GET /mosdac/api/insat3dr/pwv_grid?lat=12.97&lon=77.59&model=pyaps_era5',
    products: ['INSAT-3DR Precipitable Water Vapor (PWV)', 'Oceansat-3 Coastal Humidity', 'Zenith Wet Delay Grids'],
    workflowRole: 'Provides monsoon tropospheric water vapor (PWV) fields to validate PyAPS/ERA5 APS phase screen removal (>45% noise reduction).',
    accentColor: '#A78BFA',
  },
];
