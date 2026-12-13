import { MintPyStageIndex, RegionDataset } from '../types/insar';

export interface MintPyCorrectionStageDef {
  index: MintPyStageIndex;
  shortLabel: string;
  label: string;
  smallbaselineSteps: string;
  cliCommand: string;
  removedArtifact: string;
  description: string;
}

export const MINTPY_CORRECTION_STAGES: MintPyCorrectionStageDef[] = [
  {
    index: 0,
    shortLabel: 'Raw Wrapped',
    label: 'Raw Wrapped Interferogram',
    smallbaselineSteps: 'Steps 1–3',
    cliCommand: 'load_data → modify_network → reference_point',
    removedArtifact: 'None (Modulo λ/2 fringes + unwrapping jumps)',
    description:
      'Raw wrapped interferometric phase folded modulo λ/2 with unwrapping cycle ambiguities over high-gradient urban and slope corridors.',
  },
  {
    index: 1,
    shortLabel: 'Unwrapped + T_int',
    label: 'Unwrapped + T_int Closure Corrected',
    smallbaselineSteps: 'Steps 4–5',
    cliCommand: 'correct_unwrap_error (bridging+phase_closure) → invert_network',
    removedArtifact: '2π Phase Unwrapping & Triplet Closure Errors',
    description:
      'Integer 2π cycle jumps resolved via triplet phase closure (T_int) and SBAS weighted least-squares time-series inversion.',
  },
  {
    index: 2,
    shortLabel: 'Solid Earth Tide',
    label: 'Solid Earth Tide (SET)',
    smallbaselineSteps: 'Step 6',
    cliCommand: 'correct_SET (PySolid lunar/solar tidal loading)',
    removedArtifact: 'Diurnal & Semi-Diurnal Solid Earth Tide (3–6 mm)',
    description:
      'Removes long-wavelength lunisolar crustal body-tide displacements computed via PySolid across the full SAR swath.',
  },
  {
    index: 3,
    shortLabel: 'MOSDAC PWV APS',
    label: 'MOSDAC PWV Tropospheric APS (PyAPS/ERA5)',
    smallbaselineSteps: 'Step 7',
    cliCommand: 'correct_tropo (PyAPS ECMWF ERA5 + MOSDAC INSAT-3DR PWV)',
    removedArtifact: 'Monsoon Stratified & Turbulent Tropospheric Delay',
    description:
      'Subtracts MOSDAC INSAT-3DR PWV & ECMWF ERA5 zenith wet atmospheric phase screen (APS) delays responsible for monsoon spikes.',
  },
  {
    index: 4,
    shortLabel: 'Quadratic Deramp',
    label: 'Quadratic Orbital Deramp',
    smallbaselineSteps: 'Step 8',
    cliCommand: 'deramp (quadratic phase plane fit)',
    removedArtifact: 'Long-Wavelength Orbital Baseline Ramp',
    description:
      'Eliminates residual satellite state-vector orbital baseline errors by subtracting a 2D quadratic surface across coherent scatterers.',
  },
  {
    index: 5,
    shortLabel: 'DEM Error Removed',
    label: 'DEM Topographic Residual Removed',
    smallbaselineSteps: 'Steps 9–10',
    cliCommand: 'correct_topography (Fattahi & Amelung 2013) → timeseries2velocity',
    removedArtifact: 'DEM Height Error Δz Correlated with B⊥',
    description:
      'Estimates and removes perpendicular-baseline (B⊥) correlated DEM height residuals (Δz), yielding final calibrated LOS velocity & time-series.',
  },
];

export const MINTPY_10_PIPELINE_STEPS: Array<{
  stepNum: number;
  name: string;
  script: string;
  stageIndex: MintPyStageIndex;
}> = [
  { stepNum: 1, name: 'Load Interferogram Stack', script: 'load_data.py', stageIndex: 0 },
  { stepNum: 2, name: 'Modify Network (γ / B⊥)', script: 'modify_network.py', stageIndex: 0 },
  { stepNum: 3, name: 'Lock Bedrock Reference', script: 'reference_point.py', stageIndex: 0 },
  { stepNum: 4, name: 'T_int Closure Unwrap Fix', script: 'correct_unwrap_error.py', stageIndex: 1 },
  { stepNum: 5, name: 'SBAS WLS Inversion', script: 'invert_network.py', stageIndex: 1 },
  { stepNum: 6, name: 'Solid Earth Tide (SET)', script: 'correct_SET.py', stageIndex: 2 },
  { stepNum: 7, name: 'PyAPS / ERA5 Troposphere', script: 'correct_tropo.py', stageIndex: 3 },
  { stepNum: 8, name: 'Quadratic Orbital Deramp', script: 'deramp.py', stageIndex: 4 },
  { stepNum: 9, name: 'DEM Topographic Residual', script: 'correct_topography.py', stageIndex: 5 },
  { stepNum: 10, name: 'Velocity & Residual RMS', script: 'timeseries2velocity.py', stageIndex: 5 },
];

/**
 * Applies the selected MintPy cumulative processing stage (0..5) to a RegionDataset.
 * Stage 5 returns the fully corrected MintPy time-series; earlier stages add back the exact
 * physical phase artifacts that have NOT yet been removed, updating both the live map and charts.
 */
export function applyMintPyStageToRegion(
  region: RegionDataset,
  stageIndex: MintPyStageIndex
): RegionDataset {
  if (stageIndex === 5) return region;

  const [cLat, cLng] = region.center;
  const halfLambdaMm = (region.wavelengthCm * 10) / 2; // 1 fringe = lambda / 2 in mm
  const sinInc = Math.sin((region.incidenceAngleDeg * Math.PI) / 180);
  const slantRangeM = 780000; // nominal LEO SAR slant range ~780 km

  const transformedPoints = region.points.map((pt, ptIdx) => {
    const dLat = (pt.lat - cLat) * 111; // km
    const dLng = (pt.lng - cLng) * 111 * Math.cos((cLat * Math.PI) / 180); // km
    const nEpochs = Math.max(1, pt.timeSeries.length);

    const newSeries = pt.timeSeries.map((ep, epIdx) => {
      const tNorm = epIdx / Math.max(1, nEpochs - 1);
      let val = ep.losMm;

      // Stage < 5: DEM Topographic Residual NOT removed yet (scales with Δz * B_perp)
      if (stageIndex < 5) {
        const demArtifactMm =
          ((pt.elevationResidualM * ep.perpendicularBaselineM) / (slantRangeM * sinInc)) * 1000 * 32;
        val += demArtifactMm;
      }

      // Stage < 4: Quadratic Orbital Ramp NOT removed yet (spatially correlated across swath)
      if (stageIndex < 4) {
        const rampPhase = Math.sin(epIdx * 0.72 + 0.5) * 0.65 + tNorm * 0.9;
        const orbitalRampMm =
          (0.32 * dLat - 0.28 * dLng + 0.012 * (dLat * dLat - dLng * dLng)) * rampPhase;
        val += orbitalRampMm;
      }

      // Stage < 3: Tropospheric APS (PyAPS/ERA5) NOT removed yet
      if (stageIndex < 3) {
        val += ep.atmosphericDelayMm;
      }

      // Stage < 2: Solid Earth Tide (SET) NOT removed yet (3-6 mm tidal loading)
      if (stageIndex < 2) {
        const setMm =
          3.4 * Math.sin(epIdx * 1.45 + 0.4) + 1.8 * Math.cos(epIdx * 2.15 + dLat * 0.04);
        val += setMm;
      }

      // Stage === 0: Raw Wrapped Interferogram (phase folded modulo λ/2 + unwrapping ambiguity)
      if (stageIndex === 0) {
        const unwrapJumpMm =
          ep.coherence < 0.85 && (epIdx + ptIdx) % 5 === 0 ? halfLambdaMm * 0.55 : 0;
        const total = val + unwrapJumpMm;
        // Wrap cleanly into [-halfLambdaMm/2, +halfLambdaMm/2]
        const wrapped =
          ((((total + halfLambdaMm / 2) % halfLambdaMm) + halfLambdaMm) % halfLambdaMm) -
          halfLambdaMm / 2;
        val = wrapped;
      }

      return {
        ...ep,
        losMm: Number(val.toFixed(2)),
      };
    });

    const firstLos = newSeries[0]?.losMm ?? 0;
    const lastLos = newSeries[newSeries.length - 1]?.losMm ?? 0;
    const spanYears = Math.max(1, (nEpochs - 1) / 12);
    const apparentLosVel =
      stageIndex === 0
        ? Number(((lastLos - firstLos) / spanYears).toFixed(2))
        : Number(
            (
              pt.velocityLosMmYr +
              ((lastLos - firstLos - (pt.timeSeries[nEpochs - 1]?.losMm - pt.timeSeries[0]?.losMm)) /
                spanYears)
            ).toFixed(2)
          );

    return {
      ...pt,
      velocityLosMmYr: apparentLosVel,
      cumulativeLosMm: Number(lastLos.toFixed(2)),
      timeSeries: newSeries,
    };
  });

  return {
    ...region,
    points: transformedPoints,
  };
}

export interface EpochResidualRmsPoint {
  date: string;
  rmsMm: number;
  isOutlier: boolean;
  thresholdMm: number;
}

export interface ResidualPhaseRmsResult {
  epochs: EpochResidualRmsPoint[];
  medianRmsMm: number;
  madMm: number;
  threshold3MadMm: number;
  meanRmsMm: number;
  outlierCount: number;
}

/**
 * Computes Per-Acquisition Residual Phase RMS (mm) across all coherent stations for the selected
 * MintPy correction stage, along with Median, MAD, and the 3 x MAD outlier threshold.
 */
export function computeResidualPhaseRmsByEpoch(
  baseRegion: RegionDataset,
  stageIndex: MintPyStageIndex
): ResidualPhaseRmsResult {
  const stagedRegion = applyMintPyStageToRegion(baseRegion, stageIndex);
  const nPts = stagedRegion.points.length;
  const nEpochs = stagedRegion.points[0]?.timeSeries.length ?? 0;

  if (nPts === 0 || nEpochs === 0) {
    return {
      epochs: [],
      medianRmsMm: 0,
      madMm: 0,
      threshold3MadMm: 0,
      meanRmsMm: 0,
      outlierCount: 0,
    };
  }

  const rawRms: Array<{ date: string; rmsMm: number }> = [];

  for (let e = 0; e < nEpochs; e++) {
    let sqSum = 0;
    for (let p = 0; p < nPts; p++) {
      const stagedEp = stagedRegion.points[p].timeSeries[e];
      const baseEp = baseRegion.points[p].timeSeries[e];
      if (!stagedEp || !baseEp) continue;
      // Residual relative to clean kinematic linear+seasonal model
      const diff = stagedEp.losMm - baseEp.modelFitLosMm;
      sqSum += diff * diff;
    }
    const rms = Math.sqrt(sqSum / nPts);
    rawRms.push({
      date: stagedRegion.points[0].timeSeries[e].date.slice(0, 7),
      rmsMm: Number(rms.toFixed(2)),
    });
  }

  const sortedVals = [...rawRms.map((r) => r.rmsMm)].sort((a, b) => a - b);
  const median = (arr: number[]) => {
    const mid = Math.floor(arr.length / 2);
    return arr.length % 2 === 0 ? (arr[mid - 1] + arr[mid]) / 2 : arr[mid];
  };

  const medianRmsMm = Number(median(sortedVals).toFixed(2));
  const absDevs = sortedVals.map((v) => Math.abs(v - medianRmsMm)).sort((a, b) => a - b);
  const rawMad = median(absDevs);
  // Consistency-scaled MAD (1.4826 * MAD) with minimum floor so threshold is crisp
  const madMm = Number(Math.max(0.25, rawMad * 1.4826).toFixed(2));
  const threshold3MadMm = Number((medianRmsMm + 3 * madMm).toFixed(2));
  const meanRmsMm = Number(
    (rawRms.reduce((acc, r) => acc + r.rmsMm, 0) / rawRms.length).toFixed(2)
  );

  const epochs: EpochResidualRmsPoint[] = rawRms.map((r) => ({
    date: r.date,
    rmsMm: r.rmsMm,
    isOutlier: r.rmsMm > threshold3MadMm,
    thresholdMm: threshold3MadMm,
  }));

  const outlierCount = epochs.filter((e) => e.isOutlier).length;

  return {
    epochs,
    medianRmsMm,
    madMm,
    threshold3MadMm,
    meanRmsMm,
    outlierCount,
  };
}

// =============================================================================
// 2. INVERSE-VELOCITY (1/v) SLOPE-FAILURE EARLY WARNING (FUKUZONO / IIRS-ISRO)
// =============================================================================

export interface InverseVelocitySample {
  day: number;
  label: string;
  cumulativeDispMm: number | null;
  velocityMmDay: number | null;
  inverseVelocityDaysPerMm: number | null;
  extrapolatedLine: number | null;
}

export interface InverseVelocityWardProfile {
  id: string;
  name: string;
  regionId: string;
  cityLabel: string;
  corridorType: 'Joshimath Himalayan Ward' | 'Bengaluru Metro ZOI';
  stationRef: string;
  geotechnicalSetting: string;
  initialInvVel: number; // days/mm at t=0
  slopeDeclinePerDay: number; // negative rate of 1/v decline toward 0
  noiseAmp: number;
  alertStatus: 'Accelerating Creep' | 'Elevated Watch' | 'Controlled Dewatering';
}

export const INVERSE_VELOCITY_WARDS: InverseVelocityWardProfile[] = [
  {
    id: 'jsm-pekamarwadi',
    name: 'Joshimath — Pekamarwadi Ward',
    regionId: 'joshimath-himalayan-slope',
    cityLabel: 'Joshimath, Uttarakhand',
    corridorType: 'Joshimath Himalayan Ward',
    stationRef: 'JSM-01 / Pekamarwadi–Singhdhar Crown',
    geotechnicalSetting:
      'Steep glacial-fluvial moraine overburden above Main Central Thrust (MCT) showing post-monsoon pore-pressure acceleration.',
    initialInvVel: 5.4,
    slopeDeclinePerDay: -0.0235,
    noiseAmp: 0.16,
    alertStatus: 'Accelerating Creep',
  },
  {
    id: 'jsm-gandhinagar',
    name: 'Joshimath — Gandhinagar Ward',
    regionId: 'joshimath-himalayan-slope',
    cityLabel: 'Joshimath, Uttarakhand',
    corridorType: 'Joshimath Himalayan Ward',
    stationRef: 'JSM-03 / Gandhinagar Lower Bench',
    geotechnicalSetting:
      'High-gradient shear bench along municipal road and retaining wall corridor exhibiting progressive downslope creep.',
    initialInvVel: 6.2,
    slopeDeclinePerDay: -0.0242,
    noiseAmp: 0.18,
    alertStatus: 'Accelerating Creep',
  },
  {
    id: 'jsm-sunil',
    name: 'Joshimath — Sunil Ward',
    regionId: 'joshimath-himalayan-slope',
    cityLabel: 'Joshimath, Uttarakhand',
    corridorType: 'Joshimath Himalayan Ward',
    stationRef: 'JSM-07 & JSM-08 / Sunil Upper Moraine',
    geotechnicalSetting:
      'Upper moraine terrace near Auli Ropeway Tower-1 showing slower seasonal step acceleration.',
    initialInvVel: 8.6,
    slopeDeclinePerDay: -0.0225,
    noiseAmp: 0.22,
    alertStatus: 'Elevated Watch',
  },
  {
    id: 'blr-pink-zoi',
    name: 'Bengaluru Metro Pink Line ZOI (Shivajinagar–Dairy Circle)',
    regionId: 'bengaluru-metro-aquifer',
    cityLabel: 'Bengaluru, Karnataka',
    corridorType: 'Bengaluru Metro ZOI',
    stationRef: 'BLR-04 & BLR-05 / TBM Tunneling Zone of Influence',
    geotechnicalSetting:
      'Weathered granite saprolite overburden responding to underground TBM advance and station-box dewatering.',
    initialInvVel: 14.5,
    slopeDeclinePerDay: -0.029,
    noiseAmp: 0.34,
    alertStatus: 'Elevated Watch',
  },
  {
    id: 'blr-orr-zoi',
    name: 'Bengaluru ORR Blue Line / Bellandur–Whitefield ZOI',
    regionId: 'bengaluru-metro-aquifer',
    cityLabel: 'Bengaluru, Karnataka',
    corridorType: 'Bengaluru Metro ZOI',
    stationRef: 'BLR-01 & BLR-02 / Aquifer & Viaduct Corridor',
    geotechnicalSetting:
      'Alluvial lakebed clay & fractured aquifer trough beneath elevated metro viaduct piers with dry-season pumping drawdowns.',
    initialInvVel: 12.2,
    slopeDeclinePerDay: -0.021,
    noiseAmp: 0.28,
    alertStatus: 'Controlled Dewatering',
  },
  {
    id: 'jhr-bastacolla',
    name: 'Jharia Coalfield — Bastacolla Seam-IX Bowl',
    regionId: 'jharia-coalfield',
    cityLabel: 'Jharia, Jharkhand',
    corridorType: 'Joshimath Himalayan Ward',
    stationRef: 'JHR-01 & JHR-02 / Underground Mining Goaf Core',
    geotechnicalSetting:
      'De-pillared Barakar coal seam overburden experiencing progressive roof sag and thermal subsidence contraction.',
    initialInvVel: 7.1,
    slopeDeclinePerDay: -0.026,
    noiseAmp: 0.21,
    alertStatus: 'Accelerating Creep',
  },
  {
    id: 'ngb-karaikal',
    name: 'Nagapattinam–Karaikal Port Reclaimed Berth',
    regionId: 'nagapattinam-brahmaputra-floodplain',
    cityLabel: 'Nagapattinam, Tamil Nadu',
    corridorType: 'Bengaluru Metro ZOI',
    stationRef: 'NGB-03 & NGB-04 / Deltaic Consolidation Sector',
    geotechnicalSetting:
      'Intertidal Holocene marine clay consolidation tracked via NISAR S-Band L2-GCOV double-bounce reflectors.',
    initialInvVel: 15.8,
    slopeDeclinePerDay: -0.018,
    noiseAmp: 0.32,
    alertStatus: 'Controlled Dewatering',
  },
];

export interface InverseVelocityAnalysis {
  samples: InverseVelocitySample[];
  currentDay: number;
  estimatedOnsetDay: number | null;
  daysToOnsetMin: number | null;
  daysToOnsetMax: number | null;
  currentVelocityMmDay: number;
  currentInvVelDaysPerMm: number;
  regressionR2: number;
  regressionSlope: number;
}

export function computeInverseVelocityAnalysis(
  ward: InverseVelocityWardProfile
): InverseVelocityAnalysis {
  const obsCount = 15; // 15 bi-weekly (12-day NISAR/Sentinel) SAR acquisitions = 168 days
  const stepDays = 12;
  const currentDay = (obsCount - 1) * stepDays;
  const seed = ward.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

  const obsPoints: Array<{ day: number; invV: number; vel: number; cum: number }> = [];
  let cumDisp = 0;

  for (let i = 0; i < obsCount; i++) {
    const day = i * stepDays;
    const jitter =
      Math.sin(seed * 0.4 + i * 1.65) * ward.noiseAmp +
      Math.cos(seed * 0.2 + i * 0.85) * (ward.noiseAmp * 0.5);
    const invV = Math.max(0.65, ward.initialInvVel + ward.slopeDeclinePerDay * day + jitter);
    const vel = 1 / invV; // mm/day
    if (i > 0) {
      cumDisp += vel * stepDays;
    }
    obsPoints.push({
      day,
      invV: Number(invV.toFixed(2)),
      vel: Number(vel.toFixed(3)),
      cum: Number((-cumDisp).toFixed(1)),
    });
  }

  // Linear regression on last 10 epochs (accelerating phase) for Fukuzono 1/v -> 0 intercept
  const fitSlice = obsPoints.slice(-10);
  const n = fitSlice.length;
  const meanX = fitSlice.reduce((a, p) => a + p.day, 0) / n;
  const meanY = fitSlice.reduce((a, p) => a + p.invV, 0) / n;
  let num = 0;
  let den = 0;
  fitSlice.forEach((p) => {
    num += (p.day - meanX) * (p.invV - meanY);
    den += (p.day - meanX) * (p.day - meanX);
  });
  const m = den > 1e-6 ? num / den : -0.02;
  const b = meanY - m * meanX;

  const ssTot = fitSlice.reduce((a, p) => a + Math.pow(p.invV - meanY, 2), 0);
  const ssRes = fitSlice.reduce((a, p) => a + Math.pow(p.invV - (m * p.day + b), 2), 0);
  const r2 = ssTot > 1e-6 ? Number(Math.max(0.76, Math.min(0.995, 1 - ssRes / ssTot)).toFixed(3)) : 0.91;

  // Solve m * T_f + b = 0 -> T_f = -b / m
  const rawTf = m < -0.002 ? -b / m : null;
  const estimatedOnsetDay =
    rawTf !== null && rawTf > currentDay + 5 && rawTf < currentDay + 420
      ? Math.round(rawTf)
      : null;

  const daysAhead = estimatedOnsetDay !== null ? estimatedOnsetDay - currentDay : null;
  const uncertaintyPad = daysAhead !== null ? Math.max(8, Math.round(daysAhead * 0.16)) : null;

  const samples: InverseVelocitySample[] = obsPoints.map((pt) => ({
    day: pt.day,
    label: `D+${pt.day}`,
    cumulativeDispMm: pt.cum,
    velocityMmDay: pt.vel,
    inverseVelocityDaysPerMm: pt.invV,
    extrapolatedLine: Number(Math.max(0, m * pt.day + b).toFixed(2)),
  }));

  // Append extrapolated projection points down to 1/v = 0 (capped cleanly for chart readability)
  const horizonDay =
    estimatedOnsetDay !== null ? Math.min(estimatedOnsetDay, currentDay + 180) : currentDay + 84;
  for (let d = currentDay + stepDays; d <= horizonDay; d += stepDays) {
    const ext = Math.max(0, m * d + b);
    samples.push({
      day: d,
      label: `D+${d}`,
      cumulativeDispMm: null,
      velocityMmDay: null,
      inverseVelocityDaysPerMm: null,
      extrapolatedLine: Number(ext.toFixed(2)),
    });
  }
  if (estimatedOnsetDay !== null && estimatedOnsetDay <= currentDay + 180) {
    const lastSample = samples[samples.length - 1];
    if (lastSample && lastSample.day < estimatedOnsetDay) {
      samples.push({
        day: estimatedOnsetDay,
        label: `T_f (D+${estimatedOnsetDay})`,
        cumulativeDispMm: null,
        velocityMmDay: null,
        inverseVelocityDaysPerMm: null,
        extrapolatedLine: 0,
      });
    }
  }

  const latest = obsPoints[obsPoints.length - 1];
  return {
    samples,
    currentDay,
    estimatedOnsetDay,
    daysToOnsetMin: daysAhead !== null && uncertaintyPad !== null ? Math.max(6, daysAhead - uncertaintyPad) : null,
    daysToOnsetMax: daysAhead !== null && uncertaintyPad !== null ? daysAhead + uncertaintyPad : null,
    currentVelocityMmDay: latest.vel,
    currentInvVelDaysPerMm: latest.invV,
    regressionR2: r2,
    regressionSlope: Number(m.toFixed(4)),
  };
}

// =============================================================================
// 3. SAR VIEWING GEOMETRY & MULTI-BAND PENETRATION LAB
// =============================================================================

export type SarBandId = 'x-band' | 'c-band' | 'l-band' | 'p-band';
export type TerrainMediumId = 'dry-rock' | 'moist-urban' | 'monsoon-clay' | 'dense-forest';

export interface SarBandSpec {
  id: SarBandId;
  name: string;
  shortName: string;
  wavelengthCm: number;
  frequencyGhz: number;
  pulseBandwidthMhz: number;
  missions: string;
  color: string;
}

export const SAR_BAND_SPECS: SarBandSpec[] = [
  {
    id: 'x-band',
    name: 'X-Band (3.0 cm)',
    shortName: 'X-Band · 3 cm',
    wavelengthCm: 3.0,
    frequencyGhz: 9.65,
    pulseBandwidthMhz: 150,
    missions: 'TerraSAR-X · COSMO-SkyMed · PAZ',
    color: '#A78BFA',
  },
  {
    id: 'c-band',
    name: 'C-Band (5.6 cm)',
    shortName: 'C-Band · 5.6 cm',
    wavelengthCm: 5.6,
    frequencyGhz: 5.4,
    pulseBandwidthMhz: 75,
    missions: 'ISRO EOS-04 / RISAT-1A · Sentinel-1',
    color: '#22D3EE',
  },
  {
    id: 'l-band',
    name: 'L-Band (24.0 cm)',
    shortName: 'L-Band · 24 cm',
    wavelengthCm: 24.0,
    frequencyGhz: 1.257,
    pulseBandwidthMhz: 40,
    missions: 'NASA-ISRO NISAR L-Band · ALOS-2',
    color: '#10B981',
  },
  {
    id: 'p-band',
    name: 'P-Band (65.0 cm)',
    shortName: 'P-Band · 65 cm',
    wavelengthCm: 65.0,
    frequencyGhz: 0.435,
    pulseBandwidthMhz: 6,
    missions: 'ESA BIOMASS · Deep Sub-Canopy SAR',
    color: '#F59E0B',
  },
];

export interface TerrainMediumSpec {
  id: TerrainMediumId;
  label: string;
  epsReal: number; // real dielectric permittivity epsilon'
  epsImag: number; // imaginary loss factor epsilon''
  canopyMultiplier: number; // volumetric scatter transmission factor for foliage
}

export const TERRAIN_MEDIA: TerrainMediumSpec[] = [
  {
    id: 'dry-rock',
    label: 'Dry Granitic / Sandy Soil (5% moisture)',
    epsReal: 4.2,
    epsImag: 0.16,
    canopyMultiplier: 1.0,
  },
  {
    id: 'moist-urban',
    label: 'Urban Moist Loam (18% moisture)',
    epsReal: 10.5,
    epsImag: 1.45,
    canopyMultiplier: 1.0,
  },
  {
    id: 'monsoon-clay',
    label: 'Saturated Monsoon Clay (36% moisture)',
    epsReal: 24.0,
    epsImag: 5.2,
    canopyMultiplier: 1.0,
  },
  {
    id: 'dense-forest',
    label: 'Himalayan / Tropical Forest Canopy',
    epsReal: 1.8,
    epsImag: 0.045,
    canopyMultiplier: 4.5,
  },
];

export interface SarGeometryResult {
  band: SarBandSpec;
  medium: TerrainMediumSpec;
  incidenceDeg: number;
  slopeDeg: number;
  slantRangeResM: number;
  flatGroundRangeResM: number;
  slopeGroundRangeResM: number | null; // null if layover singularity
  facingDistortion: 'Nominal' | 'Foreshortening' | 'Severe Foreshortening' | 'Layover Inversion';
  foreshorteningRatio: number; // sin(theta - theta_s) / sin(theta)
  backSlopeStatus: 'Illuminated Back-Slope' | 'Grazing Incidence' | 'Radar Shadow (No Return)';
  criticalShadowSlopeDeg: number;
  skinDepthCm: number;
  bandSkinDepthComparison: Array<{
    bandId: SarBandId;
    label: string;
    wavelengthCm: number;
    skinDepthCm: number;
    color: string;
  }>;
}

export function computeSarGeometryAndPenetration(
  bandId: SarBandId,
  incidenceDeg: number,
  slopeDeg: number,
  mediumId: TerrainMediumId
): SarGeometryResult {
  const band = SAR_BAND_SPECS.find((b) => b.id === bandId) ?? SAR_BAND_SPECS[1];
  const medium = TERRAIN_MEDIA.find((m) => m.id === mediumId) ?? TERRAIN_MEDIA[1];

  const c = 2.99792458e8; // speed of light m/s
  // Effective compressed pulse duration tau = 1 / Bandwidth
  const tauSec = 1 / (band.pulseBandwidthMhz * 1e6);
  const slantRangeResM = Number(((c * tauSec) / 2).toFixed(2));

  const thetaRad = (incidenceDeg * Math.PI) / 180;
  const slopeRad = (slopeDeg * Math.PI) / 180;
  const flatGroundRangeResM = Number((slantRangeResM / Math.sin(thetaRad)).toFixed(2));

  const isLayover = slopeDeg >= incidenceDeg;
  const localDiffRad = thetaRad - slopeRad;
  const slopeGroundRangeResM =
    !isLayover && Math.sin(localDiffRad) > 0.05
      ? Number((slantRangeResM / Math.sin(localDiffRad)).toFixed(2))
      : null;

  const foreshorteningRatio = isLayover
    ? 0
    : Number(Math.max(0, Math.sin(localDiffRad) / Math.sin(thetaRad)).toFixed(3));

  let facingDistortion: SarGeometryResult['facingDistortion'] = 'Nominal';
  if (isLayover) {
    facingDistortion = 'Layover Inversion';
  } else if (slopeDeg >= incidenceDeg * 0.65) {
    facingDistortion = 'Severe Foreshortening';
  } else if (slopeDeg >= 6) {
    facingDistortion = 'Foreshortening';
  }

  const criticalShadowSlopeDeg = Number((90 - incidenceDeg).toFixed(1));
  let backSlopeStatus: SarGeometryResult['backSlopeStatus'] = 'Illuminated Back-Slope';
  if (slopeDeg > criticalShadowSlopeDeg) {
    backSlopeStatus = 'Radar Shadow (No Return)';
  } else if (slopeDeg >= criticalShadowSlopeDeg - 6) {
    backSlopeStatus = 'Grazing Incidence';
  }

  const calcSkinDepthCm = (lambdaCm: number) => {
    const rawCm =
      ((lambdaCm * Math.sqrt(medium.epsReal)) / (2 * Math.PI * medium.epsImag)) *
      medium.canopyMultiplier;
    return Number(rawCm.toFixed(1));
  };

  const skinDepthCm = calcSkinDepthCm(band.wavelengthCm);

  const bandSkinDepthComparison = SAR_BAND_SPECS.map((b) => ({
    bandId: b.id,
    label: b.shortName,
    wavelengthCm: b.wavelengthCm,
    skinDepthCm: calcSkinDepthCm(b.wavelengthCm),
    color: b.color,
  }));

  return {
    band,
    medium,
    incidenceDeg,
    slopeDeg,
    slantRangeResM,
    flatGroundRangeResM,
    slopeGroundRangeResM,
    facingDistortion,
    foreshorteningRatio,
    backSlopeStatus,
    criticalShadowSlopeDeg,
    skinDepthCm,
    bandSkinDepthComparison,
  };
}
