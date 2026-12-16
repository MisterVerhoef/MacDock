import type { DockSettings } from '../core/types';

export interface RustProjectFile {
  path: string;
  language: 'rust' | 'toml' | 'yaml' | 'xml' | 'batch' | 'markdown';
  summary: string;
  content: string;
}

function escapeRustString(input: string): string {
  return input.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function buildRustProjectFiles(settings: DockSettings): RustProjectFile[] {
  const pinnedSeedLines = settings.pinnedItems
    .slice(0, 12)
    .map(
      (item, index) => `        DockItem {
            id: "${escapeRustString(item.id)}".to_string(),
            display_name: "${escapeRustString(item.displayName)}".to_string(),
            target_path: "${escapeRustString(item.targetPath)}".to_string(),
            source_path: Some("${escapeRustString(item.sourcePath ?? item.targetPath)}".to_string()),
            arguments: ${item.arguments ? `Some("${escapeRustString(item.arguments)}".to_string())` : 'None'},
            working_directory: ${item.workingDirectory ? `Some("${escapeRustString(item.workingDirectory)}".to_string())` : 'None'},
            kind: ${item.kind === 'Shortcut' ? 1 : item.kind === 'PackagedApp' ? 2 : 0},
            order: ${index},
        },`,
    )
    .join('\n');

  const placementVariant =
    settings.placement === 'Left'
      ? 'DockPlacement::Left'
      : settings.placement === 'Right'
        ? 'DockPlacement::Right'
        : 'DockPlacement::Bottom';

  return [
    {
      path: 'README-RUST.md',
      language: 'markdown',
      summary: 'Nederlandse handleiding voor lokaal compileren met cargo build en GitHub Actions',
      content: `# MacDock voor Windows 11 — Puur Rust (Raw Win32 + Direct2D)

Dit is het zelfstandige, puur native **Rust**-startproject voor MacDock op Windows 11.
Het gebruikt Microsofts officiële \`windows\`-crate (\`windows-rs\`) rechtstreeks met **Raw Win32**, **Direct2D**, **DirectWrite** en **DirectComposition** voor een kleine \`.exe\` (~2–4 MB), extreem laag geheugenverbruik en vloeiende 120–240 Hz animaties zonder garbage collector.

De instellingen zijn 1-op-1 compatibel met de C#-versie via \`%LocalAppData%\\MacDock\\settings.json\`.

## Lokaal bouwen op Windows 11

1. Installeer Rust voor Windows via [https://rustup.rs](https://rustup.rs) (inclusief Visual Studio C++ Build Tools).
2. Open PowerShell of Windows Terminal in deze map en draai de unit tests:
   \`\`\`powershell
   cargo test
   \`\`\`
3. Bouw de geoptimaliseerde Windows-executable:
   \`\`\`powershell
   cargo build --release --target x86_64-pc-windows-msvc
   \`\`\`
4. Start de gebouwde app:
   \`\`\`powershell
   .\\target\\x86_64-pc-windows-msvc\\release\\macdock.exe
   \`\`\`

## Automatisch bouwen via GitHub Actions

Push deze map naar een GitHub-repository. De meegeleverde workflow \`.github/workflows/build-windows.yml\`:
- draait bij elke push automatisch \`cargo test\` op \`windows-latest\`,
- bouwt \`MacDock-Rust.exe\` in release-modus,
- uploadt zowel \`MacDock-Rust.exe\` als \`MacDock-Rust-Windows11.zip\` als Actions Artifact,
- en werkt bij elke push naar \`main\`/\`master\` direct de automatische **\`latest\` GitHub Release** bij (of publiceert een vaste release bij een \`v*\`-tag).

## Veiligheid & Noodherstel

- **Geen \`explorer.exe\` kill**: de Windows-taakbalk wordt veilig verborgen en via een Rust \`Drop\`-guard + \`panic::set_hook\` altijd hersteld bij afsluiten of een fout.
- **Noodsneltoets**: druk op \`Ctrl+Shift+R\` om de originele Windows-taakbalk direct terug te halen.
- **Los herstelscript**: dubbelklik op \`Herstel-Windows-Taakbalk.bat\` als je de taakbalk handmatig wilt herstellen.
`,
    },
    {
      path: 'Cargo.toml',
      language: 'toml',
      summary: 'Cargo manifest met windows-rs (Win32/Direct2D/DirectComposition), serde en release-optimalisatie',
      content: `[package]
name = "macdock"
version = "0.1.0"
edition = "2021"
description = "MacDock voor Windows 11 — Puur Rust (Raw Win32 + Direct2D + DirectComposition)"

[[bin]]
name = "macdock"
path = "src/main.rs"

[dependencies]
serde = { version = "1.0", features = ["derive"] }
serde_json = "1.0"
dirs = "5.0"

[target.'cfg(windows)'.dependencies]
windows = { version = "0.58", features = [
    "Foundation_Numerics",
    "Win32_Foundation",
    "Win32_Graphics_Direct2D",
    "Win32_Graphics_Direct2D_Common",
    "Win32_Graphics_Direct3D",
    "Win32_Graphics_Direct3D11",
    "Win32_Graphics_DirectComposition",
    "Win32_Graphics_DirectWrite",
    "Win32_Graphics_Dwm",
    "Win32_Graphics_Dxgi",
    "Win32_Graphics_Dxgi_Common",
    "Win32_Graphics_Gdi",
    "Win32_Security",
    "Win32_System_Com",
    "Win32_System_LibraryLoader",
    "Win32_System_Threading",
    "Win32_UI_HiDpi",
    "Win32_UI_Input_KeyboardAndMouse",
    "Win32_UI_Shell",
    "Win32_UI_WindowsAndMessaging",
] }

[profile.release]
opt-level = "s"
lto = true
codegen-units = 1
strip = true
# Unwind behouden zodat de panic-hook de Windows-taakbalk altijd veilig herstelt
panic = "unwind"
`,
    },
    {
      path: 'build.rs',
      language: 'rust',
      summary: 'Sluit het PerMonitorV2 DPI-manifest automatisch in bij MSVC-builds op Windows',
      content: `fn main() {
    println!("cargo:rerun-if-changed=assets/app.manifest");

    if std::env::var("CARGO_CFG_TARGET_ENV").as_deref() == Ok("msvc") {
        if let Ok(manifest_dir) = std::env::var("CARGO_MANIFEST_DIR") {
            let manifest_path = std::path::Path::new(&manifest_dir)
                .join("assets")
                .join("app.manifest");
            println!("cargo:rustc-link-arg-bins=/MANIFEST:EMBED");
            println!(
                "cargo:rustc-link-arg-bins=/MANIFESTINPUT:{}",
                manifest_path.display()
            );
        }
    }
}
`,
    },
    {
      path: 'assets/app.manifest',
      language: 'xml',
      summary: 'Windows 11 PerMonitorV2 DPI-awareness manifest voor scherpe 100%-200% schaling',
      content: `<?xml version="1.0" encoding="utf-8"?>
<assembly manifestVersion="1.0" xmlns="urn:schemas-microsoft-com:asm.v1">
  <assemblyIdentity version="1.0.0.0" name="MacDock.Rust.Windows11"/>
  <compatibility xmlns="urn:schemas-microsoft-com:compatibility.v1">
    <application>
      <supportedOS Id="{8e0f7a12-bfb3-4fe8-b9a5-48fd50a15a9a}"/>
    </application>
  </compatibility>
  <application xmlns="urn:schemas-microsoft-com:asm.v3">
    <windowsSettings>
      <dpiAware xmlns="http://schemas.microsoft.com/SMI/2005/WindowsSettings">true/PM</dpiAware>
      <dpiAwareness xmlns="http://schemas.microsoft.com/SMI/2016/WindowsSettings">PerMonitorV2</dpiAwareness>
    </windowsSettings>
  </application>
</assembly>
`,
    },
    {
      path: 'src/main.rs',
      language: 'rust',
      summary: 'Hoofdingang: single-instance mutex, taakbalk-failsafe guard, hotkey Ctrl+Shift+R en Win32 event loop',
      content: `#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod dock_engine;
mod render;
mod settings;
mod win32;

use crate::settings::DockSettingsStore;

#[cfg(windows)]
fn run_windows_app() -> windows::core::Result<()> {
    use crate::render::d2d_dock::D2dDockWindow;
    use crate::render::d2d_topbar::D2dTopBarWindow;
    use crate::win32::appbar::unregister_all_appbars_safe;
    use crate::win32::monitors::enumerate_monitors;
    use crate::win32::taskbar::{install_panic_restore_hook, TaskbarFailsafeGuard};
    use windows::core::w;
    use windows::Win32::Foundation::ERROR_ALREADY_EXISTS;
    use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_APARTMENTTHREADED};
    use windows::Win32::System::Threading::CreateMutexW;
    use windows::Win32::UI::WindowsAndMessaging::{
        DispatchMessageW, GetMessageW, TranslateMessage, MSG,
    };

    install_panic_restore_hook();

    unsafe {
        let _mutex = CreateMutexW(None, true, w!("MacDock_Rust_SingleInstance_Mutex"))?;
        if windows::Win32::Foundation::GetLastError() == ERROR_ALREADY_EXISTS {
            return Ok(());
        }
        let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
    }

    let store = DockSettingsStore::new();
    let app_settings = store.load_or_create_default();

    // RAII failsafe: herstelt de originele Windows-taakbalk gegarandeerd bij afsluiten of panic
    let _taskbar_guard = TaskbarFailsafeGuard::new(app_settings.hide_windows_taskbar);

    let monitors = enumerate_monitors();
    let target_monitor = monitors
        .iter()
        .find(|m| {
            !app_settings.monitor_device_name.eq_ignore_ascii_case("Primary")
                && m.device_name
                    .eq_ignore_ascii_case(&app_settings.monitor_device_name)
        })
        .or_else(|| monitors.iter().find(|m| m.is_primary))
        .or_else(|| monitors.first())
        .cloned()
        .expect("Minstens een Windows-beeldscherm vereist");

    // Registreer eerst de bovenbalk als Windows AppBar (ABE_TOP) zodat gemaximaliseerde
    // vensters er direct netjes onder passen en nooit overlappen.
    let _topbar_window = if app_settings.show_top_menu_bar {
        Some(D2dTopBarWindow::create(
            app_settings.clone(),
            target_monitor.clone(),
        )?)
    } else {
        None
    };

    let dock_monitor = enumerate_monitors()
        .into_iter()
        .find(|m| m.device_name.eq_ignore_ascii_case(&target_monitor.device_name))
        .unwrap_or(target_monitor);

    let _dock_window = D2dDockWindow::create(app_settings, dock_monitor)?;

    unsafe {
        let mut msg = MSG::default();
        while GetMessageW(&mut msg, None, 0, 0).as_bool() {
            let _ = TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
        drop(_topbar_window);
        unregister_all_appbars_safe();
        CoUninitialize();
    }

    Ok(())
}

#[cfg(not(windows))]
fn run_windows_app() -> Result<(), Box<dyn std::error::Error>> {
    let store = DockSettingsStore::new();
    let cfg = store.default_settings();
    println!(
        "MacDock Rust core geladen ({} vastgezette apps). Compileer op Windows 11 voor de Direct2D-UI.",
        cfg.pinned_items.len()
    );
    Ok(())
}

fn main() {
    if let Err(err) = run_windows_app() {
        eprintln!("MacDock fout: {err}");
    }
}
`,
    },
    {
      path: 'src/settings.rs',
      language: 'rust',
      summary: '1-op-1 compatibele serde_json instellingen met %LocalAppData%\\MacDock\\settings.json',
      content: `use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

pub const MACOS_MIN_FLOATING_EDGE_OFFSET: f64 = 12.0;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum DockPlacement {
    Bottom = 0,
    Left = 1,
    Right = 2,
}

impl Default for DockPlacement {
    fn default() -> Self {
        Self::Bottom
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "PascalCase", default)]
pub struct DockItem {
    pub id: String,
    pub display_name: String,
    pub target_path: String,
    pub source_path: Option<String>,
    pub arguments: Option<String>,
    pub working_directory: Option<String>,
    pub kind: i32,
    pub order: i32,
}

impl Default for DockItem {
    fn default() -> Self {
        Self {
            id: String::new(),
            display_name: String::new(),
            target_path: String::new(),
            source_path: None,
            arguments: None,
            working_directory: None,
            kind: 0,
            order: 0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "PascalCase", default)]
pub struct DockSettings {
    pub schema_version: i32,
    pub pinned_items: Vec<DockItem>,
    pub placement: DockPlacement,
    pub monitor_device_name: String,
    pub show_on_all_monitors: bool,
    pub auto_hide: bool,
    pub auto_hide_duration_ms: i32,
    pub icon_size: f64,
    pub magnification: bool,
    pub magnification_boost: f64,
    pub opacity: f64,
    pub dark_mode: bool,
    pub show_running_indicators: bool,
    pub glass_material: String,
    pub corner_radius: f64,
    pub edge_offset: f64,
    pub icon_spacing: f64,
    pub dock_padding: f64,
    pub hide_windows_taskbar: bool,
    pub show_top_menu_bar: bool,
    pub show_start_and_search_on_dock: bool,
    pub show_running_apps_section: bool,
    pub show_recycle_bin_on_dock: bool,
    pub use_mac_dock_start_menu: bool,
    pub duck_dock_for_windows_shell_overlays: bool,
    pub start_menu_favorite_keys: Vec<String>,
}

impl Default for DockSettings {
    fn default() -> Self {
        Self {
            schema_version: 1,
            pinned_items: seeded_default_items(),
            placement: ${placementVariant},
            monitor_device_name: "Primary".to_string(),
            show_on_all_monitors: ${settings.showOnAllMonitors ? 'true' : 'false'},
            auto_hide: ${settings.autoHide ? 'true' : 'false'},
            auto_hide_duration_ms: ${settings.autoHideDurationMs},
            icon_size: ${settings.iconSize.toFixed(1)},
            magnification: ${settings.magnification ? 'true' : 'false'},
            magnification_boost: ${settings.magnificationBoost.toFixed(2)},
            opacity: ${settings.opacity.toFixed(2)},
            dark_mode: ${settings.theme !== 'light' ? 'true' : 'false'},
            show_running_indicators: ${settings.showRunningIndicators ? 'true' : 'false'},
            glass_material: "${escapeRustString(settings.glassMaterial)}".to_string(),
            corner_radius: ${settings.cornerRadius.toFixed(1)},
            edge_offset: ${settings.edgeOffset.toFixed(1)},
            icon_spacing: ${settings.iconSpacing.toFixed(1)},
            dock_padding: ${settings.dockPadding.toFixed(1)},
            hide_windows_taskbar: true,
            show_top_menu_bar: true,
            show_start_and_search_on_dock: true,
            show_running_apps_section: true,
            show_recycle_bin_on_dock: true,
            use_mac_dock_start_menu: true,
            duck_dock_for_windows_shell_overlays: true,
            start_menu_favorite_keys: Vec::new(),
        }
    }
}

impl DockSettings {
    pub fn sanitize(mut self) -> Self {
        self.icon_size = self.icon_size.clamp(36.0, 84.0);
        self.magnification_boost = self.magnification_boost.clamp(0.0, 0.65);
        self.opacity = self.opacity.clamp(0.45, 1.0);
        self.auto_hide_duration_ms = self.auto_hide_duration_ms.clamp(120, 700);
        self.corner_radius = self.corner_radius.clamp(0.0, 32.0);
        self.edge_offset = self.edge_offset.clamp(0.0, 32.0);
        self.icon_spacing = self.icon_spacing.clamp(2.0, 18.0);
        self.dock_padding = self.dock_padding.clamp(4.0, 18.0);
        if self.monitor_device_name.trim().is_empty() {
            self.monitor_device_name = "Primary".to_string();
        }
        self
    }

    pub fn move_with_floating_margin(&mut self, placement: DockPlacement) {
        self.placement = placement;
        self.edge_offset = self
            .edge_offset
            .max(MACOS_MIN_FLOATING_EDGE_OFFSET)
            .clamp(MACOS_MIN_FLOATING_EDGE_OFFSET, 32.0);
    }
}

fn seeded_default_items() -> Vec<DockItem> {
    vec![
${pinnedSeedLines}
    ]
}

pub struct DockSettingsStore {
    path: PathBuf,
}

impl DockSettingsStore {
    pub fn new() -> Self {
        let base = dirs::data_local_dir().unwrap_or_else(|| PathBuf::from("."));
        Self {
            path: base.join("MacDock").join("settings.json"),
        }
    }

    pub fn default_settings(&self) -> DockSettings {
        DockSettings::default().sanitize()
    }

    pub fn load_or_create_default(&self) -> DockSettings {
        if let Ok(raw) = fs::read_to_string(&self.path) {
            if let Ok(parsed) = serde_json::from_str::<DockSettings>(&raw) {
                return parsed.sanitize();
            }
        }
        let defaults = self.default_settings();
        let _ = self.save(&defaults);
        defaults
    }

    pub fn save(&self, settings: &DockSettings) -> std::io::Result<()> {
        if let Some(parent) = self.path.parent() {
            fs::create_dir_all(parent)?;
        }
        let tmp = self.path.with_extension("json.tmp");
        let payload = serde_json::to_string_pretty(settings)?;
        fs::write(&tmp, payload)?;
        fs::rename(tmp, &self.path)?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_csharp_pascal_case_settings_json() {
        let sample = r#"{
            "SchemaVersion": 1,
            "Placement": "Left",
            "AutoHide": true,
            "AutoHideDurationMs": 999,
            "EdgeOffset": 4.0,
            "UseMacDockStartMenu": true,
            "DuckDockForWindowsShellOverlays": true
        }"#;
        let parsed = serde_json::from_str::<DockSettings>(sample)
            .unwrap()
            .sanitize();
        assert_eq!(parsed.placement, DockPlacement::Left);
        assert_eq!(parsed.auto_hide_duration_ms, 700);
        assert!(parsed.use_mac_dock_start_menu);
    }

    #[test]
    fn quick_move_preserves_macos_floating_margin() {
        let mut s = DockSettings::default();
        s.edge_offset = 0.0;
        s.move_with_floating_margin(DockPlacement::Right);
        assert_eq!(s.placement, DockPlacement::Right);
        assert_eq!(s.edge_offset, MACOS_MIN_FLOATING_EDGE_OFFSET);
    }
}
`,
    },
    {
      path: 'src/dock_engine.rs',
      language: 'rust',
      summary: 'Pure Rust kernlogica (0 unsafe): magnificatie-curve, zwevende positieberekening, animaties en startmenu-categorieën',
      content: `use crate::settings::DockPlacement;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum StartMenuCategory {
    Favorites,
    Installed,
    System,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ScreenRect {
    pub left: i32,
    pub top: i32,
    pub width: i32,
    pub height: i32,
}

/// Vloeiende cosinus-vergrotingscurve identiek aan macOS Dock (60–240 Hz geschikt)
pub fn calculate_magnification_scale(
    distance_px: f64,
    radius_px: f64,
    max_boost: f64,
    enabled: bool,
) -> f64 {
    if !enabled || max_boost <= 0.0 || radius_px <= 0.0 {
        return 1.0;
    }
    let abs_d = distance_px.abs();
    if abs_d >= radius_px {
        return 1.0;
    }
    let ratio = abs_d / radius_px;
    let wave = 0.5 * (1.0 + (std::f64::consts::PI * ratio).cos());
    1.0 + max_boost * wave
}

/// Kubische ease-out/in-out voor vloeiend auto-hide en wegduiken bij Windows Start/Zoeken
pub fn cubic_ease_out(t: f64) -> f64 {
    let clamped = t.clamp(0.0, 1.0);
    1.0 - (1.0 - clamped).powi(3)
}

/// Voorkomt dubbele bovenmarge wanneer Windows work_area al door de AppBar is verlaagd.
pub fn compute_safe_vertical_span_px(
    monitor_area: ScreenRect,
    monitor_bounds: ScreenRect,
    top_bar_inset_px: i32,
) -> (i32, i32) {
    let inset = top_bar_inset_px.max(0);
    let area_bottom = monitor_area.top + monitor_area.height;
    let safe_top = monitor_area.top.max(monitor_bounds.top + inset);
    let safe_height = (area_bottom - safe_top).max(200);
    (safe_top, safe_height)
}

/// Berekent de exacte fysieke vensterpositie op een monitor met behoud van zwevende marges
/// en vrije ruimte onder de macOS-bovenbalk (zonder dubbele AppBar-inset).
pub fn compute_dock_position_px(
    monitor_area: ScreenRect,
    monitor_bounds: ScreenRect,
    dock_width_px: i32,
    dock_height_px: i32,
    placement: DockPlacement,
    edge_offset_px: i32,
    top_bar_inset_px: i32,
) -> (i32, i32) {
    let offset = edge_offset_px.clamp(0, 64);
    let (safe_top, safe_height) =
        compute_safe_vertical_span_px(monitor_area, monitor_bounds, top_bar_inset_px);

    match placement {
        DockPlacement::Bottom => {
            let x = monitor_area.left + (monitor_area.width - dock_width_px) / 2;
            let y = safe_top + safe_height - dock_height_px - offset;
            (x, y)
        }
        DockPlacement::Left => {
            let x = monitor_area.left + offset;
            let min_y = safe_top + offset;
            let max_y = (safe_top + safe_height - dock_height_px - offset).max(min_y);
            let y = (safe_top + (safe_height - dock_height_px) / 2).clamp(min_y, max_y);
            (x, y)
        }
        DockPlacement::Right => {
            let x = monitor_area.left + monitor_area.width - dock_width_px - offset;
            let min_y = safe_top + offset;
            let max_y = (safe_top + safe_height - dock_height_px - offset).max(min_y);
            let y = (safe_top + (safe_height - dock_height_px) / 2).clamp(min_y, max_y);
            (x, y)
        }
    }
}

/// Classificeert of een Windows-app tot het tabblad Systeem of Geïnstalleerd behoort
pub fn is_system_app_path(target_path: &str, source_label: &str) -> bool {
    if source_label.eq_ignore_ascii_case("Windows") {
        return true;
    }
    let lower = target_path.to_ascii_lowercase();
    lower.starts_with("c:\\\\windows\\\\")
        || lower.ends_with(".msc")
        || lower.ends_with(".cpl")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn magnification_peaks_at_center_and_resets_outside_radius() {
        let peak = calculate_magnification_scale(0.0, 120.0, 0.45, true);
        let edge = calculate_magnification_scale(130.0, 120.0, 0.45, true);
        assert!((peak - 1.45).abs() < 1e-6);
        assert!((edge - 1.0).abs() < 1e-6);
    }

    #[test]
    fn left_and_right_placement_preserve_floating_margins_below_top_bar() {
        let monitor = ScreenRect {
            left: 0,
            top: 0,
            width: 1920,
            height: 1080,
        };
        let (lx, ly) =
            compute_dock_position_px(monitor, monitor, 76, 540, DockPlacement::Left, 18, 30);
        let (rx, ry) =
            compute_dock_position_px(monitor, monitor, 76, 540, DockPlacement::Right, 18, 30);
        assert_eq!(lx, 18);
        assert_eq!(rx, 1920 - 76 - 18);
        assert_eq!(ly, ry);
        assert!(ly >= 30 + 18);
    }

    #[test]
    fn work_area_with_appbar_does_not_double_inset_top_bar() {
        let bounds = ScreenRect {
            left: 0,
            top: 0,
            width: 1920,
            height: 1080,
        };
        let work_area = ScreenRect {
            left: 0,
            top: 30,
            width: 1920,
            height: 1002,
        };
        let (safe_top, safe_height) = compute_safe_vertical_span_px(work_area, bounds, 30);
        assert_eq!(safe_top, 30);
        assert_eq!(safe_height, 1002);
    }

    #[test]
    fn system_app_classifier_separates_windows_tools_from_installed_apps() {
        assert!(is_system_app_path("C:\\\\Windows\\\\System32\\\\Taskmgr.exe", "Startmenu"));
        assert!(is_system_app_path("C:\\\\Windows\\\\System32\\\\services.msc", "Startmenu"));
        assert!(!is_system_app_path("C:\\\\Users\\\\Gebruiker\\\\AppData\\\\Local\\\\Discord\\\\Update.exe", "Startmenu"));
    }
}
`,
    },
    {
      path: 'src/win32/mod.rs',
      language: 'rust',
      summary: 'Win32 OS-integratie modules (AppBar, taakbalk-beheer, monitoren en shell-overlay detectie)',
      content: `#[cfg(windows)]
pub mod appbar;
#[cfg(windows)]
pub mod monitors;
#[cfg(windows)]
pub mod shell_overlay;
#[cfg(windows)]
pub mod taskbar;
`,
    },
    {
      path: 'src/win32/appbar.rs',
      language: 'rust',
      summary: 'Windows AppBar (SHAppBarMessage ABE_TOP) voor gemaximaliseerde vensters, per-monitor fullscreen detectie en veilige cleanup',
      content: `use crate::win32::monitors::MonitorDescriptor;
use std::sync::{Mutex, OnceLock};
use windows::core::w;
use windows::Win32::Foundation::{HWND, RECT};
use windows::Win32::Graphics::Gdi::{MonitorFromWindow, MONITOR_DEFAULTTONEAREST};
use windows::Win32::System::Threading::GetCurrentProcessId;
use windows::Win32::UI::Shell::{
    SHAppBarMessage, ABE_TOP, ABM_NEW, ABM_QUERYPOS, ABM_REMOVE, ABM_SETPOS, APPBARDATA,
};
use windows::Win32::UI::WindowsAndMessaging::{
    GetClassNameW, GetForegroundWindow, GetWindowRect, GetWindowThreadProcessId, IsWindowVisible,
    RegisterWindowMessageW, SetWindowPos, HWND_TOPMOST, SWP_NOACTIVATE,
};

const IGNORED_FULLSCREEN_CLASSES: &[&str] = &[
    "Progman",
    "WorkerW",
    "Shell_TrayWnd",
    "Shell_SecondaryTrayWnd",
];

static REGISTERED_APPBARS: OnceLock<Mutex<Vec<isize>>> = OnceLock::new();

fn appbar_registry() -> &'static Mutex<Vec<isize>> {
    REGISTERED_APPBARS.get_or_init(|| Mutex::new(Vec::new()))
}

fn track_appbar_handle(hwnd: HWND) {
    if let Ok(mut list) = appbar_registry().lock() {
        let raw = hwnd.0 as isize;
        if raw != 0 && !list.contains(&raw) {
            list.push(raw);
        }
    }
}

fn untrack_appbar_handle(hwnd: HWND) {
    if let Ok(mut list) = appbar_registry().lock() {
        let raw = hwnd.0 as isize;
        list.retain(|&h| h != raw);
    }
}

/// Verwijdert alle geregistreerde MacDock AppBars zodat Windows direct de volledige
/// werkruimte herstelt bij afsluiten of een panic.
pub fn unregister_all_appbars_safe() {
    let handles: Vec<isize> = match appbar_registry().lock() {
        Ok(mut list) => std::mem::take(&mut *list),
        Err(_) => return,
    };
    for raw in handles {
        if raw == 0 {
            continue;
        }
        let mut abd = APPBARDATA {
            cbSize: std::mem::size_of::<APPBARDATA>() as u32,
            hWnd: HWND(raw as *mut core::ffi::c_void),
            ..Default::default()
        };
        unsafe {
            SHAppBarMessage(ABM_REMOVE, &mut abd);
        }
    }
}

pub struct TopBarAppBar {
    hwnd: HWND,
    callback_msg: u32,
    registered: bool,
    updating: bool,
    last_rect: RECT,
}

impl TopBarAppBar {
    pub fn register(hwnd: HWND, monitor: &MonitorDescriptor, bar_height_dip: f64) -> Option<Self> {
        let callback_msg = unsafe { RegisterWindowMessageW(w!("MacDock_Rust_TopBar_AppBarMsg")) };
        if callback_msg == 0 {
            return None;
        }

        let mut abd = APPBARDATA {
            cbSize: std::mem::size_of::<APPBARDATA>() as u32,
            hWnd: hwnd,
            uCallbackMessage: callback_msg,
            ..Default::default()
        };

        let ok = unsafe { SHAppBarMessage(ABM_NEW, &mut abd) };
        if ok == 0 {
            return None;
        }

        track_appbar_handle(hwnd);
        let mut appbar = Self {
            hwnd,
            callback_msg,
            registered: true,
            updating: false,
            last_rect: RECT::default(),
        };
        appbar.update_position(monitor, bar_height_dip);
        Some(appbar)
    }

    pub fn callback_msg(&self) -> u32 {
        self.callback_msg
    }

    pub fn last_rect(&self) -> RECT {
        self.last_rect
    }

    pub fn update_position(&mut self, monitor: &MonitorDescriptor, bar_height_dip: f64) -> RECT {
        if !self.registered || self.updating {
            return self.last_rect;
        }

        self.updating = true;
        let dpi_scale = (monitor.dpi_scale_percent as f64 / 100.0).max(1.0);
        let bar_height_px = (bar_height_dip * dpi_scale).round().max(24.0) as i32;

        let mut abd = APPBARDATA {
            cbSize: std::mem::size_of::<APPBARDATA>() as u32,
            hWnd: self.hwnd,
            uCallbackMessage: self.callback_msg,
            uEdge: ABE_TOP,
            rc: RECT {
                left: monitor.bounds.left,
                top: monitor.bounds.top,
                right: monitor.bounds.left + monitor.bounds.width,
                bottom: monitor.bounds.top + bar_height_px,
            },
            ..Default::default()
        };

        unsafe {
            SHAppBarMessage(ABM_QUERYPOS, &mut abd);
            abd.rc.left = monitor.bounds.left;
            abd.rc.right = monitor.bounds.left + monitor.bounds.width;
            abd.rc.bottom = abd.rc.top + bar_height_px;
            SHAppBarMessage(ABM_SETPOS, &mut abd);

            let width = (abd.rc.right - abd.rc.left).max(1);
            let height = (abd.rc.bottom - abd.rc.top).max(1);
            let _ = SetWindowPos(
                self.hwnd,
                HWND_TOPMOST,
                abd.rc.left,
                abd.rc.top,
                width,
                height,
                SWP_NOACTIVATE,
            );
        }

        self.last_rect = abd.rc;
        self.updating = false;
        abd.rc
    }

    pub fn unregister(&mut self) {
        if !self.registered {
            return;
        }
        self.registered = false;
        untrack_appbar_handle(self.hwnd);

        let mut abd = APPBARDATA {
            cbSize: std::mem::size_of::<APPBARDATA>() as u32,
            hWnd: self.hwnd,
            ..Default::default()
        };
        unsafe {
            SHAppBarMessage(ABM_REMOVE, &mut abd);
        }
    }
}

impl Drop for TopBarAppBar {
    fn drop(&mut self) {
        self.unregister();
    }
}

/// Detecteert of er op exact deze monitor een fullscreen game of video actief is.
pub fn is_fullscreen_window_on_monitor(topbar_hwnd: HWND, monitor: &MonitorDescriptor) -> bool {
    unsafe {
        let fg = GetForegroundWindow();
        if fg.0.is_null() || fg == topbar_hwnd || !IsWindowVisible(fg).as_bool() {
            return false;
        }

        let mut fg_pid: u32 = 0;
        let _ = GetWindowThreadProcessId(fg, Some(&mut fg_pid));
        if fg_pid == 0 || fg_pid == GetCurrentProcessId() {
            return false;
        }

        let mut cls_buf = [0u16; 128];
        let cls_len = GetClassNameW(fg, &mut cls_buf) as usize;
        let class_name = String::from_utf16_lossy(&cls_buf[..cls_len]);
        if IGNORED_FULLSCREEN_CLASSES
            .iter()
            .any(|c| c.eq_ignore_ascii_case(&class_name))
        {
            return false;
        }

        let fg_mon = MonitorFromWindow(fg, MONITOR_DEFAULTTONEAREST);
        let bar_mon = MonitorFromWindow(topbar_hwnd, MONITOR_DEFAULTTONEAREST);
        if !bar_mon.0.is_null() && fg_mon != bar_mon {
            return false;
        }

        let mut rect = RECT::default();
        if GetWindowRect(fg, &mut rect).is_err() {
            return false;
        }

        let tol = 2;
        rect.left <= monitor.bounds.left + tol
            && rect.top <= monitor.bounds.top + tol
            && rect.right >= monitor.bounds.left + monitor.bounds.width - tol
            && rect.bottom >= monitor.bounds.top + monitor.bounds.height - tol
    }
}
`,
    },
    {
      path: 'src/win32/taskbar.rs',
      language: 'rust',
      summary: 'Veilig verbergen/herstellen van alle Windows 11-taakbalken met RAII Drop-guard en panic-hook',
      content: `use crate::win32::appbar::unregister_all_appbars_safe;
use std::panic;
use windows::core::w;
use windows::Win32::Foundation::HWND;
use windows::Win32::UI::WindowsAndMessaging::{
    FindWindowExW, FindWindowW, ShowWindow, SW_HIDE, SW_SHOW,
};

pub fn set_taskbars_hidden(hide: bool) {
    let cmd = if hide { SW_HIDE } else { SW_SHOW };
    unsafe {
        if let Ok(primary) = FindWindowW(w!("Shell_TrayWnd"), None) {
            if !primary.0.is_null() {
                let _ = ShowWindow(primary, cmd);
            }
        }

        let mut secondary = HWND(std::ptr::null_mut());
        for _ in 0..16 {
            match FindWindowExW(None, secondary, w!("Shell_SecondaryTrayWnd"), None) {
                Ok(found) if !found.0.is_null() => {
                    secondary = found;
                    let _ = ShowWindow(secondary, cmd);
                }
                _ => break,
            }
        }
    }
}

pub fn restore_all_taskbars_safe() {
    set_taskbars_hidden(false);
}

pub fn install_panic_restore_hook() {
    let previous = panic::take_hook();
    panic::set_hook(Box::new(move |info| {
        unregister_all_appbars_safe();
        restore_all_taskbars_safe();
        previous(info);
    }));
}

pub struct TaskbarFailsafeGuard {
    active: bool,
}

impl TaskbarFailsafeGuard {
    pub fn new(hide_taskbar: bool) -> Self {
        if hide_taskbar {
            set_taskbars_hidden(true);
        }
        Self {
            active: hide_taskbar,
        }
    }
}

impl Drop for TaskbarFailsafeGuard {
    fn drop(&mut self) {
        if self.active {
            restore_all_taskbars_safe();
        }
    }
}
`,
    },
    {
      path: 'src/win32/monitors.rs',
      language: 'rust',
      summary: 'Multi-monitor detectie (3+ beeldschermen) met PerMonitorV2 DPI-opvraging',
      content: `use crate::dock_engine::ScreenRect;
use windows::Win32::Foundation::{BOOL, LPARAM, RECT};
use windows::Win32::Graphics::Gdi::{
    EnumDisplayMonitors, GetMonitorInfoW, HDC, HMONITOR, MONITORINFOEXW,
};
use windows::Win32::UI::HiDpi::{GetDpiForMonitor, MDT_EFFECTIVE_DPI};
use windows::Win32::UI::WindowsAndMessaging::MONITORINFOF_PRIMARY;

#[derive(Debug, Clone)]
pub struct MonitorDescriptor {
    pub device_name: String,
    pub is_primary: bool,
    pub bounds: ScreenRect,
    pub work_area: ScreenRect,
    pub dpi_scale_percent: u32,
}

pub fn enumerate_monitors() -> Vec<MonitorDescriptor> {
    let mut list: Vec<MonitorDescriptor> = Vec::new();
    unsafe {
        let ptr = &mut list as *mut Vec<MonitorDescriptor>;
        let _ = EnumDisplayMonitors(HDC(std::ptr::null_mut()), None, Some(monitor_enum_cb), LPARAM(ptr as isize));
    }
    list.sort_by_key(|m| (m.bounds.left, m.bounds.top));
    list
}

unsafe extern "system" fn monitor_enum_cb(
    hmonitor: HMONITOR,
    _hdc: HDC,
    _clip: *mut RECT,
    data: LPARAM,
) -> BOOL {
    let list = &mut *(data.0 as *mut Vec<MonitorDescriptor>);
    let mut info = MONITORINFOEXW::default();
    info.monitorInfo.cbSize = std::mem::size_of::<MONITORINFOEXW>() as u32;

    if GetMonitorInfoW(hmonitor, &mut info.monitorInfo as *mut _ as *mut _).as_bool() {
        let raw_name = &info.szDevice;
        let len = raw_name.iter().position(|&c| c == 0).unwrap_or(raw_name.len());
        let device_name = String::from_utf16_lossy(&raw_name[..len]);

        let mut dpi_x: u32 = 96;
        let mut dpi_y: u32 = 96;
        let _ = GetDpiForMonitor(hmonitor, MDT_EFFECTIVE_DPI, &mut dpi_x, &mut dpi_y);
        let dpi_percent = ((dpi_x as f64 / 96.0) * 100.0).round().max(100.0) as u32;

        let rc = info.monitorInfo.rcMonitor;
        let wk = info.monitorInfo.rcWork;
        list.push(MonitorDescriptor {
            device_name,
            is_primary: (info.monitorInfo.dwFlags & MONITORINFOF_PRIMARY) != 0,
            bounds: ScreenRect {
                left: rc.left,
                top: rc.top,
                width: (rc.right - rc.left).max(1),
                height: (rc.bottom - rc.top).max(1),
            },
            work_area: ScreenRect {
                left: wk.left,
                top: wk.top,
                width: (wk.right - wk.left).max(1),
                height: (wk.bottom - wk.top).max(1),
            },
            dpi_scale_percent: dpi_percent,
        });
    }
    BOOL(1)
}
`,
    },
    {
      path: 'src/win32/shell_overlay.rs',
      language: 'rust',
      summary: 'Detectie van Windows Startmenu, Zoeken en Snelle instellingen zonder adminrechten voor automatisch wegduiken',
      content: `use std::path::Path;
use windows::core::PWSTR;
use windows::Win32::Foundation::{CloseHandle, RECT};
use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED};
use windows::Win32::System::Threading::{
    OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
};
use windows::Win32::UI::WindowsAndMessaging::{
    GetClassNameW, GetForegroundWindow, GetWindowRect, GetWindowThreadProcessId, IsWindowVisible,
};

const SHELL_OVERLAY_PROCESSES: &[&str] = &[
    "StartMenuExperienceHost",
    "SearchHost",
    "SearchApp",
    "SearchUI",
    "ShellExperienceHost",
    "ShellHost",
];

const IGNORED_DESKTOP_CLASSES: &[&str] = &[
    "Shell_TrayWnd",
    "Shell_SecondaryTrayWnd",
    "Progman",
    "WorkerW",
];

pub fn is_windows_shell_overlay_active() -> bool {
    unsafe {
        let fg = GetForegroundWindow();
        if fg.0.is_null() || !IsWindowVisible(fg).as_bool() {
            return false;
        }

        let mut cloaked: u32 = 0;
        if DwmGetWindowAttribute(
            fg,
            DWMWA_CLOAKED,
            &mut cloaked as *mut u32 as *mut _,
            std::mem::size_of::<u32>() as u32,
        )
        .is_ok()
            && cloaked != 0
        {
            return false;
        }

        let mut cls_buf = [0u16; 128];
        let cls_len = GetClassNameW(fg, &mut cls_buf) as usize;
        let class_name = String::from_utf16_lossy(&cls_buf[..cls_len]);
        if IGNORED_DESKTOP_CLASSES
            .iter()
            .any(|c| c.eq_ignore_ascii_case(&class_name))
        {
            return false;
        }

        let mut rect = RECT::default();
        if GetWindowRect(fg, &mut rect).is_err() {
            return false;
        }
        if (rect.right - rect.left) < 40 || (rect.bottom - rect.top) < 40 {
            return false;
        }

        let mut pid: u32 = 0;
        let _ = GetWindowThreadProcessId(fg, Some(&mut pid));
        if pid == 0 {
            return false;
        }

        let Some(proc_name) = query_process_name_limited(pid) else {
            return false;
        };

        if SHELL_OVERLAY_PROCESSES
            .iter()
            .any(|p| p.eq_ignore_ascii_case(&proc_name))
        {
            return true;
        }

        if proc_name.eq_ignore_ascii_case("explorer")
            && (class_name.eq_ignore_ascii_case("Xaml_WindowedPopupClass")
                || class_name.eq_ignore_ascii_case("TopLevelWindowForOverflowXamlIsland")
                || class_name.eq_ignore_ascii_case("ControlCenterWindow"))
        {
            return true;
        }

        false
    }
}

unsafe fn query_process_name_limited(pid: u32) -> Option<String> {
    let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
    let mut path_buf = [0u16; 1024];
    let mut size = path_buf.len() as u32;
    let ok = QueryFullProcessImageNameW(
        handle,
        PROCESS_NAME_WIN32,
        PWSTR(path_buf.as_mut_ptr()),
        &mut size,
    )
    .is_ok();
    let _ = CloseHandle(handle);

    if !ok || size == 0 {
        return None;
    }
    let full = String::from_utf16_lossy(&path_buf[..size as usize]);
    Path::new(&full)
        .file_stem()
        .map(|s| s.to_string_lossy().into_owned())
}
`,
    },
    {
      path: 'src/render/mod.rs',
      language: 'rust',
      summary: 'Direct2D + DirectComposition GPU-renderlaag voor Dock en AppBar bovenbalk',
      content: `#[cfg(windows)]
pub mod d2d_dock;
#[cfg(windows)]
pub mod d2d_topbar;
`,
    },
    {
      path: 'src/render/d2d_dock.rs',
      language: 'rust',
      summary: 'Raw Win32 + Direct2D + DirectComposition zwevend Liquid Glass Dock-venster met wegduik-timer en Ctrl+Shift+R hotkey',
      content: `use crate::dock_engine::{compute_dock_position_px, cubic_ease_out};
use crate::settings::{DockPlacement, DockSettings};
use crate::win32::monitors::MonitorDescriptor;
use crate::win32::shell_overlay::is_windows_shell_overlay_active;
use crate::win32::taskbar::restore_all_taskbars_safe;
use std::time::Instant;
use windows::core::{w, Interface, Result};
use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
use windows::Win32::Graphics::Direct2D::Common::{
    D2D1_ALPHA_MODE_PREMULTIPLIED, D2D1_COLOR_F, D2D1_PIXEL_FORMAT, D2D_RECT_F,
};
use windows::Win32::Graphics::Direct2D::{
    D2D1CreateFactory, ID2D1Device, ID2D1DeviceContext, ID2D1Factory1, D2D1_BITMAP_OPTIONS_CANNOT_DRAW,
    D2D1_BITMAP_OPTIONS_TARGET, D2D1_BITMAP_PROPERTIES1, D2D1_DEVICE_CONTEXT_OPTIONS_NONE,
    D2D1_FACTORY_TYPE_SINGLE_THREADED, D2D1_ROUNDED_RECT,
};
use windows::Win32::Graphics::Direct3D::D3D_DRIVER_TYPE_HARDWARE;
use windows::Win32::Graphics::Direct3D11::{
    D3D11CreateDevice, ID3D11Device, D3D11_CREATE_DEVICE_BGRA_SUPPORT, D3D11_SDK_VERSION,
};
use windows::Win32::Graphics::DirectComposition::{
    DCompositionCreateDevice, IDCompositionDevice, IDCompositionTarget, IDCompositionVisual,
};
use windows::Win32::Graphics::Dxgi::Common::{DXGI_ALPHA_MODE_PREMULTIPLIED, DXGI_FORMAT_B8G8R8A8_UNORM, DXGI_SAMPLE_DESC};
use windows::Win32::Graphics::Dxgi::{
    CreateDXGIFactory1, IDXGIDevice, IDXGIFactory2, IDXGISurface, IDXGISwapChain1, DXGI_PRESENT,
    DXGI_SCALING_STRETCH, DXGI_SWAP_CHAIN_DESC1, DXGI_SWAP_EFFECT_FLIP_SEQUENTIAL,
    DXGI_USAGE_RENDER_TARGET_OUTPUT,
};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::Input::KeyboardAndMouse::{
    RegisterHotKey, UnregisterHotKey, MOD_CONTROL, MOD_SHIFT,
};
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DestroyWindow, GetWindowLongPtrW, KillTimer, PostQuitMessage,
    RegisterClassW, SetTimer, SetWindowLongPtrW, SetWindowPos, ShowWindow, GWLP_USERDATA,
    HWND_TOPMOST, SWP_NOACTIVATE, SWP_NOSIZE, SW_SHOWNOACTIVATE, WM_DESTROY, WM_HOTKEY,
    WM_PAINT, WM_TIMER, WNDCLASSW, WS_EX_NOREDIRECTIONBITMAP, WS_EX_TOOLWINDOW, WS_EX_TOPMOST,
    WS_POPUP,
};

const HOTKEY_RESTORE_TASKBAR: i32 = 0x4D44;
const TIMER_OVERLAY_POLL: usize = 1;
const TIMER_ANIMATION_TICK: usize = 2;

struct DockWindowState {
    settings: DockSettings,
    monitor: MonitorDescriptor,
    width_px: i32,
    height_px: i32,
    ducked_for_overlay: bool,
    visibility_progress: f64,
    anim_from: f64,
    anim_to: f64,
    anim_started: Instant,
    d2d_context: ID2D1DeviceContext,
    swap_chain: IDXGISwapChain1,
    dcomp_device: IDCompositionDevice,
    _dcomp_target: IDCompositionTarget,
    _dcomp_visual: IDCompositionVisual,
}

pub struct D2dDockWindow {
    hwnd: HWND,
}

impl D2dDockWindow {
    pub fn create(settings: DockSettings, monitor: MonitorDescriptor) -> Result<Self> {
        let dpi_scale = (monitor.dpi_scale_percent as f64 / 100.0).max(1.0);
        let item_count = (settings.pinned_items.len().max(5) + 3) as f64;
        let icon_dip = settings.icon_size;
        let pad_dip = settings.dock_padding;
        let gap_dip = settings.icon_spacing;

        let (width_dip, height_dip) = match settings.placement {
            DockPlacement::Bottom => (
                item_count * (icon_dip + gap_dip) + pad_dip * 2.0,
                icon_dip + pad_dip * 2.0 + 10.0,
            ),
            DockPlacement::Left | DockPlacement::Right => (
                icon_dip + pad_dip * 2.0 + 10.0,
                item_count * (icon_dip + gap_dip) + pad_dip * 2.0,
            ),
        };

        let width_px = (width_dip * dpi_scale).round() as i32;
        let height_px = (height_dip * dpi_scale).round() as i32;
        let offset_px = (settings.edge_offset * dpi_scale).round() as i32;
        let top_bar_px = if settings.show_top_menu_bar {
            (30.0 * dpi_scale).round() as i32
        } else {
            0
        };
        let area = if settings.hide_windows_taskbar {
            monitor.bounds
        } else {
            monitor.work_area
        };
        let (pos_x, pos_y) = compute_dock_position_px(
            area,
            monitor.bounds,
            width_px,
            height_px,
            settings.placement,
            offset_px,
            top_bar_px,
        );

        unsafe {
            let hinstance = GetModuleHandleW(None)?;
            let class_name = w!("MacDockRustD2DWindow");
            let wc = WNDCLASSW {
                lpfnWndProc: Some(dock_wnd_proc),
                hInstance: hinstance.into(),
                lpszClassName: class_name,
                ..Default::default()
            };
            RegisterClassW(&wc);

            let hwnd = CreateWindowExW(
                WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOREDIRECTIONBITMAP,
                class_name,
                w!("MacDock"),
                WS_POPUP,
                pos_x,
                pos_y,
                width_px,
                height_px,
                None,
                None,
                hinstance,
                None,
            )?;

            let (d2d_context, swap_chain, dcomp_device, dcomp_target, dcomp_visual) =
                init_direct2d_and_dcomp(hwnd, width_px as u32, height_px as u32, dpi_scale as f32)?;

            let state = Box::new(DockWindowState {
                settings,
                monitor,
                width_px,
                height_px,
                ducked_for_overlay: false,
                visibility_progress: 1.0,
                anim_from: 1.0,
                anim_to: 1.0,
                anim_started: Instant::now(),
                d2d_context,
                swap_chain,
                dcomp_device,
                _dcomp_target: dcomp_target,
                _dcomp_visual: dcomp_visual,
            });

            render_dock_frame(&state)?;
            SetWindowLongPtrW(hwnd, GWLP_USERDATA, Box::into_raw(state) as isize);

            // Ctrl+Shift+R noodherstel voor Windows-taakbalk
            let _ = RegisterHotKey(hwnd, HOTKEY_RESTORE_TASKBAR, MOD_CONTROL | MOD_SHIFT, 0x52);
            let _ = SetTimer(hwnd, TIMER_OVERLAY_POLL, 120, None);
            let _ = ShowWindow(hwnd, SW_SHOWNOACTIVATE);

            Ok(Self { hwnd })
        }
    }
}

impl Drop for D2dDockWindow {
    fn drop(&mut self) {
        unsafe {
            let _ = UnregisterHotKey(self.hwnd, HOTKEY_RESTORE_TASKBAR);
            let _ = DestroyWindow(self.hwnd);
        }
    }
}

unsafe fn init_direct2d_and_dcomp(
    hwnd: HWND,
    width: u32,
    height: u32,
    dpi_scale: f32,
) -> Result<(
    ID2D1DeviceContext,
    IDXGISwapChain1,
    IDCompositionDevice,
    IDCompositionTarget,
    IDCompositionVisual,
)> {
    let mut d3d_device: Option<ID3D11Device> = None;
    D3D11CreateDevice(
        None,
        D3D_DRIVER_TYPE_HARDWARE,
        None,
        D3D11_CREATE_DEVICE_BGRA_SUPPORT,
        None,
        D3D11_SDK_VERSION,
        Some(&mut d3d_device),
        None,
        None,
    )?;
    let d3d_device = d3d_device.unwrap();
    let dxgi_device: IDXGIDevice = d3d_device.cast()?;

    let d2d_factory: ID2D1Factory1 =
        D2D1CreateFactory(D2D1_FACTORY_TYPE_SINGLE_THREADED, None)?;
    let d2d_device: ID2D1Device = d2d_factory.CreateDevice(&dxgi_device)?;
    let d2d_context = d2d_device.CreateDeviceContext(D2D1_DEVICE_CONTEXT_OPTIONS_NONE)?;
    d2d_context.SetDpi(96.0 * dpi_scale, 96.0 * dpi_scale);

    let dxgi_factory: IDXGIFactory2 = CreateDXGIFactory1()?;
    let desc = DXGI_SWAP_CHAIN_DESC1 {
        Width: width.max(1),
        Height: height.max(1),
        Format: DXGI_FORMAT_B8G8R8A8_UNORM,
        SampleDesc: DXGI_SAMPLE_DESC {
            Count: 1,
            Quality: 0,
        },
        BufferUsage: DXGI_USAGE_RENDER_TARGET_OUTPUT,
        BufferCount: 2,
        Scaling: DXGI_SCALING_STRETCH,
        SwapEffect: DXGI_SWAP_EFFECT_FLIP_SEQUENTIAL,
        AlphaMode: DXGI_ALPHA_MODE_PREMULTIPLIED,
        ..Default::default()
    };
    let swap_chain = dxgi_factory.CreateSwapChainForComposition(&dxgi_device, &desc, None)?;

    let surface: IDXGISurface = swap_chain.GetBuffer(0)?;
    let bmp_props = D2D1_BITMAP_PROPERTIES1 {
        pixelFormat: D2D1_PIXEL_FORMAT {
            format: DXGI_FORMAT_B8G8R8A8_UNORM,
            alphaMode: D2D1_ALPHA_MODE_PREMULTIPLIED,
        },
        dpiX: 96.0 * dpi_scale,
        dpiY: 96.0 * dpi_scale,
        bitmapOptions: D2D1_BITMAP_OPTIONS_TARGET | D2D1_BITMAP_OPTIONS_CANNOT_DRAW,
        ..Default::default()
    };
    let target_bitmap = d2d_context.CreateBitmapFromDxgiSurface(&surface, Some(&bmp_props))?;
    d2d_context.SetTarget(&target_bitmap);

    let dcomp_device: IDCompositionDevice = DCompositionCreateDevice(&dxgi_device)?;
    let dcomp_target = dcomp_device.CreateTargetForHwnd(hwnd, true)?;
    let dcomp_visual = dcomp_device.CreateVisual()?;
    dcomp_visual.SetContent(&swap_chain)?;
    dcomp_target.SetRoot(&dcomp_visual)?;
    dcomp_device.Commit()?;

    Ok((
        d2d_context,
        swap_chain,
        dcomp_device,
        dcomp_target,
        dcomp_visual,
    ))
}

unsafe fn render_dock_frame(state: &DockWindowState) -> Result<()> {
    let ctx = &state.d2d_context;
    let dpi_scale = (state.monitor.dpi_scale_percent as f32 / 100.0).max(1.0);
    let w = state.width_px as f32 / dpi_scale;
    let h = state.height_px as f32 / dpi_scale;
    let radius = state.settings.corner_radius as f32;
    let vis = state.visibility_progress as f32;

    ctx.BeginDraw();
    ctx.Clear(Some(&D2D1_COLOR_F {
        r: 0.0,
        g: 0.0,
        b: 0.0,
        a: 0.0,
    }));

    if vis > 0.01 {
        let base_alpha = (state.settings.opacity as f32 * vis).clamp(0.0, 1.0);
        let fill_color = if state.settings.dark_mode {
            D2D1_COLOR_F {
                r: 0.08 * base_alpha,
                g: 0.10 * base_alpha,
                b: 0.14 * base_alpha,
                a: base_alpha * 0.86,
            }
        } else {
            D2D1_COLOR_F {
                r: 0.96 * base_alpha,
                g: 0.97 * base_alpha,
                b: 0.99 * base_alpha,
                a: base_alpha * 0.88,
            }
        };
        let border_color = D2D1_COLOR_F {
            r: 1.0 * vis,
            g: 1.0 * vis,
            b: 1.0 * vis,
            a: 0.24 * vis,
        };

        let fill_brush = ctx.CreateSolidColorBrush(&fill_color, None)?;
        let border_brush = ctx.CreateSolidColorBrush(&border_color, None)?;

        let pill = D2D1_ROUNDED_RECT {
            rect: D2D_RECT_F {
                left: 1.0,
                top: 1.0,
                right: (w - 1.0).max(2.0),
                bottom: (h - 1.0).max(2.0),
            },
            radiusX: radius,
            radiusY: radius,
        };
        ctx.FillRoundedRectangle(&pill, &fill_brush);
        ctx.DrawRoundedRectangle(&pill, &border_brush, 1.0, None);

        // Icon-tegel placeholders (in volledige fase gekoppeld aan WIC/HICON Direct2D-bitmaps)
        let icon_sz = state.settings.icon_size as f32;
        let pad = state.settings.dock_padding as f32;
        let gap = state.settings.icon_spacing as f32;
        let tile_color = D2D1_COLOR_F {
            r: 0.22 * vis,
            g: 0.52 * vis,
            b: 0.96 * vis,
            a: 0.88 * vis,
        };
        let tile_brush = ctx.CreateSolidColorBrush(&tile_color, None)?;
        let count = state.settings.pinned_items.len().max(5);
        for idx in 0..count {
            let offset = pad + idx as f32 * (icon_sz + gap);
            let tile_rect = match state.settings.placement {
                DockPlacement::Bottom => D2D_RECT_F {
                    left: offset,
                    top: pad,
                    right: offset + icon_sz,
                    bottom: pad + icon_sz,
                },
                DockPlacement::Left | DockPlacement::Right => D2D_RECT_F {
                    left: pad,
                    top: offset,
                    right: pad + icon_sz,
                    bottom: offset + icon_sz,
                },
            };
            let tile_rr = D2D1_ROUNDED_RECT {
                rect: tile_rect,
                radiusX: icon_sz * 0.24,
                radiusY: icon_sz * 0.24,
            };
            ctx.FillRoundedRectangle(&tile_rr, &tile_brush);
        }
    }

    ctx.EndDraw(None, None)?;
    state.swap_chain.Present(1, DXGI_PRESENT(0)).ok()?;
    state.dcomp_device.Commit()?;
    Ok(())
}

unsafe extern "system" fn dock_wnd_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    let ptr = GetWindowLongPtrW(hwnd, GWLP_USERDATA) as *mut DockWindowState;

    match msg {
        WM_HOTKEY if wparam.0 as i32 == HOTKEY_RESTORE_TASKBAR => {
            restore_all_taskbars_safe();
            return LRESULT(0);
        }
        WM_TIMER if !ptr.is_null() => {
            let state = &mut *ptr;
            if wparam.0 == TIMER_OVERLAY_POLL && state.settings.duck_dock_for_windows_shell_overlays
            {
                let should_duck = is_windows_shell_overlay_active();
                if should_duck != state.ducked_for_overlay {
                    state.ducked_for_overlay = should_duck;
                    state.anim_from = state.visibility_progress;
                    state.anim_to = if should_duck { 0.0 } else { 1.0 };
                    state.anim_started = Instant::now();
                    let _ = SetTimer(hwnd, TIMER_ANIMATION_TICK, 16, None);
                }
            } else if wparam.0 == TIMER_ANIMATION_TICK {
                let dur_ms = state.settings.auto_hide_duration_ms.max(120) as f64;
                let t = (state.anim_started.elapsed().as_secs_f64() * 1000.0 / dur_ms)
                    .clamp(0.0, 1.0);
                let eased = cubic_ease_out(t);
                state.visibility_progress =
                    state.anim_from + (state.anim_to - state.anim_from) * eased;

                let dpi_scale = (state.monitor.dpi_scale_percent as f64 / 100.0).max(1.0);
                let offset_px = (state.settings.edge_offset * dpi_scale).round() as i32;
                let top_bar_px = if state.settings.show_top_menu_bar {
                    (30.0 * dpi_scale).round() as i32
                } else {
                    0
                };
                let area = if state.settings.hide_windows_taskbar {
                    state.monitor.bounds
                } else {
                    state.monitor.work_area
                };
                let (mut bx, mut by) = compute_dock_position_px(
                    area,
                    state.monitor.bounds,
                    state.width_px,
                    state.height_px,
                    state.settings.placement,
                    offset_px,
                    top_bar_px,
                );
                let slide = ((1.0 - state.visibility_progress) * 110.0 * dpi_scale).round() as i32;
                match state.settings.placement {
                    DockPlacement::Bottom => by += slide,
                    DockPlacement::Left => bx -= slide,
                    DockPlacement::Right => bx += slide,
                }
                let _ = SetWindowPos(hwnd, HWND_TOPMOST, bx, by, 0, 0, SWP_NOSIZE | SWP_NOACTIVATE);
                let _ = render_dock_frame(state);
                if t >= 1.0 {
                    let _ = KillTimer(hwnd, TIMER_ANIMATION_TICK);
                }
            }
            return LRESULT(0);
        }
        WM_PAINT if !ptr.is_null() => {
            let state = &*ptr;
            let _ = render_dock_frame(state);
        }
        WM_DESTROY => {
            if !ptr.is_null() {
                drop(Box::from_raw(ptr));
                SetWindowLongPtrW(hwnd, GWLP_USERDATA, 0);
            }
            restore_all_taskbars_safe();
            PostQuitMessage(0);
            return LRESULT(0);
        }
        _ => {}
    }
    DefWindowProcW(hwnd, msg, wparam, lparam)
}
`,
    },
    {
      path: 'src/render/d2d_topbar.rs',
      language: 'rust',
      summary: 'Direct2D + DirectComposition macOS-bovenbalk geregistreerd als Windows AppBar (ABE_TOP) met fullscreen auto-hide',
      content: `use crate::settings::DockSettings;
use crate::win32::appbar::{is_fullscreen_window_on_monitor, TopBarAppBar};
use crate::win32::monitors::{enumerate_monitors, MonitorDescriptor};
use windows::core::{w, Interface, Result};
use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
use windows::Win32::Graphics::Direct2D::Common::{
    D2D1_ALPHA_MODE_PREMULTIPLIED, D2D1_COLOR_F, D2D1_PIXEL_FORMAT, D2D_RECT_F,
};
use windows::Win32::Graphics::Direct2D::{
    D2D1CreateFactory, ID2D1Device, ID2D1DeviceContext, ID2D1Factory1, D2D1_BITMAP_OPTIONS_CANNOT_DRAW,
    D2D1_BITMAP_OPTIONS_TARGET, D2D1_BITMAP_PROPERTIES1, D2D1_DEVICE_CONTEXT_OPTIONS_NONE,
    D2D1_FACTORY_TYPE_SINGLE_THREADED, D2D1_ROUNDED_RECT,
};
use windows::Win32::Graphics::Direct3D::D3D_DRIVER_TYPE_HARDWARE;
use windows::Win32::Graphics::Direct3D11::{
    D3D11CreateDevice, ID3D11Device, D3D11_CREATE_DEVICE_BGRA_SUPPORT, D3D11_SDK_VERSION,
};
use windows::Win32::Graphics::DirectComposition::{
    DCompositionCreateDevice, IDCompositionDevice, IDCompositionTarget, IDCompositionVisual,
};
use windows::Win32::Graphics::Dxgi::Common::{
    DXGI_ALPHA_MODE_PREMULTIPLIED, DXGI_FORMAT_B8G8R8A8_UNORM, DXGI_SAMPLE_DESC,
};
use windows::Win32::Graphics::Dxgi::{
    CreateDXGIFactory1, IDXGIDevice, IDXGIFactory2, IDXGISurface, IDXGISwapChain1, DXGI_PRESENT,
    DXGI_SCALING_STRETCH, DXGI_SWAP_CHAIN_DESC1, DXGI_SWAP_CHAIN_FLAG,
    DXGI_SWAP_EFFECT_FLIP_SEQUENTIAL, DXGI_USAGE_RENDER_TARGET_OUTPUT,
};
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::Shell::{ABN_FULLSCREENAPP, ABN_POSCHANGED};
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DestroyWindow, GetWindowLongPtrW, KillTimer, RegisterClassW,
    SetTimer, SetWindowLongPtrW, SetWindowPos, ShowWindow, GWLP_USERDATA, HWND_BOTTOM,
    HWND_TOPMOST, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SW_HIDE, SW_SHOWNOACTIVATE, WM_DESTROY,
    WM_DISPLAYCHANGE, WM_DPICHANGED, WM_PAINT, WM_TIMER, WNDCLASSW, WS_EX_NOREDIRECTIONBITMAP,
    WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_POPUP,
};

pub const TOP_BAR_HEIGHT_DIP: f64 = 30.0;
const TIMER_FULLSCREEN_SANITY: usize = 101;

struct TopBarWindowState {
    settings: DockSettings,
    monitor: MonitorDescriptor,
    width_px: i32,
    height_px: i32,
    appbar: Option<TopBarAppBar>,
    fullscreen_hidden: bool,
    d2d_context: ID2D1DeviceContext,
    swap_chain: IDXGISwapChain1,
    dcomp_device: IDCompositionDevice,
    _dcomp_target: IDCompositionTarget,
    _dcomp_visual: IDCompositionVisual,
}

pub struct D2dTopBarWindow {
    hwnd: HWND,
}

impl D2dTopBarWindow {
    pub fn create(settings: DockSettings, monitor: MonitorDescriptor) -> Result<Self> {
        let dpi_scale = (monitor.dpi_scale_percent as f64 / 100.0).max(1.0);
        let initial_width = monitor.bounds.width.max(1);
        let initial_height = (TOP_BAR_HEIGHT_DIP * dpi_scale).round().max(24.0) as i32;

        unsafe {
            let hinstance = GetModuleHandleW(None)?;
            let class_name = w!("MacDockRustTopBarWindow");
            let wc = WNDCLASSW {
                lpfnWndProc: Some(topbar_wnd_proc),
                hInstance: hinstance.into(),
                lpszClassName: class_name,
                ..Default::default()
            };
            RegisterClassW(&wc);

            let hwnd = CreateWindowExW(
                WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOREDIRECTIONBITMAP,
                class_name,
                w!("MacDock TopBar"),
                WS_POPUP,
                monitor.bounds.left,
                monitor.bounds.top,
                initial_width,
                initial_height,
                None,
                None,
                hinstance,
                None,
            )?;

            let appbar = TopBarAppBar::register(hwnd, &monitor, TOP_BAR_HEIGHT_DIP);
            let (width_px, height_px) = if let Some(ref ab) = appbar {
                let rc = ab.last_rect();
                ((rc.right - rc.left).max(1), (rc.bottom - rc.top).max(1))
            } else {
                (initial_width, initial_height)
            };

            let (d2d_context, swap_chain, dcomp_device, dcomp_target, dcomp_visual) =
                init_topbar_d2d(hwnd, width_px as u32, height_px as u32, dpi_scale as f32)?;

            let state = Box::new(TopBarWindowState {
                settings,
                monitor,
                width_px,
                height_px,
                appbar,
                fullscreen_hidden: false,
                d2d_context,
                swap_chain,
                dcomp_device,
                _dcomp_target: dcomp_target,
                _dcomp_visual: dcomp_visual,
            });

            render_topbar_frame(&state)?;
            SetWindowLongPtrW(hwnd, GWLP_USERDATA, Box::into_raw(state) as isize);
            let _ = SetTimer(hwnd, TIMER_FULLSCREEN_SANITY, 1000, None);
            let _ = ShowWindow(hwnd, SW_SHOWNOACTIVATE);

            Ok(Self { hwnd })
        }
    }
}

impl Drop for D2dTopBarWindow {
    fn drop(&mut self) {
        unsafe {
            let _ = KillTimer(self.hwnd, TIMER_FULLSCREEN_SANITY);
            let _ = DestroyWindow(self.hwnd);
        }
    }
}

unsafe fn init_topbar_d2d(
    hwnd: HWND,
    width: u32,
    height: u32,
    dpi_scale: f32,
) -> Result<(
    ID2D1DeviceContext,
    IDXGISwapChain1,
    IDCompositionDevice,
    IDCompositionTarget,
    IDCompositionVisual,
)> {
    let mut d3d_device: Option<ID3D11Device> = None;
    D3D11CreateDevice(
        None,
        D3D_DRIVER_TYPE_HARDWARE,
        None,
        D3D11_CREATE_DEVICE_BGRA_SUPPORT,
        None,
        D3D11_SDK_VERSION,
        Some(&mut d3d_device),
        None,
        None,
    )?;
    let d3d_device = d3d_device.unwrap();
    let dxgi_device: IDXGIDevice = d3d_device.cast()?;

    let d2d_factory: ID2D1Factory1 =
        D2D1CreateFactory(D2D1_FACTORY_TYPE_SINGLE_THREADED, None)?;
    let d2d_device: ID2D1Device = d2d_factory.CreateDevice(&dxgi_device)?;
    let d2d_context = d2d_device.CreateDeviceContext(D2D1_DEVICE_CONTEXT_OPTIONS_NONE)?;
    d2d_context.SetDpi(96.0 * dpi_scale, 96.0 * dpi_scale);

    let dxgi_factory: IDXGIFactory2 = CreateDXGIFactory1()?;
    let desc = DXGI_SWAP_CHAIN_DESC1 {
        Width: width.max(1),
        Height: height.max(1),
        Format: DXGI_FORMAT_B8G8R8A8_UNORM,
        SampleDesc: DXGI_SAMPLE_DESC {
            Count: 1,
            Quality: 0,
        },
        BufferUsage: DXGI_USAGE_RENDER_TARGET_OUTPUT,
        BufferCount: 2,
        Scaling: DXGI_SCALING_STRETCH,
        SwapEffect: DXGI_SWAP_EFFECT_FLIP_SEQUENTIAL,
        AlphaMode: DXGI_ALPHA_MODE_PREMULTIPLIED,
        ..Default::default()
    };
    let swap_chain = dxgi_factory.CreateSwapChainForComposition(&dxgi_device, &desc, None)?;
    bind_swap_chain_target(&d2d_context, &swap_chain, dpi_scale)?;

    let dcomp_device: IDCompositionDevice = DCompositionCreateDevice(&dxgi_device)?;
    let dcomp_target = dcomp_device.CreateTargetForHwnd(hwnd, true)?;
    let dcomp_visual = dcomp_device.CreateVisual()?;
    dcomp_visual.SetContent(&swap_chain)?;
    dcomp_target.SetRoot(&dcomp_visual)?;
    dcomp_device.Commit()?;

    Ok((
        d2d_context,
        swap_chain,
        dcomp_device,
        dcomp_target,
        dcomp_visual,
    ))
}

unsafe fn bind_swap_chain_target(
    d2d_context: &ID2D1DeviceContext,
    swap_chain: &IDXGISwapChain1,
    dpi_scale: f32,
) -> Result<()> {
    let surface: IDXGISurface = swap_chain.GetBuffer(0)?;
    let bmp_props = D2D1_BITMAP_PROPERTIES1 {
        pixelFormat: D2D1_PIXEL_FORMAT {
            format: DXGI_FORMAT_B8G8R8A8_UNORM,
            alphaMode: D2D1_ALPHA_MODE_PREMULTIPLIED,
        },
        dpiX: 96.0 * dpi_scale,
        dpiY: 96.0 * dpi_scale,
        bitmapOptions: D2D1_BITMAP_OPTIONS_TARGET | D2D1_BITMAP_OPTIONS_CANNOT_DRAW,
        ..Default::default()
    };
    let target_bitmap = d2d_context.CreateBitmapFromDxgiSurface(&surface, Some(&bmp_props))?;
    d2d_context.SetTarget(&target_bitmap);
    d2d_context.SetDpi(96.0 * dpi_scale, 96.0 * dpi_scale);
    Ok(())
}

unsafe fn resize_topbar_if_needed(state: &mut TopBarWindowState, new_w: i32, new_h: i32) -> Result<()> {
    let w = new_w.max(1);
    let h = new_h.max(1);
    if w == state.width_px && h == state.height_px {
        return Ok(());
    }
    state.width_px = w;
    state.height_px = h;
    state.d2d_context.SetTarget(None);
    state.swap_chain.ResizeBuffers(
        2,
        w as u32,
        h as u32,
        DXGI_FORMAT_B8G8R8A8_UNORM,
        DXGI_SWAP_CHAIN_FLAG(0),
    )?;
    let dpi_scale = (state.monitor.dpi_scale_percent as f32 / 100.0).max(1.0);
    bind_swap_chain_target(&state.d2d_context, &state.swap_chain, dpi_scale)?;
    Ok(())
}

unsafe fn render_topbar_frame(state: &TopBarWindowState) -> Result<()> {
    let ctx = &state.d2d_context;
    let dpi_scale = (state.monitor.dpi_scale_percent as f32 / 100.0).max(1.0);
    let w = state.width_px as f32 / dpi_scale;
    let h = state.height_px as f32 / dpi_scale;

    ctx.BeginDraw();
    ctx.Clear(Some(&D2D1_COLOR_F {
        r: 0.0,
        g: 0.0,
        b: 0.0,
        a: 0.0,
    }));

    let alpha = state.settings.opacity.clamp(0.55, 0.96) as f32;
    let bg_color = if state.settings.dark_mode {
        D2D1_COLOR_F {
            r: 0.06 * alpha,
            g: 0.08 * alpha,
            b: 0.12 * alpha,
            a: alpha * 0.88,
        }
    } else {
        D2D1_COLOR_F {
            r: 0.95 * alpha,
            g: 0.96 * alpha,
            b: 0.98 * alpha,
            a: alpha * 0.90,
        }
    };
    let hairline_color = if state.settings.dark_mode {
        D2D1_COLOR_F {
            r: 1.0,
            g: 1.0,
            b: 1.0,
            a: 0.14,
        }
    } else {
        D2D1_COLOR_F {
            r: 0.08,
            g: 0.10,
            b: 0.14,
            a: 0.14,
        }
    };
    let accent_color = D2D1_COLOR_F {
        r: 0.28,
        g: 0.56,
        b: 0.98,
        a: 0.92,
    };

    let bg_brush = ctx.CreateSolidColorBrush(&bg_color, None)?;
    let hairline_brush = ctx.CreateSolidColorBrush(&hairline_color, None)?;
    let accent_brush = ctx.CreateSolidColorBrush(&accent_color, None)?;

    ctx.FillRectangle(
        &D2D_RECT_F {
            left: 0.0,
            top: 0.0,
            right: w,
            bottom: h,
        },
        &bg_brush,
    );
    ctx.FillRectangle(
        &D2D_RECT_F {
            left: 0.0,
            top: (h - 1.0).max(0.0),
            right: w,
            bottom: h,
        },
        &hairline_brush,
    );

    // Subtiele macOS-stijl statuspillen links en rechts
    let left_pill = D2D1_ROUNDED_RECT {
        rect: D2D_RECT_F {
            left: 14.0,
            top: (h - 10.0) * 0.5,
            right: 24.0,
            bottom: (h + 10.0) * 0.5,
        },
        radiusX: 5.0,
        radiusY: 5.0,
    };
    ctx.FillRoundedRectangle(&left_pill, &accent_brush);

    ctx.EndDraw(None, None)?;
    state.swap_chain.Present(1, DXGI_PRESENT(0)).ok()?;
    state.dcomp_device.Commit()?;
    Ok(())
}

unsafe fn set_fullscreen_hidden(hwnd: HWND, state: &mut TopBarWindowState, hide: bool) {
    if state.fullscreen_hidden == hide {
        return;
    }
    state.fullscreen_hidden = hide;

    // Belangrijk: roep hier GEEN ABM_REMOVE aan zodat gemaximaliseerde achtergrondvensters
    // niet verspringen tijdens fullscreen video of games.
    if hide {
        let _ = SetWindowPos(
            hwnd,
            HWND_BOTTOM,
            0,
            0,
            0,
            0,
            SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
        );
        let _ = ShowWindow(hwnd, SW_HIDE);
    } else {
        let _ = ShowWindow(hwnd, SW_SHOWNOACTIVATE);
        if let Some(ref appbar) = state.appbar {
            let rc = appbar.last_rect();
            let width = (rc.right - rc.left).max(1);
            let height = (rc.bottom - rc.top).max(1);
            let _ = SetWindowPos(hwnd, HWND_TOPMOST, rc.left, rc.top, width, height, SWP_NOACTIVATE);
        } else {
            let _ = SetWindowPos(
                hwnd,
                HWND_TOPMOST,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
            );
        }
        let _ = render_topbar_frame(state);
    }
}

unsafe fn refresh_topbar_layout(hwnd: HWND, state: &mut TopBarWindowState) {
    let monitors = enumerate_monitors();
    if let Some(updated) = monitors
        .into_iter()
        .find(|m| m.device_name.eq_ignore_ascii_case(&state.monitor.device_name))
    {
        state.monitor = updated;
    }

    if let Some(ref mut appbar) = state.appbar {
        let rc = appbar.update_position(&state.monitor, TOP_BAR_HEIGHT_DIP);
        let new_w = (rc.right - rc.left).max(1);
        let new_h = (rc.bottom - rc.top).max(1);
        let _ = resize_topbar_if_needed(state, new_w, new_h);
    }
    if state.fullscreen_hidden {
        let _ = ShowWindow(hwnd, SW_HIDE);
    } else {
        let _ = render_topbar_frame(state);
    }
}

unsafe extern "system" fn topbar_wnd_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    let ptr = GetWindowLongPtrW(hwnd, GWLP_USERDATA) as *mut TopBarWindowState;

    if !ptr.is_null() {
        let state = &mut *ptr;
        let appbar_msg = state.appbar.as_ref().map(|ab| ab.callback_msg());
        if appbar_msg == Some(msg) {
            match wparam.0 as u32 {
                ABN_POSCHANGED => {
                    refresh_topbar_layout(hwnd, state);
                }
                ABN_FULLSCREENAPP => {
                    let entering = lparam.0 != 0;
                    let hide = if entering {
                        is_fullscreen_window_on_monitor(hwnd, &state.monitor)
                    } else {
                        false
                    };
                    set_fullscreen_hidden(hwnd, state, hide);
                }
                _ => {}
            }
            return LRESULT(0);
        }
    }

    match msg {
        WM_TIMER if !ptr.is_null() && wparam.0 == TIMER_FULLSCREEN_SANITY => {
            let state = &mut *ptr;
            let fs_active = is_fullscreen_window_on_monitor(hwnd, &state.monitor);
            if fs_active != state.fullscreen_hidden {
                set_fullscreen_hidden(hwnd, state, fs_active);
            }
            return LRESULT(0);
        }
        WM_DPICHANGED | WM_DISPLAYCHANGE if !ptr.is_null() => {
            let state = &mut *ptr;
            refresh_topbar_layout(hwnd, state);
            return LRESULT(0);
        }
        WM_PAINT if !ptr.is_null() => {
            let state = &*ptr;
            let _ = render_topbar_frame(state);
        }
        WM_DESTROY => {
            if !ptr.is_null() {
                drop(Box::from_raw(ptr));
                SetWindowLongPtrW(hwnd, GWLP_USERDATA, 0);
            }
            return LRESULT(0);
        }
        _ => {}
    }

    DefWindowProcW(hwnd, msg, wparam, lparam)
}
`,
    },
    {
      path: '.github/workflows/build-windows.yml',
      language: 'yaml',
      summary: 'GitHub Actions workflow op windows-latest voor cargo test, release .exe Artifact en automatische latest Release bij elke push',
      content: `name: Build MacDock Rust (Windows 11)

on:
  push:
    branches: [ main, master ]
    tags: [ 'v*' ]
  pull_request:
    branches: [ main, master ]
  workflow_dispatch:

permissions:
  contents: write

concurrency:
  group: macdock-rust-\${{ github.ref }}
  cancel-in-progress: true

jobs:
  build-windows:
    name: Build Rust MacDock-Rust.exe (Windows 11)
    runs-on: windows-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4
        with:
          fetch-depth: 0

      - name: Install Rust MSVC toolchain
        uses: dtolnay/rust-toolchain@stable
        with:
          targets: x86_64-pc-windows-msvc

      - name: Cache Cargo dependencies
        uses: Swatinem/rust-cache@v2

      - name: Run unit tests
        run: cargo test

      - name: Build Windows 11 release executable
        run: cargo build --release --target x86_64-pc-windows-msvc

      - name: Package MacDock-Rust.exe & ZIP
        shell: pwsh
        run: |
          New-Item -ItemType Directory -Force -Path dist/zip-stage | Out-Null
          Copy-Item "target/x86_64-pc-windows-msvc/release/macdock.exe" "dist/MacDock-Rust.exe"
          Copy-Item "dist/MacDock-Rust.exe" "dist/zip-stage/MacDock-Rust.exe"
          Copy-Item "Herstel-Windows-Taakbalk.bat" "dist/zip-stage/Herstel-Windows-Taakbalk.bat"
          Copy-Item "README-RUST.md" "dist/zip-stage/README-RUST.md"
          Compress-Archive -Path "dist/zip-stage/*" -DestinationPath "dist/MacDock-Rust-Windows11.zip" -Force

      - name: Upload Rust Windows .exe Artifact
        uses: actions/upload-artifact@v4
        with:
          name: MacDock-Rust-Windows11
          path: |
            dist/MacDock-Rust.exe
            dist/MacDock-Rust-Windows11.zip

      - name: Prepare release tag
        if: github.event_name != 'pull_request'
        id: meta
        shell: bash
        run: |
          SHORT_SHA="\${GITHUB_SHA::7}"
          if [[ "\${GITHUB_REF}" == refs/tags/v* ]]; then
            TAG="\${GITHUB_REF_NAME}"
            TITLE="MacDock Rust voor Windows 11 (\${TAG})"
          else
            TAG="latest"
            TITLE="MacDock Rust voor Windows 11 — Nieuwste build (\${SHORT_SHA})"
            git config user.name "github-actions[bot]"
            git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
            git tag -f latest "\${GITHUB_SHA}"
            git push -f origin refs/tags/latest
          fi
          echo "tag=\${TAG}" >> "\${GITHUB_OUTPUT}"
          echo "title=\${TITLE}" >> "\${GITHUB_OUTPUT}"

      - name: Publish GitHub Release (latest / tag)
        if: github.event_name != 'pull_request'
        uses: softprops/action-gh-release@v2
        with:
          tag_name: \${{ steps.meta.outputs.tag }}
          name: \${{ steps.meta.outputs.title }}
          make_latest: true
          files: |
            dist/MacDock-Rust.exe
            dist/MacDock-Rust-Windows11.zip
`,
    },
    {
      path: 'Herstel-Windows-Taakbalk.bat',
      language: 'batch',
      summary: 'Zelfstandig noodherstel-script dat alle Windows 11-taakbalken direct weer zichtbaar maakt',
      content: `@echo off
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -Command "Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public class TbRestore { [DllImport(\\"user32.dll\\", CharSet=CharSet.Auto)] public static extern IntPtr FindWindow(string cls, string title); [DllImport(\\"user32.dll\\", CharSet=CharSet.Auto)] public static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string cls, string title); [DllImport(\\"user32.dll\\")] public static extern bool ShowWindow(IntPtr h, int cmd); }'; $p = [TbRestore]::FindWindow('Shell_TrayWnd', $null); if ($p -ne [IntPtr]::Zero) { [void][TbRestore]::ShowWindow($p, 5) }; $s = [IntPtr]::Zero; while ($true) { $s = [TbRestore]::FindWindowEx([IntPtr]::Zero, $s, 'Shell_SecondaryTrayWnd', $null); if ($s -eq [IntPtr]::Zero) { break }; [void][TbRestore]::ShowWindow($s, 5) }"
echo Windows 11-taakbalk hersteld.
pause
`,
    },
  ];
}
