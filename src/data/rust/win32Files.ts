import type { RustProjectFile } from '../rustTemplates';

export function buildRustWin32Files(): RustProjectFile[] {
  return [
    {
      path: 'src/win32/mod.rs',
      language: 'rust',
      summary: 'Win32 OS-integratie modules (Windows 11 Acrylic backdrop, AppBar, systeemdiensten, icon-extractor, taakbalk, monitoren)',
      content: `#[cfg(windows)]
pub mod appbar;
#[cfg(windows)]
pub mod backdrop;
#[cfg(windows)]
pub mod monitors;
#[cfg(windows)]
pub mod shell_launch;
#[cfg(windows)]
pub mod shell_overlay;
#[cfg(windows)]
pub mod system_services;
#[cfg(windows)]
pub mod taskbar;
`,
    },
    {
      path: 'src/win32/backdrop.rs',
      language: 'rust',
      summary: 'Windows 11 glas-backdrop beheer: transparante premultiplied DirectComposition voor Dock (met zachte schaduw & prismaglas), low-alpha CrystalAcrylic voor TopBar/Startmenu en native afgeronde hoeken voor sleepbare Tahoe-vensters',
      content: `use windows::core::{s, w};
use windows::Win32::Foundation::{BOOL, HWND};
use windows::Win32::Graphics::Dwm::{
    DwmExtendFrameIntoClientArea, DwmSetWindowAttribute, DWMSBT_NONE, DWMWA_BORDER_COLOR,
    DWMWA_COLOR_NONE, DWMWA_SYSTEMBACKDROP_TYPE, DWMWA_USE_IMMERSIVE_DARK_MODE,
    DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_DONOTROUND, DWMWCP_ROUND, DWM_SYSTEMBACKDROP_TYPE,
    DWM_WINDOW_CORNER_PREFERENCE,
};
use windows::Win32::System::LibraryLoader::{GetModuleHandleW, GetProcAddress};
use windows::Win32::UI::Controls::MARGINS;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BackdropMode {
    /// Zuiver per-pixel transparant DirectComposition venster (geen grijze DWM-waas, geen hoekclipping, volledige slagschaduw)
    ClearTransparent,
    /// Kristalheldere lage-alfa Windows 11 Acrylic blur zonder zware grijze DWMSBT-plaat (ideaal voor TopBar & Startmenu)
    CrystalAcrylic,
    /// Native Windows 11 afgeronde hoeken & schaduw zonder sleep-lag (ideaal voor sleepbare Tahoe Instellingen / App-kiezer)
    NativeRoundNoBlur,
}

#[repr(C)]
struct AccentPolicy {
    accent_state: u32,
    accent_flags: u32,
    gradient_color: u32,
    animation_id: u32,
}

#[repr(C)]
struct WindowCompositionAttribData {
    attrib: u32,
    pv_data: *mut core::ffi::c_void,
    cb_data: usize,
}

const WCA_ACCENT_POLICY: u32 = 19;
const ACCENT_DISABLED: u32 = 0;
const ACCENT_ENABLE_ACRYLICBLURBEHIND: u32 = 4;

type SetWindowCompositionAttributeFn =
    unsafe extern "system" fn(HWND, *mut WindowCompositionAttribData) -> BOOL;

/// Configureert de Windows 11 DWM-backdrop zonder de doffe grijze DWMSBT_TRANSIENTWINDOW-waas.
pub fn apply_window_backdrop(
    hwnd: HWND,
    mode: BackdropMode,
    material: &str,
    dark_mode: bool,
    rounded_corners: bool,
    tint_rgb: (f32, f32, f32),
) {
    if hwnd.0.is_null() {
        return;
    }

    let is_solid = material.eq_ignore_ascii_case("solid");

    unsafe {
        let dark_val: BOOL = BOOL(if dark_mode { 1 } else { 0 });
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_USE_IMMERSIVE_DARK_MODE,
            &dark_val as *const BOOL as *const _,
            std::mem::size_of::<BOOL>() as u32,
        );

        let corner_pref: DWM_WINDOW_CORNER_PREFERENCE = match mode {
            BackdropMode::ClearTransparent => DWMWCP_DONOTROUND,
            _ => {
                if rounded_corners {
                    DWMWCP_ROUND
                } else {
                    DWMWCP_DONOTROUND
                }
            }
        };
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_WINDOW_CORNER_PREFERENCE,
            &corner_pref as *const DWM_WINDOW_CORNER_PREFERENCE as *const _,
            std::mem::size_of::<DWM_WINDOW_CORNER_PREFERENCE>() as u32,
        );

        // Altijd DWMSBT_NONE zodat Windows 11 geen doffe grijze Acrylic-plaat over ons Liquid Glass legt
        let none_backdrop: DWM_SYSTEMBACKDROP_TYPE = DWMSBT_NONE;
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_SYSTEMBACKDROP_TYPE,
            &none_backdrop as *const DWM_SYSTEMBACKDROP_TYPE as *const _,
            std::mem::size_of::<DWM_SYSTEMBACKDROP_TYPE>() as u32,
        );

        // Schakel de standaard Windows 11 1px DWM-rand uit zodat er geen onzichtbare rechthoek
        // rond de zwevende Dock-schaduw of dubbele rand rond Tahoe-vensters verschijnt.
        let no_border: u32 = DWMWA_COLOR_NONE;
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_BORDER_COLOR,
            &no_border as *const u32 as *const _,
            std::mem::size_of::<u32>() as u32,
        );

        match mode {
            BackdropMode::CrystalAcrylic if !is_solid => {
                let margins = MARGINS {
                    cxLeftWidth: -1,
                    cxRightWidth: -1,
                    cyTopHeight: -1,
                    cyBottomHeight: -1,
                };
                let _ = DwmExtendFrameIntoClientArea(hwnd, &margins);
                // Ultra-heldere lage-alfa Acrylic blur (14% tint) zodat de achtergrond subtiel vervaagt
                // terwijl het Direct2D Tahoe Liquid Glass prisma en lichtreflecties kristalhelder blijven.
                apply_swca_acrylic(hwnd, true, dark_mode, tint_rgb);
            }
            _ => {
                let zero_margins = MARGINS {
                    cxLeftWidth: 0,
                    cxRightWidth: 0,
                    cyTopHeight: 0,
                    cyBottomHeight: 0,
                };
                let _ = DwmExtendFrameIntoClientArea(hwnd, &zero_margins);
                apply_swca_acrylic(hwnd, false, dark_mode, tint_rgb);
            }
        }
    }
}

unsafe fn apply_swca_acrylic(
    hwnd: HWND,
    enable: bool,
    dark_mode: bool,
    tint_rgb: (f32, f32, f32),
) {
    let Ok(user32) = GetModuleHandleW(w!("user32.dll")) else {
        return;
    };
    let Some(proc) = GetProcAddress(user32, s!("SetWindowCompositionAttribute")) else {
        return;
    };
    let func: SetWindowCompositionAttributeFn = std::mem::transmute(proc);

    let r = (tint_rgb.0.clamp(0.0, 1.0) * 255.0).round() as u32;
    let g = (tint_rgb.1.clamp(0.0, 1.0) * 255.0).round() as u32;
    let b = (tint_rgb.2.clamp(0.0, 1.0) * 255.0).round() as u32;
    // Lage alfa (0x20 donker / 0x36 licht) voorkomt grijze modder en geeft echte kristal-blur
    let a: u32 = if dark_mode { 0x20 } else { 0x36 };
    let abgr = (a << 24) | (b << 16) | (g << 8) | r;

    let mut policy = AccentPolicy {
        accent_state: if enable {
            ACCENT_ENABLE_ACRYLICBLURBEHIND
        } else {
            ACCENT_DISABLED
        },
        accent_flags: 2,
        gradient_color: if enable { abgr } else { 0 },
        animation_id: 0,
    };
    let mut data = WindowCompositionAttribData {
        attrib: WCA_ACCENT_POLICY,
        pv_data: &mut policy as *mut AccentPolicy as *mut _,
        cb_data: std::mem::size_of::<AccentPolicy>(),
    };
    let _ = func(hwnd, &mut data);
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
      path: 'src/win32/monitors.rs',
      language: 'rust',
      summary: 'Multi-monitor detectie (3+ beeldschermen) met PerMonitorV2 DPI-opvraging',
      content: `use crate::dock_engine::ScreenRect;
use windows::Win32::Foundation::{BOOL, LPARAM, POINT, RECT};
use windows::Win32::Graphics::Gdi::{
    EnumDisplayMonitors, GetMonitorInfoW, HDC, HMONITOR, MONITORINFOEXW,
};
use windows::Win32::UI::HiDpi::{GetDpiForMonitor, MDT_EFFECTIVE_DPI};
use windows::Win32::UI::WindowsAndMessaging::{GetCursorPos, MONITORINFOF_PRIMARY};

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
        let _ = EnumDisplayMonitors(
            HDC(std::ptr::null_mut()),
            None,
            Some(monitor_enum_cb),
            LPARAM(ptr as isize),
        );
    }
    list.sort_by_key(|m| (m.bounds.left, m.bounds.top));
    list
}

pub fn resolve_monitor_at_cursor() -> Option<MonitorDescriptor> {
    let monitors = enumerate_monitors();
    if monitors.is_empty() {
        return None;
    }
    let mut pt = POINT::default();
    if unsafe { GetCursorPos(&mut pt).is_ok() } {
        if let Some(found) = monitors.iter().find(|m| {
            pt.x >= m.bounds.left
                && pt.x < m.bounds.left + m.bounds.width
                && pt.y >= m.bounds.top
                && pt.y < m.bounds.top + m.bounds.height
        }) {
            return Some(found.clone());
        }
    }
    monitors
        .iter()
        .find(|m| m.is_primary)
        .or_else(|| monitors.first())
        .cloned()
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
      path: 'src/win32/shell_launch.rs',
      language: 'rust',
      summary: 'Windows Shell-launcher, WIC HICON->Direct2D icon-extractor, Win-sneltoetsen, actieve app-naam en NL klok',
      content: `use std::os::windows::process::CommandExt;
use std::path::Path;
use std::process::Command;
use windows::core::{s, w, PCWSTR, PWSTR};
use windows::Win32::Foundation::{CloseHandle, FreeLibrary, BOOL, HANDLE};
use windows::Win32::Graphics::Direct2D::{ID2D1Bitmap1, ID2D1DeviceContext};
use windows::Win32::Graphics::Imaging::{
    CLSID_WICImagingFactory, GUID_WICPixelFormat32bppPBGRA, IWICImagingFactory,
    WICBitmapDitherTypeNone, WICBitmapPaletteTypeCustom,
};
use windows::Win32::System::Com::{CoCreateInstance, CLSCTX_INPROC_SERVER};
use windows::Win32::System::DataExchange::{
    CloseClipboard, EmptyClipboard, OpenClipboard, SetClipboardData,
};
use windows::Win32::System::Environment::ExpandEnvironmentStringsW;
use windows::Win32::System::LibraryLoader::{GetModuleHandleW, GetProcAddress, LoadLibraryW};
use windows::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};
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

pub fn to_wide(s: &str) -> Vec<u16> {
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

const CREATE_NO_WINDOW: u32 = 0x0800_0000;

pub fn lock_workstation() {
    unsafe {
        if let Ok(user32) = GetModuleHandleW(w!("user32.dll")) {
            if let Some(proc) = GetProcAddress(user32, s!("LockWorkStation")) {
                let func: unsafe extern "system" fn() -> BOOL = std::mem::transmute(proc);
                let _ = func();
            }
        }
    }
}

fn call_set_suspend_state(hibernate: bool) -> bool {
    unsafe {
        let Ok(powrprof) = LoadLibraryW(w!("powrprof.dll")) else {
            return false;
        };
        let ok = if let Some(proc) = GetProcAddress(powrprof, s!("SetSuspendState")) {
            let func: unsafe extern "system" fn(u8, u8, u8) -> u8 = std::mem::transmute(proc);
            func(if hibernate { 1 } else { 0 }, 0, 0) != 0
        } else {
            false
        };
        let _ = FreeLibrary(powrprof);
        ok
    }
}

pub fn sleep_computer() {
    let _ = call_set_suspend_state(false);
}

pub fn hibernate_computer() {
    if !call_set_suspend_state(true) {
        let _ = Command::new("shutdown.exe")
            .args(["/h"])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn();
    }
}

pub fn restart_computer() {
    let _ = Command::new("shutdown.exe")
        .args(["/r", "/t", "0"])
        .creation_flags(CREATE_NO_WINDOW)
        .spawn();
}

pub fn shutdown_computer() {
    let _ = Command::new("shutdown.exe")
        .args(["/s", "/t", "0"])
        .creation_flags(CREATE_NO_WINDOW)
        .spawn();
}

pub fn copy_text_to_clipboard(text: &str) {
    let wide = to_wide(text);
    let byte_len = wide.len() * std::mem::size_of::<u16>();
    unsafe {
        if OpenClipboard(None).is_err() {
            return;
        }
        let _ = EmptyClipboard();
        if let Ok(hmem) = GlobalAlloc(GMEM_MOVEABLE, byte_len) {
            let ptr = GlobalLock(hmem) as *mut u16;
            if !ptr.is_null() {
                std::ptr::copy_nonoverlapping(wide.as_ptr(), ptr, wide.len());
                let _ = GlobalUnlock(hmem);
                // CF_UNICODETEXT = 13
                let _ = SetClipboardData(13, HANDLE(hmem.0));
            }
        }
        let _ = CloseClipboard();
    }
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
      path: 'src/win32/system_services.rs',
      language: 'rust',
      summary: 'Openstaande apps (uncloaked), Prullenbak status/legen, batterijstatus, Windows auto-start register, Startmenu app-scanner en bestandsdialoog',
      content: `use crate::dock_engine::{is_protected_system_process, is_system_app_path};
use crate::win32::shell_launch::{expand_env_vars, to_wide};
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use windows::core::{w, PCWSTR, PWSTR};
use windows::Win32::Foundation::{BOOL, CloseHandle, HWND, LPARAM, WPARAM};
use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED};
use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
use windows::Win32::System::Registry::{
    RegCloseKey, RegCreateKeyExW, RegDeleteValueW, RegSetValueExW, HKEY, HKEY_CURRENT_USER,
    KEY_WRITE, REG_OPTION_NON_VOLATILE, REG_SZ,
};
use windows::Win32::System::Threading::{
    GetCurrentProcessId, OpenProcess, QueryFullProcessImageNameW, TerminateProcess,
    PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_TERMINATE,
};
use windows::Win32::UI::Controls::Dialogs::{
    GetOpenFileNameW, OFN_FILEMUSTEXIST, OFN_NODEREFERENCELINKS, OFN_PATHMUSTEXIST, OPENFILENAMEW,
};
use windows::Win32::UI::Shell::{
    SHEmptyRecycleBinW, SHQueryRecycleBinW, SHQUERYRBINFO,
};
use windows::Win32::UI::WindowsAndMessaging::{
    EnumWindows, GetWindowLongW, GetWindowTextW, GetWindowThreadProcessId, IsIconic, IsWindow,
    IsWindowVisible, PostMessageW, SetForegroundWindow, ShowWindow, GWL_EXSTYLE, SW_RESTORE,
    WM_CLOSE, WS_EX_TOOLWINDOW,
};

#[derive(Debug, Clone)]
pub struct RunningWindowInfo {
    pub hwnd: HWND,
    pub pid: u32,
    pub title: String,
    pub exe_path: String,
    pub process_stem: String,
}

#[derive(Debug, Clone, Copy)]
pub struct RecycleBinStatus {
    pub item_count: i64,
    pub has_items: bool,
}

#[derive(Debug, Clone, Copy)]
pub struct BatteryStatus {
    pub has_battery: bool,
    pub percent: u8,
    pub charging: bool,
}

#[derive(Debug, Clone)]
pub struct AppCandidate {
    pub key: String,
    pub display_name: String,
    pub target_path: String,
    pub source_label: String,
    pub is_system: bool,
}

pub fn query_battery_status() -> BatteryStatus {
    let mut st = SYSTEM_POWER_STATUS::default();
    let ok = unsafe { GetSystemPowerStatus(&mut st).is_ok() };
    if !ok || (st.BatteryFlag & 128) != 0 || st.BatteryLifePercent == 255 {
        return BatteryStatus {
            has_battery: false,
            percent: 100,
            charging: true,
        };
    }
    BatteryStatus {
        has_battery: true,
        percent: st.BatteryLifePercent.min(100),
        charging: st.ACLineStatus == 1 || (st.BatteryFlag & 8) != 0,
    }
}

pub fn query_recycle_bin() -> RecycleBinStatus {
    let mut info = SHQUERYRBINFO {
        cbSize: std::mem::size_of::<SHQUERYRBINFO>() as u32,
        ..Default::default()
    };
    let ok = unsafe { SHQueryRecycleBinW(PCWSTR::null(), &mut info).is_ok() };
    if !ok {
        return RecycleBinStatus {
            item_count: 0,
            has_items: false,
        };
    }
    RecycleBinStatus {
        item_count: info.i64NumItems,
        has_items: info.i64NumItems > 0,
    }
}

pub fn empty_recycle_bin(owner: HWND) {
    unsafe {
        let _ = SHEmptyRecycleBinW(owner, PCWSTR::null(), 0);
    }
}

pub fn sync_startup_registry(enabled: bool) -> bool {
    let subkey = w!("Software\\\\Microsoft\\\\Windows\\\\CurrentVersion\\\\Run");
    let value_name = w!("MacDockRust");
    unsafe {
        let mut hkey = HKEY::default();
        if RegCreateKeyExW(
            HKEY_CURRENT_USER,
            subkey,
            0,
            None,
            REG_OPTION_NON_VOLATILE,
            KEY_WRITE,
            None,
            &mut hkey,
            None,
        )
        .is_err()
        {
            return false;
        }

        let ok = if enabled {
            if let Ok(exe) = std::env::current_exe() {
                let quoted = format!("\\"{}\\"", exe.to_string_lossy());
                let wide = to_wide(&quoted);
                let bytes = std::slice::from_raw_parts(
                    wide.as_ptr() as *const u8,
                    wide.len() * std::mem::size_of::<u16>(),
                );
                RegSetValueExW(hkey, value_name, 0, REG_SZ, Some(bytes)).is_ok()
            } else {
                false
            }
        } else {
            let _ = RegDeleteValueW(hkey, value_name);
            true
        };

        let _ = RegCloseKey(hkey);
        ok
    }
}

pub fn enumerate_running_windows() -> Vec<RunningWindowInfo> {
    let mut list = enumerate_all_open_windows();
    let mut seen = HashSet::new();
    list.retain(|w| seen.insert(w.exe_path.to_ascii_lowercase()));
    list
}

pub fn enumerate_all_open_windows() -> Vec<RunningWindowInfo> {
    let mut list: Vec<RunningWindowInfo> = Vec::new();
    unsafe {
        let ptr = &mut list as *mut Vec<RunningWindowInfo>;
        let _ = EnumWindows(Some(enum_running_cb), LPARAM(ptr as isize));
    }
    list
}

unsafe extern "system" fn enum_running_cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
    if !IsWindowVisible(hwnd).as_bool() {
        return BOOL(1);
    }
    let ex = GetWindowLongW(hwnd, GWL_EXSTYLE) as u32;
    if (ex & WS_EX_TOOLWINDOW.0) != 0 {
        return BOOL(1);
    }
    let mut cloaked: u32 = 0;
    if DwmGetWindowAttribute(
        hwnd,
        DWMWA_CLOAKED,
        &mut cloaked as *mut u32 as *mut _,
        std::mem::size_of::<u32>() as u32,
    )
    .is_ok()
        && cloaked != 0
    {
        return BOOL(1);
    }

    let mut title_buf = [0u16; 256];
    let title_len = GetWindowTextW(hwnd, &mut title_buf) as usize;
    if title_len == 0 {
        return BOOL(1);
    }
    let title = String::from_utf16_lossy(&title_buf[..title_len]);

    let mut pid: u32 = 0;
    let _ = GetWindowThreadProcessId(hwnd, Some(&mut pid));
    if pid == 0 || pid == GetCurrentProcessId() {
        return BOOL(1);
    }

    let Ok(handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else {
        return BOOL(1);
    };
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
        return BOOL(1);
    }
    let exe_path = String::from_utf16_lossy(&path_buf[..size as usize]);
    let stem = Path::new(&exe_path)
        .file_stem()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_else(|| title.clone());
    if stem.eq_ignore_ascii_case("TextInputHost")
        || stem.eq_ignore_ascii_case("ApplicationFrameHost")
        || stem.eq_ignore_ascii_case("ShellExperienceHost")
        || stem.eq_ignore_ascii_case("StartMenuExperienceHost")
        || stem.eq_ignore_ascii_case("SearchHost")
    {
        return BOOL(1);
    }

    let list = &mut *(lparam.0 as *mut Vec<RunningWindowInfo>);
    list.push(RunningWindowInfo {
        hwnd,
        pid,
        title,
        exe_path,
        process_stem: stem,
    });
    BOOL(1)
}

pub fn focus_window(hwnd: HWND) {
    unsafe {
        if IsIconic(hwnd).as_bool() {
            let _ = ShowWindow(hwnd, SW_RESTORE);
        }
        let _ = SetForegroundWindow(hwnd);
    }
}

fn normalized_app_stem(path_or_stem: &str) -> String {
    let trimmed = path_or_stem.trim().trim_matches('"');
    let file_part = trimmed
        .rsplit(|c| c == '\\\\' || c == '/')
        .next()
        .unwrap_or(trimmed);
    file_part
        .strip_suffix(".exe")
        .or_else(|| file_part.strip_suffix(".EXE"))
        .unwrap_or(file_part)
        .to_ascii_lowercase()
}

/// Stuurt een nette WM_CLOSE-sluitvraag naar alle open vensters van een applicatie.
pub fn close_app_gracefully(target_exe_or_stem: &str, fallback_hwnd: Option<HWND>) -> usize {
    let expanded = expand_env_vars(target_exe_or_stem);
    let target_stem = normalized_app_stem(&expanded);
    let open = enumerate_all_open_windows();
    let mut closed = 0usize;

    unsafe {
        for w in &open {
            let matches_path =
                !expanded.is_empty() && w.exe_path.eq_ignore_ascii_case(&expanded);
            let matches_stem =
                !target_stem.is_empty() && w.process_stem.eq_ignore_ascii_case(&target_stem);
            if matches_path || matches_stem {
                let _ = PostMessageW(w.hwnd, WM_CLOSE, WPARAM(0), LPARAM(0));
                closed += 1;
            }
        }
        if closed == 0 {
            if let Some(h) = fallback_hwnd {
                if !h.0.is_null() && IsWindow(h).as_bool() {
                    let _ = PostMessageW(h, WM_CLOSE, WPARAM(0), LPARAM(0));
                    closed += 1;
                }
            }
        }
    }
    closed
}

/// Beëindigt alle gekoppelde processen van een applicatie geforceerd, met bescherming voor Windows-systeemprocessen.
pub fn force_quit_app(target_exe_or_stem: &str, fallback_pid: Option<u32>) -> Result<usize, &'static str> {
    let expanded = expand_env_vars(target_exe_or_stem);
    if is_protected_system_process(&expanded) {
        return Err("Systeemproces wordt beschermd tegen geforceerd afsluiten.");
    }
    let target_stem = normalized_app_stem(&expanded);
    let my_pid = unsafe { GetCurrentProcessId() };
    let mut pids: HashSet<u32> = HashSet::new();

    for w in enumerate_all_open_windows() {
        let matches_path = !expanded.is_empty() && w.exe_path.eq_ignore_ascii_case(&expanded);
        let matches_stem =
            !target_stem.is_empty() && w.process_stem.eq_ignore_ascii_case(&target_stem);
        if (matches_path || matches_stem) && w.pid != 0 && w.pid != my_pid {
            pids.insert(w.pid);
        }
    }
    if let Some(pid) = fallback_pid {
        if pid != 0 && pid != my_pid {
            pids.insert(pid);
        }
    }

    let mut terminated = 0usize;
    unsafe {
        for pid in pids {
            // Dubbele veiligheidscontrole op de werkelijke image-naam van deze PID
            if let Ok(q_handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) {
                let mut path_buf = [0u16; 1024];
                let mut size = path_buf.len() as u32;
                let got_name = QueryFullProcessImageNameW(
                    q_handle,
                    PROCESS_NAME_WIN32,
                    PWSTR(path_buf.as_mut_ptr()),
                    &mut size,
                )
                .is_ok();
                let _ = CloseHandle(q_handle);
                if got_name && size > 0 {
                    let img = String::from_utf16_lossy(&path_buf[..size as usize]);
                    if is_protected_system_process(&img) {
                        continue;
                    }
                }
            }

            if let Ok(term_handle) = OpenProcess(PROCESS_TERMINATE, false, pid) {
                if TerminateProcess(term_handle, 1).is_ok() {
                    terminated += 1;
                }
                let _ = CloseHandle(term_handle);
            }
        }
    }
    Ok(terminated)
}

pub fn scan_installed_apps() -> Vec<AppCandidate> {
    let mut out = Vec::new();
    let mut seen = HashSet::new();

    // Ingebouwde Windows-systeemapps
    let builtins: &[(&str, &str)] = &[
        ("Verkenner", "%SystemRoot%\\\\explorer.exe"),
        ("Taakbeheer", "%SystemRoot%\\\\System32\\\\Taskmgr.exe"),
        ("Opdrachtprompt", "%SystemRoot%\\\\System32\\\\cmd.exe"),
        ("PowerShell", "%SystemRoot%\\\\System32\\\\WindowsPowerShell\\\\v1.0\\\\powershell.exe"),
        ("Kladblok", "%SystemRoot%\\\\System32\\\\notepad.exe"),
        ("Rekenmachine", "%SystemRoot%\\\\System32\\\\calc.exe"),
        ("Paint", "%SystemRoot%\\\\System32\\\\mspaint.exe"),
        ("Configuratiescherm", "%SystemRoot%\\\\System32\\\\control.exe"),
        ("Register-editor", "%SystemRoot%\\\\regedit.exe"),
    ];
    for (name, raw_path) in builtins {
        let expanded = expand_env_vars(raw_path);
        let key = expanded.to_ascii_lowercase();
        if seen.insert(key.clone()) {
            out.push(AppCandidate {
                key,
                display_name: (*name).to_string(),
                target_path: expanded,
                source_label: "Windows".to_string(),
                is_system: true,
            });
        }
    }

    let roots = [
        expand_env_vars("%ProgramData%\\\\Microsoft\\\\Windows\\\\Start Menu\\\\Programs"),
        expand_env_vars("%AppData%\\\\Microsoft\\\\Windows\\\\Start Menu\\\\Programs"),
    ];

    for root in &roots {
        collect_shortcuts_recursive(Path::new(root), 0, &mut seen, &mut out);
    }

    out.sort_by(|a, b| {
        a.display_name
            .to_ascii_lowercase()
            .cmp(&b.display_name.to_ascii_lowercase())
    });
    out
}

fn collect_shortcuts_recursive(
    dir: &Path,
    depth: usize,
    seen: &mut HashSet<String>,
    out: &mut Vec<AppCandidate>,
) {
    if depth > 3 || out.len() >= 260 {
        return;
    }
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path: PathBuf = entry.path();
        if path.is_dir() {
            collect_shortcuts_recursive(&path, depth + 1, seen, out);
            continue;
        }
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();
        if ext != "lnk" && ext != "exe" {
            continue;
        }
        let stem = path
            .file_stem()
            .map(|s| s.to_string_lossy().into_owned())
            .unwrap_or_default();
        let lower_name = stem.to_ascii_lowercase();
        if stem.is_empty()
            || lower_name.contains("uninstall")
            || lower_name.contains("verwijderen")
            || lower_name.contains("readme")
            || lower_name.contains("help")
        {
            continue;
        }
        let target_str = path.to_string_lossy().into_owned();
        let key = lower_name.clone();
        if seen.insert(key.clone()) {
            let is_sys = is_system_app_path(&target_str, "Startmenu");
            out.push(AppCandidate {
                key,
                display_name: stem,
                target_path: target_str,
                source_label: "Startmenu".to_string(),
                is_system: is_sys,
            });
        }
    }
}

pub fn browse_executable_file(owner: HWND) -> Option<String> {
    let mut file_buf = vec![0u16; 1024];
    let filter: Vec<u16> = "Applicaties (*.exe;*.lnk)\\0*.exe;*.lnk\\0Alle bestanden (*.*)\\0*.*\\0\\0"
        .encode_utf16()
        .collect();
    let title = to_wide("Kies een applicatie (.exe of .lnk) voor MacDock");

    let mut ofn = OPENFILENAMEW {
        lStructSize: std::mem::size_of::<OPENFILENAMEW>() as u32,
        hwndOwner: owner,
        lpstrFilter: PCWSTR(filter.as_ptr()),
        lpstrFile: PWSTR(file_buf.as_mut_ptr()),
        nMaxFile: file_buf.len() as u32,
        lpstrTitle: PCWSTR(title.as_ptr()),
        Flags: OFN_FILEMUSTEXIST | OFN_PATHMUSTEXIST | OFN_NODEREFERENCELINKS,
        ..Default::default()
    };

    let ok = unsafe { GetOpenFileNameW(&mut ofn).as_bool() };
    if !ok {
        return None;
    }
    let len = file_buf.iter().position(|&c| c == 0).unwrap_or(0);
    if len == 0 {
        return None;
    }
    Some(String::from_utf16_lossy(&file_buf[..len]))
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
  ];
}
