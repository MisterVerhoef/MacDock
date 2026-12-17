export type DockItemKind = 'Win32Exe' | 'Shortcut' | 'PackagedApp';

export type DockPlacement = 'Bottom' | 'Top' | 'Left' | 'Right';

export type ThemePreference = 'dark' | 'light' | 'system';

export type WallpaperId =
  | 'sonoma-horizon'
  | 'bloom-slate'
  | 'noordzee-mist'
  | 'obsidian-ridge'
  | 'liquid-wave';

export type DockGlassMaterial = 'frosted' | 'liquid-glass' | 'solid';

export type DockTintPreset = 'auto' | 'obsidian' | 'ocean' | 'emerald' | 'plum' | 'warm' | 'custom';

export type DockBorderStyle = 'none' | 'subtle' | 'crisp' | 'accent';

export type DockShadowIntensity = 'none' | 'soft' | 'deep';

export type IndicatorStyle = 'dot' | 'pill' | 'glow';

export type IndicatorColorPreset = 'auto' | 'sky' | 'emerald' | 'amber' | 'rose';

export type DockStylePresetId =
  | 'liquid-glass'
  | 'midnight-glass'
  | 'macos-glass'
  | 'minimal-flat'
  | 'floating-pill'
  | 'studio-matte';

export type AppIconId =
  | 'explorer'
  | 'edge'
  | 'vscode'
  | 'terminal'
  | 'notes'
  | 'calculator'
  | 'spotify'
  | 'outlook'
  | 'discord'
  | 'blender'
  | 'figma'
  | 'steam'
  | 'slack'
  | 'photoshop'
  | 'settings'
  | 'winui'
  | 'trash'
  | 'generic-exe'
  | 'generic-lnk'
  | 'folder'
  | 'document';

export interface DockItem {
  id: string;
  displayName: string;
  targetPath: string;
  sourcePath?: string;
  arguments?: string;
  workingDirectory?: string;
  iconId: AppIconId;
  kind: DockItemKind;
  order: number;
  broken?: boolean;
}

export interface DockSettings {
  schemaVersion: number;
  pinnedItems: DockItem[];
  placement: DockPlacement;
  monitorId: 'monitor-1' | 'monitor-2' | 'monitor-3';
  showOnAllMonitors: boolean;
  autoHide: boolean;
  autoHideDelayMs: number;
  autoHideDurationMs: number;
  iconSize: number;
  magnification: boolean;
  magnificationBoost: number;
  opacity: number;
  blurEnabled: boolean;
  showRunningIndicators: boolean;
  separateRunningSection: boolean;
  alwaysShowLabels: boolean;
  reducedMotion: boolean;
  theme: ThemePreference;
  wallpaper: WallpaperId;
  showWindowsTaskbar: boolean;
  appBarReserveSpace: boolean;
  startWithWindows: boolean;
  // Granular Dock appearance controls
  glassMaterial: DockGlassMaterial;
  cornerRadius: number;
  edgeOffset: number;
  iconSpacing: number;
  dockPadding: number;
  dockTint: DockTintPreset;
  customTintHex: string;
  borderStyle: DockBorderStyle;
  shadowIntensity: DockShadowIntensity;
  showIconBackgrounds: boolean;
  indicatorStyle: IndicatorStyle;
  indicatorColor: IndicatorColorPreset;
}

export interface ExplorerEntry {
  id: string;
  name: string;
  folder: 'Desktop' | 'Programs' | 'Downloads' | 'StartMenu';
  fullPath: string;
  extension: string;
  isDirectory: boolean;
  sizeLabel: string;
  modifiedLabel: string;
  iconId: AppIconId;
  resolvedTargetPath?: string;
  arguments?: string;
  workingDirectory?: string;
  displayName?: string;
  broken?: boolean;
}

export interface DropCandidate {
  fileName: string;
  sourcePath: string;
  resolvedTargetPath?: string;
  arguments?: string;
  workingDirectory?: string;
  displayName?: string;
  iconId?: AppIconId;
  isDirectory?: boolean;
  broken?: boolean;
}

export interface RejectedDrop {
  fileName: string;
  reason: string;
}

export interface DropBatchResult {
  added: DockItem[];
  duplicates: string[];
  rejected: RejectedDrop[];
  nextItems: DockItem[];
}

export interface RecoveryReport {
  recovered: boolean;
  warnings: string[];
  settings: DockSettings;
}

export type DesktopWindowKind =
  | 'explorer'
  | 'settings'
  | 'winui-code'
  | 'terminal'
  | 'notes'
  | 'calculator'
  | 'browser'
  | 'editor'
  | 'app-generic';

export interface DesktopWindowInstance {
  id: string;
  appIdentity: string;
  dockItemId?: string;
  title: string;
  iconId: AppIconId;
  kind: DesktopWindowKind;
  x: number;
  y: number;
  width: number;
  height: number;
  minimized: boolean;
  zIndex: number;
  targetPath: string;
}

export interface ToastNotice {
  id: string;
  tone: 'info' | 'success' | 'warning' | 'error';
  title: string;
  detail?: string;
  undoLabel?: string;
  onUndo?: () => void;
}
