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
version = "0.5.0"
edition = "2021"
description = "MacDock voor Windows 11 — Puur Rust (Raw Win32 + Direct2D + DirectComposition + Liquid Glass + Spotlight + Updater)"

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
    "Win32_Networking_WinHttp",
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
  <assemblyIdentity version="0.5.0.0" name="MacDock.Rust.Windows11"/>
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
mod updater;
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
        init_controller, rebuild_managed_windows, shutdown_controller, take_pending_relaunch_exe,
    };
    use crate::updater::cleanup_old_executable_safe;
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

    let after_update = std::env::args().any(|a| a.eq_ignore_ascii_case("--after-update"));
    let max_attempts = if after_update { 28 } else { 1 };

    // Controleer single-instance mutex (gedeeld met de C#-versie) VOORDAT taakbalk of AppBar wordt aangeraakt!
    let instance_guard = {
        let mut acquired: Option<SingleInstanceGuard> = None;
        for attempt in 0..max_attempts {
            let handle = unsafe {
                CreateMutexW(None, true, w!("Local\\\\MacDock_SingleInstance_Mutex_v1"))?
            };
            let already =
                unsafe { windows::Win32::Foundation::GetLastError() == ERROR_ALREADY_EXISTS };
            if !already {
                acquired = Some(SingleInstanceGuard(handle));
                break;
            }
            unsafe {
                let _ = CloseHandle(handle);
            }
            if attempt + 1 < max_attempts {
                std::thread::sleep(std::time::Duration::from_millis(150));
            }
        }
        match acquired {
            Some(guard) => guard,
            None => {
                unsafe {
                    let activate_msg =
                        RegisterWindowMessageW(w!("MacDock_ActivateExistingInstance_v1"));
                    if activate_msg != 0 {
                        let _ = PostMessageW(HWND_BROADCAST, activate_msg, WPARAM(0), LPARAM(0));
                    }
                }
                return Ok(());
            }
        }
    };

    cleanup_old_executable_safe();
    install_panic_restore_hook();

    unsafe {
        let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
    }

    let store = DockSettingsStore::new();
    let app_settings = store.load_or_create_default();
    let _ = sync_startup_registry(app_settings.start_with_windows);

    // RAII failsafe: herstelt de originele Windows-taakbalk gegarandeerd bij afsluiten of panic
    let taskbar_guard = TaskbarFailsafeGuard::new(app_settings.hide_windows_taskbar);

    init_controller(app_settings);
    rebuild_managed_windows()?;

    unsafe {
        let mut msg = MSG::default();
        while GetMessageW(&mut msg, None, 0, 0).0 > 0 {
            let _ = TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
    }

    let pending_relaunch = take_pending_relaunch_exe();
    shutdown_controller();
    unregister_all_appbars_safe();
    drop(taskbar_guard);
    unsafe {
        CoUninitialize();
    }
    // Geef single-instance mutex vrij VOORDAT de bijgewerkte executable wordt gestart
    drop(instance_guard);

    if let Some(relaunch_exe) = pending_relaunch {
        if relaunch_exe.exists() {
            let mut cmd = std::process::Command::new(&relaunch_exe);
            cmd.arg("--after-update");
            if let Some(parent) = relaunch_exe.parent() {
                cmd.current_dir(parent);
            }
            let _ = cmd.spawn();
        }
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
    pub has_update_v6: bool,
    pub check_for_updates_on_startup: bool,
    pub dismissed_update_version: String,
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
            has_update_v6: true,
            check_for_updates_on_startup: true,
            dismissed_update_version: String::new(),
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
        if !self.has_update_v6 {
            self.has_update_v6 = true;
            self.check_for_updates_on_startup = true;
            self.dismissed_update_version.clear();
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
    All,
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

/// Beschermt kritieke Windows-shell en systeemprocessen (en MacDock zelf) tegen geforceerd afsluiten.
pub fn is_protected_system_process(exe_or_stem: &str) -> bool {
    let trimmed = exe_or_stem.trim().trim_matches('\\x22');
    if trimmed.is_empty() {
        return true;
    }
    let file_part = trimmed
        .rsplit(|c| c == '\\\\' || c == '/')
        .next()
        .unwrap_or(trimmed);
    let stem = file_part
        .strip_suffix(".exe")
        .or_else(|| file_part.strip_suffix(".EXE"))
        .unwrap_or(file_part)
        .to_ascii_lowercase();

    matches!(
        stem.as_str(),
        "" | "explorer"
            | "dwm"
            | "csrss"
            | "winlogon"
            | "wininit"
            | "lsass"
            | "smss"
            | "services"
            | "svchost"
            | "sihost"
            | "taskmgr"
            | "taskhostw"
            | "shellexperiencehost"
            | "startmenuexperiencehost"
            | "searchhost"
            | "fontdrvhost"
            | "ctfmon"
            | "system"
            | "idle"
            | "registry"
            | "macdock"
            | "macdock-rust"
    )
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

    #[test]
    fn protected_process_guard_blocks_windows_shell_and_allows_user_apps() {
        assert!(is_protected_system_process("C:\\\\Windows\\\\explorer.exe"));
        assert!(is_protected_system_process("dwm.exe"));
        assert!(is_protected_system_process("csrss"));
        assert!(is_protected_system_process("C:\\\\Program Files\\\\MacDock\\\\MacDock-Rust.exe"));
        assert!(is_protected_system_process(""));
        assert!(!is_protected_system_process("C:\\\\Program Files (x86)\\\\Microsoft\\\\Edge\\\\Application\\\\msedge.exe"));
        assert!(!is_protected_system_process("notepad.exe"));
        assert!(!is_protected_system_process("Code"));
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
      path: 'src/updater.rs',
      language: 'rust',
      summary: 'Beveiligde in-app auto-updater met WinHTTP HTTPS-allowlist, pure-Rust FIPS 180-4 SHA-256 controle, SemVer/release-notes parser en atomische self-swap',
      content: `use serde::Deserialize;
use std::path::PathBuf;

pub const GITHUB_RELEASES_API_URL: &str =
    "https://api.github.com/repos/MisterVerhoef/MacDock/releases/latest";
pub const GITHUB_RELEASES_PAGE_URL: &str = "https://github.com/MisterVerhoef/MacDock/releases";
pub const RUST_ASSET_FILE_NAME: &str = "MacDock-Rust.exe";
pub const CHECKSUMS_ASSET_NAME: &str = "SHA256SUMS.txt";

const ALLOWED_GITHUB_HOSTS: &[&str] = &[
    "api.github.com",
    "github.com",
    "objects.githubusercontent.com",
    "release-assets.githubusercontent.com",
    "github-releases.githubusercontent.com",
];

#[cfg(windows)]
const MIN_EXE_BYTES: usize = 50 * 1024;
#[cfg(windows)]
const MAX_EXE_BYTES: usize = 50 * 1024 * 1024;
#[cfg(windows)]
const MAX_META_BYTES: usize = 2 * 1024 * 1024;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct UpdateInfo {
    pub version: String,
    pub tag_name: String,
    pub release_title: String,
    pub release_notes: String,
    pub published_at: String,
    pub html_url: String,
    pub download_url: String,
    pub checksums_url: String,
    pub asset_size: u64,
    pub is_newer: bool,
}

#[derive(Debug, Clone)]
pub struct UpdateCheckResult {
    pub success: bool,
    pub error_message: Option<String>,
    pub info: Option<UpdateInfo>,
}

#[derive(Debug, Clone)]
pub enum UpdateUiEvent {
    CheckCompleted {
        result: UpdateCheckResult,
        show_window_if_current: bool,
    },
    InstallProgress {
        percent: u8,
        message: String,
    },
    InstallSucceeded(PathBuf),
    InstallFailed(String),
}

#[derive(Debug, Deserialize)]
struct GitHubAssetDto {
    #[serde(default)]
    name: String,
    #[serde(default)]
    browser_download_url: String,
    #[serde(default)]
    size: u64,
}

#[derive(Debug, Deserialize)]
struct GitHubReleaseDto {
    #[serde(default)]
    tag_name: String,
    #[serde(default)]
    name: String,
    #[serde(default)]
    body: String,
    #[serde(default)]
    html_url: String,
    #[serde(default)]
    published_at: String,
    #[serde(default)]
    assets: Vec<GitHubAssetDto>,
}

pub fn cleanup_old_executable_safe() {
    if let Ok(exe) = std::env::current_exe() {
        let mut old_os = exe.into_os_string();
        old_os.push(".old");
        let old_path = PathBuf::from(old_os);
        if old_path.exists() {
            let _ = std::fs::remove_file(old_path);
        }
    }
}

/// Strikte HTTPS + GitHub host-allowlist zonder credentials of alternatieve poorten.
pub fn is_allowed_github_url(raw_url: &str) -> bool {
    let trimmed = raw_url.trim();
    let Some(rest) = trimmed.strip_prefix("https://") else {
        return false;
    };
    let authority_end = rest.find(&['/', '?', '#'][..]).unwrap_or(rest.len());
    let authority = &rest[..authority_end];
    if authority.is_empty() || authority.contains('@') || authority.contains(':') {
        return false;
    }
    ALLOWED_GITHUB_HOSTS
        .iter()
        .any(|allowed| authority.eq_ignore_ascii_case(allowed))
}

pub fn parse_semver(raw: &str) -> Option<(u32, u32, u32)> {
    let mut clean = raw.trim();
    if let Some(stripped) = clean.strip_prefix('v').or_else(|| clean.strip_prefix('V')) {
        clean = stripped;
    }
    if let Some(idx) = clean.find('-') {
        clean = &clean[..idx];
    }
    if let Some(idx) = clean.find('+') {
        clean = &clean[..idx];
    }
    let parts: Vec<&str> = clean.split('.').collect();
    if parts.len() < 2 || parts.len() > 4 {
        return None;
    }
    let major: u32 = parts[0].parse().ok()?;
    let minor: u32 = parts[1].parse().ok()?;
    let patch: u32 = if parts.len() >= 3 {
        parts[2].parse().ok()?
    } else {
        0
    };
    Some((major, minor, patch))
}

pub fn is_remote_newer(current_version: &str, remote_version: &str) -> bool {
    let Some(cur) = parse_semver(current_version) else {
        return false;
    };
    let Some(rem) = parse_semver(remote_version) else {
        return false;
    };
    rem > cur
}

fn extract_semver_token_after(haystack: &str, prefix: &str) -> Option<String> {
    let lower = haystack.to_ascii_lowercase();
    let idx = lower.find(prefix)?;
    let tail = haystack[idx + prefix.len()..].trim_start();
    let token: String = tail
        .chars()
        .take_while(|c| c.is_ascii_digit() || *c == '.' || *c == 'v' || *c == 'V')
        .collect();
    let (maj, min, pat) = parse_semver(&token)?;
    Some(format!("{}.{}.{}", maj, min, pat))
}

fn extract_v_prefixed_semver(text: &str) -> Option<String> {
    let bytes = text.as_bytes();
    for i in 0..bytes.len() {
        if (bytes[i] == b'v' || bytes[i] == b'V')
            && (i == 0 || !bytes[i - 1].is_ascii_alphanumeric())
        {
            let tail = &text[i + 1..];
            let token: String = tail
                .chars()
                .take_while(|c| c.is_ascii_digit() || *c == '.')
                .collect();
            if token.matches('.').count() >= 2 {
                if let Some((maj, min, pat)) = parse_semver(&token) {
                    return Some(format!("{}.{}.{}", maj, min, pat));
                }
            }
        }
    }
    None
}

pub fn format_release_notes(raw_body: &str) -> String {
    if raw_body.trim().is_empty() {
        return "Geen aanvullende release-informatie beschikbaar voor deze versie.".to_string();
    }
    let mut cleaned = String::with_capacity(raw_body.len());
    let mut rest = raw_body;
    while let Some(start) = rest.find("<!--") {
        cleaned.push_str(&rest[..start]);
        if let Some(end) = rest[start + 4..].find("-->") {
            rest = &rest[start + 4 + end + 3..];
        } else {
            rest = "";
            break;
        }
    }
    cleaned.push_str(rest);

    let mut out_lines: Vec<String> = Vec::new();
    for raw_line in cleaned.replace("\\r\\n", "\\n").replace('\\r', "\\n").lines() {
        let line = raw_line.trim();
        if line.is_empty() {
            if !out_lines.is_empty() && !out_lines.last().map(|l| l.is_empty()).unwrap_or(false) {
                out_lines.push(String::new());
            }
            continue;
        }
        let mut pretty = if let Some(s) = line.strip_prefix("### ") {
            s.trim().to_string()
        } else if let Some(s) = line.strip_prefix("## ") {
            s.trim().to_string()
        } else if let Some(s) = line.strip_prefix("# ") {
            s.trim().to_string()
        } else if let Some(s) = line.strip_prefix("- ").or_else(|| line.strip_prefix("* ")) {
            format!("• {}", s.trim())
        } else {
            line.to_string()
        };
        pretty = pretty.replace("**", "").replace('\`', "");
        out_lines.push(pretty);
    }
    let joined = out_lines.join("\\n").trim().to_string();
    if joined.is_empty() {
        "Geen aanvullende release-informatie beschikbaar voor deze versie.".to_string()
    } else {
        joined
    }
}

pub fn format_published_date(iso: &str) -> String {
    let trimmed = iso.trim();
    if trimmed.len() >= 10 {
        trimmed[..10].to_string()
    } else {
        String::new()
    }
}

pub fn parse_sha256sums(sums_text: &str, target_filename: &str) -> Option<String> {
    for raw_line in sums_text.lines() {
        let line = raw_line.trim();
        if line.len() < 66 {
            continue;
        }
        let mut parts = line.split_whitespace();
        let Some(hash) = parts.next() else {
            continue;
        };
        let Some(file_raw) = parts.next() else {
            continue;
        };
        if hash.len() != 64 || !hash.chars().all(|c| c.is_ascii_hexdigit()) {
            continue;
        }
        let file_clean = file_raw.trim_start_matches('*');
        let file_only = file_clean
            .rsplit(&['/', '\\\\'][..])
            .next()
            .unwrap_or(file_clean);
        if file_only.eq_ignore_ascii_case(target_filename) {
            return Some(hash.to_ascii_lowercase());
        }
    }
    None
}

pub fn parse_github_release_json(
    json_str: &str,
    current_version: &str,
    target_asset: &str,
) -> Result<UpdateInfo, String> {
    let dto: GitHubReleaseDto = serde_json::from_str(json_str)
        .map_err(|e| format!("Release-informatie van GitHub kon niet worden gelezen: {e}"))?;

    let version = if let Some((maj, min, pat)) = parse_semver(&dto.tag_name) {
        format!("{}.{}.{}", maj, min, pat)
    } else if let Some(v) = extract_semver_token_after(&dto.body, "macdock-version:") {
        v
    } else if let Some(v) = extract_v_prefixed_semver(&dto.name) {
        v
    } else if let Some(v) = extract_v_prefixed_semver(&dto.body) {
        v
    } else {
        current_version.to_string()
    };

    let mut download_url = String::new();
    let mut checksums_url = String::new();
    let mut asset_size: u64 = 0;

    for asset in &dto.assets {
        if asset.name.eq_ignore_ascii_case(target_asset)
            && is_allowed_github_url(&asset.browser_download_url)
        {
            download_url = asset.browser_download_url.clone();
            asset_size = asset.size;
        } else if asset.name.eq_ignore_ascii_case(CHECKSUMS_ASSET_NAME)
            && is_allowed_github_url(&asset.browser_download_url)
        {
            checksums_url = asset.browser_download_url.clone();
        }
    }

    let html_url = if is_allowed_github_url(&dto.html_url) {
        dto.html_url
    } else {
        GITHUB_RELEASES_PAGE_URL.to_string()
    };

    let release_title = if dto.name.trim().is_empty() {
        format!("MacDock v{}", version)
    } else {
        dto.name.trim().to_string()
    };

    Ok(UpdateInfo {
        is_newer: is_remote_newer(current_version, &version),
        version,
        tag_name: if dto.tag_name.is_empty() {
            "latest".to_string()
        } else {
            dto.tag_name
        },
        release_title,
        release_notes: format_release_notes(&dto.body),
        published_at: format_published_date(&dto.published_at),
        html_url,
        download_url,
        checksums_url,
        asset_size,
    })
}

/// Pure-Rust FIPS 180-4 SHA-256 (nul externe crates, 100% testbaar op Linux en Windows).
pub fn sha256_hex(data: &[u8]) -> String {
    const K: [u32; 64] = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4,
        0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe,
        0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f,
        0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7,
        0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc,
        0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
        0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116,
        0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7,
        0xc67178f2,
    ];
    let mut h: [u32; 8] = [
        0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab,
        0x5be0cd19,
    ];

    let bit_len = (data.len() as u64).wrapping_mul(8);
    let mut padded = Vec::with_capacity(data.len() + 72);
    padded.extend_from_slice(data);
    padded.push(0x80);
    while padded.len() % 64 != 56 {
        padded.push(0);
    }
    padded.extend_from_slice(&bit_len.to_be_bytes());

    for chunk in padded.chunks_exact(64) {
        let mut w = [0u32; 64];
        for i in 0..16 {
            let j = i * 4;
            w[i] = u32::from_be_bytes([chunk[j], chunk[j + 1], chunk[j + 2], chunk[j + 3]]);
        }
        for i in 16..64 {
            let s0 = w[i - 15].rotate_right(7) ^ w[i - 15].rotate_right(18) ^ (w[i - 15] >> 3);
            let s1 = w[i - 2].rotate_right(17) ^ w[i - 2].rotate_right(19) ^ (w[i - 2] >> 10);
            w[i] = w[i - 16]
                .wrapping_add(s0)
                .wrapping_add(w[i - 7])
                .wrapping_add(s1);
        }

        let [mut a, mut b, mut c, mut d, mut e, mut f, mut g, mut hh] = h;
        for i in 0..64 {
            let s1 = e.rotate_right(6) ^ e.rotate_right(11) ^ e.rotate_right(25);
            let ch = (e & f) ^ ((!e) & g);
            let temp1 = hh
                .wrapping_add(s1)
                .wrapping_add(ch)
                .wrapping_add(K[i])
                .wrapping_add(w[i]);
            let s0 = a.rotate_right(2) ^ a.rotate_right(13) ^ a.rotate_right(22);
            let maj = (a & b) ^ (a & c) ^ (b & c);
            let temp2 = s0.wrapping_add(maj);

            hh = g;
            g = f;
            f = e;
            e = d.wrapping_add(temp1);
            d = c;
            c = b;
            b = a;
            a = temp1.wrapping_add(temp2);
        }

        h[0] = h[0].wrapping_add(a);
        h[1] = h[1].wrapping_add(b);
        h[2] = h[2].wrapping_add(c);
        h[3] = h[3].wrapping_add(d);
        h[4] = h[4].wrapping_add(e);
        h[5] = h[5].wrapping_add(f);
        h[6] = h[6].wrapping_add(g);
        h[7] = h[7].wrapping_add(hh);
    }

    let mut hex = String::with_capacity(64);
    for word in &h {
        use std::fmt::Write;
        let _ = write!(&mut hex, "{:08x}", word);
    }
    hex
}

#[cfg(windows)]
struct WinHttpGuard(*mut core::ffi::c_void);

#[cfg(windows)]
impl Drop for WinHttpGuard {
    fn drop(&mut self) {
        if !self.0.is_null() {
            unsafe {
                let _ = windows::Win32::Networking::WinHttp::WinHttpCloseHandle(self.0);
            }
        }
    }
}

#[cfg(windows)]
fn to_wide_z(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

#[cfg(windows)]
fn split_https_host_and_path(url: &str) -> Result<(String, String), String> {
    if !is_allowed_github_url(url) {
        return Err("Onveilige of niet-toegestane download-URL geblokkeerd.".to_string());
    }
    let rest = url
        .trim()
        .strip_prefix("https://")
        .ok_or_else(|| "Alleen HTTPS-verbindingen zijn toegestaan.".to_string())?;
    let slash = rest.find('/').unwrap_or(rest.len());
    let host = rest[..slash].to_string();
    let path = if slash < rest.len() {
        rest[slash..].to_string()
    } else {
        "/".to_string()
    };
    Ok((host, path))
}

#[cfg(windows)]
fn winhttp_get_bytes<F>(
    initial_url: &str,
    max_bytes: usize,
    timeout_ms: i32,
    mut on_percent: F,
) -> Result<Vec<u8>, String>
where
    F: FnMut(u8),
{
    use windows::core::{w, PCWSTR};
    use windows::Win32::Networking::WinHttp::{
        WinHttpConnect, WinHttpOpen, WinHttpOpenRequest, WinHttpQueryDataAvailable,
        WinHttpQueryHeaders, WinHttpReadData, WinHttpReceiveResponse, WinHttpSendRequest,
        WinHttpSetOption, WinHttpSetTimeouts, INTERNET_DEFAULT_HTTPS_PORT,
        WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY, WINHTTP_DISABLE_REDIRECTS, WINHTTP_FLAG_SECURE,
        WINHTTP_OPTION_DISABLE_FEATURE, WINHTTP_QUERY_CONTENT_LENGTH, WINHTTP_QUERY_FLAG_NUMBER,
        WINHTTP_QUERY_LOCATION, WINHTTP_QUERY_STATUS_CODE,
    };

    let ua = to_wide_z(&format!("MacDock-Rust/{} (Windows 11)", crate::APP_VERSION));
    let session = unsafe {
        WinHttpOpen(
            PCWSTR(ua.as_ptr()),
            WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
            PCWSTR::null(),
            PCWSTR::null(),
            0,
        )
    };
    if session.is_null() {
        return Err("WinHTTP-sessie kon niet worden gestart.".to_string());
    }
    let _session_guard = WinHttpGuard(session);

    let mut current_url = initial_url.to_string();
    for _hop in 0..6 {
        let (host, path) = split_https_host_and_path(&current_url)?;
        let host_w = to_wide_z(&host);
        let path_w = to_wide_z(&path);

        let connect = unsafe {
            WinHttpConnect(session, PCWSTR(host_w.as_ptr()), INTERNET_DEFAULT_HTTPS_PORT, 0)
        };
        if connect.is_null() {
            return Err(format!("Kan geen HTTPS-verbinding maken met {}.", host));
        }
        let _conn_guard = WinHttpGuard(connect);

        let request = unsafe {
            WinHttpOpenRequest(
                connect,
                w!("GET"),
                PCWSTR(path_w.as_ptr()),
                PCWSTR::null(),
                PCWSTR::null(),
                std::ptr::null(),
                WINHTTP_FLAG_SECURE,
            )
        };
        if request.is_null() {
            return Err("HTTPS-verzoek kon niet worden aangemaakt.".to_string());
        }
        let _req_guard = WinHttpGuard(request);

        unsafe {
            let _ = WinHttpSetTimeouts(request, timeout_ms, timeout_ms, timeout_ms, timeout_ms);
            let disable_redirects = WINHTTP_DISABLE_REDIRECTS;
            let _ = WinHttpSetOption(
                Some(request),
                WINHTTP_OPTION_DISABLE_FEATURE,
                Some(&disable_redirects.to_ne_bytes()),
            );

            let extra_headers = to_wide_z("Accept: application/vnd.github+json\\r\\n");
            WinHttpSendRequest(
                request,
                Some(&extra_headers[..extra_headers.len() - 1]),
                None,
                0,
                0,
                0,
            )
            .map_err(|e| format!("Netwerkfout tijdens ophalen van update: {e}"))?;

            WinHttpReceiveResponse(request, std::ptr::null_mut())
                .map_err(|e| format!("Geen antwoord ontvangen van GitHub: {e}"))?;

            let mut status_code: u32 = 0;
            let mut status_size = std::mem::size_of::<u32>() as u32;
            WinHttpQueryHeaders(
                request,
                WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
                PCWSTR::null(),
                Some(&mut status_code as *mut u32 as *mut core::ffi::c_void),
                &mut status_size,
                std::ptr::null_mut(),
            )
            .map_err(|e| format!("HTTP-status kon niet worden gelezen: {e}"))?;

            if matches!(status_code, 301 | 302 | 303 | 307 | 308) {
                let mut loc_buf = vec![0u16; 2048];
                let mut loc_bytes = (loc_buf.len() * 2) as u32;
                WinHttpQueryHeaders(
                    request,
                    WINHTTP_QUERY_LOCATION,
                    PCWSTR::null(),
                    Some(loc_buf.as_mut_ptr() as *mut core::ffi::c_void),
                    &mut loc_bytes,
                    std::ptr::null_mut(),
                )
                .map_err(|_| "Redirect zonder geldige doellocatie ontvangen.".to_string())?;
                let char_len = (loc_bytes as usize / 2).min(loc_buf.len());
                let loc = String::from_utf16_lossy(&loc_buf[..char_len])
                    .trim_matches('\\0')
                    .trim()
                    .to_string();
                if loc.starts_with('/') {
                    current_url = format!("https://{}{}", host, loc);
                } else {
                    current_url = loc;
                }
                continue;
            }

            if !(200..300).contains(&status_code) {
                return Err(format!("GitHub gaf HTTP-status {} terug.", status_code));
            }

            let mut content_len: u32 = 0;
            let mut cl_size = std::mem::size_of::<u32>() as u32;
            let expected_len: usize = if WinHttpQueryHeaders(
                request,
                WINHTTP_QUERY_CONTENT_LENGTH | WINHTTP_QUERY_FLAG_NUMBER,
                PCWSTR::null(),
                Some(&mut content_len as *mut u32 as *mut core::ffi::c_void),
                &mut cl_size,
                std::ptr::null_mut(),
            )
            .is_ok()
            {
                content_len as usize
            } else {
                0
            };

            if expected_len > max_bytes {
                return Err("Download overschrijdt de maximaal toegestane grootte.".to_string());
            }

            let mut body: Vec<u8> = Vec::with_capacity(expected_len.min(max_bytes));
            let mut last_pct: u8 = 255;
            loop {
                let mut avail: u32 = 0;
                WinHttpQueryDataAvailable(request, &mut avail)
                    .map_err(|e| format!("Fout bij lezen van downloadstroom: {e}"))?;
                if avail == 0 {
                    break;
                }
                let to_read = (avail as usize).min(32768);
                if body.len().saturating_add(to_read) > max_bytes {
                    return Err(
                        "Download overschrijdt de maximaal toegestane grootte.".to_string()
                    );
                }
                let mut chunk = vec![0u8; to_read];
                let mut actually_read: u32 = 0;
                WinHttpReadData(
                    request,
                    chunk.as_mut_ptr() as *mut core::ffi::c_void,
                    to_read as u32,
                    &mut actually_read,
                )
                .map_err(|e| format!("Download onderbroken: {e}"))?;
                if actually_read == 0 {
                    break;
                }
                body.extend_from_slice(&chunk[..actually_read as usize]);
                if expected_len > 0 {
                    let pct = ((body.len() as u64 * 100) / expected_len as u64).min(100) as u8;
                    if pct != last_pct {
                        last_pct = pct;
                        on_percent(pct);
                    }
                }
            }
            on_percent(100);
            return Ok(body);
        }
    }

    Err("Te veel redirects tijdens het downloaden van de update.".to_string())
}

#[cfg(windows)]
pub fn check_for_updates(current_version: &str) -> UpdateCheckResult {
    match winhttp_get_bytes(GITHUB_RELEASES_API_URL, MAX_META_BYTES, 12_000, |_| {}) {
        Ok(bytes) => match String::from_utf8(bytes) {
            Ok(text) => match parse_github_release_json(&text, current_version, RUST_ASSET_FILE_NAME)
            {
                Ok(info) => UpdateCheckResult {
                    success: true,
                    error_message: None,
                    info: Some(info),
                },
                Err(err) => UpdateCheckResult {
                    success: false,
                    error_message: Some(err),
                    info: None,
                },
            },
            Err(_) => UpdateCheckResult {
                success: false,
                error_message: Some("Ongeldige UTF-8 reactie ontvangen van GitHub.".to_string()),
                info: None,
            },
        },
        Err(err) => UpdateCheckResult {
            success: false,
            error_message: Some(format!("Kan nu niet controleren op updates: {}", err)),
            info: None,
        },
    }
}

#[cfg(windows)]
pub fn download_verify_and_stage_update<F>(
    info: &UpdateInfo,
    mut on_progress: F,
) -> Result<PathBuf, String>
where
    F: FnMut(u8, &str),
{
    if !is_allowed_github_url(&info.download_url) {
        return Err(
            "Geen geldige downloadlink voor MacDock-Rust.exe gevonden in deze release.".to_string(),
        );
    }
    if !is_allowed_github_url(&info.checksums_url) {
        return Err(
            "SHA256SUMS.txt ontbreekt in deze release; update wordt uit veiligheidsoverwegingen niet automatisch geïnstalleerd."
                .to_string(),
        );
    }

    let current_exe = std::env::current_exe()
        .map_err(|e| format!("Huidige uitvoerbare locatie onbekend: {e}"))?;
    let exe_dir = current_exe
        .parent()
        .ok_or_else(|| "Doelmap van MacDock-Rust.exe is ongeldig.".to_string())?;

    on_progress(5, "Beveiligingscheck (SHA256SUMS.txt) ophalen...");
    let sums_bytes = winhttp_get_bytes(&info.checksums_url, MAX_META_BYTES, 15_000, |_| {})?;
    let sums_text = String::from_utf8(sums_bytes)
        .map_err(|_| "SHA256SUMS.txt kon niet worden gelezen.".to_string())?;
    let expected_hash = parse_sha256sums(&sums_text, RUST_ASSET_FILE_NAME).ok_or_else(|| {
        "Geen geldige SHA-256 controlewaarde voor MacDock-Rust.exe gevonden in SHA256SUMS.txt."
            .to_string()
    })?;

    let ver_label = info.version.clone();
    on_progress(12, &format!("MacDock v{} downloaden...", ver_label));
    let exe_bytes = winhttp_get_bytes(&info.download_url, MAX_EXE_BYTES, 60_000, |dl_pct| {
        let mapped = 12u8.saturating_add(((dl_pct as u16 * 72) / 100) as u8);
        on_progress(
            mapped,
            &format!("MacDock v{} downloaden ({}%)...", ver_label, dl_pct),
        );
    })?;

    if exe_bytes.len() < MIN_EXE_BYTES
        || exe_bytes.len() > MAX_EXE_BYTES
        || exe_bytes.get(0) != Some(&0x4D)
        || exe_bytes.get(1) != Some(&0x5A)
    {
        return Err("Gedownload bestand is geen geldige Windows-executable.".to_string());
    }

    on_progress(88, "SHA-256 integriteit controleren...");
    let actual_hash = sha256_hex(&exe_bytes);
    if !actual_hash.eq_ignore_ascii_case(&expected_hash) {
        return Err("SHA-256 controle mislukt. Download wordt niet geïnstalleerd.".to_string());
    }

    on_progress(94, "Nieuwe versie klaarmaken...");
    let staged_path = exe_dir.join(format!("MacDock-Rust.update.{}.tmp", std::process::id()));
    let mut old_os = current_exe.clone().into_os_string();
    old_os.push(".old");
    let backup_path = PathBuf::from(old_os);

    std::fs::write(&staged_path, &exe_bytes)
        .map_err(|e| format!("Tijdelijk updatebestand kon niet worden geschreven: {e}"))?;

    if backup_path.exists() {
        let _ = std::fs::remove_file(&backup_path);
    }

    if let Err(e) = std::fs::rename(&current_exe, &backup_path) {
        let _ = std::fs::remove_file(&staged_path);
        return Err(format!("Huidige executable kon niet worden vervangen: {e}"));
    }

    if let Err(e) = std::fs::rename(&staged_path, &current_exe) {
        let _ = std::fs::rename(&backup_path, &current_exe);
        let _ = std::fs::remove_file(&staged_path);
        return Err(format!("Nieuwe versie kon niet worden geplaatst: {e}"));
    }

    on_progress(100, "Update geverifieerd! MacDock wordt opnieuw gestart...");
    Ok(current_exe)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sha256_matches_nist_test_vectors() {
        assert_eq!(
            sha256_hex(b""),
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
        );
        assert_eq!(
            sha256_hex(b"abc"),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
        assert_eq!(
            sha256_hex(b"abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"),
            "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1"
        );
    }

    #[test]
    fn semver_parsing_and_comparison_work() {
        assert_eq!(parse_semver("0.4.0"), Some((0, 4, 0)));
        assert_eq!(parse_semver("v1.2.3-beta.1"), Some((1, 2, 3)));
        assert!(is_remote_newer("0.3.0", "0.4.0"));
        assert!(is_remote_newer("0.4.0", "0.4.1"));
        assert!(is_remote_newer("0.4.0", "1.0.0"));
        assert!(!is_remote_newer("0.4.0", "0.4.0"));
        assert!(!is_remote_newer("0.4.0", "0.3.9"));
        assert!(!is_remote_newer("0.4.0", "latest"));
    }

    #[test]
    fn github_url_allowlist_blocks_untrusted_hosts_and_http() {
        assert!(is_allowed_github_url(
            "https://api.github.com/repos/MisterVerhoef/MacDock/releases/latest"
        ));
        assert!(is_allowed_github_url(
            "https://objects.githubusercontent.com/github-production-release-asset/foo"
        ));
        assert!(is_allowed_github_url(
            "https://github.com/MisterVerhoef/MacDock/releases/download/latest/MacDock-Rust.exe"
        ));
        assert!(!is_allowed_github_url(
            "http://github.com/MisterVerhoef/MacDock/releases/latest"
        ));
        assert!(!is_allowed_github_url(
            "https://evil-github.com/MisterVerhoef/MacDock.exe"
        ));
        assert!(!is_allowed_github_url(
            "https://github.com@evil.example/MacDock.exe"
        ));
        assert!(!is_allowed_github_url(
            "https://github.com:8443/MisterVerhoef/MacDock.exe"
        ));
    }

    #[test]
    fn parses_sha256sums_correctly() {
        let sums = concat!(
            "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef  MacDock.exe\\n",
            "fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210 *dist/MacDock-Rust.exe\\n"
        );
        assert_eq!(
            parse_sha256sums(sums, "MacDock-Rust.exe").as_deref(),
            Some("fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210")
        );
        assert_eq!(parse_sha256sums(sums, "Missing.exe"), None);
    }

    #[test]
    fn parses_rolling_latest_release_with_version_marker_and_notes() {
        let json = r#"{
            "tag_name": "latest",
            "name": "MacDock v0.5.0 voor Windows 11 — Nieuwste build",
            "published_at": "2026-12-26T10:00:00Z",
            "html_url": "https://github.com/MisterVerhoef/MacDock/releases/tag/latest",
            "body": "<!-- macdock-version: 0.5.0 -->\\n### Wat is nieuw in v0.5.0\\n- **Auto-updater** met release info\\n- Snellere blur",
            "assets": [
                {
                    "name": "MacDock-Rust.exe",
                    "browser_download_url": "https://github.com/MisterVerhoef/MacDock/releases/download/latest/MacDock-Rust.exe",
                    "size": 1234567
                },
                {
                    "name": "SHA256SUMS.txt",
                    "browser_download_url": "https://github.com/MisterVerhoef/MacDock/releases/download/latest/SHA256SUMS.txt",
                    "size": 512
                }
            ]
        }"#;
        let info = parse_github_release_json(json, "0.4.0", RUST_ASSET_FILE_NAME).unwrap();
        assert_eq!(info.version, "0.5.0");
        assert!(info.is_newer);
        assert_eq!(info.published_at, "2026-12-26");
        assert!(info.release_notes.contains("• Auto-updater met release info"));
        assert!(!info.release_notes.contains("macdock-version"));
        assert!(info.download_url.ends_with("MacDock-Rust.exe"));
        assert!(info.checksums_url.ends_with("SHA256SUMS.txt"));
    }
}
`,
    },
    {
      path: 'src/state.rs',
      language: 'rust',
      summary: 'Centrale UI-thread AppController voor live synchronisatie tussen Dock, Bovenbalk, Tahoe Instellingen, Startmenu, App-kiezer en Auto-Updater',
      content: `use crate::render::d2d_context_menu::{ContextMenuEntry, TahoeContextMenuWindow};
use crate::render::d2d_dock::D2dDockWindow;
use crate::render::d2d_popovers::{
    AppPickerWindow, DockTooltipWindow, MacDockSpotlightWindow, MacDockStartMenuWindow,
    TahoeUpdateWindow,
};
use crate::render::d2d_settings::TahoeSettingsWindow;
use crate::render::d2d_topbar::D2dTopBarWindow;
use crate::settings::{DockItem, DockSettings, DockSettingsStore};
use crate::updater::{
    check_for_updates, download_verify_and_stage_update, UpdateCheckResult, UpdateInfo,
    UpdateUiEvent,
};
use crate::win32::appbar::unregister_all_appbars_safe;
use crate::win32::monitors::{enumerate_monitors, resolve_monitor_at_cursor, MonitorDescriptor};
use crate::win32::system_services::{
    browse_executable_file, scan_installed_apps, sync_startup_registry, AppCandidate,
};
use crate::win32::taskbar::{restore_all_taskbars_safe, set_taskbars_hidden};
use std::cell::RefCell;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use windows::core::Result;
use windows::Win32::Foundation::{HWND, LPARAM, WPARAM};
use windows::Win32::UI::WindowsAndMessaging::{PostMessageW, PostQuitMessage, WM_APP};

pub const WM_APP_SETTINGS_CHANGED: u32 = WM_APP + 10;
pub const WM_APP_UPDATE_EVENT: u32 = WM_APP + 11;
pub const WM_APP_REFRESH_RUNNING: u32 = WM_APP + 12;

static UPDATE_EVENT_QUEUE: Mutex<Vec<UpdateUiEvent>> = Mutex::new(Vec::new());

pub struct AppController {
    pub settings: DockSettings,
    pub store: DockSettingsStore,
    pub docks: Vec<D2dDockWindow>,
    pub topbars: Vec<D2dTopBarWindow>,
    pub settings_window: Option<TahoeSettingsWindow>,
    pub start_menu_window: Option<MacDockStartMenuWindow>,
    pub spotlight_window: Option<MacDockSpotlightWindow>,
    pub update_window: Option<TahoeUpdateWindow>,
    pub app_picker_window: Option<AppPickerWindow>,
    pub context_menu_window: Option<TahoeContextMenuWindow>,
    pub tooltip_window: Option<DockTooltipWindow>,
    pub cached_candidates: Vec<AppCandidate>,
    pub latest_update_check: Option<UpdateCheckResult>,
    pub update_check_in_progress: bool,
    pub update_install_in_progress: bool,
    pub update_progress_pct: u8,
    pub update_status_message: String,
    pub pending_relaunch_exe: Option<PathBuf>,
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
            update_window: None,
            app_picker_window: None,
            context_menu_window: None,
            tooltip_window: None,
            cached_candidates: candidates,
            latest_update_check: None,
            update_check_in_progress: false,
            update_install_in_progress: false,
            update_progress_pct: 0,
            update_status_message: String::new(),
            pending_relaunch_exe: None,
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
        ctrl.update_window = None;
        ctrl.app_picker_window = None;
        ctrl.settings_window = None;
        ctrl.docks.clear();
        ctrl.topbars.clear();
    }
}

pub fn take_pending_relaunch_exe() -> Option<PathBuf> {
    CONTROLLER.with(|slot| {
        slot.borrow_mut()
            .as_mut()
            .and_then(|c| c.pending_relaunch_exe.take())
    })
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

pub fn notify_docks_refresh_running() {
    let hwnds: Vec<HWND> = CONTROLLER.with(|slot| {
        slot.borrow()
            .as_ref()
            .map(|ctrl| ctrl.docks.iter().map(|d| d.hwnd()).collect())
            .unwrap_or_default()
    });
    unsafe {
        for h in hwnds {
            if !h.0.is_null() {
                let _ = PostMessageW(h, WM_APP_REFRESH_RUNNING, WPARAM(0), LPARAM(0));
            }
        }
    }
}

pub fn exit_macdock_cleanly() {
    unregister_all_appbars_safe();
    restore_all_taskbars_safe();
    unsafe {
        PostQuitMessage(0);
    }
}

pub fn available_update_info() -> Option<UpdateInfo> {
    CONTROLLER.with(|slot| {
        slot.borrow().as_ref().and_then(|c| {
            c.latest_update_check
                .as_ref()
                .filter(|r| r.success)
                .and_then(|r| r.info.as_ref())
                .filter(|info| info.is_newer)
                .cloned()
        })
    })
}

pub fn update_status_snapshot() -> (Option<UpdateCheckResult>, bool, bool, u8, String) {
    CONTROLLER.with(|slot| {
        slot.borrow()
            .as_ref()
            .map(|c| {
                (
                    c.latest_update_check.clone(),
                    c.update_check_in_progress,
                    c.update_install_in_progress,
                    c.update_progress_pct,
                    c.update_status_message.clone(),
                )
            })
            .unwrap_or((None, false, false, 0, String::new()))
    })
}

fn primary_dock_hwnd_raw() -> isize {
    CONTROLLER.with(|slot| {
        slot.borrow()
            .as_ref()
            .and_then(|c| c.docks.first().map(|d| d.hwnd().0 as isize))
            .unwrap_or(0)
    })
}

fn push_update_event_and_notify(target_hwnd_raw: isize, ev: UpdateUiEvent) {
    if let Ok(mut queue) = UPDATE_EVENT_QUEUE.lock() {
        queue.push(ev);
    }
    if target_hwnd_raw != 0 {
        unsafe {
            let hwnd = HWND(target_hwnd_raw as *mut core::ffi::c_void);
            let _ = PostMessageW(hwnd, WM_APP_UPDATE_EVENT, WPARAM(0), LPARAM(0));
        }
    }
}

fn broadcast_update_ui_refresh() {
    let hwnds: Vec<HWND> = CONTROLLER.with(|slot| {
        let guard = slot.borrow();
        let Some(ctrl) = guard.as_ref() else {
            return Vec::new();
        };
        let mut list = Vec::new();
        for tb in &ctrl.topbars {
            list.push(tb.hwnd());
        }
        if let Some(ref sw) = ctrl.settings_window {
            list.push(sw.hwnd());
        }
        if let Some(ref uw) = ctrl.update_window {
            list.push(uw.hwnd());
        }
        list
    });
    unsafe {
        for h in hwnds {
            if !h.0.is_null() {
                let _ = PostMessageW(h, WM_APP_SETTINGS_CHANGED, WPARAM(0), LPARAM(0));
            }
        }
    }
}

pub fn open_update_window() {
    let existing = CONTROLLER.with(|slot| {
        slot.borrow()
            .as_ref()
            .and_then(|c| c.update_window.as_ref().map(|w| w.hwnd()))
    });
    if let Some(hwnd) = existing {
        TahoeUpdateWindow::focus(hwnd);
        broadcast_update_ui_refresh();
        return;
    }

    let settings = current_settings();
    if let Ok(win) = TahoeUpdateWindow::create(settings) {
        CONTROLLER.with(|slot| {
            if let Some(ctrl) = slot.borrow_mut().as_mut() {
                ctrl.update_window = Some(win);
            }
        });
    }

    let should_kick_check = CONTROLLER.with(|slot| {
        slot.borrow()
            .as_ref()
            .map(|c| c.latest_update_check.is_none() && !c.update_check_in_progress)
            .unwrap_or(false)
    });
    if should_kick_check {
        check_for_updates_async(true);
    }
}

pub fn on_update_window_closed() {
    CONTROLLER.with(|slot| {
        if let Ok(mut guard) = slot.try_borrow_mut() {
            if let Some(ctrl) = guard.as_mut() {
                ctrl.update_window = None;
            }
        }
    });
}

pub fn dismiss_update_version(version: &str) {
    let clean = version.trim().to_string();
    if clean.is_empty() {
        return;
    }
    update_settings(|s| {
        s.dismissed_update_version = clean;
    });
}

pub fn check_for_updates_async(show_window_if_current: bool) {
    if show_window_if_current {
        open_update_window();
    }

    let already_running = CONTROLLER.with(|slot| {
        let mut guard = slot.borrow_mut();
        let Some(ctrl) = guard.as_mut() else {
            return true;
        };
        if ctrl.update_check_in_progress {
            return true;
        }
        ctrl.update_check_in_progress = true;
        ctrl.update_status_message =
            "Controleren op nieuwe MacDock-versies via GitHub...".to_string();
        false
    });
    if already_running {
        return;
    }

    broadcast_update_ui_refresh();
    let dock_hwnd_raw = primary_dock_hwnd_raw();
    std::thread::spawn(move || {
        let result = check_for_updates(crate::APP_VERSION);
        push_update_event_and_notify(
            dock_hwnd_raw,
            UpdateUiEvent::CheckCompleted {
                result,
                show_window_if_current,
            },
        );
    });
}

pub fn start_in_app_update() {
    let Some(info) = available_update_info() else {
        return;
    };
    let started = CONTROLLER.with(|slot| {
        let mut guard = slot.borrow_mut();
        let Some(ctrl) = guard.as_mut() else {
            return false;
        };
        if ctrl.update_install_in_progress {
            return false;
        }
        ctrl.update_install_in_progress = true;
        ctrl.update_progress_pct = 4;
        ctrl.update_status_message = "Update voorbereiden...".to_string();
        true
    });
    if !started {
        return;
    }

    broadcast_update_ui_refresh();
    let dock_hwnd_raw = primary_dock_hwnd_raw();
    std::thread::spawn(move || {
        let outcome = download_verify_and_stage_update(&info, |pct, msg| {
            push_update_event_and_notify(
                dock_hwnd_raw,
                UpdateUiEvent::InstallProgress {
                    percent: pct,
                    message: msg.to_string(),
                },
            );
        });
        match outcome {
            Ok(path) => {
                push_update_event_and_notify(dock_hwnd_raw, UpdateUiEvent::InstallSucceeded(path));
            }
            Err(err) => {
                push_update_event_and_notify(dock_hwnd_raw, UpdateUiEvent::InstallFailed(err));
            }
        }
    });
}

pub fn drain_update_events() {
    let events: Vec<UpdateUiEvent> = match UPDATE_EVENT_QUEUE.lock() {
        Ok(mut queue) => std::mem::take(&mut *queue),
        Err(_) => return,
    };
    if events.is_empty() {
        return;
    }

    let mut should_open_dialog = false;
    let mut should_exit_and_relaunch = false;

    for ev in events {
        match ev {
            UpdateUiEvent::CheckCompleted {
                result,
                show_window_if_current,
            } => {
                CONTROLLER.with(|slot| {
                    if let Some(ctrl) = slot.borrow_mut().as_mut() {
                        ctrl.update_check_in_progress = false;
                        if !result.success {
                            ctrl.update_status_message = result
                                .error_message
                                .clone()
                                .unwrap_or_else(|| "Controleren op updates mislukt.".to_string());
                        } else if let Some(ref info) = result.info {
                            if info.is_newer {
                                ctrl.update_status_message = format!(
                                    "Klaar om MacDock v{} veilig te installeren (met SHA-256 controle).",
                                    info.version
                                );
                                let dismissed = ctrl
                                    .settings
                                    .dismissed_update_version
                                    .eq_ignore_ascii_case(&info.version);
                                if ctrl.update_window.is_none()
                                    && (show_window_if_current || !dismissed)
                                {
                                    should_open_dialog = true;
                                }
                            } else {
                                ctrl.update_status_message = format!(
                                    "Je gebruikt de nieuwste versie van MacDock (v{}).",
                                    crate::APP_VERSION
                                );
                            }
                        }
                        ctrl.latest_update_check = Some(result);
                    }
                });
            }
            UpdateUiEvent::InstallProgress { percent, message } => {
                CONTROLLER.with(|slot| {
                    if let Some(ctrl) = slot.borrow_mut().as_mut() {
                        ctrl.update_progress_pct = percent;
                        ctrl.update_status_message = message;
                    }
                });
            }
            UpdateUiEvent::InstallSucceeded(exe_path) => {
                CONTROLLER.with(|slot| {
                    if let Some(ctrl) = slot.borrow_mut().as_mut() {
                        ctrl.update_install_in_progress = false;
                        ctrl.update_progress_pct = 100;
                        ctrl.update_status_message =
                            "Update voltooid! MacDock start opnieuw op...".to_string();
                        ctrl.pending_relaunch_exe = Some(exe_path);
                    }
                });
                should_exit_and_relaunch = true;
            }
            UpdateUiEvent::InstallFailed(err) => {
                CONTROLLER.with(|slot| {
                    if let Some(ctrl) = slot.borrow_mut().as_mut() {
                        ctrl.update_install_in_progress = false;
                        ctrl.update_progress_pct = 0;
                        ctrl.update_status_message = err;
                    }
                });
            }
        }
    }

    broadcast_update_ui_refresh();
    if should_open_dialog {
        open_update_window();
    }
    if should_exit_and_relaunch {
        exit_macdock_cleanly();
    }
}
`,
    },
  ];
}
