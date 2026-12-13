import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight, Satellite, X } from 'lucide-react';
import { BhoonidhiGranule } from '../../data/indianEoCatalog';
import { ModuleId, RegionDataset, SensorMissionPreset } from '../../types/insar';
import { IndianEoHubModule } from '../modules/IndianEoHubModule';

interface IndianEoDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeRegion: RegionDataset;
  activeMission: SensorMissionPreset;
  stagedGranuleId: string | null;
  showMosdacPwv: boolean;
  showBhuvanVedas: boolean;
  onToggleMosdacPwv: () => void;
  onToggleBhuvanVedas: () => void;
  onStageGranule: (granule: BhoonidhiGranule, jumpToMap?: boolean) => void;
  onOpenFullHub: (module: ModuleId) => void;
}

export const IndianEoDrawer: React.FC<IndianEoDrawerProps> = ({
  isOpen,
  onClose,
  activeRegion,
  activeMission,
  stagedGranuleId,
  showMosdacPwv,
  showBhuvanVedas,
  onToggleMosdacPwv,
  onToggleBhuvanVedas,
  onStageGranule,
  onOpenFullHub,
}) => {
  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-40 flex justify-end pointer-events-none">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="pointer-events-auto fixed inset-0 bg-[#040810]/35"
            aria-hidden="true"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            aria-label="ISRO EO and Bhoonidhi Portals Drawer"
            className="pointer-events-auto relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-[#1E3352] bg-[#070E1B]/95 shadow-[-24px_0_64px_rgba(0,0,0,0.7)] backdrop-blur-xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[#182944] px-5 py-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2 font-mono text-[11px] font-semibold text-cyan-400">
                  <Satellite className="h-3.5 w-3.5" />
                  <span>ISRO EO &amp; BHOONIDHI PORTALS</span>
                </div>
                <h2 className="mt-0.5 font-display text-lg font-bold text-slate-50 truncate">
                  NISAR Granule Inspector, Skin-Depth &amp; SAC INDUS / MIDAS
                </h2>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close ISRO EO Portals Drawer"
                className="rounded-lg border border-[#1E3250] bg-[#0B1528] p-1.5 text-slate-400 transition-colors hover:border-cyan-400 hover:text-slate-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4">
              <IndianEoHubModule
                activeRegion={activeRegion}
                activeMission={activeMission}
                stagedGranuleId={stagedGranuleId}
                showMosdacPwv={showMosdacPwv}
                showBhuvanVedas={showBhuvanVedas}
                compact
                onToggleMosdacPwv={onToggleMosdacPwv}
                onToggleBhuvanVedas={onToggleBhuvanVedas}
                onStageGranule={(granule, jump) => {
                  onStageGranule(granule, jump);
                  if (jump) onClose();
                }}
                onNavigate={(m) => {
                  onClose();
                  onOpenFullHub(m);
                }}
              />
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between border-t border-[#182944] px-5 py-3.5">
              <span className="font-mono text-[11px] text-slate-400 truncate">
                Staged: <span className="text-cyan-300">{stagedGranuleId ?? 'BHN-01'}</span> ·{' '}
                {activeMission.shortName}
              </span>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFullHub('indian-eo');
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-400 hover:text-cyan-300 cursor-pointer whitespace-nowrap"
              >
                <span>Open Full EO Hub</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};
