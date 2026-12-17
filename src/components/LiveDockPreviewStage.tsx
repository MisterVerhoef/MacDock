import React from 'react';
import type { AppIconId, DockSettings } from '../core/types';
import {
  hexToRgb,
  resolveDockSurfaceRgba,
  resolveDockTintHex,
  resolveIndicatorHex,
} from '../core/dockEngine';
import { WALLPAPERS } from '../data/seedData';
import { AppIcon } from './AppIcons';

interface LiveDockPreviewStageProps {
  settings: DockSettings;
  effectiveDark: boolean;
}

const PREVIEW_APPS: { id: string; iconId: AppIconId; label: string; running: boolean }[] = [
  { id: 'prev-explorer', iconId: 'explorer', label: 'Verkenner', running: true },
  { id: 'prev-edge', iconId: 'edge', label: 'Edge', running: true },
  { id: 'prev-vscode', iconId: 'vscode', label: 'VS Code', running: false },
  { id: 'prev-terminal', iconId: 'terminal', label: 'Terminal', running: true },
  { id: 'prev-settings', iconId: 'settings', label: 'Instellingen', running: false },
];

function buildDockVisualStyles(
  settings: Pick<
    DockSettings,
    | 'glassMaterial'
    | 'dockTint'
    | 'customTintHex'
    | 'opacity'
    | 'cornerRadius'
    | 'borderStyle'
    | 'shadowIntensity'
    | 'blurEnabled'
  >,
  effectiveDark: boolean,
  radiusScale: number,
): { surfaceStyle: React.CSSProperties; isLiquid: boolean } {
  const isLiquid = settings.glassMaterial === 'liquid-glass';
  const isSolid = settings.glassMaterial === 'solid';

  const tintHex = resolveDockTintHex(settings.dockTint, settings.customTintHex, effectiveDark);
  const { r, g, b } = hexToRgb(tintHex);
  const effectiveOpacity = isSolid
    ? Math.max(0.88, settings.opacity)
    : isLiquid
      ? Math.min(0.44, settings.opacity * 0.56)
      : settings.opacity;

  const surfaceRgba = resolveDockSurfaceRgba(
    settings.dockTint,
    settings.customTintHex,
    effectiveOpacity,
    effectiveDark,
  );

  let borderColor = 'transparent';
  if (settings.borderStyle === 'subtle') {
    borderColor = isLiquid
      ? 'rgba(255,255,255,0.44)'
      : effectiveDark
        ? 'rgba(255,255,255,0.16)'
        : 'rgba(15,23,42,0.12)';
  } else if (settings.borderStyle === 'crisp') {
    borderColor = isLiquid
      ? 'rgba(255,255,255,0.72)'
      : effectiveDark
        ? 'rgba(255,255,255,0.34)'
        : 'rgba(15,23,42,0.24)';
  } else if (settings.borderStyle === 'accent') {
    borderColor = effectiveDark ? 'rgba(56,189,248,0.68)' : 'rgba(2,132,199,0.58)';
  }

  let dropShadow = 'none';
  if (settings.shadowIntensity === 'soft') {
    dropShadow = isLiquid
      ? '0 10px 28px rgba(4,12,30,0.34), 0 2px 8px rgba(14,165,233,0.18)'
      : effectiveDark
        ? '0 10px 24px rgba(0,0,0,0.42)'
        : '0 8px 20px rgba(15,23,42,0.16)';
  } else if (settings.shadowIntensity === 'deep') {
    dropShadow = isLiquid
      ? '0 16px 38px rgba(4,12,30,0.48), 0 4px 12px rgba(56,189,248,0.24)'
      : effectiveDark
        ? '0 14px 32px rgba(0,0,0,0.62)'
        : '0 12px 28px rgba(15,23,42,0.28)';
  }

  const insetHighlight = isLiquid
    ? 'inset 0 1px 1px rgba(255,255,255,0.82), inset 0 -1px 2px rgba(147,197,253,0.42)'
    : effectiveDark
      ? 'inset 0 1px 0 rgba(255,255,255,0.14)'
      : 'inset 0 1px 0 rgba(255,255,255,0.72)';

  const boxShadow = dropShadow === 'none' ? insetHighlight : `${dropShadow}, ${insetHighlight}`;

  const background = isLiquid
    ? `linear-gradient(155deg, rgba(255,255,255,${effectiveDark ? 0.24 : 0.44}) 0%, rgba(${r},${g},${b},${Number(
        (effectiveOpacity * 0.48).toFixed(3),
      )}) 52%, rgba(255,255,255,${effectiveDark ? 0.14 : 0.34}) 100%)`
    : surfaceRgba;

  const backdropFilter = isLiquid
    ? 'blur(14px) saturate(210%) contrast(1.06) brightness(1.06)'
    : !isSolid && settings.blurEnabled
      ? 'blur(16px) saturate(165%)'
      : 'none';

  return {
    isLiquid,
    surfaceStyle: {
      background,
      borderColor,
      borderWidth: settings.borderStyle === 'none' ? 0 : 1,
      borderStyle: 'solid',
      borderRadius: Math.round(settings.cornerRadius * radiusScale),
      boxShadow,
      backdropFilter,
      WebkitBackdropFilter: backdropFilter,
    },
  };
}

export const LiveDockPreviewStage: React.FC<LiveDockPreviewStageProps> = ({
  settings,
  effectiveDark,
}) => {
  const wallpaper = WALLPAPERS[settings.wallpaper] ?? WALLPAPERS['liquid-wave'];
  const { surfaceStyle, isLiquid } = buildDockVisualStyles(settings, effectiveDark, 0.78);
  const indicatorHex = resolveIndicatorHex(settings.indicatorColor, effectiveDark);

  const scaledIconPx = Math.max(24, Math.min(38, Math.round(settings.iconSize * 0.56)));
  const scaledGapPx = Math.max(3, Math.round(settings.iconSpacing * 0.65));
  const scaledPadX = Math.max(8, Math.round(settings.dockPadding * 0.95));
  const scaledPadY = Math.max(5, Math.round(settings.dockPadding * 0.62));
  const scaledEdgePx = Math.max(4, Math.round(settings.edgeOffset * 0.55));

  const materialLabel =
    settings.glassMaterial === 'liquid-glass'
      ? 'Liquid Glass'
      : settings.glassMaterial === 'frosted'
        ? 'Matglas'
        : 'Effen';

  const isHorizontal = settings.placement === 'Bottom' || settings.placement === 'Top';
  const placementLabel =
    settings.placement === 'Bottom'
      ? 'Onderkant'
      : settings.placement === 'Top'
        ? 'Bovenkant'
        : settings.placement === 'Left'
          ? 'Links'
          : 'Rechts';

  return (
    <div
      data-testid="settings-live-preview-stage"
      className="relative h-32 shrink-0 overflow-hidden border-b border-slate-900/10 dark:border-white/10 select-none"
      style={{
        background: effectiveDark ? wallpaper.darkGradient : wallpaper.lightGradient,
      }}
    >
      {/* Ambient wallpaper light ribbons so Liquid Glass refraction is unmistakably visible */}
      <svg
        aria-hidden="true"
        viewBox="0 0 680 140"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 w-full h-full"
      >
        <defs>
          <radialGradient id="stageOrbA" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={wallpaper.accentOrbA} />
            <stop offset="100%" stopColor="transparent" />
          </radialGradient>
          <radialGradient id="stageOrbB" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={wallpaper.accentOrbB} />
            <stop offset="100%" stopColor="transparent" />
          </radialGradient>
        </defs>
        <ellipse cx="170" cy="48" rx="190" ry="95" fill="url(#stageOrbA)" />
        <ellipse cx="520" cy="108" rx="220" ry="100" fill="url(#stageOrbB)" />
        <path
          d="M-20 112 C 140 52, 340 132, 540 62 C 610 38, 650 44, 700 28 L 700 150 L -20 150 Z"
          fill={effectiveDark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.28)'}
        />
      </svg>

      {/* Quiet top-left unboxed metadata line (Zero-Pill Discipline) */}
      <div
        className={`relative z-10 flex items-center justify-between px-4 pt-2.5 text-[11px] font-medium ${
          effectiveDark ? 'text-white/80' : 'text-slate-900/80'
        }`}
      >
        <div className="flex items-center gap-1.5 drop-shadow-xs">
          <span>Live Dock-voorbeeld</span>
          <span aria-hidden="true">·</span>
          <span>{materialLabel}</span>
          <span aria-hidden="true">·</span>
          <span>{placementLabel}</span>
        </div>
        <div className="font-mono tabular-nums text-[10px] opacity-80">
          {settings.iconSize}px · R{settings.cornerRadius}
        </div>
      </div>

      {/* Live Miniature Dock anchored cleanly to active edge with dynamic floating edgeOffset */}
      <div
        className={`absolute pointer-events-none transition-all duration-150 flex ${
          settings.placement === 'Left'
            ? 'inset-y-0 left-0 items-center pt-5'
            : settings.placement === 'Right'
              ? 'inset-y-0 right-0 items-center pt-5'
              : settings.placement === 'Top'
                ? 'inset-x-0 top-6 justify-center'
                : 'inset-x-0 bottom-0 justify-center'
        }`}
        style={
          settings.placement === 'Left'
            ? { paddingLeft: Math.max(8, scaledEdgePx) }
            : settings.placement === 'Right'
              ? { paddingRight: Math.max(8, scaledEdgePx) }
              : settings.placement === 'Top'
                ? { paddingTop: Math.max(4, Math.round(scaledEdgePx * 0.5)) }
                : { paddingBottom: scaledEdgePx }
        }
      >
        <div
          data-testid="settings-live-mini-dock"
          data-glass-material={settings.glassMaterial}
          data-corner-radius={settings.cornerRadius}
          data-indicator-style={settings.indicatorStyle}
          data-placement={settings.placement}
          style={{
            ...surfaceStyle,
            paddingLeft: isHorizontal ? scaledPadX : Math.max(5, scaledPadY),
            paddingRight: isHorizontal ? scaledPadX : Math.max(5, scaledPadY),
            paddingTop: isHorizontal ? scaledPadY : Math.max(6, scaledPadY),
            paddingBottom: isHorizontal ? scaledPadY : Math.max(6, scaledPadY),
            gap: isHorizontal ? scaledGapPx : Math.max(2, Math.round(scaledGapPx * 0.65)),
          }}
          className={`relative pointer-events-auto flex items-center transition-all duration-150 ${
            isHorizontal ? 'flex-row' : 'flex-col'
          }`}
        >
          {/* Liquid Glass optical specular & chromatic dispersion rim */}
          {isLiquid && (
            <div
              aria-hidden="true"
              data-testid="mini-dock-liquid-sheen"
              className="pointer-events-none absolute inset-0 overflow-hidden"
              style={{ borderRadius: surfaceStyle.borderRadius }}
            >
              <div
                className="absolute inset-x-3 top-[1px] h-[44%] rounded-full"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(255,255,255,0.52) 0%, rgba(255,255,255,0.08) 70%, rgba(255,255,255,0) 100%)',
                }}
              />
              <div
                className="absolute inset-0"
                style={{
                  borderRadius: surfaceStyle.borderRadius,
                  boxShadow:
                    'inset 1px 0 2px rgba(125,211,252,0.52), inset -1px 0 2px rgba(232,121,249,0.44)',
                }}
              />
            </div>
          )}

          {(isHorizontal ? PREVIEW_APPS : PREVIEW_APPS.slice(0, 4)).map((app) => {
            const verticalIconPx = Math.max(16, Math.min(20, Math.round(scaledIconPx * 0.56)));
            const iconDrawPx = isHorizontal ? scaledIconPx : verticalIconPx;
            return (
              <div
                key={app.id}
                className={`relative z-10 flex items-center group transition-transform duration-150 ${
                  settings.placement === 'Bottom'
                    ? 'flex-col hover:-translate-y-1'
                    : settings.placement === 'Top'
                      ? 'flex-col-reverse hover:translate-y-1'
                      : settings.placement === 'Left'
                        ? 'flex-row hover:translate-x-0.5'
                        : 'flex-row-reverse hover:-translate-x-0.5'
                }`}
              >
                <div
                  className={`flex items-center justify-center transition-all duration-150 ${
                    settings.showIconBackgrounds
                      ? effectiveDark
                        ? 'bg-white/14 border border-white/22 shadow-xs'
                        : 'bg-slate-900/8 border border-slate-900/12 shadow-xs'
                      : ''
                  }`}
                  style={{
                    width: iconDrawPx + (settings.showIconBackgrounds ? 4 : 0),
                    height: iconDrawPx + (settings.showIconBackgrounds ? 4 : 0),
                    borderRadius: settings.showIconBackgrounds
                      ? Math.max(5, Math.round(iconDrawPx * 0.28))
                      : 0,
                  }}
                >
                  <AppIcon iconId={app.iconId} size={iconDrawPx} />
                </div>

                {settings.showRunningIndicators && (
                  <div
                    className={`flex items-center justify-center ${
                      settings.placement === 'Bottom'
                        ? 'mt-1 h-1.5'
                        : settings.placement === 'Top'
                          ? 'mb-1 h-1.5'
                          : settings.placement === 'Left'
                            ? 'mr-1 -order-1 w-1.5'
                            : 'ml-1 -order-1 w-1.5'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`block rounded-full transition-all duration-150 ${
                        app.running ? 'opacity-100' : 'opacity-0'
                      }`}
                      style={{
                        width:
                          isHorizontal
                            ? settings.indicatorStyle === 'pill'
                              ? 12
                              : settings.indicatorStyle === 'glow'
                                ? 6
                                : 4
                            : settings.indicatorStyle === 'pill'
                              ? 2.5
                              : 3.5,
                        height:
                          isHorizontal
                            ? settings.indicatorStyle === 'pill'
                              ? 2.5
                              : 4
                            : settings.indicatorStyle === 'pill'
                              ? 9
                              : 3.5,
                        backgroundColor: indicatorHex,
                        boxShadow:
                          app.running && settings.indicatorStyle === 'glow'
                            ? `0 0 8px 1.5px ${indicatorHex}`
                            : 'none',
                      }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface PresetVisualStripProps {
  patch: Partial<DockSettings>;
  effectiveDark: boolean;
}

export const PresetVisualStrip: React.FC<PresetVisualStripProps> = ({ patch, effectiveDark }) => {
  const previewSettings = {
    glassMaterial: patch.glassMaterial ?? 'frosted',
    dockTint: patch.dockTint ?? 'auto',
    customTintHex: patch.customTintHex ?? '#141924',
    opacity: patch.opacity ?? 0.72,
    cornerRadius: patch.cornerRadius ?? 22,
    borderStyle: patch.borderStyle ?? 'subtle',
    shadowIntensity: patch.shadowIntensity ?? 'soft',
    blurEnabled: patch.blurEnabled ?? true,
  };
  const { surfaceStyle, isLiquid } = buildDockVisualStyles(previewSettings, effectiveDark, 0.45);
  const indicatorHex = resolveIndicatorHex(patch.indicatorColor ?? 'auto', effectiveDark);
  const indicatorStyle = patch.indicatorStyle ?? 'dot';
  const showTiles = Boolean(patch.showIconBackgrounds);

  return (
    <div
      aria-hidden="true"
      className="relative h-12 rounded-xl overflow-hidden flex items-end justify-center pb-2 mb-2.5"
      style={{
        background: effectiveDark
          ? 'linear-gradient(135deg, #0b1936 0%, #163a70 52%, #1d5ca8 100%)'
          : 'linear-gradient(135deg, #dbeafe 0%, #bfdbfe 52%, #93c5fd 100%)',
      }}
    >
      <div
        className="relative flex items-center gap-1.5 px-2.5 py-1.5"
        style={surfaceStyle}
      >
        {isLiquid && (
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              borderRadius: surfaceStyle.borderRadius,
              boxShadow:
                'inset 1px 0 1.5px rgba(125,211,252,0.55), inset -1px 0 1.5px rgba(232,121,249,0.45)',
            }}
          />
        )}
        {['#38bdf8', '#fb923c', '#34d399', '#a78bfa'].map((color, idx) => (
          <div key={color} className="relative z-10 flex flex-col items-center">
            <span
              className="block rounded-[4px]"
              style={{
                width: 11,
                height: 11,
                background: color,
                boxShadow: showTiles ? '0 0 0 2px rgba(255,255,255,0.22)' : 'none',
              }}
            />
            {idx === 0 && (
              <span
                className="mt-0.5 block rounded-full"
                style={{
                  width: indicatorStyle === 'pill' ? 7 : 3,
                  height: 2,
                  backgroundColor: indicatorHex,
                  boxShadow: indicatorStyle === 'glow' ? `0 0 5px ${indicatorHex}` : 'none',
                }}
              />
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
