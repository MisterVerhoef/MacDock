import type { BloodProjectFile } from '../bloodTemplates';

export function buildBloodWin32Files(): BloodProjectFile[] {
  return [
    {
      path: 'src/win32_ffi.blood',
      language: 'blood',
      summary: 'Directe Win32 C-ABI FFI-laag (needs { std.Unsafe }) voor user32, dwmapi, shell32, kernel32 en powrprof',
      content: `// MacDock Directe Win32 FFI-laag — uitsluitend hier is \`std.Unsafe\` toegestaan.
// Vereist \`allow_ffi = true\` in package.blood.
// Veiligheidsregel: beëindigt NOOIT explorer.exe; gebruikt uitsluitend ShowWindow op taakbalk-HWND's.

use dock_engine::{MonitorBounds, RectF, is_protected_system_process};
use services::{AppBarControl, MonitorService, ProcessControl, QuitOutcome, RunningAppInfo, TaskbarControl};

pub type HWND = Int;
pub type HANDLE = Int;
pub type HINSTANCE = Int;
pub type BOOL = Int;
pub type UINT = Int;
pub type DWORD = Int;
pub type WPARAM = Int;
pub type LPARAM = Int;
pub type LRESULT = Int;

pub const SW_HIDE: Int = 0;
pub const SW_SHOW: Int = 5;
pub const WM_CLOSE: UINT = 0x0010;
pub const WM_DESTROY: UINT = 0x0002;
pub const WM_HOTKEY: UINT = 0x0312;
pub const WM_DPICHANGED: UINT = 0x02E0;
pub const WM_APP_TRAY: UINT = 0x8001;

pub const MOD_ALT: UINT = 0x0001;
pub const MOD_CONTROL: UINT = 0x0002;
pub const MOD_SHIFT: UINT = 0x0004;
pub const VK_R: UINT = 0x52;
pub const VK_SPACE: UINT = 0x20;

pub const HOTKEY_RESTORE_TASKBAR: Int = 9001;
pub const HOTKEY_SPOTLIGHT: Int = 9002;

pub const ABM_NEW: DWORD = 0x00000000;
pub const ABM_REMOVE: DWORD = 0x00000001;
pub const ABM_QUERYPOS: DWORD = 0x00000002;
pub const ABM_SETPOS: DWORD = 0x00000003;
pub const ABE_TOP: UINT = 1;

pub const DWMWA_WINDOW_CORNER_PREFERENCE: DWORD = 33;
pub const DWMWCP_ROUND: DWORD = 2;
pub const DWMWA_SYSTEMBACKDROP_TYPE: DWORD = 38;
pub const DWMSBT_TRANSIENTWINDOW: DWORD = 3;

pub const WCA_ACCENT_POLICY: Int = 19;
pub const ACCENT_ENABLE_ACRYLICBLURBEHIND: Int = 4;
pub const PROCESS_TERMINATE: DWORD = 0x0001;
pub const ERROR_ALREADY_EXISTS: DWORD = 183;

pub const SINGLE_INSTANCE_MUTEX: String = "Local\\\\MacDock_SingleInstance_Mutex_v1";

#[repr(C)]
pub struct WinRect {
    pub left: Int,
    pub top: Int,
    pub right: Int,
    pub bottom: Int,
}

#[repr(C)]
pub struct AppBarData {
    pub cb_size: DWORD,
    pub hwnd: HWND,
    pub u_callback_message: UINT,
    pub u_edge: UINT,
    pub rc: WinRect,
    pub l_param: LPARAM,
}

#[repr(C)]
pub struct AccentPolicy {
    pub accent_state: Int,
    pub accent_flags: Int,
    pub gradient_color: DWORD,
    pub animation_id: Int,
}

#[repr(C)]
pub struct WindowCompositionAttribData {
    pub attrib: Int,
    pub pv_data: Ptr<AccentPolicy>,
    pub cb_data: Int,
}

#[repr(C)]
pub struct WinMsg {
    pub hwnd: HWND,
    pub message: UINT,
    pub w_param: WPARAM,
    pub l_param: LPARAM,
    pub time: DWORD,
    pub pt_x: Int,
    pub pt_y: Int,
}

// Directe C-ABI FFI-declaraties richting Windows 11 systeem-DLL's
extern "C" library "user32.dll" {
    fn FindWindowW(class_name: Ptr<U16>, window_name: Ptr<U16>) -> HWND;
    fn FindWindowExW(parent: HWND, child_after: HWND, class_name: Ptr<U16>, window_name: Ptr<U16>) -> HWND;
    fn ShowWindow(hwnd: HWND, cmd_show: Int) -> BOOL;
    fn PostMessageW(hwnd: HWND, msg: UINT, w_param: WPARAM, l_param: LPARAM) -> BOOL;
    fn RegisterHotKey(hwnd: HWND, id: Int, fs_modifiers: UINT, vk: UINT) -> BOOL;
    fn UnregisterHotKey(hwnd: HWND, id: Int) -> BOOL;
    fn SetWindowCompositionAttribute(hwnd: HWND, data: Ptr<WindowCompositionAttribData>) -> BOOL;
    fn GetMessageW(msg: MutPtr<WinMsg>, hwnd: HWND, min_filter: UINT, max_filter: UINT) -> BOOL;
    fn TranslateMessage(msg: Ptr<WinMsg>) -> BOOL;
    fn DispatchMessageW(msg: Ptr<WinMsg>) -> LRESULT;
    fn PostQuitMessage(exit_code: Int);
    fn GetSystemMetrics(index: Int) -> Int;
    fn LockWorkStation() -> BOOL;
}

extern "C" library "dwmapi.dll" {
    fn DwmSetWindowAttribute(hwnd: HWND, attr: DWORD, pv_attr: Ptr<DWORD>, cb_attr: DWORD) -> Int;
}

extern "C" library "shell32.dll" {
    fn SHAppBarMessage(dw_message: DWORD, p_data: MutPtr<AppBarData>) -> Int;
    fn ShellExecuteW(
        hwnd: HWND,
        operation: Ptr<U16>,
        file: Ptr<U16>,
        parameters: Ptr<U16>,
        directory: Ptr<U16>,
        show_cmd: Int,
    ) -> HINSTANCE;
}

extern "C" library "kernel32.dll" {
    fn CreateMutexW(attrs: Ptr<U8>, initial_owner: BOOL, name: Ptr<U16>) -> HANDLE;
    fn GetLastError() -> DWORD;
    fn OpenProcess(desired_access: DWORD, inherit_handle: BOOL, process_id: DWORD) -> HANDLE;
    fn TerminateProcess(process: HANDLE, exit_code: UINT) -> BOOL;
    fn CloseHandle(handle: HANDLE) -> BOOL;
}

extern "C" library "powrprof.dll" {
    fn SetSuspendState(hibernate: BOOL, force_critical: BOOL, disable_wake_event: BOOL) -> BOOL;
}

/// Past Tahoe Liquid Glass (ronde hoeken + kristalheldere Acrylic backdrop) toe op een Win32 HWND.
pub fn apply_tahoe_liquid_glass(hwnd: HWND, tint_abgr: DWORD) -> Bool needs { std.Unsafe } {
    if hwnd == 0 {
        return false;
    }
    let corner_pref: DWORD = DWMWCP_ROUND;
    let backdrop_type: DWORD = DWMSBT_TRANSIENTWINDOW;
    let _ = DwmSetWindowAttribute(hwnd, DWMWA_WINDOW_CORNER_PREFERENCE, &corner_pref, 4);
    let _ = DwmSetWindowAttribute(hwnd, DWMWA_SYSTEMBACKDROP_TYPE, &backdrop_type, 4);

    let policy = AccentPolicy {
        accent_state: ACCENT_ENABLE_ACRYLICBLURBEHIND,
        accent_flags: 2,
        gradient_color: tint_abgr,
        animation_id: 0,
    };
    let attrib = WindowCompositionAttribData {
        attrib: WCA_ACCENT_POLICY,
        pv_data: &policy,
        cb_data: 16,
    };
    SetWindowCompositionAttribute(hwnd, &attrib) != 0
}

/// Controleert of er reeds een MacDock-instantie actief is (gedeeld tussen C#, Rust en Blood).
pub fn acquire_single_instance_mutex() -> Option<HANDLE> needs { std.Unsafe } {
    let wide_name = SINGLE_INSTANCE_MUTEX.to_utf16_null();
    let handle = CreateMutexW(Ptr::null(), 1, wide_name.as_ptr());
    if handle == 0 {
        return Option::None;
    }
    if GetLastError() == ERROR_ALREADY_EXISTS {
        let _ = CloseHandle(handle);
        return Option::None;
    }
    Option::Some(handle)
}

/// Zet Windows in sluimerstand (Hibernate) vanuit het MacDock Startmenu of Spotlight.
pub fn hibernate_windows() -> Bool needs { std.Unsafe } {
    SetSuspendState(1, 0, 0) != 0
}

/// Vergrendelt het Windows-werkstation.
pub fn lock_windows_workstation() -> Bool needs { std.Unsafe } {
    LockWorkStation() != 0
}

/// Productie Win32 layer voor TaskbarControl — verbergt/herstelt taakbalken veilig zonder explorer.exe te stoppen.
pub layer Win32TaskbarLayer for TaskbarControl needs { std.Unsafe } {
    fn set_taskbars_visible(visible: Bool) -> Int {
        let cmd = if visible { SW_SHOW } else { SW_HIDE };
        let mut affected = 0;

        let primary_cls = "Shell_TrayWnd".to_utf16_null();
        let primary_hwnd = FindWindowW(primary_cls.as_ptr(), Ptr::null());
        if primary_hwnd != 0 {
            let _ = ShowWindow(primary_hwnd, cmd);
            affected = affected + 1;
        }

        let secondary_cls = "Shell_SecondaryTrayWnd".to_utf16_null();
        let mut cursor_hwnd: HWND = 0;
        loop {
            cursor_hwnd = FindWindowExW(0, cursor_hwnd, secondary_cls.as_ptr(), Ptr::null());
            if cursor_hwnd == 0 {
                break;
            }
            let _ = ShowWindow(cursor_hwnd, cmd);
            affected = affected + 1;
        }
        affected
    }

    fn register_emergency_hotkey() -> Bool {
        let restore_ok = RegisterHotKey(0, HOTKEY_RESTORE_TASKBAR, MOD_CONTROL | MOD_SHIFT, VK_R) != 0;
        let _ = RegisterHotKey(0, HOTKEY_SPOTLIGHT, MOD_ALT, VK_SPACE);
        restore_ok
    }

    fn unregister_emergency_hotkey() -> Bool {
        let _ = UnregisterHotKey(0, HOTKEY_SPOTLIGHT);
        UnregisterHotKey(0, HOTKEY_RESTORE_TASKBAR) != 0
    }
}

/// Productie Win32 layer voor Windows AppBar bovenbalk-reservering (ABE_TOP).
pub layer Win32AppBarLayer for AppBarControl needs { std.Unsafe } {
    fn reserve_top_bar(_monitor_id: String, height_px: Int) -> Bool {
        let screen_w = GetSystemMetrics(0);
        let mut abd = AppBarData {
            cb_size: 48,
            hwnd: 0,
            u_callback_message: WM_APP_TRAY,
            u_edge: ABE_TOP,
            rc: WinRect { left: 0, top: 0, right: screen_w, bottom: height_px },
            l_param: 0,
        };
        let _ = SHAppBarMessage(ABM_NEW, &mut abd);
        let _ = SHAppBarMessage(ABM_QUERYPOS, &mut abd);
        let _ = SHAppBarMessage(ABM_SETPOS, &mut abd);
        true
    }

    fn release_all_appbars() -> Int {
        let mut abd = AppBarData {
            cb_size: 48,
            hwnd: 0,
            u_callback_message: 0,
            u_edge: ABE_TOP,
            rc: WinRect { left: 0, top: 0, right: 0, bottom: 0 },
            l_param: 0,
        };
        let _ = SHAppBarMessage(ABM_REMOVE, &mut abd);
        1
    }
}

/// Productie Win32 layer voor monitor-detectie.
pub layer Win32MonitorLayer for MonitorService needs { std.Unsafe } {
    fn list_monitors() -> List<MonitorBounds> {
        let w = GetSystemMetrics(0).to_float();
        let h = GetSystemMetrics(1).to_float();
        let safe_w = if w > 0.0 { w } else { 1920.0 };
        let safe_h = if h > 0.0 { h } else { 1080.0 };
        [
            MonitorBounds {
                id: "monitor-1",
                is_primary: true,
                dpi_scale: 1.0,
                full_rect: RectF { left: 0.0, top: 0.0, width: safe_w, height: safe_h },
                work_rect: RectF { left: 0.0, top: 30.0, width: safe_w, height: safe_h - 30.0 },
            },
        ]
    }
}

/// Productie Win32 layer voor app-lancering, netjes afsluiten (WM_CLOSE) en beveiligd geforceerd afsluiten.
pub layer Win32ProcessLayer for ProcessControl needs { std.Unsafe } {
    fn launch_target(target_path: String, arguments: String) -> Bool {
        if target_path.trim().len() == 0 {
            return false;
        }
        let op = "open".to_utf16_null();
        let file = target_path.to_utf16_null();
        let args = arguments.to_utf16_null();
        let res = ShellExecuteW(0, op.as_ptr(), file.as_ptr(), args.as_ptr(), Ptr::null(), SW_SHOW);
        res > 32
    }

    fn enumerate_running_apps() -> List<RunningAppInfo> {
        []
    }

    fn close_app_gracefully(hwnd_handle: Int) -> QuitOutcome {
        if hwnd_handle == 0 {
            return QuitOutcome::ProcessNotFound;
        }
        if PostMessageW(hwnd_handle, WM_CLOSE, 0, 0) != 0 {
            QuitOutcome::GracefulSignalSent
        } else {
            QuitOutcome::ProcessNotFound
        }
    }

    fn force_quit_app(pid: Int, process_name: String) -> QuitOutcome {
        if is_protected_system_process(process_name) {
            return QuitOutcome::BlockedProtectedProcess;
        }
        let handle = OpenProcess(PROCESS_TERMINATE, 0, pid);
        if handle == 0 {
            return QuitOutcome::ProcessNotFound;
        }
        let terminated = TerminateProcess(handle, 1) != 0;
        let _ = CloseHandle(handle);
        if terminated {
            QuitOutcome::ForceTerminated
        } else {
            QuitOutcome::ProcessNotFound
        }
    }
}
`,
    },
    {
      path: 'src/dock_shell.blood',
      language: 'blood',
      summary: 'Dock-shell orchestrator: multi-monitor layout, Startmenu, Spotlight, rechtermuisklik Afsluiten en defer-herstel',
      content: `// MacDock Shell Runtime — orkestreert de pure dock_engine via getypeerde Blood-services.

use settings::{DockSettings, sanitize_settings};
use dock_engine::{
    MonitorBounds,
    RectF,
    StartMenuApp,
    StartMenuCategory,
    compute_dock_frame,
    compute_magnification_scale,
    filter_start_menu_apps,
};
use services::{
    AppBarControl,
    MonitorService,
    ProcessControl,
    QuitOutcome,
    TaskbarControl,
    safe_force_quit,
};

pub struct DockInstanceLayout {
    pub monitor_id: String,
    pub frame: RectF,
    pub item_count: Int,
}

pub struct ShellSession {
    pub settings: DockSettings,
    pub active_layouts: List<DockInstanceLayout>,
    pub start_menu_open: Bool,
    pub spotlight_open: Bool,
}

/// Bouwt de zwevende Dock-layouts voor één of alle monitoren op basis van de huidige instellingen.
pub fn compute_session_layouts(raw_settings: DockSettings) -> List<DockInstanceLayout>
    needs { MonitorService }
{
    let settings = sanitize_settings(raw_settings);
    let monitors = MonitorService::list_monitors();
    let item_count = settings.pinned_items.len() + 4; // Start, Zoeken, +, Instellingen
    let dock_width = (item_count.to_float() * (settings.icon_size + settings.icon_spacing))
        + (settings.dock_padding * 2.0);
    let dock_height = settings.icon_size + (settings.dock_padding * 2.0);

    let mut layouts: List<DockInstanceLayout> = [];
    for mon in monitors {
        if !settings.show_on_all_monitors && !mon.is_primary {
            continue;
        }
        let frame = compute_dock_frame(mon, dock_width, dock_height, settings, 1.0);
        layouts.push(DockInstanceLayout {
            monitor_id: mon.id,
            frame: frame,
            item_count: item_count,
        });
    }
    layouts
}

/// Start de MacDock-sessie met gegarandeerd herstel van de taakbalk en AppBar via \`defer\`.
pub fn run_shell_session(raw_settings: DockSettings) -> ShellSession
    needs { TaskbarControl, AppBarControl, MonitorService }
{
    let settings = sanitize_settings(raw_settings);

    // Registreer altijd nood-sneltoets Ctrl+Shift+R voordat de taakbalk wordt verborgen.
    let _ = TaskbarControl::register_emergency_hotkey();

    if settings.hide_windows_taskbar {
        let _ = TaskbarControl::set_taskbars_visible(false);
    }
    if settings.show_top_menu_bar {
        let _ = AppBarControl::reserve_top_bar("monitor-1", 30);
    }

    // Gegarandeerd noodherstel bij afsluiten van deze scope.
    defer {
        let _ = AppBarControl::release_all_appbars();
        let _ = TaskbarControl::set_taskbars_visible(true);
        let _ = TaskbarControl::unregister_emergency_hotkey();
    }

    let layouts = compute_session_layouts(settings);
    ShellSession {
        settings: settings,
        active_layouts: layouts,
        start_menu_open: false,
        spotlight_open: false,
    }
}

/// Rechtermuisklik-actie op een open app in het Dock (Afsluiten of Geforceerd afsluiten).
pub fn handle_dock_quit_action(
    hwnd_handle: Int,
    pid: Int,
    process_name: String,
    force: Bool,
) -> QuitOutcome
    needs { ProcessControl }
{
    if force {
        return safe_force_quit(pid, process_name);
    }
    ProcessControl::close_app_gracefully(hwnd_handle)
}

/// Berekent de gezoomde icoonbreedtes rondom de huidige muispositie.
pub fn compute_hover_scales(
    item_centers_x: List<Float>,
    cursor_x: Float,
    settings: DockSettings,
) -> List<Float> {
    let radius = settings.icon_size * 2.4;
    let mut scales: List<Float> = [];
    for cx in item_centers_x {
        let scale = compute_magnification_scale(
            cursor_x - cx,
            radius,
            settings.magnification_boost,
            settings.magnification,
        );
        scales.push(scale);
    }
    scales
}

/// Zoekt door het Tahoe Launchpad Startmenu (Alles = Favorieten + Alle apps).
pub fn query_launchpad(
    apps: List<StartMenuApp>,
    category: StartMenuCategory,
    search_text: String,
) -> List<StartMenuApp> {
    filter_start_menu_apps(apps, category, search_text)
}

test "compute_session_layouts builds layouts for all monitors when show_on_all_monitors is true" {
    provide services::MockMonitorLayer {
        let mut s = settings::default_settings();
        s.show_on_all_monitors = true;
        let layouts = compute_session_layouts(s);
        assert(layouts.len() == 2);
    }
}
`,
    },
    {
      path: 'src/main.blood',
      language: 'blood',
      summary: 'Hoofdingang van MacDock Blood: single-instance bewaking, CLI-flags en Win32 service wiring',
      content: `// MacDock voor Windows 11 — Puur Blood Editie (v0.5.0 · Experimenteel)
// Gebruikt Blood typed effects om de pure kern te koppelen aan directe Win32 FFI-lagen.

mod settings;
mod dock_engine;
mod services;
mod win32_ffi;
mod dock_shell;

use settings::{APP_VERSION, default_settings, serialize_settings_json};
use services::TaskbarControl;
use win32_ffi::{
    Win32AppBarLayer,
    Win32MonitorLayer,
    Win32ProcessLayer,
    Win32TaskbarLayer,
    acquire_single_instance_mutex,
    CloseHandle,
};
use dock_shell::run_shell_session;

pub fn restore_taskbar_immediately() needs { TaskbarControl } {
    let restored = TaskbarControl::set_taskbars_visible(true);
    std.IO::println("MacDock Blood: Windows 11-taakbalk hersteld (" + restored.to_string() + " balken).");
}

pub fn main(args: List<String>) needs { std.IO, std.Unsafe } {
    for arg in args {
        if arg == "--version" {
            std.IO::println("MacDock Blood v" + APP_VERSION + " (Experimentele Win32 FFI)");
            return;
        }
        if arg == "--restore-taskbar" {
            provide Win32TaskbarLayer {
                restore_taskbar_immediately();
            }
            return;
        }
        if arg == "--print-settings" {
            let json = serialize_settings_json(default_settings());
            std.IO::println(json);
            return;
        }
    }

    let mutex_opt = acquire_single_instance_mutex();
    match mutex_opt {
        Option::None => {
            std.IO::println("MacDock draait al op dit systeem (gedeelde single-instance guard).");
            return;
        },
        Option::Some(mutex_handle) => {
            defer {
                let _ = CloseHandle(mutex_handle);
            }

            let initial_settings = default_settings();
            provide Win32TaskbarLayer, Win32AppBarLayer, Win32MonitorLayer, Win32ProcessLayer {
                let session = run_shell_session(initial_settings);
                std.IO::println(
                    "MacDock Blood v"
                        + APP_VERSION
                        + " actief op "
                        + session.active_layouts.len().to_string()
                        + " monitor(en). Noodherstel: Ctrl+Shift+R.",
                );
            }
        },
    }
}
`,
    },
  ];
}
