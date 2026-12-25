import type { DockSettings } from '../../core/types';
import type { RustProjectFile } from '../rustTemplates';

function escapeRustString(input: string): string {
  return input.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function buildRustCoreFiles(settings: DockSettings): RustProjectFile[] {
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
        : settings.placement === 'Top'
          ? 'DockPlacement::Top'
          : 'DockPlacement::Bottom';

  return [
    {
      path: 'README-RUST.md',
      language: 'markdown',
      summary: 'Nederlandse handleiding voor lokaal compileren met cargo build en GitHub Actions',
      content: `# MacDock voor Windows 11 — Puur Rust (Raw Win32 + Direct2D + Liquid Glass)

Dit is de zelfstandige, puur native **Rust**-versie van MacDock voor Windows 11 met volledige functionele en visuele gelijkheid aan de C#-versie:
- **Echte Windows 11 Acrylic blur + macOS Tahoe Liquid Glass** op het Dock, de bovenbalk, het Instellingen-venster, het Startmenu en de App-kiezer.
- **Tahoe Instellingen-venster** met 4 zijbalk-tabs, 6 visuele presets, tint-swatches, sleepbare sliders, live mini-Dock preview en directe live-synchronisatie.
- **Zwevend MacDock Startmenu** (Favorieten / Geïnstalleerd / Systeem) met live zoeken en 1-klik vastpinnen.
- **App-kiezer + drag-and-drop** van \`.exe\`/\`.lnk\`-bestanden op het Dock, openstaande apps-sectie, Prullenbak en geanimeerde Auto-Hide.
- **Windows AppBar bovenbalk (\`ABE_TOP\`)** zodat gemaximaliseerde vensters nooit overlappen, met fullscreen game/video auto-hide, batterij-indicator en live Nederlandse klok.

De instellingen zijn 1-op-1 compatibel met de C#-versie via \`%LocalAppData%\\MacDock\\settings.json\`.

## Lokaal bouwen op Windows 11

1. Installeer Rust voor Windows via [https://rustup.rs](https://rustup.rs) (inclusief Visual Studio C++ Build Tools).
2. Draai de unit tests:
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

## Veiligheid & Noodherstel

- **Geen \`explorer.exe\` kill**: de Windows-taakbalk en AppBar-werkruimte worden via Rust RAII \`Drop\`-guards en \`panic::set_hook\` altijd veilig hersteld.
- **Sneltoetsen**: \`Ctrl+Shift+R\` herstelt de Windows-taakbalk direct; \`Ctrl+Shift+Q\` sluit MacDock netjes af.
- **Los herstelscript**: dubbelklik op \`Herstel-Windows-Taakbalk.bat\` als je de taakbalk handmatig wilt terugzetten.
`,
    },
    {
      path: 'Cargo.toml',
      language: 'toml',
      summary: 'Cargo manifest met windows-rs (Win32/Direct2D/DirectWrite/DirectComposition/DWM/WIC), serde en release-optimalisatie',
      content: `[package]
name = "macdock"
version = "0.3.0"
edition = "2021"
description = "MacDock voor Windows 11 — Puur Rust (Raw Win32 + Direct2D + DirectComposition + Liquid Glass + Spotlight)"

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
    "Win32_System_DataExchange",
    "Win32_System_Environment",
    "Win32_System_LibraryLoader",
    "Win32_System_Memory",
    "Win32_System_Power",
    "Win32_System_Registry",
    "Win32_System_SystemInformation",
    "Win32_System_Threading",
    "Win32_UI_Controls",
    "Win32_UI_Controls_Dialogs",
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
# Unwind behouden zodat de panic-hook taakbalk en AppBar altijd veilig herstelt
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
  <assemblyIdentity version="0.3.0.0" name="MacDock.Rust.Windows11"/>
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
      summary: 'Hoofdingang: single-instance mutex, centrale AppController, multi-monitor Dock/TopBar, failsafe cleanup en event loop',
      content: `#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod dock_engine;
mod render;
mod settings;
#[cfg(windows)]
mod state;
mod win32;

pub const APP_VERSION: &str = env!("CARGO_PKG_VERSION");

use crate::settings::DockSettingsStore;

#[cfg(windows)]
struct SingleInstanceGuard(windows::Win32::Foundation::HANDLE);

#[cfg(windows)]
impl Drop for SingleInstanceGuard {
    fn drop(&mut self) {
        unsafe {
            let _ = windows::Win32::System::Threading::ReleaseMutex(self.0);
            let _ = windows::Win32::Foundation::CloseHandle(self.0);
        }
    }
}

#[cfg(windows)]
fn run_windows_app() -> windows::core::Result<()> {
    use crate::state::{
        init_controller, rebuild_managed_windows, shutdown_controller,
    };
    use crate::win32::appbar::unregister_all_appbars_safe;
    use crate::win32::system_services::sync_startup_registry;
    use crate::win32::taskbar::{install_panic_restore_hook, TaskbarFailsafeGuard};
    use windows::core::w;
    use windows::Win32::Foundation::{CloseHandle, ERROR_ALREADY_EXISTS, LPARAM, WPARAM};
    use windows::Win32::System::Com::{CoInitializeEx, CoUninitialize, COINIT_APARTMENTTHREADED};
    use windows::Win32::System::Threading::CreateMutexW;
    use windows::Win32::UI::WindowsAndMessaging::{
        DispatchMessageW, GetMessageW, PostMessageW, RegisterWindowMessageW, TranslateMessage,
        HWND_BROADCAST, MSG,
    };

    // Controleer single-instance mutex (gedeeld met de C#-versie) VOORDAT taakbalk of AppBar wordt aangeraakt!
    let _instance_guard = unsafe {
        let handle = CreateMutexW(None, true, w!("Local\\\\MacDock_SingleInstance_Mutex_v1"))?;
        if windows::Win32::Foundation::GetLastError() == ERROR_ALREADY_EXISTS {
            let activate_msg = RegisterWindowMessageW(w!("MacDock_ActivateExistingInstance_v1"));
            if activate_msg != 0 {
                let _ = PostMessageW(HWND_BROADCAST, activate_msg, WPARAM(0), LPARAM(0));
            }
            let _ = CloseHandle(handle);
            return Ok(());
        }
        SingleInstanceGuard(handle)
    };

    install_panic_restore_hook();

    unsafe {
        let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
    }

    let store = DockSettingsStore::new();
    let app_settings = store.load_or_create_default();
    let _ = sync_startup_registry(app_settings.start_with_windows);

    // RAII failsafe: herstelt de originele Windows-taakbalk gegarandeerd bij afsluiten of panic
    let _taskbar_guard = TaskbarFailsafeGuard::new(app_settings.hide_windows_taskbar);

    init_controller(app_settings);
    rebuild_managed_windows()?;

    unsafe {
        let mut msg = MSG::default();
        while GetMessageW(&mut msg, None, 0, 0).0 > 0 {
            let _ = TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
        shutdown_controller();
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
        "MacDock Rust v{} core geladen ({} vastgezette apps). Compileer op Windows 11 voor de Direct2D Liquid Glass UI.",
        APP_VERSION,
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
      summary: 'Volledig 1-op-1 C#-compatibele serde_json instellingen (%LocalAppData%\\MacDock\\settings.json) inclusief Liquid Glass tint- en indicator-helpers',
      content: `use serde::{Deserialize, Deserializer, Serialize};
use std::fs;
use std::path::PathBuf;

pub const MACOS_MIN_FLOATING_EDGE_OFFSET: f64 = 12.0;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub enum DockPlacement {
    Bottom = 0,
    Left = 1,
    Right = 2,
    Top = 3,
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
                formatter.write_str("0/1/2/3 or Bottom/Left/Right/Top")
            }

            fn visit_i64<E>(self, v: i64) -> Result<Self::Value, E> {
                Ok(match v {
                    1 => DockPlacement::Left,
                    2 => DockPlacement::Right,
                    3 => DockPlacement::Top,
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
                } else if v.eq_ignore_ascii_case("Top") {
                    Ok(DockPlacement::Top)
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
    pub has_auto_hide_v4: bool,
    pub icon_size: f64,
    pub magnification: bool,
    pub magnification_boost: f64,
    pub opacity: f64,
    pub dark_mode: bool,
    pub show_running_indicators: bool,
    pub has_appearance_v2: bool,
    pub glass_material: String,
    pub corner_radius: f64,
    pub edge_offset: f64,
    pub icon_spacing: f64,
    pub dock_padding: f64,
    pub dock_tint: String,
    pub custom_tint_hex: String,
    pub border_style: String,
    pub shadow_intensity: String,
    pub show_icon_backgrounds: bool,
    pub indicator_style: String,
    pub indicator_color: String,
    pub has_taskbar_v3: bool,
    pub hide_windows_taskbar: bool,
    pub show_top_menu_bar: bool,
    pub show_start_and_search_on_dock: bool,
    pub show_running_apps_section: bool,
    pub show_recycle_bin_on_dock: bool,
    pub start_with_windows: bool,
    pub has_start_overlay_v5: bool,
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
            has_auto_hide_v4: true,
            icon_size: ${settings.iconSize.toFixed(1)},
            magnification: ${settings.magnification ? 'true' : 'false'},
            magnification_boost: ${settings.magnificationBoost.toFixed(2)},
            opacity: ${settings.opacity.toFixed(2)},
            dark_mode: ${settings.theme !== 'light' ? 'true' : 'false'},
            show_running_indicators: ${settings.showRunningIndicators ? 'true' : 'false'},
            has_appearance_v2: true,
            glass_material: "${escapeRustString(settings.glassMaterial)}".to_string(),
            corner_radius: ${settings.cornerRadius.toFixed(1)},
            edge_offset: ${settings.edgeOffset.toFixed(1)},
            icon_spacing: ${settings.iconSpacing.toFixed(1)},
            dock_padding: ${settings.dockPadding.toFixed(1)},
            dock_tint: "${escapeRustString(settings.dockTint)}".to_string(),
            custom_tint_hex: "${escapeRustString(settings.customTintHex)}".to_string(),
            border_style: "${escapeRustString(settings.borderStyle)}".to_string(),
            shadow_intensity: "${escapeRustString(settings.shadowIntensity)}".to_string(),
            show_icon_backgrounds: ${settings.showIconBackgrounds ? 'true' : 'false'},
            indicator_style: "${escapeRustString(settings.indicatorStyle)}".to_string(),
            indicator_color: "${escapeRustString(settings.indicatorColor)}".to_string(),
            has_taskbar_v3: true,
            hide_windows_taskbar: true,
            show_top_menu_bar: true,
            show_start_and_search_on_dock: true,
            show_running_apps_section: true,
            show_recycle_bin_on_dock: true,
            start_with_windows: false,
            has_start_overlay_v5: true,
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
        if !matches!(
            self.glass_material.to_ascii_lowercase().as_str(),
            "liquid-glass" | "frosted" | "solid"
        ) {
            self.glass_material = "liquid-glass".to_string();
        }
        if self.dock_tint.trim().is_empty() {
            self.dock_tint = "auto".to_string();
        }
        if self.border_style.trim().is_empty() {
            self.border_style = "subtle".to_string();
        }
        if self.shadow_intensity.trim().is_empty() {
            self.shadow_intensity = "soft".to_string();
        }
        if self.indicator_style.trim().is_empty() {
            self.indicator_style = "dot".to_string();
        }
        if self.indicator_color.trim().is_empty() {
            self.indicator_color = "auto".to_string();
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

    pub fn apply_style_preset(&mut self, preset_id: &str) {
        match preset_id {
            "liquid-glass" => {
                self.glass_material = "liquid-glass".to_string();
                self.dock_tint = "auto".to_string();
                self.corner_radius = 26.0;
                self.opacity = 0.78;
                self.border_style = "crisp".to_string();
                self.shadow_intensity = "deep".to_string();
                self.show_icon_backgrounds = true;
            }
            "frosted" => {
                self.glass_material = "frosted".to_string();
                self.dock_tint = "auto".to_string();
                self.corner_radius = 22.0;
                self.opacity = 0.82;
                self.border_style = "subtle".to_string();
                self.shadow_intensity = "soft".to_string();
                self.show_icon_backgrounds = false;
            }
            "floating-pill" => {
                self.glass_material = "frosted".to_string();
                self.dock_tint = "obsidian".to_string();
                self.corner_radius = 30.0;
                self.edge_offset = 18.0;
                self.opacity = 0.80;
                self.border_style = "crisp".to_string();
                self.shadow_intensity = "deep".to_string();
            }
            "minimal-flat" => {
                self.glass_material = "solid".to_string();
                self.dock_tint = "auto".to_string();
                self.corner_radius = 10.0;
                self.opacity = 0.94;
                self.border_style = "subtle".to_string();
                self.shadow_intensity = "none".to_string();
                self.show_icon_backgrounds = false;
            }
            "studio-matte" => {
                self.glass_material = "solid".to_string();
                self.dock_tint = "obsidian".to_string();
                self.corner_radius = 16.0;
                self.opacity = 0.96;
                self.border_style = "crisp".to_string();
                self.shadow_intensity = "soft".to_string();
            }
            "ocean-liquid" => {
                self.glass_material = "liquid-glass".to_string();
                self.dock_tint = "ocean".to_string();
                self.corner_radius = 26.0;
                self.opacity = 0.78;
                self.border_style = "accent".to_string();
                self.shadow_intensity = "deep".to_string();
                self.show_icon_backgrounds = true;
            }
            _ => {}
        }
    }
}

pub fn parse_hex_rgb(hex: &str) -> Option<(f32, f32, f32)> {
    let cleaned = hex.trim().trim_start_matches('#');
    if cleaned.len() != 6 {
        return None;
    }
    let r = u8::from_str_radix(&cleaned[0..2], 16).ok()?;
    let g = u8::from_str_radix(&cleaned[2..4], 16).ok()?;
    let b = u8::from_str_radix(&cleaned[4..6], 16).ok()?;
    Some((r as f32 / 255.0, g as f32 / 255.0, b as f32 / 255.0))
}

pub fn resolve_tint_rgb(tint: &str, custom_hex: &str, dark_mode: bool) -> (f32, f32, f32) {
    match tint.to_ascii_lowercase().as_str() {
        "obsidian" => (0.05, 0.06, 0.09),
        "ocean" => {
            if dark_mode {
                (0.06, 0.14, 0.26)
            } else {
                (0.84, 0.92, 0.99)
            }
        }
        "emerald" => {
            if dark_mode {
                (0.05, 0.18, 0.14)
            } else {
                (0.84, 0.96, 0.92)
            }
        }
        "plum" => {
            if dark_mode {
                (0.16, 0.09, 0.24)
            } else {
                (0.93, 0.87, 0.98)
            }
        }
        "warm" => {
            if dark_mode {
                (0.20, 0.13, 0.08)
            } else {
                (0.98, 0.93, 0.86)
            }
        }
        "custom" => parse_hex_rgb(custom_hex).unwrap_or(if dark_mode {
            (0.08, 0.11, 0.18)
        } else {
            (0.94, 0.96, 0.99)
        }),
        _ => {
            if dark_mode {
                (0.08, 0.11, 0.18)
            } else {
                (0.95, 0.97, 0.99)
            }
        }
    }
}

pub fn resolve_indicator_rgb(preset: &str, dark_mode: bool) -> (f32, f32, f32) {
    match preset.to_ascii_lowercase().as_str() {
        "sky" => (0.22, 0.74, 0.98),
        "emerald" => (0.20, 0.83, 0.60),
        "amber" => (0.98, 0.75, 0.15),
        "rose" => (0.98, 0.44, 0.52),
        _ => {
            if dark_mode {
                (0.94, 0.97, 1.0)
            } else {
                (0.12, 0.18, 0.28)
            }
        }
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
            "GlassMaterial": "liquid-glass",
            "DockTint": "ocean",
            "BorderStyle": "crisp",
            "IndicatorStyle": "pill",
            "UseMacDockStartMenu": true,
            "DuckDockForWindowsShellOverlays": true
        }"#;
        let parsed = serde_json::from_str::<DockSettings>(sample)
            .unwrap()
            .sanitize();
        assert_eq!(parsed.placement, DockPlacement::Left);
        assert_eq!(parsed.auto_hide_duration_ms, 700);
        assert_eq!(parsed.dock_tint, "ocean");
        assert_eq!(parsed.indicator_style, "pill");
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
        let sample_top = r#"{
            "SchemaVersion": 1,
            "Placement": "Top"
        }"#;
        let parsed_top = serde_json::from_str::<DockSettings>(sample_top)
            .unwrap()
            .sanitize();
        assert_eq!(parsed_top.placement, DockPlacement::Top);

        let sample_top_int = r#"{ "Placement": 3 }"#;
        let parsed_top_int = serde_json::from_str::<DockSettings>(sample_top_int)
            .unwrap()
            .sanitize();
        assert_eq!(parsed_top_int.placement, DockPlacement::Top);
    }

    #[test]
    fn quick_move_preserves_macos_floating_margin() {
        let mut s = DockSettings::default();
        s.edge_offset = 0.0;
        s.move_with_floating_margin(DockPlacement::Right);
        assert_eq!(s.placement, DockPlacement::Right);
        assert_eq!(s.edge_offset, MACOS_MIN_FLOATING_EDGE_OFFSET);
    }

    #[test]
    fn style_preset_and_hex_tint_helpers_work() {
        let mut s = DockSettings::default();
        s.apply_style_preset("ocean-liquid");
        assert_eq!(s.glass_material, "liquid-glass");
        assert_eq!(s.dock_tint, "ocean");
        assert_eq!(s.border_style, "accent");
        let rgb = parse_hex_rgb("#38BDF8").unwrap();
        assert!(rgb.2 > 0.9);
    }
}
`,
    },
    {
      path: 'src/dock_engine.rs',
      language: 'rust',
      summary: 'Pure Rust kernlogica (0 unsafe): magnificatie-curve, zwevende positieberekening zonder dubbele AppBar-inset, animaties en startmenu-categorieën',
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

/// Kubische ease-out voor vloeiend auto-hide en wegduiken bij Windows Start/Zoeken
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
        DockPlacement::Top => {
            let x = monitor_area.left + (monitor_area.width - dock_width_px) / 2;
            let y = safe_top + offset;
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
        || lower.starts_with("%systemroot%\\\\")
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
        let (tx, ty) =
            compute_dock_position_px(monitor, monitor, 540, 76, DockPlacement::Top, 18, 30);
        assert_eq!(tx, (1920 - 540) / 2);
        assert_eq!(ty, 30 + 18);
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

    #[test]
    fn spotlight_calculator_evaluates_math_and_ignores_plain_numbers() {
        assert_eq!(evaluate_spotlight_expression("128 * 4.5").as_deref(), Some("576"));
        assert_eq!(evaluate_spotlight_expression("(42 + 8) / 2").as_deref(), Some("25"));
        assert_eq!(evaluate_spotlight_expression("19,95 * 2").as_deref(), Some("39.9"));
        assert_eq!(evaluate_spotlight_expression("2^10").as_deref(), Some("1024"));
        assert_eq!(evaluate_spotlight_expression("sqrt(144) + 3").as_deref(), Some("15"));
        assert_eq!(evaluate_spotlight_expression("200 * 15%").as_deref(), Some("30"));
        assert_eq!(evaluate_spotlight_expression("2026"), None);
        assert_eq!(evaluate_spotlight_expression("10 / 0"), None);
    }

    #[test]
    fn spotlight_query_scoring_prioritizes_exact_and_prefix_matches() {
        assert!(score_spotlight_match("code", "Code") > score_spotlight_match("code", "VS Code"));
        assert!(score_spotlight_match("edge", "Edge Browser") > score_spotlight_match("edge", "Knowledge"));
        assert_eq!(score_spotlight_match("xyz", "Notepad"), 0);
    }
}

pub fn score_spotlight_match(query_lower: &str, text: &str) -> i32 {
    if query_lower.is_empty() || text.trim().is_empty() {
        return 0;
    }
    let hay = text.to_ascii_lowercase();
    if hay == query_lower {
        return 100;
    }
    if hay.starts_with(query_lower) {
        return 85;
    }
    let spaced = format!(" {}", query_lower);
    let dashed = format!("-{}", query_lower);
    let under = format!("_{}", query_lower);
    if hay.contains(&spaced) || hay.contains(&dashed) || hay.contains(&under) {
        return 65;
    }
    if hay.contains(query_lower) {
        return 45;
    }
    0
}

pub fn evaluate_spotlight_expression(raw: &str) -> Option<String> {
    let mut trimmed = raw.trim();
    if let Some(rest) = trimmed.strip_prefix('=') {
        trimmed = rest.trim();
    }
    if trimmed.is_empty() || trimmed.len() > 96 {
        return None;
    }

    let mut has_digit = false;
    let mut has_op = false;
    for (idx, ch) in trimmed.chars().enumerate() {
        if ch.is_ascii_digit() {
            has_digit = true;
        }
        if matches!(ch, '+' | '-' | '*' | '/' | '%' | '^' | '(' | ')' | 'x' | 'X' | '×' | '÷')
            && (idx > 0 || ch == '(')
        {
            has_op = true;
        }
    }
    let lower_chk = trimmed.to_ascii_lowercase();
    if lower_chk.contains("sqrt(") || lower_chk.contains("abs(") {
        has_op = true;
    }
    if !has_digit || !has_op {
        return None;
    }

    let replaced = trimmed.replace(',', ".").replace('×', "*").replace('÷', "/");
    let chars: Vec<char> = replaced.chars().collect();
    let mut clean = String::with_capacity(replaced.len());
    for (i, &c) in chars.iter().enumerate() {
        if (c == 'x' || c == 'X') && i > 0 && i + 1 < chars.len() {
            clean.push('*');
        } else {
            clean.push(c);
        }
    }

    struct CalcParser {
        bytes: Vec<char>,
        pos: usize,
    }
    impl CalcParser {
        fn skip_ws(&mut self) {
            while self.pos < self.bytes.len() && self.bytes[self.pos].is_whitespace() {
                self.pos += 1;
            }
        }
        fn parse_add_sub_entry(&mut self) -> Option<f64> {
            let mut val = self.parse_mul_div()?;
            loop {
                self.skip_ws();
                if self.pos >= self.bytes.len() {
                    break;
                }
                let op = self.bytes[self.pos];
                if op != '+' && op != '-' {
                    break;
                }
                self.pos += 1;
                let rhs = self.parse_mul_div()?;
                val = if op == '+' { val + rhs } else { val - rhs };
            }
            Some(val)
        }
        fn parse_mul_div(&mut self) -> Option<f64> {
            let mut val = self.parse_power()?;
            loop {
                self.skip_ws();
                if self.pos >= self.bytes.len() {
                    break;
                }
                let op = self.bytes[self.pos];
                if op != '*' && op != '/' && op != '%' {
                    break;
                }
                self.pos += 1;
                let rhs = self.parse_power()?;
                if op == '*' {
                    val *= rhs;
                } else if op == '/' {
                    if rhs.abs() < 1e-15 {
                        return None;
                    }
                    val /= rhs;
                } else {
                    if rhs.abs() < 1e-15 {
                        return None;
                    }
                    val %= rhs;
                }
            }
            Some(val)
        }
        fn parse_power(&mut self) -> Option<f64> {
            let mut val = self.parse_unary()?;
            self.skip_ws();
            if self.pos < self.bytes.len() && self.bytes[self.pos] == '^' {
                self.pos += 1;
                let exp = self.parse_power()?;
                val = val.powf(exp);
            }
            Some(val)
        }
        fn parse_unary(&mut self) -> Option<f64> {
            self.skip_ws();
            if self.pos < self.bytes.len() && self.bytes[self.pos] == '+' {
                self.pos += 1;
                return self.parse_unary();
            }
            if self.pos < self.bytes.len() && self.bytes[self.pos] == '-' {
                self.pos += 1;
                return Some(-self.parse_unary()?);
            }
            self.parse_primary()
        }
        fn parse_primary(&mut self) -> Option<f64> {
            self.skip_ws();
            if self.pos >= self.bytes.len() {
                return None;
            }
            if self.bytes[self.pos] == '(' {
                self.pos += 1;
                let v = self.parse_add_sub_entry()?;
                self.skip_ws();
                if self.pos >= self.bytes.len() || self.bytes[self.pos] != ')' {
                    return None;
                }
                self.pos += 1;
                return Some(v);
            }
            if self.bytes[self.pos].is_ascii_alphabetic() {
                let start = self.pos;
                while self.pos < self.bytes.len() && self.bytes[self.pos].is_ascii_alphabetic() {
                    self.pos += 1;
                }
                let name: String = self.bytes[start..self.pos]
                    .iter()
                    .collect::<String>()
                    .to_ascii_lowercase();
                self.skip_ws();
                if name == "pi" {
                    return Some(std::f64::consts::PI);
                }
                if self.pos >= self.bytes.len() || self.bytes[self.pos] != '(' {
                    return None;
                }
                self.pos += 1;
                let arg = self.parse_add_sub_entry()?;
                self.skip_ws();
                if self.pos >= self.bytes.len() || self.bytes[self.pos] != ')' {
                    return None;
                }
                self.pos += 1;
                return match name.as_str() {
                    "sqrt" if arg >= 0.0 => Some(arg.sqrt()),
                    "abs" => Some(arg.abs()),
                    _ => None,
                };
            }
            let start = self.pos;
            let mut has_dot = false;
            let mut has_digits = false;
            while self.pos < self.bytes.len() {
                let c = self.bytes[self.pos];
                if c.is_ascii_digit() {
                    has_digits = true;
                    self.pos += 1;
                } else if c == '.' && !has_dot {
                    has_dot = true;
                    self.pos += 1;
                } else {
                    break;
                }
            }
            if !has_digits {
                return None;
            }
            let num_str: String = self.bytes[start..self.pos].iter().collect();
            let mut val: f64 = num_str.parse().ok()?;
            self.skip_ws();
            if self.pos < self.bytes.len() && self.bytes[self.pos] == '%' {
                let mut next = self.pos + 1;
                while next < self.bytes.len() && self.bytes[next].is_whitespace() {
                    next += 1;
                }
                if next >= self.bytes.len()
                    || matches!(self.bytes[next], ')' | '+' | '-' | '*' | '/')
                {
                    self.pos += 1;
                    val /= 100.0;
                }
            }
            Some(val)
        }
    }

    let mut parser = CalcParser {
        bytes: clean.chars().collect(),
        pos: 0,
    };
    let val = parser.parse_add_sub_entry()?;
    parser.skip_ws();
    if parser.pos < parser.bytes.len() || !val.is_finite() {
        return None;
    }
    let rounded = (val * 1e10).round() / 1e10;
    if (rounded - rounded.round()).abs() < 1e-9 && rounded.abs() < 1e15 {
        Some(format!("{}", rounded.round() as i64))
    } else {
        let s = format!("{:.10}", rounded);
        Some(s.trim_end_matches('0').trim_end_matches('.').to_string())
    }
}
`,
    },
    {
      path: 'src/state.rs',
      language: 'rust',
      summary: 'Centrale UI-thread AppController voor live synchronisatie tussen Dock, Bovenbalk, Tahoe Instellingen, Startmenu en App-kiezer',
      content: `use crate::render::d2d_context_menu::{ContextMenuEntry, TahoeContextMenuWindow};
use crate::render::d2d_dock::D2dDockWindow;
use crate::render::d2d_popovers::{
    AppPickerWindow, DockTooltipWindow, MacDockSpotlightWindow, MacDockStartMenuWindow,
};
use crate::render::d2d_settings::TahoeSettingsWindow;
use crate::render::d2d_topbar::D2dTopBarWindow;
use crate::settings::{DockItem, DockSettings, DockSettingsStore};
use crate::win32::appbar::unregister_all_appbars_safe;
use crate::win32::monitors::{enumerate_monitors, resolve_monitor_at_cursor, MonitorDescriptor};
use crate::win32::system_services::{
    browse_executable_file, scan_installed_apps, sync_startup_registry, AppCandidate,
};
use crate::win32::taskbar::{restore_all_taskbars_safe, set_taskbars_hidden};
use std::cell::RefCell;
use std::path::Path;
use windows::core::Result;
use windows::Win32::Foundation::{HWND, LPARAM, WPARAM};
use windows::Win32::UI::WindowsAndMessaging::{PostMessageW, PostQuitMessage, WM_APP};

pub const WM_APP_SETTINGS_CHANGED: u32 = WM_APP + 10;

pub struct AppController {
    pub settings: DockSettings,
    pub store: DockSettingsStore,
    pub docks: Vec<D2dDockWindow>,
    pub topbars: Vec<D2dTopBarWindow>,
    pub settings_window: Option<TahoeSettingsWindow>,
    pub start_menu_window: Option<MacDockStartMenuWindow>,
    pub spotlight_window: Option<MacDockSpotlightWindow>,
    pub app_picker_window: Option<AppPickerWindow>,
    pub context_menu_window: Option<TahoeContextMenuWindow>,
    pub tooltip_window: Option<DockTooltipWindow>,
    pub cached_candidates: Vec<AppCandidate>,
    pub last_monitor_key: String,
    pub last_all_monitors: bool,
    pub last_show_topbar: bool,
}

thread_local! {
    static CONTROLLER: RefCell<Option<AppController>> = const { RefCell::new(None) };
}

pub fn init_controller(settings: DockSettings) {
    let candidates = scan_installed_apps();
    let monitor_key = settings.monitor_device_name.clone();
    let all_monitors = settings.show_on_all_monitors;
    let show_topbar = settings.show_top_menu_bar;

    CONTROLLER.with(|slot| {
        *slot.borrow_mut() = Some(AppController {
            settings,
            store: DockSettingsStore::new(),
            docks: Vec::new(),
            topbars: Vec::new(),
            settings_window: None,
            start_menu_window: None,
            spotlight_window: None,
            app_picker_window: None,
            context_menu_window: None,
            tooltip_window: None,
            cached_candidates: candidates,
            last_monitor_key: monitor_key,
            last_all_monitors: all_monitors,
            last_show_topbar: show_topbar,
        });
    });
}

pub fn shutdown_controller() {
    let taken = CONTROLLER.with(|slot| slot.borrow_mut().take());
    if let Some(mut ctrl) = taken {
        ctrl.tooltip_window = None;
        ctrl.context_menu_window = None;
        ctrl.start_menu_window = None;
        ctrl.spotlight_window = None;
        ctrl.app_picker_window = None;
        ctrl.settings_window = None;
        ctrl.docks.clear();
        ctrl.topbars.clear();
    }
}

pub fn current_settings() -> DockSettings {
    CONTROLLER.with(|slot| {
        slot.borrow()
            .as_ref()
            .map(|c| c.settings.clone())
            .unwrap_or_default()
    })
}

pub fn cached_app_candidates() -> Vec<AppCandidate> {
    CONTROLLER.with(|slot| {
        slot.borrow()
            .as_ref()
            .map(|c| c.cached_candidates.clone())
            .unwrap_or_default()
    })
}

pub fn resolve_target_monitors(settings: &DockSettings) -> Vec<MonitorDescriptor> {
    let monitors = enumerate_monitors();
    if monitors.is_empty() {
        return Vec::new();
    }
    if settings.show_on_all_monitors {
        return monitors;
    }
    let chosen = monitors
        .iter()
        .find(|m| {
            !settings.monitor_device_name.eq_ignore_ascii_case("Primary")
                && m.device_name
                    .eq_ignore_ascii_case(&settings.monitor_device_name)
        })
        .or_else(|| monitors.iter().find(|m| m.is_primary))
        .or_else(|| monitors.first())
        .cloned();
    chosen.into_iter().collect()
}

pub fn rebuild_managed_windows() -> Result<()> {
    let (settings, old_docks, old_topbars) = CONTROLLER.with(|slot| {
        let mut guard = slot.borrow_mut();
        let ctrl = guard.as_mut().expect("AppController niet geïnitialiseerd");
        ctrl.last_monitor_key = ctrl.settings.monitor_device_name.clone();
        ctrl.last_all_monitors = ctrl.settings.show_on_all_monitors;
        ctrl.last_show_topbar = ctrl.settings.show_top_menu_bar;
        (
            ctrl.settings.clone(),
            std::mem::take(&mut ctrl.docks),
            std::mem::take(&mut ctrl.topbars),
        )
    });

    drop(old_docks);
    drop(old_topbars);
    unregister_all_appbars_safe();

    let targets = resolve_target_monitors(&settings);
    let mut new_topbars = Vec::new();
    if settings.show_top_menu_bar {
        for mon in &targets {
            if let Ok(tb) = D2dTopBarWindow::create(settings.clone(), mon.clone()) {
                new_topbars.push(tb);
            }
        }
    }

    // Her-enumereer monitoren zodat work_area de nieuwe AppBar-reservering direct bevat
    let refreshed = resolve_target_monitors(&settings);
    let mut new_docks = Vec::new();
    for mon in &refreshed {
        new_docks.push(D2dDockWindow::create(settings.clone(), mon.clone())?);
    }

    CONTROLLER.with(|slot| {
        if let Some(ctrl) = slot.borrow_mut().as_mut() {
            ctrl.topbars = new_topbars;
            ctrl.docks = new_docks;
        }
    });
    Ok(())
}

pub fn update_settings<F>(mutator: F)
where
    F: FnOnce(&mut DockSettings),
{
    let (needs_rebuild, hide_tb, start_win, hwnds) = CONTROLLER.with(|slot| {
        let mut guard = slot.borrow_mut();
        let Some(ctrl) = guard.as_mut() else {
            return (false, false, false, Vec::new());
        };
        mutator(&mut ctrl.settings);
        ctrl.settings = ctrl.settings.clone().sanitize();
        let _ = ctrl.store.save(&ctrl.settings);

        let needs_rebuild = ctrl.settings.show_on_all_monitors != ctrl.last_all_monitors
            || !ctrl
                .settings
                .monitor_device_name
                .eq_ignore_ascii_case(&ctrl.last_monitor_key)
            || ctrl.settings.show_top_menu_bar != ctrl.last_show_topbar;

        let mut handles: Vec<HWND> = Vec::new();
        for d in &ctrl.docks {
            handles.push(d.hwnd());
        }
        for tb in &ctrl.topbars {
            handles.push(tb.hwnd());
        }
        if let Some(ref sw) = ctrl.settings_window {
            handles.push(sw.hwnd());
        }
        if let Some(ref sm) = ctrl.start_menu_window {
            handles.push(sm.hwnd());
        }
        if let Some(ref ap) = ctrl.app_picker_window {
            handles.push(ap.hwnd());
        }
        if let Some(ref cm) = ctrl.context_menu_window {
            handles.push(cm.hwnd());
        }
        (
            needs_rebuild,
            ctrl.settings.hide_windows_taskbar,
            ctrl.settings.start_with_windows,
            handles,
        )
    });

    set_taskbars_hidden(hide_tb);
    let _ = sync_startup_registry(start_win);

    if needs_rebuild {
        let _ = rebuild_managed_windows();
    }

    unsafe {
        for h in hwnds {
            if !h.0.is_null() {
                let _ = PostMessageW(h, WM_APP_SETTINGS_CHANGED, WPARAM(0), LPARAM(0));
            }
        }
    }
}

pub fn pin_app_path(target_path: &str, display_name: Option<&str>) {
    let trimmed = target_path.trim();
    if trimmed.is_empty() {
        return;
    }
    let name = display_name
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| {
            Path::new(trimmed)
                .file_stem()
                .map(|s| s.to_string_lossy().into_owned())
                .unwrap_or_else(|| "Applicatie".to_string())
        });

    update_settings(|s| {
        if s.pinned_items
            .iter()
            .any(|p| p.target_path.eq_ignore_ascii_case(trimmed))
        {
            return;
        }
        let next_order = s.pinned_items.len() as i32;
        s.pinned_items.push(DockItem {
            id: format!("pin-{}-{}", next_order, name.to_ascii_lowercase()),
            display_name: name,
            target_path: trimmed.to_string(),
            source_path: Some(trimmed.to_string()),
            arguments: None,
            working_directory: None,
            kind: if trimmed.to_ascii_lowercase().ends_with(".lnk") {
                1
            } else {
                0
            },
            order: next_order,
        });
    });
}

pub fn toggle_start_favorite(key: &str) {
    let normalized = key.trim().to_ascii_lowercase();
    if normalized.is_empty() {
        return;
    }
    update_settings(|s| {
        if let Some(pos) = s
            .start_menu_favorite_keys
            .iter()
            .position(|k| k.eq_ignore_ascii_case(&normalized))
        {
            s.start_menu_favorite_keys.remove(pos);
        } else {
            s.start_menu_favorite_keys.push(normalized);
        }
    });
}

pub fn open_settings_window() {
    let existing = CONTROLLER.with(|slot| {
        slot.borrow()
            .as_ref()
            .and_then(|c| c.settings_window.as_ref().map(|w| w.hwnd()))
    });
    if let Some(hwnd) = existing {
        TahoeSettingsWindow::focus(hwnd);
        return;
    }
    let settings = current_settings();
    if let Ok(win) = TahoeSettingsWindow::create(settings) {
        CONTROLLER.with(|slot| {
            if let Some(ctrl) = slot.borrow_mut().as_mut() {
                ctrl.settings_window = Some(win);
            }
        });
    }
}

pub fn on_settings_window_closed() {
    CONTROLLER.with(|slot| {
        if let Ok(mut guard) = slot.try_borrow_mut() {
            if let Some(ctrl) = guard.as_mut() {
                ctrl.settings_window = None;
            }
        }
    });
}

pub fn toggle_start_menu_window(anchor_monitor: &MonitorDescriptor) {
    let (existing_sm, existing_sp) = CONTROLLER.with(|slot| {
        let mut guard = slot.borrow_mut();
        match guard.as_mut() {
            Some(ctrl) => (ctrl.start_menu_window.take(), ctrl.spotlight_window.take()),
            None => (None, None),
        }
    });
    drop(existing_sp);
    if existing_sm.is_some() {
        drop(existing_sm);
        return;
    }

    let settings = current_settings();
    let candidates = cached_app_candidates();
    if let Ok(win) = MacDockStartMenuWindow::create(settings, anchor_monitor.clone(), candidates) {
        CONTROLLER.with(|slot| {
            if let Some(ctrl) = slot.borrow_mut().as_mut() {
                ctrl.start_menu_window = Some(win);
            }
        });
    }
}

pub fn on_start_menu_closed() {
    CONTROLLER.with(|slot| {
        if let Ok(mut guard) = slot.try_borrow_mut() {
            if let Some(ctrl) = guard.as_mut() {
                ctrl.start_menu_window = None;
            }
        }
    });
}

pub fn toggle_spotlight_window(anchor_monitor: Option<&MonitorDescriptor>) {
    let (existing_sp, existing_sm) = CONTROLLER.with(|slot| {
        let mut guard = slot.borrow_mut();
        match guard.as_mut() {
            Some(ctrl) => (ctrl.spotlight_window.take(), ctrl.start_menu_window.take()),
            None => (None, None),
        }
    });
    drop(existing_sm);
    if existing_sp.is_some() {
        drop(existing_sp);
        return;
    }

    let monitor = anchor_monitor
        .cloned()
        .or_else(resolve_monitor_at_cursor)
        .or_else(|| enumerate_monitors().into_iter().next());
    let Some(monitor) = monitor else {
        return;
    };

    let settings = current_settings();
    let candidates = cached_app_candidates();
    if let Ok(win) = MacDockSpotlightWindow::create(settings, monitor, candidates) {
        CONTROLLER.with(|slot| {
            if let Some(ctrl) = slot.borrow_mut().as_mut() {
                ctrl.spotlight_window = Some(win);
            }
        });
    }
}

pub fn on_spotlight_closed() {
    CONTROLLER.with(|slot| {
        if let Ok(mut guard) = slot.try_borrow_mut() {
            if let Some(ctrl) = guard.as_mut() {
                ctrl.spotlight_window = None;
            }
        }
    });
}

pub fn toggle_hide_taskbar() {
    update_settings(|s| {
        s.hide_windows_taskbar = !s.hide_windows_taskbar;
    });
}

pub fn restore_taskbar_emergency() {
    update_settings(|s| {
        s.hide_windows_taskbar = false;
    });
    restore_all_taskbars_safe();
}

pub fn open_app_picker_window() {
    let existing = CONTROLLER.with(|slot| {
        slot.borrow()
            .as_ref()
            .and_then(|c| c.app_picker_window.as_ref().map(|w| w.hwnd()))
    });
    if let Some(hwnd) = existing {
        AppPickerWindow::focus(hwnd);
        return;
    }
    let settings = current_settings();
    let candidates = cached_app_candidates();
    if let Ok(win) = AppPickerWindow::create(settings, candidates) {
        CONTROLLER.with(|slot| {
            if let Some(ctrl) = slot.borrow_mut().as_mut() {
                ctrl.app_picker_window = Some(win);
            }
        });
    }
}

pub fn on_app_picker_closed() {
    CONTROLLER.with(|slot| {
        if let Ok(mut guard) = slot.try_borrow_mut() {
            if let Some(ctrl) = guard.as_mut() {
                ctrl.app_picker_window = None;
            }
        }
    });
}

pub fn open_context_menu(
    owner_hwnd: HWND,
    anchor_x_px: i32,
    anchor_y_px: i32,
    header_title: String,
    header_badge: String,
    entries: Vec<ContextMenuEntry>,
) {
    let existing = CONTROLLER.with(|slot| {
        slot.borrow_mut()
            .as_mut()
            .and_then(|ctrl| ctrl.context_menu_window.take())
    });
    drop(existing);

    let settings = current_settings();
    if let Ok(win) = TahoeContextMenuWindow::create(
        owner_hwnd,
        anchor_x_px,
        anchor_y_px,
        header_title,
        header_badge,
        entries,
        settings,
    ) {
        CONTROLLER.with(|slot| {
            if let Some(ctrl) = slot.borrow_mut().as_mut() {
                ctrl.context_menu_window = Some(win);
            }
        });
    }
}

pub fn on_context_menu_closed() {
    CONTROLLER.with(|slot| {
        if let Ok(mut guard) = slot.try_borrow_mut() {
            if let Some(ctrl) = guard.as_mut() {
                ctrl.context_menu_window = None;
            }
        }
    });
}

pub fn is_context_menu_open() -> bool {
    CONTROLLER.with(|slot| {
        slot.borrow()
            .as_ref()
            .map(|c| c.context_menu_window.is_some())
            .unwrap_or(false)
    })
}

pub fn browse_and_pin_app(owner: HWND) {
    if let Some(path) = browse_executable_file(owner) {
        pin_app_path(&path, None);
    }
}

pub fn show_dock_tooltip(label: &str, center_x_px: i32, anchor_y_px: i32, above: bool, dpi_scale: f64) {
    let settings = current_settings();
    CONTROLLER.with(|slot| {
        if let Some(ctrl) = slot.borrow_mut().as_mut() {
            if ctrl.tooltip_window.is_none() {
                ctrl.tooltip_window = DockTooltipWindow::create(settings.clone()).ok();
            }
            if let Some(ref mut tip) = ctrl.tooltip_window {
                tip.show_at(label, center_x_px, anchor_y_px, above, dpi_scale, &settings);
            }
        }
    });
}

pub fn hide_dock_tooltip() {
    CONTROLLER.with(|slot| {
        if let Some(ctrl) = slot.borrow_mut().as_mut() {
            if let Some(ref tip) = ctrl.tooltip_window {
                tip.hide();
            }
        }
    });
}

pub fn exit_macdock_cleanly() {
    unregister_all_appbars_safe();
    restore_all_taskbars_safe();
    unsafe {
        PostQuitMessage(0);
    }
}
`,
    },
  ];
}
