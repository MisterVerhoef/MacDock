import React, { useState } from 'react';
import {
  Download,
  FileWarning,
  Monitor,
  Moon,
  Palette,
  PanelBottom,
  PanelLeft,
  PanelRight,
  PanelTop,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Upload,
} from 'lucide-react';
import type {
  DockBorderStyle,
  DockGlassMaterial,
  DockPlacement,
  DockSettings,
  DockShadowIntensity,
  IndicatorStyle,
  ThemePreference,
  WallpaperId,
} from '../core/types';
import {
  AUTO_HIDE_DURATION_MAX_MS,
  AUTO_HIDE_DURATION_MIN_MS,
  buildQuickPlacementPatch,
  resolveAutoHideTransition,
  sanitizeHexColor,
  serializeSettingsJson,
} from '../core/dockEngine';
import {
  DOCK_STYLE_PRESETS,
  DOCK_TINT_SWATCHES,
  INDICATOR_COLOR_SWATCHES,
  MONITOR_PROFILES,
  WALLPAPERS,
} from '../data/seedData';
import { MultiMonitorPreview } from './MultiMonitorPreview';
import { LiveDockPreviewStage, PresetVisualStrip } from './LiveDockPreviewStage';

interface SettingsWindowProps {
  settings: DockSettings;
  effectiveDark: boolean;
  onUpdateSettings: (patch: Partial<DockSettings>) => void;
  onImportJson: (rawJson: string) => void;
  onResetDefaults: () => void;
  onEmergencyRecovery: () => void;
}

type SettingsTab = 'style' | 'shape' | 'monitors' | 'system';

const GROUP_CARD_CLASS =
  'rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.11] bg-white/75 dark:bg-white/[0.045] shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.09)] divide-y divide-slate-900/[0.06] dark:divide-white/[0.07]';

const SEGMENT_TRACK_CLASS =
  'inline-flex flex-wrap p-1 rounded-xl bg-slate-900/[0.06] dark:bg-black/35 border border-slate-900/[0.06] dark:border-white/[0.08] gap-0.5';

export const SettingsWindow: React.FC<SettingsWindowProps> = ({
  settings,
  effectiveDark,
  onUpdateSettings,
  onImportJson,
  onResetDefaults,
  onEmergencyRecovery,
}) => {
  const [tab, setTab] = useState<SettingsTab>('style');
  const [importDraft, setImportDraft] = useState('');
  const [showImportBox, setShowImportBox] = useState(false);

  const handleDownloadJson = () => {
    const json = serializeSettingsJson(settings);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'settings.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSimulateCorruptConfig = () => {
    onImportJson('{ "schemaVersion": 1, "pinnedItems": [ BROKEN_JSON');
  };

  const tabs: {
    id: SettingsTab;
    label: string;
    subtitle: string;
    icon: React.ReactNode;
    iconWellClass: string;
  }[] = [
    {
      id: 'style',
      label: 'Stijl & Glas',
      subtitle: 'Liquid Glass, presets & kleur',
      icon: <Palette className="w-3.5 h-3.5 text-white" />,
      iconWellClass: 'bg-gradient-to-br from-sky-400 to-blue-600',
    },
    {
      id: 'shape',
      label: 'Vorm & Iconen',
      subtitle: 'Grootte, radius & indicatoren',
      icon: <SlidersHorizontal className="w-3.5 h-3.5 text-white" />,
      iconWellClass: 'bg-gradient-to-br from-indigo-400 to-violet-600',
    },
    {
      id: 'monitors',
      label: 'Beeldschermen',
      subtitle: 'Plaatsing & 3 monitoren',
      icon: <Monitor className="w-3.5 h-3.5 text-white" />,
      iconWellClass: 'bg-gradient-to-br from-emerald-400 to-teal-600',
    },
    {
      id: 'system',
      label: 'Gedrag & Systeem',
      subtitle: 'Taakbalk, JSON & herstel',
      icon: <ShieldCheck className="w-3.5 h-3.5 text-white" />,
      iconWellClass: 'bg-gradient-to-br from-amber-400 to-orange-600',
    },
  ];

  const showLivePreview = tab === 'style' || tab === 'shape';

  return (
    <div
      data-testid="settings-tahoe-shell"
      className="flex-1 min-h-0 flex flex-col sm:flex-row bg-gradient-to-b from-slate-100/75 to-slate-50/90 dark:from-[#0d1424]/85 dark:to-[#090f1d]/92"
    >
      {/* macOS Tahoe Liquid Glass Sidebar */}
      <aside className="sm:w-56 shrink-0 border-b sm:border-b-0 sm:border-r border-slate-900/[0.08] dark:border-white/[0.10] bg-white/55 dark:bg-white/[0.03] backdrop-blur-2xl flex sm:flex-col justify-between">
        <nav
          aria-label="Instellingen secties"
          className="p-2.5 flex sm:flex-col gap-1 overflow-x-auto mac-scroll"
        >
          {tabs.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => setTab(item.id)}
                className={`group px-2.5 py-2 rounded-xl text-left flex items-center gap-2.5 transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-500 ${
                  active
                    ? 'bg-sky-500/15 dark:bg-sky-400/18 text-slate-950 dark:text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.65)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] ring-1 ring-sky-500/30 dark:ring-sky-400/35'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.06]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 shadow-xs ${item.iconWellClass}`}
                >
                  {item.icon}
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-semibold leading-tight truncate">
                    {item.label}
                  </span>
                  <span className="hidden sm:block text-[10.5px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5 truncate">
                    {item.subtitle}
                  </span>
                </span>
              </button>
            );
          })}
        </nav>

        {/* Quick Dock Position Switcher + Quiet Actions (Always accessible from every tab) */}
        <div className="hidden sm:flex flex-col gap-2 p-2.5 border-t border-slate-900/[0.07] dark:border-white/[0.08]">
          <div data-testid="quick-placement-switcher" className="space-y-1.5">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Dock-positie
              </span>
              <span className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {Math.max(12, settings.edgeOffset)}px marge
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-900/[0.06] dark:bg-black/35 border border-slate-900/[0.06] dark:border-white/[0.08]">
              {(
                [
                  { id: 'Top', label: 'Boven', icon: <PanelTop className="w-3.5 h-3.5" /> },
                  { id: 'Bottom', label: 'Onder', icon: <PanelBottom className="w-3.5 h-3.5" /> },
                  { id: 'Left', label: 'Links', icon: <PanelLeft className="w-3.5 h-3.5" /> },
                  { id: 'Right', label: 'Rechts', icon: <PanelRight className="w-3.5 h-3.5" /> },
                ] as { id: DockPlacement; label: string; icon: React.ReactNode }[]
              ).map((pos) => {
                const active = settings.placement === pos.id;
                return (
                  <button
                    key={pos.id}
                    type="button"
                    data-testid={`quick-placement-${pos.id}`}
                    aria-pressed={active}
                    title={`Verplaats Dock naar ${pos.label.toLowerCase()} met zwevende marge`}
                    onClick={() =>
                      onUpdateSettings(buildQuickPlacementPatch(pos.id, settings.edgeOffset))
                    }
                    className={`py-1.5 px-1 rounded-lg flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-500 ${
                      active
                        ? 'bg-white dark:bg-white/16 text-slate-950 dark:text-white shadow-xs ring-1 ring-slate-900/10 dark:ring-white/20'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    {pos.icon}
                    <span>{pos.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-0.5 pt-1 border-t border-slate-900/[0.06] dark:border-white/[0.07]">
            <button
              type="button"
              onClick={() => onUpdateSettings({ theme: effectiveDark ? 'light' : 'dark' })}
              className="w-full px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.07] flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              {effectiveDark ? (
                <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-sky-600 shrink-0" />
              )}
              <span>{effectiveDark ? 'Schakel naar licht' : 'Schakel naar donker'}</span>
            </button>
            <button
              type="button"
              onClick={onResetDefaults}
              className="w-full px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.07] flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>Standaard Dock</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area: Pinned Live Mini-Preview + Scrollable Grouped Cards */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col">
        {showLivePreview && (
          <LiveDockPreviewStage settings={settings} effectiveDark={effectiveDark} />
        )}

        <div className="flex-1 min-h-0 overflow-y-auto mac-scroll p-5 space-y-5">
          {tab === 'style' && (
            <>
              {/* Visual Style Presets */}
              <section className="space-y-2.5">
                <div>
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    Dock stijl-presets
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Kies een afgestemde look of pas materiaal, tint en rand hieronder aan.
                  </p>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {DOCK_STYLE_PRESETS.map((preset) => {
                    const isActivePreset =
                      settings.glassMaterial === preset.patch.glassMaterial &&
                      settings.cornerRadius === preset.patch.cornerRadius &&
                      settings.edgeOffset === preset.patch.edgeOffset &&
                      settings.dockTint === preset.patch.dockTint &&
                      settings.borderStyle === preset.patch.borderStyle &&
                      settings.indicatorStyle === preset.patch.indicatorStyle;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => onUpdateSettings(preset.patch)}
                        className={`p-2.5 rounded-2xl border text-left transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-500 ${
                          isActivePreset
                            ? 'border-sky-500 bg-sky-500/10 dark:bg-sky-400/12 ring-1 ring-sky-500/35 shadow-xs'
                            : 'border-slate-900/[0.08] dark:border-white/[0.10] bg-white/75 dark:bg-white/[0.04] hover:border-slate-900/20 dark:hover:border-white/25 hover:bg-white/95 dark:hover:bg-white/[0.07]'
                        }`}
                      >
                        <PresetVisualStrip patch={preset.patch} effectiveDark={effectiveDark} />
                        <div className="text-xs font-semibold text-slate-900 dark:text-white leading-tight">
                          {preset.label}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug line-clamp-2">
                          {preset.subtitle}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Grouped Card: Glass Material, Tint, Border & Shadow */}
              <section className="space-y-2">
                <h3 className="font-display text-xs font-semibold text-slate-600 dark:text-slate-300 px-1">
                  Glasmateriaal & oppervlak
                </h3>

                <div className={GROUP_CARD_CLASS}>
                  {/* Glass Material Row */}
                  <div className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900 dark:text-white">
                        Glaseffect & materiaal
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Helder Liquid Glass met prismarand, klassiek matglas of effen.
                      </div>
                    </div>
                    <div className={SEGMENT_TRACK_CLASS}>
                      {(
                        [
                          { id: 'liquid-glass', label: 'Liquid Glass' },
                          { id: 'frosted', label: 'Matglas' },
                          { id: 'solid', label: 'Effen' },
                        ] as { id: DockGlassMaterial; label: string }[]
                      ).map((opt) => (
                        <SegmentButton
                          key={opt.id}
                          label={opt.label}
                          active={settings.glassMaterial === opt.id}
                          onClick={() =>
                            onUpdateSettings({
                              glassMaterial: opt.id,
                              blurEnabled: opt.id !== 'solid',
                            })
                          }
                        />
                      ))}
                    </div>
                  </div>

                  {/* Circular Color Swatches Row */}
                  <div className="p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-medium text-slate-900 dark:text-white">
                          Dock-achtergrondtint
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Subtiele kleurtint in het glasoppervlak.
                        </div>
                      </div>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {settings.dockTint === 'custom'
                          ? sanitizeHexColor(settings.customTintHex, '#141924').toUpperCase()
                          : (DOCK_TINT_SWATCHES.find((s) => s.id === settings.dockTint)?.label ??
                            'Standaard')}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                      {DOCK_TINT_SWATCHES.map((swatch) => {
                        const active = settings.dockTint === swatch.id;
                        const previewHex = effectiveDark ? swatch.darkHex : swatch.lightHex;
                        return (
                          <button
                            key={swatch.id}
                            type="button"
                            onClick={() => onUpdateSettings({ dockTint: swatch.id })}
                            aria-label={`Dock tint ${swatch.label}`}
                            aria-pressed={active}
                            title={swatch.label}
                            className={`group flex items-center gap-2 px-2 py-1.5 rounded-xl border transition-all cursor-pointer ${
                              active
                                ? 'border-sky-500 bg-sky-500/12 text-slate-950 dark:text-white ring-1 ring-sky-500/30'
                                : 'border-transparent hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.06] text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              style={{ backgroundColor: previewHex }}
                              className={`w-5 h-5 rounded-full border shrink-0 shadow-xs ${
                                active
                                  ? 'border-white ring-2 ring-sky-500'
                                  : 'border-slate-400/50 dark:border-white/25'
                              }`}
                            />
                            <span className="text-xs font-medium whitespace-nowrap">
                              {swatch.label}
                            </span>
                          </button>
                        );
                      })}

                      <label
                        className={`flex items-center gap-2 px-2 py-1.5 rounded-xl border cursor-pointer transition-all ${
                          settings.dockTint === 'custom'
                            ? 'border-sky-500 bg-sky-500/12 text-slate-950 dark:text-white ring-1 ring-sky-500/30'
                            : 'border-slate-900/[0.08] dark:border-white/[0.12] hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.06] text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <input
                          type="color"
                          aria-label="Aangepaste Dock achtergrondkleur"
                          value={sanitizeHexColor(settings.customTintHex, '#141924')}
                          onChange={(e) =>
                            onUpdateSettings({
                              dockTint: 'custom',
                              customTintHex: sanitizeHexColor(e.target.value, '#141924'),
                            })
                          }
                          className="w-5 h-5 rounded-full border-0 bg-transparent p-0 cursor-pointer"
                        />
                        <span className="text-xs font-medium whitespace-nowrap">Eigen kleur</span>
                      </label>
                    </div>
                  </div>

                  {/* Border Style Row */}
                  <div className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs font-medium text-slate-900 dark:text-white">
                      Randstijl
                    </div>
                    <div className={SEGMENT_TRACK_CLASS}>
                      {(
                        [
                          { id: 'none', label: 'Geen' },
                          { id: 'subtle', label: 'Subtiel' },
                          { id: 'crisp', label: 'Helder' },
                          { id: 'accent', label: 'Accent' },
                        ] as { id: DockBorderStyle; label: string }[]
                      ).map((opt) => (
                        <SegmentButton
                          key={opt.id}
                          label={opt.label}
                          active={settings.borderStyle === opt.id}
                          onClick={() => onUpdateSettings({ borderStyle: opt.id })}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Shadow Intensity Row */}
                  <div className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs font-medium text-slate-900 dark:text-white">
                      Schaduwsterkte
                    </div>
                    <div className={SEGMENT_TRACK_CLASS}>
                      {(
                        [
                          { id: 'none', label: 'Geen' },
                          { id: 'soft', label: 'Zacht' },
                          { id: 'deep', label: 'Diep' },
                        ] as { id: DockShadowIntensity; label: string }[]
                      ).map((opt) => (
                        <SegmentButton
                          key={opt.id}
                          label={opt.label}
                          active={settings.shadowIntensity === opt.id}
                          onClick={() => onUpdateSettings({ shadowIntensity: opt.id })}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Blur Toggle Row */}
                  <div className="p-3.5">
                    <ToggleRow
                      label="Acryl achtergrondvervaging (Blur)"
                      description="Gebruik matglas-transparantie waar Windows 11 dit ondersteunt."
                      checked={settings.blurEnabled}
                      onChange={(v) => onUpdateSettings({ blurEnabled: v })}
                    />
                  </div>
                </div>
              </section>

              {/* Grouped Card: Theme & Wallpaper */}
              <section className="space-y-2">
                <h3 className="font-display text-xs font-semibold text-slate-600 dark:text-slate-300 px-1">
                  Thema & bureaubladachtergrond
                </h3>

                <div className={GROUP_CARD_CLASS}>
                  <div className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-medium text-slate-900 dark:text-white">
                        Kleurenthema
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Past zowel MacDock als het instellingenvenster aan.
                      </div>
                    </div>
                    <div className={SEGMENT_TRACK_CLASS}>
                      {(
                        [
                          { id: 'dark', label: 'Donker' },
                          { id: 'light', label: 'Licht' },
                          { id: 'system', label: 'Systeem' },
                        ] as { id: ThemePreference; label: string }[]
                      ).map((opt) => (
                        <SegmentButton
                          key={opt.id}
                          label={opt.label}
                          active={settings.theme === opt.id}
                          onClick={() => onUpdateSettings({ theme: opt.id })}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="p-3.5">
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {(Object.keys(WALLPAPERS) as WallpaperId[]).map((wpId) => {
                        const wp = WALLPAPERS[wpId];
                        const active = settings.wallpaper === wpId;
                        return (
                          <button
                            key={wpId}
                            type="button"
                            onClick={() => onUpdateSettings({ wallpaper: wpId })}
                            className={`p-2 rounded-xl border text-left transition-all cursor-pointer ${
                              active
                                ? 'border-sky-500 ring-1 ring-sky-500/35 bg-sky-500/8'
                                : 'border-slate-900/[0.08] dark:border-white/[0.10] hover:border-slate-900/20 dark:hover:border-white/25'
                            }`}
                          >
                            <div
                              className="h-10 rounded-lg mb-1.5 shadow-inner"
                              style={{
                                background: effectiveDark ? wp.darkGradient : wp.lightGradient,
                              }}
                            />
                            <div className="text-xs font-medium text-slate-900 dark:text-white truncate">
                              {wp.label}
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                              {wp.subtitle}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </section>
            </>
          )}

          {tab === 'shape' && (
            <>
              {/* Grouped Card: Proportions & Sliders */}
              <section className="space-y-2">
                <h3 className="font-display text-xs font-semibold text-slate-600 dark:text-slate-300 px-1">
                  Vorm, grootte & tussenruimte
                </h3>

                <div className={GROUP_CARD_CLASS}>
                  <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
                    <SliderControl
                      label="Pictogramgrootte"
                      value={settings.iconSize}
                      min={40}
                      max={72}
                      step={2}
                      displayValue={`${settings.iconSize} px`}
                      effectiveDark={effectiveDark}
                      onChange={(v) => onUpdateSettings({ iconSize: v })}
                    />
                    <SliderControl
                      label="Hoekradius"
                      value={settings.cornerRadius}
                      min={0}
                      max={32}
                      step={2}
                      displayValue={`${settings.cornerRadius} px`}
                      effectiveDark={effectiveDark}
                      onChange={(v) => onUpdateSettings({ cornerRadius: v })}
                    />
                    <SliderControl
                      label="Afstand tot schermrand"
                      value={settings.edgeOffset}
                      min={0}
                      max={32}
                      step={2}
                      displayValue={`${settings.edgeOffset} px`}
                      effectiveDark={effectiveDark}
                      onChange={(v) => onUpdateSettings({ edgeOffset: v })}
                    />
                    <SliderControl
                      label="Pictogramafstand"
                      value={settings.iconSpacing}
                      min={2}
                      max={18}
                      step={2}
                      displayValue={`${settings.iconSpacing} px`}
                      effectiveDark={effectiveDark}
                      onChange={(v) => onUpdateSettings({ iconSpacing: v })}
                    />
                    <SliderControl
                      label="Binnenmarge (Padding)"
                      value={settings.dockPadding}
                      min={4}
                      max={18}
                      step={2}
                      displayValue={`${settings.dockPadding} px`}
                      effectiveDark={effectiveDark}
                      onChange={(v) => onUpdateSettings({ dockPadding: v })}
                    />
                    <SliderControl
                      label="Achtergrond dekking"
                      value={settings.opacity}
                      min={0.4}
                      max={0.96}
                      step={0.04}
                      displayValue={`${Math.round(settings.opacity * 100)}%`}
                      effectiveDark={effectiveDark}
                      onChange={(v) => onUpdateSettings({ opacity: v })}
                    />
                  </div>
                </div>
              </section>

              {/* Grouped Card: Indicators & Icon Styling */}
              <section className="space-y-2">
                <h3 className="font-display text-xs font-semibold text-slate-600 dark:text-slate-300 px-1">
                  Pictogramstijl & actieve indicatoren
                </h3>

                <div className={GROUP_CARD_CLASS}>
                  <div className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs font-medium text-slate-900 dark:text-white">
                      Indicatorvorm
                    </div>
                    <div className={SEGMENT_TRACK_CLASS}>
                      {(
                        [
                          { id: 'dot', label: 'Puntje' },
                          { id: 'pill', label: 'Streepje' },
                          { id: 'glow', label: 'Gloed' },
                        ] as { id: IndicatorStyle; label: string }[]
                      ).map((opt) => (
                        <SegmentButton
                          key={opt.id}
                          label={opt.label}
                          active={settings.indicatorStyle === opt.id}
                          onClick={() => onUpdateSettings({ indicatorStyle: opt.id })}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs font-medium text-slate-900 dark:text-white">
                      Indicatorkleur
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {INDICATOR_COLOR_SWATCHES.map((swatch) => {
                        const active = settings.indicatorColor === swatch.id;
                        const hex = effectiveDark ? swatch.darkHex : swatch.lightHex;
                        return (
                          <button
                            key={swatch.id}
                            type="button"
                            onClick={() => onUpdateSettings({ indicatorColor: swatch.id })}
                            className={`h-8 px-2.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer ${
                              active
                                ? 'border-sky-500 bg-sky-500/12 text-slate-950 dark:text-white'
                                : 'border-slate-900/[0.08] dark:border-white/[0.12] text-slate-600 dark:text-slate-300 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.06]'
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              style={{ backgroundColor: hex }}
                              className="w-3 h-3 rounded-full border border-slate-400/50 shrink-0"
                            />
                            <span>{swatch.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="p-3.5">
                    <ToggleRow
                      label="Pictogramkaders tonen"
                      description="Plaatst een subtiel afgerond glaskader achter elk app-pictogram."
                      checked={settings.showIconBackgrounds}
                      onChange={(v) => onUpdateSettings({ showIconBackgrounds: v })}
                    />
                  </div>

                  <div className="p-3.5 space-y-3">
                    <ToggleRow
                      label="Vergroting bij aanwijzen"
                      description="Vloeiende macOS-vergroting van het pictogram en directe buren."
                      checked={settings.magnification}
                      onChange={(v) => onUpdateSettings({ magnification: v })}
                    />
                    {settings.magnification && (
                      <div className="pt-1">
                        <SliderControl
                          label="Vergrotingssterkte"
                          value={settings.magnificationBoost}
                          min={0.15}
                          max={0.65}
                          step={0.05}
                          displayValue={`+${Math.round(settings.magnificationBoost * 100)}%`}
                          effectiveDark={effectiveDark}
                          onChange={(v) => onUpdateSettings({ magnificationBoost: v })}
                        />
                      </div>
                    )}
                  </div>

                  <div className="p-3.5">
                    <ToggleRow
                      label="App-namen altijd tonen"
                      description="Toon tooltips permanent in plaats van alleen bij aanwijzen."
                      checked={settings.alwaysShowLabels}
                      onChange={(v) => onUpdateSettings({ alwaysShowLabels: v })}
                    />
                  </div>

                  <div className="p-3.5">
                    <ToggleRow
                      label="Verminderde beweging"
                      description="Schakelt stuiter- en vergrotingsanimaties uit voor rustiger gebruik."
                      checked={settings.reducedMotion}
                      onChange={(v) => onUpdateSettings({ reducedMotion: v })}
                    />
                  </div>
                </div>
              </section>
            </>
          )}

          {tab === 'monitors' && (
            <>
              {/* Placement & Quick Monitor Picker Card */}
              <section className="space-y-2">
                <h3 className="font-display text-xs font-semibold text-slate-600 dark:text-slate-300 px-1">
                  Schermrand & snelle monitorselectie
                </h3>
                <div className={GROUP_CARD_CLASS}>
                  <div className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-medium text-slate-900 dark:text-white">
                        Plaatsing op scherm
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Kies aan welke schermrand de zwevende MacDock verankerd wordt.
                      </div>
                    </div>
                    <div className={SEGMENT_TRACK_CLASS}>
                      {(
                        [
                          { id: 'Bottom', label: 'Onder' },
                          { id: 'Top', label: 'Boven' },
                          { id: 'Left', label: 'Links' },
                          { id: 'Right', label: 'Rechts' },
                        ] as { id: DockPlacement; label: string }[]
                      ).map((opt) => (
                        <SegmentButton
                          key={opt.id}
                          label={opt.label}
                          active={settings.placement === opt.id}
                          onClick={() => onUpdateSettings({ placement: opt.id })}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="p-3.5 space-y-3">
                    <ToggleRow
                      label="Dock op alle 3 beeldschermen tonen"
                      description="Toont een gesynchroniseerde MacDock op elk aangesloten scherm tegelijk."
                      checked={settings.showOnAllMonitors}
                      onChange={(v) => onUpdateSettings({ showOnAllMonitors: v })}
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {MONITOR_PROFILES.map((monitor) => {
                        const active =
                          settings.showOnAllMonitors || settings.monitorId === monitor.id;
                        return (
                          <button
                            key={monitor.id}
                            type="button"
                            onClick={() =>
                              onUpdateSettings({
                                monitorId: monitor.id,
                                showOnAllMonitors: false,
                              })
                            }
                            className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                              active
                                ? 'border-sky-500 bg-sky-500/10 ring-1 ring-sky-500/25'
                                : 'border-slate-900/[0.08] dark:border-white/[0.10] hover:bg-slate-900/[0.03] dark:hover:bg-white/[0.04]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-semibold text-slate-900 dark:text-white">
                                {monitor.shortLabel} · {monitor.positionLabel}
                              </span>
                              {monitor.primary && (
                                <span className="text-[10px] font-medium text-sky-600 dark:text-sky-400">
                                  Primair
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300 mt-1">
                              {monitor.resolution}
                            </div>
                            <div className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                              {monitor.dpiScale} · {monitor.virtualOrigin}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </section>

              {/* Full Interactive 3-Monitor Preview */}
              <div className="rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.11] bg-white/75 dark:bg-white/[0.045] p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.09)]">
                <MultiMonitorPreview settings={settings} onUpdateSettings={onUpdateSettings} />
              </div>
            </>
          )}

          {tab === 'system' && (
            <>
              {/* Dock Behavior Grouped Card */}
              <section className="space-y-2">
                <h3 className="font-display text-xs font-semibold text-slate-600 dark:text-slate-300 px-1">
                  Gedrag & Windows 11-integratie
                </h3>
                <div className={GROUP_CARD_CLASS}>
                  <div className="p-3.5 space-y-3">
                    <ToggleRow
                      label="Automatisch verbergen (Auto-Hide)"
                      description="Schuift de Dock soepel weg tot je de schermrand aanraakt met de muis."
                      checked={settings.autoHide}
                      onChange={(v) => onUpdateSettings({ autoHide: v })}
                    />

                    <div
                      data-testid="autohide-speed-control"
                      className={`pt-2.5 border-t border-slate-900/[0.06] dark:border-white/[0.07] space-y-3 transition-opacity ${
                        settings.autoHide ? 'opacity-100' : 'opacity-60'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-slate-900 dark:text-white">
                            Transitiesnelheid automatisch verbergen
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            Bepaalt hoe soepel de Dock in- en uitschuift langs de schermrand.
                          </div>
                        </div>

                        <div className={SEGMENT_TRACK_CLASS}>
                          {(
                            [
                              { label: 'Snel', ms: 180 },
                              { label: 'Vloeiend', ms: 320 },
                              { label: 'Rustig', ms: 520 },
                            ] as const
                          ).map((preset) => (
                            <SegmentButton
                              key={preset.label}
                              label={preset.label}
                              active={Math.abs(settings.autoHideDurationMs - preset.ms) <= 20}
                              onClick={() => onUpdateSettings({ autoHideDurationMs: preset.ms })}
                            />
                          ))}
                        </div>
                      </div>

                      <SliderControl
                        label="Animatieduur"
                        value={settings.autoHideDurationMs}
                        min={AUTO_HIDE_DURATION_MIN_MS}
                        max={AUTO_HIDE_DURATION_MAX_MS}
                        step={20}
                        displayValue={
                          settings.reducedMotion
                            ? 'Direct (verminderde beweging)'
                            : `${resolveAutoHideTransition(settings.autoHideDurationMs, false).speedLabel} · ${settings.autoHideDurationMs} ms`
                        }
                        effectiveDark={effectiveDark}
                        onChange={(v) => onUpdateSettings({ autoHideDurationMs: v })}
                      />
                    </div>
                  </div>
                  <div className="p-3.5">
                    <ToggleRow
                      label="Actieve-app indicatoren"
                      description="Toont een subtiele indicator onder geopende Windows-vensters."
                      checked={settings.showRunningIndicators}
                      onChange={(v) => onUpdateSettings({ showRunningIndicators: v })}
                    />
                  </div>
                  <div className="p-3.5">
                    <ToggleRow
                      label="Aparte sectie voor geopende apps"
                      description="Toont actieve apps die niet zijn vastgezet achter een scheidingslijn."
                      checked={settings.separateRunningSection}
                      onChange={(v) => onUpdateSettings({ separateRunningSection: v })}
                    />
                  </div>
                  <div className="p-3.5">
                    <ToggleRow
                      label="Werkruimte reserveren via AppBar API"
                      description="Gebruikt SHAppBarMessage zodat gemaximaliseerde vensters vrij blijven van de Dock."
                      checked={settings.appBarReserveSpace}
                      onChange={(v) => onUpdateSettings({ appBarReserveSpace: v })}
                    />
                  </div>
                  <div className="p-3.5">
                    <ToggleRow
                      label="Starten met Windows 11"
                      description="Start MacDock automatisch in de achtergrond zonder beheerdersrechten."
                      checked={settings.startWithWindows}
                      onChange={(v) => onUpdateSettings({ startWithWindows: v })}
                    />
                  </div>
                  <div className="p-3.5">
                    <ToggleRow
                      label="Windows 11-taakbalk zichtbaar houden"
                      description="Toont de standaard Windows-taakbalk onder de zwevende MacDock (explorer.exe blijft altijd intact)."
                      checked={settings.showWindowsTaskbar}
                      onChange={(v) => onUpdateSettings({ showWindowsTaskbar: v })}
                    />
                  </div>
                </div>
              </section>

              {/* JSON Config & Recovery Card */}
              <section className="space-y-2">
                <h3 className="font-display text-xs font-semibold text-slate-600 dark:text-slate-300 px-1">
                  Configuratie & noodherstel
                </h3>

                <div className={GROUP_CARD_CLASS}>
                  <div className="p-3.5 space-y-3">
                    <div>
                      <div className="text-xs font-medium text-slate-900 dark:text-white">
                        Atomische JSON-configuratie
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                        Op Windows 11 opgeslagen in{' '}
                        <span className="font-mono text-slate-700 dark:text-slate-200">
                          %LocalAppData%\MacDock\settings.json
                        </span>{' '}
                        met automatische back-up.
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleDownloadJson}
                        className="h-8 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Exporteer settings.json</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowImportBox((v) => !v)}
                        className="h-8 px-3 rounded-xl border border-slate-900/12 dark:border-white/15 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.08] text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>JSON importeren</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleSimulateCorruptConfig}
                        className="h-8 px-3 rounded-xl border border-amber-500/40 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                      >
                        <FileWarning className="w-3.5 h-3.5" />
                        <span>Test herstel bij corrupte JSON</span>
                      </button>
                    </div>

                    {showImportBox && (
                      <div className="space-y-2 pt-1">
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                          Plak settings.json inhoud
                        </label>
                        <textarea
                          value={importDraft}
                          onChange={(e) => setImportDraft(e.target.value)}
                          rows={4}
                          placeholder='{ "schemaVersion": 1, "pinnedItems": [...] }'
                          className="w-full p-3 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-950/70 font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onImportJson(importDraft);
                              setShowImportBox(false);
                              setImportDraft('');
                            }}
                            className="h-8 px-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-medium cursor-pointer"
                          >
                            Valideren & toepassen
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowImportBox(false)}
                            className="h-8 px-3 rounded-xl text-xs text-slate-600 dark:text-slate-400 hover:underline cursor-pointer"
                          >
                            Annuleren
                          </button>
                        </div>
                      </div>
                    )}

                    <pre className="p-3 rounded-xl border border-slate-900/10 dark:border-white/10 bg-slate-950 text-slate-200 font-mono text-[11px] leading-relaxed overflow-x-auto max-h-44 mac-scroll">
                      {serializeSettingsJson(settings)}
                    </pre>
                  </div>

                  <div className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                      <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                      <span>Noodherstel (Ctrl+Shift+R) toont altijd direct de Windows-taakbalk.</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={onResetDefaults}
                        className="h-8 px-3 rounded-xl border border-slate-900/12 dark:border-white/15 hover:bg-slate-900/[0.04] dark:hover:bg-white/[0.08] text-xs font-medium flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Standaard Dock</span>
                      </button>
                      <button
                        type="button"
                        onClick={onEmergencyRecovery}
                        className="h-8 px-3 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-medium cursor-pointer whitespace-nowrap"
                      >
                        Taakbalk noodherstel
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

interface SegmentButtonProps {
  label: string;
  active: boolean;
  onClick: () => void;
}

const SegmentButton: React.FC<SegmentButtonProps> = ({ label, active, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-500 ${
      active
        ? 'bg-white dark:bg-white/16 text-slate-950 dark:text-white shadow-[0_1px_3px_rgba(0,0,0,0.16),inset_0_1px_0_rgba(255,255,255,0.65)] dark:shadow-[0_1px_4px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.22)]'
        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
    }`}
  >
    {label}
  </button>
);

interface SliderControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  displayValue: string;
  effectiveDark: boolean;
  onChange: (value: number) => void;
}

const SliderControl: React.FC<SliderControlProps> = ({
  label,
  value,
  min,
  max,
  step,
  displayValue,
  effectiveDark,
  onChange,
}) => {
  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
  const trackBg = effectiveDark
    ? `linear-gradient(90deg, #38bdf8 ${pct}%, rgba(255,255,255,0.14) ${pct}%)`
    : `linear-gradient(90deg, #0284c7 ${pct}%, rgba(15,23,42,0.14) ${pct}%)`;

  return (
    <label className="block">
      <div className="flex items-center justify-between text-xs mb-2">
        <span className="font-medium text-slate-800 dark:text-slate-200">{label}</span>
        <span className="font-mono tabular-nums text-[11px] font-medium text-slate-600 dark:text-slate-300">
          {displayValue}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ background: trackBg }}
        className="mac-slider w-full"
      />
    </label>
  );
};

interface ToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({ label, description, checked, onChange }) => (
  <div className="flex items-center justify-between gap-4">
    <div className="min-w-0">
      <div className="text-xs font-medium text-slate-900 dark:text-slate-100">{label}</div>
      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
        {description}
      </div>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative w-10 h-5.5 rounded-full shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
        checked
          ? 'bg-sky-500 shadow-[inset_0_1px_1px_rgba(255,255,255,0.35)]'
          : 'bg-slate-300 dark:bg-white/18'
      }`}
    >
      <span
        className={`block w-4 h-4 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.3)] transition-transform duration-150 ${
          checked ? 'translate-x-5' : 'translate-x-1'
        }`}
      />
    </button>
  </div>
);
