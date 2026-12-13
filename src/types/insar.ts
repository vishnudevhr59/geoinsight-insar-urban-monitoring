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
  | 'geophysical-vv'
  | 'iirs-level3'
  | 'indian-eo'
  | 'urban-3d'
  | 'historical'
  | 'reports'
  | 'datasets';

export type SensorMissionId =
  | 'nisar-l'
  | 'nisar-s'
  | 'eos04-c'
  | 'eos05-geo'
  | 'sentinel1-c';

export type InfrastructureRiskClass = 'Critical' | 'Moderate' | 'Stable';
export type RiskFilterOption = 'All' | InfrastructureRiskClass;
export type MintPyStageIndex = 0 | 1 | 2 | 3 | 4 | 5;
export type SwipeLayerType = 'sar_amplitude' | 'wrapped_phase' | 'los_velocity' | 'coherence';

export interface SensorMissionPreset {
  id: SensorMissionId;
  name: string;
  shortName: string;
  agency: string;
  band: 'L-Band' | 'S-Band' | 'C-Band' | 'GEO-EO/SAR';
  frequencyGhz: number;
  wavelengthCm: number;
  halfWavelengthFringeCm: number;
  repeatCycleDays: number;
  swathWidthKm: number;
  nominalIncidenceDeg: number;
  polarization: string;
  coherenceBonus: number; // relative vegetated/slope coherence retention offset
  mintpyProcessor: 'isce' | 'hyp3' | 'aria' | 'snap';
  operationalRole: string;
  rapidAlertCadence?: string;
}

export interface EpochSample {
  date: string; // YYYY-MM-DD
  losMm: number; // APS-corrected Line-of-Sight cumulative displacement (mm)
  verticalMm: number; // Projected vertical cumulative displacement (mm)
  linearTrendLosMm: number; // Pure linear velocity fit in LOS (mm)
  seasonalLosMm: number; // Pure sinusoidal seasonal oscillation in LOS (mm)
  modelFitLosMm: number; // Combined linear + seasonal sinusoidal model in LOS (mm)
  rawUnwrappedMm: number; // Before Atmospheric Phase Screen (APS) removal (mm)
  atmosphericDelayMm: number; // Estimated APS tropospheric delay removed (mm)
  coherence: number; // 0..1
  perpendicularBaselineM: number; // B_perp relative to master epoch (m)
}

export interface InterferogramPair {
  id: string;
  date1: string;
  date2: string;
  idx1: number;
  idx2: number;
  bperp1M: number;
  bperp2M: number;
  deltaBperpM: number;
  temporalBaselineDays: number;
  meanCoherence: number; // gamma in [0, 1]
  networkAccepted: boolean;
}

export interface ObservationPoint {
  id: string;
  name: string;
  district: string;
  lat: number;
  lng: number;
  landUse:
    | 'Dense Urban'
    | 'Industrial'
    | 'Coastal Fill'
    | 'Transit Corridor'
    | 'Residential'
    | 'Historic Core'
    | 'Himalayan Slope';
  velocityLosMmYr: number; // mm/yr (negative = away from satellite / subsidence)
  velocityVerticalMmYr: number; // mm/yr (negative = subsidence)
  velocityUncertaintyMmYr: number; // +-1-sigma velocity uncertainty (mm/yr)
  elevationResidualM: number; // DEM topographic height error residual delta-z (m)
  infrastructureRisk: InfrastructureRiskClass;
  infrastructureAsset: string;
  primaryMechanism:
    | 'Groundwater Extraction'
    | 'Urban Construction & Tunneling Load'
    | 'Himalayan Slope & Thrust Fault'
    | 'Coastal Landfill Consolidation'
    | 'Stable Bedrock Reference';
  cumulativeVerticalMm: number; // total displacement over period (mm)
  cumulativeLosMm: number;
  temporalCoherence: number; // 0..1
  elevationM: number;
  seasonalAmplitudeMm: number;
  accelerationMmYr2: number;
  anomalyFlag?:
    | 'Accelerating Subsidence'
    | 'Differential Gradient'
    | 'Seasonal Rebound'
    | 'Low Coherence Warning';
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
  infrastructureRisk: InfrastructureRiskClass;
  geophysicalContext: string;
  correlatedStationIds?: string[];
}

export interface RegionDataset {
  id: string;
  name: string;
  city: string;
  country: string;
  provenance: DataProvenance;
  defaultMissionId: SensorMissionId;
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
  interferograms: InterferogramPair[];
}

export interface MintPyConfig {
  troposphericMethod: 'pyaps_ERA5' | 'height_correlation' | 'gacos' | 'none';
  inversionWeight: 'var' | 'L2' | 'fim' | 'no';
  unwrapCorrection: 'bridging+phase_closure' | 'bridging' | 'phase_closure' | 'no';
  coherenceThreshold: number;
  deramp: 'linear' | 'quadratic' | 'no';
  topographicResidual: boolean;
  processingMode: 'SBAS' | 'PS-InSAR';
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
  targetZoneName: string;
  sensorMissionName: string;
  analysis: {
    reportReferenceId: string;
    briefingClassification: string;
    executiveSummary: string;
    geophysicalCorrelations: {
      groundwaterExtraction: string;
      urbanConstructionLoad: string;
      faultAndSlopeTectonics: string;
    };
    hotspotFindings: Array<{
      zoneName: string;
      monitoringPriority: string;
      infrastructureRisk: string;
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
    ndmaActionPlan: {
      immediateInstrumentation: string[];
      engineeringAudits: string[];
      longTermRadarMonitoring: string[];
    };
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

export const PROVENANCE_LABELS: Record<
  DataProvenance,
  { label: string; short: string; description: string }
> = {
  actual_satellite: {
    label: 'Actual Satellite Observations',
    short: 'Satellite Observed',
    description:
      'Direct MintPy-inverted SAR interferometric products executed on connected Python backend.',
  },
  uploaded: {
    label: 'Uploaded Dataset',
    short: 'User Uploaded',
    description:
      'User-provided CSV, GeoJSON, or MintPy-compatible displacement dataset parsed locally.',
  },
  demonstration: {
    label: 'Demonstration Dataset',
    short: 'Demonstration Data',
    description:
      'Scientifically modelled demonstration dataset reflecting published urban & Himalayan InSAR subsidence patterns (not live MintPy output).',
  },
};
