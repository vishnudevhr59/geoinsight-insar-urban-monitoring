import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileUp,
  Search,
  Trash2,
} from 'lucide-react';
import {
  DataProvenance,
  PROVENANCE_LABELS,
  RegionDataset,
} from '../../types/insar';
import {
  parseUploadedMintPyFile,
  SAMPLE_UPLOAD_CSV,
} from '../../utils/mintpyParser';

interface DatasetManagerModuleProps {
  regions: RegionDataset[];
  activeRegionId: string;
  onSelectRegion: (regionId: string) => void;
  onUploadDataset: (dataset: RegionDataset) => void;
  onDeleteDataset: (regionId: string) => void;
}

export const DatasetManagerModule: React.FC<DatasetManagerModuleProps> = ({
  regions,
  activeRegionId,
  onSelectRegion,
  onUploadDataset,
  onDeleteDataset,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [filter, setFilter] = useState<'all' | DataProvenance>('all');
  const [query, setQuery] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(null);

  const filteredDatasets = useMemo(() => {
    const q = query.trim().toLowerCase();
    return regions.filter((r) => {
      if (filter !== 'all' && r.provenance !== filter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.city.toLowerCase().includes(q) ||
        r.country.toLowerCase().includes(q) ||
        r.satelliteSource.toLowerCase().includes(q) ||
        r.fileName.toLowerCase().includes(q)
      );
    });
  }, [regions, filter, query]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);

    const parsed = await parseUploadedMintPyFile(file);
    if (parsed.error) {
      setFeedback({ type: 'error', text: parsed.error });
    } else if (parsed.dataset) {
      onUploadDataset(parsed.dataset);
      setFeedback({
        type: 'success',
        text: `Imported "${parsed.dataset.name}" (${parsed.dataset.points.length} observation points) as Uploaded Dataset and set as active region.`,
      });
    } else if (parsed.h5Metadata) {
      setFeedback({
        type: 'info',
        text: `${parsed.h5Metadata.fileName} (${parsed.h5Metadata.fileSizeMb} MB): ${parsed.h5Metadata.detectedHint}`,
      });
    } else if (parsed.cfgContent) {
      setFeedback({
        type: 'info',
        text: `Loaded MintPy configuration file "${file.name}". Open MintPy Center to review configuration settings.`,
      });
    }
    e.target.value = '';
  };

  const handleDownloadSampleCsv = () => {
    const blob = new Blob([SAMPLE_UPLOAD_CSV], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bangkok_mintpy_sample_upload.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header & Upload Dropzone */}
      <section className="rounded-xl border border-[#192840] bg-[#0A1322] p-6 space-y-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="font-mono text-xs text-cyan-400">
              InSAR Archive Catalog · {regions.length} Registered Datasets
            </div>
            <h1 className="mt-1 font-display text-2xl font-bold text-slate-50">
              Dataset Management &amp; Provenance Registry
            </h1>
            <p className="mt-0.5 text-xs text-slate-400">
              Manage built-in Demonstration Datasets and upload your own MintPy-compatible CSV, GeoJSON, or HDF5 products.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.geojson,.json,.h5,.he5,.hdf5,.cfg,.txt"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-400 cursor-pointer whitespace-nowrap"
            >
              <FileUp className="h-4 w-4" />
              Upload Dataset
            </button>
            <button
              type="button"
              onClick={handleDownloadSampleCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#243959] bg-[#0D182C] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-emerald-400 cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 text-emerald-400" />
              Sample CSV Template
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`rounded-lg border p-3.5 text-xs leading-relaxed ${
              feedback.type === 'error'
                ? 'border-rose-500/40 bg-rose-950/30 text-rose-200'
                : feedback.type === 'success'
                  ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
                  : 'border-cyan-500/40 bg-cyan-950/30 text-cyan-200'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Search & Filter Row */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-[#162338] pt-4">
          <div className="inline-flex rounded-lg border border-[#192840] bg-[#060B14] p-1">
            {(
              [
                { id: 'all', label: 'All Datasets' },
                { id: 'demonstration', label: 'Demonstration' },
                { id: 'uploaded', label: 'Uploaded' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  filter === tab.id
                    ? 'bg-[#15243D] text-cyan-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search city, sensor, or filename..."
              className="w-full rounded-lg border border-[#243959] bg-[#060B14] py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>
        </div>
      </section>

      {/* Dataset Inventory Table */}
      <section className="rounded-xl border border-[#192840] bg-[#0A1322] overflow-hidden">
        {filteredDatasets.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <div className="text-sm font-medium text-slate-200">No datasets match the current filter</div>
            <p className="text-xs text-slate-400">
              Upload a MintPy CSV or GeoJSON file above, or clear your search filter.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#162338] bg-[#070E1A] text-slate-400">
                  <th className="px-5 py-3 font-medium">Dataset &amp; Provenance</th>
                  <th className="px-4 py-3 font-medium">Satellite Source</th>
                  <th className="px-4 py-3 font-medium">Acquisition Dates</th>
                  <th className="px-4 py-3 font-medium">Coverage</th>
                  <th className="px-4 py-3 font-medium">Processing Status</th>
                  <th className="px-4 py-3 font-medium">File Information</th>
                  <th className="px-5 py-3 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#132036]">
                {filteredDatasets.map((ds) => {
                  const isActive = ds.id === activeRegionId;
                  return (
                    <tr
                      key={ds.id}
                      className={`transition-colors ${
                        isActive ? 'bg-[#0F1E35]' : 'hover:bg-[#0C1729]'
                      }`}
                    >
                      <td className="px-5 py-3.5">
                        <div className="font-display text-sm font-semibold text-slate-100">
                          {ds.name}
                        </div>
                        <div
                          className={`mt-0.5 font-mono text-[11px] ${
                            ds.provenance === 'uploaded'
                              ? 'text-cyan-400'
                              : ds.provenance === 'actual_satellite'
                                ? 'text-emerald-400'
                                : 'text-amber-300'
                          }`}
                        >
                          {PROVENANCE_LABELS[ds.provenance].label}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-slate-300">
                        <div>{ds.satelliteSource}</div>
                        <div className="font-mono text-[11px] text-slate-500">{ds.orbitTrack}</div>
                      </td>

                      <td className="px-4 py-3.5 font-mono text-slate-300 tabular-nums whitespace-nowrap">
                        <div>{ds.monitoringStart}</div>
                        <div className="text-slate-500">&rarr; {ds.monitoringEnd} ({ds.epochCount} ep)</div>
                      </td>

                      <td className="px-4 py-3.5 font-mono text-slate-300 tabular-nums whitespace-nowrap">
                        <div>{ds.monitoredAreaKm2} km²</div>
                        <div className="text-[11px] text-slate-500">
                          {ds.center[0].toFixed(2)}°, {ds.center[1].toFixed(2)}° · {ds.points.length} pts
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <span className="font-mono text-xs text-emerald-300">
                          {ds.processingStatus}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 font-mono text-[11px] text-slate-400">
                        <div className="text-slate-200">{ds.fileName}</div>
                        <div>
                          {ds.fileFormat} · {ds.fileSizeMb} MB
                        </div>
                      </td>

                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {isActive ? (
                            <span className="inline-flex items-center gap-1 font-mono text-xs text-emerald-400">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Active
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onSelectRegion(ds.id)}
                              className="rounded-md border border-cyan-500/50 bg-cyan-500/10 px-2.5 py-1 text-xs font-medium text-cyan-200 hover:bg-cyan-500/20 cursor-pointer"
                            >
                              Activate
                            </button>
                          )}
                          {ds.provenance === 'uploaded' && (
                            <button
                              type="button"
                              onClick={() => onDeleteDataset(ds.id)}
                              aria-label={`Delete ${ds.name}`}
                              className="rounded-md border border-[#243959] p-1.5 text-slate-400 hover:border-rose-500/50 hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
