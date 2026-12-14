import React, { useEffect, useState } from 'react';
import {
  Code2,
  FolderOpen,
  Monitor,
  Moon,
  PanelBottom,
  RotateCcw,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import type { DockSettings } from '../core/types';
import { MONITOR_PROFILES } from '../data/seedData';

interface TopMenuBarProps {
  settings: DockSettings;
  activeAppTitle: string;
  effectiveDark: boolean;
  onOpenExplorer: () => void;
  onOpenSettings: () => void;
  onOpenWinUI: () => void;
  onToggleTheme: () => void;
  onToggleMonitor: () => void;
  onToggleTaskbar: () => void;
  onEmergencyRecovery: () => void;
}

export const TopMenuBar: React.FC<TopMenuBarProps> = ({
  settings,
  activeAppTitle,
  effectiveDark,
  onOpenExplorer,
  onOpenSettings,
  onOpenWinUI,
  onToggleTheme,
  onToggleMonitor,
  onToggleTaskbar,
  onEmergencyRecovery,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = () => setMenuOpen(false);
    window.addEventListener('click', handleOutside);
    return () => window.removeEventListener('click', handleOutside);
  }, [menuOpen]);

  const activeMonitor =
    MONITOR_PROFILES.find((m) => m.id === settings.monitorId) ?? MONITOR_PROFILES[0];

  const timeString = now.toLocaleTimeString('nl-NL', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const dateString = now.toLocaleDateString('nl-NL', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  return (
    <header
      className="fixed top-0 left-0 right-0 z-50 h-8 px-3 flex items-center justify-between gap-6 border-b border-black/10 dark:border-white/10 bg-white/75 dark:bg-slate-950/70 backdrop-blur-xl text-slate-900 dark:text-slate-100 text-xs"
      role="banner"
    >
      {/* Left zone: MacDock menu + active app + quick workspace actions */}
      <div className="flex items-center gap-1 min-w-0">
        <div className="relative">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((prev) => !prev);
            }}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            className="h-6 px-2.5 rounded-md font-display font-semibold tracking-tight hover:bg-black/8 dark:hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-sky-500"
          >
            MacDock
          </button>

          {menuOpen && (
            <div
              role="menu"
              onClick={(e) => e.stopPropagation()}
              className="absolute left-0 top-7 w-60 rounded-xl border border-slate-200/80 dark:border-white/15 bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl shadow-2xl py-1.5 text-slate-800 dark:text-slate-100"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenSettings();
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-sky-500 hover:text-white flex items-center justify-between transition-colors"
              >
                <span>MacDock-instellingen...</span>
                <span className="text-[11px] opacity-70 font-mono">Ctrl+,</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenExplorer();
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-sky-500 hover:text-white flex items-center justify-between transition-colors"
              >
                <span>Windows Verkenner openen</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onOpenWinUI();
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-sky-500 hover:text-white flex items-center justify-between transition-colors"
              >
                <span>Windows .exe bouwpakket (.zip)</span>
              </button>
              <div className="my-1 border-t border-slate-200/70 dark:border-white/10" />
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onToggleTaskbar();
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-sky-500 hover:text-white flex items-center justify-between transition-colors"
              >
                <span>
                  {settings.showWindowsTaskbar
                    ? 'Windows-taakbalk verbergen'
                    : 'Windows-taakbalk herstellen'}
                </span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  onEmergencyRecovery();
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-amber-600 hover:text-white flex items-center justify-between transition-colors"
              >
                <span className="flex items-center gap-1.5">
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Veilig noodherstel</span>
                </span>
                <span className="text-[11px] opacity-70 font-mono">Ctrl+Shift+R</span>
              </button>
            </div>
          )}
        </div>

        <span className="text-slate-400 dark:text-slate-600 mx-0.5" aria-hidden="true">
          ·
        </span>

        <span className="px-1.5 font-medium text-slate-700 dark:text-slate-200 truncate max-w-[160px]">
          {activeAppTitle}
        </span>

        <nav className="hidden md:flex items-center gap-0.5 ml-3" aria-label="Bureaubladvensters">
          <button
            type="button"
            onClick={onOpenExplorer}
            className="h-6 px-2 rounded-md text-slate-700 dark:text-slate-300 hover:bg-black/8 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-sky-500"
          >
            <FolderOpen className="w-3.5 h-3.5 opacity-80" />
            <span>Verkenner</span>
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="h-6 px-2 rounded-md text-slate-700 dark:text-slate-300 hover:bg-black/8 dark:hover:bg-white/10 hover:text-slate-950 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-sky-500"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 opacity-80" />
            <span>Instellingen</span>
          </button>
          <button
            type="button"
            onClick={onOpenWinUI}
            className="h-6 px-2 rounded-md text-sky-700 dark:text-sky-300 font-medium hover:bg-sky-500/12 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-sky-500"
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>Windows .exe</span>
          </button>
        </nav>
      </div>

      {/* Right zone: Monitor DPI, Windows Taskbar toggle, Theme, Clock */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onToggleMonitor}
          aria-label={
            settings.showOnAllMonitors
              ? 'Wissel beeldscherm (nu Alle 3 beeldschermen)'
              : `Wissel beeldscherm (nu ${activeMonitor.name})`
          }
          title={
            settings.showOnAllMonitors
              ? 'Dock actief op alle 3 beeldschermen (klik om te wisselen)'
              : `${activeMonitor.name} (${activeMonitor.resolution} · ${activeMonitor.dpiScale})`
          }
          className="hidden sm:flex h-6 px-2 rounded-md text-slate-700 dark:text-slate-300 hover:bg-black/8 dark:hover:bg-white/10 transition-colors items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-500"
        >
          <Monitor className="w-3.5 h-3.5 opacity-80" />
          <span className="font-mono text-[11px] tabular-nums">
            {settings.showOnAllMonitors
              ? 'Alle 3'
              : `${activeMonitor.shortLabel} · ${activeMonitor.dpiScale.replace(' DPI', '')}`}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleTaskbar}
          aria-label={
            settings.showWindowsTaskbar
              ? 'Verberg Windows-taakbalk'
              : 'Toon Windows-taakbalk naast Dock'
          }
          title="Windows-taakbalk tonen of veilig verbergen"
          className={`h-6 px-2 rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-500 ${
            settings.showWindowsTaskbar
              ? 'bg-sky-500/20 text-sky-700 dark:text-sky-300'
              : 'text-slate-700 dark:text-slate-300 hover:bg-black/8 dark:hover:bg-white/10'
          }`}
        >
          <PanelBottom className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">
            {settings.showWindowsTaskbar ? 'Taakbalk aan' : 'Taakbalk uit'}
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={effectiveDark ? 'Schakel naar licht thema' : 'Schakel naar donker thema'}
          title={effectiveDark ? 'Licht thema' : 'Donker thema'}
          className="h-6 w-7 rounded-md text-slate-700 dark:text-slate-300 hover:bg-black/8 dark:hover:bg-white/10 transition-colors flex items-center justify-center shrink-0 focus-visible:outline-2 focus-visible:outline-sky-500"
        >
          {effectiveDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
        </button>

        <div className="pl-1.5 text-slate-800 dark:text-slate-100 font-medium whitespace-nowrap tabular-nums flex items-center gap-1.5">
          <span className="hidden sm:inline capitalize text-slate-600 dark:text-slate-300">
            {dateString}
          </span>
          <span className="font-mono text-[11px] font-semibold">{timeString}</span>
        </div>
      </div>
    </header>
  );
};
