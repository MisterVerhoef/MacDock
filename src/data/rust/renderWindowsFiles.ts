import type { RustProjectFile } from '../rustTemplates';

export function buildRustRenderWindowsFiles(): RustProjectFile[] {
  return [
    {
      path: 'src/render/d2d_settings.rs',
      language: 'rust',
      summary: 'macOS Tahoe Liquid Glass Instellingen-venster (Direct2D + Windows 11 Acrylic) met 5 tabs (incl. Updates), 6 presets, sliders, toggles, tint-swatches en live mini-Dock preview',
      content: `use crate::render::glass::{
    draw_gradient_tile, draw_mini_dock_preview, draw_slider_bar, draw_tahoe_window_surface,
    draw_text_line, draw_toggle_switch, make_text_format, pt, rect_contains, rect_f, rgba,
    D2dSurface,
};
use crate::settings::{resolve_tint_rgb, DockPlacement, DockSettings};
use crate::state::{
    available_update_info, check_for_updates_async, current_settings, on_settings_window_closed,
    open_app_picker_window, open_update_window, update_settings, update_status_snapshot,
    WM_APP_SETTINGS_CHANGED,
};
use crate::win32::backdrop::{apply_window_backdrop, BackdropMode};
use crate::win32::monitors::{enumerate_monitors, MonitorDescriptor};
use crate::win32::taskbar::restore_all_taskbars_safe;
use windows::core::{w, Result};
use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, RECT, WPARAM};
use windows::Win32::Graphics::Direct2D::Common::D2D_RECT_F;
use windows::Win32::Graphics::Direct2D::{
    D2D1_ANTIALIAS_MODE_PER_PRIMITIVE, D2D1_ELLIPSE, D2D1_ROUNDED_RECT,
};
use windows::Win32::Graphics::DirectWrite::{
    IDWriteTextFormat, DWRITE_TEXT_ALIGNMENT_CENTER, DWRITE_TEXT_ALIGNMENT_LEADING,
    DWRITE_TEXT_ALIGNMENT_TRAILING,
};
use windows::Win32::Graphics::Gdi::ValidateRect;
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::Input::KeyboardAndMouse::{ReleaseCapture, SetCapture, VK_ESCAPE};
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DestroyWindow, GetWindowLongPtrW, GetWindowRect, IsWindow,
    LoadCursorW, RegisterClassExW, SetCursor, SetForegroundWindow, SetWindowLongPtrW, ShowWindow,
    CS_HREDRAW, CS_VREDRAW, GWLP_USERDATA, IDC_ARROW, SW_RESTORE, SW_SHOW, WM_CLOSE, WM_DESTROY,
    WM_KEYDOWN, WM_LBUTTONDOWN, WM_LBUTTONUP, WM_MOUSEMOVE, WM_MOUSEWHEEL, WM_NCHITTEST, WM_PAINT,
    WM_SETCURSOR, WNDCLASSEXW, WS_EX_APPWINDOW, WS_EX_NOREDIRECTIONBITMAP, WS_POPUP,
};

const WIN_W_DIP: f32 = 880.0;
const WIN_H_DIP: f32 = 640.0;
const SIDEBAR_W: f32 = 220.0;
const HEADER_H: f32 = 46.0;

#[derive(Clone, Copy, PartialEq, Eq)]
enum SliderKind {
    Opacity,
    IconSize,
    CornerRadius,
    EdgeOffset,
    IconSpacing,
    DockPadding,
    MagBoost,
    AutoHideMs,
}

#[derive(Clone)]
enum HitAction {
    Close,
    SelectTab(usize),
    MovePlacement(DockPlacement),
    OpenAppPicker,
    RestoreTaskbar,
    ApplyPreset(&'static str),
    SetMaterial(&'static str),
    SetDarkMode(bool),
    SetTint(&'static str),
    SetBorderStyle(&'static str),
    SetShadow(&'static str),
    ToggleMagnification,
    ToggleIconBg,
    ToggleRunningInd,
    SetIndicatorStyle(&'static str),
    SetIndicatorColor(&'static str),
    SelectMonitor(String),
    ToggleAllMonitors,
    ToggleAutoHide,
    ToggleHideTaskbar,
    ToggleTopBar,
    ToggleMacStartMenu,
    ToggleDuckShell,
    ToggleStartSearch,
    ToggleRunningSection,
    ToggleRecycleBin,
    ToggleStartWithWindows,
    ToggleCheckUpdates,
    CheckForUpdates,
    OpenUpdateWindow,
    ResetDefaults,
    Slider(SliderKind),
}

struct HitItem {
    rect: D2D_RECT_F,
    action: HitAction,
    scrollable: bool,
}

struct SettingsState {
    hwnd: HWND,
    dpi_scale: f64,
    settings: DockSettings,
    monitors: Vec<MonitorDescriptor>,
    surface: D2dSurface,
    title_fmt: IDWriteTextFormat,
    section_fmt: IDWriteTextFormat,
    body_fmt: IDWriteTextFormat,
    small_fmt: IDWriteTextFormat,
    center_fmt: IDWriteTextFormat,
    right_fmt: IDWriteTextFormat,
    active_tab: usize,
    scroll_y: f32,
    max_scroll: f32,
    hits: Vec<HitItem>,
    dragging_slider: Option<(SliderKind, D2D_RECT_F)>,
    close_rect: D2D_RECT_F,
}

pub struct TahoeSettingsWindow {
    hwnd: HWND,
}

impl TahoeSettingsWindow {
    pub fn create(settings: DockSettings) -> Result<Self> {
        unsafe {
            let hinstance = GetModuleHandleW(None)?;
            let class_name = w!("MacDockRustTahoeSettingsWindow");
            let arrow = LoadCursorW(None, IDC_ARROW).unwrap_or_default();

            let wc = WNDCLASSEXW {
                cbSize: std::mem::size_of::<WNDCLASSEXW>() as u32,
                style: CS_HREDRAW | CS_VREDRAW,
                lpfnWndProc: Some(settings_wnd_proc),
                hInstance: hinstance.into(),
                hCursor: arrow,
                lpszClassName: class_name,
                ..Default::default()
            };
            let _ = RegisterClassExW(&wc);

            let monitors = enumerate_monitors();
            let primary = monitors
                .iter()
                .find(|m| m.is_primary)
                .or_else(|| monitors.first());
            let dpi_scale = primary
                .map(|m| (m.dpi_scale_percent as f64 / 100.0).max(1.0))
                .unwrap_or(1.0);
            let w_px = (WIN_W_DIP as f64 * dpi_scale).round() as i32;
            let h_px = (WIN_H_DIP as f64 * dpi_scale).round() as i32;
            let (pos_x, pos_y) = if let Some(m) = primary {
                (
                    m.work_area.left + (m.work_area.width - w_px) / 2,
                    m.work_area.top + (m.work_area.height - h_px) / 2,
                )
            } else {
                (160, 90)
            };

            let hwnd = CreateWindowExW(
                WS_EX_APPWINDOW | WS_EX_NOREDIRECTIONBITMAP,
                class_name,
                w!("MacDock Instellingen"),
                WS_POPUP,
                pos_x,
                pos_y,
                w_px,
                h_px,
                None,
                None,
                hinstance,
                None,
            )?;

            let surface = D2dSurface::create(hwnd, w_px as u32, h_px as u32, dpi_scale)?;
            let title_fmt =
                make_text_format(&surface.dwrite, 16.0, 2, DWRITE_TEXT_ALIGNMENT_LEADING)?;
            let section_fmt =
                make_text_format(&surface.dwrite, 13.0, 2, DWRITE_TEXT_ALIGNMENT_LEADING)?;
            let body_fmt =
                make_text_format(&surface.dwrite, 12.5, 1, DWRITE_TEXT_ALIGNMENT_LEADING)?;
            let small_fmt =
                make_text_format(&surface.dwrite, 11.2, 0, DWRITE_TEXT_ALIGNMENT_LEADING)?;
            let center_fmt =
                make_text_format(&surface.dwrite, 12.0, 1, DWRITE_TEXT_ALIGNMENT_CENTER)?;
            let right_fmt =
                make_text_format(&surface.dwrite, 12.0, 1, DWRITE_TEXT_ALIGNMENT_TRAILING)?;

            let mut st = Box::new(SettingsState {
                hwnd,
                dpi_scale,
                settings,
                monitors,
                surface,
                title_fmt,
                section_fmt,
                body_fmt,
                small_fmt,
                center_fmt,
                right_fmt,
                active_tab: 0,
                scroll_y: 0.0,
                max_scroll: 0.0,
                hits: Vec::new(),
                dragging_slider: None,
                close_rect: rect_f(WIN_W_DIP - 42.0, 10.0, WIN_W_DIP - 14.0, 36.0),
            });

            st.apply_backdrop();
            st.render();

            let raw = Box::into_raw(st);
            SetWindowLongPtrW(hwnd, GWLP_USERDATA, raw as isize);

            let _ = ShowWindow(hwnd, SW_SHOW);
            let _ = SetForegroundWindow(hwnd);

            Ok(Self { hwnd })
        }
    }

    pub fn hwnd(&self) -> HWND {
        self.hwnd
    }

    pub fn focus(hwnd: HWND) {
        unsafe {
            if !hwnd.0.is_null() && IsWindow(hwnd).as_bool() {
                let _ = ShowWindow(hwnd, SW_RESTORE);
                let _ = SetForegroundWindow(hwnd);
            }
        }
    }
}

impl Drop for TahoeSettingsWindow {
    fn drop(&mut self) {
        unsafe {
            if !self.hwnd.0.is_null() && IsWindow(self.hwnd).as_bool() {
                let _ = DestroyWindow(self.hwnd);
            }
        }
    }
}

impl SettingsState {
    unsafe fn apply_backdrop(&self) {
        let tint = resolve_tint_rgb(
            &self.settings.dock_tint,
            &self.settings.custom_tint_hex,
            self.settings.dark_mode,
        );
        apply_window_backdrop(
            self.hwnd,
            BackdropMode::NativeRoundNoBlur,
            &self.settings.glass_material,
            self.settings.dark_mode,
            true,
            tint,
        );
    }

    fn slider_norm(&self, kind: SliderKind) -> f32 {
        match kind {
            SliderKind::Opacity => ((self.settings.opacity - 0.45) / (1.0 - 0.45)) as f32,
            SliderKind::IconSize => ((self.settings.icon_size - 36.0) / (84.0 - 36.0)) as f32,
            SliderKind::CornerRadius => (self.settings.corner_radius / 32.0) as f32,
            SliderKind::EdgeOffset => (self.settings.edge_offset / 32.0) as f32,
            SliderKind::IconSpacing => ((self.settings.icon_spacing - 2.0) / (18.0 - 2.0)) as f32,
            SliderKind::DockPadding => ((self.settings.dock_padding - 4.0) / (18.0 - 4.0)) as f32,
            SliderKind::MagBoost => (self.settings.magnification_boost / 0.65) as f32,
            SliderKind::AutoHideMs => {
                ((self.settings.auto_hide_duration_ms - 120) as f32) / (700.0 - 120.0)
            }
        }
        .clamp(0.0, 1.0)
    }

    fn apply_slider_value(&mut self, kind: SliderKind, norm: f32) {
        let t = norm.clamp(0.0, 1.0) as f64;
        update_settings(|s| match kind {
            SliderKind::Opacity => s.opacity = ((0.45 + t * 0.55) * 100.0).round() / 100.0,
            SliderKind::IconSize => s.icon_size = (36.0 + t * 48.0).round(),
            SliderKind::CornerRadius => s.corner_radius = (t * 32.0).round(),
            SliderKind::EdgeOffset => s.edge_offset = (t * 32.0).round(),
            SliderKind::IconSpacing => s.icon_spacing = (2.0 + t * 16.0).round(),
            SliderKind::DockPadding => s.dock_padding = (4.0 + t * 14.0).round(),
            SliderKind::MagBoost => s.magnification_boost = ((t * 0.65) * 100.0).round() / 100.0,
            SliderKind::AutoHideMs => {
                s.auto_hide_duration_ms = ((120.0 + t * 580.0) / 10.0).round() as i32 * 10
            }
        });
    }

    unsafe fn render(&mut self) {
        self.hits.clear();
        let ctx_owned = self.surface.d2d_context.clone();
        let ctx = &ctx_owned;
        let dark = self.settings.dark_mode;
        let fg = if dark {
            rgba(0.96, 0.98, 1.0, 0.96)
        } else {
            rgba(0.08, 0.12, 0.18, 0.95)
        };
        let muted = if dark {
            rgba(0.76, 0.84, 0.94, 0.78)
        } else {
            rgba(0.24, 0.30, 0.40, 0.80)
        };
        let card_bg = if dark {
            rgba(1.0, 1.0, 1.0, 0.075)
        } else {
            rgba(1.0, 1.0, 1.0, 0.44)
        };
        let card_rim = if dark {
            rgba(1.0, 1.0, 1.0, 0.16)
        } else {
            rgba(0.10, 0.16, 0.28, 0.12)
        };

        ctx.BeginDraw();
        ctx.Clear(Some(&rgba(0.0, 0.0, 0.0, 0.0)));

        // Hoofd macOS Tahoe Liquid Glass vensteroppervlak (diep saffierglas + Fresnel lichtstraal)
        draw_tahoe_window_surface(ctx, rect_f(0.0, 0.0, WIN_W_DIP, WIN_H_DIP), 16.0, dark, false);

        // Linker zijbalk paneel (subtiele translucente glaslaag)
        let sb_bg = if dark {
            rgba(1.0, 1.0, 1.0, 0.045)
        } else {
            rgba(1.0, 1.0, 1.0, 0.56)
        };
        if let Ok(sb) = ctx.CreateSolidColorBrush(&sb_bg, None) {
            ctx.FillRectangle(&rect_f(0.0, 0.0, SIDEBAR_W, WIN_H_DIP), &sb);
        }
        if let Ok(div) = ctx.CreateSolidColorBrush(&card_rim, None) {
            ctx.DrawLine(pt(SIDEBAR_W, 0.0), pt(SIDEBAR_W, WIN_H_DIP), &div, 1.0, None);
            ctx.DrawLine(pt(SIDEBAR_W, HEADER_H), pt(WIN_W_DIP, HEADER_H), &div, 1.0, None);
        }

        // Zijbalk header: glanzende MacDock-gem badge + titel (zonder decoratieve stoplichtstippen)
        draw_gradient_tile(
            ctx,
            rect_f(18.0, 22.0, 44.0, 48.0),
            7.5,
            rgba(0.22, 0.74, 0.97, 0.98),
            rgba(0.51, 0.55, 0.97, 0.98),
        );
        draw_text_line(
            ctx,
            &self.title_fmt,
            "MacDock",
            rect_f(54.0, 20.0, SIDEBAR_W - 14.0, 44.0),
            fg,
        );
        let subtitle = format!("Tahoe Liquid Glass • v{}", crate::APP_VERSION);
        draw_text_line(
            ctx,
            &self.small_fmt,
            &subtitle,
            rect_f(18.0, 58.0, SIDEBAR_W - 14.0, 76.0),
            muted,
        );

        // 5 Zijbalk-tabs (incl. Updates)
        let has_avail_update = available_update_info().is_some();
        let tabs: [(&str, (f32, f32, f32)); 5] = [
            ("Stijl & Glas", (0.22, 0.72, 0.98)),
            ("Vorm & Iconen", (0.60, 0.42, 0.98)),
            ("Beeldschermen", (0.18, 0.78, 0.58)),
            ("Taakbalk & Apps", (0.96, 0.58, 0.20)),
            ("Updates", (0.06, 0.65, 0.91)),
        ];
        for (idx, (label, col)) in tabs.iter().enumerate() {
            let ty = 104.0 + idx as f32 * 44.0;
            let tr = rect_f(14.0, ty, SIDEBAR_W - 14.0, ty + 36.0);
            let active = self.active_tab == idx;
            if active {
                let bg = if dark {
                    rgba(0.22, 0.66, 0.98, 0.28)
                } else {
                    rgba(0.14, 0.56, 0.94, 0.22)
                };
                if let Ok(b) = ctx.CreateSolidColorBrush(&bg, None) {
                    ctx.FillRoundedRectangle(
                        &D2D1_ROUNDED_RECT {
                            rect: tr,
                            radiusX: 10.0,
                            radiusY: 10.0,
                        },
                        &b,
                    );
                }
                if let Ok(rb) = ctx.CreateSolidColorBrush(&rgba(0.32, 0.76, 1.0, 0.55), None) {
                    ctx.DrawRoundedRectangle(
                        &D2D1_ROUNDED_RECT {
                            rect: tr,
                            radiusX: 10.0,
                            radiusY: 10.0,
                        },
                        &rb,
                        1.0,
                        None,
                    );
                }
            }
            if let Ok(cb) = ctx.CreateSolidColorBrush(&rgba(col.0, col.1, col.2, 0.95), None) {
                ctx.FillRoundedRectangle(
                    &D2D1_ROUNDED_RECT {
                        rect: rect_f(tr.left + 10.0, ty + 10.0, tr.left + 26.0, ty + 26.0),
                        radiusX: 5.0,
                        radiusY: 5.0,
                    },
                    &cb,
                );
            }
            draw_text_line(
                ctx,
                &self.body_fmt,
                label,
                rect_f(tr.left + 36.0, ty, tr.right - 22.0, ty + 36.0),
                if active { fg } else { muted },
            );
            if idx == 4 && has_avail_update {
                if let Ok(dot) = ctx.CreateSolidColorBrush(&rgba(0.22, 0.78, 1.0, 0.98), None) {
                    ctx.FillEllipse(
                        &D2D1_ELLIPSE {
                            point: pt(tr.right - 14.0, ty + 18.0),
                            radiusX: 4.5,
                            radiusY: 4.5,
                        },
                        &dot,
                    );
                }
            }
            self.hits.push(HitItem {
                rect: tr,
                action: HitAction::SelectTab(idx),
                scrollable: false,
            });
        }

        // Zijbalk onderkant: snelle Dock-positie switcher (2x2: Boven/Onder/Links/Rechts) + acties
        draw_text_line(
            ctx,
            &self.small_fmt,
            "DOCK-POSITIE",
            rect_f(18.0, 412.0, SIDEBAR_W - 14.0, 430.0),
            muted,
        );
        let placements = [
            ("Boven", DockPlacement::Top),
            ("Onder", DockPlacement::Bottom),
            ("Links", DockPlacement::Left),
            ("Rechts", DockPlacement::Right),
        ];
        let seg_w = (SIDEBAR_W - 28.0 - 6.0) / 2.0;
        for (i, (lbl, pl)) in placements.iter().enumerate() {
            let col = (i % 2) as f32;
            let row = (i / 2) as f32;
            let sx = 14.0 + col * (seg_w + 6.0);
            let sy = 434.0 + row * 34.0;
            let sr = rect_f(sx, sy, sx + seg_w, sy + 28.0);
            let selected = self.settings.placement == *pl;
            self.draw_chip(ctx, sr, lbl, selected, dark, fg, muted);
            self.hits.push(HitItem {
                rect: sr,
                action: HitAction::MovePlacement(*pl),
                scrollable: false,
            });
        }

        let add_btn = rect_f(14.0, 520.0, SIDEBAR_W - 14.0, 554.0);
        self.draw_action_btn(ctx, add_btn, "+ App toevoegen", rgba(0.14, 0.62, 0.94, 0.85));
        self.hits.push(HitItem {
            rect: add_btn,
            action: HitAction::OpenAppPicker,
            scrollable: false,
        });

        let restore_btn = rect_f(14.0, 566.0, SIDEBAR_W - 14.0, 598.0);
        self.draw_chip(
            ctx,
            restore_btn,
            "Taakbalk herstellen",
            false,
            dark,
            fg,
            fg,
        );
        self.hits.push(HitItem {
            rect: restore_btn,
            action: HitAction::RestoreTaskbar,
            scrollable: false,
        });

        // Bovenbalk rechts: tabtitel + sluitknop (×)
        let active_title = tabs[self.active_tab.min(4)].0;
        draw_text_line(
            ctx,
            &self.title_fmt,
            active_title,
            rect_f(SIDEBAR_W + 22.0, 6.0, WIN_W_DIP - 64.0, HEADER_H),
            fg,
        );
        let close_r = self.close_rect;
        if let Ok(cb) = ctx.CreateSolidColorBrush(&card_bg, None) {
            ctx.FillRoundedRectangle(
                &D2D1_ROUNDED_RECT {
                    rect: close_r,
                    radiusX: 8.0,
                    radiusY: 8.0,
                },
                &cb,
            );
        }
        draw_text_line(ctx, &self.center_fmt, "×", close_r, fg);
        self.hits.push(HitItem {
            rect: close_r,
            action: HitAction::Close,
            scrollable: false,
        });

        // Live Mini-Dock Preview Stage bovenaan het rechter paneel
        let preview_rect = rect_f(SIDEBAR_W + 20.0, HEADER_H + 14.0, WIN_W_DIP - 20.0, HEADER_H + 106.0);
        draw_mini_dock_preview(ctx, preview_rect, &self.settings);

        // Scrollbare inhoudsregio onder de preview
        let content_top = preview_rect.bottom + 14.0;
        let content_bottom = WIN_H_DIP - 14.0;
        let content_left = SIDEBAR_W + 20.0;
        let content_right = WIN_W_DIP - 24.0;
        let clip_rect = rect_f(content_left - 2.0, content_top, WIN_W_DIP - 10.0, content_bottom);

        ctx.PushAxisAlignedClip(&clip_rect, D2D1_ANTIALIAS_MODE_PER_PRIMITIVE);

        let mut y = content_top - self.scroll_y;
        let w = content_right - content_left;

        match self.active_tab {
            0 => {
                // TAB 0: STIJL & GLAS
                draw_text_line(ctx, &self.section_fmt, "Visuele Presets (1-klik)", rect_f(content_left, y, content_right, y + 22.0), fg);
                y += 28.0;

                let presets: [(&str, &str, (f32, f32, f32)); 6] = [
                    ("liquid-glass", "Liquid Glass", (0.28, 0.76, 1.0)),
                    ("frosted", "Frosted Glass", (0.72, 0.84, 0.96)),
                    ("floating-pill", "Floating Pill", (0.24, 0.30, 0.44)),
                    ("minimal-flat", "Minimal Flat", (0.42, 0.48, 0.56)),
                    ("studio-matte", "Studio Matte", (0.16, 0.20, 0.28)),
                    ("ocean-liquid", "Ocean Liquid", (0.12, 0.56, 0.92)),
                ];
                let card_w = (w - 20.0) / 3.0;
                for (i, (id, label, sw)) in presets.iter().enumerate() {
                    let col = (i % 3) as f32;
                    let row = (i / 3) as f32;
                    let cx = content_left + col * (card_w + 10.0);
                    let cy = y + row * 50.0;
                    let cr = rect_f(cx, cy, cx + card_w, cy + 42.0);
                    self.draw_card(ctx, cr, card_bg, card_rim);
                    if let Ok(sb) = ctx.CreateSolidColorBrush(&rgba(sw.0, sw.1, sw.2, 0.95), None) {
                        ctx.FillRoundedRectangle(
                            &D2D1_ROUNDED_RECT {
                                rect: rect_f(cx + 10.0, cy + 12.0, cx + 28.0, cy + 30.0),
                                radiusX: 5.0,
                                radiusY: 5.0,
                            },
                            &sb,
                        );
                    }
                    draw_text_line(ctx, &self.body_fmt, label, rect_f(cx + 36.0, cy, cr.right - 8.0, cr.bottom), fg);
                    self.hits.push(HitItem {
                        rect: cr,
                        action: HitAction::ApplyPreset(id),
                        scrollable: true,
                    });
                }
                y += 110.0;

                // Materiaal & Thema
                y = self.draw_segmented_row(
                    ctx,
                    content_left,
                    y,
                    w,
                    "Glasmateriaal",
                    &[
                        ("Liquid Glass", "liquid-glass"),
                        ("Frosted", "frosted"),
                        ("Solid", "solid"),
                    ],
                    &self.settings.glass_material.clone(),
                    |val| HitAction::SetMaterial(val),
                    dark,
                    fg,
                    muted,
                    card_bg,
                    card_rim,
                );
                y = self.draw_bool_segment_row(
                    ctx,
                    content_left,
                    y,
                    w,
                    "Kleurthema",
                    "Donker",
                    "Licht",
                    self.settings.dark_mode,
                    HitAction::SetDarkMode(true),
                    HitAction::SetDarkMode(false),
                    dark,
                    fg,
                    muted,
                    card_bg,
                    card_rim,
                );

                // Tint Swatches
                let tint_card = rect_f(content_left, y, content_right, y + 66.0);
                self.draw_card(ctx, tint_card, card_bg, card_rim);
                draw_text_line(ctx, &self.body_fmt, "Glastint", rect_f(content_left + 14.0, y + 6.0, content_right - 14.0, y + 26.0), fg);
                let tints: [(&str, &str, (f32, f32, f32)); 6] = [
                    ("auto", "Auto", (0.52, 0.62, 0.74)),
                    ("obsidian", "Obsidian", (0.08, 0.10, 0.14)),
                    ("ocean", "Ocean", (0.14, 0.50, 0.88)),
                    ("emerald", "Emerald", (0.12, 0.66, 0.48)),
                    ("plum", "Plum", (0.58, 0.28, 0.78)),
                    ("warm", "Warm", (0.82, 0.50, 0.22)),
                ];
                let tw = (w - 28.0 - 5.0 * 6.0) / 6.0;
                for (i, (id, lbl, col)) in tints.iter().enumerate() {
                    let tx = content_left + 14.0 + i as f32 * (tw + 6.0);
                    let tr = rect_f(tx, y + 30.0, tx + tw, y + 58.0);
                    let sel = self.settings.dock_tint.eq_ignore_ascii_case(id);
                    self.draw_chip(ctx, tr, lbl, sel, dark, fg, muted);
                    if let Ok(dot) = ctx.CreateSolidColorBrush(&rgba(col.0, col.1, col.2, 0.95), None) {
                        ctx.FillEllipse(
                            &D2D1_ELLIPSE {
                                point: pt(tx + 9.0, y + 44.0),
                                radiusX: 4.0,
                                radiusY: 4.0,
                            },
                            &dot,
                        );
                    }
                    self.hits.push(HitItem {
                        rect: tr,
                        action: HitAction::SetTint(id),
                        scrollable: true,
                    });
                }
                y += 76.0;

                // Randstijl & Schaduw & Transparantie
                y = self.draw_segmented_row(
                    ctx,
                    content_left,
                    y,
                    w,
                    "Glasrand",
                    &[
                        ("Geen", "none"),
                        ("Subtiel", "subtle"),
                        ("Strak", "crisp"),
                        ("Accent", "accent"),
                    ],
                    &self.settings.border_style.clone(),
                    |val| HitAction::SetBorderStyle(val),
                    dark,
                    fg,
                    muted,
                    card_bg,
                    card_rim,
                );
                y = self.draw_segmented_row(
                    ctx,
                    content_left,
                    y,
                    w,
                    "Schaduw",
                    &[("Geen", "none"), ("Zacht", "soft"), ("Diep", "deep")],
                    &self.settings.shadow_intensity.clone(),
                    |val| HitAction::SetShadow(val),
                    dark,
                    fg,
                    muted,
                    card_bg,
                    card_rim,
                );
                let op_label = format!("{}%", (self.settings.opacity * 100.0).round() as i32);
                y = self.draw_slider_row(
                    ctx,
                    content_left,
                    y,
                    w,
                    "Glasdekking (Opacity)",
                    &op_label,
                    SliderKind::Opacity,
                    dark,
                    fg,
                    muted,
                    card_bg,
                    card_rim,
                );
            }
            1 => {
                // TAB 1: VORM & ICONEN
                let icon_lbl = format!("{} px", self.settings.icon_size.round() as i32);
                y = self.draw_slider_row(ctx, content_left, y, w, "Icoongrootte", &icon_lbl, SliderKind::IconSize, dark, fg, muted, card_bg, card_rim);
                let cr_lbl = format!("{} px", self.settings.corner_radius.round() as i32);
                y = self.draw_slider_row(ctx, content_left, y, w, "Hoekradius (Pill-vorm)", &cr_lbl, SliderKind::CornerRadius, dark, fg, muted, card_bg, card_rim);
                let eo_lbl = format!("{} px", self.settings.edge_offset.round() as i32);
                y = self.draw_slider_row(ctx, content_left, y, w, "Zwevende randmarge", &eo_lbl, SliderKind::EdgeOffset, dark, fg, muted, card_bg, card_rim);
                let sp_lbl = format!("{} px", self.settings.icon_spacing.round() as i32);
                y = self.draw_slider_row(ctx, content_left, y, w, "Ruimte tussen iconen", &sp_lbl, SliderKind::IconSpacing, dark, fg, muted, card_bg, card_rim);
                let pd_lbl = format!("{} px", self.settings.dock_padding.round() as i32);
                y = self.draw_slider_row(ctx, content_left, y, w, "Dock binnenmarge", &pd_lbl, SliderKind::DockPadding, dark, fg, muted, card_bg, card_rim);
                y = self.draw_toggle_row(ctx, content_left, y, w, "Hover-vergroting (Magnification)", self.settings.magnification, HitAction::ToggleMagnification, dark, fg, card_bg, card_rim);
                let mb_lbl = format!("+{}%", (self.settings.magnification_boost * 100.0).round() as i32);
                y = self.draw_slider_row(ctx, content_left, y, w, "Vergrotingssterkte", &mb_lbl, SliderKind::MagBoost, dark, fg, muted, card_bg, card_rim);
                y = self.draw_toggle_row(ctx, content_left, y, w, "Glas-tegel achter iconen", self.settings.show_icon_backgrounds, HitAction::ToggleIconBg, dark, fg, card_bg, card_rim);
                y = self.draw_toggle_row(ctx, content_left, y, w, "Actieve app-indicatoren tonen", self.settings.show_running_indicators, HitAction::ToggleRunningInd, dark, fg, card_bg, card_rim);
                y = self.draw_segmented_row(
                    ctx,
                    content_left,
                    y,
                    w,
                    "Indicator-stijl",
                    &[("Punt", "dot"), ("Pil", "pill"), ("Gloed", "glow")],
                    &self.settings.indicator_style.clone(),
                    |val| HitAction::SetIndicatorStyle(val),
                    dark,
                    fg,
                    muted,
                    card_bg,
                    card_rim,
                );
                y = self.draw_segmented_row(
                    ctx,
                    content_left,
                    y,
                    w,
                    "Indicator-kleur",
                    &[
                        ("Auto", "auto"),
                        ("Sky", "sky"),
                        ("Emerald", "emerald"),
                        ("Amber", "amber"),
                        ("Rose", "rose"),
                    ],
                    &self.settings.indicator_color.clone(),
                    |val| HitAction::SetIndicatorColor(val),
                    dark,
                    fg,
                    muted,
                    card_bg,
                    card_rim,
                );
            }
            2 => {
                // TAB 2: BEELDSCHERMEN & AUTO-HIDE
                draw_text_line(ctx, &self.section_fmt, "Doelbeeldscherm selecteren", rect_f(content_left, y, content_right, y + 22.0), fg);
                y += 28.0;

                let mons = self.monitors.clone();
                for (i, m) in mons.iter().enumerate() {
                    let mr = rect_f(content_left, y, content_right, y + 52.0);
                    let selected = !self.settings.show_on_all_monitors
                        && (self.settings.monitor_device_name.eq_ignore_ascii_case(&m.device_name)
                            || (self.settings.monitor_device_name.eq_ignore_ascii_case("Primary") && m.is_primary));
                    self.draw_card(
                        ctx,
                        mr,
                        if selected {
                            rgba(0.20, 0.64, 0.96, if dark { 0.24 } else { 0.20 })
                        } else {
                            card_bg
                        },
                        if selected {
                            rgba(0.32, 0.76, 1.0, 0.65)
                        } else {
                            card_rim
                        },
                    );
                    let title = if m.is_primary {
                        format!("Beeldscherm {} (Hoofdscherm)", i + 1)
                    } else {
                        format!("Beeldscherm {}", i + 1)
                    };
                    let sub = format!(
                        "{}×{} • {}% DPI • {}",
                        m.bounds.width, m.bounds.height, m.dpi_scale_percent, m.device_name
                    );
                    draw_text_line(ctx, &self.body_fmt, &title, rect_f(content_left + 14.0, y + 6.0, content_right - 14.0, y + 26.0), fg);
                    draw_text_line(ctx, &self.small_fmt, &sub, rect_f(content_left + 14.0, y + 26.0, content_right - 14.0, y + 46.0), muted);
                    self.hits.push(HitItem {
                        rect: mr,
                        action: HitAction::SelectMonitor(m.device_name.clone()),
                        scrollable: true,
                    });
                    y += 60.0;
                }

                y = self.draw_toggle_row(ctx, content_left, y, w, "Dock & bovenbalk op alle monitoren tonen", self.settings.show_on_all_monitors, HitAction::ToggleAllMonitors, dark, fg, card_bg, card_rim);
                y = self.draw_toggle_row(ctx, content_left, y, w, "Automatisch verbergen (Auto-Hide)", self.settings.auto_hide, HitAction::ToggleAutoHide, dark, fg, card_bg, card_rim);
                let ah_lbl = format!("{} ms", self.settings.auto_hide_duration_ms);
                y = self.draw_slider_row(ctx, content_left, y, w, "Auto-Hide animatieduur", &ah_lbl, SliderKind::AutoHideMs, dark, fg, muted, card_bg, card_rim);
            }
            3 => {
                // TAB 3: TAAKBALK & APPS
                y = self.draw_toggle_row(ctx, content_left, y, w, "Windows 11-taakbalk verbergen", self.settings.hide_windows_taskbar, HitAction::ToggleHideTaskbar, dark, fg, card_bg, card_rim);
                y = self.draw_toggle_row(ctx, content_left, y, w, "macOS-bovenbalk tonen (met AppBar)", self.settings.show_top_menu_bar, HitAction::ToggleTopBar, dark, fg, card_bg, card_rim);
                y = self.draw_toggle_row(ctx, content_left, y, w, "Eigen zwevend MacDock Startmenu gebruiken", self.settings.use_mac_dock_start_menu, HitAction::ToggleMacStartMenu, dark, fg, card_bg, card_rim);
                y = self.draw_toggle_row(ctx, content_left, y, w, "Dock wegduiken bij Windows Start/Zoeken", self.settings.duck_dock_for_windows_shell_overlays, HitAction::ToggleDuckShell, dark, fg, card_bg, card_rim);
                y = self.draw_toggle_row(ctx, content_left, y, w, "Start & Zoeken-iconen op het Dock", self.settings.show_start_and_search_on_dock, HitAction::ToggleStartSearch, dark, fg, card_bg, card_rim);
                y = self.draw_toggle_row(ctx, content_left, y, w, "Openstaande apps-sectie op het Dock", self.settings.show_running_apps_section, HitAction::ToggleRunningSection, dark, fg, card_bg, card_rim);
                y = self.draw_toggle_row(ctx, content_left, y, w, "Prullenbak tonen op het Dock", self.settings.show_recycle_bin_on_dock, HitAction::ToggleRecycleBin, dark, fg, card_bg, card_rim);
                y = self.draw_toggle_row(ctx, content_left, y, w, "Automatisch starten met Windows", self.settings.start_with_windows, HitAction::ToggleStartWithWindows, dark, fg, card_bg, card_rim);

                y += 8.0;
                let reset_r = rect_f(content_left, y, content_left + 210.0, y + 36.0);
                self.draw_action_btn(ctx, reset_r, "Standaardwaarden herstellen", rgba(0.84, 0.30, 0.36, 0.84));
                self.hits.push(HitItem {
                    rect: reset_r,
                    action: HitAction::ResetDefaults,
                    scrollable: true,
                });
                y += 46.0;
            }
            _ => {
                // TAB 4: UPDATES & RELEASE-INFORMATIE
                let (last_check, checking, installing, pct, status_msg) = update_status_snapshot();
                let avail = available_update_info();

                let status_card = rect_f(content_left, y, content_right, y + 126.0);
                let accent_bg = if avail.is_some() {
                    rgba(0.06, 0.65, 0.91, if dark { 0.18 } else { 0.14 })
                } else {
                    card_bg
                };
                let accent_rim = if avail.is_some() {
                    rgba(0.32, 0.78, 1.0, 0.58)
                } else {
                    card_rim
                };
                self.draw_card(ctx, status_card, accent_bg, accent_rim);

                let headline = if let Some(ref info) = avail {
                    format!("Nieuwe versie beschikbaar: v{} (huidig: v{})", info.version, crate::APP_VERSION)
                } else {
                    format!("MacDock Rust v{}", crate::APP_VERSION)
                };
                draw_text_line(
                    ctx,
                    &self.section_fmt,
                    &headline,
                    rect_f(content_left + 16.0, y + 12.0, content_right - 16.0, y + 34.0),
                    fg,
                );

                let sub_status = if !status_msg.is_empty() {
                    status_msg.clone()
                } else if checking {
                    "Controleren op nieuwe MacDock-versies via GitHub...".to_string()
                } else if installing {
                    format!("Update installeren ({}%)...", pct)
                } else {
                    "Controleer op nieuwe MacDock-releases met automatische SHA-256 controle.".to_string()
                };
                draw_text_line(
                    ctx,
                    &self.small_fmt,
                    &sub_status,
                    rect_f(content_left + 16.0, y + 38.0, content_right - 16.0, y + 60.0),
                    muted,
                );

                let check_btn = rect_f(content_left + 16.0, y + 74.0, content_left + 220.0, y + 110.0);
                let check_lbl = if checking {
                    "Bezig met controleren..."
                } else {
                    "Controleren op updates"
                };
                self.draw_action_btn(
                    ctx,
                    check_btn,
                    check_lbl,
                    if checking {
                        rgba(0.40, 0.48, 0.58, 0.70)
                    } else {
                        rgba(0.14, 0.60, 0.94, 0.90)
                    },
                );
                if !checking && !installing {
                    self.hits.push(HitItem {
                        rect: check_btn,
                        action: HitAction::CheckForUpdates,
                        scrollable: true,
                    });
                }

                let open_btn = rect_f(content_left + 232.0, y + 74.0, content_left + 448.0, y + 110.0);
                let open_lbl = if let Some(ref info) = avail {
                    format!("Update naar v{} & release info", info.version)
                } else {
                    "Release-informatie openen".to_string()
                };
                self.draw_action_btn(
                    ctx,
                    open_btn,
                    &open_lbl,
                    if avail.is_some() {
                        rgba(0.08, 0.70, 0.56, 0.92)
                    } else if dark {
                        rgba(1.0, 1.0, 1.0, 0.14)
                    } else {
                        rgba(0.12, 0.18, 0.28, 0.18)
                    },
                );
                self.hits.push(HitItem {
                    rect: open_btn,
                    action: HitAction::OpenUpdateWindow,
                    scrollable: true,
                });
                y += 138.0;

                y = self.draw_toggle_row(
                    ctx,
                    content_left,
                    y,
                    w,
                    "Automatisch controleren op updates bij opstarten",
                    self.settings.check_for_updates_on_startup,
                    HitAction::ToggleCheckUpdates,
                    dark,
                    fg,
                    card_bg,
                    card_rim,
                );

                // Release-informatie previewkaart
                let notes_text = last_check
                    .as_ref()
                    .and_then(|r| r.info.as_ref())
                    .map(|i| i.release_notes.clone())
                    .unwrap_or_else(|| {
                        "Klik op 'Controleren op updates' om de nieuwste release-informatie van GitHub op te halen.".to_string()
                    });
                let wrapped = wrap_plain_lines(&notes_text, 74);
                let preview_lines: Vec<String> = wrapped.into_iter().take(12).collect();
                let notes_h = (48.0 + preview_lines.len() as f32 * 19.0).max(96.0);
                let notes_card = rect_f(content_left, y, content_right, y + notes_h);
                self.draw_card(ctx, notes_card, card_bg, card_rim);
                draw_text_line(
                    ctx,
                    &self.section_fmt,
                    "Laatste release-informatie",
                    rect_f(content_left + 16.0, y + 10.0, content_right - 16.0, y + 30.0),
                    fg,
                );
                let mut ly = y + 36.0;
                for line in &preview_lines {
                    draw_text_line(
                        ctx,
                        &self.small_fmt,
                        line,
                        rect_f(content_left + 16.0, ly, content_right - 16.0, ly + 18.0),
                        muted,
                    );
                    ly += 19.0;
                }
                y += notes_h + 12.0;
            }
        }

        ctx.PopAxisAlignedClip();

        let total_content_h = (y + self.scroll_y) - content_top;
        let visible_h = (content_bottom - content_top).max(1.0);
        self.max_scroll = (total_content_h - visible_h).max(0.0);
        self.scroll_y = self.scroll_y.clamp(0.0, self.max_scroll);

        // Dunne pijlloze Tahoe scroll-indicator indien scrollbaar
        if self.max_scroll > 1.0 {
            let ratio = (visible_h / total_content_h).clamp(0.15, 0.9);
            let thumb_h = visible_h * ratio;
            let thumb_y = content_top + (visible_h - thumb_h) * (self.scroll_y / self.max_scroll);
            let thumb_col = if dark {
                rgba(1.0, 1.0, 1.0, 0.28)
            } else {
                rgba(0.10, 0.16, 0.28, 0.26)
            };
            if let Ok(tb) = ctx.CreateSolidColorBrush(&thumb_col, None) {
                ctx.FillRoundedRectangle(
                    &D2D1_ROUNDED_RECT {
                        rect: rect_f(WIN_W_DIP - 14.0, thumb_y, WIN_W_DIP - 9.0, thumb_y + thumb_h),
                        radiusX: 2.5,
                        radiusY: 2.5,
                    },
                    &tb,
                );
            }
        }

        let _ = ctx.EndDraw(None, None);
        self.surface.present();
    }

    unsafe fn draw_card(
        &self,
        ctx: &windows::Win32::Graphics::Direct2D::ID2D1DeviceContext,
        r: D2D_RECT_F,
        bg: windows::Win32::Graphics::Direct2D::Common::D2D1_COLOR_F,
        rim: windows::Win32::Graphics::Direct2D::Common::D2D1_COLOR_F,
    ) {
        let rr = D2D1_ROUNDED_RECT {
            rect: r,
            radiusX: 11.0,
            radiusY: 11.0,
        };
        if let Ok(b) = ctx.CreateSolidColorBrush(&bg, None) {
            ctx.FillRoundedRectangle(&rr, &b);
        }
        if let Ok(rb) = ctx.CreateSolidColorBrush(&rim, None) {
            ctx.DrawRoundedRectangle(&rr, &rb, 1.0, None);
        }
    }

    unsafe fn draw_chip(
        &self,
        ctx: &windows::Win32::Graphics::Direct2D::ID2D1DeviceContext,
        r: D2D_RECT_F,
        label: &str,
        selected: bool,
        dark: bool,
        fg: windows::Win32::Graphics::Direct2D::Common::D2D1_COLOR_F,
        muted: windows::Win32::Graphics::Direct2D::Common::D2D1_COLOR_F,
    ) {
        let bg = if selected {
            rgba(0.18, 0.62, 0.96, 0.88)
        } else if dark {
            rgba(1.0, 1.0, 1.0, 0.10)
        } else {
            rgba(0.12, 0.18, 0.28, 0.10)
        };
        let rr = D2D1_ROUNDED_RECT {
            rect: r,
            radiusX: 8.0,
            radiusY: 8.0,
        };
        if let Ok(b) = ctx.CreateSolidColorBrush(&bg, None) {
            ctx.FillRoundedRectangle(&rr, &b);
        }
        draw_text_line(
            ctx,
            &self.center_fmt,
            label,
            r,
            if selected {
                rgba(1.0, 1.0, 1.0, 0.98)
            } else if dark {
                muted
            } else {
                fg
            },
        );
    }

    unsafe fn draw_action_btn(
        &self,
        ctx: &windows::Win32::Graphics::Direct2D::ID2D1DeviceContext,
        r: D2D_RECT_F,
        label: &str,
        bg: windows::Win32::Graphics::Direct2D::Common::D2D1_COLOR_F,
    ) {
        if let Ok(b) = ctx.CreateSolidColorBrush(&bg, None) {
            ctx.FillRoundedRectangle(
                &D2D1_ROUNDED_RECT {
                    rect: r,
                    radiusX: 9.0,
                    radiusY: 9.0,
                },
                &b,
            );
        }
        draw_text_line(ctx, &self.center_fmt, label, r, rgba(1.0, 1.0, 1.0, 0.98));
    }

    #[allow(clippy::too_many_arguments)]
    unsafe fn draw_toggle_row(
        &mut self,
        ctx: &windows::Win32::Graphics::Direct2D::ID2D1DeviceContext,
        left: f32,
        y: f32,
        w: f32,
        label: &str,
        checked: bool,
        action: HitAction,
        dark: bool,
        fg: windows::Win32::Graphics::Direct2D::Common::D2D1_COLOR_F,
        card_bg: windows::Win32::Graphics::Direct2D::Common::D2D1_COLOR_F,
        card_rim: windows::Win32::Graphics::Direct2D::Common::D2D1_COLOR_F,
    ) -> f32 {
        let r = rect_f(left, y, left + w, y + 44.0);
        self.draw_card(ctx, r, card_bg, card_rim);
        draw_text_line(ctx, &self.body_fmt, label, rect_f(left + 14.0, y, left + w - 74.0, y + 44.0), fg);
        let sw_rect = rect_f(left + w - 58.0, y + 11.0, left + w - 14.0, y + 33.0);
        draw_toggle_switch(ctx, sw_rect, checked, dark);
        self.hits.push(HitItem {
            rect: r,
            action,
            scrollable: true,
        });
        y + 52.0
    }

    #[allow(clippy::too_many_arguments)]
    unsafe fn draw_slider_row(
        &mut self,
        ctx: &windows::Win32::Graphics::Direct2D::ID2D1DeviceContext,
        left: f32,
        y: f32,
        w: f32,
        label: &str,
        value_text: &str,
        kind: SliderKind,
        dark: bool,
        fg: windows::Win32::Graphics::Direct2D::Common::D2D1_COLOR_F,
        muted: windows::Win32::Graphics::Direct2D::Common::D2D1_COLOR_F,
        card_bg: windows::Win32::Graphics::Direct2D::Common::D2D1_COLOR_F,
        card_rim: windows::Win32::Graphics::Direct2D::Common::D2D1_COLOR_F,
    ) -> f32 {
        let r = rect_f(left, y, left + w, y + 58.0);
        self.draw_card(ctx, r, card_bg, card_rim);
        draw_text_line(ctx, &self.body_fmt, label, rect_f(left + 14.0, y + 6.0, left + w - 90.0, y + 26.0), fg);
        draw_text_line(ctx, &self.right_fmt, value_text, rect_f(left + w - 90.0, y + 6.0, left + w - 14.0, y + 26.0), muted);
        let track = rect_f(left + 16.0, y + 30.0, left + w - 16.0, y + 50.0);
        draw_slider_bar(ctx, track, self.slider_norm(kind), dark);
        self.hits.push(HitItem {
            rect: track,
            action: HitAction::Slider(kind),
            scrollable: true,
        });
        y + 66.0
    }

    #[allow(clippy::too_many_arguments)]
    unsafe fn draw_segmented_row<F>(
        &mut self,
        ctx: &windows::Win32::Graphics::Direct2D::ID2D1DeviceContext,
        left: f32,
        y: f32,
        w: f32,
        label: &str,
        options: &[(&str, &'static str)],
        current: &str,
        make_action: F,
        dark: bool,
        fg: windows::Win32::Graphics::Direct2D::Common::D2D1_COLOR_F,
        muted: windows::Win32::Graphics::Direct2D::Common::D2D1_COLOR_F,
        card_bg: windows::Win32::Graphics::Direct2D::Common::D2D1_COLOR_F,
        card_rim: windows::Win32::Graphics::Direct2D::Common::D2D1_COLOR_F,
    ) -> f32
    where
        F: Fn(&'static str) -> HitAction,
    {
        let r = rect_f(left, y, left + w, y + 48.0);
        self.draw_card(ctx, r, card_bg, card_rim);
        draw_text_line(ctx, &self.body_fmt, label, rect_f(left + 14.0, y, left + 180.0, y + 48.0), fg);
        let area_left = left + 186.0;
        let area_w = (w - 200.0).max(160.0);
        let gap = 5.0;
        let btn_w = (area_w - gap * (options.len().saturating_sub(1) as f32)) / (options.len().max(1) as f32);
        for (i, (lbl, val)) in options.iter().enumerate() {
            let bx = area_left + i as f32 * (btn_w + gap);
            let br = rect_f(bx, y + 9.0, bx + btn_w, y + 39.0);
            let sel = current.eq_ignore_ascii_case(val);
            self.draw_chip(ctx, br, lbl, sel, dark, fg, muted);
            self.hits.push(HitItem {
                rect: br,
                action: make_action(val),
                scrollable: true,
            });
        }
        y + 56.0
    }

    #[allow(clippy::too_many_arguments)]
    unsafe fn draw_bool_segment_row(
        &mut self,
        ctx: &windows::Win32::Graphics::Direct2D::ID2D1DeviceContext,
        left: f32,
        y: f32,
        w: f32,
        label: &str,
        opt_a: &str,
        opt_b: &str,
        is_a: bool,
        act_a: HitAction,
        act_b: HitAction,
        dark: bool,
        fg: windows::Win32::Graphics::Direct2D::Common::D2D1_COLOR_F,
        muted: windows::Win32::Graphics::Direct2D::Common::D2D1_COLOR_F,
        card_bg: windows::Win32::Graphics::Direct2D::Common::D2D1_COLOR_F,
        card_rim: windows::Win32::Graphics::Direct2D::Common::D2D1_COLOR_F,
    ) -> f32 {
        let r = rect_f(left, y, left + w, y + 48.0);
        self.draw_card(ctx, r, card_bg, card_rim);
        draw_text_line(ctx, &self.body_fmt, label, rect_f(left + 14.0, y, left + 180.0, y + 48.0), fg);
        let area_left = left + 186.0;
        let btn_w = ((w - 200.0) - 6.0) * 0.5;
        let ra = rect_f(area_left, y + 9.0, area_left + btn_w, y + 39.0);
        let rb = rect_f(area_left + btn_w + 6.0, y + 9.0, area_left + btn_w * 2.0 + 6.0, y + 39.0);
        self.draw_chip(ctx, ra, opt_a, is_a, dark, fg, muted);
        self.draw_chip(ctx, rb, opt_b, !is_a, dark, fg, muted);
        self.hits.push(HitItem { rect: ra, action: act_a, scrollable: true });
        self.hits.push(HitItem { rect: rb, action: act_b, scrollable: true });
        y + 56.0
    }

    unsafe fn handle_click_down(&mut self, x: f32, y: f32) {
        let content_top = HEADER_H + 120.0;
        let hits_snapshot: Vec<(D2D_RECT_F, HitAction, bool)> = self
            .hits
            .iter()
            .map(|h| (h.rect, h.action.clone(), h.scrollable))
            .collect();

        for (r, action, scrollable) in hits_snapshot {
            if scrollable && (y < content_top || y > WIN_H_DIP - 14.0) {
                continue;
            }
            if !rect_contains(r, x, y) {
                continue;
            }
            match action {
                HitAction::Close => {
                    let _ = DestroyWindow(self.hwnd);
                }
                HitAction::SelectTab(tab) => {
                    self.active_tab = tab;
                    self.scroll_y = 0.0;
                    self.render();
                }
                HitAction::MovePlacement(pl) => {
                    update_settings(|s| s.move_with_floating_margin(pl));
                }
                HitAction::OpenAppPicker => open_app_picker_window(),
                HitAction::RestoreTaskbar => {
                    restore_all_taskbars_safe();
                    update_settings(|s| s.hide_windows_taskbar = false);
                }
                HitAction::ApplyPreset(id) => {
                    update_settings(|s| s.apply_style_preset(id));
                }
                HitAction::SetMaterial(m) => {
                    update_settings(|s| s.glass_material = m.to_string());
                }
                HitAction::SetDarkMode(d) => {
                    update_settings(|s| s.dark_mode = d);
                }
                HitAction::SetTint(t) => {
                    update_settings(|s| s.dock_tint = t.to_string());
                }
                HitAction::SetBorderStyle(b) => {
                    update_settings(|s| s.border_style = b.to_string());
                }
                HitAction::SetShadow(sh) => {
                    update_settings(|s| s.shadow_intensity = sh.to_string());
                }
                HitAction::ToggleMagnification => {
                    update_settings(|s| s.magnification = !s.magnification);
                }
                HitAction::ToggleIconBg => {
                    update_settings(|s| s.show_icon_backgrounds = !s.show_icon_backgrounds);
                }
                HitAction::ToggleRunningInd => {
                    update_settings(|s| s.show_running_indicators = !s.show_running_indicators);
                }
                HitAction::SetIndicatorStyle(st) => {
                    update_settings(|s| s.indicator_style = st.to_string());
                }
                HitAction::SetIndicatorColor(c) => {
                    update_settings(|s| s.indicator_color = c.to_string());
                }
                HitAction::SelectMonitor(dev) => {
                    update_settings(|s| {
                        s.show_on_all_monitors = false;
                        s.monitor_device_name = dev;
                    });
                }
                HitAction::ToggleAllMonitors => {
                    update_settings(|s| s.show_on_all_monitors = !s.show_on_all_monitors);
                }
                HitAction::ToggleAutoHide => {
                    update_settings(|s| s.auto_hide = !s.auto_hide);
                }
                HitAction::ToggleHideTaskbar => {
                    update_settings(|s| s.hide_windows_taskbar = !s.hide_windows_taskbar);
                }
                HitAction::ToggleTopBar => {
                    update_settings(|s| s.show_top_menu_bar = !s.show_top_menu_bar);
                }
                HitAction::ToggleMacStartMenu => {
                    update_settings(|s| s.use_mac_dock_start_menu = !s.use_mac_dock_start_menu);
                }
                HitAction::ToggleDuckShell => {
                    update_settings(|s| {
                        s.duck_dock_for_windows_shell_overlays =
                            !s.duck_dock_for_windows_shell_overlays
                    });
                }
                HitAction::ToggleStartSearch => {
                    update_settings(|s| {
                        s.show_start_and_search_on_dock = !s.show_start_and_search_on_dock
                    });
                }
                HitAction::ToggleRunningSection => {
                    update_settings(|s| {
                        s.show_running_apps_section = !s.show_running_apps_section
                    });
                }
                HitAction::ToggleRecycleBin => {
                    update_settings(|s| s.show_recycle_bin_on_dock = !s.show_recycle_bin_on_dock);
                }
                HitAction::ToggleStartWithWindows => {
                    update_settings(|s| s.start_with_windows = !s.start_with_windows);
                }
                HitAction::ToggleCheckUpdates => {
                    update_settings(|s| {
                        s.check_for_updates_on_startup = !s.check_for_updates_on_startup;
                    });
                }
                HitAction::CheckForUpdates => {
                    check_for_updates_async(false);
                }
                HitAction::OpenUpdateWindow => {
                    open_update_window();
                }
                HitAction::ResetDefaults => {
                    update_settings(|s| *s = DockSettings::default().sanitize());
                }
                HitAction::Slider(kind) => {
                    let norm = ((x - r.left) / (r.right - r.left).max(1.0)).clamp(0.0, 1.0);
                    self.dragging_slider = Some((kind, r));
                    let _ = SetCapture(self.hwnd);
                    self.apply_slider_value(kind, norm);
                }
            }
            return;
        }
    }
}

fn wrap_plain_lines(text: &str, max_chars: usize) -> Vec<String> {
    let mut out = Vec::new();
    for raw_line in text.lines() {
        let trimmed = raw_line.trim();
        if trimmed.is_empty() {
            out.push(String::new());
            continue;
        }
        let mut cur = String::new();
        for word in trimmed.split_whitespace() {
            if cur.is_empty() {
                cur.push_str(word);
            } else if cur.chars().count() + 1 + word.chars().count() <= max_chars {
                cur.push(' ');
                cur.push_str(word);
            } else {
                out.push(cur);
                cur = word.to_string();
            }
        }
        if !cur.is_empty() {
            out.push(cur);
        }
    }
    out
}

unsafe extern "system" fn settings_wnd_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    let ptr = GetWindowLongPtrW(hwnd, GWLP_USERDATA) as *mut SettingsState;

    match msg {
        WM_NCHITTEST => {
            if !ptr.is_null() {
                let st = &*ptr;
                let mut rc = RECT::default();
                if GetWindowRect(hwnd, &mut rc).is_ok() {
                    let sx = ((lparam.0 & 0xFFFF) as i16) as i32;
                    let sy = (((lparam.0 >> 16) & 0xFFFF) as i16) as i32;
                    let lx = (sx - rc.left) as f32 / st.dpi_scale as f32;
                    let ly = (sy - rc.top) as f32 / st.dpi_scale as f32;
                    if ly <= HEADER_H && !rect_contains(st.close_rect, lx, ly) {
                        return LRESULT(2); // HTCAPTION (native venster verslepen)
                    }
                }
            }
            LRESULT(1) // HTCLIENT
        }
        WM_SETCURSOR => {
            if let Ok(arrow) = LoadCursorW(None, IDC_ARROW) {
                SetCursor(arrow);
            }
            LRESULT(1)
        }
        WM_PAINT => {
            let _ = ValidateRect(hwnd, None);
            if !ptr.is_null() {
                (*ptr).render();
            }
            LRESULT(0)
        }
        WM_APP_SETTINGS_CHANGED => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                st.settings = current_settings();
                st.apply_backdrop();
                st.render();
            }
            LRESULT(0)
        }
        WM_MOUSEWHEEL => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                let delta = ((wparam.0 >> 16) as i16) as f32;
                st.scroll_y = (st.scroll_y - delta * 0.35).clamp(0.0, st.max_scroll);
                st.render();
            }
            LRESULT(0)
        }
        WM_LBUTTONDOWN => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                let dpi = st.dpi_scale as f32;
                let x = ((lparam.0 & 0xFFFF) as i16) as f32 / dpi;
                let y = (((lparam.0 >> 16) & 0xFFFF) as i16) as f32 / dpi;
                st.handle_click_down(x, y);
            }
            LRESULT(0)
        }
        WM_MOUSEMOVE => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                if let Some((kind, track)) = st.dragging_slider {
                    let dpi = st.dpi_scale as f32;
                    let x = ((lparam.0 & 0xFFFF) as i16) as f32 / dpi;
                    let norm = ((x - track.left) / (track.right - track.left).max(1.0)).clamp(0.0, 1.0);
                    st.apply_slider_value(kind, norm);
                }
            }
            LRESULT(0)
        }
        WM_LBUTTONUP => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                if st.dragging_slider.is_some() {
                    st.dragging_slider = None;
                    let _ = ReleaseCapture();
                }
            }
            LRESULT(0)
        }
        WM_KEYDOWN => {
            if wparam.0 == VK_ESCAPE.0 as usize {
                let _ = DestroyWindow(hwnd);
            }
            LRESULT(0)
        }
        WM_CLOSE => {
            let _ = DestroyWindow(hwnd);
            LRESULT(0)
        }
        WM_DESTROY => {
            if !ptr.is_null() {
                let _ = Box::from_raw(ptr);
                SetWindowLongPtrW(hwnd, GWLP_USERDATA, 0);
            }
            on_settings_window_closed();
            LRESULT(0)
        }
        _ => DefWindowProcW(hwnd, msg, wparam, lparam),
    }
}
`,
    },
    {
      path: 'src/render/d2d_popovers.rs',
      language: 'rust',
      summary: 'Zwevend Tahoe Liquid Glass MacDock Startmenu (5-koloms app-raster met echte iconen & Favorieten+Alle apps), Spotlight (Alt+Space), App-kiezer met I-beam cursor & knipperende caret, Update-dialoog en zwevende Dock-tooltip pill',
      content: `use crate::dock_engine::{
    evaluate_spotlight_expression, score_spotlight_match, StartMenuCategory,
};
use crate::render::glass::{
    draw_fresnel_light_beam, draw_gradient_tile, draw_liquid_glass_panel, draw_soft_drop_shadow,
    draw_tahoe_window_surface, draw_text_line, make_text_format, make_wrapped_text_format,
    measure_text_width, pt, rect_contains, rect_f, rgba, D2dSurface, WM_MOUSELEAVE_CODE,
};
use crate::settings::{resolve_tint_rgb, DockPlacement, DockSettings};
use crate::state::{
    browse_and_pin_app, check_for_updates_async, current_settings, dismiss_update_version,
    on_app_picker_closed, on_spotlight_closed, on_start_menu_closed, on_update_window_closed,
    open_settings_window, pin_app_path, restore_taskbar_emergency, start_in_app_update,
    toggle_hide_taskbar, toggle_start_favorite, update_status_snapshot, WM_APP_SETTINGS_CHANGED,
};
use crate::updater::{is_allowed_github_url, GITHUB_RELEASES_PAGE_URL};
use crate::win32::backdrop::{apply_window_backdrop, BackdropMode};
use crate::win32::monitors::{enumerate_monitors, MonitorDescriptor};
use crate::win32::shell_launch::{
    copy_text_to_clipboard, extract_icon_bitmap, hibernate_computer, launch_target,
    lock_workstation, open_windows_search, open_windows_start, restart_computer, shutdown_computer,
    sleep_computer,
};
use crate::win32::system_services::{
    enumerate_all_open_windows, focus_window, AppCandidate, RunningWindowInfo,
};
use std::collections::{HashMap, HashSet};
use windows::core::{w, Result};
use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, POINT, RECT, WPARAM};
use windows::Win32::Graphics::Direct2D::Common::{D2D1_COLOR_F, D2D_RECT_F};
use windows::Win32::Graphics::Direct2D::{
    ID2D1Bitmap1, D2D1_ANTIALIAS_MODE_PER_PRIMITIVE, D2D1_ELLIPSE, D2D1_INTERPOLATION_MODE_LINEAR,
    D2D1_ROUNDED_RECT,
};
use windows::Win32::Graphics::DirectWrite::{
    IDWriteTextFormat, DWRITE_TEXT_ALIGNMENT_CENTER, DWRITE_TEXT_ALIGNMENT_LEADING,
    DWRITE_TEXT_ALIGNMENT_TRAILING,
};
use windows::Win32::Graphics::Gdi::ValidateRect;
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::Input::KeyboardAndMouse::{
    TrackMouseEvent, TME_LEAVE, TRACKMOUSEEVENT, VK_DOWN, VK_ESCAPE, VK_LEFT, VK_RETURN, VK_RIGHT,
    VK_TAB, VK_UP,
};
use windows::Win32::UI::WindowsAndMessaging::{
    AppendMenuW, CreatePopupMenu, CreateWindowExW, DefWindowProcW, DestroyMenu, DestroyWindow,
    GetCursorPos, GetWindowLongPtrW, GetWindowRect, IsWindow, KillTimer, LoadCursorW, MessageBoxW,
    PostMessageW, RegisterClassExW, SetCursor, SetForegroundWindow, SetTimer, SetWindowLongPtrW,
    SetWindowPos, ShowWindow, TrackPopupMenu, CS_HREDRAW, CS_VREDRAW, GWLP_USERDATA, HWND_TOPMOST,
    IDC_ARROW, IDC_HAND, IDC_IBEAM, IDYES, MB_ICONQUESTION, MB_ICONWARNING, MB_YESNO, MF_SEPARATOR,
    MF_STRING, SWP_NOACTIVATE, SW_HIDE, SW_RESTORE, SW_SHOW, SW_SHOWNOACTIVATE, TPM_BOTTOMALIGN,
    TPM_LEFTALIGN, TPM_RETURNCMD, TPM_RIGHTBUTTON, WM_ACTIVATE, WM_CHAR, WM_CLOSE, WM_DESTROY,
    WM_KEYDOWN, WM_LBUTTONUP, WM_MOUSEMOVE, WM_MOUSEWHEEL, WM_NCHITTEST, WM_PAINT, WM_SETCURSOR,
    WM_TIMER, WNDCLASSEXW, WS_EX_APPWINDOW, WS_EX_NOACTIVATE, WS_EX_NOREDIRECTIONBITMAP,
    WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_POPUP,
};

const TIMER_CARET_BLINK: usize = 901;

// ============================================================================
// 1. ZWEVEND TAHOE LIQUID GLASS STARTMENU (5-Koloms App-raster + Echte Iconen)
// ============================================================================

const SM_PAD_X: f32 = 24.0;
const SM_PAD_TOP: f32 = 18.0;
const SM_PAD_BOTTOM: f32 = 26.0;
const SM_CARD_W: f32 = 640.0;
const SM_CARD_H: f32 = 540.0;
const SM_WIN_W: f32 = SM_CARD_W + SM_PAD_X * 2.0;
const SM_WIN_H: f32 = SM_CARD_H + SM_PAD_TOP + SM_PAD_BOTTOM;
const SM_RADIUS: f32 = 24.0;
const SM_GRID_COLS: usize = 5;
const SM_CELL_H: f32 = 96.0;
const SM_CELL_GAP: f32 = 6.0;
const SM_HEADER_H: f32 = 112.0;
const SM_FOOTER_H: f32 = 54.0;

#[derive(Clone)]
enum StartAction {
    FocusSearch,
    ClearSearch,
    Tab(StartMenuCategory),
    Launch(String),
    ToggleFav(String),
    Pin(String, String),
    OpenWindowsStart,
    LockPc,
    OpenPowerMenu,
}

#[derive(Clone)]
struct StartGridItem {
    app: AppCandidate,
    tile_rect: D2D_RECT_F,
    fav_rect: D2D_RECT_F,
    pin_rect: D2D_RECT_F,
    content_top_rel: f32,
    content_bottom_rel: f32,
    is_fav: bool,
    is_pinned: bool,
}

struct StartMenuState {
    hwnd: HWND,
    dpi_scale: f64,
    settings: DockSettings,
    candidates: Vec<AppCandidate>,
    surface: D2dSurface,
    section_fmt: IDWriteTextFormat,
    body_fmt: IDWriteTextFormat,
    small_fmt: IDWriteTextFormat,
    right_fmt: IDWriteTextFormat,
    center_fmt: IDWriteTextFormat,
    tile_label_fmt: IDWriteTextFormat,
    badge_fmt: IDWriteTextFormat,
    icon_cache: HashMap<String, Option<ID2D1Bitmap1>>,
    category: StartMenuCategory,
    query: String,
    search_focused: bool,
    caret_visible: bool,
    scroll_y: f32,
    max_scroll: f32,
    selected_idx: usize,
    hover_pos: Option<(f32, f32)>,
    tracking_mouse: bool,
    suppress_deactivate_close: bool,
    card_rect: D2D_RECT_F,
    search_rect: D2D_RECT_F,
    search_clear_rect: Option<D2D_RECT_F>,
    list_top: f32,
    list_bottom: f32,
    grid_items: Vec<StartGridItem>,
    hits: Vec<(D2D_RECT_F, StartAction, bool)>,
}

pub struct MacDockStartMenuWindow {
    hwnd: HWND,
}

impl MacDockStartMenuWindow {
    pub fn create(
        settings: DockSettings,
        monitor: MonitorDescriptor,
        candidates: Vec<AppCandidate>,
    ) -> Result<Self> {
        unsafe {
            let hinstance = GetModuleHandleW(None)?;
            let class_name = w!("MacDockRustStartMenuWindow");
            let arrow = LoadCursorW(None, IDC_ARROW).unwrap_or_default();
            let wc = WNDCLASSEXW {
                cbSize: std::mem::size_of::<WNDCLASSEXW>() as u32,
                style: CS_HREDRAW | CS_VREDRAW,
                lpfnWndProc: Some(start_menu_wnd_proc),
                hInstance: hinstance.into(),
                hCursor: arrow,
                lpszClassName: class_name,
                ..Default::default()
            };
            let _ = RegisterClassExW(&wc);

            let dpi_scale = (monitor.dpi_scale_percent as f64 / 100.0).max(1.0);
            let w_px = (SM_WIN_W as f64 * dpi_scale).round() as i32;
            let h_px = (SM_WIN_H as f64 * dpi_scale).round() as i32;
            let card_w_px = (SM_CARD_W as f64 * dpi_scale).round() as i32;
            let card_h_px = (SM_CARD_H as f64 * dpi_scale).round() as i32;
            let pad_x_px = (SM_PAD_X as f64 * dpi_scale).round() as i32;
            let pad_top_px = (SM_PAD_TOP as f64 * dpi_scale).round() as i32;
            let margin = (14.0 * dpi_scale).round() as i32;
            let dock_clearance = ((settings.icon_size
                + settings.dock_padding * 2.0
                + settings.edge_offset
                + 18.0)
                * dpi_scale)
                .round() as i32;

            let (card_x, card_y) = match settings.placement {
                DockPlacement::Bottom => (
                    monitor.work_area.left + (monitor.work_area.width - card_w_px) / 2,
                    (monitor.work_area.top + monitor.work_area.height - card_h_px - dock_clearance)
                        .max(monitor.work_area.top + margin),
                ),
                DockPlacement::Top => (
                    monitor.work_area.left + (monitor.work_area.width - card_w_px) / 2,
                    (monitor.work_area.top + dock_clearance)
                        .min(monitor.work_area.top + monitor.work_area.height - card_h_px - margin),
                ),
                DockPlacement::Left => (
                    monitor.work_area.left + dock_clearance,
                    monitor.work_area.top + (monitor.work_area.height - card_h_px) / 2,
                ),
                DockPlacement::Right => (
                    (monitor.work_area.left + monitor.work_area.width - card_w_px - dock_clearance)
                        .max(monitor.work_area.left + margin),
                    monitor.work_area.top + (monitor.work_area.height - card_h_px) / 2,
                ),
            };
            let x = card_x - pad_x_px;
            let y = card_y - pad_top_px;

            let hwnd = CreateWindowExW(
                WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOREDIRECTIONBITMAP,
                class_name,
                w!("MacDock Startmenu"),
                WS_POPUP,
                x,
                y,
                w_px,
                h_px,
                None,
                None,
                hinstance,
                None,
            )?;

            let surface = D2dSurface::create(hwnd, w_px as u32, h_px as u32, dpi_scale)?;
            let section_fmt =
                make_text_format(&surface.dwrite, 10.5, 2, DWRITE_TEXT_ALIGNMENT_LEADING)?;
            let body_fmt =
                make_text_format(&surface.dwrite, 13.0, 0, DWRITE_TEXT_ALIGNMENT_LEADING)?;
            let small_fmt =
                make_text_format(&surface.dwrite, 11.5, 0, DWRITE_TEXT_ALIGNMENT_LEADING)?;
            let right_fmt =
                make_text_format(&surface.dwrite, 11.2, 1, DWRITE_TEXT_ALIGNMENT_TRAILING)?;
            let center_fmt =
                make_text_format(&surface.dwrite, 12.0, 1, DWRITE_TEXT_ALIGNMENT_CENTER)?;
            let tile_label_fmt =
                make_wrapped_text_format(&surface.dwrite, 11.2, 1, DWRITE_TEXT_ALIGNMENT_CENTER)?;
            let badge_fmt =
                make_text_format(&surface.dwrite, 11.0, 2, DWRITE_TEXT_ALIGNMENT_CENTER)?;

            let card_rect = rect_f(
                SM_PAD_X,
                SM_PAD_TOP,
                SM_PAD_X + SM_CARD_W,
                SM_PAD_TOP + SM_CARD_H,
            );
            let search_rect = rect_f(
                card_rect.left + 20.0,
                card_rect.top + 18.0,
                card_rect.right - 20.0,
                card_rect.top + 58.0,
            );
            let list_top = card_rect.top + SM_HEADER_H;
            let list_bottom = card_rect.bottom - SM_FOOTER_H;

            let mut st = Box::new(StartMenuState {
                hwnd,
                dpi_scale,
                settings,
                candidates,
                surface,
                section_fmt,
                body_fmt,
                small_fmt,
                right_fmt,
                center_fmt,
                tile_label_fmt,
                badge_fmt,
                icon_cache: HashMap::new(),
                category: StartMenuCategory::All,
                query: String::new(),
                search_focused: true,
                caret_visible: true,
                scroll_y: 0.0,
                max_scroll: 0.0,
                selected_idx: 0,
                hover_pos: None,
                tracking_mouse: false,
                suppress_deactivate_close: false,
                card_rect,
                search_rect,
                search_clear_rect: None,
                list_top,
                list_bottom,
                grid_items: Vec::new(),
                hits: Vec::new(),
            });

            st.apply_backdrop();
            st.render();

            let raw = Box::into_raw(st);
            SetWindowLongPtrW(hwnd, GWLP_USERDATA, raw as isize);

            let _ = SetTimer(hwnd, TIMER_CARET_BLINK, 530, None);
            let _ = ShowWindow(hwnd, SW_SHOW);
            let _ = SetForegroundWindow(hwnd);
            Ok(Self { hwnd })
        }
    }

    pub fn hwnd(&self) -> HWND {
        self.hwnd
    }
}

impl Drop for MacDockStartMenuWindow {
    fn drop(&mut self) {
        unsafe {
            if !self.hwnd.0.is_null() && IsWindow(self.hwnd).as_bool() {
                let _ = DestroyWindow(self.hwnd);
            }
        }
    }
}

impl StartMenuState {
    unsafe fn apply_backdrop(&self) {
        let tint = resolve_tint_rgb(
            &self.settings.dock_tint,
            &self.settings.custom_tint_hex,
            self.settings.dark_mode,
        );
        // Zuiver transparante premultiplied DirectComposition: geen zwarte DWM-hoeken, zachte slagschaduw en echt Tahoe Liquid Glass!
        apply_window_backdrop(
            self.hwnd,
            BackdropMode::ClearTransparent,
            &self.settings.glass_material,
            self.settings.dark_mode,
            false,
            tint,
        );
    }

    fn is_favorite(&self, key: &str) -> bool {
        self.settings
            .start_menu_favorite_keys
            .iter()
            .any(|k| k.eq_ignore_ascii_case(key))
    }

    fn is_pinned(&self, target_path: &str) -> bool {
        self.settings
            .pinned_items
            .iter()
            .any(|p| p.target_path.eq_ignore_ascii_case(target_path))
    }

    /// Bouwt de weergavesecties op: bij 'Alles' staan Favorieten bovenaan met direct alle overige apps eronder.
    fn build_sections(&self) -> Vec<(Option<String>, Vec<AppCandidate>)> {
        let q = self.query.trim().to_ascii_lowercase();
        if !q.is_empty() {
            let mut matched: Vec<AppCandidate> = self
                .candidates
                .iter()
                .filter(|c| c.display_name.to_ascii_lowercase().contains(&q))
                .cloned()
                .collect();
            matched.sort_by(|a, b| {
                let sa = score_spotlight_match(&q, &a.display_name);
                let sb = score_spotlight_match(&q, &b.display_name);
                sb.cmp(&sa).then_with(|| {
                    a.display_name
                        .to_ascii_lowercase()
                        .cmp(&b.display_name.to_ascii_lowercase())
                })
            });
            return vec![(Some(format!("ZOEKRESULTATEN ({})", matched.len())), matched)];
        }

        match self.category {
            StartMenuCategory::All => {
                let mut favs = Vec::new();
                let mut rest = Vec::new();
                for c in &self.candidates {
                    if self.is_favorite(&c.key) {
                        favs.push(c.clone());
                    } else {
                        rest.push(c.clone());
                    }
                }
                let mut sections = Vec::new();
                if !favs.is_empty() {
                    sections.push((Some(format!("FAVORIETEN  ·  {}", favs.len())), favs));
                }
                if !rest.is_empty() {
                    sections.push((Some(format!("ALLE APPS  ·  {}", rest.len())), rest));
                }
                sections
            }
            StartMenuCategory::Favorites => {
                let favs: Vec<AppCandidate> = self
                    .candidates
                    .iter()
                    .filter(|c| self.is_favorite(&c.key))
                    .cloned()
                    .collect();
                vec![(None, favs)]
            }
            StartMenuCategory::Installed => {
                let items: Vec<AppCandidate> = self
                    .candidates
                    .iter()
                    .filter(|c| !c.is_system)
                    .cloned()
                    .collect();
                vec![(None, items)]
            }
            StartMenuCategory::System => {
                let items: Vec<AppCandidate> = self
                    .candidates
                    .iter()
                    .filter(|c| c.is_system)
                    .cloned()
                    .collect();
                vec![(None, items)]
            }
        }
    }

    unsafe fn ensure_icon_loaded(&mut self, key: &str, path: &str) {
        if self.icon_cache.contains_key(key) {
            return;
        }
        let bmp = extract_icon_bitmap(&self.surface.d2d_context, path);
        self.icon_cache.insert(key.to_string(), bmp);
    }

    fn reset_caret_blink(&mut self) {
        self.search_focused = true;
        self.caret_visible = true;
        unsafe {
            let _ = SetTimer(self.hwnd, TIMER_CARET_BLINK, 530, None);
        }
    }

    fn ensure_selected_visible(&mut self) {
        let Some(item) = self.grid_items.get(self.selected_idx) else {
            return;
        };
        let visible_h = (self.list_bottom - self.list_top).max(1.0);
        if item.content_top_rel < self.scroll_y {
            self.scroll_y = (item.content_top_rel - 6.0).max(0.0);
        } else if item.content_bottom_rel > self.scroll_y + visible_h {
            self.scroll_y = (item.content_bottom_rel - visible_h + 8.0).clamp(0.0, self.max_scroll);
        }
    }

    unsafe fn render(&mut self) {
        self.hits.clear();
        self.grid_items.clear();
        self.search_clear_rect = None;

        let sections = self.build_sections();
        let total_apps: usize = sections.iter().map(|(_, list)| list.len()).sum();
        if total_apps == 0 {
            self.selected_idx = 0;
        } else if self.selected_idx >= total_apps {
            self.selected_idx = total_apps - 1;
        }

        // Vooraf zichtbare iconen lui laden (alleen apps die nog niet in cache staan)
        let card = self.card_rect;
        let inner_l = card.left + 18.0;
        let inner_r = card.right - 18.0;
        let grid_w = inner_r - inner_l;
        let cell_w = (grid_w - SM_CELL_GAP * (SM_GRID_COLS as f32 - 1.0)) / SM_GRID_COLS as f32;

        // Bereken geometrie van alle secties en cellen
        let mut cursor_rel_y = 6.0f32;
        let mut section_headers: Vec<(f32, String, bool)> = Vec::new();
        for (sec_idx, (title_opt, apps)) in sections.iter().enumerate() {
            if sec_idx > 0 && !apps.is_empty() {
                cursor_rel_y += 8.0;
            }
            if let Some(title) = title_opt {
                if !apps.is_empty() {
                    section_headers.push((cursor_rel_y, title.clone(), sec_idx > 0));
                    cursor_rel_y += 24.0;
                }
            }
            for (i, app) in apps.iter().enumerate() {
                let col = i % SM_GRID_COLS;
                let row = i / SM_GRID_COLS;
                let tile_rel_top = cursor_rel_y + (row as f32) * (SM_CELL_H + SM_CELL_GAP);
                let tile_rel_bot = tile_rel_top + SM_CELL_H;
                let screen_top = self.list_top + tile_rel_top - self.scroll_y;
                let screen_bot = screen_top + SM_CELL_H;
                let tile_l = inner_l + (col as f32) * (cell_w + SM_CELL_GAP);
                let tile_r = tile_l + cell_w;
                let tile_rect = rect_f(tile_l, screen_top, tile_r, screen_bot);
                let fav_rect = rect_f(tile_r - 26.0, screen_top + 4.0, tile_r - 4.0, screen_top + 24.0);
                let pin_rect = rect_f(tile_l + 4.0, screen_top + 4.0, tile_l + 24.0, screen_top + 24.0);
                let is_fav = self.is_favorite(&app.key);
                let is_pinned = self.is_pinned(&app.target_path);

                if screen_bot >= self.list_top - 48.0 && screen_top <= self.list_bottom + 48.0 {
                    let icon_key = app.target_path.to_ascii_lowercase();
                    self.ensure_icon_loaded(&icon_key, &app.target_path);
                }

                self.grid_items.push(StartGridItem {
                    app: app.clone(),
                    tile_rect,
                    fav_rect,
                    pin_rect,
                    content_top_rel: tile_rel_top,
                    content_bottom_rel: tile_rel_bot,
                    is_fav,
                    is_pinned,
                });
            }
            if !apps.is_empty() {
                let rows = (apps.len() + SM_GRID_COLS - 1) / SM_GRID_COLS;
                cursor_rel_y += (rows as f32) * (SM_CELL_H + SM_CELL_GAP) + 4.0;
            }
        }

        let visible_h = (self.list_bottom - self.list_top).max(1.0);
        self.max_scroll = (cursor_rel_y - visible_h).max(0.0);
        self.scroll_y = self.scroll_y.clamp(0.0, self.max_scroll);

        let ctx_owned = self.surface.d2d_context.clone();
        let ctx = &ctx_owned;
        let dark = self.settings.dark_mode;
        let is_liquid = self
            .settings
            .glass_material
            .eq_ignore_ascii_case("liquid-glass");
        let fg = if dark {
            rgba(0.96, 0.98, 1.0, 0.96)
        } else {
            rgba(0.07, 0.11, 0.18, 0.96)
        };
        let muted = if dark {
            rgba(0.76, 0.84, 0.94, 0.72)
        } else {
            rgba(0.26, 0.33, 0.44, 0.76)
        };
        let accent = if dark {
            rgba(0.22, 0.74, 0.98, 0.96)
        } else {
            rgba(0.02, 0.52, 0.82, 0.96)
        };

        ctx.BeginDraw();
        ctx.Clear(Some(&rgba(0.0, 0.0, 0.0, 0.0)));

        // 1. Zachte multi-laagse slagschaduw + transparante Tahoe Liquid Glass ondergrond (zonder zwarte hoeken!)
        draw_soft_drop_shadow(ctx, card, SM_RADIUS, is_liquid, "deep");
        let (tr, tg, tb) = resolve_tint_rgb(
            &self.settings.dock_tint,
            &self.settings.custom_tint_hex,
            dark,
        );
        let base_col = if dark {
            rgba(
                (12.0 / 255.0) * 0.74 + tr * 0.26,
                (18.0 / 255.0) * 0.74 + tg * 0.26,
                (32.0 / 255.0) * 0.74 + tb * 0.26,
                if is_liquid { 0.74 } else { 0.86 },
            )
        } else {
            rgba(
                (244.0 / 255.0) * 0.78 + tr * 0.22,
                (248.0 / 255.0) * 0.78 + tg * 0.22,
                (254.0 / 255.0) * 0.78 + tb * 0.22,
                if is_liquid { 0.80 } else { 0.90 },
            )
        };
        if let Ok(bg_b) = ctx.CreateSolidColorBrush(&base_col, None) {
            ctx.FillRoundedRectangle(
                &D2D1_ROUNDED_RECT {
                    rect: card,
                    radiusX: SM_RADIUS,
                    radiusY: SM_RADIUS,
                },
                &bg_b,
            );
        }
        draw_liquid_glass_panel(ctx, card, SM_RADIUS, &self.settings, 0.86, false);

        // 2. Zoekbalk met focusring, loep-icoon, knipperende DirectWrite caret en wis-knop
        let search_r = self.search_rect;
        let search_hovered = self
            .hover_pos
            .map(|(hx, hy)| rect_contains(search_r, hx, hy))
            .unwrap_or(false);
        let search_bg = if dark {
            rgba(1.0, 1.0, 1.0, if self.search_focused { 0.13 } else if search_hovered { 0.11 } else { 0.085 })
        } else {
            rgba(1.0, 1.0, 1.0, if self.search_focused { 0.76 } else { 0.60 })
        };
        let search_rim = if self.search_focused {
            rgba(0.22, 0.74, 0.98, if dark { 0.78 } else { 0.85 })
        } else if dark {
            rgba(1.0, 1.0, 1.0, 0.18)
        } else {
            rgba(0.10, 0.16, 0.28, 0.16)
        };
        let search_rr = D2D1_ROUNDED_RECT {
            rect: search_r,
            radiusX: 12.0,
            radiusY: 12.0,
        };
        if let Ok(sb) = ctx.CreateSolidColorBrush(&search_bg, None) {
            ctx.FillRoundedRectangle(&search_rr, &sb);
        }
        if let Ok(sr) = ctx.CreateSolidColorBrush(&search_rim, None) {
            ctx.DrawRoundedRectangle(
                &search_rr,
                &sr,
                if self.search_focused { 1.35 } else { 1.0 },
                None,
            );
        }

        // Vector loep-icoon links in de zoekbalk
        let lx = search_r.left + 19.0;
        let ly = (search_r.top + search_r.bottom) * 0.5;
        let icon_col = if self.search_focused { accent } else { muted };
        if let Ok(lb) = ctx.CreateSolidColorBrush(&icon_col, None) {
            ctx.DrawEllipse(
                &D2D1_ELLIPSE {
                    point: pt(lx - 1.5, ly - 1.5),
                    radiusX: 5.0,
                    radiusY: 5.0,
                },
                &lb,
                1.6,
                None,
            );
            ctx.DrawLine(pt(lx + 2.2, ly + 2.2), pt(lx + 6.0, ly + 6.0), &lb, 1.8, None);
        }

        let text_left = search_r.left + 36.0;
        let text_right = if self.query.is_empty() {
            search_r.right - 16.0
        } else {
            search_r.right - 40.0
        };
        let text_rect = rect_f(text_left, search_r.top, text_right, search_r.bottom);

        if self.query.is_empty() {
            draw_text_line(
                ctx,
                &self.body_fmt,
                "Zoek apps en programma's...",
                rect_f(text_left + 3.0, search_r.top, text_right, search_r.bottom),
                muted,
            );
        } else {
            draw_text_line(ctx, &self.body_fmt, &self.query, text_rect, fg);

            let clr_r = rect_f(
                search_r.right - 30.0,
                search_r.top + 9.0,
                search_r.right - 8.0,
                search_r.bottom - 9.0,
            );
            let clr_hov = self
                .hover_pos
                .map(|(hx, hy)| rect_contains(clr_r, hx, hy))
                .unwrap_or(false);
            let clr_bg = if dark {
                rgba(1.0, 1.0, 1.0, if clr_hov { 0.24 } else { 0.14 })
            } else {
                rgba(0.10, 0.16, 0.28, if clr_hov { 0.20 } else { 0.11 })
            };
            if let Ok(cb) = ctx.CreateSolidColorBrush(&clr_bg, None) {
                ctx.FillRoundedRectangle(
                    &D2D1_ROUNDED_RECT {
                        rect: clr_r,
                        radiusX: 11.0,
                        radiusY: 11.0,
                    },
                    &cb,
                );
            }
            draw_text_line(ctx, &self.badge_fmt, "×", clr_r, fg);
            self.search_clear_rect = Some(clr_r);
            self.hits.push((clr_r, StartAction::ClearSearch, false));
        }

        // Knipperende verticale invoercaret op exacte DirectWrite-positie
        if self.search_focused && self.caret_visible {
            let measured = measure_text_width(
                &self.surface.dwrite,
                &self.body_fmt,
                &self.query,
                (text_right - text_left).max(1.0),
                search_r.bottom - search_r.top,
            );
            let caret_x = (text_left + measured + 0.5).min(text_right - 2.0);
            if let Ok(cb) = ctx.CreateSolidColorBrush(&accent, None) {
                ctx.FillRoundedRectangle(
                    &D2D1_ROUNDED_RECT {
                        rect: rect_f(caret_x, search_r.top + 9.0, caret_x + 1.8, search_r.bottom - 9.0),
                        radiusX: 0.9,
                        radiusY: 0.9,
                    },
                    &cb,
                );
            }
        }
        self.hits.push((search_r, StartAction::FocusSearch, false));

        // 3. Compact gesegmenteerde filterbalk (Alles | Favorieten | Geïnstalleerd | Systeem) + rustige telling rechts
        let seg_track = rect_f(
            card.left + 20.0,
            card.top + 68.0,
            card.left + 408.0,
            card.top + 98.0,
        );
        let track_bg = if dark {
            rgba(1.0, 1.0, 1.0, 0.065)
        } else {
            rgba(0.08, 0.14, 0.24, 0.075)
        };
        if let Ok(tb) = ctx.CreateSolidColorBrush(&track_bg, None) {
            ctx.FillRoundedRectangle(
                &D2D1_ROUNDED_RECT {
                    rect: seg_track,
                    radiusX: 9.0,
                    radiusY: 9.0,
                },
                &tb,
            );
        }
        let cats = [
            ("Alles", StartMenuCategory::All, 74.0f32),
            ("Favorieten", StartMenuCategory::Favorites, 96.0f32),
            ("Geïnstalleerd", StartMenuCategory::Installed, 118.0f32),
            ("Systeem", StartMenuCategory::System, 88.0f32),
        ];
        let mut tx = seg_track.left + 3.0;
        for (lbl, cat, w) in cats {
            let tr = rect_f(tx, seg_track.top + 3.0, tx + w, seg_track.bottom - 3.0);
            let sel = self.category == cat && self.query.trim().is_empty();
            let hov = self
                .hover_pos
                .map(|(hx, hy)| rect_contains(tr, hx, hy))
                .unwrap_or(false);
            if sel || hov {
                let bg = if sel {
                    rgba(0.10, 0.56, 0.96, 0.92)
                } else if dark {
                    rgba(1.0, 1.0, 1.0, 0.09)
                } else {
                    rgba(0.08, 0.14, 0.24, 0.09)
                };
                if let Ok(b) = ctx.CreateSolidColorBrush(&bg, None) {
                    ctx.FillRoundedRectangle(
                        &D2D1_ROUNDED_RECT {
                            rect: tr,
                            radiusX: 6.5,
                            radiusY: 6.5,
                        },
                        &b,
                    );
                }
            }
            draw_text_line(
                ctx,
                &self.center_fmt,
                lbl,
                tr,
                if sel {
                    rgba(1.0, 1.0, 1.0, 0.99)
                } else if hov {
                    fg
                } else {
                    muted
                },
            );
            self.hits.push((tr, StartAction::Tab(cat), false));
            tx += w + 2.0;
        }

        let count_lbl = if total_apps == 1 {
            "1 app".to_string()
        } else {
            format!("{} apps", total_apps)
        };
        draw_text_line(
            ctx,
            &self.right_fmt,
            &count_lbl,
            rect_f(seg_track.right + 12.0, seg_track.top, card.right - 22.0, seg_track.bottom),
            muted,
        );

        // 4. Scrollbaar 5-koloms Launchpad app-iconenraster
        let clip_rect = rect_f(card.left + 12.0, self.list_top, card.right - 12.0, self.list_bottom);
        ctx.PushAxisAlignedClip(&clip_rect, D2D1_ANTIALIAS_MODE_PER_PRIMITIVE);

        if self.grid_items.is_empty() {
            let empty_msg = if !self.query.trim().is_empty() {
                format!("Geen apps gevonden voor '{}'", self.query.trim())
            } else if self.category == StartMenuCategory::Favorites {
                "Nog geen favorieten. Beweeg over een app bij Alles en klik op ★.".to_string()
            } else {
                "Geen applicaties gevonden.".to_string()
            };
            draw_text_line(
                ctx,
                &self.center_fmt,
                &empty_msg,
                rect_f(inner_l, self.list_top + 90.0, inner_r, self.list_top + 122.0),
                muted,
            );
        } else {
            let sep_col = if dark {
                rgba(1.0, 1.0, 1.0, 0.10)
            } else {
                rgba(0.08, 0.14, 0.24, 0.10)
            };

            // Sectiekoppen (FAVORIETEN · N / ALLE APPS · N)
            for (rel_y, title, with_divider) in &section_headers {
                let sy = self.list_top + *rel_y - self.scroll_y;
                if sy + 24.0 < self.list_top - 8.0 || sy > self.list_bottom + 8.0 {
                    continue;
                }
                if *with_divider {
                    if let Ok(sb) = ctx.CreateSolidColorBrush(&sep_col, None) {
                        ctx.DrawLine(
                            pt(inner_l + 4.0, sy - 4.0),
                            pt(inner_r - 4.0, sy - 4.0),
                            &sb,
                            1.0,
                            None,
                        );
                    }
                }
                draw_text_line(
                    ctx,
                    &self.section_fmt,
                    title,
                    rect_f(inner_l + 4.0, sy, inner_r - 4.0, sy + 20.0),
                    muted,
                );
            }

            // App-tegels
            for (idx, item) in self.grid_items.iter().enumerate() {
                let tr = item.tile_rect;
                if tr.bottom < self.list_top - 12.0 || tr.top > self.list_bottom + 12.0 {
                    continue;
                }

                let is_hovered = self
                    .hover_pos
                    .map(|(hx, hy)| {
                        hy >= self.list_top
                            && hy <= self.list_bottom
                            && rect_contains(tr, hx, hy)
                    })
                    .unwrap_or(false);
                let is_selected = idx == self.selected_idx;

                if is_hovered || is_selected {
                    let tile_bg = if is_hovered {
                        if dark {
                            rgba(1.0, 1.0, 1.0, 0.13)
                        } else {
                            rgba(0.08, 0.14, 0.24, 0.09)
                        }
                    } else if dark {
                        rgba(0.22, 0.72, 0.98, 0.14)
                    } else {
                        rgba(0.04, 0.52, 0.88, 0.11)
                    };
                    let tile_rim = if is_selected && !is_hovered {
                        rgba(0.32, 0.78, 1.0, 0.45)
                    } else if dark {
                        rgba(1.0, 1.0, 1.0, 0.22)
                    } else {
                        rgba(0.08, 0.14, 0.24, 0.14)
                    };
                    let rr = D2D1_ROUNDED_RECT {
                        rect: tr,
                        radiusX: 14.0,
                        radiusY: 14.0,
                    };
                    if let Ok(tb) = ctx.CreateSolidColorBrush(&tile_bg, None) {
                        ctx.FillRoundedRectangle(&rr, &tb);
                    }
                    if let Ok(rb) = ctx.CreateSolidColorBrush(&tile_rim, None) {
                        ctx.DrawRoundedRectangle(&rr, &rb, 1.0, None);
                    }
                }

                // Echt Windows app-icoon (44×44) of Tahoe monogram-tegel als fallback
                let icon_sz = 44.0f32;
                let icon_l = (tr.left + tr.right - icon_sz) * 0.5;
                let icon_t = tr.top + 11.0;
                let icon_r = rect_f(icon_l, icon_t, icon_l + icon_sz, icon_t + icon_sz);

                let icon_key = item.app.target_path.to_ascii_lowercase();
                if let Some(Some(bmp)) = self.icon_cache.get(&icon_key) {
                    ctx.DrawBitmap(
                        bmp,
                        Some(&icon_r),
                        1.0,
                        D2D1_INTERPOLATION_MODE_LINEAR,
                        None,
                        None,
                    );
                } else {
                    let initial = item
                        .app
                        .display_name
                        .chars()
                        .next()
                        .unwrap_or('A')
                        .to_uppercase()
                        .to_string();
                    let hue = (item.app.display_name.bytes().fold(0u32, |a, b| a.wrapping_add(b as u32)) % 4) as usize;
                    let (c0, c1) = match hue {
                        0 => (rgba(0.20, 0.68, 0.96, 0.95), rgba(0.14, 0.40, 0.84, 0.95)),
                        1 => (rgba(0.46, 0.48, 0.96, 0.95), rgba(0.28, 0.30, 0.78, 0.95)),
                        2 => (rgba(0.14, 0.76, 0.60, 0.95), rgba(0.08, 0.50, 0.48, 0.95)),
                        _ => (rgba(0.32, 0.44, 0.58, 0.95), rgba(0.18, 0.25, 0.36, 0.95)),
                    };
                    draw_gradient_tile(ctx, icon_r, 11.0, c0, c1);
                    draw_text_line(ctx, &self.center_fmt, &initial, icon_r, rgba(1.0, 1.0, 1.0, 0.98));
                }

                // Gecentreerd 2-regelig app-label onder het icoon
                let lbl_rect = rect_f(tr.left + 5.0, icon_r.bottom + 6.0, tr.right - 5.0, tr.bottom - 4.0);
                draw_text_line(ctx, &self.tile_label_fmt, &item.app.display_name, lbl_rect, fg);

                // Compacte hover-acties: ★ Favoriet (rechtsboven) & +/✓ Dock Pin (linksboven)
                if is_hovered || item.is_fav {
                    let fav_hov = self
                        .hover_pos
                        .map(|(hx, hy)| rect_contains(item.fav_rect, hx, hy))
                        .unwrap_or(false);
                    if is_hovered {
                        let fbg = if dark {
                            rgba(0.06, 0.09, 0.16, if fav_hov { 0.82 } else { 0.52 })
                        } else {
                            rgba(1.0, 1.0, 1.0, if fav_hov { 0.92 } else { 0.72 })
                        };
                        if let Ok(fb) = ctx.CreateSolidColorBrush(&fbg, None) {
                            ctx.FillRoundedRectangle(
                                &D2D1_ROUNDED_RECT {
                                    rect: item.fav_rect,
                                    radiusX: 6.0,
                                    radiusY: 6.0,
                                },
                                &fb,
                            );
                        }
                    }
                    let star_col = if item.is_fav {
                        rgba(0.99, 0.78, 0.18, 0.98)
                    } else {
                        muted
                    };
                    draw_text_line(ctx, &self.badge_fmt, "★", item.fav_rect, star_col);
                }

                if is_hovered {
                    let pin_hov = self
                        .hover_pos
                        .map(|(hx, hy)| rect_contains(item.pin_rect, hx, hy))
                        .unwrap_or(false);
                    let pbg = if item.is_pinned {
                        rgba(0.14, 0.72, 0.56, 0.86)
                    } else if pin_hov {
                        rgba(0.14, 0.62, 0.96, 0.92)
                    } else if dark {
                        rgba(0.06, 0.09, 0.16, 0.56)
                    } else {
                        rgba(1.0, 1.0, 1.0, 0.78)
                    };
                    if let Ok(pb) = ctx.CreateSolidColorBrush(&pbg, None) {
                        ctx.FillRoundedRectangle(
                            &D2D1_ROUNDED_RECT {
                                rect: item.pin_rect,
                                radiusX: 6.0,
                                radiusY: 6.0,
                            },
                            &pb,
                        );
                    }
                    draw_text_line(
                        ctx,
                        &self.badge_fmt,
                        if item.is_pinned { "✓" } else { "+" },
                        item.pin_rect,
                        if item.is_pinned || pin_hov || dark {
                            rgba(1.0, 1.0, 1.0, 0.98)
                        } else {
                            fg
                        },
                    );
                }

                // Hit-zones (kleine knoppen eerst zodat klik op ★/+ geen app start)
                self.hits.push((item.fav_rect, StartAction::ToggleFav(item.app.key.clone()), true));
                if !item.is_pinned {
                    self.hits.push((
                        item.pin_rect,
                        StartAction::Pin(item.app.target_path.clone(), item.app.display_name.clone()),
                        true,
                    ));
                }
                self.hits.push((tr, StartAction::Launch(item.app.target_path.clone()), true));
            }
        }
        ctx.PopAxisAlignedClip();

        // Dunne pijlloze Tahoe scroll-indicator
        if self.max_scroll > 1.0 {
            let ratio = (visible_h / cursor_rel_y.max(visible_h)).clamp(0.14, 0.9);
            let thumb_h = visible_h * ratio;
            let thumb_y = self.list_top + (visible_h - thumb_h) * (self.scroll_y / self.max_scroll);
            let thumb_col = if dark {
                rgba(1.0, 1.0, 1.0, 0.28)
            } else {
                rgba(0.10, 0.16, 0.28, 0.24)
            };
            if let Ok(tb) = ctx.CreateSolidColorBrush(&thumb_col, None) {
                ctx.FillRoundedRectangle(
                    &D2D1_ROUNDED_RECT {
                        rect: rect_f(card.right - 10.0, thumb_y, card.right - 6.0, thumb_y + thumb_h),
                        radiusX: 2.0,
                        radiusY: 2.0,
                    },
                    &tb,
                );
            }
        }

        // 5. Slanke voetbalk met Windows Start, Vergrendelen en Aan/Uit ▾
        let sep_col = if dark {
            rgba(1.0, 1.0, 1.0, 0.12)
        } else {
            rgba(0.08, 0.14, 0.24, 0.12)
        };
        if let Ok(sb) = ctx.CreateSolidColorBrush(&sep_col, None) {
            ctx.FillRectangle(
                &rect_f(card.left + 18.0, self.list_bottom + 2.0, card.right - 18.0, self.list_bottom + 3.0),
                &sb,
            );
        }

        let footer_y0 = card.bottom - 41.0;
        let footer_y1 = card.bottom - 13.0;
        let footer_btns = [
            (
                rect_f(card.left + 20.0, footer_y0, card.left + 142.0, footer_y1),
                "Windows Start",
                false,
                StartAction::OpenWindowsStart,
            ),
            (
                rect_f(card.right - 234.0, footer_y0, card.right - 122.0, footer_y1),
                "Vergrendelen",
                false,
                StartAction::LockPc,
            ),
            (
                rect_f(card.right - 114.0, footer_y0, card.right - 20.0, footer_y1),
                "Aan/Uit ▾",
                true,
                StartAction::OpenPowerMenu,
            ),
        ];
        for (br, label, is_power, action) in footer_btns {
            let hov = self
                .hover_pos
                .map(|(hx, hy)| rect_contains(br, hx, hy))
                .unwrap_or(false);
            let bg = if is_power {
                if dark {
                    rgba(0.98, 0.27, 0.23, if hov { 0.34 } else { 0.20 })
                } else {
                    rgba(0.90, 0.22, 0.24, if hov { 0.24 } else { 0.14 })
                }
            } else if dark {
                rgba(1.0, 1.0, 1.0, if hov { 0.15 } else { 0.08 })
            } else {
                rgba(0.08, 0.14, 0.24, if hov { 0.14 } else { 0.07 })
            };
            if let Ok(b) = ctx.CreateSolidColorBrush(&bg, None) {
                ctx.FillRoundedRectangle(
                    &D2D1_ROUNDED_RECT {
                        rect: br,
                        radiusX: 8.5,
                        radiusY: 8.5,
                    },
                    &b,
                );
            }
            let lbl_col = if is_power {
                if dark {
                    rgba(1.0, 0.72, 0.70, 0.98)
                } else {
                    rgba(0.76, 0.12, 0.18, 0.96)
                }
            } else {
                fg
            };
            draw_text_line(ctx, &self.center_fmt, label, br, lbl_col);
            self.hits.push((br, action, false));
        }

        let _ = ctx.EndDraw(None, None);
        self.surface.present();
    }

    unsafe fn open_power_menu(&mut self, hwnd: HWND) -> bool {
        self.suppress_deactivate_close = true;
        let mut should_close = false;
        if let Ok(menu) = CreatePopupMenu() {
            let _ = AppendMenuW(menu, MF_STRING, 1, w!("Vergrendelen"));
            let _ = AppendMenuW(menu, MF_STRING, 2, w!("Slaapstand"));
            let _ = AppendMenuW(menu, MF_STRING, 3, w!("Sluimerstand"));
            let _ = AppendMenuW(menu, MF_SEPARATOR, 0, None);
            let _ = AppendMenuW(menu, MF_STRING, 4, w!("Opnieuw opstarten..."));
            let _ = AppendMenuW(menu, MF_STRING, 5, w!("Afsluiten..."));

            let mut pt = POINT::default();
            let _ = GetCursorPos(&mut pt);
            let _ = SetForegroundWindow(hwnd);
            let cmd = TrackPopupMenu(
                menu,
                TPM_LEFTALIGN | TPM_BOTTOMALIGN | TPM_RETURNCMD | TPM_RIGHTBUTTON,
                pt.x,
                pt.y,
                0,
                hwnd,
                None,
            );
            let _ = DestroyMenu(menu);

            match cmd.0 {
                1 => {
                    should_close = true;
                    lock_workstation();
                }
                2 => {
                    should_close = true;
                    sleep_computer();
                }
                3 => {
                    should_close = true;
                    hibernate_computer();
                }
                4 => {
                    let res = MessageBoxW(
                        hwnd,
                        w!("Weet je zeker dat je Windows opnieuw wilt opstarten?"),
                        w!("MacDock - Opnieuw opstarten"),
                        MB_YESNO | MB_ICONQUESTION,
                    );
                    if res == IDYES {
                        should_close = true;
                        restart_computer();
                    }
                }
                5 => {
                    let res = MessageBoxW(
                        hwnd,
                        w!("Weet je zeker dat je de pc wilt afsluiten?"),
                        w!("MacDock - Afsluiten"),
                        MB_YESNO | MB_ICONWARNING,
                    );
                    if res == IDYES {
                        should_close = true;
                        shutdown_computer();
                    }
                }
                _ => {}
            }
        }
        self.suppress_deactivate_close = false;
        should_close
    }
}

unsafe extern "system" fn start_menu_wnd_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    let ptr = GetWindowLongPtrW(hwnd, GWLP_USERDATA) as *mut StartMenuState;
    match msg {
        WM_NCHITTEST => {
            if !ptr.is_null() {
                let st = &*ptr;
                let mut rc = RECT::default();
                if GetWindowRect(hwnd, &mut rc).is_ok() {
                    let sx = ((lparam.0 & 0xFFFF) as i16) as i32;
                    let sy = (((lparam.0 >> 16) & 0xFFFF) as i16) as i32;
                    let dpi = st.dpi_scale as f32;
                    let lx = (sx - rc.left) as f32 / dpi;
                    let ly = (sy - rc.top) as f32 / dpi;
                    if rect_contains(st.card_rect, lx, ly) {
                        return LRESULT(1); // HTCLIENT
                    }
                    return LRESULT(-1); // HTTRANSPARENT buiten slagschaduw
                }
            }
            LRESULT(1)
        }
        WM_SETCURSOR => {
            let mut desired = IDC_ARROW;
            if !ptr.is_null() {
                let st = &*ptr;
                let mut cur = POINT::default();
                let mut rc = RECT::default();
                if GetCursorPos(&mut cur).is_ok() && GetWindowRect(hwnd, &mut rc).is_ok() {
                    let dpi = st.dpi_scale as f32;
                    let lx = (cur.x - rc.left) as f32 / dpi;
                    let ly = (cur.y - rc.top) as f32 / dpi;
                    if st
                        .search_clear_rect
                        .map(|r| rect_contains(r, lx, ly))
                        .unwrap_or(false)
                    {
                        desired = IDC_HAND;
                    } else if rect_contains(st.search_rect, lx, ly) {
                        desired = IDC_IBEAM;
                    } else if st.hits.iter().any(|(r, act, scrollable)| {
                        !matches!(act, StartAction::FocusSearch)
                            && (!*scrollable || (ly >= st.list_top && ly <= st.list_bottom))
                            && rect_contains(*r, lx, ly)
                    }) {
                        desired = IDC_HAND;
                    }
                }
            }
            if let Ok(c) = LoadCursorW(None, desired) {
                SetCursor(c);
            }
            LRESULT(1)
        }
        WM_TIMER => {
            if !ptr.is_null() && wparam.0 == TIMER_CARET_BLINK {
                let st = &mut *ptr;
                if st.search_focused {
                    st.caret_visible = !st.caret_visible;
                    st.render();
                }
            }
            LRESULT(0)
        }
        WM_PAINT => {
            let _ = ValidateRect(hwnd, None);
            if !ptr.is_null() {
                (*ptr).render();
            }
            LRESULT(0)
        }
        WM_APP_SETTINGS_CHANGED => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                st.settings = current_settings();
                st.apply_backdrop();
                st.render();
            }
            LRESULT(0)
        }
        WM_ACTIVATE => {
            let active = (wparam.0 & 0xFFFF) != 0;
            let suppress = !ptr.is_null() && (*ptr).suppress_deactivate_close;
            if !active && !suppress {
                let _ = PostMessageW(hwnd, WM_CLOSE, WPARAM(0), LPARAM(0));
            } else if active && !ptr.is_null() {
                let st = &mut *ptr;
                st.reset_caret_blink();
                st.render();
            }
            LRESULT(0)
        }
        WM_MOUSEMOVE => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                if !st.tracking_mouse {
                    let mut tme = TRACKMOUSEEVENT {
                        cbSize: std::mem::size_of::<TRACKMOUSEEVENT>() as u32,
                        dwFlags: TME_LEAVE,
                        hwndTrack: hwnd,
                        dwHoverTime: 0,
                    };
                    let _ = TrackMouseEvent(&mut tme);
                    st.tracking_mouse = true;
                }
                let dpi = st.dpi_scale as f32;
                let x = ((lparam.0 & 0xFFFF) as i16) as f32 / dpi;
                let y = (((lparam.0 >> 16) & 0xFFFF) as i16) as f32 / dpi;
                st.hover_pos = Some((x, y));
                st.render();
            }
            LRESULT(0)
        }
        WM_MOUSELEAVE_CODE => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                st.tracking_mouse = false;
                if st.hover_pos.is_some() {
                    st.hover_pos = None;
                    st.render();
                }
            }
            LRESULT(0)
        }
        WM_MOUSEWHEEL => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                let delta = ((wparam.0 >> 16) as i16) as f32;
                st.scroll_y = (st.scroll_y - delta * 0.45).clamp(0.0, st.max_scroll);
                st.render();
            }
            LRESULT(0)
        }
        WM_KEYDOWN => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                let vk = wparam.0 as u16;
                if vk == VK_ESCAPE.0 {
                    if !st.query.is_empty() {
                        st.query.clear();
                        st.scroll_y = 0.0;
                        st.selected_idx = 0;
                        st.reset_caret_blink();
                        st.render();
                    } else {
                        let _ = DestroyWindow(hwnd);
                    }
                } else if vk == VK_TAB.0 {
                    st.category = match st.category {
                        StartMenuCategory::All => StartMenuCategory::Favorites,
                        StartMenuCategory::Favorites => StartMenuCategory::Installed,
                        StartMenuCategory::Installed => StartMenuCategory::System,
                        StartMenuCategory::System => StartMenuCategory::All,
                    };
                    st.query.clear();
                    st.scroll_y = 0.0;
                    st.selected_idx = 0;
                    st.render();
                } else if vk == VK_RIGHT.0 {
                    if !st.grid_items.is_empty() && st.selected_idx + 1 < st.grid_items.len() {
                        st.selected_idx += 1;
                        st.ensure_selected_visible();
                        st.render();
                    }
                } else if vk == VK_LEFT.0 {
                    if st.selected_idx > 0 {
                        st.selected_idx -= 1;
                        st.ensure_selected_visible();
                        st.render();
                    }
                } else if vk == VK_DOWN.0 {
                    if !st.grid_items.is_empty() {
                        st.selected_idx =
                            (st.selected_idx + SM_GRID_COLS).min(st.grid_items.len() - 1);
                        st.ensure_selected_visible();
                        st.render();
                    }
                } else if vk == VK_UP.0 {
                    if st.selected_idx >= SM_GRID_COLS {
                        st.selected_idx -= SM_GRID_COLS;
                        st.ensure_selected_visible();
                        st.render();
                    } else if st.selected_idx > 0 {
                        st.selected_idx = 0;
                        st.ensure_selected_visible();
                        st.render();
                    }
                } else if vk == VK_RETURN.0 {
                    if let Some(item) = st.grid_items.get(st.selected_idx).cloned() {
                        launch_target(&item.app.target_path, None, None);
                        let _ = DestroyWindow(hwnd);
                    }
                }
            }
            LRESULT(0)
        }
        WM_CHAR => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                if let Some(ch) = char::from_u32(wparam.0 as u32) {
                    if ch == '\\u{08}' {
                        st.query.pop();
                        st.scroll_y = 0.0;
                        st.selected_idx = 0;
                        st.reset_caret_blink();
                        st.render();
                    } else if ch == '\\u{1b}' || ch == '\\r' || ch == '\\n' || ch == '\\t' {
                        // Afgehandeld in WM_KEYDOWN
                    } else if !ch.is_control() && st.query.len() < 48 {
                        st.query.push(ch);
                        st.scroll_y = 0.0;
                        st.selected_idx = 0;
                        st.reset_caret_blink();
                        st.render();
                    }
                }
            }
            LRESULT(0)
        }
        WM_LBUTTONUP => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                let dpi = st.dpi_scale as f32;
                let x = ((lparam.0 & 0xFFFF) as i16) as f32 / dpi;
                let y = (((lparam.0 >> 16) & 0xFFFF) as i16) as f32 / dpi;
                let hits = st.hits.clone();
                let mut handled = false;
                for (r, action, scrollable) in hits {
                    if scrollable && (y < st.list_top || y > st.list_bottom) {
                        continue;
                    }
                    if rect_contains(r, x, y) {
                        handled = true;
                        match action {
                            StartAction::FocusSearch => {
                                st.reset_caret_blink();
                                st.render();
                            }
                            StartAction::ClearSearch => {
                                st.query.clear();
                                st.scroll_y = 0.0;
                                st.selected_idx = 0;
                                st.reset_caret_blink();
                                st.render();
                            }
                            StartAction::Tab(cat) => {
                                st.category = cat;
                                st.query.clear();
                                st.scroll_y = 0.0;
                                st.selected_idx = 0;
                                st.render();
                            }
                            StartAction::ToggleFav(k) => toggle_start_favorite(&k),
                            StartAction::Pin(path, name) => pin_app_path(&path, Some(&name)),
                            StartAction::Launch(path) => {
                                launch_target(&path, None, None);
                                let _ = DestroyWindow(hwnd);
                            }
                            StartAction::OpenWindowsStart => {
                                let _ = DestroyWindow(hwnd);
                                open_windows_start();
                            }
                            StartAction::LockPc => {
                                let _ = DestroyWindow(hwnd);
                                lock_workstation();
                            }
                            StartAction::OpenPowerMenu => {
                                if st.open_power_menu(hwnd) {
                                    let _ = DestroyWindow(hwnd);
                                }
                            }
                        }
                        break;
                    }
                }
                if !handled && rect_contains(st.card_rect, x, y) {
                    st.search_focused = false;
                    st.render();
                }
            }
            LRESULT(0)
        }
        WM_CLOSE => {
            let _ = DestroyWindow(hwnd);
            LRESULT(0)
        }
        WM_DESTROY => {
            let _ = KillTimer(hwnd, TIMER_CARET_BLINK);
            if !ptr.is_null() {
                let _ = Box::from_raw(ptr);
                SetWindowLongPtrW(hwnd, GWLP_USERDATA, 0);
            }
            on_start_menu_closed();
            LRESULT(0)
        }
        _ => DefWindowProcW(hwnd, msg, wparam, lparam),
    }
}

// ============================================================================
// 2. APP-KIEZER VENSTER (Geïnstalleerde apps + Bladeren naar .exe / .lnk)
// ============================================================================

const AP_W: f32 = 580.0;
const AP_H: f32 = 520.0;

#[derive(Clone)]
enum PickerAction {
    Close,
    FocusSearch,
    Browse,
    Pin(String, String),
}

struct AppPickerState {
    hwnd: HWND,
    dpi_scale: f64,
    settings: DockSettings,
    candidates: Vec<AppCandidate>,
    surface: D2dSurface,
    title_fmt: IDWriteTextFormat,
    body_fmt: IDWriteTextFormat,
    small_fmt: IDWriteTextFormat,
    center_fmt: IDWriteTextFormat,
    query: String,
    search_focused: bool,
    caret_visible: bool,
    scroll_y: f32,
    max_scroll: f32,
    close_rect: D2D_RECT_F,
    search_rect: D2D_RECT_F,
    hits: Vec<(D2D_RECT_F, PickerAction, bool)>,
}

pub struct AppPickerWindow {
    hwnd: HWND,
}

impl AppPickerWindow {
    pub fn create(settings: DockSettings, candidates: Vec<AppCandidate>) -> Result<Self> {
        unsafe {
            let hinstance = GetModuleHandleW(None)?;
            let class_name = w!("MacDockRustAppPickerWindow");
            let arrow = LoadCursorW(None, IDC_ARROW).unwrap_or_default();
            let wc = WNDCLASSEXW {
                cbSize: std::mem::size_of::<WNDCLASSEXW>() as u32,
                style: CS_HREDRAW | CS_VREDRAW,
                lpfnWndProc: Some(app_picker_wnd_proc),
                hInstance: hinstance.into(),
                hCursor: arrow,
                lpszClassName: class_name,
                ..Default::default()
            };
            let _ = RegisterClassExW(&wc);

            let monitors = enumerate_monitors();
            let primary = monitors.iter().find(|m| m.is_primary).or_else(|| monitors.first());
            let dpi_scale = primary
                .map(|m| (m.dpi_scale_percent as f64 / 100.0).max(1.0))
                .unwrap_or(1.0);
            let w_px = (AP_W as f64 * dpi_scale).round() as i32;
            let h_px = (AP_H as f64 * dpi_scale).round() as i32;
            let (x, y) = if let Some(m) = primary {
                (
                    m.work_area.left + (m.work_area.width - w_px) / 2,
                    m.work_area.top + (m.work_area.height - h_px) / 2,
                )
            } else {
                (220, 120)
            };

            let hwnd = CreateWindowExW(
                WS_EX_APPWINDOW | WS_EX_NOREDIRECTIONBITMAP,
                class_name,
                w!("App toevoegen aan MacDock"),
                WS_POPUP,
                x,
                y,
                w_px,
                h_px,
                None,
                None,
                hinstance,
                None,
            )?;

            let surface = D2dSurface::create(hwnd, w_px as u32, h_px as u32, dpi_scale)?;
            let title_fmt =
                make_text_format(&surface.dwrite, 15.5, 2, DWRITE_TEXT_ALIGNMENT_LEADING)?;
            let body_fmt =
                make_text_format(&surface.dwrite, 12.5, 1, DWRITE_TEXT_ALIGNMENT_LEADING)?;
            let small_fmt =
                make_text_format(&surface.dwrite, 11.0, 0, DWRITE_TEXT_ALIGNMENT_LEADING)?;
            let center_fmt =
                make_text_format(&surface.dwrite, 12.0, 1, DWRITE_TEXT_ALIGNMENT_CENTER)?;

            let mut st = Box::new(AppPickerState {
                hwnd,
                dpi_scale,
                settings,
                candidates,
                surface,
                title_fmt,
                body_fmt,
                small_fmt,
                center_fmt,
                query: String::new(),
                search_focused: true,
                caret_visible: true,
                scroll_y: 0.0,
                max_scroll: 0.0,
                close_rect: rect_f(AP_W - 42.0, 10.0, AP_W - 14.0, 36.0),
                search_rect: rect_f(18.0, 48.0, AP_W - 196.0, 82.0),
                hits: Vec::new(),
            });

            st.apply_backdrop();
            st.render();

            let raw = Box::into_raw(st);
            SetWindowLongPtrW(hwnd, GWLP_USERDATA, raw as isize);

            let _ = SetTimer(hwnd, TIMER_CARET_BLINK, 530, None);
            let _ = ShowWindow(hwnd, SW_SHOW);
            let _ = SetForegroundWindow(hwnd);
            Ok(Self { hwnd })
        }
    }

    pub fn hwnd(&self) -> HWND {
        self.hwnd
    }

    pub fn focus(hwnd: HWND) {
        unsafe {
            if !hwnd.0.is_null() && IsWindow(hwnd).as_bool() {
                let _ = ShowWindow(hwnd, SW_RESTORE);
                let _ = SetForegroundWindow(hwnd);
            }
        }
    }
}

impl Drop for AppPickerWindow {
    fn drop(&mut self) {
        unsafe {
            if !self.hwnd.0.is_null() && IsWindow(self.hwnd).as_bool() {
                let _ = DestroyWindow(self.hwnd);
            }
        }
    }
}

impl AppPickerState {
    unsafe fn apply_backdrop(&self) {
        let tint = resolve_tint_rgb(
            &self.settings.dock_tint,
            &self.settings.custom_tint_hex,
            self.settings.dark_mode,
        );
        apply_window_backdrop(
            self.hwnd,
            BackdropMode::NativeRoundNoBlur,
            &self.settings.glass_material,
            self.settings.dark_mode,
            true,
            tint,
        );
    }

    unsafe fn render(&mut self) {
        self.hits.clear();
        let ctx = &self.surface.d2d_context;
        let dark = self.settings.dark_mode;
        let fg = if dark {
            rgba(0.96, 0.98, 1.0, 0.96)
        } else {
            rgba(0.08, 0.12, 0.18, 0.95)
        };
        let muted = if dark {
            rgba(0.76, 0.84, 0.94, 0.78)
        } else {
            rgba(0.24, 0.30, 0.40, 0.78)
        };

        ctx.BeginDraw();
        ctx.Clear(Some(&rgba(0.0, 0.0, 0.0, 0.0)));
        draw_tahoe_window_surface(ctx, rect_f(0.0, 0.0, AP_W, AP_H), 16.0, dark, false);

        draw_text_line(ctx, &self.title_fmt, "App toevoegen aan Dock", rect_f(20.0, 12.0, AP_W - 60.0, 38.0), fg);
        if let Ok(cb) = ctx.CreateSolidColorBrush(&rgba(1.0, 1.0, 1.0, if dark { 0.12 } else { 0.45 }), None) {
            ctx.FillRoundedRectangle(
                &D2D1_ROUNDED_RECT {
                    rect: self.close_rect,
                    radiusX: 8.0,
                    radiusY: 8.0,
                },
                &cb,
            );
        }
        draw_text_line(ctx, &self.center_fmt, "×", self.close_rect, fg);
        self.hits.push((self.close_rect, PickerAction::Close, false));

        // Zoekbalk + focusring + knipperende DirectWrite caret + Bladeren-knop
        let search_r = self.search_rect;
        let search_rr = D2D1_ROUNDED_RECT {
            rect: search_r,
            radiusX: 10.0,
            radiusY: 10.0,
        };
        if let Ok(sb) = ctx.CreateSolidColorBrush(&rgba(1.0, 1.0, 1.0, if dark { 0.11 } else { 0.64 }), None) {
            ctx.FillRoundedRectangle(&search_rr, &sb);
        }
        let search_rim = if self.search_focused {
            rgba(0.22, 0.74, 0.98, 0.82)
        } else if dark {
            rgba(1.0, 1.0, 1.0, 0.16)
        } else {
            rgba(0.10, 0.16, 0.28, 0.16)
        };
        if let Ok(sr) = ctx.CreateSolidColorBrush(&search_rim, None) {
            ctx.DrawRoundedRectangle(&search_rr, &sr, if self.search_focused { 1.3 } else { 1.0 }, None);
        }
        let text_l = search_r.left + 12.0;
        let text_r = search_r.right - 10.0;
        if self.query.is_empty() {
            draw_text_line(
                ctx,
                &self.body_fmt,
                "Zoek geïnstalleerde app...",
                rect_f(text_l + 3.0, search_r.top, text_r, search_r.bottom),
                muted,
            );
        } else {
            draw_text_line(
                ctx,
                &self.body_fmt,
                &self.query,
                rect_f(text_l, search_r.top, text_r, search_r.bottom),
                fg,
            );
        }
        if self.search_focused && self.caret_visible {
            let w = measure_text_width(
                &self.surface.dwrite,
                &self.body_fmt,
                &self.query,
                (text_r - text_l).max(1.0),
                search_r.bottom - search_r.top,
            );
            let cx = (text_l + w + 0.5).min(text_r - 2.0);
            let caret_col = if dark {
                rgba(0.22, 0.74, 0.98, 0.96)
            } else {
                rgba(0.02, 0.52, 0.82, 0.96)
            };
            if let Ok(cb) = ctx.CreateSolidColorBrush(&caret_col, None) {
                ctx.FillRoundedRectangle(
                    &D2D1_ROUNDED_RECT {
                        rect: rect_f(cx, search_r.top + 7.0, cx + 1.8, search_r.bottom - 7.0),
                        radiusX: 0.9,
                        radiusY: 0.9,
                    },
                    &cb,
                );
            }
        }
        self.hits.push((search_r, PickerAction::FocusSearch, false));

        let browse_r = rect_f(AP_W - 186.0, 48.0, AP_W - 18.0, 82.0);
        if let Ok(bb) = ctx.CreateSolidColorBrush(&rgba(0.16, 0.60, 0.94, 0.88), None) {
            ctx.FillRoundedRectangle(
                &D2D1_ROUNDED_RECT {
                    rect: browse_r,
                    radiusX: 10.0,
                    radiusY: 10.0,
                },
                &bb,
            );
        }
        draw_text_line(ctx, &self.center_fmt, "Bladeren (.exe/.lnk)", browse_r, rgba(1.0, 1.0, 1.0, 0.98));
        self.hits.push((browse_r, PickerAction::Browse, false));

        // Scrollbare lijst
        let list_top = 96.0;
        let list_bottom = AP_H - 16.0;
        ctx.PushAxisAlignedClip(
            &rect_f(14.0, list_top, AP_W - 14.0, list_bottom),
            D2D1_ANTIALIAS_MODE_PER_PRIMITIVE,
        );

        let q = self.query.trim().to_ascii_lowercase();
        let row_bg = if dark {
            rgba(1.0, 1.0, 1.0, 0.07)
        } else {
            rgba(1.0, 1.0, 1.0, 0.44)
        };
        let mut y = list_top - self.scroll_y;
        let items: Vec<AppCandidate> = self
            .candidates
            .iter()
            .filter(|c| q.is_empty() || c.display_name.to_ascii_lowercase().contains(&q))
            .cloned()
            .collect();

        for app in &items {
            let row_r = rect_f(18.0, y, AP_W - 18.0, y + 44.0);
            if row_r.bottom >= list_top - 10.0 && row_r.top <= list_bottom + 10.0 {
                if let Ok(rb) = ctx.CreateSolidColorBrush(&row_bg, None) {
                    ctx.FillRoundedRectangle(
                        &D2D1_ROUNDED_RECT {
                            rect: row_r,
                            radiusX: 9.0,
                            radiusY: 9.0,
                        },
                        &rb,
                    );
                }
                draw_text_line(ctx, &self.body_fmt, &app.display_name, rect_f(30.0, y + 4.0, AP_W - 134.0, y + 24.0), fg);
                draw_text_line(ctx, &self.small_fmt, &app.source_label, rect_f(30.0, y + 23.0, AP_W - 134.0, y + 40.0), muted);

                let already = self
                    .settings
                    .pinned_items
                    .iter()
                    .any(|p| p.target_path.eq_ignore_ascii_case(&app.target_path));
                let btn_r = rect_f(AP_W - 124.0, y + 8.0, AP_W - 26.0, y + 36.0);
                let btn_col = if already {
                    rgba(1.0, 1.0, 1.0, if dark { 0.14 } else { 0.22 })
                } else {
                    rgba(0.14, 0.68, 0.56, 0.90)
                };
                if let Ok(pb) = ctx.CreateSolidColorBrush(&btn_col, None) {
                    ctx.FillRoundedRectangle(
                        &D2D1_ROUNDED_RECT {
                            rect: btn_r,
                            radiusX: 7.0,
                            radiusY: 7.0,
                        },
                        &pb,
                    );
                }
                draw_text_line(
                    ctx,
                    &self.center_fmt,
                    if already { "Vastgezet" } else { "+ Vastpinnen" },
                    btn_r,
                    if already { muted } else { rgba(1.0, 1.0, 1.0, 0.98) },
                );
                if !already {
                    self.hits.push((
                        btn_r,
                        PickerAction::Pin(app.target_path.clone(), app.display_name.clone()),
                        true,
                    ));
                }
            }
            y += 50.0;
        }
        ctx.PopAxisAlignedClip();

        let total_h = (y + self.scroll_y) - list_top;
        self.max_scroll = (total_h - (list_bottom - list_top)).max(0.0);
        self.scroll_y = self.scroll_y.clamp(0.0, self.max_scroll);

        let _ = ctx.EndDraw(None, None);
        self.surface.present();
    }
}

unsafe extern "system" fn app_picker_wnd_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    let ptr = GetWindowLongPtrW(hwnd, GWLP_USERDATA) as *mut AppPickerState;
    match msg {
        WM_NCHITTEST => {
            if !ptr.is_null() {
                let st = &*ptr;
                let mut rc = RECT::default();
                if GetWindowRect(hwnd, &mut rc).is_ok() {
                    let sx = ((lparam.0 & 0xFFFF) as i16) as i32;
                    let sy = (((lparam.0 >> 16) & 0xFFFF) as i16) as i32;
                    let lx = (sx - rc.left) as f32 / st.dpi_scale as f32;
                    let ly = (sy - rc.top) as f32 / st.dpi_scale as f32;
                    if ly <= 42.0 && !rect_contains(st.close_rect, lx, ly) {
                        return LRESULT(2);
                    }
                }
            }
            LRESULT(1)
        }
        WM_SETCURSOR => {
            let mut desired = IDC_ARROW;
            if !ptr.is_null() {
                let st = &*ptr;
                let mut cur = POINT::default();
                let mut rc = RECT::default();
                if GetCursorPos(&mut cur).is_ok() && GetWindowRect(hwnd, &mut rc).is_ok() {
                    let dpi = st.dpi_scale as f32;
                    let lx = (cur.x - rc.left) as f32 / dpi;
                    let ly = (cur.y - rc.top) as f32 / dpi;
                    if rect_contains(st.search_rect, lx, ly) {
                        desired = IDC_IBEAM;
                    } else if st.hits.iter().any(|(r, act, scrollable)| {
                        !matches!(act, PickerAction::FocusSearch)
                            && (!*scrollable || (ly >= 96.0 && ly <= AP_H - 16.0))
                            && rect_contains(*r, lx, ly)
                    }) {
                        desired = IDC_HAND;
                    }
                }
            }
            if let Ok(c) = LoadCursorW(None, desired) {
                SetCursor(c);
            }
            LRESULT(1)
        }
        WM_TIMER => {
            if !ptr.is_null() && wparam.0 == TIMER_CARET_BLINK {
                let st = &mut *ptr;
                if st.search_focused {
                    st.caret_visible = !st.caret_visible;
                    st.render();
                }
            }
            LRESULT(0)
        }
        WM_PAINT => {
            let _ = ValidateRect(hwnd, None);
            if !ptr.is_null() {
                (*ptr).render();
            }
            LRESULT(0)
        }
        WM_APP_SETTINGS_CHANGED => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                st.settings = current_settings();
                st.apply_backdrop();
                st.render();
            }
            LRESULT(0)
        }
        WM_MOUSEWHEEL => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                let delta = ((wparam.0 >> 16) as i16) as f32;
                st.scroll_y = (st.scroll_y - delta * 0.35).clamp(0.0, st.max_scroll);
                st.render();
            }
            LRESULT(0)
        }
        WM_CHAR => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                if let Some(ch) = char::from_u32(wparam.0 as u32) {
                    if ch == '\\u{08}' {
                        st.query.pop();
                        st.scroll_y = 0.0;
                        st.search_focused = true;
                        st.caret_visible = true;
                        let _ = SetTimer(hwnd, TIMER_CARET_BLINK, 530, None);
                        st.render();
                    } else if ch == '\\u{1b}' {
                        let _ = DestroyWindow(hwnd);
                    } else if !ch.is_control() && st.query.len() < 48 {
                        st.query.push(ch);
                        st.scroll_y = 0.0;
                        st.search_focused = true;
                        st.caret_visible = true;
                        let _ = SetTimer(hwnd, TIMER_CARET_BLINK, 530, None);
                        st.render();
                    }
                }
            }
            LRESULT(0)
        }
        WM_KEYDOWN => {
            if wparam.0 == VK_ESCAPE.0 as usize {
                let _ = DestroyWindow(hwnd);
            }
            LRESULT(0)
        }
        WM_LBUTTONUP => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                let dpi = st.dpi_scale as f32;
                let x = ((lparam.0 & 0xFFFF) as i16) as f32 / dpi;
                let y = (((lparam.0 >> 16) & 0xFFFF) as i16) as f32 / dpi;
                let hits = st.hits.clone();
                let mut focused_search = false;
                for (r, action, scrollable) in hits {
                    if scrollable && (y < 96.0 || y > AP_H - 16.0) {
                        continue;
                    }
                    if rect_contains(r, x, y) {
                        match action {
                            PickerAction::Close => {
                                let _ = DestroyWindow(hwnd);
                            }
                            PickerAction::FocusSearch => {
                                focused_search = true;
                                st.search_focused = true;
                                st.caret_visible = true;
                                let _ = SetTimer(hwnd, TIMER_CARET_BLINK, 530, None);
                                st.render();
                            }
                            PickerAction::Browse => browse_and_pin_app(hwnd),
                            PickerAction::Pin(path, name) => pin_app_path(&path, Some(&name)),
                        }
                        break;
                    }
                }
                if !focused_search && !rect_contains(st.search_rect, x, y) && st.search_focused {
                    st.search_focused = false;
                    st.render();
                }
            }
            LRESULT(0)
        }
        WM_CLOSE => {
            let _ = DestroyWindow(hwnd);
            LRESULT(0)
        }
        WM_DESTROY => {
            let _ = KillTimer(hwnd, TIMER_CARET_BLINK);
            if !ptr.is_null() {
                let _ = Box::from_raw(ptr);
                SetWindowLongPtrW(hwnd, GWLP_USERDATA, 0);
            }
            on_app_picker_closed();
            LRESULT(0)
        }
        _ => DefWindowProcW(hwnd, msg, wparam, lparam),
    }
}

// ============================================================================
// 3. ZWEVENDE LIQUID GLASS DOCK TOOLTIP PILL
// ============================================================================

pub struct DockTooltipWindow {
    hwnd: HWND,
    surface: D2dSurface,
    text_fmt: IDWriteTextFormat,
    last_label: String,
}

impl DockTooltipWindow {
    pub fn create(settings: DockSettings) -> Result<Self> {
        unsafe {
            let hinstance = GetModuleHandleW(None)?;
            let class_name = w!("MacDockRustTooltipWindow");
            let wc = WNDCLASSEXW {
                cbSize: std::mem::size_of::<WNDCLASSEXW>() as u32,
                style: CS_HREDRAW | CS_VREDRAW,
                lpfnWndProc: Some(tooltip_wnd_proc),
                hInstance: hinstance.into(),
                lpszClassName: class_name,
                ..Default::default()
            };
            let _ = RegisterClassExW(&wc);

            let hwnd = CreateWindowExW(
                WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_NOREDIRECTIONBITMAP,
                class_name,
                w!("MacDock Tooltip"),
                WS_POPUP,
                -2000,
                -2000,
                160,
                32,
                None,
                None,
                hinstance,
                None,
            )?;

            let surface = D2dSurface::create(hwnd, 160, 32, 1.0)?;
            let text_fmt =
                make_text_format(&surface.dwrite, 12.0, 1, DWRITE_TEXT_ALIGNMENT_CENTER)?;

            let tint = resolve_tint_rgb(&settings.dock_tint, &settings.custom_tint_hex, settings.dark_mode);
            apply_window_backdrop(
                hwnd,
                BackdropMode::ClearTransparent,
                &settings.glass_material,
                settings.dark_mode,
                false,
                tint,
            );

            Ok(Self {
                hwnd,
                surface,
                text_fmt,
                last_label: String::new(),
            })
        }
    }

    pub fn show_at(
        &mut self,
        label: &str,
        center_x_px: i32,
        anchor_y_px: i32,
        above: bool,
        dpi_scale: f64,
        settings: &DockSettings,
    ) {
        let dpi = dpi_scale.max(1.0);
        let est_w_dip = ((label.chars().count() as f64) * 7.2 + 24.0).clamp(64.0, 260.0);
        let h_dip = 28.0;
        let w_px = (est_w_dip * dpi).round() as i32;
        let h_px = (h_dip * dpi).round() as i32;
        let x = center_x_px - w_px / 2;
        let y = if above {
            anchor_y_px - h_px
        } else {
            anchor_y_px - h_px / 2
        };

        unsafe {
            let tint = resolve_tint_rgb(&settings.dock_tint, &settings.custom_tint_hex, settings.dark_mode);
            apply_window_backdrop(
                self.hwnd,
                BackdropMode::ClearTransparent,
                &settings.glass_material,
                settings.dark_mode,
                false,
                tint,
            );
            let _ = self.surface.resize(w_px as u32, h_px as u32, dpi);
            let _ = SetWindowPos(
                self.hwnd,
                HWND_TOPMOST,
                x,
                y,
                w_px,
                h_px,
                SWP_NOACTIVATE,
            );

            let ctx = &self.surface.d2d_context;
            ctx.BeginDraw();
            ctx.Clear(Some(&rgba(0.0, 0.0, 0.0, 0.0)));
            draw_liquid_glass_panel(
                ctx,
                rect_f(0.0, 0.0, est_w_dip as f32, h_dip as f32),
                10.0,
                settings,
                0.96,
                false,
            );
            let fg = if settings.dark_mode {
                rgba(0.96, 0.98, 1.0, 0.96)
            } else {
                rgba(0.08, 0.12, 0.18, 0.95)
            };
            draw_text_line(
                ctx,
                &self.text_fmt,
                label,
                rect_f(6.0, 0.0, est_w_dip as f32 - 6.0, h_dip as f32),
                fg,
            );
            let _ = ctx.EndDraw(None, None);
            self.surface.present();
            let _ = ShowWindow(self.hwnd, SW_SHOWNOACTIVATE);
            self.last_label = label.to_string();
        }
    }

    pub fn hide(&self) {
        unsafe {
            if !self.hwnd.0.is_null() && IsWindow(self.hwnd).as_bool() {
                let _ = ShowWindow(self.hwnd, SW_HIDE);
            }
        }
    }
}

impl Drop for DockTooltipWindow {
    fn drop(&mut self) {
        unsafe {
            if !self.hwnd.0.is_null() && IsWindow(self.hwnd).as_bool() {
                let _ = DestroyWindow(self.hwnd);
            }
        }
    }
}

unsafe extern "system" fn tooltip_wnd_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    match msg {
        WM_PAINT => {
            let _ = ValidateRect(hwnd, None);
            LRESULT(0)
        }
        _ => DefWindowProcW(hwnd, msg, wparam, lparam),
    }
}

// ============================================================================
// 4. MACDOC SPOTLIGHT (Alt+Space: Open Vensters, Apps, Rekenmachine & Acties)
// ============================================================================

const SP_PAD_X: f32 = 22.0;
const SP_PAD_TOP: f32 = 16.0;
const SP_PAD_BOTTOM: f32 = 26.0;
const SP_W: f32 = 660.0;
const SP_H: f32 = 500.0;
const SP_WIN_W: f32 = SP_W + SP_PAD_X * 2.0;
const SP_WIN_H: f32 = SP_H + SP_PAD_TOP + SP_PAD_BOTTOM;

#[derive(Clone)]
enum SpotlightExec {
    CopyCalc(String),
    FocusWindow(isize),
    LaunchApp(String, Option<String>, Option<String>),
    SysHibernate,
    SysSleep,
    SysLock,
    SysSettings,
    SysCheckUpdates,
    SysToggleTaskbar,
    SysRestoreTaskbar,
    SysTrash,
    SysWinSearch,
    SysRestart,
    SysShutdown,
}

#[derive(Clone)]
struct SpotlightItem {
    badge: &'static str,
    badge_color: D2D1_COLOR_F,
    title: String,
    subtitle: String,
    exec: SpotlightExec,
}

struct SpotlightState {
    hwnd: HWND,
    dpi_scale: f64,
    settings: DockSettings,
    candidates: Vec<AppCandidate>,
    open_windows: Vec<RunningWindowInfo>,
    surface: D2dSurface,
    input_fmt: IDWriteTextFormat,
    title_fmt: IDWriteTextFormat,
    sub_fmt: IDWriteTextFormat,
    badge_fmt: IDWriteTextFormat,
    right_fmt: IDWriteTextFormat,
    query: String,
    search_focused: bool,
    caret_visible: bool,
    card_rect: D2D_RECT_F,
    search_rect: D2D_RECT_F,
    results: Vec<SpotlightItem>,
    row_rects: Vec<D2D_RECT_F>,
    selected: usize,
    suppress_deactivate_close: bool,
}

pub struct MacDockSpotlightWindow {
    hwnd: HWND,
}

impl MacDockSpotlightWindow {
    pub fn create(
        settings: DockSettings,
        monitor: MonitorDescriptor,
        candidates: Vec<AppCandidate>,
    ) -> Result<Self> {
        unsafe {
            let hinstance = GetModuleHandleW(None)?;
            let class_name = w!("MacDockRustSpotlightWindow");
            let arrow = LoadCursorW(None, IDC_ARROW).unwrap_or_default();
            let wc = WNDCLASSEXW {
                cbSize: std::mem::size_of::<WNDCLASSEXW>() as u32,
                style: CS_HREDRAW | CS_VREDRAW,
                lpfnWndProc: Some(spotlight_wnd_proc),
                hInstance: hinstance.into(),
                hCursor: arrow,
                lpszClassName: class_name,
                ..Default::default()
            };
            let _ = RegisterClassExW(&wc);

            let dpi_scale = (monitor.dpi_scale_percent as f64 / 100.0).max(1.0);
            let w_px = (SP_WIN_W as f64 * dpi_scale).round() as i32;
            let h_px = (SP_WIN_H as f64 * dpi_scale).round() as i32;
            let card_w_px = (SP_W as f64 * dpi_scale).round() as i32;
            let pad_x_px = (SP_PAD_X as f64 * dpi_scale).round() as i32;
            let pad_top_px = (SP_PAD_TOP as f64 * dpi_scale).round() as i32;
            let x = monitor.work_area.left + (monitor.work_area.width - card_w_px) / 2 - pad_x_px;
            let y = (monitor.work_area.top + (monitor.work_area.height as f64 * 0.16).round() as i32)
                .max(monitor.work_area.top + (38.0 * dpi_scale).round() as i32)
                - pad_top_px;

            let hwnd = CreateWindowExW(
                WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOREDIRECTIONBITMAP,
                class_name,
                w!("MacDock Spotlight"),
                WS_POPUP,
                x,
                y,
                w_px,
                h_px,
                None,
                None,
                hinstance,
                None,
            )?;

            let surface = D2dSurface::create(hwnd, w_px as u32, h_px as u32, dpi_scale)?;
            let input_fmt =
                make_text_format(&surface.dwrite, 16.5, 0, DWRITE_TEXT_ALIGNMENT_LEADING)?;
            let title_fmt =
                make_text_format(&surface.dwrite, 13.0, 2, DWRITE_TEXT_ALIGNMENT_LEADING)?;
            let sub_fmt =
                make_text_format(&surface.dwrite, 11.0, 0, DWRITE_TEXT_ALIGNMENT_LEADING)?;
            let badge_fmt =
                make_text_format(&surface.dwrite, 9.5, 2, DWRITE_TEXT_ALIGNMENT_CENTER)?;
            let right_fmt =
                make_text_format(&surface.dwrite, 11.0, 1, DWRITE_TEXT_ALIGNMENT_TRAILING)?;

            let card_rect = rect_f(SP_PAD_X, SP_PAD_TOP, SP_PAD_X + SP_W, SP_PAD_TOP + SP_H);
            let search_rect = rect_f(
                card_rect.left + 12.0,
                card_rect.top + 8.0,
                card_rect.right - 104.0,
                card_rect.top + 58.0,
            );
            let open_windows = enumerate_all_open_windows();
            let mut st = Box::new(SpotlightState {
                hwnd,
                dpi_scale,
                settings,
                candidates,
                open_windows,
                surface,
                input_fmt,
                title_fmt,
                sub_fmt,
                badge_fmt,
                right_fmt,
                query: String::new(),
                search_focused: true,
                caret_visible: true,
                card_rect,
                search_rect,
                results: Vec::new(),
                row_rects: Vec::new(),
                selected: 0,
                suppress_deactivate_close: false,
            });

            st.apply_backdrop();
            st.rebuild_results();
            st.render();

            let raw = Box::into_raw(st);
            SetWindowLongPtrW(hwnd, GWLP_USERDATA, raw as isize);

            let _ = SetTimer(hwnd, TIMER_CARET_BLINK, 530, None);
            let _ = ShowWindow(hwnd, SW_SHOW);
            let _ = SetForegroundWindow(hwnd);
            Ok(Self { hwnd })
        }
    }
}

impl Drop for MacDockSpotlightWindow {
    fn drop(&mut self) {
        unsafe {
            if !self.hwnd.0.is_null() && IsWindow(self.hwnd).as_bool() {
                let _ = DestroyWindow(self.hwnd);
            }
        }
    }
}

impl SpotlightState {
    unsafe fn apply_backdrop(&self) {
        let tint = resolve_tint_rgb(
            &self.settings.dock_tint,
            &self.settings.custom_tint_hex,
            self.settings.dark_mode,
        );
        apply_window_backdrop(
            self.hwnd,
            BackdropMode::ClearTransparent,
            &self.settings.glass_material,
            self.settings.dark_mode,
            false,
            tint,
        );
    }

    fn rebuild_results(&mut self) {
        self.results.clear();
        let raw = self.query.trim();
        let q = raw.to_ascii_lowercase();

        // 1. Live Inline Rekenmachine
        if let Some(ans) = evaluate_spotlight_expression(raw) {
            self.results.push(SpotlightItem {
                badge: "REKENMACHINE",
                badge_color: rgba(0.22, 0.74, 0.97, 1.0),
                title: format!("= {}", ans),
                subtitle: format!("{}   •   Enter om naar klembord te kopiëren", raw),
                exec: SpotlightExec::CopyCalc(ans),
            });
        }

        // 2. Open Vensters (meerdere vensters van dezelfde app per titel te kiezen)
        let mut win_hits: Vec<(i32, &RunningWindowInfo)> = Vec::new();
        for w in &self.open_windows {
            if q.is_empty() {
                win_hits.push((55, w));
            } else {
                let s = score_spotlight_match(&q, &w.title)
                    .max(score_spotlight_match(&q, &w.process_stem));
                if s > 0 {
                    win_hits.push((s, w));
                }
            }
        }
        win_hits.sort_by(|a, b| b.0.cmp(&a.0));
        let max_wins = if q.is_empty() { 5 } else { 4 };
        for (_, w) in win_hits.into_iter().take(max_wins) {
            self.results.push(SpotlightItem {
                badge: "OPEN VENSTER",
                badge_color: rgba(0.20, 0.83, 0.60, 1.0),
                title: w.title.clone(),
                subtitle: w.process_stem.clone(),
                exec: SpotlightExec::FocusWindow(w.hwnd.0 as isize),
            });
        }

        // 3. Vastgezette & Geïnstalleerde Apps
        let mut seen = HashSet::new();
        let mut app_hits: Vec<(i32, SpotlightItem)> = Vec::new();
        for p in &self.settings.pinned_items {
            let key = p.target_path.to_ascii_lowercase();
            if key.is_empty() || !seen.insert(key) {
                continue;
            }
            let sc = if q.is_empty() {
                35
            } else {
                score_spotlight_match(&q, &p.display_name)
            };
            if sc > 0 {
                app_hits.push((
                    sc + 10,
                    SpotlightItem {
                        badge: "DOCK APP",
                        badge_color: rgba(0.38, 0.65, 0.98, 1.0),
                        title: p.display_name.clone(),
                        subtitle: "Vastgezet in MacDock".to_string(),
                        exec: SpotlightExec::LaunchApp(
                            p.target_path.clone(),
                            p.arguments.clone(),
                            p.working_directory.clone(),
                        ),
                    },
                ));
            }
        }
        if !q.is_empty() {
            for c in &self.candidates {
                let key = c.target_path.to_ascii_lowercase();
                if !key.is_empty() && !seen.insert(key) {
                    continue;
                }
                let sc = score_spotlight_match(&q, &c.display_name);
                if sc > 0 {
                    app_hits.push((
                        sc,
                        SpotlightItem {
                            badge: if c.is_system { "SYSTEEM APP" } else { "APP" },
                            badge_color: rgba(0.51, 0.55, 0.97, 1.0),
                            title: c.display_name.clone(),
                            subtitle: c.source_label.clone(),
                            exec: SpotlightExec::LaunchApp(c.target_path.clone(), None, None),
                        },
                    ));
                }
            }
        }
        app_hits.sort_by(|a, b| b.0.cmp(&a.0));
        let max_apps = if q.is_empty() { 3 } else { 4 };
        for (_, item) in app_hits.into_iter().take(max_apps) {
            if self.results.len() < 8 {
                self.results.push(item);
            }
        }

        // 4. Snelle Systeemacties (NL + EN trefwoorden)
        if !q.is_empty() {
            let cmds: &[(&str, &str, &str, SpotlightExec)] = &[
                (
                    "Sluimerstand",
                    "Pc in sluimerstand zetten (Hibernate)",
                    "sluimerstand hibernate energie power",
                    SpotlightExec::SysHibernate,
                ),
                (
                    "Slaapstand",
                    "Pc in slaapstand zetten (Sleep)",
                    "slaapstand sleep energie power",
                    SpotlightExec::SysSleep,
                ),
                (
                    "Scherm vergrendelen",
                    "Windows-sessie vergrendelen (Win+L)",
                    "vergrendelen lock screen",
                    SpotlightExec::SysLock,
                ),
                (
                    "MacDock Instellingen",
                    "Tahoe Liquid Glass instellingen openen",
                    "instellingen settings configuratie thema",
                    SpotlightExec::SysSettings,
                ),
                (
                    "Controleren op updates",
                    "Nieuwe MacDock-versie en release-informatie bekijken",
                    "update updates nieuwe versie release download",
                    SpotlightExec::SysCheckUpdates,
                ),
                (
                    "Windows-taakbalk tonen / verbergen",
                    "Schakel de Windows 11-taakbalk in of uit",
                    "taakbalk taskbar toggle verbergen tonen",
                    SpotlightExec::SysToggleTaskbar,
                ),
                (
                    "Windows-taakbalk nu herstellen",
                    "Noodherstel voor originele taakbalk (Ctrl+Shift+R)",
                    "herstel restore taakbalk taskbar",
                    SpotlightExec::SysRestoreTaskbar,
                ),
                (
                    "Prullenbak openen",
                    "Windows Prullenbak verkennen",
                    "prullenbak trash recycle bin",
                    SpotlightExec::SysTrash,
                ),
                (
                    "Windows Zoeken (Win+S)",
                    "Standaard Windows 11 Zoeken openen",
                    "windows zoeken search",
                    SpotlightExec::SysWinSearch,
                ),
                (
                    "Opnieuw opstarten...",
                    "Windows opnieuw opstarten (met bevestiging)",
                    "opnieuw opstarten restart reboot herstarten",
                    SpotlightExec::SysRestart,
                ),
                (
                    "Afsluiten...",
                    "De pc uitschakelen (met bevestiging)",
                    "afsluiten shutdown uitschakelen power off",
                    SpotlightExec::SysShutdown,
                ),
            ];
            for (title, sub, kw, exec) in cmds {
                if self.results.len() >= 8 {
                    break;
                }
                if score_spotlight_match(&q, title) > 0 || score_spotlight_match(&q, kw) > 0 {
                    self.results.push(SpotlightItem {
                        badge: "SYSTEEM",
                        badge_color: rgba(0.91, 0.47, 0.98, 1.0),
                        title: (*title).to_string(),
                        subtitle: (*sub).to_string(),
                        exec: exec.clone(),
                    });
                }
            }
        }

        if self.selected >= self.results.len() {
            self.selected = 0;
        }
    }

    unsafe fn render(&mut self) {
        self.row_rects.clear();
        let ctx = &self.surface.d2d_context;
        let dark = self.settings.dark_mode;
        let fg = if dark {
            rgba(0.96, 0.98, 1.0, 0.97)
        } else {
            rgba(0.06, 0.09, 0.16, 0.96)
        };
        let muted = if dark {
            rgba(0.76, 0.84, 0.94, 0.72)
        } else {
            rgba(0.24, 0.30, 0.40, 0.74)
        };
        let sep = if dark {
            rgba(1.0, 1.0, 1.0, 0.12)
        } else {
            rgba(0.06, 0.09, 0.16, 0.12)
        };

        let card = self.card_rect;
        let ox = card.left;
        let oy = card.top;
        let is_liquid = self
            .settings
            .glass_material
            .eq_ignore_ascii_case("liquid-glass");

        ctx.BeginDraw();
        ctx.Clear(Some(&rgba(0.0, 0.0, 0.0, 0.0)));
        draw_soft_drop_shadow(ctx, card, 20.0, is_liquid, "deep");
        draw_tahoe_window_surface(ctx, card, 20.0, dark, true);
        draw_fresnel_light_beam(ctx, card.left + 20.0, card.right - 20.0, card.top + 1.0, 1.3, dark);

        // Zoekbalk bovenaan met knipperende DirectWrite caret
        let accent = rgba(0.22, 0.74, 0.97, 0.96);
        draw_text_line(ctx, &self.input_fmt, "⌕", rect_f(ox + 20.0, oy + 14.0, ox + 44.0, oy + 52.0), accent);

        let text_l = ox + 48.0;
        let text_r = card.right - 106.0;
        if self.query.is_empty() {
            draw_text_line(
                ctx,
                &self.input_fmt,
                "Zoek open vensters, apps, berekeningen (128 * 4.5) of acties...",
                rect_f(text_l + 3.0, oy + 14.0, text_r, oy + 52.0),
                muted,
            );
        } else {
            draw_text_line(
                ctx,
                &self.input_fmt,
                &self.query,
                rect_f(text_l, oy + 14.0, text_r, oy + 52.0),
                fg,
            );
        }

        if self.search_focused && self.caret_visible {
            let w = measure_text_width(
                &self.surface.dwrite,
                &self.input_fmt,
                &self.query,
                (text_r - text_l).max(1.0),
                38.0,
            );
            let cx = (text_l + w + 0.5).min(text_r - 2.0);
            if let Ok(cb) = ctx.CreateSolidColorBrush(&accent, None) {
                ctx.FillRoundedRectangle(
                    &D2D1_ROUNDED_RECT {
                        rect: rect_f(cx, oy + 20.0, cx + 1.9, oy + 46.0),
                        radiusX: 0.95,
                        radiusY: 0.95,
                    },
                    &cb,
                );
            }
        }

        // Alt+Space chip
        let chip_r = rect_f(card.right - 96.0, oy + 22.0, card.right - 18.0, oy + 44.0);
        let chip_bg = if dark {
            rgba(1.0, 1.0, 1.0, 0.10)
        } else {
            rgba(0.06, 0.09, 0.16, 0.08)
        };
        if let Ok(cb) = ctx.CreateSolidColorBrush(&chip_bg, None) {
            ctx.FillRoundedRectangle(
                &D2D1_ROUNDED_RECT {
                    rect: chip_r,
                    radiusX: 6.0,
                    radiusY: 6.0,
                },
                &cb,
            );
        }
        draw_text_line(ctx, &self.badge_fmt, "Alt+Space", chip_r, muted);

        if let Ok(sb) = ctx.CreateSolidColorBrush(&sep, None) {
            ctx.FillRectangle(&rect_f(ox + 14.0, oy + 62.0, card.right - 14.0, oy + 63.0), &sb);
            ctx.FillRectangle(&rect_f(ox + 14.0, card.bottom - 36.0, card.right - 14.0, card.bottom - 35.0), &sb);
        }

        // Resultatenlijst (max 8 rijen)
        if self.results.is_empty() {
            draw_text_line(
                ctx,
                &self.sub_fmt,
                "Geen overeenkomende vensters, apps of systeemacties gevonden.",
                rect_f(ox + 24.0, oy + 82.0, card.right - 24.0, oy + 108.0),
                muted,
            );
        } else {
            let mut y = oy + 72.0;
            for (idx, item) in self.results.iter().enumerate() {
                let row_r = rect_f(ox + 12.0, y, card.right - 12.0, y + 46.0);
                let is_sel = idx == self.selected;
                if is_sel {
                    let sel_bg = if dark {
                        rgba(0.22, 0.74, 0.97, 0.24)
                    } else {
                        rgba(0.01, 0.52, 0.78, 0.16)
                    };
                    let sel_rim = rgba(0.49, 0.83, 0.99, 0.48);
                    let rr = D2D1_ROUNDED_RECT {
                        rect: row_r,
                        radiusX: 11.0,
                        radiusY: 11.0,
                    };
                    if let Ok(b) = ctx.CreateSolidColorBrush(&sel_bg, None) {
                        ctx.FillRoundedRectangle(&rr, &b);
                    }
                    if let Ok(rb) = ctx.CreateSolidColorBrush(&sel_rim, None) {
                        ctx.DrawRoundedRectangle(&rr, &rb, 1.0, None);
                    }
                }

                // Kleuraccent-tegel links
                let icon_r = rect_f(ox + 22.0, y + 8.0, ox + 52.0, y + 38.0);
                let mut tile_col = item.badge_color;
                tile_col.a = if dark { 0.22 } else { 0.16 };
                if let Ok(tb) = ctx.CreateSolidColorBrush(&tile_col, None) {
                    ctx.FillRoundedRectangle(
                        &D2D1_ROUNDED_RECT {
                            rect: icon_r,
                            radiusX: 8.0,
                            radiusY: 8.0,
                        },
                        &tb,
                    );
                }
                let glyph = match item.badge {
                    "REKENMACHINE" => "=",
                    "OPEN VENSTER" => "❐",
                    "SYSTEEM" => "⌘",
                    _ => "●",
                };
                draw_text_line(ctx, &self.badge_fmt, glyph, icon_r, item.badge_color);

                draw_text_line(
                    ctx,
                    &self.title_fmt,
                    &item.title,
                    rect_f(ox + 62.0, y + 5.0, card.right - 134.0, y + 25.0),
                    fg,
                );
                draw_text_line(
                    ctx,
                    &self.sub_fmt,
                    &item.subtitle,
                    rect_f(ox + 62.0, y + 24.0, card.right - 134.0, y + 42.0),
                    muted,
                );

                // Categorie-badge rechts
                let badge_r = rect_f(card.right - 124.0, y + 13.0, card.right - 22.0, y + 33.0);
                if let Ok(bb) = ctx.CreateSolidColorBrush(&tile_col, None) {
                    ctx.FillRoundedRectangle(
                        &D2D1_ROUNDED_RECT {
                            rect: badge_r,
                            radiusX: 5.0,
                            radiusY: 5.0,
                        },
                        &bb,
                    );
                }
                draw_text_line(ctx, &self.badge_fmt, item.badge, badge_r, item.badge_color);

                self.row_rects.push(row_r);
                y += 48.0;
            }
        }

        // Footer met sneltoetsen + versienummer
        draw_text_line(
            ctx,
            &self.sub_fmt,
            "↑↓ Navigeren   •   Enter Openen / Kopiëren   •   Esc Sluiten",
            rect_f(ox + 18.0, card.bottom - 32.0, card.right - 140.0, card.bottom - 6.0),
            muted,
        );
        let ver_str = format!("MacDock v{}", crate::APP_VERSION);
        draw_text_line(
            ctx,
            &self.right_fmt,
            &ver_str,
            rect_f(card.right - 140.0, card.bottom - 32.0, card.right - 18.0, card.bottom - 6.0),
            muted,
        );

        let _ = ctx.EndDraw(None, None);
        self.surface.present();
    }

    unsafe fn execute_selected(&mut self, hwnd: HWND) -> bool {
        let Some(item) = self.results.get(self.selected).cloned() else {
            return false;
        };
        match item.exec {
            SpotlightExec::CopyCalc(ans) => {
                copy_text_to_clipboard(&ans);
                true
            }
            SpotlightExec::FocusWindow(raw_h) => {
                focus_window(HWND(raw_h as *mut core::ffi::c_void));
                true
            }
            SpotlightExec::LaunchApp(path, args, dir) => {
                launch_target(&path, args.as_deref(), dir.as_deref());
                true
            }
            SpotlightExec::SysHibernate => {
                hibernate_computer();
                true
            }
            SpotlightExec::SysSleep => {
                sleep_computer();
                true
            }
            SpotlightExec::SysLock => {
                lock_workstation();
                true
            }
            SpotlightExec::SysSettings => {
                open_settings_window();
                true
            }
            SpotlightExec::SysCheckUpdates => {
                check_for_updates_async(true);
                true
            }
            SpotlightExec::SysToggleTaskbar => {
                toggle_hide_taskbar();
                true
            }
            SpotlightExec::SysRestoreTaskbar => {
                restore_taskbar_emergency();
                true
            }
            SpotlightExec::SysTrash => {
                launch_target("shell:RecycleBinFolder", None, None);
                true
            }
            SpotlightExec::SysWinSearch => {
                open_windows_search();
                true
            }
            SpotlightExec::SysRestart => {
                self.suppress_deactivate_close = true;
                let res = MessageBoxW(
                    hwnd,
                    w!("Weet je zeker dat je Windows opnieuw wilt opstarten?"),
                    w!("MacDock - Opnieuw opstarten"),
                    MB_YESNO | MB_ICONQUESTION,
                );
                self.suppress_deactivate_close = false;
                if res == IDYES {
                    restart_computer();
                    true
                } else {
                    false
                }
            }
            SpotlightExec::SysShutdown => {
                self.suppress_deactivate_close = true;
                let res = MessageBoxW(
                    hwnd,
                    w!("Weet je zeker dat je de pc wilt afsluiten?"),
                    w!("MacDock - Afsluiten"),
                    MB_YESNO | MB_ICONWARNING,
                );
                self.suppress_deactivate_close = false;
                if res == IDYES {
                    shutdown_computer();
                    true
                } else {
                    false
                }
            }
        }
    }
}

unsafe extern "system" fn spotlight_wnd_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    let ptr = GetWindowLongPtrW(hwnd, GWLP_USERDATA) as *mut SpotlightState;
    match msg {
        WM_NCHITTEST => {
            if !ptr.is_null() {
                let st = &*ptr;
                let mut rc = RECT::default();
                if GetWindowRect(hwnd, &mut rc).is_ok() {
                    let sx = ((lparam.0 & 0xFFFF) as i16) as i32;
                    let sy = (((lparam.0 >> 16) & 0xFFFF) as i16) as i32;
                    let dpi = st.dpi_scale as f32;
                    let lx = (sx - rc.left) as f32 / dpi;
                    let ly = (sy - rc.top) as f32 / dpi;
                    if rect_contains(st.card_rect, lx, ly) {
                        return LRESULT(1);
                    }
                    return LRESULT(-1);
                }
            }
            LRESULT(1)
        }
        WM_SETCURSOR => {
            let mut desired = IDC_ARROW;
            if !ptr.is_null() {
                let st = &*ptr;
                let mut cur = POINT::default();
                let mut rc = RECT::default();
                if GetCursorPos(&mut cur).is_ok() && GetWindowRect(hwnd, &mut rc).is_ok() {
                    let dpi = st.dpi_scale as f32;
                    let lx = (cur.x - rc.left) as f32 / dpi;
                    let ly = (cur.y - rc.top) as f32 / dpi;
                    if rect_contains(st.search_rect, lx, ly) {
                        desired = IDC_IBEAM;
                    } else if st.row_rects.iter().any(|r| rect_contains(*r, lx, ly)) {
                        desired = IDC_HAND;
                    }
                }
            }
            if let Ok(c) = LoadCursorW(None, desired) {
                SetCursor(c);
            }
            LRESULT(1)
        }
        WM_TIMER => {
            if !ptr.is_null() && wparam.0 == TIMER_CARET_BLINK {
                let st = &mut *ptr;
                if st.search_focused {
                    st.caret_visible = !st.caret_visible;
                    st.render();
                }
            }
            LRESULT(0)
        }
        WM_PAINT => {
            let _ = ValidateRect(hwnd, None);
            if !ptr.is_null() {
                (*ptr).render();
            }
            LRESULT(0)
        }
        WM_ACTIVATE => {
            let suppress = !ptr.is_null() && (*ptr).suppress_deactivate_close;
            if (wparam.0 & 0xFFFF) == 0 && !suppress {
                let _ = PostMessageW(hwnd, WM_CLOSE, WPARAM(0), LPARAM(0));
            }
            LRESULT(0)
        }
        WM_KEYDOWN => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                let vk = wparam.0 as u16;
                if vk == VK_ESCAPE.0 {
                    let _ = DestroyWindow(hwnd);
                } else if vk == VK_DOWN.0 || vk == VK_TAB.0 {
                    if !st.results.is_empty() {
                        st.selected = (st.selected + 1) % st.results.len();
                        st.render();
                    }
                } else if vk == VK_UP.0 {
                    if !st.results.is_empty() {
                        st.selected = (st.selected + st.results.len() - 1) % st.results.len();
                        st.render();
                    }
                } else if vk == VK_RETURN.0 && st.execute_selected(hwnd) {
                    let _ = DestroyWindow(hwnd);
                }
            }
            LRESULT(0)
        }
        WM_CHAR => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                if let Some(ch) = char::from_u32(wparam.0 as u32) {
                    if ch == '\\u{08}' {
                        st.query.pop();
                        st.selected = 0;
                        st.search_focused = true;
                        st.caret_visible = true;
                        let _ = SetTimer(hwnd, TIMER_CARET_BLINK, 530, None);
                        st.rebuild_results();
                        st.render();
                    } else if ch == '\\u{1b}' || ch == '\\r' || ch == '\\n' || ch == '\\t' {
                        // Afgehandeld in WM_KEYDOWN
                    } else if !ch.is_control() && st.query.len() < 80 {
                        st.query.push(ch);
                        st.selected = 0;
                        st.search_focused = true;
                        st.caret_visible = true;
                        let _ = SetTimer(hwnd, TIMER_CARET_BLINK, 530, None);
                        st.rebuild_results();
                        st.render();
                    }
                }
            }
            LRESULT(0)
        }
        WM_MOUSEMOVE => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                let dpi = st.dpi_scale as f32;
                let x = ((lparam.0 & 0xFFFF) as i16) as f32 / dpi;
                let y = (((lparam.0 >> 16) & 0xFFFF) as i16) as f32 / dpi;
                for (i, r) in st.row_rects.iter().enumerate() {
                    if rect_contains(*r, x, y) {
                        if st.selected != i {
                            st.selected = i;
                            st.render();
                        }
                        break;
                    }
                }
            }
            LRESULT(0)
        }
        WM_LBUTTONUP => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                let dpi = st.dpi_scale as f32;
                let x = ((lparam.0 & 0xFFFF) as i16) as f32 / dpi;
                let y = (((lparam.0 >> 16) & 0xFFFF) as i16) as f32 / dpi;
                if rect_contains(st.search_rect, x, y) {
                    st.search_focused = true;
                    st.caret_visible = true;
                    let _ = SetTimer(hwnd, TIMER_CARET_BLINK, 530, None);
                    st.render();
                } else {
                    let rects = st.row_rects.clone();
                    for (i, r) in rects.iter().enumerate() {
                        if rect_contains(*r, x, y) {
                            st.selected = i;
                            if st.execute_selected(hwnd) {
                                let _ = DestroyWindow(hwnd);
                            }
                            break;
                        }
                    }
                }
            }
            LRESULT(0)
        }
        WM_CLOSE => {
            let _ = DestroyWindow(hwnd);
            LRESULT(0)
        }
        WM_DESTROY => {
            let _ = KillTimer(hwnd, TIMER_CARET_BLINK);
            if !ptr.is_null() {
                let _ = Box::from_raw(ptr);
                SetWindowLongPtrW(hwnd, GWLP_USERDATA, 0);
            }
            on_spotlight_closed();
            LRESULT(0)
        }
        _ => DefWindowProcW(hwnd, msg, wparam, lparam),
    }
}

// ============================================================================
// 5. TAHOE LIQUID GLASS UPDATE MELDING & RELEASE-INFORMATIE VENSTER
// ============================================================================

const UP_W: f32 = 560.0;
const UP_H: f32 = 500.0;
const UP_NOTES_TOP: f32 = 136.0;
const UP_NOTES_BOTTOM: f32 = 382.0;

#[derive(Clone, Copy, PartialEq, Eq)]
enum UpdateBtnAction {
    Close,
    CheckNow,
    InstallNow,
    OpenGitHub,
    SkipVersion,
}

struct UpdateWindowState {
    hwnd: HWND,
    dpi_scale: f64,
    settings: DockSettings,
    surface: D2dSurface,
    title_fmt: IDWriteTextFormat,
    sub_fmt: IDWriteTextFormat,
    section_fmt: IDWriteTextFormat,
    body_fmt: IDWriteTextFormat,
    center_fmt: IDWriteTextFormat,
    badge_fmt: IDWriteTextFormat,
    scroll_y: f32,
    max_scroll: f32,
    close_rect: D2D_RECT_F,
    hits: Vec<(D2D_RECT_F, UpdateBtnAction)>,
}

pub struct TahoeUpdateWindow {
    hwnd: HWND,
}

impl TahoeUpdateWindow {
    pub fn create(settings: DockSettings) -> Result<Self> {
        unsafe {
            let hinstance = GetModuleHandleW(None)?;
            let class_name = w!("MacDockRustTahoeUpdateWindow");
            let arrow = LoadCursorW(None, IDC_ARROW).unwrap_or_default();
            let wc = WNDCLASSEXW {
                cbSize: std::mem::size_of::<WNDCLASSEXW>() as u32,
                style: CS_HREDRAW | CS_VREDRAW,
                lpfnWndProc: Some(update_wnd_proc),
                hInstance: hinstance.into(),
                hCursor: arrow,
                lpszClassName: class_name,
                ..Default::default()
            };
            let _ = RegisterClassExW(&wc);

            let monitors = enumerate_monitors();
            let primary = monitors
                .iter()
                .find(|m| m.is_primary)
                .or_else(|| monitors.first());
            let dpi_scale = primary
                .map(|m| (m.dpi_scale_percent as f64 / 100.0).max(1.0))
                .unwrap_or(1.0);
            let w_px = (UP_W as f64 * dpi_scale).round() as i32;
            let h_px = (UP_H as f64 * dpi_scale).round() as i32;
            let (pos_x, pos_y) = if let Some(m) = primary {
                (
                    m.work_area.left + (m.work_area.width - w_px) / 2,
                    m.work_area.top + (m.work_area.height - h_px) / 2,
                )
            } else {
                (220, 120)
            };

            let hwnd = CreateWindowExW(
                WS_EX_TOPMOST | WS_EX_APPWINDOW | WS_EX_NOREDIRECTIONBITMAP,
                class_name,
                w!("MacDock Update"),
                WS_POPUP,
                pos_x,
                pos_y,
                w_px,
                h_px,
                None,
                None,
                hinstance,
                None,
            )?;

            let surface = D2dSurface::create(hwnd, w_px as u32, h_px as u32, dpi_scale)?;
            let title_fmt =
                make_text_format(&surface.dwrite, 16.5, 2, DWRITE_TEXT_ALIGNMENT_LEADING)?;
            let sub_fmt =
                make_text_format(&surface.dwrite, 11.5, 0, DWRITE_TEXT_ALIGNMENT_LEADING)?;
            let section_fmt =
                make_text_format(&surface.dwrite, 12.2, 2, DWRITE_TEXT_ALIGNMENT_LEADING)?;
            let body_fmt =
                make_text_format(&surface.dwrite, 12.0, 0, DWRITE_TEXT_ALIGNMENT_LEADING)?;
            let center_fmt =
                make_text_format(&surface.dwrite, 12.0, 1, DWRITE_TEXT_ALIGNMENT_CENTER)?;
            let badge_fmt =
                make_text_format(&surface.dwrite, 10.5, 2, DWRITE_TEXT_ALIGNMENT_CENTER)?;

            let mut st = Box::new(UpdateWindowState {
                hwnd,
                dpi_scale,
                settings,
                surface,
                title_fmt,
                sub_fmt,
                section_fmt,
                body_fmt,
                center_fmt,
                badge_fmt,
                scroll_y: 0.0,
                max_scroll: 0.0,
                close_rect: rect_f(UP_W - 44.0, 14.0, UP_W - 16.0, 42.0),
                hits: Vec::new(),
            });

            st.apply_backdrop();
            st.render();

            let raw = Box::into_raw(st);
            SetWindowLongPtrW(hwnd, GWLP_USERDATA, raw as isize);

            let _ = ShowWindow(hwnd, SW_SHOW);
            let _ = SetForegroundWindow(hwnd);
            Ok(Self { hwnd })
        }
    }

    pub fn hwnd(&self) -> HWND {
        self.hwnd
    }

    pub fn focus(hwnd: HWND) {
        unsafe {
            if !hwnd.0.is_null() && IsWindow(hwnd).as_bool() {
                let _ = ShowWindow(hwnd, SW_RESTORE);
                let _ = SetForegroundWindow(hwnd);
            }
        }
    }
}

impl Drop for TahoeUpdateWindow {
    fn drop(&mut self) {
        unsafe {
            if !self.hwnd.0.is_null() && IsWindow(self.hwnd).as_bool() {
                let _ = DestroyWindow(self.hwnd);
            }
        }
    }
}

fn wrap_update_notes_lines(text: &str, max_chars: usize) -> Vec<String> {
    let mut out = Vec::new();
    for raw_line in text.lines() {
        let trimmed = raw_line.trim();
        if trimmed.is_empty() {
            out.push(String::new());
            continue;
        }
        let mut cur = String::new();
        for word in trimmed.split_whitespace() {
            if cur.is_empty() {
                cur.push_str(word);
            } else if cur.chars().count() + 1 + word.chars().count() <= max_chars {
                cur.push(' ');
                cur.push_str(word);
            } else {
                out.push(cur);
                cur = word.to_string();
            }
        }
        if !cur.is_empty() {
            out.push(cur);
        }
    }
    out
}

impl UpdateWindowState {
    unsafe fn apply_backdrop(&self) {
        let tint = resolve_tint_rgb(
            &self.settings.dock_tint,
            &self.settings.custom_tint_hex,
            self.settings.dark_mode,
        );
        apply_window_backdrop(
            self.hwnd,
            BackdropMode::CrystalAcrylic,
            &self.settings.glass_material,
            self.settings.dark_mode,
            true,
            tint,
        );
    }

    unsafe fn render(&mut self) {
        self.hits.clear();
        let ctx = &self.surface.d2d_context;
        let dark = self.settings.dark_mode;
        let fg = if dark {
            rgba(0.96, 0.98, 1.0, 0.97)
        } else {
            rgba(0.06, 0.09, 0.16, 0.96)
        };
        let muted = if dark {
            rgba(0.76, 0.85, 0.95, 0.78)
        } else {
            rgba(0.24, 0.30, 0.40, 0.80)
        };
        let card_bg = if dark {
            rgba(1.0, 1.0, 1.0, 0.075)
        } else {
            rgba(1.0, 1.0, 1.0, 0.56)
        };
        let card_rim = if dark {
            rgba(1.0, 1.0, 1.0, 0.16)
        } else {
            rgba(0.10, 0.16, 0.28, 0.14)
        };

        let (last_check, checking, installing, pct, status_msg) = update_status_snapshot();
        let info_opt = last_check
            .as_ref()
            .filter(|r| r.success)
            .and_then(|r| r.info.clone());
        let has_update = info_opt.as_ref().map(|i| i.is_newer).unwrap_or(false);

        ctx.BeginDraw();
        ctx.Clear(Some(&rgba(0.0, 0.0, 0.0, 0.0)));
        draw_tahoe_window_surface(ctx, rect_f(0.0, 0.0, UP_W, UP_H), 18.0, dark, true);

        // Header: gem-badge + titel + sluitknop
        draw_gradient_tile(
            ctx,
            rect_f(20.0, 18.0, 56.0, 54.0),
            11.0,
            rgba(0.06, 0.65, 0.91, 0.98),
            rgba(0.38, 0.46, 0.96, 0.98),
        );
        draw_text_line(
            ctx,
            &self.center_fmt,
            "↓",
            rect_f(20.0, 18.0, 56.0, 54.0),
            rgba(1.0, 1.0, 1.0, 0.98),
        );

        let header_title = if has_update {
            "Update beschikbaar voor MacDock"
        } else if checking {
            "Controleren op updates..."
        } else {
            "MacDock Updates"
        };
        draw_text_line(
            ctx,
            &self.title_fmt,
            header_title,
            rect_f(68.0, 16.0, UP_W - 56.0, 40.0),
            fg,
        );

        let sub_line = if let Some(ref info) = info_opt {
            if info.published_at.is_empty() {
                info.release_title.clone()
            } else {
                format!("{}   •   Uitgebracht op {}", info.release_title, info.published_at)
            }
        } else {
            format!("Geïnstalleerde versie: v{}", crate::APP_VERSION)
        };
        draw_text_line(
            ctx,
            &self.sub_fmt,
            &sub_line,
            rect_f(68.0, 39.0, UP_W - 56.0, 58.0),
            muted,
        );

        // Sluitknop
        if let Ok(cb) = ctx.CreateSolidColorBrush(&card_bg, None) {
            ctx.FillRoundedRectangle(
                &D2D1_ROUNDED_RECT {
                    rect: self.close_rect,
                    radiusX: 8.0,
                    radiusY: 8.0,
                },
                &cb,
            );
        }
        draw_text_line(ctx, &self.center_fmt, "×", self.close_rect, fg);
        if !installing {
            self.hits.push((self.close_rect, UpdateBtnAction::Close));
        }

        // Versie-badges (Huidige versie -> Nieuwste versie)
        let cur_pill = rect_f(20.0, 72.0, 198.0, 100.0);
        if let Ok(b) = ctx.CreateSolidColorBrush(&card_bg, None) {
            ctx.FillRoundedRectangle(
                &D2D1_ROUNDED_RECT {
                    rect: cur_pill,
                    radiusX: 9.0,
                    radiusY: 9.0,
                },
                &b,
            );
        }
        let cur_lbl = format!("Huidig: v{}", crate::APP_VERSION);
        draw_text_line(ctx, &self.badge_fmt, &cur_lbl, cur_pill, muted);

        draw_text_line(
            ctx,
            &self.center_fmt,
            "→",
            rect_f(202.0, 72.0, 224.0, 100.0),
            muted,
        );

        let new_pill = rect_f(228.0, 72.0, 424.0, 100.0);
        let new_lbl = if let Some(ref info) = info_opt {
            if info.is_newer {
                format!("Nieuw: v{}", info.version)
            } else {
                format!("Up-to-date (v{})", info.version)
            }
        } else {
            "GitHub Releases".to_string()
        };
        if has_update {
            draw_gradient_tile(
                ctx,
                new_pill,
                9.0,
                rgba(0.06, 0.65, 0.91, 0.92),
                rgba(0.15, 0.42, 0.92, 0.92),
            );
            draw_text_line(
                ctx,
                &self.badge_fmt,
                &new_lbl,
                new_pill,
                rgba(1.0, 1.0, 1.0, 0.98),
            );
        } else {
            if let Ok(b) = ctx.CreateSolidColorBrush(&card_bg, None) {
                ctx.FillRoundedRectangle(
                    &D2D1_ROUNDED_RECT {
                        rect: new_pill,
                        radiusX: 9.0,
                        radiusY: 9.0,
                    },
                    &b,
                );
            }
            draw_text_line(ctx, &self.badge_fmt, &new_lbl, new_pill, fg);
        }

        // Sectietitel Release-informatie
        draw_text_line(
            ctx,
            &self.section_fmt,
            "Release-informatie (wat is er nieuw)",
            rect_f(20.0, 110.0, UP_W - 20.0, 130.0),
            fg,
        );

        // Scrollbare release notes glas-kaart
        let notes_box = rect_f(20.0, UP_NOTES_TOP, UP_W - 20.0, UP_NOTES_BOTTOM);
        if let Ok(nb) = ctx.CreateSolidColorBrush(&card_bg, None) {
            ctx.FillRoundedRectangle(
                &D2D1_ROUNDED_RECT {
                    rect: notes_box,
                    radiusX: 12.0,
                    radiusY: 12.0,
                },
                &nb,
            );
        }
        if let Ok(rb) = ctx.CreateSolidColorBrush(&card_rim, None) {
            ctx.DrawRoundedRectangle(
                &D2D1_ROUNDED_RECT {
                    rect: notes_box,
                    radiusX: 12.0,
                    radiusY: 12.0,
                },
                &rb,
                1.0,
                None,
            );
        }

        let notes_source = if let Some(ref info) = info_opt {
            info.release_notes.clone()
        } else if checking {
            "Release-informatie ophalen van GitHub...".to_string()
        } else if let Some(ref res) = last_check {
            res.error_message
                .clone()
                .unwrap_or_else(|| "Geen release-informatie beschikbaar.".to_string())
        } else {
            "Klik op 'Opnieuw controleren' om de nieuwste release-informatie op te halen.".to_string()
        };

        let wrapped = wrap_update_notes_lines(&notes_source, 66);
        let clip_r = rect_f(28.0, UP_NOTES_TOP + 8.0, UP_W - 34.0, UP_NOTES_BOTTOM - 8.0);
        ctx.PushAxisAlignedClip(&clip_r, D2D1_ANTIALIAS_MODE_PER_PRIMITIVE);
        let line_h = 20.0f32;
        let mut y = UP_NOTES_TOP + 12.0 - self.scroll_y;
        for line in &wrapped {
            if y + line_h >= UP_NOTES_TOP && y <= UP_NOTES_BOTTOM {
                let is_bullet = line.starts_with("• ");
                draw_text_line(
                    ctx,
                    &self.body_fmt,
                    line,
                    rect_f(32.0, y, UP_W - 38.0, y + line_h),
                    if is_bullet { fg } else { muted },
                );
            }
            y += line_h;
        }
        ctx.PopAxisAlignedClip();

        let total_notes_h = wrapped.len() as f32 * line_h + 16.0;
        let vis_notes_h = (UP_NOTES_BOTTOM - UP_NOTES_TOP - 16.0).max(1.0);
        self.max_scroll = (total_notes_h - vis_notes_h).max(0.0);
        self.scroll_y = self.scroll_y.clamp(0.0, self.max_scroll);

        if self.max_scroll > 1.0 {
            let ratio = (vis_notes_h / total_notes_h).clamp(0.16, 0.9);
            let thumb_h = vis_notes_h * ratio;
            let thumb_y =
                UP_NOTES_TOP + 8.0 + (vis_notes_h - thumb_h) * (self.scroll_y / self.max_scroll);
            let thumb_col = if dark {
                rgba(1.0, 1.0, 1.0, 0.28)
            } else {
                rgba(0.10, 0.16, 0.28, 0.24)
            };
            if let Ok(tb) = ctx.CreateSolidColorBrush(&thumb_col, None) {
                ctx.FillRoundedRectangle(
                    &D2D1_ROUNDED_RECT {
                        rect: rect_f(UP_W - 29.0, thumb_y, UP_W - 25.0, thumb_y + thumb_h),
                        radiusX: 2.0,
                        radiusY: 2.0,
                    },
                    &tb,
                );
            }
        }

        // Statusregel + voortgangsbalk
        let status_txt = if !status_msg.is_empty() {
            status_msg
        } else if has_update {
            "Download wordt geverifieerd via HTTPS en SHA-256 voordat MacDock herstart.".to_string()
        } else {
            format!("MacDock Rust v{} is actueel.", crate::APP_VERSION)
        };
        draw_text_line(
            ctx,
            &self.sub_fmt,
            &status_txt,
            rect_f(22.0, 392.0, UP_W - 22.0, 412.0),
            muted,
        );

        let track_r = rect_f(22.0, 416.0, UP_W - 22.0, 424.0);
        if let Ok(tb) = ctx.CreateSolidColorBrush(&card_bg, None) {
            ctx.FillRoundedRectangle(
                &D2D1_ROUNDED_RECT {
                    rect: track_r,
                    radiusX: 4.0,
                    radiusY: 4.0,
                },
                &tb,
            );
        }
        if installing || pct > 0 {
            let frac = (pct as f32 / 100.0).clamp(0.04, 1.0);
            let fill_r = rect_f(
                track_r.left,
                track_r.top,
                track_r.left + (track_r.right - track_r.left) * frac,
                track_r.bottom,
            );
            draw_gradient_tile(
                ctx,
                fill_r,
                4.0,
                rgba(0.22, 0.74, 0.97, 0.98),
                rgba(0.24, 0.51, 0.96, 0.98),
            );
        }

        // Voettekst actieknoppen
        let btn_y1 = 442.0;
        let btn_y2 = 478.0;

        let gh_btn = rect_f(20.0, btn_y1, 142.0, btn_y2);
        if let Ok(b) = ctx.CreateSolidColorBrush(&card_bg, None) {
            ctx.FillRoundedRectangle(
                &D2D1_ROUNDED_RECT {
                    rect: gh_btn,
                    radiusX: 9.0,
                    radiusY: 9.0,
                },
                &b,
            );
        }
        draw_text_line(ctx, &self.center_fmt, "Release op GitHub", gh_btn, fg);
        self.hits.push((gh_btn, UpdateBtnAction::OpenGitHub));

        if has_update && !installing {
            let skip_btn = rect_f(150.0, btn_y1, 232.0, btn_y2);
            if let Ok(b) = ctx.CreateSolidColorBrush(&card_bg, None) {
                ctx.FillRoundedRectangle(
                    &D2D1_ROUNDED_RECT {
                        rect: skip_btn,
                        radiusX: 9.0,
                        radiusY: 9.0,
                    },
                    &b,
                );
            }
            draw_text_line(ctx, &self.center_fmt, "Overslaan", skip_btn, muted);
            self.hits.push((skip_btn, UpdateBtnAction::SkipVersion));
        }

        if has_update {
            let later_btn = rect_f(296.0, btn_y1, 376.0, btn_y2);
            if let Ok(b) = ctx.CreateSolidColorBrush(&card_bg, None) {
                ctx.FillRoundedRectangle(
                    &D2D1_ROUNDED_RECT {
                        rect: later_btn,
                        radiusX: 9.0,
                        radiusY: 9.0,
                    },
                    &b,
                );
            }
            draw_text_line(ctx, &self.center_fmt, "Later", later_btn, fg);
            if !installing {
                self.hits.push((later_btn, UpdateBtnAction::Close));
            }

            let upd_btn = rect_f(386.0, btn_y1, UP_W - 20.0, btn_y2);
            let upd_lbl = if installing {
                format!("Updaten ({}%)...", pct)
            } else {
                "Nu updaten".to_string()
            };
            draw_gradient_tile(
                ctx,
                upd_btn,
                9.0,
                if installing {
                    rgba(0.38, 0.46, 0.56, 0.85)
                } else {
                    rgba(0.06, 0.65, 0.91, 0.98)
                },
                if installing {
                    rgba(0.30, 0.36, 0.46, 0.85)
                } else {
                    rgba(0.15, 0.39, 0.92, 0.98)
                },
            );
            draw_text_line(
                ctx,
                &self.center_fmt,
                &upd_lbl,
                upd_btn,
                rgba(1.0, 1.0, 1.0, 0.98),
            );
            if !installing {
                self.hits.push((upd_btn, UpdateBtnAction::InstallNow));
            }
        } else {
            let recheck_btn = rect_f(266.0, btn_y1, 434.0, btn_y2);
            draw_gradient_tile(
                ctx,
                recheck_btn,
                9.0,
                rgba(0.06, 0.65, 0.91, 0.92),
                rgba(0.15, 0.39, 0.92, 0.92),
            );
            draw_text_line(
                ctx,
                &self.center_fmt,
                if checking {
                    "Controleren..."
                } else {
                    "Opnieuw controleren"
                },
                recheck_btn,
                rgba(1.0, 1.0, 1.0, 0.98),
            );
            if !checking && !installing {
                self.hits.push((recheck_btn, UpdateBtnAction::CheckNow));
            }

            let close_btn = rect_f(444.0, btn_y1, UP_W - 20.0, btn_y2);
            if let Ok(b) = ctx.CreateSolidColorBrush(&card_bg, None) {
                ctx.FillRoundedRectangle(
                    &D2D1_ROUNDED_RECT {
                        rect: close_btn,
                        radiusX: 9.0,
                        radiusY: 9.0,
                    },
                    &b,
                );
            }
            draw_text_line(ctx, &self.center_fmt, "Sluiten", close_btn, fg);
            self.hits.push((close_btn, UpdateBtnAction::Close));
        }

        let _ = ctx.EndDraw(None, None);
        self.surface.present();
    }
}

unsafe extern "system" fn update_wnd_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    let ptr = GetWindowLongPtrW(hwnd, GWLP_USERDATA) as *mut UpdateWindowState;
    match msg {
        WM_NCHITTEST => {
            if !ptr.is_null() {
                let st = &*ptr;
                let mut rc = RECT::default();
                if GetWindowRect(hwnd, &mut rc).is_ok() {
                    let sx = ((lparam.0 & 0xFFFF) as i16) as i32;
                    let sy = (((lparam.0 >> 16) & 0xFFFF) as i16) as i32;
                    let lx = (sx - rc.left) as f32 / st.dpi_scale as f32;
                    let ly = (sy - rc.top) as f32 / st.dpi_scale as f32;
                    if ly <= 64.0 && !rect_contains(st.close_rect, lx, ly) {
                        return LRESULT(2);
                    }
                }
            }
            LRESULT(1)
        }
        WM_SETCURSOR => {
            if let Ok(arrow) = LoadCursorW(None, IDC_ARROW) {
                SetCursor(arrow);
            }
            LRESULT(1)
        }
        WM_PAINT => {
            let _ = ValidateRect(hwnd, None);
            if !ptr.is_null() {
                (*ptr).render();
            }
            LRESULT(0)
        }
        WM_APP_SETTINGS_CHANGED => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                st.settings = current_settings();
                st.apply_backdrop();
                st.render();
            }
            LRESULT(0)
        }
        WM_MOUSEWHEEL => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                let delta = ((wparam.0 >> 16) as i16) as f32;
                st.scroll_y = (st.scroll_y - delta * 0.35).clamp(0.0, st.max_scroll);
                st.render();
            }
            LRESULT(0)
        }
        WM_KEYDOWN => {
            if wparam.0 == VK_ESCAPE.0 as usize {
                let (_, _, installing, _, _) = update_status_snapshot();
                if !installing {
                    let _ = DestroyWindow(hwnd);
                }
            }
            LRESULT(0)
        }
        WM_LBUTTONUP => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                let dpi = st.dpi_scale as f32;
                let x = ((lparam.0 & 0xFFFF) as i16) as f32 / dpi;
                let y = (((lparam.0 >> 16) & 0xFFFF) as i16) as f32 / dpi;
                let hits = st.hits.clone();
                for (r, act) in hits {
                    if rect_contains(r, x, y) {
                        match act {
                            UpdateBtnAction::Close => {
                                let _ = DestroyWindow(hwnd);
                            }
                            UpdateBtnAction::CheckNow => {
                                check_for_updates_async(true);
                            }
                            UpdateBtnAction::InstallNow => {
                                start_in_app_update();
                            }
                            UpdateBtnAction::OpenGitHub => {
                                let (last_check, _, _, _, _) = update_status_snapshot();
                                let url = last_check
                                    .and_then(|r| r.info)
                                    .map(|i| i.html_url)
                                    .filter(|u| is_allowed_github_url(u))
                                    .unwrap_or_else(|| GITHUB_RELEASES_PAGE_URL.to_string());
                                launch_target(&url, None, None);
                            }
                            UpdateBtnAction::SkipVersion => {
                                let (last_check, _, _, _, _) = update_status_snapshot();
                                if let Some(ver) = last_check.and_then(|r| r.info).map(|i| i.version)
                                {
                                    dismiss_update_version(&ver);
                                }
                                let _ = DestroyWindow(hwnd);
                            }
                        }
                        break;
                    }
                }
            }
            LRESULT(0)
        }
        WM_CLOSE => {
            let (_, _, installing, _, _) = update_status_snapshot();
            if !installing {
                let _ = DestroyWindow(hwnd);
            }
            LRESULT(0)
        }
        WM_DESTROY => {
            if !ptr.is_null() {
                let _ = Box::from_raw(ptr);
                SetWindowLongPtrW(hwnd, GWLP_USERDATA, 0);
            }
            on_update_window_closed();
            LRESULT(0)
        }
        _ => DefWindowProcW(hwnd, msg, wparam, lparam),
    }
}
`,
    },
    {
      path: 'src/render/d2d_context_menu.rs',
      language: 'rust',
      summary: 'macOS Tahoe Liquid Glass rechtermuisklik contextmenu (Direct2D + DirectComposition) met slagschaduw, Fresnel-rand, vectoriconen, inline Dock-positie switcher en sneltoets-badges',
      content: `use crate::render::glass::{
    draw_fresnel_light_beam, draw_gradient_tile, draw_soft_drop_shadow, draw_text_line,
    make_text_format, pt, rect_contains, rect_f, rgba, D2dSurface, WM_MOUSELEAVE_CODE,
};
use crate::settings::{resolve_tint_rgb, DockPlacement, DockSettings};
use crate::state::{
    browse_and_pin_app, current_settings, exit_macdock_cleanly, notify_docks_refresh_running,
    on_context_menu_closed, open_app_picker_window, open_settings_window, pin_app_path,
    toggle_spotlight_window, update_settings, WM_APP_SETTINGS_CHANGED,
};
use crate::win32::backdrop::{apply_window_backdrop, BackdropMode};
use crate::win32::monitors::enumerate_monitors;
use crate::win32::shell_launch::{launch_target, open_windows_search};
use crate::win32::system_services::{close_app_gracefully, empty_recycle_bin, force_quit_app};
use crate::win32::taskbar::restore_all_taskbars_safe;
use windows::core::{w, Result};
use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, RECT, WPARAM};
use windows::Win32::Graphics::Direct2D::Common::{D2D1_COLOR_F, D2D1_GRADIENT_STOP, D2D_RECT_F};
use windows::Win32::Graphics::Direct2D::{
    ID2D1DeviceContext, ID2D1RenderTarget, D2D1_ELLIPSE, D2D1_EXTEND_MODE_CLAMP, D2D1_GAMMA_2_2,
    D2D1_LINEAR_GRADIENT_BRUSH_PROPERTIES, D2D1_ROUNDED_RECT,
};
use windows::Win32::Graphics::DirectWrite::{
    IDWriteTextFormat, DWRITE_TEXT_ALIGNMENT_CENTER, DWRITE_TEXT_ALIGNMENT_LEADING,
    DWRITE_TEXT_ALIGNMENT_TRAILING,
};
use windows::Win32::Graphics::Gdi::ValidateRect;
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::Input::KeyboardAndMouse::{
    TrackMouseEvent, TME_LEAVE, TRACKMOUSEEVENT, VK_DOWN, VK_ESCAPE, VK_RETURN, VK_SPACE, VK_UP,
};
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DestroyWindow, GetWindowLongPtrW, GetWindowRect, IsWindow,
    LoadCursorW, PostMessageW, RegisterClassExW, SetCursor, SetForegroundWindow,
    SetWindowLongPtrW, ShowWindow, CS_HREDRAW, CS_VREDRAW, GWLP_USERDATA, IDC_ARROW, IDC_HAND,
    SW_SHOW, WM_ACTIVATE, WM_CLOSE, WM_DESTROY, WM_KEYDOWN, WM_LBUTTONUP, WM_MOUSEMOVE,
    WM_NCHITTEST, WM_PAINT, WM_RBUTTONUP, WM_SETCURSOR, WNDCLASSEXW, WS_EX_NOREDIRECTIONBITMAP,
    WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_POPUP,
};

const MENU_PAD_X: f32 = 16.0;
const MENU_PAD_TOP: f32 = 12.0;
const MENU_PAD_BOTTOM: f32 = 20.0;
const CARD_W: f32 = 304.0;
const CARD_RADIUS: f32 = 14.0;
const HEADER_H: f32 = 38.0;
const ROW_H: f32 = 32.0;
const PLACEMENT_BAR_H: f32 = 56.0;
const SEP_H: f32 = 11.0;
const INNER_PAD_Y: f32 = 7.0;

#[derive(Clone)]
pub enum ContextMenuAction {
    OpenSpotlight,
    OpenWindowsSearch,
    OpenSettings,
    OpenAppPicker,
    BrowseApp,
    MovePlacement(DockPlacement),
    ToggleDarkMode,
    ToggleHideTaskbar,
    RestoreTaskbar,
    ExitMacDock,
    UnpinItem(usize),
    PinRunning { name: String, path: String },
    QuitApp { target_exe: String, hwnd: Option<isize> },
    ForceQuitApp { target_exe: String, pid: Option<u32> },
    OpenTrash,
    EmptyTrash,
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum MenuIconKind {
    Search,
    Settings,
    AddApp,
    Browse,
    RestoreTaskbar,
    ToggleTaskbar,
    Exit,
    CloseApp,
    ForceQuit,
    Unpin,
    Pin,
    TrashOpen,
    TrashEmpty,
    Theme,
}

#[derive(Clone)]
pub enum ContextMenuEntry {
    Item {
        label: String,
        shortcut: Option<String>,
        icon: MenuIconKind,
        destructive: bool,
        action: ContextMenuAction,
    },
    PlacementBar {
        current: DockPlacement,
    },
    Separator,
}

struct HitZone {
    rect: D2D_RECT_F,
    action: ContextMenuAction,
    entry_index: usize,
    segment_index: Option<usize>,
}

struct ContextMenuState {
    hwnd: HWND,
    owner_hwnd: HWND,
    dpi_scale: f64,
    settings: DockSettings,
    header_title: String,
    header_badge: String,
    entries: Vec<ContextMenuEntry>,
    card_rect: D2D_RECT_F,
    surface: D2dSurface,
    header_fmt: IDWriteTextFormat,
    badge_fmt: IDWriteTextFormat,
    item_fmt: IDWriteTextFormat,
    shortcut_fmt: IDWriteTextFormat,
    caption_fmt: IDWriteTextFormat,
    segment_fmt: IDWriteTextFormat,
    hits: Vec<HitZone>,
    hovered_hit: Option<usize>,
    tracking_mouse: bool,
}

pub struct TahoeContextMenuWindow {
    hwnd: HWND,
}

impl TahoeContextMenuWindow {
    pub fn create(
        owner_hwnd: HWND,
        anchor_x_px: i32,
        anchor_y_px: i32,
        header_title: String,
        header_badge: String,
        entries: Vec<ContextMenuEntry>,
        settings: DockSettings,
    ) -> Result<Self> {
        unsafe {
            let hinstance = GetModuleHandleW(None)?;
            let class_name = w!("MacDockRustTahoeContextMenu");
            let arrow = LoadCursorW(None, IDC_ARROW).unwrap_or_default();
            let wc = WNDCLASSEXW {
                cbSize: std::mem::size_of::<WNDCLASSEXW>() as u32,
                style: CS_HREDRAW | CS_VREDRAW,
                lpfnWndProc: Some(context_menu_wnd_proc),
                hInstance: hinstance.into(),
                hCursor: arrow,
                lpszClassName: class_name,
                ..Default::default()
            };
            let _ = RegisterClassExW(&wc);

            let monitors = enumerate_monitors();
            let monitor = monitors
                .iter()
                .find(|m| {
                    anchor_x_px >= m.bounds.left
                        && anchor_x_px < m.bounds.left + m.bounds.width
                        && anchor_y_px >= m.bounds.top
                        && anchor_y_px < m.bounds.top + m.bounds.height
                })
                .or_else(|| monitors.iter().find(|m| m.is_primary))
                .or_else(|| monitors.first());

            let dpi_scale = monitor
                .map(|m| (m.dpi_scale_percent as f64 / 100.0).max(1.0))
                .unwrap_or(1.0);

            let card_h = measure_card_height(&entries);
            let win_w_dip = CARD_W + MENU_PAD_X * 2.0;
            let win_h_dip = card_h + MENU_PAD_TOP + MENU_PAD_BOTTOM;
            let card_w_px = (CARD_W as f64 * dpi_scale).round() as i32;
            let card_h_px = (card_h as f64 * dpi_scale).round() as i32;
            let win_w_px = (win_w_dip as f64 * dpi_scale).round() as i32;
            let win_h_px = (win_h_dip as f64 * dpi_scale).round() as i32;
            let pad_x_px = (MENU_PAD_X as f64 * dpi_scale).round() as i32;
            let pad_top_px = (MENU_PAD_TOP as f64 * dpi_scale).round() as i32;
            let edge_margin = (10.0 * dpi_scale).round() as i32;

            let (card_x_px, card_y_px) = if let Some(m) = monitor {
                let min_x = m.bounds.left + edge_margin;
                let max_x = (m.bounds.left + m.bounds.width - card_w_px - edge_margin).max(min_x);
                let raw_x = if anchor_x_px + card_w_px + edge_margin <= m.bounds.left + m.bounds.width
                {
                    anchor_x_px + 4
                } else {
                    anchor_x_px - card_w_px - 6
                };

                let min_y = m.bounds.top + edge_margin;
                let max_y = (m.bounds.top + m.bounds.height - card_h_px - edge_margin).max(min_y);
                let raw_y = if anchor_y_px + card_h_px + edge_margin <= m.bounds.top + m.bounds.height
                {
                    anchor_y_px + 4
                } else {
                    anchor_y_px - card_h_px - 6
                };
                (raw_x.clamp(min_x, max_x), raw_y.clamp(min_y, max_y))
            } else {
                (anchor_x_px, anchor_y_px)
            };

            let win_x_px = card_x_px - pad_x_px;
            let win_y_px = card_y_px - pad_top_px;

            let hwnd = CreateWindowExW(
                WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOREDIRECTIONBITMAP,
                class_name,
                w!("MacDock Menu"),
                WS_POPUP,
                win_x_px,
                win_y_px,
                win_w_px,
                win_h_px,
                None,
                None,
                hinstance,
                None,
            )?;

            let surface = D2dSurface::create(hwnd, win_w_px as u32, win_h_px as u32, dpi_scale)?;
            let header_fmt =
                make_text_format(&surface.dwrite, 13.0, 2, DWRITE_TEXT_ALIGNMENT_LEADING)?;
            let badge_fmt =
                make_text_format(&surface.dwrite, 10.5, 1, DWRITE_TEXT_ALIGNMENT_TRAILING)?;
            let item_fmt =
                make_text_format(&surface.dwrite, 12.4, 1, DWRITE_TEXT_ALIGNMENT_LEADING)?;
            let shortcut_fmt =
                make_text_format(&surface.dwrite, 10.8, 0, DWRITE_TEXT_ALIGNMENT_TRAILING)?;
            let caption_fmt =
                make_text_format(&surface.dwrite, 10.2, 2, DWRITE_TEXT_ALIGNMENT_LEADING)?;
            let segment_fmt =
                make_text_format(&surface.dwrite, 11.6, 1, DWRITE_TEXT_ALIGNMENT_CENTER)?;

            let card_rect = rect_f(
                MENU_PAD_X,
                MENU_PAD_TOP,
                MENU_PAD_X + CARD_W,
                MENU_PAD_TOP + card_h,
            );

            let mut st = Box::new(ContextMenuState {
                hwnd,
                owner_hwnd,
                dpi_scale,
                settings,
                header_title,
                header_badge,
                entries,
                card_rect,
                surface,
                header_fmt,
                badge_fmt,
                item_fmt,
                shortcut_fmt,
                caption_fmt,
                segment_fmt,
                hits: Vec::new(),
                hovered_hit: None,
                tracking_mouse: false,
            });

            st.apply_backdrop();
            st.rebuild_hit_zones();
            st.render();

            let raw = Box::into_raw(st);
            SetWindowLongPtrW(hwnd, GWLP_USERDATA, raw as isize);

            let _ = ShowWindow(hwnd, SW_SHOW);
            let _ = SetForegroundWindow(hwnd);
            Ok(Self { hwnd })
        }
    }

    pub fn hwnd(&self) -> HWND {
        self.hwnd
    }
}

impl Drop for TahoeContextMenuWindow {
    fn drop(&mut self) {
        unsafe {
            if !self.hwnd.0.is_null() && IsWindow(self.hwnd).as_bool() {
                let _ = DestroyWindow(self.hwnd);
            }
        }
    }
}

fn measure_card_height(entries: &[ContextMenuEntry]) -> f32 {
    let mut h = HEADER_H + INNER_PAD_Y * 2.0;
    for entry in entries {
        h += match entry {
            ContextMenuEntry::Item { .. } => ROW_H + 2.0,
            ContextMenuEntry::PlacementBar { .. } => PLACEMENT_BAR_H,
            ContextMenuEntry::Separator => SEP_H,
        };
    }
    h
}

impl ContextMenuState {
    unsafe fn apply_backdrop(&self) {
        let tint = resolve_tint_rgb(
            &self.settings.dock_tint,
            &self.settings.custom_tint_hex,
            self.settings.dark_mode,
        );
        apply_window_backdrop(
            self.hwnd,
            BackdropMode::ClearTransparent,
            &self.settings.glass_material,
            self.settings.dark_mode,
            false,
            tint,
        );
    }

    fn rebuild_hit_zones(&mut self) {
        self.hits.clear();
        let card = self.card_rect;
        let mut y = card.top + HEADER_H + INNER_PAD_Y;

        for (idx, entry) in self.entries.iter().enumerate() {
            match entry {
                ContextMenuEntry::Item { action, .. } => {
                    let r = rect_f(card.left + 7.0, y, card.right - 7.0, y + ROW_H);
                    self.hits.push(HitZone {
                        rect: r,
                        action: action.clone(),
                        entry_index: idx,
                        segment_index: None,
                    });
                    y += ROW_H + 2.0;
                }
                ContextMenuEntry::PlacementBar { .. } => {
                    let tray_l = card.left + 10.0;
                    let tray_r = card.right - 10.0;
                    let seg_y0 = y + 21.0;
                    let seg_y1 = y + 49.0;
                    let seg_w = (tray_r - tray_l - 10.0) / 4.0;
                    let placements = [
                        DockPlacement::Bottom,
                        DockPlacement::Top,
                        DockPlacement::Left,
                        DockPlacement::Right,
                    ];
                    for (si, pl) in placements.iter().enumerate() {
                        let sx = tray_l + 2.0 + si as f32 * (seg_w + 2.0);
                        let sr = rect_f(sx, seg_y0, sx + seg_w, seg_y1);
                        self.hits.push(HitZone {
                            rect: sr,
                            action: ContextMenuAction::MovePlacement(*pl),
                            entry_index: idx,
                            segment_index: Some(si),
                        });
                    }
                    y += PLACEMENT_BAR_H;
                }
                ContextMenuEntry::Separator => {
                    y += SEP_H;
                }
            }
        }
    }

    fn hit_test(&self, x: f32, y: f32) -> Option<usize> {
        for (i, h) in self.hits.iter().enumerate() {
            if rect_contains(h.rect, x, y) {
                return Some(i);
            }
        }
        None
    }

    fn step_keyboard_selection(&mut self, delta: isize) {
        if self.hits.is_empty() {
            return;
        }
        let len = self.hits.len() as isize;
        let next = match self.hovered_hit {
            Some(cur) => (cur as isize + delta).rem_euclid(len) as usize,
            None => {
                if delta >= 0 {
                    0
                } else {
                    self.hits.len() - 1
                }
            }
        };
        self.hovered_hit = Some(next);
    }

    unsafe fn render(&self) {
        let ctx = &self.surface.d2d_context;
        let dark = self.settings.dark_mode;
        let is_liquid = self
            .settings
            .glass_material
            .eq_ignore_ascii_case("liquid-glass");
        let card = self.card_rect;

        ctx.BeginDraw();
        ctx.Clear(Some(&rgba(0.0, 0.0, 0.0, 0.0)));

        // 1. Zwevende slagschaduw (minimaal 'soft', of 'deep' bij diepe schaduw-instelling)
        let shadow_mode = if self.settings.shadow_intensity.eq_ignore_ascii_case("deep") {
            "deep"
        } else {
            "soft"
        };
        draw_soft_drop_shadow(ctx, card, CARD_RADIUS, is_liquid, shadow_mode);

        // 2. Tahoe Liquid Glass menupaneel (diep saffierglas gemengd met gekozen glastint)
        let (tr, tg, tb) = resolve_tint_rgb(
            &self.settings.dock_tint,
            &self.settings.custom_tint_hex,
            dark,
        );
        let eff_op = (self.settings.opacity as f32).clamp(0.55, 0.98);
        let (base_r, base_g, base_b, top_a, bot_a) = if dark {
            (
                (14.0 / 255.0) * 0.72 + tr * 0.28,
                (21.0 / 255.0) * 0.72 + tg * 0.28,
                (36.0 / 255.0) * 0.72 + tb * 0.28,
                (0.86 + (eff_op - 0.55) * 0.20).clamp(0.86, 0.95),
                (0.91 + (eff_op - 0.55) * 0.14).clamp(0.91, 0.97),
            )
        } else {
            (
                (246.0 / 255.0) * 0.76 + tr * 0.24,
                (249.0 / 255.0) * 0.76 + tg * 0.24,
                (254.0 / 255.0) * 0.76 + tb * 0.24,
                (0.90 + (eff_op - 0.55) * 0.14).clamp(0.90, 0.96),
                (0.93 + (eff_op - 0.55) * 0.10).clamp(0.93, 0.98),
            )
        };

        let card_rr = D2D1_ROUNDED_RECT {
            rect: card,
            radiusX: CARD_RADIUS,
            radiusY: CARD_RADIUS,
        };
        let bg_stops = [
            D2D1_GRADIENT_STOP {
                position: 0.0,
                color: rgba(base_r, base_g, base_b, top_a),
            },
            D2D1_GRADIENT_STOP {
                position: 1.0,
                color: rgba(
                    (base_r * 0.88).clamp(0.0, 1.0),
                    (base_g * 0.88).clamp(0.0, 1.0),
                    (base_b * 0.92).clamp(0.0, 1.0),
                    bot_a,
                ),
            },
        ];
        if let Ok(sc) = ID2D1RenderTarget::CreateGradientStopCollection(
            ctx,
            &bg_stops,
            D2D1_GAMMA_2_2,
            D2D1_EXTEND_MODE_CLAMP,
        ) {
            let props = D2D1_LINEAR_GRADIENT_BRUSH_PROPERTIES {
                startPoint: pt(card.left, card.top),
                endPoint: pt(card.left + 48.0, card.bottom),
            };
            if let Ok(gb) = ctx.CreateLinearGradientBrush(&props, None, &sc) {
                ctx.FillRoundedRectangle(&card_rr, &gb);
            }
        }

        // Subtiele optische Liquid Glass specular glans en onderste caustiek
        if is_liquid {
            let sheen_stops = [
                D2D1_GRADIENT_STOP {
                    position: 0.0,
                    color: rgba(1.0, 1.0, 1.0, if dark { 0.13 } else { 0.36 }),
                },
                D2D1_GRADIENT_STOP {
                    position: 0.22,
                    color: rgba(1.0, 1.0, 1.0, 0.0),
                },
                D2D1_GRADIENT_STOP {
                    position: 0.78,
                    color: rgba(0.49, 0.83, 0.99, 0.0),
                },
                D2D1_GRADIENT_STOP {
                    position: 1.0,
                    color: rgba(0.40, 0.91, 0.98, if dark { 0.08 } else { 0.12 }),
                },
            ];
            if let Ok(sc) = ID2D1RenderTarget::CreateGradientStopCollection(
                ctx,
                &sheen_stops,
                D2D1_GAMMA_2_2,
                D2D1_EXTEND_MODE_CLAMP,
            ) {
                let cx = (card.left + card.right) * 0.5;
                let props = D2D1_LINEAR_GRADIENT_BRUSH_PROPERTIES {
                    startPoint: pt(cx, card.top),
                    endPoint: pt(cx, card.bottom),
                };
                if let Ok(sb) = ctx.CreateLinearGradientBrush(&props, None, &sc) {
                    ctx.FillRoundedRectangle(&card_rr, &sb);
                }
            }
        }

        // Bovenste Fresnel lichtstraal
        draw_fresnel_light_beam(
            ctx,
            card.left + CARD_RADIUS,
            card.right - CARD_RADIUS,
            card.top + 1.0,
            1.35,
            dark,
        );

        // Buitenste chromatische glasrand + subtiele binnenste glansrand
        let outer_rr = D2D1_ROUNDED_RECT {
            rect: rect_f(
                card.left + 0.6,
                card.top + 0.6,
                card.right - 0.6,
                card.bottom - 0.6,
            ),
            radiusX: CARD_RADIUS,
            radiusY: CARD_RADIUS,
        };
        if is_liquid {
            let rim_stops = [
                D2D1_GRADIENT_STOP {
                    position: 0.0,
                    color: rgba(1.0, 1.0, 1.0, if dark { 0.42 } else { 0.86 }),
                },
                D2D1_GRADIENT_STOP {
                    position: 0.36,
                    color: rgba(0.73, 0.90, 0.99, if dark { 0.32 } else { 0.55 }),
                },
                D2D1_GRADIENT_STOP {
                    position: 0.68,
                    color: rgba(1.0, 1.0, 1.0, if dark { 0.18 } else { 0.48 }),
                },
                D2D1_GRADIENT_STOP {
                    position: 0.88,
                    color: rgba(0.91, 0.47, 0.98, if dark { 0.24 } else { 0.34 }),
                },
                D2D1_GRADIENT_STOP {
                    position: 1.0,
                    color: rgba(0.40, 0.91, 0.98, if dark { 0.36 } else { 0.50 }),
                },
            ];
            if let Ok(rsc) = ID2D1RenderTarget::CreateGradientStopCollection(
                ctx,
                &rim_stops,
                D2D1_GAMMA_2_2,
                D2D1_EXTEND_MODE_CLAMP,
            ) {
                let props = D2D1_LINEAR_GRADIENT_BRUSH_PROPERTIES {
                    startPoint: pt(card.left, card.top),
                    endPoint: pt(card.right, card.bottom),
                };
                if let Ok(rb) = ctx.CreateLinearGradientBrush(&props, None, &rsc) {
                    ctx.DrawRoundedRectangle(&outer_rr, &rb, 1.15, None);
                }
            }
        } else {
            let rim_col = if dark {
                rgba(1.0, 1.0, 1.0, 0.22)
            } else {
                rgba(0.08, 0.14, 0.24, 0.16)
            };
            if let Ok(rb) = ctx.CreateSolidColorBrush(&rim_col, None) {
                ctx.DrawRoundedRectangle(&outer_rr, &rb, 1.0, None);
            }
        }

        let fg = if dark {
            rgba(0.96, 0.98, 1.0, 0.96)
        } else {
            rgba(0.08, 0.12, 0.18, 0.95)
        };
        let muted = if dark {
            rgba(0.74, 0.83, 0.94, 0.72)
        } else {
            rgba(0.28, 0.35, 0.46, 0.78)
        };
        let sep_col = if dark {
            rgba(1.0, 1.0, 1.0, 0.12)
        } else {
            rgba(0.08, 0.14, 0.24, 0.10)
        };

        // 3. Header balk (MacDock-gem + titel + subtiele context-badge)
        let gem_rect = rect_f(
            card.left + 13.0,
            card.top + 11.0,
            card.left + 29.0,
            card.top + 27.0,
        );
        draw_gradient_tile(
            ctx,
            gem_rect,
            4.5,
            rgba(0.22, 0.74, 0.97, 0.98),
            rgba(0.51, 0.55, 0.97, 0.98),
        );
        draw_text_line(
            ctx,
            &self.header_fmt,
            &self.header_title,
            rect_f(
                card.left + 36.0,
                card.top + 4.0,
                card.right - 92.0,
                card.top + HEADER_H - 2.0,
            ),
            fg,
        );
        if !self.header_badge.is_empty() {
            draw_text_line(
                ctx,
                &self.badge_fmt,
                &self.header_badge,
                rect_f(
                    card.right - 96.0,
                    card.top + 4.0,
                    card.right - 13.0,
                    card.top + HEADER_H - 2.0,
                ),
                muted,
            );
        }
        if let Ok(sb) = ctx.CreateSolidColorBrush(&sep_col, None) {
            ctx.DrawLine(
                pt(card.left + 10.0, card.top + HEADER_H),
                pt(card.right - 10.0, card.top + HEADER_H),
                &sb,
                1.0,
                None,
            );
        }

        // 4. Menu-items, Dock-positie switcher en scheidingslijnen
        let hovered_entry = self.hovered_hit.and_then(|hi| self.hits.get(hi));
        let mut y = card.top + HEADER_H + INNER_PAD_Y;

        for (idx, entry) in self.entries.iter().enumerate() {
            match entry {
                ContextMenuEntry::Item {
                    label,
                    shortcut,
                    icon,
                    destructive,
                    ..
                } => {
                    let r = rect_f(card.left + 7.0, y, card.right - 7.0, y + ROW_H);
                    let is_hovered = hovered_entry
                        .map(|h| h.entry_index == idx && h.segment_index.is_none())
                        .unwrap_or(false);

                    if is_hovered {
                        let hover_bg = if *destructive {
                            rgba(0.88, 0.22, 0.34, 0.90)
                        } else {
                            rgba(0.16, 0.60, 0.95, 0.90)
                        };
                        let hover_rr = D2D1_ROUNDED_RECT {
                            rect: r,
                            radiusX: 8.5,
                            radiusY: 8.5,
                        };
                        if let Ok(hb) = ctx.CreateSolidColorBrush(&hover_bg, None) {
                            ctx.FillRoundedRectangle(&hover_rr, &hb);
                        }
                        if let Ok(hr) =
                            ctx.CreateSolidColorBrush(&rgba(1.0, 1.0, 1.0, 0.28), None)
                        {
                            ctx.DrawRoundedRectangle(&hover_rr, &hr, 0.9, None);
                        }
                    }

                    let text_col = if is_hovered {
                        rgba(1.0, 1.0, 1.0, 0.98)
                    } else if *destructive {
                        if dark {
                            rgba(0.99, 0.48, 0.56, 0.96)
                        } else {
                            rgba(0.84, 0.14, 0.26, 0.96)
                        }
                    } else {
                        fg
                    };

                    let icon_col = if is_hovered {
                        rgba(1.0, 1.0, 1.0, 0.98)
                    } else if *destructive {
                        text_col
                    } else if matches!(icon, MenuIconKind::Settings | MenuIconKind::AddApp | MenuIconKind::Pin) {
                        if dark {
                            rgba(0.36, 0.78, 0.99, 0.95)
                        } else {
                            rgba(0.10, 0.50, 0.88, 0.95)
                        }
                    } else {
                        muted
                    };

                    let icon_cx = r.left + 17.0;
                    let icon_cy = (r.top + r.bottom) * 0.5;
                    draw_menu_icon(ctx, *icon, icon_cx, icon_cy, icon_col);

                    let right_edge = if shortcut.is_some() {
                        r.right - 92.0
                    } else {
                        r.right - 10.0
                    };
                    draw_text_line(
                        ctx,
                        &self.item_fmt,
                        label,
                        rect_f(r.left + 34.0, r.top, right_edge, r.bottom),
                        text_col,
                    );

                    if let Some(sc_text) = shortcut {
                        let sc_col = if is_hovered {
                            rgba(1.0, 1.0, 1.0, 0.86)
                        } else {
                            muted
                        };
                        draw_text_line(
                            ctx,
                            &self.shortcut_fmt,
                            sc_text,
                            rect_f(r.right - 94.0, r.top, r.right - 10.0, r.bottom),
                            sc_col,
                        );
                    }

                    y += ROW_H + 2.0;
                }
                ContextMenuEntry::PlacementBar { current } => {
                    draw_text_line(
                        ctx,
                        &self.caption_fmt,
                        "DOCK-POSITIE",
                        rect_f(card.left + 14.0, y + 1.0, card.right - 14.0, y + 17.0),
                        muted,
                    );

                    let tray_rect = rect_f(card.left + 10.0, y + 19.0, card.right - 10.0, y + 51.0);
                    let tray_bg = if dark {
                        rgba(1.0, 1.0, 1.0, 0.06)
                    } else {
                        rgba(0.08, 0.14, 0.24, 0.07)
                    };
                    if let Ok(tb) = ctx.CreateSolidColorBrush(&tray_bg, None) {
                        ctx.FillRoundedRectangle(
                            &D2D1_ROUNDED_RECT {
                                rect: tray_rect,
                                radiusX: 9.0,
                                radiusY: 9.0,
                            },
                            &tb,
                        );
                    }

                    let seg_w = (tray_rect.right - tray_rect.left - 10.0) / 4.0;
                    let options = [
                        ("Onder", DockPlacement::Bottom),
                        ("Boven", DockPlacement::Top),
                        ("Links", DockPlacement::Left),
                        ("Rechts", DockPlacement::Right),
                    ];
                    for (si, (lbl, pl)) in options.iter().enumerate() {
                        let sx = tray_rect.left + 2.0 + si as f32 * (seg_w + 2.0);
                        let sr = rect_f(sx, tray_rect.top + 2.0, sx + seg_w, tray_rect.bottom - 2.0);
                        let active = *current == *pl;
                        let hovered = hovered_entry
                            .map(|h| h.entry_index == idx && h.segment_index == Some(si))
                            .unwrap_or(false);

                        if active || hovered {
                            let bg = if active {
                                rgba(0.16, 0.60, 0.95, 0.92)
                            } else if dark {
                                rgba(1.0, 1.0, 1.0, 0.13)
                            } else {
                                rgba(0.08, 0.14, 0.24, 0.12)
                            };
                            let srr = D2D1_ROUNDED_RECT {
                                rect: sr,
                                radiusX: 7.0,
                                radiusY: 7.0,
                            };
                            if let Ok(sb) = ctx.CreateSolidColorBrush(&bg, None) {
                                ctx.FillRoundedRectangle(&srr, &sb);
                            }
                            if active {
                                if let Ok(rb) =
                                    ctx.CreateSolidColorBrush(&rgba(1.0, 1.0, 1.0, 0.32), None)
                                {
                                    ctx.DrawRoundedRectangle(&srr, &rb, 0.85, None);
                                }
                            }
                        }

                        draw_text_line(
                            ctx,
                            &self.segment_fmt,
                            lbl,
                            sr,
                            if active {
                                rgba(1.0, 1.0, 1.0, 0.98)
                            } else if hovered {
                                fg
                            } else {
                                muted
                            },
                        );
                    }

                    y += PLACEMENT_BAR_H;
                }
                ContextMenuEntry::Separator => {
                    let sy = y + SEP_H * 0.5;
                    if let Ok(sb) = ctx.CreateSolidColorBrush(&sep_col, None) {
                        ctx.DrawLine(
                            pt(card.left + 12.0, sy),
                            pt(card.right - 12.0, sy),
                            &sb,
                            1.0,
                            None,
                        );
                    }
                    y += SEP_H;
                }
            }
        }

        let _ = ctx.EndDraw(None, None);
        self.surface.present();
    }
}

unsafe fn draw_menu_icon(
    ctx: &ID2D1DeviceContext,
    kind: MenuIconKind,
    cx: f32,
    cy: f32,
    color: D2D1_COLOR_F,
) {
    let Ok(brush) = ctx.CreateSolidColorBrush(&color, None) else {
        return;
    };
    match kind {
        MenuIconKind::Settings => {
            ctx.DrawEllipse(
                &D2D1_ELLIPSE {
                    point: pt(cx, cy),
                    radiusX: 4.2,
                    radiusY: 4.2,
                },
                &brush,
                1.4,
                None,
            );
            ctx.FillEllipse(
                &D2D1_ELLIPSE {
                    point: pt(cx, cy),
                    radiusX: 1.5,
                    radiusY: 1.5,
                },
                &brush,
            );
            for i in 0..6 {
                let ang = (i as f32) * std::f32::consts::PI / 3.0;
                ctx.DrawLine(
                    pt(cx + ang.cos() * 4.5, cy + ang.sin() * 4.5),
                    pt(cx + ang.cos() * 6.3, cy + ang.sin() * 6.3),
                    &brush,
                    1.5,
                    None,
                );
            }
        }
        MenuIconKind::AddApp => {
            ctx.DrawRoundedRectangle(
                &D2D1_ROUNDED_RECT {
                    rect: rect_f(cx - 5.5, cy - 5.5, cx + 5.5, cy + 5.5),
                    radiusX: 3.0,
                    radiusY: 3.0,
                },
                &brush,
                1.35,
                None,
            );
            ctx.DrawLine(pt(cx - 2.8, cy), pt(cx + 2.8, cy), &brush, 1.5, None);
            ctx.DrawLine(pt(cx, cy - 2.8), pt(cx, cy + 2.8), &brush, 1.5, None);
        }
        MenuIconKind::Browse => {
            ctx.DrawRoundedRectangle(
                &D2D1_ROUNDED_RECT {
                    rect: rect_f(cx - 6.0, cy - 3.5, cx + 6.0, cy + 5.0),
                    radiusX: 2.0,
                    radiusY: 2.0,
                },
                &brush,
                1.35,
                None,
            );
            ctx.DrawLine(pt(cx - 5.5, cy - 3.5), pt(cx - 1.5, cy - 5.5), &brush, 1.35, None);
            ctx.DrawLine(pt(cx - 1.5, cy - 5.5), pt(cx + 1.0, cy - 3.5), &brush, 1.35, None);
        }
        MenuIconKind::RestoreTaskbar | MenuIconKind::ToggleTaskbar => {
            ctx.DrawRoundedRectangle(
                &D2D1_ROUNDED_RECT {
                    rect: rect_f(cx - 6.0, cy - 4.8, cx + 6.0, cy + 4.8),
                    radiusX: 2.0,
                    radiusY: 2.0,
                },
                &brush,
                1.3,
                None,
            );
            ctx.DrawLine(pt(cx - 5.5, cy + 2.0), pt(cx + 5.5, cy + 2.0), &brush, 1.5, None);
            ctx.FillEllipse(
                &D2D1_ELLIPSE {
                    point: pt(cx, cy + 3.4),
                    radiusX: 1.0,
                    radiusY: 1.0,
                },
                &brush,
            );
        }
        MenuIconKind::Exit => {
            ctx.DrawEllipse(
                &D2D1_ELLIPSE {
                    point: pt(cx, cy + 0.5),
                    radiusX: 4.8,
                    radiusY: 4.8,
                },
                &brush,
                1.4,
                None,
            );
            ctx.DrawLine(pt(cx, cy - 6.0), pt(cx, cy - 0.5), &brush, 1.6, None);
        }
        MenuIconKind::CloseApp => {
            ctx.DrawEllipse(
                &D2D1_ELLIPSE {
                    point: pt(cx, cy),
                    radiusX: 5.4,
                    radiusY: 5.4,
                },
                &brush,
                1.35,
                None,
            );
            ctx.DrawLine(pt(cx - 2.6, cy - 2.6), pt(cx + 2.6, cy + 2.6), &brush, 1.45, None);
            ctx.DrawLine(pt(cx + 2.6, cy - 2.6), pt(cx - 2.6, cy + 2.6), &brush, 1.45, None);
        }
        MenuIconKind::ForceQuit => {
            // Waarschuwings-stop icoon (achthoek/ruit + uitroepteken) voor geforceerd afsluiten
            ctx.DrawRoundedRectangle(
                &D2D1_ROUNDED_RECT {
                    rect: rect_f(cx - 5.5, cy - 5.5, cx + 5.5, cy + 5.5),
                    radiusX: 2.8,
                    radiusY: 2.8,
                },
                &brush,
                1.45,
                None,
            );
            ctx.DrawLine(pt(cx, cy - 3.0), pt(cx, cy + 0.8), &brush, 1.65, None);
            ctx.FillEllipse(
                &D2D1_ELLIPSE {
                    point: pt(cx, cy + 3.0),
                    radiusX: 1.0,
                    radiusY: 1.0,
                },
                &brush,
            );
        }
        MenuIconKind::Unpin => {
            ctx.DrawLine(pt(cx - 4.2, cy - 4.2), pt(cx + 4.2, cy + 4.2), &brush, 1.6, None);
            ctx.DrawLine(pt(cx + 4.2, cy - 4.2), pt(cx - 4.2, cy + 4.2), &brush, 1.6, None);
        }
        MenuIconKind::Pin => {
            ctx.FillEllipse(
                &D2D1_ELLIPSE {
                    point: pt(cx, cy - 2.6),
                    radiusX: 3.0,
                    radiusY: 3.0,
                },
                &brush,
            );
            ctx.DrawLine(pt(cx, cy + 0.2), pt(cx, cy + 5.8), &brush, 1.6, None);
        }
        MenuIconKind::TrashOpen | MenuIconKind::TrashEmpty => {
            ctx.DrawLine(pt(cx - 5.5, cy - 3.8), pt(cx + 5.5, cy - 3.8), &brush, 1.4, None);
            ctx.DrawLine(pt(cx - 2.2, cy - 5.6), pt(cx + 2.2, cy - 5.6), &brush, 1.4, None);
            ctx.DrawRoundedRectangle(
                &D2D1_ROUNDED_RECT {
                    rect: rect_f(cx - 4.4, cy - 3.4, cx + 4.4, cy + 5.2),
                    radiusX: 1.6,
                    radiusY: 1.6,
                },
                &brush,
                1.35,
                None,
            );
            ctx.DrawLine(pt(cx - 1.5, cy - 1.0), pt(cx - 1.5, cy + 3.0), &brush, 1.1, None);
            ctx.DrawLine(pt(cx + 1.5, cy - 1.0), pt(cx + 1.5, cy + 3.0), &brush, 1.1, None);
        }
        MenuIconKind::Search => {
            ctx.DrawEllipse(
                &D2D1_ELLIPSE {
                    point: pt(cx - 1.2, cy - 1.2),
                    radiusX: 3.8,
                    radiusY: 3.8,
                },
                &brush,
                1.5,
                None,
            );
            ctx.DrawLine(
                pt(cx + 1.6, cy + 1.6),
                pt(cx + 4.8, cy + 4.8),
                &brush,
                1.6,
                None,
            );
        }
        MenuIconKind::Theme => {
            ctx.DrawEllipse(
                &D2D1_ELLIPSE {
                    point: pt(cx, cy),
                    radiusX: 4.8,
                    radiusY: 4.8,
                },
                &brush,
                1.4,
                None,
            );
            ctx.FillEllipse(
                &D2D1_ELLIPSE {
                    point: pt(cx - 1.2, cy),
                    radiusX: 2.2,
                    radiusY: 2.2,
                },
                &brush,
            );
        }
    }
}

fn execute_context_menu_action(action: ContextMenuAction, owner_hwnd: HWND) {
    match action {
        ContextMenuAction::OpenSpotlight => toggle_spotlight_window(None),
        ContextMenuAction::OpenWindowsSearch => open_windows_search(),
        ContextMenuAction::OpenSettings => open_settings_window(),
        ContextMenuAction::OpenAppPicker => open_app_picker_window(),
        ContextMenuAction::BrowseApp => browse_and_pin_app(owner_hwnd),
        ContextMenuAction::MovePlacement(pl) => {
            update_settings(|s| s.move_with_floating_margin(pl));
        }
        ContextMenuAction::ToggleDarkMode => {
            update_settings(|s| s.dark_mode = !s.dark_mode);
        }
        ContextMenuAction::ToggleHideTaskbar => {
            update_settings(|s| s.hide_windows_taskbar = !s.hide_windows_taskbar);
        }
        ContextMenuAction::RestoreTaskbar => {
            restore_all_taskbars_safe();
            update_settings(|s| s.hide_windows_taskbar = false);
        }
        ContextMenuAction::ExitMacDock => exit_macdock_cleanly(),
        ContextMenuAction::UnpinItem(pidx) => {
            update_settings(|s| {
                if pidx < s.pinned_items.len() {
                    s.pinned_items.remove(pidx);
                }
            });
        }
        ContextMenuAction::PinRunning { name, path } => {
            pin_app_path(&path, Some(&name));
        }
        ContextMenuAction::QuitApp { target_exe, hwnd } => {
            let fallback = hwnd.map(|h| HWND(h as *mut core::ffi::c_void));
            let _ = close_app_gracefully(&target_exe, fallback);
            notify_docks_refresh_running();
        }
        ContextMenuAction::ForceQuitApp { target_exe, pid } => {
            let _ = force_quit_app(&target_exe, pid);
            notify_docks_refresh_running();
        }
        ContextMenuAction::OpenTrash => {
            launch_target("shell:RecycleBinFolder", None, None);
        }
        ContextMenuAction::EmptyTrash => {
            empty_recycle_bin(owner_hwnd);
            if !owner_hwnd.0.is_null() {
                unsafe {
                    let _ = PostMessageW(owner_hwnd, WM_APP_SETTINGS_CHANGED, WPARAM(0), LPARAM(0));
                }
            }
        }
    }
}

unsafe extern "system" fn context_menu_wnd_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    let ptr = GetWindowLongPtrW(hwnd, GWLP_USERDATA) as *mut ContextMenuState;
    match msg {
        WM_NCHITTEST => {
            if !ptr.is_null() {
                let st = &*ptr;
                let mut rc = RECT::default();
                if GetWindowRect(hwnd, &mut rc).is_ok() {
                    let sx = ((lparam.0 & 0xFFFF) as i16) as i32;
                    let sy = (((lparam.0 >> 16) & 0xFFFF) as i16) as i32;
                    let dpi = st.dpi_scale as f32;
                    let lx = (sx - rc.left) as f32 / dpi;
                    let ly = (sy - rc.top) as f32 / dpi;
                    if rect_contains(st.card_rect, lx, ly) {
                        return LRESULT(1); // HTCLIENT
                    }
                    return LRESULT(-1); // HTTRANSPARENT
                }
            }
            LRESULT(1)
        }
        WM_SETCURSOR => {
            let desired = if !ptr.is_null() && (*ptr).hovered_hit.is_some() {
                IDC_HAND
            } else {
                IDC_ARROW
            };
            if let Ok(cur) = LoadCursorW(None, desired) {
                SetCursor(cur);
            }
            LRESULT(1)
        }
        WM_PAINT => {
            let _ = ValidateRect(hwnd, None);
            if !ptr.is_null() {
                (*ptr).render();
            }
            LRESULT(0)
        }
        WM_APP_SETTINGS_CHANGED => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                st.settings = current_settings();
                st.apply_backdrop();
                st.render();
            }
            LRESULT(0)
        }
        WM_ACTIVATE => {
            if (wparam.0 & 0xFFFF) == 0 {
                let _ = PostMessageW(hwnd, WM_CLOSE, WPARAM(0), LPARAM(0));
            }
            LRESULT(0)
        }
        WM_MOUSEMOVE => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                if !st.tracking_mouse {
                    let mut tme = TRACKMOUSEEVENT {
                        cbSize: std::mem::size_of::<TRACKMOUSEEVENT>() as u32,
                        dwFlags: TME_LEAVE,
                        hwndTrack: hwnd,
                        dwHoverTime: 0,
                    };
                    let _ = TrackMouseEvent(&mut tme);
                    st.tracking_mouse = true;
                }
                let dpi = st.dpi_scale as f32;
                let x = ((lparam.0 & 0xFFFF) as i16) as f32 / dpi;
                let y = (((lparam.0 >> 16) & 0xFFFF) as i16) as f32 / dpi;
                let next = st.hit_test(x, y);
                if next != st.hovered_hit {
                    st.hovered_hit = next;
                    st.render();
                }
            }
            LRESULT(0)
        }
        WM_MOUSELEAVE_CODE => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                st.tracking_mouse = false;
                if st.hovered_hit.is_some() {
                    st.hovered_hit = None;
                    st.render();
                }
            }
            LRESULT(0)
        }
        WM_LBUTTONUP => {
            if !ptr.is_null() {
                let st = &*ptr;
                let dpi = st.dpi_scale as f32;
                let x = ((lparam.0 & 0xFFFF) as i16) as f32 / dpi;
                let y = (((lparam.0 >> 16) & 0xFFFF) as i16) as f32 / dpi;
                let picked = st.hit_test(x, y).map(|i| (st.hits[i].action.clone(), st.owner_hwnd));
                if let Some((action, owner)) = picked {
                    let _ = DestroyWindow(hwnd);
                    execute_context_menu_action(action, owner);
                }
            }
            LRESULT(0)
        }
        WM_RBUTTONUP => LRESULT(0),
        WM_KEYDOWN => {
            if !ptr.is_null() {
                if wparam.0 == VK_ESCAPE.0 as usize {
                    let _ = DestroyWindow(hwnd);
                } else if wparam.0 == VK_DOWN.0 as usize {
                    let st = &mut *ptr;
                    st.step_keyboard_selection(1);
                    st.render();
                } else if wparam.0 == VK_UP.0 as usize {
                    let st = &mut *ptr;
                    st.step_keyboard_selection(-1);
                    st.render();
                } else if wparam.0 == VK_RETURN.0 as usize || wparam.0 == VK_SPACE.0 as usize {
                    let st = &*ptr;
                    let picked = st
                        .hovered_hit
                        .and_then(|i| st.hits.get(i))
                        .map(|h| (h.action.clone(), st.owner_hwnd));
                    if let Some((action, owner)) = picked {
                        let _ = DestroyWindow(hwnd);
                        execute_context_menu_action(action, owner);
                    }
                }
            }
            LRESULT(0)
        }
        WM_CLOSE => {
            let _ = DestroyWindow(hwnd);
            LRESULT(0)
        }
        WM_DESTROY => {
            if !ptr.is_null() {
                let _ = Box::from_raw(ptr);
                SetWindowLongPtrW(hwnd, GWLP_USERDATA, 0);
            }
            on_context_menu_closed();
            LRESULT(0)
        }
        _ => DefWindowProcW(hwnd, msg, wparam, lparam),
    }
}
`,
    },
  ];
}
