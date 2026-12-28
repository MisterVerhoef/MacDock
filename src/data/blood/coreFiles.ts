import type { DockSettings } from '../../core/types';
import type { BloodProjectFile } from '../bloodTemplates';

function escapeBloodString(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r/g, '')
    .replace(/\n/g, '\\n');
}

export function buildBloodCoreFiles(settings: DockSettings): BloodProjectFile[] {
  const pinnedSeedLines = settings.pinnedItems
    .map(
      (item, index) => `        PinnedItem {
            id: "${escapeBloodString(item.id)}",
            display_name: "${escapeBloodString(item.displayName)}",
            target_path: "${escapeBloodString(item.targetPath)}",
            arguments: "${escapeBloodString(item.arguments ?? '')}",
            icon_id: "${escapeBloodString(item.iconId)}",
            order: ${index},
        },`,
    )
    .join('\n');

  const placementVariant =
    settings.placement === 'Top'
      ? 'DockPlacement::Top'
      : settings.placement === 'Left'
        ? 'DockPlacement::Left'
        : settings.placement === 'Right'
          ? 'DockPlacement::Right'
          : 'DockPlacement::Bottom';

  const glassVariant =
    settings.glassMaterial === 'frosted'
      ? 'GlassMaterial::Frosted'
      : settings.glassMaterial === 'solid'
        ? 'GlassMaterial::Solid'
        : 'GlassMaterial::LiquidGlass';

  return [
    {
      path: 'README-BLOOD.md',
      language: 'markdown',
      summary: 'Handleiding voor MacDock in Puur Blood (experimentele Windows 11 FFI-editie)',
      content: `# MacDock voor Windows 11 — Puur Blood Editie (v0.5.0 · Experimenteel)

Deze map bevat de **pure Blood** (\`anomalyco/blood\`) implementatie van **MacDock** met directe Win32 FFI, zonder tussenliggende C-wrapper.

> **Experimentele status**: De programmeertaal [Blood](https://github.com/anomalyco/blood) bevindt zich in de vroege \`0.x\` pre-alpha fase. De officiële toolchain draait primair op Linux/WSL (\`clang\` + \`lld\`), terwijl native \`windows-x86-64\` compilatie en FFI-syntax nog volop in ontwikkeling zijn. De productie-edities in **C#** (\`MacDock.exe\`) en **Puur Rust** (\`MacDock-Rust.exe\`) blijven volledig onafhankelijk beschikbaar.

## Architectuur in Blood

MacDock benut Bloods kernprincipes:

1. **0% \`unsafe\` kernlogica** (\`src/dock_engine.blood\`, \`src/settings.blood\`, \`src/services.blood\`):
   - Cosinus-magnificatiecurve voor vloeiende dock-hover.
   - Multi-monitor zwevende positionering (zonder dubbele AppBar-inset).
   - Auto-hide cubic ease-out progressie.
   - Startmenu-categorieën (\`Alles\`, \`Favorieten\`, \`Geïnstalleerd\`, \`Systeem\`).
   - Spotlight-rekenmachine en zoekranking.
   - Systeemproces-beveiliging voor \`Geforceerd afsluiten\`.
   - Gedeeld \`%LocalAppData%\\MacDock\\settings.json\` schema (compatibel met C# en Rust).
2. **Typed Effects & Services** (\`service\` / \`layer\` / \`needs\` / \`provide\`):
   - Alle OS-interactie loopt via expliciete Blood-services (\`TaskbarControl\`, \`MonitorService\`, \`ProcessControl\`, \`WindowSystem\`, \`FileSystem\`).
   - Tijdens \`blood test\` worden in-memory test-layers via \`provide\` geïnjecteerd zodat alle tests platformonafhankelijk draaien.
3. **Directe Win32 FFI met \`needs { std.Unsafe }\`** (\`src/win32_ffi.blood\`, \`src/dock_shell.blood\`):
   - Ingeschakeld via \`allow_ffi = true\` in \`package.blood\`.
   - Directe C-ABI aanroepen naar \`user32.dll\`, \`gdi32.dll\`, \`dwmapi.dll\`, \`shell32.dll\`, \`kernel32.dll\` en \`powrprof.dll\`.

## Snel aan de slag

### 1. Blood-toolchain installeren (Linux / WSL aanbevolen)
\`\`\`bash
curl -fsSLO https://github.com/anomalyco/blood/raw/HEAD/tools/install/install.sh
sh install.sh
\`\`\`

### 2. Kernlogica en service-lagen testen
\`\`\`bash
blood test
\`\`\`

### 3. Release bouwen (experimenteel op Windows / cross-target)
\`\`\`bash
blood build --release
\`\`\`

## Taakbalkveiligheid & Noodherstel

MacDock beëindigt **nooit** \`explorer.exe\` en herstelt de Windows 11-taakbalk en AppBar-werkruimte automatisch bij afsluiten (via \`defer\`):

- Druk op **\`Ctrl+Shift+R\`** terwijl MacDock draait, **of**
- Dubbelklik op **\`Herstel-Windows-Taakbalk.bat\`** in deze map.
`,
    },
    {
      path: 'AGENTS.md',
      language: 'markdown',
      summary: 'Blood projectcontext voor ontwikkelaars en tooling (conform blood new)',
      content: `# AGENTS.md — MacDock (Blood)

## Project Overview
- **Package**: \`macdock\` (\`v0.5.0\`)
- **Language**: Blood (\`anomalyco/blood\`)
- **Target**: Windows 11 desktop floating dock & top AppBar shell via direct Win32 FFI

## Module Boundaries
- \`package.blood\`: Manifest declaring \`allow_ffi = true\` and Windows target metadata.
- \`src/settings.blood\`: Pure settings data model + JSON serializer/deserializer for \`%LocalAppData%\\MacDock\\settings.json\`.
- \`src/dock_engine.blood\`: Pure 0-unsafe domain logic (magnification, floating layout, auto-hide curve, Startmenu categories, Spotlight math/ranking, protected system process guard).
- \`src/services.blood\`: Blood \`service\` contracts and deterministic in-memory \`layer\` mocks for \`blood test\`.
- \`src/win32_ffi.blood\`: Capability-gated (\`needs { std.Unsafe }\`) direct Win32 C-ABI bindings and Windows \`layer\` implementations.
- \`src/dock_shell.blood\`: Event loop, DWM Liquid Glass surface orchestration, hotkey handling, right-click Quit / guarded Force Quit, and \`defer\` cleanup.
- \`src/main.blood\`: Application bootstrap, single-instance mutex check, and service \`provide\` wiring.

## Safety Invariants
1. Keep \`src/dock_engine.blood\`, \`src/settings.blood\`, and \`src/services.blood\` completely free of \`std.Unsafe\`.
2. Never terminate \`explorer.exe\`; always hide/show \`Shell_TrayWnd\` and \`Shell_SecondaryTrayWnd\` via \`ShowWindow\`.
3. Never allow Force Quit on critical Windows system processes guarded by \`is_protected_system_process\`.
4. Always unregister \`SHAppBarMessage(ABM_REMOVE)\` and restore taskbars inside \`defer\` cleanup paths.

## Commands
- \`blood test\` — Run unit tests against mock service layers.
- \`blood build --release\` — Compile release binary.
`,
    },
    {
      path: 'package.blood',
      language: 'blood',
      summary: 'Blood pakketmanifest met allow_ffi = true voor directe Win32 FFI-bindings',
      content: `// MacDock voor Windows 11 — Blood pakketmanifest (v0.5.0)
package macdock {
    name = "macdock",
    version = "0.5.0",
    description = "macOS Tahoe Liquid Glass floating dock and top menu bar for Windows 11 in pure Blood",
    license = "MIT",
    entry = "src/main.blood",
    allow_ffi = true,
    capabilities = [
        "std.Unsafe",
        "std.IO",
        "std.Env",
        "std.Time",
    ],
    targets = [
        "x86_64-pc-windows-msvc",
        "x86_64-unknown-linux-gnu",
    ],
    ffi_libraries = [
        "user32",
        "gdi32",
        "dwmapi",
        "shell32",
        "kernel32",
        "powrprof",
    ],
}
`,
    },
    {
      path: 'src/settings.blood',
      language: 'blood',
      summary: 'Gedeeld settings.json model (compatibel met C# en Rust), gevoed met jouw huidige configuratie',
      content: `// Pure Blood instellingenmodule — 0% unsafe
// Leest en schrijft exact hetzelfde %LocalAppData%\\MacDock\\settings.json schema als C# en Rust.

pub const APP_VERSION: String = "0.5.0";
pub const SCHEMA_VERSION: Int = 5;

pub enum DockPlacement {
    Bottom,
    Top,
    Left,
    Right,
}

pub enum GlassMaterial {
    LiquidGlass,
    Frosted,
    Solid,
}

pub struct PinnedItem {
    pub id: String,
    pub display_name: String,
    pub target_path: String,
    pub arguments: String,
    pub icon_id: String,
    pub order: Int,
}

pub struct DockSettings {
    pub schema_version: Int,
    pub placement: DockPlacement,
    pub show_on_all_monitors: Bool,
    pub auto_hide: Bool,
    pub auto_hide_delay_ms: Int,
    pub auto_hide_duration_ms: Int,
    pub icon_size: Float,
    pub magnification: Bool,
    pub magnification_boost: Float,
    pub opacity: Float,
    pub glass_material: GlassMaterial,
    pub corner_radius: Float,
    pub edge_offset: Float,
    pub icon_spacing: Float,
    pub dock_padding: Float,
    pub dock_tint: String,
    pub custom_tint_hex: String,
    pub hide_windows_taskbar: Bool,
    pub show_top_menu_bar: Bool,
    pub use_macdock_start_menu: Bool,
    pub duck_for_windows_shell_overlays: Bool,
    pub start_with_windows: Bool,
    pub check_for_updates_on_startup: Bool,
    pub pinned_items: List<PinnedItem>,
    pub start_menu_favorite_keys: List<String>,
}

pub fn default_settings() -> DockSettings {
    DockSettings {
        schema_version: SCHEMA_VERSION,
        placement: ${placementVariant},
        show_on_all_monitors: ${settings.showOnAllMonitors ? 'true' : 'false'},
        auto_hide: ${settings.autoHide ? 'true' : 'false'},
        auto_hide_delay_ms: ${Math.round(settings.autoHideDelayMs)},
        auto_hide_duration_ms: ${Math.round(settings.autoHideDurationMs)},
        icon_size: ${settings.iconSize.toFixed(1)},
        magnification: ${settings.magnification ? 'true' : 'false'},
        magnification_boost: ${settings.magnificationBoost.toFixed(2)},
        opacity: ${settings.opacity.toFixed(2)},
        glass_material: ${glassVariant},
        corner_radius: ${settings.cornerRadius.toFixed(1)},
        edge_offset: ${settings.edgeOffset.toFixed(1)},
        icon_spacing: ${settings.iconSpacing.toFixed(1)},
        dock_padding: ${settings.dockPadding.toFixed(1)},
        dock_tint: "${escapeBloodString(settings.dockTint)}",
        custom_tint_hex: "${escapeBloodString(settings.customTintHex)}",
        hide_windows_taskbar: ${!settings.showWindowsTaskbar ? 'true' : 'false'},
        show_top_menu_bar: ${settings.appBarReserveSpace ? 'true' : 'false'},
        use_macdock_start_menu: true,
        duck_for_windows_shell_overlays: true,
        start_with_windows: ${settings.startWithWindows ? 'true' : 'false'},
        check_for_updates_on_startup: true,
        pinned_items: [
${pinnedSeedLines}
        ],
        start_menu_favorite_keys: [],
    }
}

pub fn clamp_float(value: Float, min_v: Float, max_v: Float) -> Float {
    if value < min_v {
        return min_v;
    }
    if value > max_v {
        return max_v;
    }
    value
}

pub fn clamp_int(value: Int, min_v: Int, max_v: Int) -> Int {
    if value < min_v {
        return min_v;
    }
    if value > max_v {
        return max_v;
    }
    value
}

pub fn sanitize_settings(raw: DockSettings) -> DockSettings {
    DockSettings {
        schema_version: SCHEMA_VERSION,
        placement: raw.placement,
        show_on_all_monitors: raw.show_on_all_monitors,
        auto_hide: raw.auto_hide,
        auto_hide_delay_ms: clamp_int(raw.auto_hide_delay_ms, 80, 2000),
        auto_hide_duration_ms: clamp_int(raw.auto_hide_duration_ms, 100, 700),
        icon_size: clamp_float(raw.icon_size, 32.0, 96.0),
        magnification: raw.magnification,
        magnification_boost: clamp_float(raw.magnification_boost, 1.0, 2.0),
        opacity: clamp_float(raw.opacity, 0.25, 1.0),
        glass_material: raw.glass_material,
        corner_radius: clamp_float(raw.corner_radius, 8.0, 40.0),
        edge_offset: clamp_float(raw.edge_offset, 4.0, 48.0),
        icon_spacing: clamp_float(raw.icon_spacing, 4.0, 24.0),
        dock_padding: clamp_float(raw.dock_padding, 6.0, 28.0),
        dock_tint: raw.dock_tint,
        custom_tint_hex: raw.custom_tint_hex,
        hide_windows_taskbar: raw.hide_windows_taskbar,
        show_top_menu_bar: raw.show_top_menu_bar,
        use_macdock_start_menu: raw.use_macdock_start_menu,
        duck_for_windows_shell_overlays: raw.duck_for_windows_shell_overlays,
        start_with_windows: raw.start_with_windows,
        check_for_updates_on_startup: raw.check_for_updates_on_startup,
        pinned_items: raw.pinned_items,
        start_menu_favorite_keys: raw.start_menu_favorite_keys,
    }
}

pub fn placement_to_string(p: DockPlacement) -> String {
    match p {
        DockPlacement::Bottom => "Bottom",
        DockPlacement::Top => "Top",
        DockPlacement::Left => "Left",
        DockPlacement::Right => "Right",
    }
}

pub fn glass_to_string(g: GlassMaterial) -> String {
    match g {
        GlassMaterial::LiquidGlass => "liquid-glass",
        GlassMaterial::Frosted => "frosted",
        GlassMaterial::Solid => "solid",
    }
}

pub fn settings_json_path(local_app_data: String) -> String {
    local_app_data + "\\\\MacDock\\\\settings.json"
}

pub fn serialize_settings_json(s: DockSettings) -> String {
    let mut out = "{\\n";
    out = out + "  \\"schemaVersion\\": " + s.schema_version.to_string() + ",\\n";
    out = out + "  \\"placement\\": \\"" + placement_to_string(s.placement) + "\\",\\n";
    out = out + "  \\"showOnAllMonitors\\": " + s.show_on_all_monitors.to_string() + ",\\n";
    out = out + "  \\"autoHide\\": " + s.auto_hide.to_string() + ",\\n";
    out = out + "  \\"autoHideDelayMs\\": " + s.auto_hide_delay_ms.to_string() + ",\\n";
    out = out + "  \\"autoHideDurationMs\\": " + s.auto_hide_duration_ms.to_string() + ",\\n";
    out = out + "  \\"iconSize\\": " + s.icon_size.to_string() + ",\\n";
    out = out + "  \\"magnification\\": " + s.magnification.to_string() + ",\\n";
    out = out + "  \\"magnificationBoost\\": " + s.magnification_boost.to_string() + ",\\n";
    out = out + "  \\"opacity\\": " + s.opacity.to_string() + ",\\n";
    out = out + "  \\"glassMaterial\\": \\"" + glass_to_string(s.glass_material) + "\\",\\n";
    out = out + "  \\"cornerRadius\\": " + s.corner_radius.to_string() + ",\\n";
    out = out + "  \\"edgeOffset\\": " + s.edge_offset.to_string() + ",\\n";
    out = out + "  \\"iconSpacing\\": " + s.icon_spacing.to_string() + ",\\n";
    out = out + "  \\"dockPadding\\": " + s.dock_padding.to_string() + ",\\n";
    out = out + "  \\"dockTint\\": \\"" + s.dock_tint + "\\",\\n";
    out = out + "  \\"customTintHex\\": \\"" + s.custom_tint_hex + "\\",\\n";
    out = out + "  \\"hideWindowsTaskbar\\": " + s.hide_windows_taskbar.to_string() + ",\\n";
    out = out + "  \\"showTopMenuBar\\": " + s.show_top_menu_bar.to_string() + ",\\n";
    out = out + "  \\"useMacDockStartMenu\\": " + s.use_macdock_start_menu.to_string() + ",\\n";
    out = out + "  \\"duckDockForWindowsShellOverlays\\": " + s.duck_for_windows_shell_overlays.to_string() + ",\\n";
    out = out + "  \\"startWithWindows\\": " + s.start_with_windows.to_string() + ",\\n";
    out = out + "  \\"checkForUpdatesOnStartup\\": " + s.check_for_updates_on_startup.to_string() + "\\n";
    out = out + "}\\n";
    out
}

test "sanitize_settings clamps out-of-range metrics safely" {
    let mut s = default_settings();
    s.icon_size = 220.0;
    s.edge_offset = -5.0;
    s.opacity = 0.05;
    let clean = sanitize_settings(s);
    assert(clean.icon_size == 96.0);
    assert(clean.edge_offset == 4.0);
    assert(clean.opacity == 0.25);
}
`,
    },
    {
      path: 'src/dock_engine.blood',
      language: 'blood',
      summary: '100% veilige kernlogica (0 unsafe): magnificatie, multi-monitor layout, Startmenu, Spotlight en systeemproces-guard',
      content: `// MacDock Pure Blood Dock Engine — 0% unsafe
// Platformonafhankelijk testbaar via \`blood test\` op Linux, WSL en Windows.

use settings::{DockPlacement, DockSettings, clamp_float};

pub const PI: Float = 3.141592653589793;
pub const TOP_BAR_HEIGHT_DIP: Float = 30.0;
pub const LAUNCHPAD_COLUMNS: Int = 5;

pub struct RectF {
    pub left: Float,
    pub top: Float,
    pub width: Float,
    pub height: Float,
}

pub struct MonitorBounds {
    pub id: String,
    pub is_primary: Bool,
    pub dpi_scale: Float,
    pub full_rect: RectF,
    pub work_rect: RectF,
}

pub enum StartMenuCategory {
    All,
    Favorites,
    Installed,
    System,
}

pub struct StartMenuApp {
    pub key: String,
    pub display_name: String,
    pub target_path: String,
    pub is_system_app: Bool,
    pub is_favorite: Bool,
}

pub struct SpotlightScore {
    pub matched: Bool,
    pub score: Int,
}

/// Cosinus-magnificatiecurve identiek aan de C#- en Rust-edities.
pub fn compute_magnification_scale(
    distance_px: Float,
    influence_radius_px: Float,
    max_boost: Float,
    enabled: Bool,
) -> Float {
    if !enabled || max_boost <= 1.0 || influence_radius_px <= 0.0 {
        return 1.0;
    }
    let abs_dist = if distance_px < 0.0 { -distance_px } else { distance_px };
    if abs_dist >= influence_radius_px {
        return 1.0;
    }
    let normalized = abs_dist / influence_radius_px;
    // Gladde cosinus-benadering: 0.5 * (1 + cos(pi * normalized))
    let cos_weight = 0.5 * (1.0 + cosine_approx(PI * normalized));
    1.0 + (max_boost - 1.0) * cos_weight
}

/// Deterministische Taylor-benadering voor cos(x) op [0, pi] zonder externe FFI-wiskunde.
pub fn cosine_approx(x: Float) -> Float {
    let x2 = x * x;
    let x4 = x2 * x2;
    let x6 = x4 * x2;
    let x8 = x4 * x4;
    let raw = 1.0 - (x2 / 2.0) + (x4 / 24.0) - (x6 / 720.0) + (x8 / 40320.0);
    clamp_float(raw, -1.0, 1.0)
}

/// Smooth cubic ease-out voor auto-hide (0.0 = verborgen, 1.0 = volledig zichtbaar).
pub fn ease_out_cubic(t: Float) -> Float {
    let clamped = clamp_float(t, 0.0, 1.0);
    let inv = 1.0 - clamped;
    1.0 - (inv * inv * inv)
}

/// Berekent de exacte zwevende dock-rechthoek op een monitor.
/// Voorkomt dubbele AppBar-inset wanneer Windows het werkgebied reeds heeft aangepast.
pub fn compute_dock_frame(
    monitor: MonitorBounds,
    dock_width: Float,
    dock_height: Float,
    settings: DockSettings,
    reveal_progress: Float,
) -> RectF {
    let base_rect = if settings.hide_windows_taskbar {
        monitor.full_rect
    } else {
        monitor.work_rect
    };

    let work_already_inset_top = (monitor.work_rect.top - monitor.full_rect.top) >= (TOP_BAR_HEIGHT_DIP - 1.0);
    let extra_top_inset = if settings.show_top_menu_bar && !work_already_inset_top {
        TOP_BAR_HEIGHT_DIP
    } else {
        0.0
    };

    let eased = ease_out_cubic(reveal_progress);
    let hidden_slide = (1.0 - eased) * (dock_height + settings.edge_offset + 12.0);
    let hidden_slide_h = (1.0 - eased) * (dock_width + settings.edge_offset + 12.0);

    match settings.placement {
        DockPlacement::Bottom => RectF {
            left: base_rect.left + (base_rect.width - dock_width) * 0.5,
            top: base_rect.top + base_rect.height - dock_height - settings.edge_offset + hidden_slide,
            width: dock_width,
            height: dock_height,
        },
        DockPlacement::Top => RectF {
            left: base_rect.left + (base_rect.width - dock_width) * 0.5,
            top: base_rect.top + extra_top_inset + settings.edge_offset - hidden_slide,
            width: dock_width,
            height: dock_height,
        },
        DockPlacement::Left => RectF {
            left: base_rect.left + settings.edge_offset - hidden_slide_h,
            top: base_rect.top + extra_top_inset + (base_rect.height - extra_top_inset - dock_height) * 0.5,
            width: dock_width,
            height: dock_height,
        },
        DockPlacement::Right => RectF {
            left: base_rect.left + base_rect.width - dock_width - settings.edge_offset + hidden_slide_h,
            top: base_rect.top + extra_top_inset + (base_rect.height - extra_top_inset - dock_height) * 0.5,
            width: dock_width,
            height: dock_height,
        },
    }
}

/// Filtert Startmenu-apps op categorie (Alles, Favorieten, Geïnstalleerd, Systeem) en zoekterm.
pub fn filter_start_menu_apps(
    apps: List<StartMenuApp>,
    category: StartMenuCategory,
    query: String,
) -> List<StartMenuApp> {
    let q = query.trim().to_lowercase();
    let mut results: List<StartMenuApp> = [];

    for app in apps {
        let cat_ok = match category {
            StartMenuCategory::All => true,
            StartMenuCategory::Favorites => app.is_favorite,
            StartMenuCategory::Installed => !app.is_system_app,
            StartMenuCategory::System => app.is_system_app,
        };
        if !cat_ok {
            continue;
        }
        if q.len() == 0 {
            results.push(app);
            continue;
        }
        let score = score_spotlight_match(app.display_name, q);
        if score.matched {
            results.push(app);
        }
    }
    results
}

/// Ranking voor Spotlight & Startmenu zoekopdrachten.
pub fn score_spotlight_match(candidate_name: String, query: String) -> SpotlightScore {
    let q = query.trim().to_lowercase();
    if q.len() == 0 {
        return SpotlightScore { matched: true, score: 1 };
    }
    let name = candidate_name.to_lowercase();
    if name == q {
        return SpotlightScore { matched: true, score: 100 };
    }
    if name.starts_with(q) {
        return SpotlightScore { matched: true, score: 80 };
    }
    if name.contains(q) {
        return SpotlightScore { matched: true, score: 50 };
    }
    SpotlightScore { matched: false, score: 0 }
}

/// Eenvoudige veilige rekenmachine voor Spotlight (ondersteunt +, -, *, / met twee operanden).
pub fn evaluate_spotlight_binary_math(a: Float, op: String, b: Float) -> Option<Float> {
    match op {
        "+" => Option::Some(a + b),
        "-" => Option::Some(a - b),
        "*" => Option::Some(a * b),
        "/" => {
            if b == 0.0 {
                Option::None
            } else {
                Option::Some(a / b)
            }
        },
        _ => Option::None,
    }
}

/// Beveiligingslijst voor Dock rechtermuisklik -> Geforceerd afsluiten.
/// Voorkomt dat kritieke Windows-shell en kernelprocessen ooit geforceerd worden afgesloten.
pub fn is_protected_system_process(process_name: String) -> Bool {
    let lower = process_name.trim().to_lowercase();
    let normalized = if lower.ends_with(".exe") {
        lower.slice(0, lower.len() - 4)
    } else {
        lower
    };

    match normalized {
        "explorer" => true,
        "dwm" => true,
        "csrss" => true,
        "winlogon" => true,
        "wininit" => true,
        "services" => true,
        "lsass" => true,
        "smss" => true,
        "svchost" => true,
        "system" => true,
        "sihost" => true,
        "taskhostw" => true,
        "shellexperiencehost" => true,
        "startmenuexperiencehost" => true,
        "searchhost" => true,
        "applicationframehost" => true,
        "fontdrvhost" => true,
        "macdock" => true,
        "macdock-rust" => true,
        "macdock-blood" => true,
        _ => false,
    }
}

test "magnification curve peaks at center and settles to 1.0 outside radius" {
    let center = compute_magnification_scale(0.0, 120.0, 1.5, true);
    let edge = compute_magnification_scale(140.0, 120.0, 1.5, true);
    assert(center > 1.49 && center <= 1.501);
    assert(edge == 1.0);
}

test "floating top dock avoids double AppBar inset when work_rect already reserves top bar" {
    let monitor = MonitorBounds {
        id: "monitor-1",
        is_primary: true,
        dpi_scale: 1.0,
        full_rect: RectF { left: 0.0, top: 0.0, width: 1920.0, height: 1080.0 },
        work_rect: RectF { left: 0.0, top: 30.0, width: 1920.0, height: 1050.0 },
    };
    let mut s = settings::default_settings();
    s.placement = DockPlacement::Top;
    s.hide_windows_taskbar = false;
    s.show_top_menu_bar = true;
    s.edge_offset = 12.0;

    let frame = compute_dock_frame(monitor, 600.0, 72.0, s, 1.0);
    assert(frame.top == 42.0);
}

test "protected system process guard blocks explorer and dwm while allowing regular apps" {
    assert(is_protected_system_process("explorer.exe") == true);
    assert(is_protected_system_process("DWM.EXE") == true);
    assert(is_protected_system_process("macdock-blood") == true);
    assert(is_protected_system_process("notepad.exe") == false);
    assert(is_protected_system_process("code.exe") == false);
}

test "spotlight scoring ranks exact and prefix matches above substring matches" {
    let exact = score_spotlight_match("Spotify", "spotify");
    let prefix = score_spotlight_match("Spotify Music", "spot");
    let substr = score_spotlight_match("My Spotify Helper", "spot");
    assert(exact.score > prefix.score);
    assert(prefix.score > substr.score);
}
`,
    },
    {
      path: 'src/services.blood',
      language: 'blood',
      summary: 'Blood effect-contracten (service) en deterministische mock-layers voor platformonafhankelijke tests',
      content: `// Blood Services & Mock Layers — 0% unsafe
// Scheidt zakelijke dock-logica strikt van Win32 OS-aanroepen via getypeerde effecten.

use dock_engine::{MonitorBounds, RectF, is_protected_system_process};

pub enum QuitOutcome {
    GracefulSignalSent,
    ForceTerminated,
    BlockedProtectedProcess,
    ProcessNotFound,
}

pub struct RunningAppInfo {
    pub pid: Int,
    pub process_name: String,
    pub window_title: String,
    pub hwnd_handle: Int,
}

pub service FileSystem {
    fn read_text(path: String) -> Option<String>;
    fn write_text(path: String, content: String) -> Bool;
}

pub service TaskbarControl {
    fn set_taskbars_visible(visible: Bool) -> Int;
    fn register_emergency_hotkey() -> Bool;
    fn unregister_emergency_hotkey() -> Bool;
}

pub service AppBarControl {
    fn reserve_top_bar(monitor_id: String, height_px: Int) -> Bool;
    fn release_all_appbars() -> Int;
}

pub service MonitorService {
    fn list_monitors() -> List<MonitorBounds>;
}

pub service ProcessControl {
    fn launch_target(target_path: String, arguments: String) -> Bool;
    fn enumerate_running_apps() -> List<RunningAppInfo>;
    fn close_app_gracefully(hwnd_handle: Int) -> QuitOutcome;
    fn force_quit_app(pid: Int, process_name: String) -> QuitOutcome;
}

/// Veilige aansturing die de systeemproces-guard altijd afdwingt voordat FFI wordt bereikt.
pub fn safe_force_quit(pid: Int, process_name: String) -> QuitOutcome needs { ProcessControl } {
    if is_protected_system_process(process_name) {
        return QuitOutcome::BlockedProtectedProcess;
    }
    ProcessControl::force_quit_app(pid, process_name)
}

/// In-memory test-layer voor TaskbarControl (gebruikt in \`blood test\`).
pub layer MockTaskbarLayer for TaskbarControl {
    fn set_taskbars_visible(visible: Bool) -> Int {
        if visible { 2 } else { 2 }
    }

    fn register_emergency_hotkey() -> Bool {
        true
    }

    fn unregister_emergency_hotkey() -> Bool {
        true
    }
}

/// In-memory test-layer voor ProcessControl (gebruikt in \`blood test\`).
pub layer MockProcessLayer for ProcessControl {
    fn launch_target(target_path: String, _arguments: String) -> Bool {
        target_path.len() > 0
    }

    fn enumerate_running_apps() -> List<RunningAppInfo> {
        [
            RunningAppInfo {
                pid: 4242,
                process_name: "notepad.exe",
                window_title: "Notities - Kladblok",
                hwnd_handle: 1001,
            },
            RunningAppInfo {
                pid: 1004,
                process_name: "explorer.exe",
                window_title: "Verkenner",
                hwnd_handle: 1002,
            },
        ]
    }

    fn close_app_gracefully(hwnd_handle: Int) -> QuitOutcome {
        if hwnd_handle > 0 {
            QuitOutcome::GracefulSignalSent
        } else {
            QuitOutcome::ProcessNotFound
        }
    }

    fn force_quit_app(pid: Int, process_name: String) -> QuitOutcome {
        if is_protected_system_process(process_name) {
            return QuitOutcome::BlockedProtectedProcess;
        }
        if pid > 0 {
            QuitOutcome::ForceTerminated
        } else {
            QuitOutcome::ProcessNotFound
        }
    }
}

/// In-memory test-layer voor MonitorService (simuleert dual-monitor 100% + 150% DPI).
pub layer MockMonitorLayer for MonitorService {
    fn list_monitors() -> List<MonitorBounds> {
        [
            MonitorBounds {
                id: "monitor-1",
                is_primary: true,
                dpi_scale: 1.0,
                full_rect: RectF { left: 0.0, top: 0.0, width: 1920.0, height: 1080.0 },
                work_rect: RectF { left: 0.0, top: 30.0, width: 1920.0, height: 1050.0 },
            },
            MonitorBounds {
                id: "monitor-2",
                is_primary: false,
                dpi_scale: 1.5,
                full_rect: RectF { left: 1920.0, top: 0.0, width: 2560.0, height: 1440.0 },
                work_rect: RectF { left: 1920.0, top: 30.0, width: 2560.0, height: 1410.0 },
            },
        ]
    }
}

test "safe_force_quit blocks explorer.exe even before reaching process layer" {
    provide MockProcessLayer {
        let blocked = safe_force_quit(1004, "explorer.exe");
        let allowed = safe_force_quit(4242, "notepad.exe");
        match blocked {
            QuitOutcome::BlockedProtectedProcess => assert(true),
            _ => assert(false),
        }
        match allowed {
            QuitOutcome::ForceTerminated => assert(true),
            _ => assert(false),
        }
    }
}
`,
    },
  ];
}
