import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyExternalDropBatch,
  buildQuickPlacementPatch,
  calculateMagnificationScale,
  computeCanonicalIdentity,
  computeMultiMonitorPreviewLayout,
  moveDockItemByStep,
  normalizeWindowsPath,
  parseAndRecoverSettings,
  removeDockItem,
  reorderDockItems,
  resolveAutoHideTransition,
  resolveDockSurfaceRgba,
  resolveIndicatorHex,
  resolveMonitorPlacement,
  sanitizeHexColor,
  serializeSettingsJson,
  validateDropCandidate,
} from './dockEngine';
import type { DockItem, DockSettings } from './types';

const sampleItems: DockItem[] = [
  {
    id: 'a',
    displayName: 'Verkenner',
    targetPath: 'C:\\Windows\\explorer.exe',
    iconId: 'explorer',
    kind: 'Win32Exe',
    order: 0,
  },
  {
    id: 'b',
    displayName: 'VS Code',
    targetPath: 'C:\\Users\\Gebruiker\\AppData\\Local\\Programs\\Microsoft VS Code\\Code.exe',
    iconId: 'vscode',
    kind: 'Win32Exe',
    order: 1,
  },
  {
    id: 'c',
    displayName: 'Terminal',
    targetPath: 'C:\\Users\\Gebruiker\\AppData\\Local\\Microsoft\\WindowsApps\\wt.exe',
    iconId: 'terminal',
    kind: 'Win32Exe',
    order: 2,
  },
];

const fallbackSettings: DockSettings = {
  schemaVersion: 1,
  pinnedItems: sampleItems,
  placement: 'Bottom',
  monitorId: 'monitor-2',
  showOnAllMonitors: false,
  autoHide: false,
  autoHideDelayMs: 250,
  autoHideDurationMs: 320,
  iconSize: 54,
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

test('normalizeWindowsPath expands env vars, normalizes slashes, and ignores case', () => {
  assert.equal(
    normalizeWindowsPath('"%SystemRoot%/Explorer.EXE"'),
    'c:\\windows\\explorer.exe',
  );
  assert.equal(
    normalizeWindowsPath('%LocalAppData%\\Programs\\Microsoft VS Code\\Code.exe'),
    'c:\\users\\gebruiker\\appdata\\local\\programs\\microsoft vs code\\code.exe',
  );
});

test('computeCanonicalIdentity distinguishes meaningful launch arguments', () => {
  const idA = computeCanonicalIdentity('C:\\Program Files\\App\\app.exe', '--profile Work');
  const idB = computeCanonicalIdentity('c:/program files/app/app.exe', '  --profile   work ');
  const idC = computeCanonicalIdentity('C:\\Program Files\\App\\app.exe', '--profile Personal');
  assert.equal(idA, idB);
  assert.notEqual(idA, idC);
});

test('validateDropCandidate accepts .exe/.lnk/.appref-ms and rejects folders and documents', () => {
  assert.equal(
    validateDropCandidate({ fileName: 'Discord.exe', sourcePath: 'C:\\Apps\\Discord.exe' }).valid,
    true,
  );
  assert.equal(
    validateDropCandidate({
      fileName: 'Blender.lnk',
      sourcePath: 'C:\\Desktop\\Blender.lnk',
      resolvedTargetPath: 'C:\\Program Files\\Blender\\blender.exe',
    }).valid,
    true,
  );
  assert.equal(
    validateDropCandidate({
      fileName: 'Documenten',
      sourcePath: 'C:\\Users\\Gebruiker\\Documents',
      isDirectory: true,
    }).valid,
    false,
  );
  assert.equal(
    validateDropCandidate({
      fileName: 'Handleiding.pdf',
      sourcePath: 'C:\\Users\\Gebruiker\\Downloads\\Handleiding.pdf',
    }).valid,
    false,
  );
});

test('applyExternalDropBatch preserves order, deduplicates existing and in-batch, and reports rejections', () => {
  let seq = 1;
  const result = applyExternalDropBatch(
    sampleItems,
    [
      {
        fileName: 'Code.lnk',
        sourcePath: 'C:\\Desktop\\Code.lnk',
        resolvedTargetPath: '%LocalAppData%\\Programs\\Microsoft VS Code\\code.exe',
        displayName: 'VS Code',
      },
      {
        fileName: 'Discord.exe',
        sourcePath: 'C:\\Users\\Gebruiker\\AppData\\Local\\Discord\\Discord.exe',
        displayName: 'Discord',
        iconId: 'discord',
      },
      {
        fileName: 'Discord Copy.lnk',
        sourcePath: 'C:\\Desktop\\Discord Copy.lnk',
        resolvedTargetPath: '%LocalAppData%\\Discord\\discord.exe',
        displayName: 'Discord',
      },
      {
        fileName: 'Rapport.pdf',
        sourcePath: 'C:\\Downloads\\Rapport.pdf',
      },
      {
        fileName: 'Figma.lnk',
        sourcePath: 'C:\\Desktop\\Figma.lnk',
        resolvedTargetPath: 'C:\\Users\\Gebruiker\\AppData\\Local\\Figma\\Figma.exe',
        displayName: 'Figma',
        iconId: 'figma',
      },
    ],
    1,
    () => `new-${seq++}`,
  );

  assert.equal(result.added.length, 2);
  assert.equal(result.duplicates.length, 2);
  assert.equal(result.rejected.length, 1);
  assert.deepEqual(
    result.nextItems.map((i) => i.displayName),
    ['Verkenner', 'Discord', 'Figma', 'VS Code', 'Terminal'],
  );
  assert.deepEqual(
    result.nextItems.map((i) => i.order),
    [0, 1, 2, 3, 4],
  );
});

test('reorderDockItems handles forward, backward, edge, and no-op moves cleanly', () => {
  const forward = reorderDockItems(sampleItems, 0, 2);
  assert.deepEqual(forward.map((i) => i.id), ['b', 'c', 'a']);
  assert.deepEqual(forward.map((i) => i.order), [0, 1, 2]);

  const backward = reorderDockItems(sampleItems, 2, 0);
  assert.deepEqual(backward.map((i) => i.id), ['c', 'a', 'b']);

  const noop = reorderDockItems(sampleItems, 1, 1);
  assert.deepEqual(noop.map((i) => i.id), ['a', 'b', 'c']);

  const stepped = moveDockItemByStep(sampleItems, 'b', -1);
  assert.deepEqual(stepped.map((i) => i.id), ['b', 'a', 'c']);

  const removed = removeDockItem(sampleItems, 'b');
  assert.deepEqual(removed.map((i) => i.id), ['a', 'c']);
  assert.deepEqual(removed.map((i) => i.order), [0, 1]);
});

test('calculateMagnificationScale returns smooth peak at 0 and 1 outside radius', () => {
  assert.equal(calculateMagnificationScale(0, 0.5, 140, true), 1.5);
  assert.equal(calculateMagnificationScale(140, 0.5, 140, true), 1);
  assert.equal(calculateMagnificationScale(200, 0.5, 140, true), 1);
  assert.equal(calculateMagnificationScale(0, 0.5, 140, false), 1);
  const mid = calculateMagnificationScale(70, 0.5, 140, true);
  assert.ok(mid > 1.2 && mid < 1.3);
});

test('parseAndRecoverSettings recovers from malformed JSON and strips invalid/duplicate items', () => {
  const corrupt = parseAndRecoverSettings('{ not valid json', fallbackSettings);
  assert.equal(corrupt.recovered, true);
  assert.equal(corrupt.settings.pinnedItems.length, 3);

  const partial = parseAndRecoverSettings(
    JSON.stringify({
      schemaVersion: 1,
      iconSize: 999,
      placement: 'Center',
      pinnedItems: [
        { id: '1', displayName: 'App A', targetPath: 'C:\\Apps\\a.exe' },
        { id: '2', displayName: 'App A Dup', targetPath: 'c:/apps/A.EXE' },
        { id: '3', displayName: '', targetPath: '' },
      ],
    }),
    fallbackSettings,
  );

  assert.equal(partial.recovered, true);
  assert.equal(partial.settings.iconSize, 72);
  assert.equal(partial.settings.placement, 'Bottom');
  assert.equal(partial.settings.pinnedItems.length, 1);

  const roundTrip = parseAndRecoverSettings(
    serializeSettingsJson(fallbackSettings),
    fallbackSettings,
  );
  assert.equal(roundTrip.recovered, false);
  assert.equal(roundTrip.settings.pinnedItems.length, 3);
});

test('resolveMonitorPlacement positions cleanly across 3 mixed-DPI monitors and falls back on disconnect', () => {
  const tripleSetup = [
    {
      id: 'monitor-1',
      isPrimary: false,
      workLeftPx: -2560,
      workTopPx: 0,
      workWidthPx: 2560,
      workHeightPx: 1400,
      dpiScale: 1.0,
    },
    {
      id: 'monitor-2',
      isPrimary: true,
      workLeftPx: 0,
      workTopPx: 0,
      workWidthPx: 3840,
      workHeightPx: 2100,
      dpiScale: 1.5,
    },
    {
      id: 'monitor-3',
      isPrimary: false,
      workLeftPx: 3840,
      workTopPx: 0,
      workWidthPx: 1920,
      workHeightPx: 1040,
      dpiScale: 1.25,
    },
  ];

  // Left monitor (negative X, 100% DPI)
  const leftPos = resolveMonitorPlacement(tripleSetup, 'monitor-1', 'Bottom', 500, 72, 8);
  assert.equal(leftPos.monitorId, 'monitor-1');
  assert.equal(leftPos.usedFallbackToPrimary, false);
  assert.equal(leftPos.xPx, -2560 + (2560 - 500) / 2);
  assert.equal(leftPos.yPx, 1400 - 72 - 8);

  // Right monitor (positive X offset, 125% DPI)
  const rightPos = resolveMonitorPlacement(tripleSetup, 'monitor-3', 'Right', 72, 480, 8);
  assert.equal(rightPos.monitorId, 'monitor-3');
  assert.equal(rightPos.xPx, 3840 + 1920 - Math.round(72 * 1.25) - Math.round(8 * 1.25));

  // Top placement centers horizontally near top work area margin
  const topPos = resolveMonitorPlacement(tripleSetup, 'monitor-1', 'Top', 500, 72, 12);
  assert.equal(topPos.monitorId, 'monitor-1');
  assert.equal(topPos.xPx, -2560 + (2560 - 500) / 2);
  assert.equal(topPos.yPx, 12);

  // Unplugged monitor-3 falls back cleanly to primary monitor-2
  const disconnected = resolveMonitorPlacement(
    tripleSetup.slice(0, 2),
    'monitor-3',
    'Bottom',
    500,
    72,
    8,
  );
  assert.equal(disconnected.monitorId, 'monitor-2');
  assert.equal(disconnected.usedFallbackToPrimary, true);
  assert.equal(disconnected.xPx, Math.round((3840 - 750) / 2));
});

test('computeMultiMonitorPreviewLayout handles 3 monitors, span-all, and disconnect fallback', () => {
  const monitors = [
    { id: 'monitor-1', isPrimary: false, workLeftPx: -2560, workTopPx: 360, workWidthPx: 2560, workHeightPx: 1440, dpiScale: 1.0 },
    { id: 'monitor-2', isPrimary: true, workLeftPx: 0, workTopPx: 0, workWidthPx: 3840, workHeightPx: 2160, dpiScale: 1.5 },
    { id: 'monitor-3', isPrimary: false, workLeftPx: 3840, workTopPx: 540, workWidthPx: 1920, workHeightPx: 1080, dpiScale: 1.25 },
  ];

  const allThree = computeMultiMonitorPreviewLayout(monitors, {
    monitorId: 'monitor-2',
    showOnAllMonitors: true,
    placement: 'Bottom',
    iconSize: 52,
    pinnedItems: sampleItems,
  });
  assert.equal(allThree.virtualMinX, -2560);
  assert.equal(allThree.virtualWidthPx, 8320);
  assert.equal(allThree.activeDockCount, 3);
  assert.equal(allThree.fallbackTriggered, false);

  const fallback = computeMultiMonitorPreviewLayout(
    monitors,
    {
      monitorId: 'monitor-1',
      showOnAllMonitors: false,
      placement: 'Left',
      iconSize: 52,
      pinnedItems: sampleItems,
    },
    ['monitor-1'],
  );
  assert.equal(fallback.fallbackTriggered, true);
  assert.deepEqual(fallback.effectiveMonitorIds, ['monitor-2']);
});

test('appearance helpers sanitize hex colors, resolve tint RGBA & indicators, and recover Liquid Glass settings', () => {
  assert.equal(sanitizeHexColor('#AbC'), '#aabbcc');
  assert.equal(sanitizeHexColor('invalid', '#141924'), '#141924');
  assert.equal(resolveDockSurfaceRgba('ocean', '#141924', 0.72, true), 'rgba(15, 41, 74, 0.72)');
  assert.equal(resolveDockSurfaceRgba('custom', '#102030', 0.5, true), 'rgba(16, 32, 48, 0.5)');
  assert.equal(resolveIndicatorHex('sky', true), '#38bdf8');
  assert.equal(resolveIndicatorHex('emerald', false), '#059669');

  const recovered = parseAndRecoverSettings(
    JSON.stringify({
      schemaVersion: 1,
      glassMaterial: 'liquid-glass',
      cornerRadius: 99,
      edgeOffset: -5,
      iconSpacing: 50,
      dockPadding: 2,
      dockTint: 'plum',
      customTintHex: '#f0a',
      borderStyle: 'accent',
      shadowIntensity: 'deep',
      showIconBackgrounds: true,
      indicatorStyle: 'glow',
      indicatorColor: 'rose',
      wallpaper: 'liquid-wave',
      pinnedItems: sampleItems,
    }),
    fallbackSettings,
  );
  assert.equal(recovered.settings.glassMaterial, 'liquid-glass');
  assert.equal(recovered.settings.cornerRadius, 32);
  assert.equal(recovered.settings.edgeOffset, 0);
  assert.equal(recovered.settings.iconSpacing, 18);
  assert.equal(recovered.settings.dockPadding, 4);
  assert.equal(recovered.settings.dockTint, 'plum');
  assert.equal(recovered.settings.customTintHex, '#ff00aa');
  assert.equal(recovered.settings.borderStyle, 'accent');
  assert.equal(recovered.settings.shadowIntensity, 'deep');
  assert.equal(recovered.settings.showIconBackgrounds, true);
  assert.equal(recovered.settings.indicatorStyle, 'glow');
  assert.equal(recovered.settings.indicatorColor, 'rose');
  assert.equal(recovered.settings.wallpaper, 'liquid-wave');
});

test('resolveAutoHideTransition computes smooth durations, speed labels, reducedMotion override, and JSON clamping', () => {
  const fast = resolveAutoHideTransition(160, false);
  assert.equal(fast.durationMs, 160);
  assert.equal(fast.speedLabel, 'Snel');
  assert.ok(fast.cssTransition.includes('160ms'));

  const smooth = resolveAutoHideTransition(320, false);
  assert.equal(smooth.durationMs, 320);
  assert.equal(smooth.speedLabel, 'Vloeiend');
  assert.ok(smooth.cssTransition.includes('cubic-bezier(0.22, 1, 0.36, 1)'));

  const calm = resolveAutoHideTransition(560, false);
  assert.equal(calm.durationMs, 560);
  assert.equal(calm.speedLabel, 'Rustig');

  const clampedLow = resolveAutoHideTransition(20, false);
  assert.equal(clampedLow.durationMs, 120);
  const clampedHigh = resolveAutoHideTransition(2500, false);
  assert.equal(clampedHigh.durationMs, 700);

  const reduced = resolveAutoHideTransition(320, true);
  assert.equal(reduced.durationMs, 0);
  assert.equal(reduced.cssTransition, 'none');

  const parsedHigh = parseAndRecoverSettings(
    JSON.stringify({ schemaVersion: 1, autoHide: true, autoHideDurationMs: 1800, pinnedItems: sampleItems }),
    fallbackSettings,
  );
  assert.equal(parsedHigh.settings.autoHide, true);
  assert.equal(parsedHigh.settings.autoHideDurationMs, 700);

  const parsedLow = parseAndRecoverSettings(
    JSON.stringify({ schemaVersion: 1, autoHideDurationMs: 40, pinnedItems: sampleItems }),
    fallbackSettings,
  );
  assert.equal(parsedLow.settings.autoHideDurationMs, 120);
});

test('buildQuickPlacementPatch switches edge while preserving macOS-style floating margins', () => {
  const fromFlushLeft = buildQuickPlacementPatch('Left', 0);
  assert.equal(fromFlushLeft.placement, 'Left');
  assert.equal(fromFlushLeft.edgeOffset, 12);

  const keepGenerousRight = buildQuickPlacementPatch('Right', 20);
  assert.equal(keepGenerousRight.placement, 'Right');
  assert.equal(keepGenerousRight.edgeOffset, 20);

  const clampedMax = buildQuickPlacementPatch('Bottom', 64);
  assert.equal(clampedMax.placement, 'Bottom');
  assert.equal(clampedMax.edgeOffset, 32);
});
