import React, { useMemo, useState } from 'react';
import {
  Check,
  CloudRain,
  Copy,
  Database,
  ExternalLink,
  Layers,
  Map as MapIcon,
  Radio,
  Satellite,
  Terminal,
  Waves,
} from 'lucide-react';
import {
  BHOONIDHI_GRANULES,
  BhoonidhiGranule,
  BhoonidhiProductLevel,
  INDIAN_EO_PORTALS,
  REGION_INDIAN_EO_LAYERS,
} from '../../data/indianEoCatalog';
import {
  ModuleId,
  RegionDataset,
  SensorMissionId,
  SensorMissionPreset,
} from '../../types/insar';
import {
  computeSarGeometryAndPenetration,
  TERRAIN_MEDIA,
  TerrainMediumId,
} from '../../utils/iirsLevel3Physics';

interface IndianEoHubModuleProps {
  activeRegion: RegionDataset;
  activeMission: SensorMissionPreset;
  stagedGranuleId: string | null;
  showMosdacPwv: boolean;
  showBhuvanVedas: boolean;
  compact?: boolean;
  onToggleMosdacPwv: () => void;
  onToggleBhuvanVedas: () => void;
  onStageGranule: (granule: BhoonidhiGranule, jumpToMap?: boolean) => void;
  onNavigate: (module: ModuleId) => void;
}

export const IndianEoHubModule: React.FC<IndianEoHubModuleProps> = ({
  activeRegion,
  activeMission,
  stagedGranuleId,
  showMosdacPwv,
  showBhuvanVedas,
  compact = false,
  onToggleMosdacPwv,
  onToggleBhuvanVedas,
  onStageGranule,
  onNavigate,
}) => {
  const [missionFilter, setMissionFilter] = useState<'all' | SensorMissionId>('all');
  const [productFilter, setProductFilter] = useState<'all' | BhoonidhiProductLevel>('all');
  const [corridorFilter, setCorridorFilter] = useState<'all' | string>('all');

  const [enableHdf5ToGeoTiff, setEnableHdf5ToGeoTiff] = useState(true);
  const [enableSarPolTool, setEnableSarPolTool] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Interactive C-Band (5.6 cm) vs. L-Band (24.0 cm) Skin-Depth Calculator state
  const [mediumId, setMediumId] = useState<TerrainMediumId>('moist-urban');
  const [incidenceDeg, setIncidenceDeg] = useState<number>(35.8);
  const [moistureFactor, setMoistureFactor] = useState<number>(1.0);

  const filteredGranules = useMemo(() => {
    return BHOONIDHI_GRANULES.filter((g) => {
      if (missionFilter !== 'all' && g.missionId !== missionFilter) return false;
      if (productFilter !== 'all' && g.productLevel !== productFilter) return false;
      if (corridorFilter !== 'all' && g.regionId !== corridorFilter) return false;
      return true;
    });
  }, [missionFilter, productFilter, corridorFilter]);

  const activeGranule =
    BHOONIDHI_GRANULES.find((g) => g.id === stagedGranuleId) ??
    filteredGranules[0] ??
    BHOONIDHI_GRANULES[0];

  const regionLayers =
    REGION_INDIAN_EO_LAYERS[activeRegion.id] ?? REGION_INDIAN_EO_LAYERS['bengaluru-metro-aquifer'];

  // Live Skin-Depth Physics (EOS-04 C-Band 5.6 cm, NISAR S-Band 9.4 cm, NISAR L-Band 24.0 cm)
  const skinDepthModel = useMemo(() => {
    const baseC = computeSarGeometryAndPenetration('c-band', incidenceDeg, 8, mediumId);
    const baseL = computeSarGeometryAndPenetration('l-band', incidenceDeg, 8, mediumId);

    // Higher dielectric moisture attenuates penetration inversely with sqrt(moistureFactor)
    const atten = 1 / Math.sqrt(Math.max(0.45, moistureFactor));
    const cDepthCm = Number((baseC.skinDepthCm * atten).toFixed(1));
    const sDepthCm = Number(((baseC.skinDepthCm * (9.4 / 5.6)) * atten).toFixed(1));
    const lDepthCm = Number((baseL.skinDepthCm * atten).toFixed(1));
    const maxDepth = Math.max(10, lDepthCm * 1.12);

    return {
      medium: baseL.medium,
      cDepthCm,
      sDepthCm,
      lDepthCm,
      lToCRatio: Number((lDepthCm / Math.max(0.1, cDepthCm)).toFixed(2)),
      maxDepth,
      slantRangeResM: baseL.slantRangeResM,
      groundRangeResM: baseL.flatGroundRangeResM,
    };
  }, [mediumId, incidenceDeg, moistureFactor]);

  const generatedCliCommand = useMemo(() => {
    const lines: string[] = [
      `# Simulated ISRO Bhoonidhi / IMGEOS Staging Pipeline (${activeGranule.bhoonidhiCollection})`,
      `bhoonidhi-cli fetch --granule "${activeGranule.granuleName}" --out ./raw_slc/`,
    ];
    if (enableHdf5ToGeoTiff) {
      lines.push(
        `HDF5toGeoTIFF.py --input ./raw_slc/${activeGranule.granuleName} --dataset /science/${activeGranule.missionId === 'nisar-s' ? 'SSAR' : 'LSAR'}/${activeGranule.productLevel.replace('L1-', '').replace('L2-', '')}/grids/frequencyA/${activeGranule.polarization.slice(0, 2)} --epsg 32643 --out ./geotiff/`
      );
    }
    if (enableSarPolTool) {
      lines.push(
        `SARPolTool --in ./raw_slc/${activeGranule.granuleName} --pol ${activeGranule.polarization} --decomp m_delta_hybrid --multilook 4x2 --out ./pol_products/`
      );
    }
    lines.push(
      `smallbaselineApp.py ./mintpy/${activeGranule.regionId}.cfg --tropo ${showMosdacPwv ? 'pyaps_ERA5_MOSDAC_PWV' : 'pyaps_ERA5'}`
    );
    return lines.join('\n');
  }, [activeGranule, enableHdf5ToGeoTiff, enableSarPolTool, showMosdacPwv]);

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  };

  return (
    <div className={compact ? 'space-y-5' : 'space-y-6 pb-8'}>
      {/* Section Header (Full-page mode only) */}
      {!compact && (
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#16243A] pb-4">
          <div>
            <div className="font-mono text-[11px] font-semibold text-cyan-400">
              INDIAN EARTH OBSERVATION &amp; SAR CATALOG · SIMULATED METADATA WORKBENCH
            </div>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-50">
              ISRO Bhoonidhi, NISAR &amp; SAC INDUS / MIDAS Resource Hub
            </h1>
            <p className="mt-1 max-w-3xl text-xs text-slate-400 leading-relaxed">
              Inspect simulated Bhoonidhi / IMGEOS NISAR (L- &amp; S-Band Baseline v1.4.0{' '}
              <span className="font-mono text-slate-200">L1-RSLC · L2-GSLC · L2-GCOV · L2-GUNW</span>) and
              EOS-04 granules, compare C-Band vs. L-Band skin-depth penetration, configure{' '}
              <span className="font-mono text-slate-200">HDF5toGeoTIFF</span> and{' '}
              <span className="font-mono text-slate-200">SARPolTool</span> stages, and sync MOSDAC/Bhuvan/VEDAS
              layers onto the Canvas Map.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('map')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-300 transition-colors cursor-pointer whitespace-nowrap"
          >
            <MapIcon className="h-3.5 w-3.5" />
            Open Live Orbital Map
          </button>
        </div>
      )}

      {/* 1. Bhoonidhi / IMGEOS Granule Inspector */}
      <section className="rounded-xl border border-[#192A44] bg-[#08101E] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Satellite className="h-4 w-4 text-cyan-400 shrink-0" />
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-100">
                ISRO Bhoonidhi (<span className="font-mono text-cyan-300">bhoonidhi.nrsc.gov.in</span>) Granule Inspector
              </h2>
              <p className="text-[11px] text-slate-400">
                NISAR L/S-Band Baseline v1.4.0 (incidence 35.3°–36.3°), EOS-04 MRS-SLC &amp; Sentinel-1 IW TOPSAR simulated metadata.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter Bhoonidhi granules by SAR mission"
              value={missionFilter}
              onChange={(e) => setMissionFilter(e.target.value as 'all' | SensorMissionId)}
              className="rounded-lg border border-[#22385A] bg-[#060C18] px-2.5 py-1.5 font-mono text-xs text-slate-200 focus:border-cyan-400 focus:outline-none cursor-pointer"
            >
              <option value="all">All Missions ({BHOONIDHI_GRANULES.length})</option>
              <option value="nisar-l">NISAR L-Band</option>
              <option value="nisar-s">NISAR S-Band</option>
              <option value="eos04-c">EOS-04 (RISAT-1A)</option>
              <option value="eos05-geo">EOS-05 (GEO Sept 2026)</option>
              <option value="sentinel1-c">Sentinel-1 IW TOPSAR</option>
            </select>

            <select
              aria-label="Filter Bhoonidhi granules by product level"
              value={productFilter}
              onChange={(e) => setProductFilter(e.target.value as 'all' | BhoonidhiProductLevel)}
              className="rounded-lg border border-[#22385A] bg-[#060C18] px-2.5 py-1.5 font-mono text-xs text-slate-200 focus:border-cyan-400 focus:outline-none cursor-pointer"
            >
              <option value="all">All Levels</option>
              <option value="L2-GUNW">L2-GUNW</option>
              <option value="L2-GCOV">L2-GCOV</option>
              <option value="L2-GSLC">L2-GSLC</option>
              <option value="L1-RSLC">L1-RSLC</option>
              <option value="MRS-SLC">MRS-SLC</option>
              <option value="GEO-L2A">GEO-L2A (EOS-05)</option>
              <option value="IW-TOPSAR">IW-TOPSAR</option>
            </select>

            <select
              aria-label="Filter Bhoonidhi granules by Indian corridor"
              value={corridorFilter}
              onChange={(e) => setCorridorFilter(e.target.value)}
              className="rounded-lg border border-[#22385A] bg-[#060C18] px-2.5 py-1.5 font-mono text-xs text-slate-200 focus:border-cyan-400 focus:outline-none cursor-pointer"
            >
              <option value="all">All Indian Sites</option>
              <option value="bengaluru-metro-aquifer">Bengaluru Corridor</option>
              <option value="joshimath-himalayan-slope">Joshimath–Badrinath</option>
              <option value="nagapattinam-brahmaputra-floodplain">Nagapattinam / Brahmaputra</option>
              <option value="jharia-coalfield">Jharia Coalfield</option>
              <option value="mumbai-coastal-subsidence">Mumbai Coastal Bay</option>
            </select>
          </div>
        </div>

        {/* Granule Metadata Table */}
        <div className="overflow-x-auto rounded-lg border border-[#16253D] bg-[#050A14]">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#16253D] font-mono text-[10px] uppercase tracking-wider text-slate-400">
                <th className="px-3 py-2">Granule &amp; Mission</th>
                <th className="px-3 py-2">Product</th>
                <th className="px-3 py-2">Incidence</th>
                <th className="px-3 py-2">Pol / Path</th>
                <th className="px-3 py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#122036] text-xs">
              {filteredGranules.map((g) => {
                const isStaged = stagedGranuleId === g.id;
                return (
                  <tr
                    key={g.id}
                    className={`transition-colors ${
                      isStaged ? 'bg-cyan-500/10' : 'hover:bg-[#0A1527]'
                    }`}
                  >
                    <td className="px-3 py-2 max-w-[260px]">
                      <div className="font-mono text-[11px] font-semibold text-cyan-200 truncate" title={g.granuleName}>
                        {g.granuleName}
                      </div>
                      <div className="mt-0.5 text-[10px] text-slate-400 truncate">
                        <span className="font-semibold text-slate-200">{g.missionLabel}</span> · {g.corridorName}
                      </div>
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px] whitespace-nowrap">
                      <div className="font-semibold text-emerald-300">{g.productLevel}</div>
                      <div className="text-[10px] text-slate-500">{g.baselineVersion}</div>
                    </td>
                    <td className="px-3 py-2 font-mono text-[11px] text-amber-300 whitespace-nowrap tabular-nums">
                      {g.incidenceDeg.toFixed(1)}°
                    </td>
                    <td className="px-3 py-2 font-mono text-[10px] text-slate-300 whitespace-nowrap">
                      <div>{g.polarization}</div>
                      <div className="text-slate-500">{g.pathFrame}</div>
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onStageGranule(g, false)}
                        className={`rounded-md border px-2 py-1 font-mono text-[10px] font-semibold transition-colors cursor-pointer ${
                          isStaged
                            ? 'border-emerald-400/60 bg-emerald-500/18 text-emerald-200'
                            : 'border-[#264066] bg-[#0B1629] text-cyan-200 hover:border-cyan-400'
                        }`}
                      >
                        {isStaged ? 'Staged ✓' : 'Stage'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onStageGranule(g, true)}
                        className="ml-1.5 rounded-md border border-cyan-400/45 bg-cyan-400/15 px-2 py-1 font-mono text-[10px] font-semibold text-cyan-200 hover:bg-cyan-400 hover:text-slate-950 transition-colors cursor-pointer"
                      >
                        Load Map
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Interactive C-Band (5.6 cm) vs L-Band (24.0 cm) Skin-Depth Calculator */}
        <div className="rounded-xl border border-[#172842] bg-[#050B16] p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#132238] pb-2.5">
            <div className="flex items-center gap-2">
              <Radio className="h-4 w-4 text-emerald-400 shrink-0" />
              <div>
                <h3 className="font-display text-xs font-semibold text-slate-100">
                  Interactive C-Band (5.6 cm) vs. L-Band (24.0 cm) Radar Skin-Depth Calculator
                </h3>
                <div className="font-mono text-[10px] text-slate-400">
                  δ_p = (λ · √ε′) / (2π · ε″) · Compare EOS-04 C-Band, NISAR S-Band (9.4 cm) &amp; NISAR L-Band penetration
                </div>
              </div>
            </div>
            <div className="font-mono text-[11px] font-bold text-emerald-300 tabular-nums">
              L-Band penetrates {skinDepthModel.lToCRatio}× deeper than C-Band
            </div>
          </div>

          <div className={`grid gap-4 ${compact ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12'}`}>
            <div className={compact ? 'space-y-3' : 'lg:col-span-5 space-y-3'}>
              <div className="flex flex-wrap gap-1.5">
                {TERRAIN_MEDIA.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMediumId(m.id)}
                    className={`rounded-md border px-2 py-1 font-mono text-[10px] transition-colors cursor-pointer ${
                      mediumId === m.id
                        ? 'border-cyan-400/70 bg-cyan-500/18 text-cyan-200 font-semibold'
                        : 'border-[#1E3250] bg-[#081121] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {m.label.split('(')[0].trim()}
                  </button>
                ))}
              </div>

              <div className="space-y-1">
                <div className="flex justify-between font-mono text-[10px] text-slate-400 tabular-nums">
                  <span>NISAR Incidence Angle θ</span>
                  <span className="text-amber-300 font-semibold">{incidenceDeg.toFixed(1)}° (35.3°–36.3° nominal)</span>
                </div>
                <input
                  type="range"
                  aria-label="SAR incidence angle"
                  min={25}
                  max={50}
                  step={0.1}
                  value={incidenceDeg}
                  onChange={(e) => setIncidenceDeg(Number(e.target.value))}
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between font-mono text-[10px] text-slate-400 tabular-nums">
                  <span>Dielectric Soil Moisture Scaling</span>
                  <span className="text-cyan-300 font-semibold">{Math.round(moistureFactor * 100)}% nominal ε″</span>
                </div>
                <input
                  type="range"
                  aria-label="Soil moisture dielectric scaling"
                  min={0.5}
                  max={2.2}
                  step={0.05}
                  value={moistureFactor}
                  onChange={(e) => setMoistureFactor(Number(e.target.value))}
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </div>
            </div>

            {/* Live Penetration Bar SVG */}
            <div className={compact ? 'space-y-2.5' : 'lg:col-span-7 space-y-2.5'}>
              <div className="rounded-lg border border-[#14233B] bg-[#03070F] p-3">
                <svg viewBox="0 0 420 112" className="w-full h-[112px]">
                  {[
                    { label: 'EOS-04 C-Band (5.6 cm)', depth: skinDepthModel.cDepthCm, color: '#22D3EE', y: 12 },
                    { label: 'NISAR S-Band (9.4 cm)', depth: skinDepthModel.sDepthCm, color: '#A78BFA', y: 46 },
                    { label: 'NISAR L-Band (24.0 cm)', depth: skinDepthModel.lDepthCm, color: '#10B981', y: 80 },
                  ].map((row) => {
                    const barW = Math.max(8, (row.depth / skinDepthModel.maxDepth) * 215);
                    return (
                      <g key={row.label}>
                        <text x={4} y={row.y + 13} fill="#CBD5E1" fontSize="9.5" fontFamily="JetBrains Mono">
                          {row.label}
                        </text>
                        <rect x={148} y={row.y + 2} width={215} height={15} rx={3} fill="#0B1528" />
                        <rect x={148} y={row.y + 2} width={barW} height={15} rx={3} fill={row.color} fillOpacity={0.85} />
                        <text
                          x={370}
                          y={row.y + 13}
                          fill={row.color}
                          fontSize="10"
                          fontWeight="700"
                          fontFamily="JetBrains Mono"
                        >
                          {row.depth.toFixed(1)} cm
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-slate-400 tabular-nums">
                <span>
                  ε′ = {skinDepthModel.medium.epsReal} · ε″ = {(skinDepthModel.medium.epsImag * moistureFactor).toFixed(2)}
                </span>
                <span>
                  Ground-Range Res: <strong className="text-slate-200">{skinDepthModel.groundRangeResM} m</strong>
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* HDF5toGeoTIFF & SARPolTool Conversion Toggles + Live Pipeline CLI */}
        <div className={`grid gap-4 pt-1 ${compact ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12'}`}>
          <div className={`${compact ? '' : 'lg:col-span-5'} rounded-lg border border-[#172842] bg-[#060C18] p-3.5 space-y-2.5`}>
            <div className="flex items-center gap-2 font-mono text-[11px] font-semibold text-slate-200">
              <Terminal className="h-3.5 w-3.5 text-cyan-400" />
              Pre-InSAR Granule Conversion Utilities
            </div>

            <label className="flex items-start justify-between gap-3 rounded-lg border border-[#1A2D4A] bg-[#091324] p-2.5 cursor-pointer">
              <div>
                <div className="font-mono text-xs font-semibold text-cyan-200">HDF5toGeoTIFF Converter</div>
                <p className="mt-0.5 text-[10px] text-slate-400">
                  Extracts NISAR L1-RSLC / L2-GSLC / L2-GCOV / L2-GUNW HDF5 arrays into UTM GeoTIFF rasters.
                </p>
              </div>
              <input
                type="checkbox"
                checked={enableHdf5ToGeoTiff}
                onChange={(e) => setEnableHdf5ToGeoTiff(e.target.checked)}
                className="mt-1 h-4 w-4 accent-cyan-400 cursor-pointer shrink-0"
              />
            </label>

            <label className="flex items-start justify-between gap-3 rounded-lg border border-[#1A2D4A] bg-[#091324] p-2.5 cursor-pointer">
              <div>
                <div className="font-mono text-xs font-semibold text-emerald-300">SARPolTool Hybrid-Pol Processor</div>
                <p className="mt-0.5 text-[10px] text-slate-400">
                  Computes compact-pol RH/RV M-Delta Even/Volume/Odd decomposition for flooded wetlands &amp; urban reflectors.
                </p>
              </div>
              <input
                type="checkbox"
                checked={enableSarPolTool}
                onChange={(e) => setEnableSarPolTool(e.target.checked)}
                className="mt-1 h-4 w-4 accent-emerald-400 cursor-pointer shrink-0"
              />
            </label>
          </div>

          <div className={`${compact ? '' : 'lg:col-span-7'} rounded-lg border border-[#172842] bg-[#050A14] p-3.5 flex flex-col justify-between gap-2.5`}>
            <div className="flex items-center justify-between gap-2">
              <div className="font-mono text-[11px] text-slate-300 truncate">
                Staged CLI · <span className="text-cyan-300">{activeGranule.id}</span> ({activeGranule.productLevel})
              </div>
              <button
                type="button"
                onClick={() => handleCopy('cli-preview', generatedCliCommand)}
                className="inline-flex items-center gap-1 rounded-md border border-[#22385A] bg-[#0A1426] px-2 py-1 font-mono text-[10px] text-slate-200 hover:border-cyan-400 cursor-pointer shrink-0"
              >
                {copiedId === 'cli-preview' ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3 text-cyan-400" />
                    Copy CLI
                  </>
                )}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-md border border-[#132238] bg-[#03070F] p-2.5 font-mono text-[10px] leading-relaxed text-cyan-200/95">
              {generatedCliCommand}
            </pre>
            <div className="font-mono text-[10px] text-slate-400">
              Active Sensor: {activeMission.shortName} ({activeMission.band}, λ = {activeMission.wavelengthCm} cm) · Site: {activeRegion.city}
            </div>
          </div>
        </div>
      </section>

      {/* 2. MOSDAC PWV & Bhuvan/VEDAS Overlay Sync */}
      <section className={`grid gap-4 ${compact ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-2'}`}>
        <div className="rounded-xl border border-[#192A44] bg-[#08101E] p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <CloudRain className="h-4 w-4 text-violet-400 shrink-0" />
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-100">
                  MOSDAC Tropospheric PWV Layer
                </h2>
                <p className="text-[10px] text-slate-400">{regionLayers.pwvSummary.sensorSource}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleMosdacPwv}
              className={`rounded-lg border px-2.5 py-1 font-mono text-[10px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                showMosdacPwv
                  ? 'border-violet-400/60 bg-violet-500/20 text-violet-200'
                  : 'border-[#22385A] bg-[#060C18] text-slate-400 hover:text-slate-200'
              }`}
            >
              {showMosdacPwv ? 'Canvas Overlay: ON' : 'Canvas Overlay: OFF'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5 font-mono tabular-nums">
            <div className="rounded-lg border border-[#16253E] bg-[#050A14] p-2.5">
              <div className="text-[10px] text-slate-400">Mean PWV</div>
              <div className="mt-0.5 text-base font-bold text-violet-300">
                {regionLayers.pwvSummary.meanPwvMm.toFixed(1)} mm
              </div>
            </div>
            <div className="rounded-lg border border-[#16253E] bg-[#050A14] p-2.5">
              <div className="text-[10px] text-slate-400">Peak Zenith Wet Delay</div>
              <div className="mt-0.5 text-base font-bold text-cyan-300">
                {regionLayers.pwvSummary.maxWetDelayCm.toFixed(1)} cm
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-[#192A44] bg-[#08101E] p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <Waves className="h-4 w-4 text-emerald-400 shrink-0" />
              <div>
                <h2 className="font-display text-sm font-semibold text-slate-100">
                  Bhuvan, VEDAS &amp; MIDAS Vectors
                </h2>
                <p className="text-[10px] text-slate-400">
                  {activeRegion.city}: {regionLayers.polylines.length} alignments · {regionLayers.polygons.length} hazard/hydro zones
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleBhuvanVedas}
              className={`rounded-lg border px-2.5 py-1 font-mono text-[10px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                showBhuvanVedas
                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                  : 'border-[#22385A] bg-[#060C18] text-slate-400 hover:text-slate-200'
              }`}
            >
              {showBhuvanVedas ? 'Canvas Overlay: ON' : 'Canvas Overlay: OFF'}
            </button>
          </div>

          <div className="space-y-1.5 max-h-[115px] overflow-y-auto pr-1">
            {regionLayers.polylines.map((line) => (
              <div
                key={line.id}
                className="flex items-center justify-between gap-2 rounded-md border border-[#16253D] bg-[#060C18] px-2.5 py-1.5 text-[11px]"
              >
                <span className="truncate text-slate-200">{line.name}</span>
                <span className="font-mono text-[10px] text-cyan-300 shrink-0">{line.portalSource}</span>
              </div>
            ))}
            {regionLayers.polygons.map((poly) => (
              <div
                key={poly.id}
                className="flex items-center justify-between gap-2 rounded-md border border-[#16253D] bg-[#060C18] px-2.5 py-1.5 text-[11px]"
              >
                <span className="truncate text-slate-200">{poly.name}</span>
                <span className="font-mono text-[10px] text-emerald-300 shrink-0">{poly.portalSource}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Indian Space Resources Directory: Bhoonidhi, SAC INDUS, SAC MIDAS, Bhuvan, VEDAS, MOSDAC */}
      <section className="rounded-xl border border-[#192A44] bg-[#08101E] p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Database className="h-4 w-4 text-amber-300 shrink-0" />
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-100">
                Indian Space Resources Directory (ISRO Bhoonidhi · SAC INDUS · SAC MIDAS · Bhuvan · VEDAS · MOSDAC)
              </h2>
              <p className="text-[11px] text-slate-400">
                Direct portal reference endpoints and workflow roles across India&apos;s spaceborne SAR &amp; Earth Observation ecosystem.
              </p>
            </div>
          </div>
          <Layers className="h-4 w-4 text-slate-500 hidden sm:block" />
        </div>

        <div className={`grid gap-3.5 ${compact ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'}`}>
          {INDIAN_EO_PORTALS.map((portal) => (
            <div
              key={portal.id}
              className="rounded-xl border border-[#172842] bg-[#060C18] p-3.5 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div
                      className="font-display text-sm font-semibold truncate"
                      style={{ color: portal.accentColor }}
                    >
                      {portal.name}
                    </div>
                    <div className="font-mono text-[10px] text-slate-400 truncate">
                      {portal.agency}
                    </div>
                  </div>
                  <a
                    href={portal.portalUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-[#22385A] bg-[#0A1527] px-2 py-1 font-mono text-[10px] text-slate-200 hover:border-cyan-400 shrink-0"
                  >
                    Portal
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>

                <p className="text-[11px] text-slate-300 leading-relaxed">{portal.workflowRole}</p>

                <div className="font-mono text-[10px] text-slate-400 leading-relaxed">
                  {portal.products.join(' · ')}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-md border border-[#14233B] bg-[#03070F] px-2.5 py-1.5">
                <code className="font-mono text-[10px] text-cyan-300 truncate">
                  {portal.endpointTemplate}
                </code>
                <button
                  type="button"
                  onClick={() => handleCopy(portal.id, portal.endpointTemplate)}
                  className="shrink-0 text-slate-400 hover:text-cyan-300 cursor-pointer"
                  title="Copy API/WMS endpoint template"
                >
                  {copiedId === portal.id ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
