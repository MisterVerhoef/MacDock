import React, { useMemo, useState } from 'react';
import { Eye, EyeOff, Monitor, PlugZap, RotateCcw, Unplug } from 'lucide-react';
import type { DockPlacement, DockSettings } from '../core/types';
import {
  computeMultiMonitorPreviewLayout,
  resolveDockSurfaceRgba,
  resolveIndicatorHex,
  type PhysicalMonitorBounds,
} from '../core/dockEngine';
import { MONITOR_PROFILES, WALLPAPERS, type MonitorProfile } from '../data/seedData';
import { AppIcon } from './AppIcons';

interface MultiMonitorPreviewProps {
  settings: DockSettings;
  onUpdateSettings: (patch: Partial<DockSettings>) => void;
}

const PHYSICAL_MONITORS: PhysicalMonitorBounds[] = MONITOR_PROFILES.map((m) => ({
  id: m.id,
  isPrimary: m.primary,
  workLeftPx: m.workLeftPx,
  workTopPx: m.workTopPx,
  workWidthPx: m.widthPx,
  workHeightPx: m.heightPx,
  dpiScale: m.dpiScaleFactor,
}));

export const MultiMonitorPreview: React.FC<MultiMonitorPreviewProps> = ({
  settings,
  onUpdateSettings,
}) => {
  const [disconnectedIds, setDisconnectedIds] = useState<string[]>([]);
  const [previewAutoHidden, setPreviewAutoHidden] = useState(false);

  const layout = useMemo(
    () =>
      computeMultiMonitorPreviewLayout(
        PHYSICAL_MONITORS,
        {
          monitorId: settings.monitorId,
          showOnAllMonitors: settings.showOnAllMonitors,
          placement: settings.placement,
          iconSize: settings.iconSize,
          pinnedItems: settings.pinnedItems,
        },
        disconnectedIds,
      ),
    [
      settings.monitorId,
      settings.showOnAllMonitors,
      settings.placement,
      settings.iconSize,
      settings.pinnedItems,
      disconnectedIds,
    ],
  );

  const wallpaper = WALLPAPERS[settings.wallpaper] ?? WALLPAPERS['sonoma-horizon'];
  const isDarkSurface = settings.theme !== 'light';
  const previewIcons = settings.pinnedItems.slice(0, 6);

  const toggleMonitorConnection = (id: MonitorProfile['id']) => {
    setDisconnectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const dockEdgeClass = (placement: DockPlacement, hidden: boolean): string => {
    if (placement === 'Top') {
      return `left-1/2 -translate-x-1/2 top-4 flex-row ${
        hidden ? '-translate-y-2 opacity-30' : 'translate-y-0 opacity-100'
      }`;
    }
    if (placement === 'Left') {
      return `left-1.5 top-1/2 -translate-y-1/2 flex-col ${
        hidden ? '-translate-x-2 opacity-30' : 'translate-x-0 opacity-100'
      }`;
    }
    if (placement === 'Right') {
      return `right-1.5 top-1/2 -translate-y-1/2 flex-col ${
        hidden ? 'translate-x-2 opacity-30' : 'translate-x-0 opacity-100'
      }`;
    }
    return `left-1/2 -translate-x-1/2 ${
      settings.showWindowsTaskbar ? 'bottom-3' : 'bottom-1.5'
    } flex-row ${hidden ? 'translate-y-2 opacity-30' : 'translate-y-0 opacity-100'}`;
  };

  return (
    <div className="space-y-5" data-testid="multi-monitor-preview">
      {/* Header & Live Virtual Desktop Summary */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Monitor className="w-4 h-4 text-sky-500 shrink-0" />
            <span>3-Monitor Visuele Preview</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Controleer live hoe MacDock over 3 monitoren met gemengde DPI en negatieve X-coördinaten uitlijnt.
          </p>
        </div>
        <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 flex items-center gap-2">
          <span>
            {layout.virtualWidthPx} × {layout.virtualHeightPx} px
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {layout.activeDockCount}{' '}
            {layout.activeDockCount === 1 ? 'actieve Dock' : 'actieve Docks'}
          </span>
        </div>
      </div>

      {/* Interactive Proportional 3-Monitor Stage */}
      <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-100/80 dark:bg-slate-950/75 p-4 space-y-3">
        {/* Virtual-X Coordinate Ruler */}
        <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 px-0.5">
          <span>X: {layout.virtualMinX} px</span>
          <span>X: 0 px (Primair)</span>
          <span>X: +{layout.virtualMaxX} px</span>
        </div>

        {/* Proportional Monitor Arrangement Canvas */}
        <div
          className="relative w-full h-52 sm:h-56 select-none"
          data-testid="multi-monitor-stage"
        >
          {layout.slots.map((slot) => {
            const profile = MONITOR_PROFILES.find((m) => m.id === slot.monitorId);
            if (!profile) return null;

            const isHorizontalDock = settings.placement === 'Bottom' || settings.placement === 'Top';
            const miniIconPx = Math.max(
              9,
              Math.min(14, Math.round((settings.iconSize / 52) * 11 * (0.85 + profile.dpiScaleFactor * 0.14))),
            );

            return (
              <div
                key={slot.monitorId}
                style={{
                  left: `${slot.leftPct}%`,
                  top: `${slot.topPct}%`,
                  width: `${slot.widthPct}%`,
                  height: `${slot.heightPct}%`,
                }}
                className="absolute px-1 pb-3 flex flex-col items-center"
              >
                <button
                  type="button"
                  disabled={!slot.connected}
                  aria-label={`Selecteer ${profile.name} (${profile.resolution}, ${profile.dpiScale})`}
                  aria-pressed={slot.hasDock}
                  data-testid={`preview-monitor-${profile.id}`}
                  data-has-dock={slot.hasDock ? 'true' : 'false'}
                  data-connected={slot.connected ? 'true' : 'false'}
                  onClick={() => {
                    if (!slot.connected) return;
                    onUpdateSettings({
                      monitorId: profile.id,
                      showOnAllMonitors: false,
                    });
                  }}
                  className={`relative w-full flex-1 rounded-lg overflow-hidden border-2 transition-all text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
                    !slot.connected
                      ? 'border-dashed border-slate-400/50 dark:border-white/20 bg-slate-200/60 dark:bg-slate-900/50 opacity-55 cursor-not-allowed'
                      : slot.hasDock
                        ? 'border-sky-500 ring-2 ring-sky-500/25 cursor-pointer shadow-sm'
                        : 'border-slate-300 dark:border-white/20 hover:border-slate-400 dark:hover:border-white/40 cursor-pointer'
                  }`}
                >
                  {/* Simulated Monitor Desktop Wallpaper */}
                  {slot.connected ? (
                    <>
                      <div
                        className="absolute inset-0"
                        style={{
                          background: isDarkSurface
                            ? wallpaper.darkGradient
                            : wallpaper.lightGradient,
                        }}
                      />

                      {/* Subtle Desktop Menu Bar & App Window Silhouette */}
                      <div
                        className={`relative z-10 h-3 px-1.5 flex items-center justify-between text-[8px] font-mono tabular-nums ${
                          isDarkSurface
                            ? 'bg-slate-950/55 text-slate-200'
                            : 'bg-white/75 text-slate-800'
                        }`}
                      >
                        <span className="font-semibold truncate">
                          {profile.shortLabel}
                          {profile.primary ? ' · Primair' : ''}
                        </span>
                        <span className="opacity-80 shrink-0">{profile.dpiScale}</span>
                      </div>

                      {/* Mock Open App Window showing AppBar Working Area */}
                      <div
                        className={`absolute left-2.5 right-2.5 ${
                          settings.placement === 'Top' && settings.appBarReserveSpace
                            ? 'top-9'
                            : 'top-5'
                        } ${
                          settings.placement === 'Bottom'
                            ? settings.appBarReserveSpace
                              ? 'bottom-7'
                              : 'bottom-3'
                            : 'bottom-4'
                        } rounded border pointer-events-none ${
                          isDarkSurface
                            ? 'bg-slate-900/35 border-white/10'
                            : 'bg-white/45 border-slate-900/10'
                        }`}
                      >
                        <div className="px-1.5 pt-1 flex items-center justify-between">
                          <span
                            className={`text-[8px] font-mono tabular-nums ${
                              isDarkSurface ? 'text-slate-300/80' : 'text-slate-700/80'
                            }`}
                          >
                            {profile.resolution}
                          </span>
                          <span
                            className={`text-[8px] font-mono tabular-nums ${
                              isDarkSurface ? 'text-slate-400/80' : 'text-slate-600/80'
                            }`}
                          >
                            {profile.virtualOrigin}
                          </span>
                        </div>
                      </div>

                      {/* Optional Windows 11 Taskbar Strip */}
                      {settings.showWindowsTaskbar && (
                        <div
                          className={`absolute bottom-0 inset-x-0 h-2 z-10 border-t ${
                            isDarkSurface
                              ? 'bg-slate-950/85 border-white/10'
                              : 'bg-white/85 border-slate-300'
                          }`}
                        />
                      )}

                      {/* Live Miniature MacDock on Active Monitor(s) */}
                      {slot.hasDock && (
                        <div
                          data-testid={`preview-dock-${profile.id}`}
                          data-placement={settings.placement}
                          style={{
                            backgroundColor:
                              settings.glassMaterial === 'liquid-glass'
                                ? 'rgba(255, 255, 255, 0.16)'
                                : resolveDockSurfaceRgba(
                                    settings.dockTint,
                                    settings.customTintHex,
                                    Math.max(0.55, settings.opacity),
                                    isDarkSurface,
                                  ),
                            borderRadius: `${Math.max(3, Math.round(settings.cornerRadius * 0.38))}px`,
                            ...(settings.glassMaterial === 'liquid-glass'
                              ? {
                                  boxShadow:
                                    '0 3px 10px rgba(2,12,34,0.32), inset 0 1px 1px rgba(255,255,255,0.85), inset -1px -1px 3px rgba(103,232,249,0.55)',
                                }
                              : {}),
                          }}
                          className={`absolute z-20 flex items-center gap-0.5 border px-1 py-0.5 transition-all duration-200 ${dockEdgeClass(
                            settings.placement,
                            previewAutoHidden,
                          )} ${
                            settings.glassMaterial === 'liquid-glass'
                              ? 'border-white/75 backdrop-blur-xs'
                              : settings.borderStyle === 'none'
                                ? 'border-transparent'
                                : settings.borderStyle === 'accent'
                                  ? 'border-sky-400/80'
                                  : isDarkSurface
                                    ? 'border-white/25'
                                    : 'border-slate-300'
                          } ${settings.shadowIntensity === 'none' ? '' : 'shadow-md'} ${
                            settings.glassMaterial !== 'solid' && settings.blurEnabled
                              ? 'backdrop-blur-sm'
                              : ''
                          }`}
                        >
                          {(isHorizontalDock ? previewIcons : previewIcons.slice(0, 5)).map(
                            (item, idx) => (
                              <div
                                key={item.id}
                                className="flex flex-col items-center justify-center"
                              >
                                <AppIcon iconId={item.iconId} size={miniIconPx} />
                                {settings.showRunningIndicators && idx < 2 && isHorizontalDock && (
                                  <span
                                    style={{
                                      backgroundColor: resolveIndicatorHex(
                                        settings.indicatorColor,
                                        isDarkSurface,
                                      ),
                                    }}
                                    className={`${
                                      settings.indicatorStyle === 'pill' ? 'w-1.5 h-0.5' : 'w-0.5 h-0.5'
                                    } rounded-full mt-0.5`}
                                  />
                                )}
                              </div>
                            ),
                          )}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="absolute inset-0 flex flex-col items-center justify-center p-2 text-center">
                      <Unplug className="w-4 h-4 text-slate-500 dark:text-slate-400 mb-1" />
                      <span className="text-[10px] font-medium text-slate-600 dark:text-slate-300">
                        {profile.shortLabel} ontkoppeld
                      </span>
                    </div>
                  )}
                </button>

                {/* Minimal Monitor Stand Foot */}
                <div className="w-1/4 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-b-sm mt-0.5" />
                <div className="w-2/5 h-1 bg-slate-300/80 dark:bg-slate-700/80 rounded-full" />
              </div>
            );
          })}
        </div>

        {/* Fallback Status Notice (unboxed, high contrast, only when triggered) */}
        {layout.fallbackTriggered && (
          <div
            data-testid="preview-fallback-notice"
            className="text-xs text-amber-700 dark:text-amber-300 flex items-center justify-between gap-3 pt-2 border-t border-slate-200/80 dark:border-white/10"
          >
            <span>
              Geselecteerd scherm is losgekoppeld — MacDock is automatisch teruggevallen op{' '}
              <strong className="font-semibold">M2 (Primair)</strong>.
            </span>
            <button
              type="button"
              onClick={() => setDisconnectedIds([])}
              className="text-xs font-medium underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Herstel alle schermen
            </button>
          </div>
        )}
      </div>

      {/* Live Preview Controls: Span Mode, Edge Placement & Auto-Hide Test */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <div className="text-xs font-medium text-slate-800 dark:text-slate-200 mb-2">
            Weergavemodus over schermen
          </div>
          <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-950/70 border border-slate-200/80 dark:border-white/10 gap-1">
            <button
              type="button"
              onClick={() => onUpdateSettings({ showOnAllMonitors: false })}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                !settings.showOnAllMonitors
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Enkel scherm
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ showOnAllMonitors: true })}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                settings.showOnAllMonitors
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Alle 3 schermen
            </button>
          </div>
        </div>

        <div>
          <div className="text-xs font-medium text-slate-800 dark:text-slate-200 mb-2">
            Schermrand & Auto-Hide test
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-950/70 border border-slate-200/80 dark:border-white/10 gap-1">
              {(
                [
                  { id: 'Bottom', label: 'Onder' },
                  { id: 'Top', label: 'Boven' },
                  { id: 'Left', label: 'Links' },
                  { id: 'Right', label: 'Rechts' },
                ] as { id: DockPlacement; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ placement: opt.id })}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    settings.placement === opt.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setPreviewAutoHidden((v) => !v)}
              className="h-8 px-2.5 rounded-lg border border-slate-200/80 dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/8 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {previewAutoHidden ? (
                <Eye className="w-3.5 h-3.5" />
              ) : (
                <EyeOff className="w-3.5 h-3.5" />
              )}
              <span>{previewAutoHidden ? 'Toon Dock' : 'Simuleer Auto-Hide'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Monitor Disconnect Simulation Controls */}
      <div className="pt-4 border-t border-slate-200/70 dark:border-white/10 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
              Monitor-ontkoppeling simuleren
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              Test veilig terugvallen naar het primaire scherm wanneer een zijmonitor wordt losgekoppeld.
            </div>
          </div>
          {disconnectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => setDisconnectedIds([])}
              className="h-7 px-2.5 rounded-lg border border-slate-200/80 dark:border-white/15 hover:bg-black/5 dark:hover:bg-white/8 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Alles koppelen</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {MONITOR_PROFILES.filter((m) => !m.primary).map((mon) => {
            const isDisconnected = disconnectedIds.includes(mon.id);
            return (
              <button
                key={mon.id}
                type="button"
                onClick={() => toggleMonitorConnection(mon.id)}
                className={`h-8 px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isDisconnected
                    ? 'border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    : 'border-slate-200/80 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:bg-black/5 dark:hover:bg-white/8'
                }`}
              >
                {isDisconnected ? (
                  <PlugZap className="w-3.5 h-3.5" />
                ) : (
                  <Unplug className="w-3.5 h-3.5" />
                )}
                <span>
                  {isDisconnected
                    ? `${mon.shortLabel} (${mon.positionLabel}) opnieuw koppelen`
                    : `${mon.shortLabel} (${mon.positionLabel}) ontkoppelen`}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Physical Coordinate Readout Table (SetWindowPos / PerMonitorV2) */}
      <div className="pt-4 border-t border-slate-200/70 dark:border-white/10">
        <div className="text-xs font-medium text-slate-900 dark:text-slate-100 mb-2">
          Fysieke Windows SetWindowPos-coördinaten per scherm
        </div>
        <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-white/10">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-slate-950/50 text-[11px] text-slate-500 dark:text-slate-400">
                <th className="py-2 px-3 font-medium">Scherm</th>
                <th className="py-2 px-3 font-medium">Resolutie & DPI</th>
                <th className="py-2 px-3 font-medium">Dock-status</th>
                <th className="py-2 px-3 font-medium text-right">SetWindowPos (X, Y)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-white/10">
              {layout.slots.map((slot) => {
                const profile = MONITOR_PROFILES.find((m) => m.id === slot.monitorId);
                if (!profile) return null;

                const statusText = !slot.connected
                  ? 'Ontkoppeld'
                  : slot.usedFallbackToPrimary
                    ? 'Actief (Fallback)'
                    : slot.hasDock
                      ? 'Actief'
                      : 'Stand-by';

                return (
                  <tr
                    key={slot.monitorId}
                    className="text-slate-700 dark:text-slate-200"
                  >
                    <td className="py-2 px-3 whitespace-nowrap">
                      <div className="font-medium text-slate-900 dark:text-white">
                        {profile.shortLabel} · {profile.positionLabel}
                        {profile.primary ? ' (Primair)' : ''}
                      </div>
                      <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                        {profile.deviceName}
                      </div>
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums whitespace-nowrap text-[11px]">
                      {profile.resolution} · {profile.dpiScale}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap text-[11px]">
                      <span
                        className={
                          !slot.connected
                            ? 'text-slate-400 dark:text-slate-500'
                            : slot.usedFallbackToPrimary
                              ? 'text-amber-600 dark:text-amber-400 font-medium'
                              : slot.hasDock
                                ? 'text-sky-600 dark:text-sky-400 font-medium'
                                : 'text-slate-500 dark:text-slate-400'
                        }
                      >
                        {statusText}
                      </span>
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums text-right whitespace-nowrap text-[11px]">
                      {slot.dockPosition ? (
                        <>
                          <div>
                            X: {slot.dockPosition.xPx}, Y: {slot.dockPosition.yPx}
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {slot.dockWidthPx} × {slot.dockHeightPx} px
                          </div>
                        </>
                      ) : (
                        <span className="text-slate-400 dark:text-slate-500">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
