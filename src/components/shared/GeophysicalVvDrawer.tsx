import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight, FlaskConical, X } from 'lucide-react';
import {
  MintPyStageIndex,
  ModuleId,
  RegionDataset,
  SensorMissionId,
  SensorMissionPreset,
} from '../../types/insar';
import { GeophysicalVvModule } from '../modules/GeophysicalVvModule';

interface GeophysicalVvDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  region: RegionDataset;
  activeMission: SensorMissionPreset;
  selectedStationId: string | null;
  coherenceMask: number;
  mintpyStage?: MintPyStageIndex;
  onChangeCoherenceMask: (gamma: number) => void;
  onSelectMission: (missionId: SensorMissionId) => void;
  onSelectRegion: (regionId: string) => void;
  onSelectStation: (stationId: string) => void;
  onOpenFullTab: (module: ModuleId) => void;
}

export const GeophysicalVvDrawer: React.FC<GeophysicalVvDrawerProps> = ({
  isOpen,
  onClose,
  region,
  activeMission,
  selectedStationId,
  coherenceMask,
  mintpyStage = 5,
  onChangeCoherenceMask,
  onSelectMission,
  onSelectRegion,
  onSelectStation,
  onOpenFullTab,
}) => {
  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-40 flex justify-end pointer-events-none">
          {/* Light translucent backdrop on left so user can STILL watch the coherence slider filter live map pixels! */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="pointer-events-auto fixed inset-0 bg-[#040810]/30"
            aria-hidden="true"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            aria-label="Geophysical V&V and SAR Physics Drawer"
            className="pointer-events-auto relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-[#1E3352] bg-[#070E1B]/95 shadow-[-24px_0_64px_rgba(0,0,0,0.68)] backdrop-blur-xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[#182944] px-5 py-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2 font-mono text-[11px] font-semibold text-emerald-400">
                  <FlaskConical className="h-3.5 w-3.5" />
                  <span>GEOPHYSICAL V&amp;V &amp; SAR PHYSICS</span>
                </div>
                <h2 className="mt-0.5 font-display text-lg font-bold text-slate-50 truncate">
                  Coherence Masking, Phase Physics &amp; GNSS Validation
                </h2>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close Geophysical V&V Drawer"
                className="rounded-lg border border-[#1E3250] bg-[#0B1528] p-1.5 text-slate-400 transition-colors hover:border-emerald-400 hover:text-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4">
              <GeophysicalVvModule
                region={region}
                activeMission={activeMission}
                selectedStationId={selectedStationId}
                coherenceMask={coherenceMask}
                mintpyStage={mintpyStage}
                compact
                onChangeCoherenceMask={onChangeCoherenceMask}
                onSelectMission={onSelectMission}
                onSelectRegion={onSelectRegion}
                onSelectStation={onSelectStation}
              />
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between border-t border-[#182944] px-5 py-3.5">
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                Active Mask: <span className="text-emerald-300">γ ≥ {coherenceMask.toFixed(2)}</span> ·{' '}
                {activeMission.shortName}
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFullTab('geophysical-vv');
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer whitespace-nowrap"
              >
                <span>Open Full V&amp;V Tab</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};
