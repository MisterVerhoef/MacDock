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
    "Win32_Graphics_Imaging",
    "Win32_Security",
    "Win32_Storage_FileSystem",
    "Win32_System_Com",
    "Win32_System_Environment",
    "Win32_System_LibraryLoader",
    "Win32_System_SystemInformation",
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

    let dock_window = D2dDockWindow::create(app_settings, dock_monitor)?;

    unsafe {
        let mut msg = MSG::default();
        while GetMessageW(&mut msg, None, 0, 0).0 > 0 {
            let _ = TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
        drop(dock_window);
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
      content: `use serde::{Deserialize, Deserializer, Serialize};
use std::fs;
use std::path::PathBuf;

pub const MACOS_MIN_FLOATING_EDGE_OFFSET: f64 = 12.0;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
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

impl<'de> Deserialize<'de> for DockPlacement {
    fn deserialize<D>(deserializer: D) -> Result<Self, D::Error>
    where
        D: Deserializer<'de>,
    {
        struct PlacementVisitor;
        impl<'de> serde::de::Visitor<'de> for PlacementVisitor {
            type Value = DockPlacement;

            fn expecting(&self, formatter: &mut std::fmt::Formatter) -> std::fmt::Result {
                formatter.write_str("0/1/2 or Bottom/Left/Right")
            }

            fn visit_i64<E>(self, v: i64) -> Result<Self::Value, E> {
                Ok(match v {
                    1 => DockPlacement::Left,
                    2 => DockPlacement::Right,
                    _ => DockPlacement::Bottom,
                })
            }

            fn visit_u64<E: serde::de::Error>(self, v: u64) -> Result<Self::Value, E> {
                self.visit_i64(v as i64)
            }

            fn visit_str<E>(self, v: &str) -> Result<Self::Value, E> {
                if v.eq_ignore_ascii_case("Left") {
                    Ok(DockPlacement::Left)
                } else if v.eq_ignore_ascii_case("Right") {
                    Ok(DockPlacement::Right)
                } else {
                    Ok(DockPlacement::Bottom)
                }
            }
        }
        deserializer.deserialize_any(PlacementVisitor)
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

    pub fn settings_path(&self) -> &PathBuf {
        &self.path
    }

    pub fn default_settings(&self) -> DockSettings {
        DockSettings::default().sanitize()
    }

    pub fn load_or_create_default(&self) -> DockSettings {
        if self.path.exists() {
            if let Ok(raw) = fs::read_to_string(&self.path) {
                if let Ok(parsed) = serde_json::from_str::<DockSettings>(&raw) {
                    return parsed.sanitize();
                }
            }
            // Bestaande C# settings.json niet overschrijven bij een onbekend formaat
            return self.default_settings();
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
        if self.path.exists() {
            let _ = fs::remove_file(&self.path);
        }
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
    fn parses_csharp_integer_placement_enum() {
        let sample = r#"{
            "SchemaVersion": 1,
            "Placement": 2,
            "HideWindowsTaskbar": true
        }"#;
        let parsed = serde_json::from_str::<DockSettings>(sample)
            .unwrap()
            .sanitize();
        assert_eq!(parsed.placement, DockPlacement::Right);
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
      summary: 'Win32 OS-integratie modules (AppBar, icon-extractor, launcher, taakbalk-beheer, monitoren en shell-overlay detectie)',
      content: `#[cfg(windows)]
pub mod appbar;
#[cfg(windows)]
pub mod monitors;
#[cfg(windows)]
pub mod shell_launch;
#[cfg(windows)]
pub mod shell_overlay;
#[cfg(windows)]
pub mod taskbar;
`,
    },
    {
      path: 'src/win32/shell_launch.rs',
      language: 'rust',
      summary: 'Windows Shell-launcher, WIC HICON->Direct2D icon-extractor, Win-sneltoetsen en actieve app-naam',
      content: `use std::path::Path;
use windows::core::{w, PCWSTR, PWSTR};
use windows::Win32::Foundation::CloseHandle;
use windows::Win32::Graphics::Direct2D::{ID2D1Bitmap1, ID2D1DeviceContext};
use windows::Win32::Graphics::Imaging::{
    CLSID_WICImagingFactory, GUID_WICPixelFormat32bppPBGRA, IWICImagingFactory,
    WICBitmapDitherTypeNone, WICBitmapPaletteTypeCustom,
};
use windows::Win32::System::Com::{CoCreateInstance, CLSCTX_INPROC_SERVER};
use windows::Win32::System::Environment::ExpandEnvironmentStringsW;
use windows::Win32::System::SystemInformation::GetLocalTime;
use windows::Win32::System::Threading::{
    GetCurrentProcessId, OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
    PROCESS_QUERY_LIMITED_INFORMATION,
};
use windows::Win32::UI::Input::KeyboardAndMouse::{
    SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP, VIRTUAL_KEY, VK_A,
    VK_LWIN, VK_N, VK_S,
};
use windows::Win32::UI::Shell::{
    SHGetFileInfoW, ShellExecuteW, SHFILEINFOW, SHGFI_ICON, SHGFI_LARGEICON,
};
use windows::Win32::UI::WindowsAndMessaging::{
    DestroyIcon, GetForegroundWindow, GetWindowThreadProcessId, SW_SHOWNORMAL,
};

fn to_wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

pub fn expand_env_vars(input: &str) -> String {
    if !input.contains('%') {
        return input.to_string();
    }
    let wide = to_wide(input);
    unsafe {
        let mut buf = vec![0u16; 1024];
        let len = ExpandEnvironmentStringsW(PCWSTR(wide.as_ptr()), Some(&mut buf));
        if len > 0 && (len as usize) <= buf.len() {
            let trimmed = (len as usize).saturating_sub(1);
            return String::from_utf16_lossy(&buf[..trimmed]);
        }
    }
    input.to_string()
}

pub fn launch_target(target_path: &str, arguments: Option<&str>, working_dir: Option<&str>) {
    let expanded = expand_env_vars(target_path);
    let file_w = to_wide(&expanded);
    let args_w = arguments.map(expand_env_vars).map(|s| to_wide(&s));
    let dir_w = working_dir.map(expand_env_vars).map(|s| to_wide(&s));

    unsafe {
        let _ = ShellExecuteW(
            None,
            w!("open"),
            PCWSTR(file_w.as_ptr()),
            args_w
                .as_ref()
                .map(|v| PCWSTR(v.as_ptr()))
                .unwrap_or(PCWSTR::null()),
            dir_w
                .as_ref()
                .map(|v| PCWSTR(v.as_ptr()))
                .unwrap_or(PCWSTR::null()),
            SW_SHOWNORMAL,
        );
    }
}

pub fn open_windows_start() {
    send_win_chord(None);
}

pub fn open_windows_search() {
    send_win_chord(Some(VK_S));
}

pub fn open_quick_settings() {
    send_win_chord(Some(VK_A));
}

pub fn open_notification_center() {
    send_win_chord(Some(VK_N));
}

fn send_win_chord(second_key: Option<VIRTUAL_KEY>) {
    let make_key = |vk: VIRTUAL_KEY, up: bool| INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: vk,
                dwFlags: if up {
                    KEYEVENTF_KEYUP
                } else {
                    Default::default()
                },
                ..Default::default()
            },
        },
    };

    let mut inputs = Vec::with_capacity(4);
    inputs.push(make_key(VK_LWIN, false));
    if let Some(k) = second_key {
        inputs.push(make_key(k, false));
        inputs.push(make_key(k, true));
    }
    inputs.push(make_key(VK_LWIN, true));

    unsafe {
        let _ = SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
    }
}

pub fn extract_icon_bitmap(
    d2d_context: &ID2D1DeviceContext,
    target_path: &str,
) -> Option<ID2D1Bitmap1> {
    let expanded = expand_env_vars(target_path);
    if !expanded.starts_with("shell:") && !Path::new(&expanded).exists() {
        return None;
    }

    let wide = to_wide(&expanded);
    unsafe {
        let mut sfi = SHFILEINFOW::default();
        let ok = SHGetFileInfoW(
            PCWSTR(wide.as_ptr()),
            Default::default(),
            Some(&mut sfi),
            std::mem::size_of::<SHFILEINFOW>() as u32,
            SHGFI_ICON | SHGFI_LARGEICON,
        );
        if ok == 0 || sfi.hIcon.0.is_null() {
            return None;
        }

        let result = (|| -> windows::core::Result<ID2D1Bitmap1> {
            let wic: IWICImagingFactory =
                CoCreateInstance(&CLSID_WICImagingFactory, None, CLSCTX_INPROC_SERVER)?;
            let wic_bmp = wic.CreateBitmapFromHICON(sfi.hIcon)?;
            let converter = wic.CreateFormatConverter()?;
            converter.Initialize(
                &wic_bmp,
                &GUID_WICPixelFormat32bppPBGRA,
                WICBitmapDitherTypeNone,
                None,
                0.0,
                WICBitmapPaletteTypeCustom,
            )?;
            d2d_context.CreateBitmapFromWicBitmap(&converter, None)
        })();

        let _ = DestroyIcon(sfi.hIcon);
        result.ok()
    }
}

pub fn get_foreground_app_label() -> Option<String> {
    unsafe {
        let fg = GetForegroundWindow();
        if fg.0.is_null() {
            return None;
        }
        let mut pid: u32 = 0;
        let _ = GetWindowThreadProcessId(fg, Some(&mut pid));
        if pid == 0 || pid == GetCurrentProcessId() {
            return None;
        }
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
        let mut buf = [0u16; 1024];
        let mut size = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(
            handle,
            PROCESS_NAME_WIN32,
            PWSTR(buf.as_mut_ptr()),
            &mut size,
        )
        .is_ok();
        let _ = CloseHandle(handle);
        if !ok || size == 0 {
            return None;
        }
        let full = String::from_utf16_lossy(&buf[..size as usize]);
        let stem = Path::new(&full).file_stem()?.to_string_lossy().into_owned();
        if stem.eq_ignore_ascii_case("explorer") {
            return Some("Bureaublad".to_string());
        }
        let mut chars = stem.chars();
        match chars.next() {
            Some(first) => Some(first.to_uppercase().collect::<String>() + chars.as_str()),
            None => None,
        }
    }
}

pub fn format_dutch_clock_now() -> String {
    let st = unsafe { GetLocalTime() };
    let day_name = match st.wDayOfWeek {
        0 => "zo",
        1 => "ma",
        2 => "di",
        3 => "wo",
        4 => "do",
        5 => "vr",
        6 => "za",
        _ => "",
    };
    let month_name = match st.wMonth {
        1 => "jan",
        2 => "feb",
        3 => "mrt",
        4 => "apr",
        5 => "mei",
        6 => "jun",
        7 => "jul",
        8 => "aug",
        9 => "sep",
        10 => "okt",
        11 => "nov",
        12 => "dec",
        _ => "",
    };
    format!(
        "{} {} {}  {:02}:{:02}",
        day_name, st.wDay, month_name, st.wHour, st.wMinute
    )
}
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
      summary: 'Interactief Raw Win32 + Direct2D + DirectComposition Liquid Glass Dock met echte Windows-iconen, hover-vergroting, app-lancering en contextmenu',
      content: `use crate::dock_engine::{
    calculate_magnification_scale, compute_dock_position_px, cubic_ease_out,
};
use crate::settings::{DockPlacement, DockSettings, DockSettingsStore};
use crate::win32::appbar::unregister_all_appbars_safe;
use crate::win32::monitors::MonitorDescriptor;
use crate::win32::shell_launch::{
    extract_icon_bitmap, launch_target, open_windows_search, open_windows_start,
};
use crate::win32::shell_overlay::is_windows_shell_overlay_active;
use crate::win32::taskbar::{restore_all_taskbars_safe, set_taskbars_hidden};
use std::time::Instant;
use windows::core::{w, Interface, Result};
use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, POINT, WPARAM};
use windows::Win32::Graphics::Direct2D::Common::{
    D2D1_ALPHA_MODE_PREMULTIPLIED, D2D1_COLOR_F, D2D1_PIXEL_FORMAT, D2D_RECT_F,
};
use windows::Win32::Graphics::Direct2D::{
    D2D1CreateFactory, ID2D1Bitmap1, ID2D1Device, ID2D1DeviceContext, ID2D1Factory1,
    D2D1_BITMAP_OPTIONS_CANNOT_DRAW, D2D1_BITMAP_OPTIONS_TARGET, D2D1_BITMAP_PROPERTIES1,
    D2D1_DEVICE_CONTEXT_OPTIONS_NONE, D2D1_DRAW_TEXT_OPTIONS_CLIP,
    D2D1_FACTORY_TYPE_SINGLE_THREADED, D2D1_INTERPOLATION_MODE_LINEAR, D2D1_ROUNDED_RECT,
};
use windows::Win32::Graphics::Direct3D::{D3D_DRIVER_TYPE_HARDWARE, D3D_DRIVER_TYPE_WARP};
use windows::Win32::Graphics::Direct3D11::{
    D3D11CreateDevice, ID3D11Device, D3D11_CREATE_DEVICE_BGRA_SUPPORT, D3D11_SDK_VERSION,
};
use windows::Win32::Graphics::DirectComposition::{
    DCompositionCreateDevice, IDCompositionDevice, IDCompositionTarget, IDCompositionVisual,
};
use windows::Win32::Graphics::DirectWrite::{
    DWriteCreateFactory, IDWriteFactory, IDWriteTextFormat, DWRITE_FACTORY_TYPE_SHARED,
    DWRITE_FONT_STRETCH_NORMAL, DWRITE_FONT_STYLE_NORMAL, DWRITE_FONT_WEIGHT_SEMI_BOLD,
    DWRITE_MEASURING_MODE_NATURAL, DWRITE_PARAGRAPH_ALIGNMENT_CENTER,
    DWRITE_TEXT_ALIGNMENT_CENTER,
};
use windows::Win32::Graphics::Dxgi::Common::{
    DXGI_ALPHA_MODE_PREMULTIPLIED, DXGI_FORMAT_B8G8R8A8_UNORM, DXGI_SAMPLE_DESC,
};
use windows::Win32::Graphics::Dxgi::{
    CreateDXGIFactory1, IDXGIDevice, IDXGIFactory2, IDXGISurface, IDXGISwapChain1, DXGI_PRESENT,
    DXGI_SCALING_STRETCH, DXGI_SWAP_CHAIN_DESC1, DXGI_SWAP_CHAIN_FLAG,
    DXGI_SWAP_EFFECT_FLIP_SEQUENTIAL, DXGI_USAGE_RENDER_TARGET_OUTPUT,
};
use windows::Win32::Graphics::Gdi::ValidateRect;
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::Input::KeyboardAndMouse::{
    RegisterHotKey, TrackMouseEvent, UnregisterHotKey, MOD_CONTROL, MOD_SHIFT, TME_LEAVE,
    TRACKMOUSEEVENT,
};
use windows::Win32::UI::WindowsAndMessaging::{
    AppendMenuW, CreatePopupMenu, CreateWindowExW, DefWindowProcW, DestroyMenu, DestroyWindow,
    GetCursorPos, GetWindowLongPtrW, KillTimer, LoadCursorW, PostQuitMessage, RegisterClassW,
    SetCursor, SetForegroundWindow, SetTimer, SetWindowLongPtrW, SetWindowPos, ShowWindow,
    TrackPopupMenu, GWLP_USERDATA, HWND_TOPMOST, IDC_ARROW, IDC_HAND, MF_CHECKED, MF_SEPARATOR,
    MF_STRING, MF_UNCHECKED, SWP_NOACTIVATE, SWP_NOSIZE, SW_SHOWNOACTIVATE, TPM_NONOTIFY,
    TPM_RETURNCMD, TPM_RIGHTBUTTON, WM_DESTROY, WM_HOTKEY, WM_LBUTTONUP, WM_MOUSEMOVE, WM_PAINT,
    WM_RBUTTONUP, WM_SETCURSOR, WM_TIMER, WNDCLASSW, WS_EX_NOREDIRECTIONBITMAP, WS_EX_TOOLWINDOW,
    WS_EX_TOPMOST, WS_POPUP,
};

const WM_MOUSELEAVE: u32 = 0x02A3;
const HOTKEY_RESTORE_TASKBAR: i32 = 0x4D44;
const HOTKEY_EXIT_MACDOCK: i32 = 0x4D45;
const TIMER_OVERLAY_POLL: usize = 1;
const TIMER_ANIMATION_TICK: usize = 2;

const CMD_PLACE_BOTTOM: usize = 1001;
const CMD_PLACE_LEFT: usize = 1002;
const CMD_PLACE_RIGHT: usize = 1003;
const CMD_TOGGLE_DARK: usize = 1004;
const CMD_TOGGLE_TASKBAR: usize = 1005;
const CMD_OPEN_SETTINGS_JSON: usize = 1006;
const CMD_EXIT_MACDOCK: usize = 1099;

#[derive(Clone)]
enum TileAction {
    StartMenu,
    WindowsSearch,
    LaunchApp {
        target_path: String,
        arguments: Option<String>,
        working_directory: Option<String>,
    },
    RecycleBin,
}

struct DockTile {
    _label: String,
    badge_text: String,
    accent_rgb: (f32, f32, f32),
    action: TileAction,
    bitmap: Option<ID2D1Bitmap1>,
}

struct DockWindowState {
    settings: DockSettings,
    monitor: MonitorDescriptor,
    tiles: Vec<DockTile>,
    width_px: i32,
    height_px: i32,
    hover_index: Option<usize>,
    hover_axis_dip: Option<f64>,
    tracking_mouse: bool,
    ducked_for_overlay: bool,
    visibility_progress: f64,
    anim_from: f64,
    anim_to: f64,
    anim_started: Instant,
    d2d_context: ID2D1DeviceContext,
    text_format: IDWriteTextFormat,
    swap_chain: IDXGISwapChain1,
    dcomp_device: IDCompositionDevice,
    _dcomp_target: IDCompositionTarget,
    _dcomp_visual: IDCompositionVisual,
}

pub struct D2dDockWindow {
    hwnd: HWND,
}

fn build_dock_tiles(d2d_context: &ID2D1DeviceContext, settings: &DockSettings) -> Vec<DockTile> {
    let mut tiles = Vec::new();
    let palette: &[(f32, f32, f32)] = &[
        (0.18, 0.54, 0.96),
        (0.16, 0.68, 0.56),
        (0.54, 0.36, 0.94),
        (0.92, 0.48, 0.18),
        (0.86, 0.28, 0.44),
        (0.24, 0.62, 0.88),
    ];

    if settings.show_start_and_search_on_dock {
        tiles.push(DockTile {
            _label: "Start".to_string(),
            badge_text: "⊞".to_string(),
            accent_rgb: (0.14, 0.52, 0.98),
            action: TileAction::StartMenu,
            bitmap: None,
        });
        tiles.push(DockTile {
            _label: "Zoeken".to_string(),
            badge_text: "⌕".to_string(),
            accent_rgb: (0.28, 0.44, 0.72),
            action: TileAction::WindowsSearch,
            bitmap: None,
        });
    }

    for (idx, item) in settings.pinned_items.iter().enumerate() {
        let initial = item
            .display_name
            .chars()
            .next()
            .map(|c| c.to_uppercase().to_string())
            .unwrap_or_else(|| "A".to_string());
        let bitmap = extract_icon_bitmap(d2d_context, &item.target_path);
        tiles.push(DockTile {
            _label: item.display_name.clone(),
            badge_text: initial,
            accent_rgb: palette[idx % palette.len()],
            action: TileAction::LaunchApp {
                target_path: item.target_path.clone(),
                arguments: item.arguments.clone(),
                working_directory: item.working_directory.clone(),
            },
            bitmap,
        });
    }

    if settings.show_recycle_bin_on_dock {
        let bitmap = extract_icon_bitmap(d2d_context, "shell:RecycleBinFolder");
        tiles.push(DockTile {
            _label: "Prullenbak".to_string(),
            badge_text: "🗑".to_string(),
            accent_rgb: (0.36, 0.42, 0.52),
            action: TileAction::RecycleBin,
            bitmap,
        });
    }

    tiles
}

fn compute_dock_dimensions_px(
    settings: &DockSettings,
    monitor: &MonitorDescriptor,
    tile_count: usize,
) -> (i32, i32) {
    let dpi_scale = (monitor.dpi_scale_percent as f64 / 100.0).max(1.0);
    let count = tile_count.max(1) as f64;
    let icon_dip = settings.icon_size;
    let pad_dip = settings.dock_padding;
    let gap_dip = settings.icon_spacing;
    let span_dip = count * icon_dip + (count - 1.0).max(0.0) * gap_dip + pad_dip * 2.0 + 8.0;
    let cross_dip = icon_dip + pad_dip * 2.0 + 12.0;

    let (width_dip, height_dip) = match settings.placement {
        DockPlacement::Bottom => (span_dip, cross_dip),
        DockPlacement::Left | DockPlacement::Right => (cross_dip, span_dip),
    };

    let max_w = (monitor.bounds.width as f64 * 0.94).max(200.0);
    let max_h = (monitor.bounds.height as f64 * 0.88).max(200.0);
    let w_px = ((width_dip * dpi_scale).round()).min(max_w).max(64.0) as i32;
    let h_px = ((height_dip * dpi_scale).round()).min(max_h).max(64.0) as i32;
    (w_px, h_px)
}

fn compute_dock_origin_px(
    settings: &DockSettings,
    monitor: &MonitorDescriptor,
    width_px: i32,
    height_px: i32,
) -> (i32, i32) {
    let dpi_scale = (monitor.dpi_scale_percent as f64 / 100.0).max(1.0);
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
    compute_dock_position_px(
        area,
        monitor.bounds,
        width_px,
        height_px,
        settings.placement,
        offset_px,
        top_bar_px,
    )
}

impl D2dDockWindow {
    pub fn create(settings: DockSettings, monitor: MonitorDescriptor) -> Result<Self> {
        let dpi_scale = (monitor.dpi_scale_percent as f64 / 100.0).max(1.0);
        let initial_count = settings.pinned_items.len()
            + if settings.show_start_and_search_on_dock {
                2
            } else {
                0
            }
            + if settings.show_recycle_bin_on_dock {
                1
            } else {
                0
            };
        let (width_px, height_px) = compute_dock_dimensions_px(&settings, &monitor, initial_count);
        let (pos_x, pos_y) = compute_dock_origin_px(&settings, &monitor, width_px, height_px);

        unsafe {
            let hinstance = GetModuleHandleW(None)?;
            let class_name = w!("MacDockRustD2DWindow");
            let wc = WNDCLASSW {
                lpfnWndProc: Some(dock_wnd_proc),
                hInstance: hinstance.into(),
                hCursor: LoadCursorW(None, IDC_ARROW).unwrap_or_default(),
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

            let (d2d_context, text_format, swap_chain, dcomp_device, dcomp_target, dcomp_visual) =
                init_direct2d_and_dcomp(hwnd, width_px as u32, height_px as u32, dpi_scale as f32)?;

            let tiles = build_dock_tiles(&d2d_context, &settings);

            let state = Box::new(DockWindowState {
                settings,
                monitor,
                tiles,
                width_px,
                height_px,
                hover_index: None,
                hover_axis_dip: None,
                tracking_mouse: false,
                ducked_for_overlay: false,
                visibility_progress: 1.0,
                anim_from: 1.0,
                anim_to: 1.0,
                anim_started: Instant::now(),
                d2d_context,
                text_format,
                swap_chain,
                dcomp_device,
                _dcomp_target: dcomp_target,
                _dcomp_visual: dcomp_visual,
            });

            render_dock_frame(&state)?;
            SetWindowLongPtrW(hwnd, GWLP_USERDATA, Box::into_raw(state) as isize);

            // Ctrl+Shift+R noodherstel voor Windows-taakbalk, Ctrl+Shift+Q sluit MacDock netjes af
            let _ = RegisterHotKey(hwnd, HOTKEY_RESTORE_TASKBAR, MOD_CONTROL | MOD_SHIFT, 0x52);
            let _ = RegisterHotKey(hwnd, HOTKEY_EXIT_MACDOCK, MOD_CONTROL | MOD_SHIFT, 0x51);
            let _ = SetTimer(hwnd, TIMER_OVERLAY_POLL, 150, None);
            let _ = ShowWindow(hwnd, SW_SHOWNOACTIVATE);

            Ok(Self { hwnd })
        }
    }
}

impl Drop for D2dDockWindow {
    fn drop(&mut self) {
        unsafe {
            let _ = UnregisterHotKey(self.hwnd, HOTKEY_RESTORE_TASKBAR);
            let _ = UnregisterHotKey(self.hwnd, HOTKEY_EXIT_MACDOCK);
            let _ = KillTimer(self.hwnd, TIMER_OVERLAY_POLL);
            let _ = KillTimer(self.hwnd, TIMER_ANIMATION_TICK);
            let _ = DestroyWindow(self.hwnd);
        }
    }
}

unsafe fn create_d3d11_device() -> Result<ID3D11Device> {
    let mut device: Option<ID3D11Device> = None;
    let hw = D3D11CreateDevice(
        None,
        D3D_DRIVER_TYPE_HARDWARE,
        None,
        D3D11_CREATE_DEVICE_BGRA_SUPPORT,
        None,
        D3D11_SDK_VERSION,
        Some(&mut device),
        None,
        None,
    );
    if hw.is_ok() {
        if let Some(dev) = device {
            return Ok(dev);
        }
    }
    D3D11CreateDevice(
        None,
        D3D_DRIVER_TYPE_WARP,
        None,
        D3D11_CREATE_DEVICE_BGRA_SUPPORT,
        None,
        D3D11_SDK_VERSION,
        Some(&mut device),
        None,
        None,
    )?;
    Ok(device.unwrap())
}

unsafe fn bind_dock_swap_chain(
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

unsafe fn init_direct2d_and_dcomp(
    hwnd: HWND,
    width: u32,
    height: u32,
    dpi_scale: f32,
) -> Result<(
    ID2D1DeviceContext,
    IDWriteTextFormat,
    IDXGISwapChain1,
    IDCompositionDevice,
    IDCompositionTarget,
    IDCompositionVisual,
)> {
    let d3d_device = create_d3d11_device()?;
    let dxgi_device: IDXGIDevice = d3d_device.cast()?;

    let d2d_factory: ID2D1Factory1 =
        D2D1CreateFactory(D2D1_FACTORY_TYPE_SINGLE_THREADED, None)?;
    let d2d_device: ID2D1Device = d2d_factory.CreateDevice(&dxgi_device)?;
    let d2d_context = d2d_device.CreateDeviceContext(D2D1_DEVICE_CONTEXT_OPTIONS_NONE)?;

    let dwrite: IDWriteFactory = DWriteCreateFactory(DWRITE_FACTORY_TYPE_SHARED)?;
    let text_format = dwrite.CreateTextFormat(
        w!("Segoe UI"),
        None,
        DWRITE_FONT_WEIGHT_SEMI_BOLD,
        DWRITE_FONT_STYLE_NORMAL,
        DWRITE_FONT_STRETCH_NORMAL,
        18.0,
        w!("nl-NL"),
    )?;
    text_format.SetTextAlignment(DWRITE_TEXT_ALIGNMENT_CENTER)?;
    text_format.SetParagraphAlignment(DWRITE_PARAGRAPH_ALIGNMENT_CENTER)?;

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
    bind_dock_swap_chain(&d2d_context, &swap_chain, dpi_scale)?;

    let dcomp_device: IDCompositionDevice = DCompositionCreateDevice(&dxgi_device)?;
    let dcomp_target = dcomp_device.CreateTargetForHwnd(hwnd, true)?;
    let dcomp_visual = dcomp_device.CreateVisual()?;
    dcomp_visual.SetContent(&swap_chain)?;
    dcomp_target.SetRoot(&dcomp_visual)?;
    dcomp_device.Commit()?;

    Ok((
        d2d_context,
        text_format,
        swap_chain,
        dcomp_device,
        dcomp_target,
        dcomp_visual,
    ))
}

fn tile_rects_dip(state: &DockWindowState) -> Vec<D2D_RECT_F> {
    let dpi_scale = (state.monitor.dpi_scale_percent as f32 / 100.0).max(1.0);
    let w = state.width_px as f32 / dpi_scale;
    let h = state.height_px as f32 / dpi_scale;
    let count = state.tiles.len();
    if count == 0 {
        return Vec::new();
    }

    let pad = state.settings.dock_padding as f32;
    let gap = state.settings.icon_spacing as f32;
    let available = match state.settings.placement {
        DockPlacement::Bottom => (w - pad * 2.0 - gap * (count.saturating_sub(1) as f32)).max(24.0),
        DockPlacement::Left | DockPlacement::Right => {
            (h - pad * 2.0 - gap * (count.saturating_sub(1) as f32)).max(24.0)
        }
    };
    let icon_sz = (state.settings.icon_size as f32).min(available / count as f32);
    let total_span = icon_sz * count as f32 + gap * (count.saturating_sub(1) as f32);

    let mut rects = Vec::with_capacity(count);
    for idx in 0..count {
        match state.settings.placement {
            DockPlacement::Bottom => {
                let start_x = ((w - total_span) * 0.5).max(pad);
                let left = start_x + idx as f32 * (icon_sz + gap);
                let top = ((h - icon_sz) * 0.5).max(2.0);
                rects.push(D2D_RECT_F {
                    left,
                    top,
                    right: left + icon_sz,
                    bottom: top + icon_sz,
                });
            }
            DockPlacement::Left | DockPlacement::Right => {
                let start_y = ((h - total_span) * 0.5).max(pad);
                let top = start_y + idx as f32 * (icon_sz + gap);
                let left = ((w - icon_sz) * 0.5).max(2.0);
                rects.push(D2D_RECT_F {
                    left,
                    top,
                    right: left + icon_sz,
                    bottom: top + icon_sz,
                });
            }
        }
    }
    rects
}

fn hit_test_tile(state: &DockWindowState, x_dip: f32, y_dip: f32) -> Option<usize> {
    let rects = tile_rects_dip(state);
    for (idx, r) in rects.iter().enumerate() {
        if x_dip >= r.left - 3.0
            && x_dip <= r.right + 3.0
            && y_dip >= r.top - 3.0
            && y_dip <= r.bottom + 3.0
        {
            return Some(idx);
        }
    }
    None
}

unsafe fn render_dock_frame(state: &DockWindowState) -> Result<()> {
    let ctx = &state.d2d_context;
    let dpi_scale = (state.monitor.dpi_scale_percent as f32 / 100.0).max(1.0);
    let w = state.width_px as f32 / dpi_scale;
    let h = state.height_px as f32 / dpi_scale;
    let radius = (state.settings.corner_radius as f32).min(h * 0.45).min(w * 0.45);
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
                r: 0.07 * base_alpha,
                g: 0.09 * base_alpha,
                b: 0.14 * base_alpha,
                a: base_alpha * 0.84,
            }
        } else {
            D2D1_COLOR_F {
                r: 0.96 * base_alpha,
                g: 0.97 * base_alpha,
                b: 0.99 * base_alpha,
                a: base_alpha * 0.88,
            }
        };
        let border_color = if state.settings.dark_mode {
            D2D1_COLOR_F {
                r: 1.0 * vis,
                g: 1.0 * vis,
                b: 1.0 * vis,
                a: 0.24 * vis,
            }
        } else {
            D2D1_COLOR_F {
                r: 0.10 * vis,
                g: 0.14 * vis,
                b: 0.22 * vis,
                a: 0.18 * vis,
            }
        };

        let fill_brush = ctx.CreateSolidColorBrush(&fill_color, None)?;
        let border_brush = ctx.CreateSolidColorBrush(&border_color, None)?;
        let text_brush = ctx.CreateSolidColorBrush(
            &D2D1_COLOR_F {
                r: 1.0 * vis,
                g: 1.0 * vis,
                b: 1.0 * vis,
                a: 0.96 * vis,
            },
            None,
        )?;
        let hover_glow_brush = ctx.CreateSolidColorBrush(
            &D2D1_COLOR_F {
                r: 1.0 * vis,
                g: 1.0 * vis,
                b: 1.0 * vis,
                a: 0.18 * vis,
            },
            None,
        )?;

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

        let rects = tile_rects_dip(state);
        for (idx, base_rect) in rects.iter().enumerate() {
            let Some(tile) = state.tiles.get(idx) else {
                continue;
            };
            let center_axis = match state.settings.placement {
                DockPlacement::Bottom => ((base_rect.left + base_rect.right) * 0.5) as f64,
                DockPlacement::Left | DockPlacement::Right => {
                    ((base_rect.top + base_rect.bottom) * 0.5) as f64
                }
            };
            let mag_scale = match state.hover_axis_dip {
                Some(mouse_axis) => calculate_magnification_scale(
                    mouse_axis - center_axis,
                    110.0,
                    state.settings.magnification_boost.min(0.24),
                    state.settings.magnification,
                ) as f32,
                None => 1.0,
            };

            let cx = (base_rect.left + base_rect.right) * 0.5;
            let cy = (base_rect.top + base_rect.bottom) * 0.5;
            let half = ((base_rect.right - base_rect.left) * 0.5 * mag_scale)
                .min((w.min(h) - 6.0) * 0.5);
            let draw_rect = D2D_RECT_F {
                left: cx - half,
                top: cy - half,
                right: cx + half,
                bottom: cy + half,
            };
            let is_hovered = state.hover_index == Some(idx);

            if is_hovered {
                let hover_rr = D2D1_ROUNDED_RECT {
                    rect: D2D_RECT_F {
                        left: draw_rect.left - 3.0,
                        top: draw_rect.top - 3.0,
                        right: draw_rect.right + 3.0,
                        bottom: draw_rect.bottom + 3.0,
                    },
                    radiusX: half * 0.52,
                    radiusY: half * 0.52,
                };
                ctx.FillRoundedRectangle(&hover_rr, &hover_glow_brush);
            }

            if let Some(ref bmp) = tile.bitmap {
                let pad_in = (half * 0.14).max(2.0);
                let bmp_rect = D2D_RECT_F {
                    left: draw_rect.left + pad_in,
                    top: draw_rect.top + pad_in,
                    right: draw_rect.right - pad_in,
                    bottom: draw_rect.bottom - pad_in,
                };
                ctx.DrawBitmap(
                    bmp,
                    Some(&bmp_rect),
                    vis,
                    D2D1_INTERPOLATION_MODE_LINEAR,
                    None,
                    None,
                );
            } else {
                let (r, g, b) = tile.accent_rgb;
                let tile_brush = ctx.CreateSolidColorBrush(
                    &D2D1_COLOR_F {
                        r: r * vis,
                        g: g * vis,
                        b: b * vis,
                        a: 0.92 * vis,
                    },
                    None,
                )?;
                let tile_rr = D2D1_ROUNDED_RECT {
                    rect: draw_rect,
                    radiusX: half * 0.48,
                    radiusY: half * 0.48,
                };
                ctx.FillRoundedRectangle(&tile_rr, &tile_brush);
                let label_w: Vec<u16> = tile.badge_text.encode_utf16().collect();
                ctx.DrawText(
                    &label_w,
                    &state.text_format,
                    &draw_rect,
                    &text_brush,
                    D2D1_DRAW_TEXT_OPTIONS_CLIP,
                    DWRITE_MEASURING_MODE_NATURAL,
                );
            }
        }
    }

    ctx.EndDraw(None, None)?;
    state.swap_chain.Present(1, DXGI_PRESENT(0)).ok()?;
    state.dcomp_device.Commit()?;
    Ok(())
}

unsafe fn rebuild_dock_layout(hwnd: HWND, state: &mut DockWindowState) {
    let (new_w, new_h) =
        compute_dock_dimensions_px(&state.settings, &state.monitor, state.tiles.len());
    let (pos_x, pos_y) = compute_dock_origin_px(&state.settings, &state.monitor, new_w, new_h);

    let _ = SetWindowPos(hwnd, HWND_TOPMOST, pos_x, pos_y, new_w, new_h, SWP_NOACTIVATE);
    if new_w != state.width_px || new_h != state.height_px {
        state.width_px = new_w;
        state.height_px = new_h;
        state.d2d_context.SetTarget(None);
        if state
            .swap_chain
            .ResizeBuffers(
                2,
                new_w.max(1) as u32,
                new_h.max(1) as u32,
                DXGI_FORMAT_B8G8R8A8_UNORM,
                DXGI_SWAP_CHAIN_FLAG(0),
            )
            .is_ok()
        {
            let dpi_scale = (state.monitor.dpi_scale_percent as f32 / 100.0).max(1.0);
            let _ = bind_dock_swap_chain(&state.d2d_context, &state.swap_chain, dpi_scale);
        }
    }
    let _ = render_dock_frame(state);
}

unsafe fn show_dock_context_menu(hwnd: HWND, state: &mut DockWindowState) {
    let Ok(menu) = CreatePopupMenu() else {
        return;
    };
    let bottom_flag = if state.settings.placement == DockPlacement::Bottom {
        MF_STRING | MF_CHECKED
    } else {
        MF_STRING | MF_UNCHECKED
    };
    let left_flag = if state.settings.placement == DockPlacement::Left {
        MF_STRING | MF_CHECKED
    } else {
        MF_STRING | MF_UNCHECKED
    };
    let right_flag = if state.settings.placement == DockPlacement::Right {
        MF_STRING | MF_CHECKED
    } else {
        MF_STRING | MF_UNCHECKED
    };
    let dark_flag = if state.settings.dark_mode {
        MF_STRING | MF_CHECKED
    } else {
        MF_STRING | MF_UNCHECKED
    };
    let tb_flag = if state.settings.hide_windows_taskbar {
        MF_STRING | MF_CHECKED
    } else {
        MF_STRING | MF_UNCHECKED
    };

    let _ = AppendMenuW(menu, bottom_flag, CMD_PLACE_BOTTOM, w!("Positie: Onderkant"));
    let _ = AppendMenuW(menu, left_flag, CMD_PLACE_LEFT, w!("Positie: Links"));
    let _ = AppendMenuW(menu, right_flag, CMD_PLACE_RIGHT, w!("Positie: Rechts"));
    let _ = AppendMenuW(menu, MF_SEPARATOR, 0, None);
    let _ = AppendMenuW(menu, dark_flag, CMD_TOGGLE_DARK, w!("Donkere modus"));
    let _ = AppendMenuW(
        menu,
        tb_flag,
        CMD_TOGGLE_TASKBAR,
        w!("Windows-taakbalk verbergen"),
    );
    let _ = AppendMenuW(
        menu,
        MF_STRING,
        CMD_OPEN_SETTINGS_JSON,
        w!("Instellingen openen (settings.json)"),
    );
    let _ = AppendMenuW(menu, MF_SEPARATOR, 0, None);
    let _ = AppendMenuW(menu, MF_STRING, CMD_EXIT_MACDOCK, w!("MacDock afsluiten"));

    let mut pt = POINT::default();
    let _ = GetCursorPos(&mut pt);
    let _ = SetForegroundWindow(hwnd);
    let cmd = TrackPopupMenu(
        menu,
        TPM_RETURNCMD | TPM_RIGHTBUTTON | TPM_NONOTIFY,
        pt.x,
        pt.y,
        0,
        hwnd,
        None,
    )
    .0 as usize;
    let _ = DestroyMenu(menu);

    let store = DockSettingsStore::new();
    match cmd {
        CMD_PLACE_BOTTOM => {
            state.settings.move_with_floating_margin(DockPlacement::Bottom);
            let _ = store.save(&state.settings);
            rebuild_dock_layout(hwnd, state);
        }
        CMD_PLACE_LEFT => {
            state.settings.move_with_floating_margin(DockPlacement::Left);
            let _ = store.save(&state.settings);
            rebuild_dock_layout(hwnd, state);
        }
        CMD_PLACE_RIGHT => {
            state.settings.move_with_floating_margin(DockPlacement::Right);
            let _ = store.save(&state.settings);
            rebuild_dock_layout(hwnd, state);
        }
        CMD_TOGGLE_DARK => {
            state.settings.dark_mode = !state.settings.dark_mode;
            let _ = store.save(&state.settings);
            let _ = render_dock_frame(state);
        }
        CMD_TOGGLE_TASKBAR => {
            state.settings.hide_windows_taskbar = !state.settings.hide_windows_taskbar;
            set_taskbars_hidden(state.settings.hide_windows_taskbar);
            let _ = store.save(&state.settings);
            rebuild_dock_layout(hwnd, state);
        }
        CMD_OPEN_SETTINGS_JSON => {
            let path_str = store.settings_path().to_string_lossy().into_owned();
            launch_target(&path_str, None, None);
        }
        CMD_EXIT_MACDOCK => {
            unregister_all_appbars_safe();
            restore_all_taskbars_safe();
            PostQuitMessage(0);
        }
        _ => {}
    }
}

unsafe extern "system" fn dock_wnd_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    let ptr = GetWindowLongPtrW(hwnd, GWLP_USERDATA) as *mut DockWindowState;

    match msg {
        WM_SETCURSOR if !ptr.is_null() => {
            let state = &*ptr;
            let cursor_id = if state.hover_index.is_some() {
                IDC_HAND
            } else {
                IDC_ARROW
            };
            if let Ok(cur) = LoadCursorW(None, cursor_id) {
                SetCursor(cur);
            }
            return LRESULT(1);
        }
        WM_MOUSEMOVE if !ptr.is_null() => {
            let state = &mut *ptr;
            if !state.tracking_mouse {
                let mut tme = TRACKMOUSEEVENT {
                    cbSize: std::mem::size_of::<TRACKMOUSEEVENT>() as u32,
                    dwFlags: TME_LEAVE,
                    hwndTrack: hwnd,
                    dwHoverTime: 0,
                };
                let _ = TrackMouseEvent(&mut tme);
                state.tracking_mouse = true;
            }
            let dpi_scale = (state.monitor.dpi_scale_percent as f32 / 100.0).max(1.0);
            let x_dip = ((lparam.0 & 0xFFFF) as i16 as f32) / dpi_scale;
            let y_dip = (((lparam.0 >> 16) & 0xFFFF) as i16 as f32) / dpi_scale;
            let next_axis = match state.settings.placement {
                DockPlacement::Bottom => x_dip as f64,
                DockPlacement::Left | DockPlacement::Right => y_dip as f64,
            };
            let next_hover = hit_test_tile(state, x_dip, y_dip);
            if next_hover != state.hover_index || state.hover_axis_dip != Some(next_axis) {
                state.hover_index = next_hover;
                state.hover_axis_dip = Some(next_axis);
                let _ = render_dock_frame(state);
            }
            return LRESULT(0);
        }
        WM_MOUSELEAVE if !ptr.is_null() => {
            let state = &mut *ptr;
            state.tracking_mouse = false;
            state.hover_index = None;
            state.hover_axis_dip = None;
            let _ = render_dock_frame(state);
            return LRESULT(0);
        }
        WM_LBUTTONUP if !ptr.is_null() => {
            let state = &*ptr;
            let dpi_scale = (state.monitor.dpi_scale_percent as f32 / 100.0).max(1.0);
            let x_dip = ((lparam.0 & 0xFFFF) as i16 as f32) / dpi_scale;
            let y_dip = (((lparam.0 >> 16) & 0xFFFF) as i16 as f32) / dpi_scale;
            if let Some(idx) = hit_test_tile(state, x_dip, y_dip) {
                if let Some(tile) = state.tiles.get(idx) {
                    match &tile.action {
                        TileAction::StartMenu => open_windows_start(),
                        TileAction::WindowsSearch => open_windows_search(),
                        TileAction::RecycleBin => {
                            launch_target("shell:RecycleBinFolder", None, None);
                        }
                        TileAction::LaunchApp {
                            target_path,
                            arguments,
                            working_directory,
                        } => {
                            launch_target(
                                target_path,
                                arguments.as_deref(),
                                working_directory.as_deref(),
                            );
                        }
                    }
                }
            }
            return LRESULT(0);
        }
        WM_RBUTTONUP if !ptr.is_null() => {
            let state = &mut *ptr;
            show_dock_context_menu(hwnd, state);
            return LRESULT(0);
        }
        WM_HOTKEY => {
            if wparam.0 as i32 == HOTKEY_RESTORE_TASKBAR {
                restore_all_taskbars_safe();
                return LRESULT(0);
            } else if wparam.0 as i32 == HOTKEY_EXIT_MACDOCK {
                unregister_all_appbars_safe();
                restore_all_taskbars_safe();
                PostQuitMessage(0);
                return LRESULT(0);
            }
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
                let (mut bx, mut by) = compute_dock_origin_px(
                    &state.settings,
                    &state.monitor,
                    state.width_px,
                    state.height_px,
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
            let _ = ValidateRect(hwnd, None);
            return LRESULT(0);
        }
        WM_DESTROY => {
            if !ptr.is_null() {
                drop(Box::from_raw(ptr));
                SetWindowLongPtrW(hwnd, GWLP_USERDATA, 0);
            }
            unregister_all_appbars_safe();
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
      summary: 'Direct2D + DirectWrite + DirectComposition macOS-bovenbalk als Windows AppBar (ABE_TOP) met live actieve app, klok, klikacties en fullscreen auto-hide',
      content: `use crate::settings::DockSettings;
use crate::win32::appbar::{
    is_fullscreen_window_on_monitor, unregister_all_appbars_safe, TopBarAppBar,
};
use crate::win32::monitors::{enumerate_monitors, MonitorDescriptor};
use crate::win32::shell_launch::{
    format_dutch_clock_now, get_foreground_app_label, open_notification_center,
    open_quick_settings,
};
use crate::win32::taskbar::restore_all_taskbars_safe;
use windows::core::{w, Interface, Result};
use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, POINT, WPARAM};
use windows::Win32::Graphics::Direct2D::Common::{
    D2D1_ALPHA_MODE_PREMULTIPLIED, D2D1_COLOR_F, D2D1_PIXEL_FORMAT, D2D_RECT_F,
};
use windows::Win32::Graphics::Direct2D::{
    D2D1CreateFactory, ID2D1Device, ID2D1DeviceContext, ID2D1Factory1,
    D2D1_BITMAP_OPTIONS_CANNOT_DRAW, D2D1_BITMAP_OPTIONS_TARGET, D2D1_BITMAP_PROPERTIES1,
    D2D1_DEVICE_CONTEXT_OPTIONS_NONE, D2D1_DRAW_TEXT_OPTIONS_CLIP,
    D2D1_FACTORY_TYPE_SINGLE_THREADED, D2D1_ROUNDED_RECT,
};
use windows::Win32::Graphics::Direct3D::{D3D_DRIVER_TYPE_HARDWARE, D3D_DRIVER_TYPE_WARP};
use windows::Win32::Graphics::Direct3D11::{
    D3D11CreateDevice, ID3D11Device, D3D11_CREATE_DEVICE_BGRA_SUPPORT, D3D11_SDK_VERSION,
};
use windows::Win32::Graphics::DirectComposition::{
    DCompositionCreateDevice, IDCompositionDevice, IDCompositionTarget, IDCompositionVisual,
};
use windows::Win32::Graphics::DirectWrite::{
    DWriteCreateFactory, IDWriteFactory, IDWriteTextFormat, DWRITE_FACTORY_TYPE_SHARED,
    DWRITE_FONT_STRETCH_NORMAL, DWRITE_FONT_STYLE_NORMAL, DWRITE_FONT_WEIGHT_NORMAL,
    DWRITE_FONT_WEIGHT_SEMI_BOLD, DWRITE_MEASURING_MODE_NATURAL,
    DWRITE_PARAGRAPH_ALIGNMENT_CENTER, DWRITE_TEXT_ALIGNMENT_LEADING,
    DWRITE_TEXT_ALIGNMENT_TRAILING,
};
use windows::Win32::Graphics::Dxgi::Common::{
    DXGI_ALPHA_MODE_PREMULTIPLIED, DXGI_FORMAT_B8G8R8A8_UNORM, DXGI_SAMPLE_DESC,
};
use windows::Win32::Graphics::Dxgi::{
    CreateDXGIFactory1, IDXGIDevice, IDXGIFactory2, IDXGISurface, IDXGISwapChain1, DXGI_PRESENT,
    DXGI_SCALING_STRETCH, DXGI_SWAP_CHAIN_DESC1, DXGI_SWAP_CHAIN_FLAG,
    DXGI_SWAP_EFFECT_FLIP_SEQUENTIAL, DXGI_USAGE_RENDER_TARGET_OUTPUT,
};
use windows::Win32::Graphics::Gdi::ValidateRect;
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::Shell::{ABN_FULLSCREENAPP, ABN_POSCHANGED};
use windows::Win32::UI::WindowsAndMessaging::{
    AppendMenuW, CreatePopupMenu, CreateWindowExW, DefWindowProcW, DestroyMenu, DestroyWindow,
    GetCursorPos, GetWindowLongPtrW, KillTimer, LoadCursorW, PostQuitMessage, RegisterClassW,
    SetCursor, SetForegroundWindow, SetTimer, SetWindowLongPtrW, SetWindowPos, ShowWindow,
    TrackPopupMenu, GWLP_USERDATA, HWND_BOTTOM, HWND_TOPMOST, IDC_ARROW, IDC_HAND, MF_SEPARATOR,
    MF_STRING, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SW_HIDE, SW_SHOWNOACTIVATE, TPM_NONOTIFY,
    TPM_RETURNCMD, TPM_RIGHTBUTTON, WM_DESTROY, WM_DISPLAYCHANGE, WM_DPICHANGED, WM_LBUTTONUP,
    WM_MOUSEMOVE, WM_PAINT, WM_RBUTTONUP, WM_SETCURSOR, WM_TIMER, WNDCLASSW,
    WS_EX_NOREDIRECTIONBITMAP, WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_POPUP,
};

pub const TOP_BAR_HEIGHT_DIP: f64 = 30.0;
const TIMER_LIVE_TICK: usize = 101;

const CMD_TOP_RESTORE_TASKBAR: usize = 2001;
const CMD_TOP_EXIT: usize = 2002;

struct TopBarWindowState {
    settings: DockSettings,
    monitor: MonitorDescriptor,
    width_px: i32,
    height_px: i32,
    appbar: Option<TopBarAppBar>,
    fullscreen_hidden: bool,
    active_app_name: String,
    clock_text: String,
    hover_right_zone: bool,
    d2d_context: ID2D1DeviceContext,
    bold_format: IDWriteTextFormat,
    regular_format: IDWriteTextFormat,
    right_format: IDWriteTextFormat,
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
                hCursor: LoadCursorW(None, IDC_ARROW).unwrap_or_default(),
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

            let (
                d2d_context,
                bold_format,
                regular_format,
                right_format,
                swap_chain,
                dcomp_device,
                dcomp_target,
                dcomp_visual,
            ) = init_topbar_d2d(hwnd, width_px as u32, height_px as u32, dpi_scale as f32)?;

            let state = Box::new(TopBarWindowState {
                settings,
                monitor,
                width_px,
                height_px,
                appbar,
                fullscreen_hidden: false,
                active_app_name: get_foreground_app_label()
                    .unwrap_or_else(|| "Bureaublad".to_string()),
                clock_text: format_dutch_clock_now(),
                hover_right_zone: false,
                d2d_context,
                bold_format,
                regular_format,
                right_format,
                swap_chain,
                dcomp_device,
                _dcomp_target: dcomp_target,
                _dcomp_visual: dcomp_visual,
            });

            render_topbar_frame(&state)?;
            SetWindowLongPtrW(hwnd, GWLP_USERDATA, Box::into_raw(state) as isize);
            let _ = SetTimer(hwnd, TIMER_LIVE_TICK, 1000, None);
            let _ = ShowWindow(hwnd, SW_SHOWNOACTIVATE);

            Ok(Self { hwnd })
        }
    }
}

impl Drop for D2dTopBarWindow {
    fn drop(&mut self) {
        unsafe {
            let _ = KillTimer(self.hwnd, TIMER_LIVE_TICK);
            let _ = DestroyWindow(self.hwnd);
        }
    }
}

unsafe fn create_topbar_d3d11_device() -> Result<ID3D11Device> {
    let mut d3d_device: Option<ID3D11Device> = None;
    let hw = D3D11CreateDevice(
        None,
        D3D_DRIVER_TYPE_HARDWARE,
        None,
        D3D11_CREATE_DEVICE_BGRA_SUPPORT,
        None,
        D3D11_SDK_VERSION,
        Some(&mut d3d_device),
        None,
        None,
    );
    if hw.is_ok() {
        if let Some(dev) = d3d_device {
            return Ok(dev);
        }
    }
    D3D11CreateDevice(
        None,
        D3D_DRIVER_TYPE_WARP,
        None,
        D3D11_CREATE_DEVICE_BGRA_SUPPORT,
        None,
        D3D11_SDK_VERSION,
        Some(&mut d3d_device),
        None,
        None,
    )?;
    Ok(d3d_device.unwrap())
}

unsafe fn init_topbar_d2d(
    hwnd: HWND,
    width: u32,
    height: u32,
    dpi_scale: f32,
) -> Result<(
    ID2D1DeviceContext,
    IDWriteTextFormat,
    IDWriteTextFormat,
    IDWriteTextFormat,
    IDXGISwapChain1,
    IDCompositionDevice,
    IDCompositionTarget,
    IDCompositionVisual,
)> {
    let d3d_device = create_topbar_d3d11_device()?;
    let dxgi_device: IDXGIDevice = d3d_device.cast()?;

    let d2d_factory: ID2D1Factory1 =
        D2D1CreateFactory(D2D1_FACTORY_TYPE_SINGLE_THREADED, None)?;
    let d2d_device: ID2D1Device = d2d_factory.CreateDevice(&dxgi_device)?;
    let d2d_context = d2d_device.CreateDeviceContext(D2D1_DEVICE_CONTEXT_OPTIONS_NONE)?;

    let dwrite: IDWriteFactory = DWriteCreateFactory(DWRITE_FACTORY_TYPE_SHARED)?;
    let bold_format = dwrite.CreateTextFormat(
        w!("Segoe UI"),
        None,
        DWRITE_FONT_WEIGHT_SEMI_BOLD,
        DWRITE_FONT_STYLE_NORMAL,
        DWRITE_FONT_STRETCH_NORMAL,
        12.5,
        w!("nl-NL"),
    )?;
    bold_format.SetTextAlignment(DWRITE_TEXT_ALIGNMENT_LEADING)?;
    bold_format.SetParagraphAlignment(DWRITE_PARAGRAPH_ALIGNMENT_CENTER)?;

    let regular_format = dwrite.CreateTextFormat(
        w!("Segoe UI"),
        None,
        DWRITE_FONT_WEIGHT_NORMAL,
        DWRITE_FONT_STYLE_NORMAL,
        DWRITE_FONT_STRETCH_NORMAL,
        12.5,
        w!("nl-NL"),
    )?;
    regular_format.SetTextAlignment(DWRITE_TEXT_ALIGNMENT_LEADING)?;
    regular_format.SetParagraphAlignment(DWRITE_PARAGRAPH_ALIGNMENT_CENTER)?;

    let right_format = dwrite.CreateTextFormat(
        w!("Segoe UI"),
        None,
        DWRITE_FONT_WEIGHT_NORMAL,
        DWRITE_FONT_STYLE_NORMAL,
        DWRITE_FONT_STRETCH_NORMAL,
        12.5,
        w!("nl-NL"),
    )?;
    right_format.SetTextAlignment(DWRITE_TEXT_ALIGNMENT_TRAILING)?;
    right_format.SetParagraphAlignment(DWRITE_PARAGRAPH_ALIGNMENT_CENTER)?;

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
        bold_format,
        regular_format,
        right_format,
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

unsafe fn resize_topbar_if_needed(
    state: &mut TopBarWindowState,
    new_w: i32,
    new_h: i32,
) -> Result<()> {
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
    let text_primary = if state.settings.dark_mode {
        D2D1_COLOR_F {
            r: 0.96,
            g: 0.97,
            b: 1.0,
            a: 0.95,
        }
    } else {
        D2D1_COLOR_F {
            r: 0.07,
            g: 0.10,
            b: 0.16,
            a: 0.95,
        }
    };
    let text_muted = if state.settings.dark_mode {
        D2D1_COLOR_F {
            r: 0.84,
            g: 0.88,
            b: 0.95,
            a: 0.80,
        }
    } else {
        D2D1_COLOR_F {
            r: 0.22,
            g: 0.28,
            b: 0.38,
            a: 0.82,
        }
    };
    let accent_color = D2D1_COLOR_F {
        r: 0.28,
        g: 0.56,
        b: 0.98,
        a: 0.95,
    };

    let bg_brush = ctx.CreateSolidColorBrush(&bg_color, None)?;
    let hairline_brush = ctx.CreateSolidColorBrush(&hairline_color, None)?;
    let accent_brush = ctx.CreateSolidColorBrush(&accent_color, None)?;
    let primary_brush = ctx.CreateSolidColorBrush(&text_primary, None)?;
    let muted_brush = ctx.CreateSolidColorBrush(&text_muted, None)?;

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

    // MacDock badge + merk + actieve app links
    let left_dot = D2D1_ROUNDED_RECT {
        rect: D2D_RECT_F {
            left: 14.0,
            top: (h - 10.0) * 0.5,
            right: 24.0,
            bottom: (h + 10.0) * 0.5,
        },
        radiusX: 5.0,
        radiusY: 5.0,
    };
    ctx.FillRoundedRectangle(&left_dot, &accent_brush);

    let brand_w: Vec<u16> = "MacDock".encode_utf16().collect();
    ctx.DrawText(
        &brand_w,
        &state.bold_format,
        &D2D_RECT_F {
            left: 32.0,
            top: 0.0,
            right: 112.0,
            bottom: h,
        },
        &primary_brush,
        D2D1_DRAW_TEXT_OPTIONS_CLIP,
        DWRITE_MEASURING_MODE_NATURAL,
    );

    let app_w: Vec<u16> = state.active_app_name.encode_utf16().collect();
    ctx.DrawText(
        &app_w,
        &state.regular_format,
        &D2D_RECT_F {
            left: 112.0,
            top: 0.0,
            right: (w * 0.55).max(200.0),
            bottom: h,
        },
        &muted_brush,
        D2D1_DRAW_TEXT_OPTIONS_CLIP,
        DWRITE_MEASURING_MODE_NATURAL,
    );

    // Rechts: Snelle instellingen + live Nederlandse klok
    let status_text = format!("Snelle instellingen   |   {}", state.clock_text);
    let status_w: Vec<u16> = status_text.encode_utf16().collect();
    ctx.DrawText(
        &status_w,
        &state.right_format,
        &D2D_RECT_F {
            left: (w - 340.0).max(220.0),
            top: 0.0,
            right: (w - 14.0).max(240.0),
            bottom: h,
        },
        &primary_brush,
        D2D1_DRAW_TEXT_OPTIONS_CLIP,
        DWRITE_MEASURING_MODE_NATURAL,
    );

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

unsafe fn show_topbar_context_menu(hwnd: HWND) {
    let Ok(menu) = CreatePopupMenu() else {
        return;
    };
    let _ = AppendMenuW(
        menu,
        MF_STRING,
        CMD_TOP_RESTORE_TASKBAR,
        w!("Windows-taakbalk herstellen"),
    );
    let _ = AppendMenuW(menu, MF_SEPARATOR, 0, None);
    let _ = AppendMenuW(menu, MF_STRING, CMD_TOP_EXIT, w!("MacDock afsluiten"));

    let mut pt = POINT::default();
    let _ = GetCursorPos(&mut pt);
    let _ = SetForegroundWindow(hwnd);
    let cmd = TrackPopupMenu(
        menu,
        TPM_RETURNCMD | TPM_RIGHTBUTTON | TPM_NONOTIFY,
        pt.x,
        pt.y,
        0,
        hwnd,
        None,
    )
    .0 as usize;
    let _ = DestroyMenu(menu);

    match cmd {
        CMD_TOP_RESTORE_TASKBAR => restore_all_taskbars_safe(),
        CMD_TOP_EXIT => {
            unregister_all_appbars_safe();
            restore_all_taskbars_safe();
            PostQuitMessage(0);
        }
        _ => {}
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
        WM_SETCURSOR if !ptr.is_null() => {
            let state = &*ptr;
            let cursor_id = if state.hover_right_zone {
                IDC_HAND
            } else {
                IDC_ARROW
            };
            if let Ok(cur) = LoadCursorW(None, cursor_id) {
                SetCursor(cur);
            }
            return LRESULT(1);
        }
        WM_MOUSEMOVE if !ptr.is_null() => {
            let state = &mut *ptr;
            let dpi_scale = (state.monitor.dpi_scale_percent as f32 / 100.0).max(1.0);
            let x_dip = ((lparam.0 & 0xFFFF) as i16 as f32) / dpi_scale;
            let w_dip = state.width_px as f32 / dpi_scale;
            state.hover_right_zone = x_dip >= (w_dip - 320.0);
            return LRESULT(0);
        }
        WM_LBUTTONUP if !ptr.is_null() => {
            let state = &*ptr;
            let dpi_scale = (state.monitor.dpi_scale_percent as f32 / 100.0).max(1.0);
            let x_dip = ((lparam.0 & 0xFFFF) as i16 as f32) / dpi_scale;
            let w_dip = state.width_px as f32 / dpi_scale;
            if x_dip >= (w_dip - 150.0) {
                open_notification_center();
            } else if x_dip >= (w_dip - 320.0) {
                open_quick_settings();
            }
            return LRESULT(0);
        }
        WM_RBUTTONUP => {
            show_topbar_context_menu(hwnd);
            return LRESULT(0);
        }
        WM_TIMER if !ptr.is_null() && wparam.0 == TIMER_LIVE_TICK => {
            let state = &mut *ptr;
            let fs_active = is_fullscreen_window_on_monitor(hwnd, &state.monitor);
            if fs_active != state.fullscreen_hidden {
                set_fullscreen_hidden(hwnd, state, fs_active);
            }
            let next_clock = format_dutch_clock_now();
            let next_app = get_foreground_app_label().unwrap_or_else(|| state.active_app_name.clone());
            if next_clock != state.clock_text || next_app != state.active_app_name {
                state.clock_text = next_clock;
                state.active_app_name = next_app;
                if !state.fullscreen_hidden {
                    let _ = render_topbar_frame(state);
                }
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
            let _ = ValidateRect(hwnd, None);
            return LRESULT(0);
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
