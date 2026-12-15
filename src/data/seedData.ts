import type { DockItem, DockSettings, ExplorerEntry, WallpaperId } from '../core/types';

export const DEFAULT_PINNED_ITEMS: DockItem[] = [
  {
    id: 'pin-explorer',
    displayName: 'Verkenner',
    targetPath: 'C:\\Windows\\explorer.exe',
    sourcePath: 'C:\\Windows\\explorer.exe',
    workingDirectory: 'C:\\Windows',
    iconId: 'explorer',
    kind: 'Win32Exe',
    order: 0,
  },
  {
    id: 'pin-edge',
    displayName: 'Microsoft Edge',
    targetPath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    sourcePath: 'C:\\ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\Microsoft Edge.lnk',
    workingDirectory: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application',
    iconId: 'edge',
    kind: 'Shortcut',
    order: 1,
  },
  {
    id: 'pin-vscode',
    displayName: 'VS Code',
    targetPath: 'C:\\Users\\Gebruiker\\AppData\\Local\\Programs\\Microsoft VS Code\\Code.exe',
    sourcePath: 'C:\\Users\\Gebruiker\\AppData\\Roaming\\Microsoft\\Windows\\Start Menu\\Programs\\Visual Studio Code\\Visual Studio Code.lnk',
    workingDirectory: 'C:\\Users\\Gebruiker\\AppData\\Local\\Programs\\Microsoft VS Code',
    iconId: 'vscode',
    kind: 'Shortcut',
    order: 2,
  },
  {
    id: 'pin-terminal',
    displayName: 'Windows Terminal',
    targetPath: 'C:\\Users\\Gebruiker\\AppData\\Local\\Microsoft\\WindowsApps\\wt.exe',
    sourcePath: 'C:\\Users\\Gebruiker\\AppData\\Local\\Microsoft\\WindowsApps\\wt.exe',
    workingDirectory: 'C:\\Users\\Gebruiker',
    iconId: 'terminal',
    kind: 'PackagedApp',
    order: 3,
  },
  {
    id: 'pin-notes',
    displayName: 'Notities',
    targetPath: 'C:\\Windows\\System32\\notepad.exe',
    sourcePath: 'C:\\Windows\\System32\\notepad.exe',
    workingDirectory: 'C:\\Users\\Gebruiker\\Documents',
    iconId: 'notes',
    kind: 'Win32Exe',
    order: 4,
  },
  {
    id: 'pin-calculator',
    displayName: 'Rekenmachine',
    targetPath: 'C:\\Windows\\System32\\calc.exe',
    sourcePath: 'C:\\Windows\\System32\\calc.exe',
    workingDirectory: 'C:\\Windows\\System32',
    iconId: 'calculator',
    kind: 'PackagedApp',
    order: 5,
  },
  {
    id: 'pin-spotify',
    displayName: 'Spotify',
    targetPath: 'C:\\Users\\Gebruiker\\AppData\\Roaming\\Spotify\\Spotify.exe',
    sourcePath: 'C:\\Users\\Gebruiker\\Desktop\\Spotify.lnk',
    workingDirectory: 'C:\\Users\\Gebruiker\\AppData\\Roaming\\Spotify',
    iconId: 'spotify',
    kind: 'Shortcut',
    order: 6,
  },
  {
    id: 'pin-winui',
    displayName: 'WinUI 3 Project',
    targetPath: 'C:\\Dev\\MacDock\\MacDock.sln',
    sourcePath: 'C:\\Dev\\MacDock\\MacDock.exe',
    workingDirectory: 'C:\\Dev\\MacDock',
    iconId: 'winui',
    kind: 'Win32Exe',
    order: 7,
  },
];

export const DEFAULT_SETTINGS: DockSettings = {
  schemaVersion: 1,
  pinnedItems: DEFAULT_PINNED_ITEMS,
  placement: 'Bottom',
  monitorId: 'monitor-2',
  showOnAllMonitors: false,
  autoHide: false,
  autoHideDelayMs: 220,
  autoHideDurationMs: 320,
  iconSize: 52,
  magnification: true,
  magnificationBoost: 0.42,
  opacity: 0.72,
  blurEnabled: true,
  showRunningIndicators: true,
  separateRunningSection: true,
  alwaysShowLabels: false,
  reducedMotion: false,
  theme: 'dark',
  wallpaper: 'sonoma-horizon',
  showWindowsTaskbar: false,
  appBarReserveSpace: true,
  startWithWindows: true,
  glassMaterial: 'frosted',
  cornerRadius: 22,
  edgeOffset: 12,
  iconSpacing: 6,
  dockPadding: 10,
  dockTint: 'auto',
  customTintHex: '#141924',
  borderStyle: 'subtle',
  shadowIntensity: 'soft',
  showIconBackgrounds: false,
  indicatorStyle: 'dot',
  indicatorColor: 'auto',
};

export interface DockStylePreset {
  id:
    | 'liquid-glass'
    | 'midnight-glass'
    | 'macos-glass'
    | 'minimal-flat'
    | 'floating-pill'
    | 'studio-matte';
  label: string;
  subtitle: string;
  patch: Partial<DockSettings>;
}

export const DOCK_STYLE_PRESETS: DockStylePreset[] = [
  {
    id: 'liquid-glass',
    label: 'Liquid Glass',
    subtitle: 'Helder optisch glas met lichtbreking en iriserende rand',
    patch: {
      glassMaterial: 'liquid-glass',
      cornerRadius: 26,
      edgeOffset: 16,
      iconSpacing: 8,
      dockPadding: 11,
      opacity: 0.44,
      blurEnabled: true,
      dockTint: 'auto',
      borderStyle: 'crisp',
      shadowIntensity: 'soft',
      showIconBackgrounds: false,
      indicatorStyle: 'glow',
      indicatorColor: 'sky',
    },
  },
  {
    id: 'macos-glass',
    label: 'macOS Matglas',
    subtitle: 'Klassiek matglas met zachte ronding',
    patch: {
      glassMaterial: 'frosted',
      cornerRadius: 22,
      edgeOffset: 12,
      iconSpacing: 6,
      dockPadding: 10,
      opacity: 0.72,
      blurEnabled: true,
      dockTint: 'auto',
      borderStyle: 'subtle',
      shadowIntensity: 'soft',
      showIconBackgrounds: false,
      indicatorStyle: 'dot',
      indicatorColor: 'auto',
    },
  },
  {
    id: 'floating-pill',
    label: 'Zwevende Pil',
    subtitle: 'Ronde capsule hoog boven de schermrand',
    patch: {
      glassMaterial: 'frosted',
      cornerRadius: 30,
      edgeOffset: 20,
      iconSpacing: 10,
      dockPadding: 12,
      opacity: 0.66,
      blurEnabled: true,
      dockTint: 'ocean',
      borderStyle: 'crisp',
      shadowIntensity: 'deep',
      showIconBackgrounds: true,
      indicatorStyle: 'pill',
      indicatorColor: 'sky',
    },
  },
  {
    id: 'minimal-flat',
    label: 'Strak & Compact',
    subtitle: 'Hoekig, compact en direct langs de rand',
    patch: {
      glassMaterial: 'solid',
      cornerRadius: 10,
      edgeOffset: 4,
      iconSpacing: 4,
      dockPadding: 6,
      opacity: 0.88,
      blurEnabled: false,
      dockTint: 'obsidian',
      borderStyle: 'crisp',
      shadowIntensity: 'none',
      showIconBackgrounds: false,
      indicatorStyle: 'pill',
      indicatorColor: 'auto',
    },
  },
  {
    id: 'studio-matte',
    label: 'Matte Studio',
    subtitle: 'Rustige hoge dekking met accentrand',
    patch: {
      glassMaterial: 'solid',
      cornerRadius: 16,
      edgeOffset: 14,
      iconSpacing: 8,
      dockPadding: 10,
      opacity: 0.94,
      blurEnabled: false,
      dockTint: 'obsidian',
      borderStyle: 'accent',
      shadowIntensity: 'deep',
      showIconBackgrounds: true,
      indicatorStyle: 'glow',
      indicatorColor: 'emerald',
    },
  },
  {
    id: 'midnight-glass',
    label: 'Middernacht Glas',
    subtitle: 'Diep oceaan Liquid Glass met gloed',
    patch: {
      glassMaterial: 'liquid-glass',
      cornerRadius: 24,
      edgeOffset: 14,
      iconSpacing: 8,
      dockPadding: 10,
      opacity: 0.56,
      blurEnabled: true,
      dockTint: 'ocean',
      borderStyle: 'accent',
      shadowIntensity: 'deep',
      showIconBackgrounds: true,
      indicatorStyle: 'glow',
      indicatorColor: 'sky',
    },
  },
];

export const DOCK_TINT_SWATCHES: Array<{
  id: DockSettings['dockTint'];
  label: string;
  darkHex: string;
  lightHex: string;
}> = [
  { id: 'auto', label: 'Standaard', darkHex: '#0f172a', lightHex: '#ffffff' },
  { id: 'obsidian', label: 'Obsidiaan', darkHex: '#090d16', lightHex: '#e2e8f0' },
  { id: 'ocean', label: 'Oceaan', darkHex: '#0f294a', lightHex: '#dbeafe' },
  { id: 'emerald', label: 'Smaragd', darkHex: '#0c2f2d', lightHex: '#d1fae5' },
  { id: 'plum', label: 'Nachtpaars', darkHex: '#28173c', lightHex: '#ede9fe' },
  { id: 'warm', label: 'Brons', darkHex: '#2d1f14', lightHex: '#fef3c7' },
];

export const INDICATOR_COLOR_SWATCHES: Array<{
  id: DockSettings['indicatorColor'];
  label: string;
  darkHex: string;
  lightHex: string;
}> = [
  { id: 'auto', label: 'Thema', darkHex: '#f8fafc', lightHex: '#0f172a' },
  { id: 'sky', label: 'Blauw', darkHex: '#38bdf8', lightHex: '#0284c7' },
  { id: 'emerald', label: 'Groen', darkHex: '#34d399', lightHex: '#059669' },
  { id: 'amber', label: 'Amber', darkHex: '#fbbf24', lightHex: '#d97706' },
  { id: 'rose', label: 'Koraal', darkHex: '#fb7185', lightHex: '#e11d48' },
];

export const EXPLORER_ENTRIES: ExplorerEntry[] = [
  // Desktop
  {
    id: 'exp-discord',
    name: 'Discord.lnk',
    displayName: 'Discord',
    folder: 'Desktop',
    fullPath: 'C:\\Users\\Gebruiker\\Desktop\\Discord.lnk',
    resolvedTargetPath: 'C:\\Users\\Gebruiker\\AppData\\Local\\Discord\\Update.exe',
    arguments: '--processStart Discord.exe',
    workingDirectory: 'C:\\Users\\Gebruiker\\AppData\\Local\\Discord',
    extension: '.lnk',
    isDirectory: false,
    sizeLabel: '2 KB',
    modifiedLabel: '12 dec 2026',
    iconId: 'discord',
  },
  {
    id: 'exp-blender',
    name: 'Blender 4.3.lnk',
    displayName: 'Blender',
    folder: 'Desktop',
    fullPath: 'C:\\Users\\Gebruiker\\Desktop\\Blender 4.3.lnk',
    resolvedTargetPath: 'C:\\Program Files\\Blender Foundation\\Blender 4.3\\blender.exe',
    workingDirectory: 'C:\\Program Files\\Blender Foundation\\Blender 4.3',
    extension: '.lnk',
    isDirectory: false,
    sizeLabel: '3 KB',
    modifiedLabel: '10 dec 2026',
    iconId: 'blender',
  },
  {
    id: 'exp-figma',
    name: 'Figma.exe',
    displayName: 'Figma',
    folder: 'Desktop',
    fullPath: 'C:\\Users\\Gebruiker\\AppData\\Local\\Figma\\Figma.exe',
    resolvedTargetPath: 'C:\\Users\\Gebruiker\\AppData\\Local\\Figma\\Figma.exe',
    workingDirectory: 'C:\\Users\\Gebruiker\\AppData\\Local\\Figma',
    extension: '.exe',
    isDirectory: false,
    sizeLabel: '142 MB',
    modifiedLabel: '08 dec 2026',
    iconId: 'figma',
  },
  {
    id: 'exp-vscode-dup',
    name: 'Visual Studio Code.lnk',
    displayName: 'VS Code',
    folder: 'Desktop',
    fullPath: 'C:\\Users\\Gebruiker\\Desktop\\Visual Studio Code.lnk',
    resolvedTargetPath: '%LocalAppData%\\Programs\\Microsoft VS Code\\Code.exe',
    workingDirectory: '%LocalAppData%\\Programs\\Microsoft VS Code',
    extension: '.lnk',
    isDirectory: false,
    sizeLabel: '2 KB',
    modifiedLabel: '05 dec 2026',
    iconId: 'vscode',
  },
  {
    id: 'exp-pdf',
    name: 'Handleiding-MacDock.pdf',
    folder: 'Desktop',
    fullPath: 'C:\\Users\\Gebruiker\\Desktop\\Handleiding-MacDock.pdf',
    extension: '.pdf',
    isDirectory: false,
    sizeLabel: '1,8 MB',
    modifiedLabel: '11 dec 2026',
    iconId: 'document',
  },
  {
    id: 'exp-folder',
    name: 'Projectdocumenten',
    folder: 'Desktop',
    fullPath: 'C:\\Users\\Gebruiker\\Desktop\\Projectdocumenten',
    extension: '',
    isDirectory: true,
    sizeLabel: 'Map',
    modifiedLabel: '09 dec 2026',
    iconId: 'folder',
  },
  // Programs
  {
    id: 'exp-outlook',
    name: 'OUTLOOK.EXE',
    displayName: 'Outlook',
    folder: 'Programs',
    fullPath: 'C:\\Program Files\\Microsoft Office\\root\\Office16\\OUTLOOK.EXE',
    resolvedTargetPath: 'C:\\Program Files\\Microsoft Office\\root\\Office16\\OUTLOOK.EXE',
    workingDirectory: 'C:\\Program Files\\Microsoft Office\\root\\Office16',
    extension: '.exe',
    isDirectory: false,
    sizeLabel: '44 MB',
    modifiedLabel: '01 dec 2026',
    iconId: 'outlook',
  },
  {
    id: 'exp-slack',
    name: 'Slack.appref-ms',
    displayName: 'Slack',
    folder: 'Programs',
    fullPath: 'C:\\Users\\Gebruiker\\AppData\\Local\\slack\\Slack.appref-ms',
    resolvedTargetPath: 'shell:AppsFolder\\com.squirrel.slack.Slack',
    extension: '.appref-ms',
    isDirectory: false,
    sizeLabel: '1 KB',
    modifiedLabel: '03 dec 2026',
    iconId: 'slack',
  },
  {
    id: 'exp-steam',
    name: 'steam.exe',
    displayName: 'Steam',
    folder: 'Programs',
    fullPath: 'C:\\Program Files (x86)\\Steam\\steam.exe',
    resolvedTargetPath: 'C:\\Program Files (x86)\\Steam\\steam.exe',
    workingDirectory: 'C:\\Program Files (x86)\\Steam',
    extension: '.exe',
    isDirectory: false,
    sizeLabel: '4,2 MB',
    modifiedLabel: '29 nov 2026',
    iconId: 'steam',
  },
  {
    id: 'exp-photoshop',
    name: 'Photoshop.exe',
    displayName: 'Adobe Photoshop',
    folder: 'Programs',
    fullPath: 'C:\\Program Files\\Adobe\\Adobe Photoshop 2026\\Photoshop.exe',
    resolvedTargetPath: 'C:\\Program Files\\Adobe\\Adobe Photoshop 2026\\Photoshop.exe',
    workingDirectory: 'C:\\Program Files\\Adobe\\Adobe Photoshop 2026',
    extension: '.exe',
    isDirectory: false,
    sizeLabel: '286 MB',
    modifiedLabel: '20 nov 2026',
    iconId: 'photoshop',
  },
  // Downloads
  {
    id: 'exp-broken',
    name: 'Oude-Snelkoppeling.lnk',
    displayName: 'Verbroken App',
    folder: 'Downloads',
    fullPath: 'C:\\Users\\Gebruiker\\Downloads\\Oude-Snelkoppeling.lnk',
    resolvedTargetPath: 'D:\\VerwijderdeSchijf\\OldTool\\tool.exe',
    extension: '.lnk',
    isDirectory: false,
    sizeLabel: '1 KB',
    modifiedLabel: '14 okt 2026',
    iconId: 'generic-lnk',
    broken: true,
  },
  {
    id: 'exp-notes-txt',
    name: 'notities-backup.txt',
    folder: 'Downloads',
    fullPath: 'C:\\Users\\Gebruiker\\Downloads\\notities-backup.txt',
    extension: '.txt',
    isDirectory: false,
    sizeLabel: '12 KB',
    modifiedLabel: '12 dec 2026',
    iconId: 'document',
  },
  // StartMenu
  {
    id: 'exp-edge-work',
    name: 'Edge (Werkprofiel).lnk',
    displayName: 'Edge Werk',
    folder: 'StartMenu',
    fullPath: 'C:\\Users\\Gebruiker\\AppData\\Roaming\\Microsoft\\Windows\\Start Menu\\Programs\\Edge Werk.lnk',
    resolvedTargetPath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    arguments: '--profile-directory="Profile 2"',
    workingDirectory: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application',
    extension: '.lnk',
    isDirectory: false,
    sizeLabel: '2 KB',
    modifiedLabel: '07 dec 2026',
    iconId: 'edge',
  },
];

export interface MonitorProfile {
  id: 'monitor-1' | 'monitor-2' | 'monitor-3';
  shortLabel: string;
  name: string;
  positionLabel: string;
  resolution: string;
  dpiScale: string;
  virtualOrigin: string;
  deviceName: string;
  primary: boolean;
  workLeftPx: number;
  workTopPx: number;
  widthPx: number;
  heightPx: number;
  workHeightPx: number;
  dpiScaleFactor: number;
}

export const MONITOR_PROFILES: MonitorProfile[] = [
  {
    id: 'monitor-1',
    shortLabel: 'M1',
    name: 'Beeldscherm 1 (Links)',
    positionLabel: 'Links',
    resolution: '2560 × 1440',
    dpiScale: '100% DPI',
    virtualOrigin: 'X: -2560',
    deviceName: '\\\\.\\DISPLAY1',
    primary: false,
    workLeftPx: -2560,
    workTopPx: 360,
    widthPx: 2560,
    heightPx: 1440,
    workHeightPx: 1392,
    dpiScaleFactor: 1.0,
  },
  {
    id: 'monitor-2',
    shortLabel: 'M2',
    name: 'Beeldscherm 2 (Midden · Primair)',
    positionLabel: 'Midden',
    resolution: '3840 × 2160',
    dpiScale: '150% DPI',
    virtualOrigin: 'X: 0',
    deviceName: '\\\\.\\DISPLAY2',
    primary: true,
    workLeftPx: 0,
    workTopPx: 0,
    widthPx: 3840,
    heightPx: 2160,
    workHeightPx: 2088,
    dpiScaleFactor: 1.5,
  },
  {
    id: 'monitor-3',
    shortLabel: 'M3',
    name: 'Beeldscherm 3 (Rechts)',
    positionLabel: 'Rechts',
    resolution: '1920 × 1080',
    dpiScale: '125% DPI',
    virtualOrigin: 'X: +3840',
    deviceName: '\\\\.\\DISPLAY3',
    primary: false,
    workLeftPx: 3840,
    workTopPx: 540,
    widthPx: 1920,
    heightPx: 1080,
    workHeightPx: 1020,
    dpiScaleFactor: 1.25,
  },
];

export const WALLPAPERS: Record<
  WallpaperId,
  {
    label: string;
    subtitle: string;
    darkGradient: string;
    lightGradient: string;
    accentOrbA: string;
    accentOrbB: string;
  }
> = {
  'sonoma-horizon': {
    label: 'Sonoma Horizon',
    subtitle: 'Diepe kusttinten met warme avondgloed',
    darkGradient:
      'radial-gradient(120% 90% at 15% 10%, #1e3a5f 0%, #0f172a 48%, #1e1b2e 82%, #0c1220 100%)',
    lightGradient:
      'radial-gradient(120% 90% at 18% 12%, #dbeafe 0%, #e0f2fe 40%, #fef3c7 78%, #f1f5f9 100%)',
    accentOrbA: 'rgba(56, 189, 248, 0.24)',
    accentOrbB: 'rgba(245, 158, 11, 0.16)',
  },
  'bloom-slate': {
    label: 'Windows Bloom Slate',
    subtitle: 'Heldere lagen geïnspireerd op Windows 11',
    darkGradient:
      'radial-gradient(110% 85% at 65% 22%, #1d4ed8 0%, #0f294a 45%, #091326 100%)',
    lightGradient:
      'radial-gradient(110% 85% at 65% 22%, #bfdbfe 0%, #e0e7ff 48%, #f8fafc 100%)',
    accentOrbA: 'rgba(59, 130, 246, 0.28)',
    accentOrbB: 'rgba(14, 165, 233, 0.20)',
  },
  'noordzee-mist': {
    label: 'Noordzee Mist',
    subtitle: 'Rustige grijze en zeegroene atmosfeer',
    darkGradient:
      'radial-gradient(120% 90% at 25% 20%, #134e4a 0%, #0f172a 54%, #090d16 100%)',
    lightGradient:
      'radial-gradient(120% 90% at 25% 20%, #ccfbf1 0%, #e2e8f0 52%, #f8fafc 100%)',
    accentOrbA: 'rgba(20, 184, 166, 0.22)',
    accentOrbB: 'rgba(100, 116, 139, 0.20)',
  },
  'obsidian-ridge': {
    label: 'Obsidian Ridge',
    subtitle: 'Strak studio-antraciet voor maximale focus',
    darkGradient:
      'radial-gradient(110% 90% at 50% 15%, #27272a 0%, #111318 55%, #07080b 100%)',
    lightGradient:
      'radial-gradient(110% 90% at 50% 15%, #e4e4e7 0%, #f4f4f5 55%, #ffffff 100%)',
    accentOrbA: 'rgba(148, 163, 184, 0.16)',
    accentOrbB: 'rgba(71, 85, 105, 0.14)',
  },
  'liquid-wave': {
    label: 'Liquid Wave',
    subtitle: 'Helder azuurblauw en parelglans voor Liquid Glass',
    darkGradient:
      'radial-gradient(125% 95% at 18% 22%, #60a5fa 0%, #1d4ed8 38%, #0f172a 78%, #1e3a8a 100%)',
    lightGradient:
      'radial-gradient(125% 95% at 15% 24%, #fef9c3 0%, #bae6fd 34%, #60a5fa 68%, #1d4ed8 100%)',
    accentOrbA: 'rgba(125, 211, 252, 0.42)',
    accentOrbB: 'rgba(59, 130, 246, 0.36)',
  },
};
