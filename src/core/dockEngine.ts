import type {
  AppIconId,
  DockBorderStyle,
  DockGlassMaterial,
  DockItem,
  DockItemKind,
  DockPlacement,
  DockSettings,
  DockShadowIntensity,
  DockTintPreset,
  DropBatchResult,
  DropCandidate,
  IndicatorColorPreset,
  IndicatorStyle,
  RecoveryReport,
  RejectedDrop,
  ThemePreference,
  WallpaperId,
} from './types';

export const CURRENT_SCHEMA_VERSION = 1;

const WINDOWS_ENV_MAP: Record<string, string> = {
  '%programfiles%': 'C:\\Program Files',
  '%programfiles(x86)%': 'C:\\Program Files (x86)',
  '%localappdata%': 'C:\\Users\\Gebruiker\\AppData\\Local',
  '%appdata%': 'C:\\Users\\Gebruiker\\AppData\\Roaming',
  '%systemroot%': 'C:\\Windows',
  '%windir%': 'C:\\Windows',
  '%userprofile%': 'C:\\Users\\Gebruiker',
};

const SUPPORTED_EXTENSIONS = new Set(['.exe', '.lnk', '.appref-ms']);

export function expandWindowsEnvVars(rawPath: string): string {
  return rawPath.replace(/%[^%]+%/g, (token) => {
    const mapped = WINDOWS_ENV_MAP[token.toLowerCase()];
    return mapped ?? token;
  });
}

export function normalizeWindowsPath(rawPath: string): string {
  const trimmed = rawPath.trim().replace(/^"+|"+$/g, '');
  if (!trimmed) {
    return '';
  }
  const expanded = expandWindowsEnvVars(trimmed);
  const unifiedSlashes = expanded.replace(/\//g, '\\').replace(/\\{2,}/g, '\\');
  const withoutTrailing =
    unifiedSlashes.length > 3 ? unifiedSlashes.replace(/\\+$/, '') : unifiedSlashes;
  return withoutTrailing.toLowerCase();
}

export function normalizeLaunchArguments(args?: string): string {
  if (!args) return '';
  return args.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function computeCanonicalIdentity(targetPath: string, args?: string): string {
  const normPath = normalizeWindowsPath(targetPath);
  const normArgs = normalizeLaunchArguments(args);
  return normArgs ? `${normPath}::${normArgs}` : normPath;
}

export function extractFileExtension(fileNameOrPath: string): string {
  const cleaned = fileNameOrPath.trim().replace(/^"+|"+$/g, '');
  const base = cleaned.split(/[\\/]/).pop() ?? cleaned;
  const lastDot = base.lastIndexOf('.');
  if (lastDot <= 0) return '';
  return base.slice(lastDot).toLowerCase();
}

export function deriveDisplayName(fileNameOrPath: string): string {
  const base = fileNameOrPath.split(/[\\/]/).pop() ?? fileNameOrPath;
  const ext = extractFileExtension(base);
  const stripped = ext ? base.slice(0, -ext.length) : base;
  return stripped.trim() || 'Naamloze app';
}

export function inferDockItemKind(sourcePath: string, resolvedTargetPath?: string): DockItemKind {
  const srcExt = extractFileExtension(sourcePath);
  if (srcExt === '.lnk') return 'Shortcut';
  if (srcExt === '.appref-ms') return 'PackagedApp';
  if (resolvedTargetPath && resolvedTargetPath.toLowerCase().startsWith('shell:appsfolder')) {
    return 'PackagedApp';
  }
  return 'Win32Exe';
}

export interface DropValidationOutcome {
  valid: boolean;
  reason?: string;
}

export function validateDropCandidate(candidate: DropCandidate): DropValidationOutcome {
  if (!candidate.fileName || !candidate.sourcePath.trim()) {
    return { valid: false, reason: 'Ongeldig of leeg bestandspad.' };
  }

  if (candidate.isDirectory) {
    return {
      valid: false,
      reason: 'Mappen worden niet als app-snelkoppeling vastgezet in deze versie.',
    };
  }

  const ext = extractFileExtension(candidate.fileName || candidate.sourcePath);
  if (!ext || !SUPPORTED_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      reason: `Bestandstype ${ext || '(geen extensie)'} wordt niet ondersteund. Alleen .exe, .lnk en .appref-ms zijn toegestaan.`,
    };
  }

  const target = (candidate.resolvedTargetPath ?? candidate.sourcePath).trim();
  if (!target) {
    return { valid: false, reason: 'Doelpad van snelkoppeling kon niet worden herleid.' };
  }

  return { valid: true };
}

export function normalizeOrder(items: DockItem[]): DockItem[] {
  return items.map((item, index) => ({
    ...item,
    order: index,
  }));
}

export function applyExternalDropBatch(
  existingItems: DockItem[],
  candidates: DropCandidate[],
  insertIndex?: number,
  idFactory: () => string = () =>
    `dock-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
): DropBatchResult {
  const seenIdentities = new Set(
    existingItems.map((item) => computeCanonicalIdentity(item.targetPath, item.arguments)),
  );

  const added: DockItem[] = [];
  const duplicates: string[] = [];
  const rejected: RejectedDrop[] = [];

  for (const candidate of candidates) {
    const validation = validateDropCandidate(candidate);
    if (!validation.valid) {
      rejected.push({
        fileName: candidate.fileName || candidate.sourcePath,
        reason: validation.reason ?? 'Niet-ondersteund bestand.',
      });
      continue;
    }

    const resolvedTarget = (candidate.resolvedTargetPath ?? candidate.sourcePath).trim();
    const canonical = computeCanonicalIdentity(resolvedTarget, candidate.arguments);
    const displayName = candidate.displayName?.trim() || deriveDisplayName(candidate.fileName);

    if (seenIdentities.has(canonical)) {
      duplicates.push(displayName);
      continue;
    }

    seenIdentities.add(canonical);

    const ext = extractFileExtension(candidate.sourcePath);
    const fallbackIcon: AppIconId = ext === '.lnk' ? 'generic-lnk' : 'generic-exe';

    added.push({
      id: idFactory(),
      displayName,
      targetPath: resolvedTarget,
      sourcePath: candidate.sourcePath,
      arguments: candidate.arguments,
      workingDirectory: candidate.workingDirectory,
      iconId: candidate.iconId ?? fallbackIcon,
      kind: inferDockItemKind(candidate.sourcePath, candidate.resolvedTargetPath),
      order: 0,
      broken: candidate.broken,
    });
  }

  if (added.length === 0) {
    return {
      added: [],
      duplicates,
      rejected,
      nextItems: normalizeOrder(existingItems),
    };
  }

  const next = [...existingItems];
  const clampedInsert =
    typeof insertIndex === 'number'
      ? Math.max(0, Math.min(existingItems.length, insertIndex))
      : existingItems.length;

  next.splice(clampedInsert, 0, ...added);

  return {
    added,
    duplicates,
    rejected,
    nextItems: normalizeOrder(next),
  };
}

export function reorderDockItems(
  items: DockItem[],
  oldIndex: number,
  newIndex: number,
): DockItem[] {
  if (items.length <= 1) {
    return normalizeOrder(items);
  }
  if (oldIndex < 0 || oldIndex >= items.length) {
    return normalizeOrder(items);
  }
  const boundedTarget = Math.max(0, Math.min(items.length - 1, newIndex));
  if (oldIndex === boundedTarget) {
    return normalizeOrder(items);
  }

  const copy = [...items];
  const [moved] = copy.splice(oldIndex, 1);
  copy.splice(boundedTarget, 0, moved);
  return normalizeOrder(copy);
}

export function moveDockItemByStep(items: DockItem[], id: string, delta: -1 | 1): DockItem[] {
  const index = items.findIndex((item) => item.id === id);
  if (index === -1) return normalizeOrder(items);
  return reorderDockItems(items, index, index + delta);
}

export function removeDockItem(items: DockItem[], id: string): DockItem[] {
  return normalizeOrder(items.filter((item) => item.id !== id));
}

export function calculateMagnificationScale(
  distancePx: number,
  maxBoost: number,
  radiusPx: number,
  enabled: boolean,
): number {
  if (!enabled || maxBoost <= 0 || radiusPx <= 0) {
    return 1;
  }
  const absDist = Math.abs(distancePx);
  if (absDist >= radiusPx) {
    return 1;
  }
  // Smooth raised-cosine curve matching tactile macOS dock magnification
  const normalized = absDist / radiusPx;
  const factor = 0.5 * (1 + Math.cos(Math.PI * normalized));
  return Number((1 + maxBoost * factor).toFixed(4));
}

export const AUTO_HIDE_DURATION_MIN_MS = 120;
export const AUTO_HIDE_DURATION_MAX_MS = 700;
export const AUTO_HIDE_DURATION_DEFAULT_MS = 320;
export const AUTO_HIDE_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

export interface AutoHideTransitionSpec {
  durationMs: number;
  opacityDurationMs: number;
  easing: string;
  speedLabel: string;
  cssTransition: string;
}

export function resolveAutoHideTransition(
  durationMs: number,
  reducedMotion: boolean,
): AutoHideTransitionSpec {
  if (reducedMotion) {
    return {
      durationMs: 0,
      opacityDurationMs: 0,
      easing: 'linear',
      speedLabel: 'Direct',
      cssTransition: 'none',
    };
  }

  const clamped = Math.round(
    clampNumber(
      durationMs,
      AUTO_HIDE_DURATION_MIN_MS,
      AUTO_HIDE_DURATION_MAX_MS,
      AUTO_HIDE_DURATION_DEFAULT_MS,
    ),
  );
  const opacityDurationMs = Math.max(90, Math.round(clamped * 0.85));
  const speedLabel = clamped <= 200 ? 'Snel' : clamped <= 420 ? 'Vloeiend' : 'Rustig';

  return {
    durationMs: clamped,
    opacityDurationMs,
    easing: AUTO_HIDE_EASING,
    speedLabel,
    cssTransition: `transform ${clamped}ms ${AUTO_HIDE_EASING}, opacity ${opacityDurationMs}ms ease-out`,
  };
}

export const MACOS_MIN_FLOATING_EDGE_OFFSET_PX = 12;

export function buildQuickPlacementPatch(
  placement: DockPlacement,
  currentEdgeOffset: number,
): Pick<DockSettings, 'placement' | 'edgeOffset'> {
  return {
    placement,
    edgeOffset: Math.max(
      MACOS_MIN_FLOATING_EDGE_OFFSET_PX,
      clampNumber(currentEdgeOffset, 0, 32, MACOS_MIN_FLOATING_EDGE_OFFSET_PX),
    ),
  };
}

const VALID_PLACEMENTS = new Set<DockPlacement>(['Bottom', 'Top', 'Left', 'Right']);
const VALID_THEMES = new Set<ThemePreference>(['dark', 'light', 'system']);
const VALID_WALLPAPERS = new Set<WallpaperId>([
  'sonoma-horizon',
  'bloom-slate',
  'noordzee-mist',
  'obsidian-ridge',
  'liquid-wave',
]);
const VALID_GLASS_MATERIALS = new Set<DockGlassMaterial>(['frosted', 'liquid-glass', 'solid']);
const VALID_TINTS = new Set<DockTintPreset>([
  'auto',
  'obsidian',
  'ocean',
  'emerald',
  'plum',
  'warm',
  'custom',
]);
const VALID_BORDERS = new Set<DockBorderStyle>(['none', 'subtle', 'crisp', 'accent']);
const VALID_SHADOWS = new Set<DockShadowIntensity>(['none', 'soft', 'deep']);
const VALID_INDICATOR_STYLES = new Set<IndicatorStyle>(['dot', 'pill', 'glow']);
const VALID_INDICATOR_COLORS = new Set<IndicatorColorPreset>([
  'auto',
  'sky',
  'emerald',
  'amber',
  'rose',
]);

export function sanitizeHexColor(raw: unknown, fallback = '#141924'): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = sanitizeHexColor(hex, '#0f172a').slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

const TINT_HEX_MAP: Record<Exclude<DockTintPreset, 'custom'>, { dark: string; light: string }> = {
  auto: { dark: '#0f172a', light: '#ffffff' },
  obsidian: { dark: '#090d16', light: '#e2e8f0' },
  ocean: { dark: '#0f294a', light: '#dbeafe' },
  emerald: { dark: '#0c2f2d', light: '#d1fae5' },
  plum: { dark: '#28173c', light: '#ede9fe' },
  warm: { dark: '#2d1f14', light: '#fef3c7' },
};

export function resolveDockTintHex(
  dockTint: DockTintPreset,
  customTintHex: string,
  effectiveDark: boolean,
): string {
  if (dockTint === 'custom') {
    return sanitizeHexColor(customTintHex, effectiveDark ? '#141924' : '#ffffff');
  }
  const entry = TINT_HEX_MAP[dockTint] ?? TINT_HEX_MAP.auto;
  return effectiveDark ? entry.dark : entry.light;
}

export function resolveDockSurfaceRgba(
  dockTint: DockTintPreset,
  customTintHex: string,
  opacity: number,
  effectiveDark: boolean,
): string {
  const hex = resolveDockTintHex(dockTint, customTintHex, effectiveDark);
  const { r, g, b } = hexToRgb(hex);
  const alpha = effectiveDark
    ? clampNumber(opacity, 0.35, 1, 0.72)
    : Math.min(0.96, clampNumber(opacity, 0.35, 1, 0.72) + (dockTint === 'auto' ? 0.08 : 0.04));
  return `rgba(${r}, ${g}, ${b}, ${Number(alpha.toFixed(3))})`;
}

export function resolveIndicatorHex(
  indicatorColor: IndicatorColorPreset,
  effectiveDark: boolean,
): string {
  switch (indicatorColor) {
    case 'sky':
      return effectiveDark ? '#38bdf8' : '#0284c7';
    case 'emerald':
      return effectiveDark ? '#34d399' : '#059669';
    case 'amber':
      return effectiveDark ? '#fbbf24' : '#d97706';
    case 'rose':
      return effectiveDark ? '#fb7185' : '#e11d48';
    default:
      return effectiveDark ? '#f8fafc' : '#0f172a';
  }
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

export function parseAndRecoverSettings(
  rawJson: string,
  fallbackSettings: DockSettings,
): RecoveryReport {
  const warnings: string[] = [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      recovered: true,
      warnings: ['Configuratiebestand bevat ongeldige JSON; hersteld naar laatst bekende standaardconfiguratie.'],
      settings: {
        ...fallbackSettings,
        pinnedItems: normalizeOrder(fallbackSettings.pinnedItems),
      },
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      recovered: true,
      warnings: ['Configuratieroot is geen geldig object; standaardinstellingen hersteld.'],
      settings: {
        ...fallbackSettings,
        pinnedItems: normalizeOrder(fallbackSettings.pinnedItems),
      },
    };
  }

  const obj = parsed as Record<string, unknown>;
  const rawItems = Array.isArray(obj.pinnedItems) ? obj.pinnedItems : null;

  let pinnedItems: DockItem[] = [];
  if (!rawItems) {
    warnings.push('Vastgezette items ontbraken in configuratie; standaard-apps geladen.');
    pinnedItems = [...fallbackSettings.pinnedItems];
  } else {
    const seen = new Set<string>();
    for (let i = 0; i < rawItems.length; i += 1) {
      const entry = rawItems[i] as Record<string, unknown> | null;
      if (
        !entry ||
        typeof entry !== 'object' ||
        typeof entry.displayName !== 'string' ||
        !entry.displayName.trim() ||
        typeof entry.targetPath !== 'string' ||
        !entry.targetPath.trim()
      ) {
        warnings.push(`Ongeldige Dock-invoer op positie ${i + 1} overgeslagen.`);
        continue;
      }

      const args = typeof entry.arguments === 'string' ? entry.arguments : undefined;
      const canonical = computeCanonicalIdentity(entry.targetPath, args);
      if (seen.has(canonical)) {
        warnings.push(`Dubbele invoer "${entry.displayName}" verwijderd tijdens laden.`);
        continue;
      }
      seen.add(canonical);

      const kind: DockItemKind =
        entry.kind === 'Shortcut' || entry.kind === 'PackagedApp' || entry.kind === 'Win32Exe'
          ? entry.kind
          : inferDockItemKind(
              typeof entry.sourcePath === 'string' ? entry.sourcePath : entry.targetPath,
              entry.targetPath,
            );

      pinnedItems.push({
        id: typeof entry.id === 'string' && entry.id.trim() ? entry.id : `restored-${i}`,
        displayName: entry.displayName.trim(),
        targetPath: entry.targetPath.trim(),
        sourcePath: typeof entry.sourcePath === 'string' ? entry.sourcePath : undefined,
        arguments: args,
        workingDirectory:
          typeof entry.workingDirectory === 'string' ? entry.workingDirectory : undefined,
        iconId: (typeof entry.iconId === 'string' ? entry.iconId : 'generic-exe') as AppIconId,
        kind,
        order: pinnedItems.length,
        broken: Boolean(entry.broken),
      });
    }
  }

  const placement = VALID_PLACEMENTS.has(obj.placement as DockPlacement)
    ? (obj.placement as DockPlacement)
    : fallbackSettings.placement;

  const theme = VALID_THEMES.has(obj.theme as ThemePreference)
    ? (obj.theme as ThemePreference)
    : fallbackSettings.theme;

  const wallpaper = VALID_WALLPAPERS.has(obj.wallpaper as WallpaperId)
    ? (obj.wallpaper as WallpaperId)
    : fallbackSettings.wallpaper;

  const monitorId =
    obj.monitorId === 'monitor-1' ||
    obj.monitorId === 'monitor-2' ||
    obj.monitorId === 'monitor-3'
      ? obj.monitorId
      : fallbackSettings.monitorId;

  const settings: DockSettings = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    pinnedItems: normalizeOrder(pinnedItems),
    placement,
    monitorId,
    showOnAllMonitors:
      typeof obj.showOnAllMonitors === 'boolean'
        ? obj.showOnAllMonitors
        : fallbackSettings.showOnAllMonitors,
    autoHide: typeof obj.autoHide === 'boolean' ? obj.autoHide : fallbackSettings.autoHide,
    autoHideDelayMs: clampNumber(obj.autoHideDelayMs, 0, 1200, fallbackSettings.autoHideDelayMs),
    autoHideDurationMs: Math.round(
      clampNumber(
        obj.autoHideDurationMs,
        AUTO_HIDE_DURATION_MIN_MS,
        AUTO_HIDE_DURATION_MAX_MS,
        fallbackSettings.autoHideDurationMs,
      ),
    ),
    iconSize: clampNumber(obj.iconSize, 40, 72, fallbackSettings.iconSize),
    magnification:
      typeof obj.magnification === 'boolean' ? obj.magnification : fallbackSettings.magnification,
    magnificationBoost: clampNumber(
      obj.magnificationBoost,
      0,
      0.75,
      fallbackSettings.magnificationBoost,
    ),
    opacity: clampNumber(obj.opacity, 0.35, 1, fallbackSettings.opacity),
    blurEnabled:
      typeof obj.blurEnabled === 'boolean' ? obj.blurEnabled : fallbackSettings.blurEnabled,
    showRunningIndicators:
      typeof obj.showRunningIndicators === 'boolean'
        ? obj.showRunningIndicators
        : fallbackSettings.showRunningIndicators,
    separateRunningSection:
      typeof obj.separateRunningSection === 'boolean'
        ? obj.separateRunningSection
        : fallbackSettings.separateRunningSection,
    alwaysShowLabels:
      typeof obj.alwaysShowLabels === 'boolean'
        ? obj.alwaysShowLabels
        : fallbackSettings.alwaysShowLabels,
    reducedMotion:
      typeof obj.reducedMotion === 'boolean' ? obj.reducedMotion : fallbackSettings.reducedMotion,
    theme,
    wallpaper,
    showWindowsTaskbar:
      typeof obj.showWindowsTaskbar === 'boolean'
        ? obj.showWindowsTaskbar
        : fallbackSettings.showWindowsTaskbar,
    appBarReserveSpace:
      typeof obj.appBarReserveSpace === 'boolean'
        ? obj.appBarReserveSpace
        : fallbackSettings.appBarReserveSpace,
    startWithWindows:
      typeof obj.startWithWindows === 'boolean'
        ? obj.startWithWindows
        : fallbackSettings.startWithWindows,
    glassMaterial: VALID_GLASS_MATERIALS.has(obj.glassMaterial as DockGlassMaterial)
      ? (obj.glassMaterial as DockGlassMaterial)
      : fallbackSettings.glassMaterial,
    cornerRadius: clampNumber(obj.cornerRadius, 0, 32, fallbackSettings.cornerRadius),
    edgeOffset: clampNumber(obj.edgeOffset, 0, 32, fallbackSettings.edgeOffset),
    iconSpacing: clampNumber(obj.iconSpacing, 2, 18, fallbackSettings.iconSpacing),
    dockPadding: clampNumber(obj.dockPadding, 4, 18, fallbackSettings.dockPadding),
    dockTint: VALID_TINTS.has(obj.dockTint as DockTintPreset)
      ? (obj.dockTint as DockTintPreset)
      : fallbackSettings.dockTint,
    customTintHex: sanitizeHexColor(obj.customTintHex, fallbackSettings.customTintHex),
    borderStyle: VALID_BORDERS.has(obj.borderStyle as DockBorderStyle)
      ? (obj.borderStyle as DockBorderStyle)
      : fallbackSettings.borderStyle,
    shadowIntensity: VALID_SHADOWS.has(obj.shadowIntensity as DockShadowIntensity)
      ? (obj.shadowIntensity as DockShadowIntensity)
      : fallbackSettings.shadowIntensity,
    showIconBackgrounds:
      typeof obj.showIconBackgrounds === 'boolean'
        ? obj.showIconBackgrounds
        : fallbackSettings.showIconBackgrounds,
    indicatorStyle: VALID_INDICATOR_STYLES.has(obj.indicatorStyle as IndicatorStyle)
      ? (obj.indicatorStyle as IndicatorStyle)
      : fallbackSettings.indicatorStyle,
    indicatorColor: VALID_INDICATOR_COLORS.has(obj.indicatorColor as IndicatorColorPreset)
      ? (obj.indicatorColor as IndicatorColorPreset)
      : fallbackSettings.indicatorColor,
  };

  return {
    recovered: warnings.length > 0,
    warnings,
    settings,
  };
}

export function serializeSettingsJson(settings: DockSettings): string {
  return JSON.stringify(
    {
      ...settings,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      pinnedItems: normalizeOrder(settings.pinnedItems),
    },
    null,
    2,
  );
}

export interface PhysicalMonitorBounds {
  id: string;
  isPrimary: boolean;
  workLeftPx: number;
  workTopPx: number;
  workWidthPx: number;
  workHeightPx: number;
  dpiScale: number;
}

export interface DockPhysicalPosition {
  monitorId: string;
  xPx: number;
  yPx: number;
  usedFallbackToPrimary: boolean;
}

/**
 * Pure multi-monitor placement calculation matching Windows SetWindowPos physical coordinates.
 * Handles negative virtual-desktop coordinates (left monitor) and mixed DPI scaling,
 * and falls back safely to the primary monitor if the requested monitor is disconnected.
 */
export function resolveMonitorPlacement(
  monitors: PhysicalMonitorBounds[],
  requestedMonitorId: string,
  placement: DockPlacement,
  dockWidthDip: number,
  dockHeightDip: number,
  edgeMarginDip = 8,
): DockPhysicalPosition {
  const requested = monitors.find((m) => m.id === requestedMonitorId);
  const primary = monitors.find((m) => m.isPrimary) ?? monitors[0];
  const target = requested ?? primary;
  const usedFallbackToPrimary = !requested && Boolean(primary);

  const scale = target.dpiScale > 0 ? target.dpiScale : 1;
  const dockWidthPx = Math.round(dockWidthDip * scale);
  const dockHeightPx = Math.round(dockHeightDip * scale);
  const marginPx = Math.round(edgeMarginDip * scale);

  let xPx = target.workLeftPx + Math.round((target.workWidthPx - dockWidthPx) / 2);
  let yPx = target.workTopPx + target.workHeightPx - dockHeightPx - marginPx;

  if (placement === 'Top') {
    yPx = target.workTopPx + marginPx;
  } else if (placement === 'Left') {
    xPx = target.workLeftPx + marginPx;
    yPx = target.workTopPx + Math.round((target.workHeightPx - dockHeightPx) / 2);
  } else if (placement === 'Right') {
    xPx = target.workLeftPx + target.workWidthPx - dockWidthPx - marginPx;
    yPx = target.workTopPx + Math.round((target.workHeightPx - dockHeightPx) / 2);
  }

  return {
    monitorId: target.id,
    xPx,
    yPx,
    usedFallbackToPrimary,
  };
}

export interface MultiMonitorPreviewSlot {
  monitorId: string;
  connected: boolean;
  isPrimary: boolean;
  hasDock: boolean;
  usedFallbackToPrimary: boolean;
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
  dockPosition: DockPhysicalPosition | null;
  dockWidthPx: number;
  dockHeightPx: number;
}

export interface MultiMonitorPreviewLayout {
  virtualMinX: number;
  virtualMaxX: number;
  virtualWidthPx: number;
  virtualHeightPx: number;
  activeDockCount: number;
  fallbackTriggered: boolean;
  effectiveMonitorIds: string[];
  slots: MultiMonitorPreviewSlot[];
}

/**
 * Computes proportional virtual-desktop layout and per-monitor physical SetWindowPos
 * coordinates across a multi-monitor setup, including simulated monitor disconnects.
 */
export function computeMultiMonitorPreviewLayout(
  allMonitors: PhysicalMonitorBounds[],
  settings: Pick<
    DockSettings,
    'monitorId' | 'showOnAllMonitors' | 'placement' | 'iconSize' | 'pinnedItems'
  >,
  disconnectedMonitorIds: string[] = [],
): MultiMonitorPreviewLayout {
  if (allMonitors.length === 0) {
    return {
      virtualMinX: 0,
      virtualMaxX: 0,
      virtualWidthPx: 1,
      virtualHeightPx: 1,
      activeDockCount: 0,
      fallbackTriggered: false,
      effectiveMonitorIds: [],
      slots: [],
    };
  }

  const disconnectedSet = new Set(disconnectedMonitorIds);
  const connectedMonitors = allMonitors.filter((m) => !disconnectedSet.has(m.id));
  const activePool = connectedMonitors.length > 0 ? connectedMonitors : [allMonitors[0]];

  const virtualMinX = Math.min(...allMonitors.map((m) => m.workLeftPx));
  const virtualMaxX = Math.max(...allMonitors.map((m) => m.workLeftPx + m.workWidthPx));
  const virtualMinY = Math.min(...allMonitors.map((m) => m.workTopPx));
  const virtualMaxY = Math.max(...allMonitors.map((m) => m.workTopPx + m.workHeightPx));

  const virtualWidthPx = Math.max(1, virtualMaxX - virtualMinX);
  const virtualHeightPx = Math.max(1, virtualMaxY - virtualMinY);

  const itemCount = Math.max(1, settings.pinnedItems.length);
  const isHorizontal = settings.placement === 'Bottom' || settings.placement === 'Top';
  const dockLengthDip = itemCount * (settings.iconSize + 10) + 28;
  const dockThicknessDip = settings.iconSize + 24;
  const dockWidthDip = isHorizontal ? dockLengthDip : dockThicknessDip;
  const dockHeightDip = isHorizontal ? dockThicknessDip : dockLengthDip;

  const dockByMonitorId = new Map<string, DockPhysicalPosition>();
  let fallbackTriggered = false;

  if (settings.showOnAllMonitors) {
    for (const mon of activePool) {
      const pos = resolveMonitorPlacement(
        activePool,
        mon.id,
        settings.placement,
        dockWidthDip,
        dockHeightDip,
      );
      dockByMonitorId.set(mon.id, pos);
    }
  } else {
    const pos = resolveMonitorPlacement(
      activePool,
      settings.monitorId,
      settings.placement,
      dockWidthDip,
      dockHeightDip,
    );
    dockByMonitorId.set(pos.monitorId, pos);
    fallbackTriggered = pos.usedFallbackToPrimary;
  }

  const slots: MultiMonitorPreviewSlot[] = allMonitors.map((mon) => {
    const connected = !disconnectedSet.has(mon.id);
    const dockPosition = connected ? (dockByMonitorId.get(mon.id) ?? null) : null;
    const scale = mon.dpiScale > 0 ? mon.dpiScale : 1;

    return {
      monitorId: mon.id,
      connected,
      isPrimary: mon.isPrimary,
      hasDock: Boolean(dockPosition),
      usedFallbackToPrimary: Boolean(dockPosition?.usedFallbackToPrimary),
      leftPct: Number((((mon.workLeftPx - virtualMinX) / virtualWidthPx) * 100).toFixed(3)),
      topPct: Number((((mon.workTopPx - virtualMinY) / virtualHeightPx) * 100).toFixed(3)),
      widthPct: Number(((mon.workWidthPx / virtualWidthPx) * 100).toFixed(3)),
      heightPct: Number(((mon.workHeightPx / virtualHeightPx) * 100).toFixed(3)),
      dockPosition,
      dockWidthPx: Math.round(dockWidthDip * scale),
      dockHeightPx: Math.round(dockHeightDip * scale),
    };
  });

  const effectiveMonitorIds = slots.filter((s) => s.hasDock).map((s) => s.monitorId);

  return {
    virtualMinX,
    virtualMaxX,
    virtualWidthPx,
    virtualHeightPx,
    activeDockCount: effectiveMonitorIds.length,
    fallbackTriggered,
    effectiveMonitorIds,
    slots,
  };
}

