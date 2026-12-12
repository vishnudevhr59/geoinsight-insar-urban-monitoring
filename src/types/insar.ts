export type DataProvenance =
  | 'demonstration'
  | 'uploaded'
  | 'actual_satellite';

export type ModuleId =
  | 'dashboard'
  | 'map'
  | 'workflow'
  | 'mintpy'
  | 'deformation'
  | 'ai-hotspot'
  | 'urban-3d'
  | 'historical'
  | 'reports'
  | 'datasets';

export interface EpochSample {
  date: string; // YYYY-MM-DD
  losMm: number; // Line-of-sight cumulative displacement (mm)
  verticalMm: number; // Projected vertical cumulative displacement (mm)
  rawUnwrappedMm: number; // Before tropospheric & ramp correction (mm)
  atmosphericDelayMm: number; // Estimated tropospheric delay removed (mm)
  coherence: number; // 0..1
}

export interface ObservationPoint {
  id: string;
  name: string;
  district: string;
  lat: number;
  lng: number;
  landUse: 'Dense Urban' | 'Industrial' | 'Coastal Fill' | 'Transit Corridor' | 'Residential' | 'Historic Core';
  velocityLosMmYr: number; // mm/yr (negative = away from satellite / subsidence)
  velocityVerticalMmYr: number; // mm/yr (negative = subsidence)
  cumulativeVerticalMm: number; // total displacement over period (mm)
  cumulativeLosMm: number;
  temporalCoherence: number; // 0..1
  elevationM: number;
  seasonalAmplitudeMm: number;
  accelerationMmYr2: number;
  anomalyFlag?: 'Accelerating Subsidence' | 'Differential Gradient' | 'Seasonal Rebound' | 'Low Coherence Warning';
  isReferencePoint?: boolean;
  timeSeries: EpochSample[];
}

export interface DeformationHotspot {
  id: string;
  name: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  maxVelocityMmYr: number;
  maxCumulativeMm: number;
  affectedAreaKm2: number;
  priority: 'Low' | 'Moderate' | 'Elevated' | 'High Priority';
  geophysicalContext: string;
}

export interface RegionDataset {
  id: string;
  name: string;
  city: string;
  country: string;
  provenance: DataProvenance;
  satelliteSource: string;
  orbitTrack: string;
  incidenceAngleDeg: number;
  wavelengthCm: number;
  center: [number, number]; // [lat, lng]
  defaultZoom: number;
  monitoredAreaKm2: number;
  monitoringStart: string;
  monitoringEnd: string;
  epochCount: number;
  interferogramCount: number;
  processingStatus: 'Demonstration Baseline' | 'Uploaded & Validated' | 'MintPy Verified';
  fileName: string;
  fileFormat: string;
  fileSizeMb: number;
  geologicalSummary: string;
  referencePointId: string;
  points: ObservationPoint[];
  hotspots: DeformationHotspot[];
}

export interface MintPyConfig {
  troposphericMethod: 'pyaps_ERA5' | 'height_correlation' | 'gacos' | 'none';
  inversionWeight: 'var' | 'L2' | 'fim' | 'no';
  unwrapCorrection: 'bridging+phase_closure' | 'bridging' | 'phase_closure' | 'no';
  coherenceThreshold: number;
  deramp: 'linear' | 'quadratic' | 'no';
  topographicResidual: boolean;
}

export interface MintPyBackendStatus {
  connected: boolean;
  mintpyInstalled: boolean;
  mode: 'live_mintpy' | 'demonstration';
  backendUrl: string | null;
  engine: string;
  message: string;
}

export interface MintPyRunResult {
  mode: 'live_mintpy' | 'demonstration';
  executedByMintPy: boolean;
  runId: string;
  completedAt: string;
  cfgText: string;
  logs: string[];
  metrics?: {
    temporalCoherenceThreshold: number;
    inversionWeightFunc: string;
    troposphericModel: string;
    unwrappingCorrection: string;
    estimatedVelocityUncertaintyMmYr: number;
  };
}

export interface AiHotspotAnalysisResult {
  generatedAt: string;
  modelUsed: string;
  provenanceLabel: 'AI-Generated Interpretation';
  sourceDatasetProvenance: string;
  analysis: {
    executiveSummary: string;
    hotspotFindings: Array<{
      zoneName: string;
      monitoringPriority: string;
      velocitySummary: string;
      probableGeophysicalDriver: string;
      explanation: string;
    }>;
    trendAnalysis: string;
    anomalies: Array<{
      stationId: string;
      anomalyType: string;
      severity: string;
      interpretation: string;
    }>;
    historicalComparisonSummary: string;
    riskIndicators: Array<{
      indicator: string;
      level: string;
      rationale: string;
    }>;
    recommendedValidation: string[];
    scientificDisclaimer: string;
  };
}

export interface WorkflowStage {
  step: number;
  id: string;
  title: string;
  mintpyModule: string;
  inputProduct: string;
  outputProduct: string;
  equation: string;
  scientificExplanation: string;
  qualityMetric: string;
  typicalDuration: string;
}

export const PROVENANCE_LABELS: Record<DataProvenance, { label: string; short: string; description: string }> = {
  actual_satellite: {
    label: 'Actual Satellite Observations',
    short: 'Satellite Observed',
    description: 'Direct MintPy-inverted SAR interferometric products executed on connected Python backend.',
  },
  uploaded: {
    label: 'Uploaded Dataset',
    short: 'User Uploaded',
    description: 'User-provided CSV, GeoJSON, or MintPy-compatible displacement dataset parsed locally.',
  },
  demonstration: {
    label: 'Demonstration Dataset',
    short: 'Demonstration Data',
    description: 'Scientifically modelled demonstration dataset reflecting published urban InSAR subsidence patterns (not live MintPy output).',
  },
};
