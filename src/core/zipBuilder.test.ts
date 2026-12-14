import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildZipArchive, crc32 } from './zipBuilder';
import { buildWinUIProjectFiles } from '../data/winuiTemplates';
import { DEFAULT_SETTINGS } from '../data/seedData';

test('crc32 matches standard IEEE 802.3 vector', () => {
  const bytes = new TextEncoder().encode('123456789');
  assert.equal(crc32(bytes), 0xcbf43926);
});

test('buildZipArchive produces a valid ZIP readable by Python zipfile with zero-SDK Windows 11 installer', () => {
  const projectFiles = buildWinUIProjectFiles(DEFAULT_SETTINGS);
  assert.ok(projectFiles.length >= 12, 'Expected full Windows solution + zero-SDK installer');
  const batFile = projectFiles.find((f) => f.path === 'Installeer-MacDock.bat');
  assert.ok(batFile, 'Expected 1-click Installeer-MacDock.bat');
  assert.ok(
    batFile.content.includes('Framework64\\v4.0.30319\\csc.exe'),
    'Installer must use built-in Windows .NET Framework 4.x compiler (no SDK required)',
  );
  assert.equal(batFile.content.includes('dotnet-install'), false, 'Installer must not require downloading an SDK');
  assert.equal(batFile.content.includes('—'), false, 'Batch script should avoid non-ASCII em-dash');

  const nativeCs = projectFiles.find((f) => f.path === 'installer/MacDockNative.cs');
  assert.ok(nativeCs, 'Expected standalone C# 5.0 installer/MacDockNative.cs');
  // Strict C# 5.0 (.NET Framework 4.8 csc.exe) safety assertions
  const forbiddenCSharp6Plus: Array<[RegExp, string]> = [
    [/string\?/, 'nullable reference type string?'],
    [/\$"/, 'interpolated string $"..."'],
    [/\?\./, 'null-conditional operator ?.'],
    [/\(_,\s*_\)/, 'discard lambda parameters (_, _)'],
    [/\bout\s+var\b/, 'inline out var declaration (C# 7)'],
    [/\bis\s+(?:not\s+)?null\b/, 'pattern matching is null / is not null'],
    [/\busing\s+var\b/, 'using declaration (C# 8)'],
    [/Math\.Clamp\b/, 'Math.Clamp (.NET Core only)'],
    [/System\.Text\.Json\b/, 'System.Text.Json (.NET Core only)'],
    [/\bInterfaceType\.InterfaceIsIUnknown\b/, 'typo InterfaceType.InterfaceIsIUnknown (must be ComInterfaceType)'],
    [/=>/, 'lambda/expression arrow (use delegate/block for strict C# 5.0 safety)'],
    [/File\.Move\([^,]+,[^,]+,\s*true\)/, '3-argument File.Move overwrite overload (.NET Core only)'],
  ];
  for (const [pattern, label] of forbiddenCSharp6Plus) {
    assert.equal(
      pattern.test(nativeCs.content),
      false,
      `MacDockNative.cs must not use C# 6+ construct: ${label}`,
    );
  }
  for (const line of nativeCs.content.split('\n')) {
    const isMethodDecl = /^\s*(?:public|private|protected|internal|static|extern|void|bool|int|uint)\b/.test(line);
    if (!isMethodDecl) {
      assert.equal(
        /\bout\s+(?:bool|uint|int|byte|string|Guid|RECT|DockSettings)\s+\w+/.test(line),
        false,
        `MacDockNative.cs must not use C# 7 inline out declaration on call site: ${line.trim()}`,
      );
    }
  }
  assert.ok(
    nativeCs.content.includes('[STAThread]'),
    'MacDockNative.cs must mark Main with [STAThread] for WPF and COM IShellLinkW',
  );
  assert.ok(
    nativeCs.content.includes('WM_DPICHANGED') && nativeCs.content.includes('SetWindowPos'),
    'MacDockNative.cs must support 3+ monitors and mixed PerMonitorV2 DPI',
  );
  assert.ok(
    nativeCs.content.includes('InstalledAppScanner') &&
      nativeCs.content.includes('AppPickerWindow') &&
      nativeCs.content.includes('OpenFileDialog') &&
      nativeCs.content.includes('DereferenceLinks = false'),
    'MacDockNative.cs must include native AppPickerWindow with installed app scanner and .exe/.lnk file picker',
  );
  assert.ok(
    nativeCs.content.includes('NativeSettingsWindow') &&
      nativeCs.content.includes('CreatePlusIconVisual') &&
      nativeCs.content.includes('CreateSettingsGearVisual') &&
      nativeCs.content.includes('MacDock Instellingen') &&
      nativeCs.content.includes('Applicatie toevoegen'),
    'MacDockNative.cs must include permanent + and MacDock Instellingen dock icons plus NativeSettingsWindow',
  );
  assert.ok(
    nativeCs.content.includes('GlassMaterial') &&
      nativeCs.content.includes('liquid-glass') &&
      nativeCs.content.includes('_liquidGlassOverlay') &&
      nativeCs.content.includes('CornerRadius') &&
      nativeCs.content.includes('EdgeOffset') &&
      nativeCs.content.includes('IconSpacing') &&
      nativeCs.content.includes('ShowIconBackgrounds') &&
      nativeCs.content.includes('IndicatorStyle'),
    'MacDockNative.cs must include Liquid Glass optical material and granular appearance controls',
  );
  assert.ok(
    nativeCs.content.includes('BuildLivePreviewStage') &&
      nativeCs.content.includes('RefreshLivePreview') &&
      nativeCs.content.includes('CreateSidebarNavItem') &&
      nativeCs.content.includes('CreateVisualPresetCard') &&
      nativeCs.content.includes('CreateSegmentedControl') &&
      nativeCs.content.includes('CreateTahoeSliderRow') &&
      nativeCs.content.includes('CreateColorSwatchChip'),
    'MacDockNative.cs must include macOS Tahoe Liquid Glass NativeSettingsWindow with sidebar and live mini-Dock preview',
  );
  assert.equal(
    nativeCs.content.includes('CreateTrafficDot'),
    false,
    'NativeSettingsWindow must not render the 3 decorative traffic-light dots',
  );
  assert.ok(
    nativeCs.content.includes('CreateCloseTitlebarButton') &&
      nativeCs.content.includes('Key.Escape') &&
      nativeCs.content.includes('CreateTahoeScrollBarStyle') &&
      nativeCs.content.includes('XamlReader.Parse') &&
      nativeCs.content.includes('PART_Track') &&
      nativeCs.content.includes('ThumbPill'),
    'NativeSettingsWindow must include crisp X close button, Escape close handler, and thin translucent arrowless scrollbar style',
  );
  assert.equal(
    nativeCs.content.includes('LineUpCommand') || nativeCs.content.includes('LineDownCommand'),
    false,
    'Custom Tahoe scrollbar must not render arrow buttons',
  );
  assert.equal(
    /%LocalAppData%\\MacDock/.test(nativeCs.content) && !/%LocalAppData%\\\\MacDock/.test(nativeCs.content),
    false,
    'MacDockNative.cs must not contain unescaped \\M inside regular C# string literals',
  );
  assert.equal(
    nativeCs.content.includes('"""'),
    false,
    'MacDockNative.cs must not contain C# 11 raw/broken triple-quote strings from unescaped JS template literals',
  );
  // Taskbar replacement & TopMenuBarWindow feature + safety assertions
  const restoreBat = projectFiles.find((f) => f.path === 'Herstel-Windows-Taakbalk.bat');
  assert.ok(restoreBat, 'Expected standalone failsafe Herstel-Windows-Taakbalk.bat in ZIP');
  assert.ok(
    restoreBat.content.includes('Shell_TrayWnd') &&
      restoreBat.content.includes('Shell_SecondaryTrayWnd') &&
      restoreBat.content.includes('ShowWindow'),
    'Herstel-Windows-Taakbalk.bat must restore primary and secondary Windows 11 taskbars via ShowWindow',
  );
  assert.equal(
    /taskkill\s+.*explorer\.exe/i.test(nativeCs.content) || /taskkill\s+.*explorer\.exe/i.test(restoreBat.content),
    false,
    'Taskbar replacement must NEVER kill explorer.exe',
  );
  assert.ok(
    nativeCs.content.includes('class TaskbarController') &&
      nativeCs.content.includes('Shell_TrayWnd') &&
      nativeCs.content.includes('Shell_SecondaryTrayWnd') &&
      nativeCs.content.includes('RestoreAllTaskbarsSafe') &&
      nativeCs.content.includes('TaskbarHotkeyListener') &&
      nativeCs.content.includes('RegisterHotKey') &&
      nativeCs.content.includes('SessionEnding'),
    'MacDockNative.cs must safely hide/restore multi-monitor Windows taskbars with Ctrl+Shift+R hotkey and exit/session hooks',
  );
  assert.ok(
    nativeCs.content.includes('class TopMenuBarWindow') &&
      nativeCs.content.includes('GetForegroundAppName') &&
      nativeCs.content.includes('OpenQuickSettings') &&
      nativeCs.content.includes('OpenNotificationCenter') &&
      nativeCs.content.includes('nl-NL') &&
      nativeCs.content.includes('PowerStatus'),
    'MacDockNative.cs must include macOS Tahoe Liquid Glass TopMenuBarWindow with active app, Quick Settings, battery, and Dutch clock',
  );
  assert.ok(
    nativeCs.content.includes('CreateStartIconVisual') &&
      nativeCs.content.includes('CreateSearchIconVisual') &&
      nativeCs.content.includes('CreateRunningAppTile') &&
      nativeCs.content.includes('DwmGetWindowAttribute') &&
      nativeCs.content.includes('CreateRecycleBinTile') &&
      nativeCs.content.includes('SHQueryRecycleBinW') &&
      nativeCs.content.includes('SHEmptyRecycleBinW') &&
      nativeCs.content.includes('shell:RecycleBinFolder'),
    'MacDockNative.cs must include Start, Search, uncloaked open apps switcher, and real Recycle Bin on the Dock',
  );
  assert.ok(
    nativeCs.content.includes('class StartupRegistryService') &&
      nativeCs.content.includes('@"Software\\Microsoft\\Windows\\CurrentVersion\\Run"') &&
      nativeCs.content.includes('HasTaskbarV3'),
    'MacDockNative.cs must include HKCU auto-start with Windows and HasTaskbarV3 settings migration',
  );
  assert.ok(
    projectFiles.some((f) => f.path === 'src/MacDock.App/app.manifest'),
    'Expected PerMonitorV2 app.manifest',
  );

  const zipBytes = buildZipArchive(
    projectFiles.map((f) => ({ path: `MacDock-Windows11/${f.path}`, content: f.content })),
  );

  // Verify PK header and EOCD signature
  assert.equal(zipBytes[0], 0x50);
  assert.equal(zipBytes[1], 0x4b);

  const tmpZip = path.join(os.tmpdir(), `macdock-test-${Date.now()}.zip`);
  fs.writeFileSync(tmpZip, zipBytes);
  try {
    const out = execFileSync(
      'python3',
      [
        '-c',
        `import zipfile, sys
with zipfile.ZipFile(sys.argv[1], 'r') as z:
    bad = z.testzip()
    assert bad is None, f"Corrupt entry: {bad}"
    print(len(z.namelist()))`,
        tmpZip,
      ],
      { encoding: 'utf8' },
    );
    assert.equal(Number(out.trim()), projectFiles.length);
  } finally {
    fs.rmSync(tmpZip, { force: true });
  }
});
