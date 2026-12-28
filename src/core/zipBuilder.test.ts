import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildZipArchive, crc32 } from './zipBuilder';
import { buildWinUIProjectFiles } from '../data/winuiTemplates';
import { buildRustProjectFiles } from '../data/rustTemplates';
import { buildBloodProjectFiles } from '../data/bloodTemplates';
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
      nativeCs.content.includes('CreateTahoeContextMenu') &&
      nativeCs.content.includes('XamlReader.Parse') &&
      nativeCs.content.includes('PART_Track') &&
      nativeCs.content.includes('ThumbPill'),
    'NativeSettingsWindow must include crisp X close button, Escape close handler, Tahoe context menu style, and thin translucent arrowless scrollbar style',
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
      nativeCs.content.includes('PowerStatus') &&
      nativeCs.content.includes('SHAppBarMessage') &&
      nativeCs.content.includes('ABM_NEW') &&
      nativeCs.content.includes('ABM_QUERYPOS') &&
      nativeCs.content.includes('ABM_SETPOS') &&
      nativeCs.content.includes('ABM_REMOVE') &&
      nativeCs.content.includes('ABE_TOP') &&
      nativeCs.content.includes('ABN_FULLSCREENAPP') &&
      nativeCs.content.includes('IsFullscreenWindowOnThisMonitor') &&
      nativeCs.content.includes('UnregisterAllAppBarsSafe'),
    'MacDockNative.cs must include macOS Tahoe Liquid Glass TopMenuBarWindow with Windows AppBar reservation, fullscreen auto-hide, and safe cleanup',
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
    nativeCs.content.includes('AutoHideDurationMs') &&
      nativeCs.content.includes('HasAutoHideV4') &&
      nativeCs.content.includes('SetAutoHideRevealed') &&
      nativeCs.content.includes('PollAutoHideState') &&
      nativeCs.content.includes('DoubleAnimation') &&
      nativeCs.content.includes('CubicEase') &&
      nativeCs.content.includes('Transitiesnelheid verbergen') &&
      nativeCs.content.includes('Dock-positie') &&
      nativeCs.content.includes('_settings.EdgeOffset < 12.0'),
    'MacDockNative.cs must include smooth animated Auto-Hide and quick Dock-positie floating margin switcher',
  );
  assert.ok(
    nativeCs.content.includes('class WindowsShellOverlayDetector') &&
      nativeCs.content.includes('StartMenuExperienceHost') &&
      nativeCs.content.includes('SearchHost') &&
      nativeCs.content.includes('ShellExperienceHost') &&
      nativeCs.content.includes('ShellHost') &&
      nativeCs.content.includes('class MacDockStartMenuWindow') &&
      nativeCs.content.includes('enum StartMenuCategory') &&
      nativeCs.content.includes('StartMenuFavoriteKeys') &&
      nativeCs.content.includes('IsSystemApp') &&
      nativeCs.content.includes('ToggleFavoriteCandidateFromStartMenu') &&
      nativeCs.content.includes('"Favorieten"') &&
      nativeCs.content.includes('"Geïnstalleerd"') &&
      nativeCs.content.includes('"Systeem"') &&
      nativeCs.content.includes('PositionStartMenuRelativeToDock') &&
      nativeCs.content.includes('SetShellOverlayDucking') &&
      nativeCs.content.includes('HasStartOverlayV5') &&
      nativeCs.content.includes('UseMacDockStartMenu') &&
      nativeCs.content.includes('DuckDockForWindowsShellOverlays') &&
      nativeCs.content.includes('Eigen MacDock-startmenu') &&
      nativeCs.content.includes('Dock wegduiken bij Windows-menu') &&
      nativeCs.content.includes('HibernateComputer') &&
      nativeCs.content.includes('SetSuspendState') &&
      nativeCs.content.includes('"Sluimerstand"'),
    'MacDockNative.cs must include floating MacDockStartMenuWindow with Favorieten/Geïnstalleerd/Systeem tabs, Sluimerstand power option, and automatic shell-overlay ducking',
  );
  assert.ok(
    nativeCs.content.includes('AssemblyVersion("0.5.0.0")') &&
      nativeCs.content.includes('AssemblyInformationalVersion("0.5.0")') &&
      nativeCs.content.includes('Local\\\\MacDock_SingleInstance_Mutex_v1') &&
      nativeCs.content.includes('MacDock_ActivateExistingInstance_v1') &&
      nativeCs.content.includes('HOTKEY_ID_SPOTLIGHT') &&
      nativeCs.content.includes('class SpotlightCalculator') &&
      nativeCs.content.includes('class MacDockSpotlightWindow') &&
      nativeCs.content.includes('PositionSpotlightOnMonitor') &&
      nativeCs.content.includes('ToggleSpotlight') &&
      nativeCs.content.includes('class UpdateService') &&
      nativeCs.content.includes('IsAllowedGitHubUrl') &&
      nativeCs.content.includes('SHA256SUMS.txt') &&
      nativeCs.content.includes('class MacDockUpdateWindow') &&
      nativeCs.content.includes('CheckForUpdatesOnStartup') &&
      nativeCs.content.includes('DismissedUpdateVersion') &&
      nativeCs.content.includes('--after-update') &&
      nativeCs.content.includes('StartMenuCategory.All') &&
      nativeCs.content.includes('Cursors.IBeam') &&
      nativeCs.content.includes('IsProtectedSystemProcess') &&
      nativeCs.content.includes('CloseAppGracefully') &&
      nativeCs.content.includes('ForceQuitApp') &&
      nativeCs.content.includes('Geforceerd afsluiten'),
    'MacDockNative.cs must include v0.5.0 metadata, Tahoe Liquid Glass Launchpad Startmenu, I-beam search cursor/focus, Dock Quit & guarded Force Quit, single-instance guard, Spotlight, and SHA-256 verified auto-updater',
  );
  assert.equal(
    nativeCs.content.includes('_iconExtractor.ExtractIcon(') ||
      nativeCs.content.includes('capturedApp.IsSystemApp'),
    false,
    'MacDockNative.cs must use _iconExtractor.GetIconForFile(...) and InstalledAppScanner.IsSystemApp(capturedApp)',
  );
  assert.equal(
    nativeCs.content.includes('AddSelectedDockItems(new List<AppCandidate>'),
    false,
    'PinAppCandidateFromStartMenu must convert AppCandidate to DockItem before calling AddSelectedDockItems',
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

test('buildRustProjectFiles produces a valid pure Rust Raw Win32 + Direct2D Cargo ZIP with GitHub Actions CI', () => {
  const rustFiles = buildRustProjectFiles(DEFAULT_SETTINGS);
  assert.ok(rustFiles.length >= 12, 'Expected full modular Rust Cargo project + CI workflow');

  const requiredPaths = [
    'README-RUST.md',
    'Cargo.toml',
    'build.rs',
    'assets/app.manifest',
    'src/main.rs',
    'src/settings.rs',
    'src/dock_engine.rs',
    'src/updater.rs',
    'src/state.rs',
    'src/win32/mod.rs',
    'src/win32/appbar.rs',
    'src/win32/backdrop.rs',
    'src/win32/shell_launch.rs',
    'src/win32/system_services.rs',
    'src/win32/taskbar.rs',
    'src/win32/monitors.rs',
    'src/win32/shell_overlay.rs',
    'src/render/mod.rs',
    'src/render/glass.rs',
    'src/render/d2d_context_menu.rs',
    'src/render/d2d_dock.rs',
    'src/render/d2d_topbar.rs',
    'src/render/d2d_settings.rs',
    'src/render/d2d_popovers.rs',
    '.github/workflows/build-windows.yml',
    'Herstel-Windows-Taakbalk.bat',
  ];
  for (const p of requiredPaths) {
    assert.ok(
      rustFiles.some((f) => f.path === p),
      `Expected ${p} in pure Rust project`,
    );
  }

  const cargoToml = rustFiles.find((f) => f.path === 'Cargo.toml')!.content;
  assert.ok(
    cargoToml.includes('"Foundation_Numerics"') &&
      cargoToml.includes('Win32_Graphics_Direct2D') &&
      cargoToml.includes('Win32_Graphics_DirectComposition') &&
      cargoToml.includes('Win32_Graphics_Dwm') &&
      cargoToml.includes('Win32_Graphics_Imaging') &&
      cargoToml.includes('Win32_System_Power') &&
      cargoToml.includes('Win32_System_Registry') &&
      cargoToml.includes('Win32_UI_Controls_Dialogs') &&
      cargoToml.includes('panic = "unwind"'),
    'Cargo.toml must enable Direct2D/DirectComposition, DWM, WIC Imaging, Power, Registry, Dialogs, and unwind panic safety',
  );

  const buildRs = rustFiles.find((f) => f.path === 'build.rs')!.content;
  assert.ok(
    buildRs.includes('CARGO_MANIFEST_DIR') && buildRs.includes('CARGO_CFG_TARGET_ENV'),
    'build.rs must resolve app.manifest via CARGO_MANIFEST_DIR for MSVC linker safety',
  );

  const backdropRs = rustFiles.find((f) => f.path === 'src/win32/backdrop.rs')!.content;
  const glassRs = rustFiles.find((f) => f.path === 'src/render/glass.rs')!.content;
  const d2dContextMenu = rustFiles.find((f) => f.path === 'src/render/d2d_context_menu.rs')!.content;
  const d2dDock = rustFiles.find((f) => f.path === 'src/render/d2d_dock.rs')!.content;
  const d2dSettings = rustFiles.find((f) => f.path === 'src/render/d2d_settings.rs')!.content;
  const d2dPopovers = rustFiles.find((f) => f.path === 'src/render/d2d_popovers.rs')!.content;
  assert.ok(
    backdropRs.includes('BackdropMode::ClearTransparent') &&
      backdropRs.includes('BackdropMode::CrystalAcrylic') &&
      backdropRs.includes('DwmExtendFrameIntoClientArea') &&
      backdropRs.includes('SetWindowCompositionAttribute') &&
      glassRs.includes('DCompositionCreateDevice') &&
      glassRs.includes('D2D1CreateFactory') &&
      glassRs.includes('draw_liquid_glass_panel') &&
      glassRs.includes('draw_tahoe_window_surface') &&
      glassRs.includes('draw_soft_drop_shadow') &&
      glassRs.includes('draw_fresnel_light_beam') &&
      glassRs.includes('CreateLinearGradientBrush') &&
      glassRs.includes('draw_mini_dock_preview'),
    'Rust project must implement chromatic Fresnel Tahoe Liquid Glass, soft drop shadow, and crystal low-alpha Acrylic backdrop',
  );
  assert.ok(
    d2dDock.includes('WS_EX_NOREDIRECTIONBITMAP') &&
      d2dDock.includes('apply_window_backdrop') &&
      d2dDock.includes('is_windows_shell_overlay_active') &&
      d2dDock.includes('ValidateRect') &&
      d2dDock.includes('WM_SETCURSOR') &&
      d2dDock.includes('WM_LBUTTONUP') &&
      d2dDock.includes('WM_RBUTTONUP') &&
      d2dDock.includes('WM_DROPFILES') &&
      d2dDock.includes('DragAcceptFiles') &&
      d2dDock.includes('extract_icon_bitmap') &&
      d2dDock.includes('open_settings_window') &&
      d2dDock.includes('open_app_picker_window') &&
      d2dDock.includes('toggle_start_menu_window') &&
      d2dDock.includes('open_context_menu') &&
      d2dContextMenu.includes('TahoeContextMenuWindow') &&
      d2dContextMenu.includes('ContextMenuEntry::PlacementBar') &&
      d2dContextMenu.includes('draw_soft_drop_shadow') &&
      d2dContextMenu.includes('draw_fresnel_light_beam'),
    'd2d_dock.rs and d2d_context_menu.rs must include Acrylic Liquid Glass, icon extraction, drag-and-drop, Start Menu, App Picker, Settings button, and styled Tahoe Liquid Glass context menu',
  );
  const shellLaunchRs = rustFiles.find((f) => f.path === 'src/win32/shell_launch.rs')!.content;
  const mainRs = rustFiles.find((f) => f.path === 'src/main.rs')!.content;
  const dockEngineRs = rustFiles.find((f) => f.path === 'src/dock_engine.rs')!.content;
  const systemServicesRs = rustFiles.find((f) => f.path === 'src/win32/system_services.rs')!.content;
  const manifestXml = rustFiles.find((f) => f.path === 'assets/app.manifest')!.content;
  const updaterRs = rustFiles.find((f) => f.path === 'src/updater.rs')!.content;
  assert.ok(
    cargoToml.includes('version = "0.5.0"') &&
      cargoToml.includes('Win32_System_DataExchange') &&
      cargoToml.includes('Win32_System_Memory') &&
      cargoToml.includes('Win32_Networking_WinHttp') &&
      manifestXml.includes('version="0.5.0.0"') &&
      mainRs.includes('pub const APP_VERSION: &str = env!("CARGO_PKG_VERSION");') &&
      mainRs.includes('Local\\\\MacDock_SingleInstance_Mutex_v1') &&
      mainRs.includes('MacDock_ActivateExistingInstance_v1') &&
      mainRs.includes('--after-update') &&
      dockEngineRs.includes('evaluate_spotlight_expression') &&
      dockEngineRs.includes('score_spotlight_match') &&
      dockEngineRs.includes('pub enum StartMenuCategory') &&
      dockEngineRs.includes('is_protected_system_process') &&
      updaterRs.includes('sha256_hex') &&
      updaterRs.includes('is_allowed_github_url') &&
      updaterRs.includes('parse_sha256sums') &&
      updaterRs.includes('download_verify_and_stage_update') &&
      systemServicesRs.includes('enumerate_all_open_windows') &&
      systemServicesRs.includes('close_app_gracefully') &&
      systemServicesRs.includes('force_quit_app') &&
      shellLaunchRs.includes('copy_text_to_clipboard') &&
      glassRs.includes('measure_text_width') &&
      d2dDock.includes('HOTKEY_SPOTLIGHT') &&
      d2dDock.includes('toggle_spotlight_window') &&
      d2dDock.includes('WM_APP_UPDATE_EVENT') &&
      d2dDock.includes('WM_APP_REFRESH_RUNNING') &&
      d2dDock.includes('Geforceerd afsluiten') &&
      d2dContextMenu.includes('ContextMenuAction::QuitApp') &&
      d2dContextMenu.includes('ContextMenuAction::ForceQuitApp') &&
      d2dPopovers.includes('MacDockSpotlightWindow') &&
      d2dPopovers.includes('TahoeUpdateWindow') &&
      d2dPopovers.includes('StartMenuCategory::All') &&
      d2dPopovers.includes('IDC_IBEAM') &&
      d2dPopovers.includes('TIMER_CARET_BLINK'),
    'Rust project must include v0.5.0 metadata, Tahoe Liquid Glass Launchpad Startmenu, I-beam cursor & blinking caret, Dock Quit & guarded Force Quit, single-instance guard, Spotlight, and SHA-256 verified WinHTTP auto-updater',
  );
  assert.ok(
    d2dSettings.includes('TahoeSettingsWindow') &&
      d2dSettings.includes('Stijl & Glas') &&
      d2dSettings.includes('Vorm & Iconen') &&
      d2dSettings.includes('Beeldschermen') &&
      d2dSettings.includes('Taakbalk & Apps') &&
      d2dSettings.includes('draw_mini_dock_preview') &&
      d2dSettings.includes('draw_slider_bar') &&
      d2dSettings.includes('draw_toggle_switch') &&
      d2dPopovers.includes('MacDockStartMenuWindow') &&
      d2dPopovers.includes('open_power_menu') &&
      d2dPopovers.includes('Sluimerstand') &&
      shellLaunchRs.includes('hibernate_computer') &&
      shellLaunchRs.includes('SetSuspendState') &&
      d2dPopovers.includes('AppPickerWindow') &&
      d2dPopovers.includes('DockTooltipWindow'),
    'Rust project must include full Tahoe Settings Window, floating Start Menu with Sluimerstand power menu, App Picker modal, and Dock Tooltip pill',
  );

  const rustAppbar = rustFiles.find((f) => f.path === 'src/win32/appbar.rs')!.content;
  const rustTopbar = rustFiles.find((f) => f.path === 'src/render/d2d_topbar.rs')!.content;
  assert.ok(
    rustAppbar.includes('SHAppBarMessage') &&
      rustAppbar.includes('ABM_NEW') &&
      rustAppbar.includes('ABM_QUERYPOS') &&
      rustAppbar.includes('ABM_SETPOS') &&
      rustAppbar.includes('ABM_REMOVE') &&
      rustAppbar.includes('ABE_TOP') &&
      rustAppbar.includes('unregister_all_appbars_safe') &&
      rustAppbar.includes('is_fullscreen_window_on_monitor') &&
      rustTopbar.includes('ABN_FULLSCREENAPP') &&
      rustTopbar.includes('ABN_POSCHANGED') &&
      rustTopbar.includes('apply_window_backdrop') &&
      rustTopbar.includes('query_battery_status') &&
      rustTopbar.includes('format_dutch_clock_now') &&
      rustTopbar.includes('ValidateRect') &&
      rustTopbar.includes('D2dTopBarWindow'),
    'Rust project must include Windows AppBar reservation, fullscreen auto-hide, Acrylic Liquid Glass top bar with battery & clock, and safe cleanup',
  );

  const workflow = rustFiles.find((f) => f.path === '.github/workflows/build-windows.yml')!.content;
  assert.ok(
    workflow.includes('windows-latest') &&
      workflow.includes('cargo test') &&
      workflow.includes('cargo build --release --target x86_64-pc-windows-msvc') &&
      workflow.includes('MacDock-Rust-Windows11.zip'),
    'GitHub Actions workflow must test, build release exe, and package MacDock-Rust-Windows11.zip',
  );

  // Verify brace/paren/bracket balance across every generated .rs source file
  for (const file of rustFiles.filter((f) => f.path.endsWith('.rs'))) {
    let braces = 0;
    let parens = 0;
    let brackets = 0;
    const src = file.content;
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (ch === '/' && src[i + 1] === '/') {
        while (i < src.length && src[i] !== '\n') i++;
        continue;
      }
      if (ch === 'r' && src[i + 1] === '#' && src[i + 2] === '"') {
        i += 3;
        while (i < src.length && !(src[i] === '"' && src[i + 1] === '#')) i++;
        i += 1;
        continue;
      }
      if (ch === '"' ) {
        i++;
        while (i < src.length && src[i] !== '"') {
          if (src[i] === '\\') i++;
          i++;
        }
        continue;
      }
      if (ch === "'") {
        // Skip Rust char literals like 'a', '"', '\n', '\u{08}' (not lifetimes like 'static)
        if (src[i + 1] === '\\') {
          let j = i + 2;
          while (j < src.length && src[j] !== "'" && src[j] !== '\n') j++;
          if (src[j] === "'") {
            i = j;
            continue;
          }
        } else if (i + 2 < src.length && src[i + 2] === "'") {
          i += 2;
          continue;
        }
      }
      if (ch === '{') braces++;
      else if (ch === '}') braces--;
      else if (ch === '(') parens++;
      else if (ch === ')') parens--;
      else if (ch === '[') brackets++;
      else if (ch === ']') brackets--;
    }
    assert.deepEqual(
      { file: file.path, braces, parens, brackets },
      { file: file.path, braces: 0, parens: 0, brackets: 0 },
      `Unbalanced delimiters in ${file.path}`,
    );
  }

  const zipBytes = buildZipArchive(
    rustFiles.map((f) => ({ path: `MacDock-Rust-Windows11/${f.path}`, content: f.content })),
  );
  const tmpZip = path.join(os.tmpdir(), `macdock-rust-test-${Date.now()}.zip`);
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
    assert.equal(Number(out.trim()), rustFiles.length);
  } finally {
    fs.rmSync(tmpZip, { force: true });
  }
});

test('GitHub Actions workflows and export script build C# and Rust .exe with Artifacts and automatic latest Release', () => {
  const repoRoot = process.cwd();
  const repoWorkflowPath = path.join(repoRoot, '.github', 'workflows', 'build-windows-exe.yml');
  assert.ok(fs.existsSync(repoWorkflowPath), 'Expected repo-level .github/workflows/build-windows-exe.yml');

  const repoWorkflow = fs.readFileSync(repoWorkflowPath, 'utf8');
  assert.equal(repoWorkflow.includes('\t'), false, 'YAML workflow must not contain tab indentation');
  for (const snippet of [
    'contents: write',
    'build-csharp:',
    'build-rust:',
    'publish-release:',
    'needs: [ build-csharp, build-rust ]',
    'scripts/export-windows-sources.ts --target=csharp',
    'scripts/export-windows-sources.ts --target=rust',
    'PresentationFramework.dll',
    'dist-csharp\\MacDock.exe',
    'MacDock-CSharp-Windows11.zip',
    'cargo test',
    'cargo build --release --target x86_64-pc-windows-msvc',
    'dist-rust\\MacDock-Rust.exe',
    'MacDock-Rust-Windows11.zip',
    'actions/upload-artifact@v4',
    'SHA256SUMS.txt',
    'git tag -f latest',
    'softprops/action-gh-release@v2',
    'make_latest: true',
  ]) {
    assert.ok(repoWorkflow.includes(snippet), `Repo workflow missing required clause: ${snippet}`);
  }

  // Verify C# and Rust ZIP workflows both publish Artifacts and rolling latest Release
  const csharpWorkflow = buildWinUIProjectFiles(DEFAULT_SETTINGS).find(
    (f) => f.path === '.github/workflows/build-windows.yml',
  );
  assert.ok(csharpWorkflow, 'C# ZIP must include .github/workflows/build-windows.yml');
  for (const snippet of [
    'contents: write',
    'csc.exe',
    'dist\\MacDock.exe',
    'MacDock-CSharp-Windows11.zip',
    'actions/upload-artifact@v4',
    'git tag -f latest',
    'softprops/action-gh-release@v2',
    'make_latest: true',
  ]) {
    assert.ok(csharpWorkflow.content.includes(snippet), `C# ZIP workflow missing: ${snippet}`);
  }

  const rustWorkflow = buildRustProjectFiles(DEFAULT_SETTINGS).find(
    (f) => f.path === '.github/workflows/build-windows.yml',
  );
  assert.ok(rustWorkflow, 'Rust ZIP must include .github/workflows/build-windows.yml');
  for (const snippet of [
    'contents: write',
    'cargo test',
    'cargo build --release --target x86_64-pc-windows-msvc',
    'dist/MacDock-Rust.exe',
    'MacDock-Rust-Windows11.zip',
    'actions/upload-artifact@v4',
    'git tag -f latest',
    'softprops/action-gh-release@v2',
    'make_latest: true',
  ]) {
    assert.ok(rustWorkflow.content.includes(snippet), `Rust ZIP workflow missing: ${snippet}`);
  }

  // Run the actual CI export script end-to-end into a temp directory
  const tmpExportDir = path.join(os.tmpdir(), `macdock-ci-export-${Date.now()}`);
  try {
    execFileSync(
      'npx',
      ['--yes', 'tsx', 'scripts/export-windows-sources.ts', '--target=all', `--out=${tmpExportDir}`],
      { cwd: repoRoot, encoding: 'utf8' },
    );
    assert.ok(fs.existsSync(path.join(tmpExportDir, 'csharp', 'installer', 'MacDockNative.cs')));
    assert.ok(fs.existsSync(path.join(tmpExportDir, 'csharp', 'src', 'MacDock.App', 'app.manifest')));
    assert.ok(fs.existsSync(path.join(tmpExportDir, 'csharp', 'Herstel-Windows-Taakbalk.bat')));
    assert.ok(fs.existsSync(path.join(tmpExportDir, 'csharp', '.github', 'workflows', 'build-windows.yml')));
    assert.ok(fs.existsSync(path.join(tmpExportDir, 'rust', 'Cargo.toml')));
    assert.ok(fs.existsSync(path.join(tmpExportDir, 'rust', 'src', 'win32', 'appbar.rs')));
    assert.ok(fs.existsSync(path.join(tmpExportDir, 'rust', 'src', 'render', 'd2d_dock.rs')));
    assert.ok(fs.existsSync(path.join(tmpExportDir, 'rust', 'src', 'render', 'd2d_topbar.rs')));
    assert.ok(fs.existsSync(path.join(tmpExportDir, 'rust', 'Herstel-Windows-Taakbalk.bat')));
    assert.ok(fs.existsSync(path.join(tmpExportDir, 'rust', '.github', 'workflows', 'build-windows.yml')));
    assert.ok(fs.existsSync(path.join(tmpExportDir, 'blood', 'package.blood')));
    assert.ok(fs.existsSync(path.join(tmpExportDir, 'blood', 'AGENTS.md')));
    assert.ok(fs.existsSync(path.join(tmpExportDir, 'blood', 'src', 'main.blood')));
    assert.ok(fs.existsSync(path.join(tmpExportDir, 'blood', 'src', 'dock_engine.blood')));
    assert.ok(fs.existsSync(path.join(tmpExportDir, 'blood', 'src', 'win32_ffi.blood')));
    assert.ok(fs.existsSync(path.join(tmpExportDir, 'blood', 'Herstel-Windows-Taakbalk.bat')));
  } finally {
    fs.rmSync(tmpExportDir, { recursive: true, force: true });
  }
});

test('buildBloodProjectFiles produces a valid Pure Blood Win32 FFI ZIP and isolated GitHub Actions workflow', () => {
  const bloodFiles = buildBloodProjectFiles(DEFAULT_SETTINGS);
  assert.ok(bloodFiles.length >= 10, 'Expected complete Pure Blood package with docs, manifest, modules, CI, and recovery script');

  const requiredPaths = [
    'README-BLOOD.md',
    'AGENTS.md',
    'package.blood',
    'src/settings.blood',
    'src/dock_engine.blood',
    'src/services.blood',
    'src/win32_ffi.blood',
    'src/dock_shell.blood',
    'src/main.blood',
    '.github/workflows/build-blood.yml',
    'Herstel-Windows-Taakbalk.bat',
  ];
  for (const p of requiredPaths) {
    assert.ok(
      bloodFiles.some((f) => f.path === p),
      `Expected ${p} in Pure Blood project`,
    );
  }

  const manifest = bloodFiles.find((f) => f.path === 'package.blood')!.content;
  const dockEngine = bloodFiles.find((f) => f.path === 'src/dock_engine.blood')!.content;
  const services = bloodFiles.find((f) => f.path === 'src/services.blood')!.content;
  const settingsBlood = bloodFiles.find((f) => f.path === 'src/settings.blood')!.content;
  const win32Ffi = bloodFiles.find((f) => f.path === 'src/win32_ffi.blood')!.content;
  const dockShell = bloodFiles.find((f) => f.path === 'src/dock_shell.blood')!.content;
  const mainBlood = bloodFiles.find((f) => f.path === 'src/main.blood')!.content;
  const restoreBat = bloodFiles.find((f) => f.path === 'Herstel-Windows-Taakbalk.bat')!.content;

  assert.ok(
    manifest.includes('name = "macdock"') &&
      manifest.includes('version = "0.5.0"') &&
      manifest.includes('allow_ffi = true'),
    'package.blood must declare macdock v0.5.0 and allow_ffi = true',
  );

  // Pure core modules must stay 0% std.Unsafe
  for (const [name, content] of [
    ['src/settings.blood', settingsBlood],
    ['src/dock_engine.blood', dockEngine],
    ['src/services.blood', services],
  ]) {
    assert.equal(
      content.includes('std.Unsafe'),
      false,
      `${name} must remain 0% unsafe (no std.Unsafe capability)`,
    );
  }

  assert.ok(
    dockEngine.includes('compute_magnification_scale') &&
      dockEngine.includes('compute_dock_frame') &&
      dockEngine.includes('enum StartMenuCategory') &&
      dockEngine.includes('score_spotlight_match') &&
      dockEngine.includes('is_protected_system_process'),
    'src/dock_engine.blood must include magnification, floating layout, Startmenu, Spotlight, and protected process guard',
  );
  assert.ok(
    services.includes('pub service TaskbarControl') &&
      services.includes('pub service ProcessControl') &&
      services.includes('pub layer MockProcessLayer') &&
      services.includes('provide MockProcessLayer'),
    'src/services.blood must define Blood service contracts and mock layers for blood test',
  );
  assert.ok(
    win32Ffi.includes('needs { std.Unsafe }') &&
      win32Ffi.includes('extern "C" library "user32.dll"') &&
      win32Ffi.includes('extern "C" library "dwmapi.dll"') &&
      win32Ffi.includes('extern "C" library "shell32.dll"') &&
      win32Ffi.includes('Shell_TrayWnd') &&
      win32Ffi.includes('Shell_SecondaryTrayWnd') &&
      win32Ffi.includes('SHAppBarMessage') &&
      win32Ffi.includes('DwmSetWindowAttribute') &&
      win32Ffi.includes('SetWindowCompositionAttribute') &&
      win32Ffi.includes('RegisterHotKey') &&
      win32Ffi.includes('is_protected_system_process') &&
      win32Ffi.includes('Local\\\\MacDock_SingleInstance_Mutex_v1'),
    'src/win32_ffi.blood must isolate direct Win32 FFI behind std.Unsafe with taskbar safety, DWM glass, AppBar, hotkeys, and single-instance mutex',
  );
  assert.ok(
    dockShell.includes('defer {') &&
      dockShell.includes('release_all_appbars') &&
      dockShell.includes('handle_dock_quit_action') &&
      mainBlood.includes('provide Win32TaskbarLayer'),
    'src/dock_shell.blood and src/main.blood must guarantee defer cleanup and wire Win32 layers via provide',
  );
  assert.equal(
    /taskkill\s+.*explorer\.exe/i.test(win32Ffi) || /taskkill\s+.*explorer\.exe/i.test(restoreBat),
    false,
    'Blood edition must NEVER kill explorer.exe',
  );

  // Verify brace/paren/bracket balance across every generated .blood file
  for (const file of bloodFiles.filter((f) => f.path.endsWith('.blood'))) {
    let braces = 0;
    let parens = 0;
    let brackets = 0;
    const src = file.content;
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (ch === '/' && src[i + 1] === '/') {
        while (i < src.length && src[i] !== '\n') i++;
        continue;
      }
      if (ch === '"') {
        i++;
        while (i < src.length && src[i] !== '"') {
          if (src[i] === '\\') i++;
          i++;
        }
        continue;
      }
      if (ch === '{') braces++;
      else if (ch === '}') braces--;
      else if (ch === '(') parens++;
      else if (ch === ')') parens--;
      else if (ch === '[') brackets++;
      else if (ch === ']') brackets--;
    }
    assert.deepEqual(
      { file: file.path, braces, parens, brackets },
      { file: file.path, braces: 0, parens: 0, brackets: 0 },
      `Unbalanced delimiters in ${file.path}`,
    );
  }

  // Verify valid ZIP readable by Python zipfile
  const zipBytes = buildZipArchive(
    bloodFiles.map((f) => ({ path: `MacDock-Blood-Windows11/${f.path}`, content: f.content })),
  );
  const tmpZip = path.join(os.tmpdir(), `macdock-blood-test-${Date.now()}.zip`);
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
    assert.equal(Number(out.trim()), bloodFiles.length);
  } finally {
    fs.rmSync(tmpZip, { force: true });
  }

  // Verify separate repo-level GitHub Actions workflow exists and stays isolated from C#/Rust releases
  const repoRoot = process.cwd();
  const bloodWorkflowPath = path.join(
    repoRoot,
    '.github',
    'workflows',
    'build-blood-experimental.yml',
  );
  assert.ok(fs.existsSync(bloodWorkflowPath), 'Expected separate .github/workflows/build-blood-experimental.yml');
  const bloodWorkflow = fs.readFileSync(bloodWorkflowPath, 'utf8');
  assert.equal(bloodWorkflow.includes('\t'), false, 'Blood YAML workflow must not contain tab indentation');
  for (const snippet of [
    'workflow_dispatch:',
    'scripts/export-windows-sources.ts --target=blood',
    'anomalyco/blood/raw/HEAD/tools/install/install.sh',
    'blood test',
    'MacDock-Blood-Windows11.zip',
    'actions/upload-artifact@v4',
  ]) {
    assert.ok(bloodWorkflow.includes(snippet), `Blood workflow missing required clause: ${snippet}`);
  }
  assert.equal(
    bloodWorkflow.includes('make_latest: true'),
    false,
    'Experimental Blood workflow must remain isolated and not overwrite the latest C#/Rust release',
  );

  // Verify standalone --target=blood CLI export
  const tmpBloodExport = path.join(os.tmpdir(), `macdock-blood-cli-${Date.now()}`);
  try {
    execFileSync(
      'npx',
      ['--yes', 'tsx', 'scripts/export-windows-sources.ts', '--target=blood', `--out=${tmpBloodExport}`],
      { cwd: repoRoot, encoding: 'utf8' },
    );
    assert.ok(fs.existsSync(path.join(tmpBloodExport, 'blood', 'package.blood')));
    assert.equal(fs.existsSync(path.join(tmpBloodExport, 'csharp')), false);
    assert.equal(fs.existsSync(path.join(tmpBloodExport, 'rust')), false);
  } finally {
    fs.rmSync(tmpBloodExport, { recursive: true, force: true });
  }
});


