import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MINTPY_BACKEND_URL = (process.env.MINTPY_BACKEND_URL || '').trim().replace(/\/+$/, '');

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in server environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  // 1. MintPy Backend Connectivity Status (honest reporting — never fakes MintPy execution)
  app.get('/api/mintpy/status', async (_req, res) => {
    if (!MINTPY_BACKEND_URL) {
      return res.json({
        connected: false,
        mintpyInstalled: false,
        mode: 'demonstration',
        backendUrl: null,
        engine: 'Built-in Demonstration Mode (No Python MintPy Server Connected)',
        message:
          'MINTPY_BACKEND_URL is not configured. Processing runs use transparent Demonstration Mode and do not claim live MintPy execution.',
      });
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      const upstream = await fetch(`${MINTPY_BACKEND_URL}/health`, {
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!upstream.ok) {
        throw new Error(`HTTP ${upstream.status}`);
      }
      const data = (await upstream.json()) as Record<string, unknown>;
      return res.json({
        connected: true,
        mintpyInstalled: Boolean(data.mintpy_installed),
        mode: data.mintpy_installed ? 'live_mintpy' : 'demonstration',
        backendUrl: MINTPY_BACKEND_URL,
        engine: data.mintpy_installed
          ? `Connected Python FastAPI + MintPy ${String(data.mintpy_version || '')}`.trim()
          : 'Connected Python FastAPI (MintPy package not installed on host)',
        message: data.mintpy_installed
          ? 'Live MintPy processing backend connected.'
          : 'Python backend reachable, but MintPy is not installed; falling back to Demonstration Mode.',
      });
    } catch (err) {
      return res.json({
        connected: false,
        mintpyInstalled: false,
        mode: 'demonstration',
        backendUrl: MINTPY_BACKEND_URL,
        engine: 'Demonstration Mode (Python MintPy Backend Unreachable)',
        message: `Could not reach configured MintPy backend (${err instanceof Error ? err.message : 'connection failed'}). Operating in clearly labelled Demonstration Mode.`,
      });
    }
  });

  // 2. MintPy Pipeline Runner (proxies to real FastAPI MintPy if available, else returns honest Demonstration trace)
  app.post('/api/mintpy/run', async (req, res) => {
    const config = req.body as {
      regionId?: string;
      regionName?: string;
      datasetName?: string;
      sensorMissionName?: string;
      mintpyProcessor?: string;
      wavelengthCm?: number;
      processingMode?: string;
      referencePoint?: { id: string; lat: number; lng: number };
      troposphericMethod?: string;
      inversionWeight?: string;
      unwrapCorrection?: string;
      coherenceThreshold?: number;
      deramp?: string;
      topographicResidual?: boolean;
    };

    if (MINTPY_BACKEND_URL) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 12000);
        const upstream = await fetch(`${MINTPY_BACKEND_URL}/api/v1/mintpy/process`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(config),
          signal: controller.signal,
        });
        clearTimeout(timeout);
        if (upstream.ok) {
          const payload = await upstream.json();
          return res.json({
            mode: 'live_mintpy',
            executedByMintPy: true,
            ...payload,
          });
        }
      } catch {
        // Fall through cleanly to explicitly labelled demonstration trace
      }
    }

    const refLat = config.referencePoint?.lat?.toFixed(4) ?? '0.0000';
    const refLng = config.referencePoint?.lng?.toFixed(4) ?? '0.0000';
    const tropo = config.troposphericMethod || 'pyaps_ERA5';
    const weight = config.inversionWeight || 'var';
    const unwrap = config.unwrapCorrection || 'bridging+phase_closure';
    const cohThresh = typeof config.coherenceThreshold === 'number' ? config.coherenceThreshold : 0.7;
    const deramp = config.deramp || 'linear';
    const topo = config.topographicResidual !== false ? 'yes' : 'no';
    const processor = config.mintpyProcessor || 'isce';
    const procMode = config.processingMode || 'SBAS';
    const missionLabel = config.sensorMissionName || 'EOS-04 / RISAT-1A (C-Band MRS)';

    const cfgText = [
      `# MintPy smallbaselineApp.cfg (Generated by GEOINSIGHT AI — ISRO/NISAR Workbench)`,
      `# Target Region: ${config.regionName || 'Selected Study Basin'}`,
      `# Sensor Mission: ${missionLabel} (λ = ${config.wavelengthCm ?? 5.6} cm) | Mode: ${procMode}`,
      `mintpy.load.processor                 = ${processor}`,
      `mintpy.network.coherenceBased         = yes`,
      `mintpy.network.minCoherence           = ${cohThresh.toFixed(2)}`,
      `mintpy.reference.lalo                 = ${refLat}, ${refLng}`,
      `mintpy.unwrapError.method             = ${unwrap}`,
      `mintpy.networkInversion.weightFunc    = ${weight}`,
      `mintpy.networkInversion.minTempCoh    = ${cohThresh.toFixed(2)}`,
      `mintpy.troposphericDelay.method       = ${tropo}`,
      `mintpy.deramp                         = ${deramp}`,
      `mintpy.topographicResidual            = ${topo}`,
      `mintpy.velocity.startDate             = auto`,
      `mintpy.velocity.endDate               = auto`,
    ].join('\n');

    const now = new Date();
    const fmt = (offsetSec: number) =>
      new Date(now.getTime() + offsetSec * 1000).toISOString().split('T')[1].slice(0, 8);

    const logs = [
      `[${fmt(0)}] [DEMONSTRATION MODE] Local MintPy Python runtime not connected; executing ${procMode} workflow trace for ${missionLabel}.`,
      `[${fmt(1)}] [INFO] Dataset metadata loaded: ${config.datasetName || 'Demonstration InSAR Stack'} (processor=${processor})`,
      `[${fmt(2)}] [STEP 1/7] modify_network.py — temporal/spatial B_perp network filtered with γ_min >= ${cohThresh.toFixed(2)}.`,
      `[${fmt(3)}] [STEP 2/7] reference_point.py — bedrock reference anchor locked at (${refLat}, ${refLng}) [${config.referencePoint?.id || 'REF'}].`,
      `[${fmt(4)}] [STEP 3/7] correct_unwrap_error.py — unwrapping correction applied: ${unwrap}.`,
      `[${fmt(5)}] [STEP 4/7] invert_network.py — ${procMode} weighted least-squares inversion (weightFunc=${weight}).`,
      `[${fmt(6)}] [STEP 5/7] correct_tropo.py — Atmospheric Phase Screen (APS) removal configured: ${tropo}.`,
      `[${fmt(7)}] [STEP 6/7] correct_topography.py — DEM elevation residual estimation=${topo}, phase ramp=${deramp}.`,
      `[${fmt(8)}] [STEP 7/7] timeseries2velocity.py — linear + sinusoidal seasonal LOS velocity & ±σ uncertainty estimated.`,
      `[${fmt(9)}] [COMPLETE] Demonstration pipeline run finished. Connect /backend/mintpy_server.py to execute real HDF5 MintPy inversions.`,
    ];

    return res.json({
      mode: 'demonstration',
      executedByMintPy: false,
      runId: `DEMO-${Date.now().toString(36).toUpperCase()}`,
      completedAt: new Date().toISOString(),
      cfgText,
      logs,
      metrics: {
        temporalCoherenceThreshold: cohThresh,
        inversionWeightFunc: weight,
        troposphericModel: tropo,
        unwrappingCorrection: unwrap,
        estimatedVelocityUncertaintyMmYr: Number((1.05 + (1 - cohThresh) * 2.2).toFixed(2)),
      },
    });
  });

  // 3. ISRO/NDMA-Style AI Geophysical & Disaster-Management Briefing via Server-Side Gemini SDK
  app.post('/api/ai/hotspot-analysis', async (req, res) => {
    try {
      const {
        regionName,
        targetZoneName,
        sensorMissionName,
        dataProvenance,
        satelliteSource,
        monitoringPeriod,
        summaryStats,
        topStations,
        hotspots,
        focusQuestion,
      } = req.body as {
        regionName: string;
        targetZoneName?: string;
        sensorMissionName?: string;
        dataProvenance: string;
        satelliteSource: string;
        monitoringPeriod: string;
        summaryStats: Record<string, unknown>;
        topStations: Array<Record<string, unknown>>;
        hotspots: Array<Record<string, unknown>>;
        focusQuestion?: string;
      };

      if (!regionName || !Array.isArray(topStations)) {
        return res.status(400).json({ error: 'Missing required region and station telemetry payload.' });
      }

      const ai = getGeminiClient();
      const zoneLabel = targetZoneName || `Full Study Basin — ${regionName}`;
      const missionLabel = sensorMissionName || satelliteSource;

      const prompt = `
Prepare a rigorous ISRO / NRSC / NDMA-style Technical Assessment Report for the following InSAR ground deformation study zone:

Target Region: ${regionName}
Focused Deformation Zone: ${zoneLabel}
Active SAR Mission / Payload: ${missionLabel}
Data Provenance: ${dataProvenance}
Monitoring Period: ${monitoringPeriod}
Summary Metrics: ${JSON.stringify(summaryStats)}
Flagged Spatial Hotspots: ${JSON.stringify(hotspots)}
Persistent Scatterer (PS/SBAS) Telemetry (including velocity, ±sigma uncertainty, DEM elevation residual, infrastructure risk class, asset & mechanism): ${JSON.stringify(topStations.slice(0, 12))}
${focusQuestion ? `Specific Engineering / Disaster-Management Inquiry: ${focusQuestion}` : ''}

Produce a structured technical assessment report that:
1. Explicitly acknowledges dataset provenance (${dataProvenance}) and SAR sensor geometry (${missionLabel}).
2. Correlates observed subsidence velocities (mm/yr ± sigma) and seasonal amplitudes specifically against:
   (a) Groundwater extraction / aquifer drawdown & monsoon recharge cycles,
   (b) Urban construction load, metro TBM tunneling/dewatering, or reclaimed coastal fill surcharge,
   (c) Geological fault lines, thrust zones (e.g., Main Central Thrust), or riverbank toe erosion.
3. Evaluates each hotspot's infrastructure monitoring risk class (Critical / Moderate / Stable) and linear vs. seasonal trend dynamics.
4. Flags specific Persistent Scatterer (PS) anomalies (acceleration, differential gradient, or low coherence).
5. Provides an actionable NDMA-aligned disaster-management & engineering validation plan split into:
   - Immediate Instrumentation (continuous GNSS/CORS, piezometers, inclinometers),
   - Engineering Audits (drainage lining, dewatering control, retaining wall inspection),
   - Long-Term Radar Monitoring (NISAR L/S-band + EOS-04 ascending/descending decomposition, corner reflectors).
6. Includes a strict scientific disclaimer stating that InSAR surface motion observations and AI interpretations are monitoring prioritizations only and NEVER definitive predictions of structural failure.
`.trim();

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are a senior ISRO / NRSC radar geodesist and NDMA geotechnical hazard advisor specializing in EOS-04/RISAT-1A, NISAR L/S-band, and MintPy PS-InSAR/SBAS urban and Himalayan deformation intelligence. Cite exact station IDs, velocities, ±sigma uncertainties, and elevation residuals from the supplied payload. Never invent measurements not present in the payload, never falsely claim demonstration data was processed by live MintPy, and NEVER present satellite surface displacement as a definitive prediction of structural failure.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reportReferenceId: { type: Type.STRING },
              briefingClassification: { type: Type.STRING },
              executiveSummary: { type: Type.STRING },
              geophysicalCorrelations: {
                type: Type.OBJECT,
                properties: {
                  groundwaterExtraction: { type: Type.STRING },
                  urbanConstructionLoad: { type: Type.STRING },
                  faultAndSlopeTectonics: { type: Type.STRING },
                },
                required: [
                  'groundwaterExtraction',
                  'urbanConstructionLoad',
                  'faultAndSlopeTectonics',
                ],
              },
              hotspotFindings: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    zoneName: { type: Type.STRING },
                    monitoringPriority: { type: Type.STRING },
                    infrastructureRisk: {
                      type: Type.STRING,
                      description: 'One of: Critical, Moderate, Stable',
                    },
                    velocitySummary: { type: Type.STRING },
                    probableGeophysicalDriver: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                  },
                  required: [
                    'zoneName',
                    'monitoringPriority',
                    'infrastructureRisk',
                    'velocitySummary',
                    'probableGeophysicalDriver',
                    'explanation',
                  ],
                },
              },
              trendAnalysis: { type: Type.STRING },
              anomalies: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    stationId: { type: Type.STRING },
                    anomalyType: { type: Type.STRING },
                    severity: { type: Type.STRING },
                    interpretation: { type: Type.STRING },
                  },
                  required: ['stationId', 'anomalyType', 'severity', 'interpretation'],
                },
              },
              historicalComparisonSummary: { type: Type.STRING },
              riskIndicators: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    indicator: { type: Type.STRING },
                    level: { type: Type.STRING },
                    rationale: { type: Type.STRING },
                  },
                  required: ['indicator', 'level', 'rationale'],
                },
              },
              ndmaActionPlan: {
                type: Type.OBJECT,
                properties: {
                  immediateInstrumentation: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  engineeringAudits: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  longTermRadarMonitoring: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                },
                required: [
                  'immediateInstrumentation',
                  'engineeringAudits',
                  'longTermRadarMonitoring',
                ],
              },
              recommendedValidation: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              scientificDisclaimer: { type: Type.STRING },
            },
            required: [
              'reportReferenceId',
              'briefingClassification',
              'executiveSummary',
              'geophysicalCorrelations',
              'hotspotFindings',
              'trendAnalysis',
              'anomalies',
              'historicalComparisonSummary',
              'riskIndicators',
              'ndmaActionPlan',
              'recommendedValidation',
              'scientificDisclaimer',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        return res.status(502).json({ error: 'Gemini returned an empty technical briefing response.' });
      }

      const parsed = JSON.parse(rawText);
      return res.json({
        generatedAt: new Date().toISOString(),
        modelUsed: 'gemini-4-hydrogen',
        provenanceLabel: 'AI-Generated Interpretation',
        sourceDatasetProvenance: dataProvenance,
        targetZoneName: zoneLabel,
        sensorMissionName: missionLabel,
        analysis: parsed,
      });
    } catch (error) {
      console.error('[AI Hotspot Analysis Error]', error);
      const message = error instanceof Error ? error.message : 'Unexpected server error calling Gemini API.';
      return res.status(500).json({
        error: message,
        hint: 'Ensure GEMINI_API_KEY is configured in Settings > Secrets and try again.',
      });
    }
  });

  // Vite dev middleware vs static production serving
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GEOINSIGHT AI server running on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start GEOINSIGHT AI server:', err);
  process.exit(1);
});
