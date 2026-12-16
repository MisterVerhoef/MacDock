import type { RustProjectFile } from '../rustTemplates';

export function buildRustRenderWindowsFiles(): RustProjectFile[] {
  return [
    {
      path: 'src/render/d2d_settings.rs',
      language: 'rust',
      summary: 'macOS Tahoe Liquid Glass Instellingen-venster (Direct2D + Windows 11 Acrylic) met 4 tabs, 6 presets, sliders, toggles, tint-swatches en live mini-Dock preview',
      content: `use crate::render::glass::{
    draw_liquid_glass_panel, draw_mini_dock_preview, draw_slider_bar, draw_text_line,
    draw_toggle_switch, make_text_format, pt, rect_contains, rect_f, rgba, D2dSurface,
};
use crate::settings::{resolve_tint_rgb, DockPlacement, DockSettings};
use crate::state::{
    current_settings, on_settings_window_closed, open_app_picker_window, update_settings,
    WM_APP_SETTINGS_CHANGED,
};
use crate::win32::backdrop::apply_window_backdrop;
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
            if self.settings.glass_material.eq_ignore_ascii_case("solid") {
                "frosted"
            } else {
                &self.settings.glass_material
            },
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

        // Hoofd Tahoe Liquid Glass vensterpaneel
        let mut window_glass = self.settings.clone();
        if window_glass.glass_material.eq_ignore_ascii_case("solid") {
            window_glass.glass_material = "frosted".to_string();
        }
        draw_liquid_glass_panel(
            ctx,
            rect_f(0.0, 0.0, WIN_W_DIP, WIN_H_DIP),
            16.0,
            &window_glass,
            1.0,
        );

        // Linker zijbalk paneel
        let sb_bg = if dark {
            rgba(0.04, 0.07, 0.13, 0.36)
        } else {
            rgba(0.94, 0.97, 1.0, 0.44)
        };
        if let Ok(sb) = ctx.CreateSolidColorBrush(&sb_bg, None) {
            ctx.FillRectangle(&rect_f(0.0, 0.0, SIDEBAR_W, WIN_H_DIP), &sb);
        }
        if let Ok(div) = ctx.CreateSolidColorBrush(&card_rim, None) {
            ctx.DrawLine(pt(SIDEBAR_W, 0.0), pt(SIDEBAR_W, WIN_H_DIP), &div, 1.0, None);
            ctx.DrawLine(pt(SIDEBAR_W, HEADER_H), pt(WIN_W_DIP, HEADER_H), &div, 1.0, None);
        }

        // Zijbalk titel + Tahoe stoplichtstippen
        let dots = [
            (22.0f32, rgba(0.98, 0.38, 0.35, 0.95)),
            (38.0f32, rgba(0.98, 0.74, 0.20, 0.95)),
            (54.0f32, rgba(0.20, 0.80, 0.42, 0.95)),
        ];
        for (dx, col) in dots {
            if let Ok(db) = ctx.CreateSolidColorBrush(&col, None) {
                ctx.FillEllipse(
                    &D2D1_ELLIPSE {
                        point: pt(dx, 22.0),
                        radiusX: 5.5,
                        radiusY: 5.5,
                    },
                    &db,
                );
            }
        }
        draw_text_line(
            ctx,
            &self.title_fmt,
            "MacDock",
            rect_f(18.0, 44.0, SIDEBAR_W - 14.0, 68.0),
            fg,
        );
        draw_text_line(
            ctx,
            &self.small_fmt,
            "Tahoe Liquid Glass • Rust",
            rect_f(18.0, 68.0, SIDEBAR_W - 14.0, 86.0),
            muted,
        );

        // 4 Zijbalk-tabs
        let tabs: [(&str, (f32, f32, f32)); 4] = [
            ("Stijl & Glas", (0.22, 0.72, 0.98)),
            ("Vorm & Iconen", (0.60, 0.42, 0.98)),
            ("Beeldschermen", (0.18, 0.78, 0.58)),
            ("Taakbalk & Apps", (0.96, 0.58, 0.20)),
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
                rect_f(tr.left + 36.0, ty, tr.right - 8.0, ty + 36.0),
                if active { fg } else { muted },
            );
            self.hits.push(HitItem {
                rect: tr,
                action: HitAction::SelectTab(idx),
                scrollable: false,
            });
        }

        // Zijbalk onderkant: snelle Dock-positie switcher + acties
        draw_text_line(
            ctx,
            &self.small_fmt,
            "DOCK-POSITIE",
            rect_f(18.0, 446.0, SIDEBAR_W - 14.0, 464.0),
            muted,
        );
        let placements = [
            ("Onder", DockPlacement::Bottom),
            ("Links", DockPlacement::Left),
            ("Rechts", DockPlacement::Right),
        ];
        let seg_w = (SIDEBAR_W - 28.0 - 8.0) / 3.0;
        for (i, (lbl, pl)) in placements.iter().enumerate() {
            let sx = 14.0 + i as f32 * (seg_w + 4.0);
            let sr = rect_f(sx, 468.0, sx + seg_w, 498.0);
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
        let active_title = tabs[self.active_tab.min(3)].0;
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
            _ => {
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
      summary: 'Zwevend Liquid Glass MacDock Startmenu, App-kiezer (met Bladeren-dialoog) en zwevende Dock-tooltip pill',
      content: `use crate::dock_engine::StartMenuCategory;
use crate::render::glass::{
    draw_liquid_glass_panel, draw_text_line, make_text_format, rect_contains, rect_f, rgba,
    D2dSurface,
};
use crate::settings::{resolve_tint_rgb, DockPlacement, DockSettings};
use crate::state::{
    browse_and_pin_app, current_settings, on_app_picker_closed, on_start_menu_closed,
    pin_app_path, toggle_start_favorite, WM_APP_SETTINGS_CHANGED,
};
use crate::win32::backdrop::apply_window_backdrop;
use crate::win32::monitors::{enumerate_monitors, MonitorDescriptor};
use crate::win32::shell_launch::launch_target;
use crate::win32::system_services::AppCandidate;
use windows::core::{w, Result};
use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, RECT, WPARAM};
use windows::Win32::Graphics::Direct2D::Common::D2D_RECT_F;
use windows::Win32::Graphics::Direct2D::{
    D2D1_ANTIALIAS_MODE_PER_PRIMITIVE, D2D1_ROUNDED_RECT,
};
use windows::Win32::Graphics::DirectWrite::{
    IDWriteTextFormat, DWRITE_TEXT_ALIGNMENT_CENTER, DWRITE_TEXT_ALIGNMENT_LEADING,
};
use windows::Win32::Graphics::Gdi::ValidateRect;
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::Input::KeyboardAndMouse::VK_ESCAPE;
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DestroyWindow, GetWindowLongPtrW, GetWindowRect, IsWindow,
    LoadCursorW, PostMessageW, RegisterClassExW, SetCursor, SetForegroundWindow,
    SetWindowLongPtrW, SetWindowPos, ShowWindow, CS_HREDRAW, CS_VREDRAW, GWLP_USERDATA,
    HWND_TOPMOST, IDC_ARROW, SWP_NOACTIVATE, SW_HIDE, SW_RESTORE, SW_SHOW, SW_SHOWNOACTIVATE,
    WM_ACTIVATE, WM_CHAR, WM_CLOSE, WM_DESTROY, WM_KEYDOWN, WM_LBUTTONUP, WM_MOUSEWHEEL,
    WM_NCHITTEST, WM_PAINT, WM_SETCURSOR, WNDCLASSEXW, WS_EX_APPWINDOW, WS_EX_NOACTIVATE,
    WS_EX_NOREDIRECTIONBITMAP, WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_POPUP,
};

// ============================================================================
// 1. ZWEVEND MACDOC STARTMENU (Favorieten / Geïnstalleerd / Systeem)
// ============================================================================

const SM_W: f32 = 540.0;
const SM_H: f32 = 480.0;

#[derive(Clone)]
enum StartAction {
    Tab(StartMenuCategory),
    Launch(String),
    ToggleFav(String),
    Pin(String, String),
}

struct StartMenuState {
    hwnd: HWND,
    dpi_scale: f64,
    settings: DockSettings,
    candidates: Vec<AppCandidate>,
    surface: D2dSurface,
    title_fmt: IDWriteTextFormat,
    body_fmt: IDWriteTextFormat,
    small_fmt: IDWriteTextFormat,
    center_fmt: IDWriteTextFormat,
    category: StartMenuCategory,
    query: String,
    scroll_y: f32,
    max_scroll: f32,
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
            let w_px = (SM_W as f64 * dpi_scale).round() as i32;
            let h_px = (SM_H as f64 * dpi_scale).round() as i32;
            let margin = (18.0 * dpi_scale).round() as i32;
            let dock_clearance = ((settings.icon_size + settings.dock_padding * 2.0 + settings.edge_offset + 22.0) * dpi_scale).round() as i32;

            let (x, y) = match settings.placement {
                DockPlacement::Bottom => (
                    monitor.work_area.left + (monitor.work_area.width - w_px) / 2,
                    (monitor.work_area.top + monitor.work_area.height - h_px - dock_clearance)
                        .max(monitor.work_area.top + margin),
                ),
                DockPlacement::Left => (
                    monitor.work_area.left + dock_clearance,
                    monitor.work_area.top + (monitor.work_area.height - h_px) / 2,
                ),
                DockPlacement::Right => (
                    (monitor.work_area.left + monitor.work_area.width - w_px - dock_clearance)
                        .max(monitor.work_area.left + margin),
                    monitor.work_area.top + (monitor.work_area.height - h_px) / 2,
                ),
            };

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
            let title_fmt =
                make_text_format(&surface.dwrite, 15.0, 2, DWRITE_TEXT_ALIGNMENT_LEADING)?;
            let body_fmt =
                make_text_format(&surface.dwrite, 12.5, 1, DWRITE_TEXT_ALIGNMENT_LEADING)?;
            let small_fmt =
                make_text_format(&surface.dwrite, 11.0, 0, DWRITE_TEXT_ALIGNMENT_LEADING)?;
            let center_fmt =
                make_text_format(&surface.dwrite, 12.0, 1, DWRITE_TEXT_ALIGNMENT_CENTER)?;

            let default_cat = if settings.start_menu_favorite_keys.is_empty() {
                StartMenuCategory::Installed
            } else {
                StartMenuCategory::Favorites
            };

            let mut st = Box::new(StartMenuState {
                hwnd,
                dpi_scale,
                settings,
                candidates,
                surface,
                title_fmt,
                body_fmt,
                small_fmt,
                center_fmt,
                category: default_cat,
                query: String::new(),
                scroll_y: 0.0,
                max_scroll: 0.0,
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
        apply_window_backdrop(
            self.hwnd,
            if self.settings.glass_material.eq_ignore_ascii_case("solid") {
                "frosted"
            } else {
                &self.settings.glass_material
            },
            self.settings.dark_mode,
            true,
            tint,
        );
    }

    fn filtered_apps(&self) -> Vec<&AppCandidate> {
        let q = self.query.trim().to_ascii_lowercase();
        self.candidates
            .iter()
            .filter(|c| {
                if !q.is_empty() {
                    return c.display_name.to_ascii_lowercase().contains(&q);
                }
                match self.category {
                    StartMenuCategory::Favorites => self
                        .settings
                        .start_menu_favorite_keys
                        .iter()
                        .any(|k| k.eq_ignore_ascii_case(&c.key)),
                    StartMenuCategory::Installed => !c.is_system,
                    StartMenuCategory::System => c.is_system,
                }
            })
            .collect()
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
        draw_liquid_glass_panel(ctx, rect_f(0.0, 0.0, SM_W, SM_H), 18.0, &self.settings, 1.0);

        draw_text_line(ctx, &self.title_fmt, "MacDock Startmenu", rect_f(20.0, 14.0, SM_W - 20.0, 38.0), fg);

        // Zoekbalk
        let search_r = rect_f(18.0, 46.0, SM_W - 18.0, 80.0);
        let search_bg = if dark {
            rgba(1.0, 1.0, 1.0, 0.10)
        } else {
            rgba(1.0, 1.0, 1.0, 0.56)
        };
        if let Ok(sb) = ctx.CreateSolidColorBrush(&search_bg, None) {
            ctx.FillRoundedRectangle(
                &D2D1_ROUNDED_RECT {
                    rect: search_r,
                    radiusX: 10.0,
                    radiusY: 10.0,
                },
                &sb,
            );
        }
        let search_text = if self.query.is_empty() {
            "Typ om apps te zoeken... (Esc sluit)".to_string()
        } else {
            format!("{}|", self.query)
        };
        draw_text_line(
            ctx,
            &self.body_fmt,
            &search_text,
            rect_f(30.0, 46.0, SM_W - 30.0, 80.0),
            if self.query.is_empty() { muted } else { fg },
        );

        // 3 Categorie-tabs
        let cats = [
            ("Favorieten", StartMenuCategory::Favorites),
            ("Geïnstalleerd", StartMenuCategory::Installed),
            ("Systeem", StartMenuCategory::System),
        ];
        let tab_w = (SM_W - 36.0 - 12.0) / 3.0;
        for (i, (lbl, cat)) in cats.iter().enumerate() {
            let tx = 18.0 + i as f32 * (tab_w + 6.0);
            let tr = rect_f(tx, 90.0, tx + tab_w, 120.0);
            let sel = self.category == *cat && self.query.trim().is_empty();
            let bg = if sel {
                rgba(0.18, 0.62, 0.96, 0.88)
            } else if dark {
                rgba(1.0, 1.0, 1.0, 0.09)
            } else {
                rgba(0.10, 0.16, 0.26, 0.09)
            };
            if let Ok(b) = ctx.CreateSolidColorBrush(&bg, None) {
                ctx.FillRoundedRectangle(
                    &D2D1_ROUNDED_RECT {
                        rect: tr,
                        radiusX: 8.0,
                        radiusY: 8.0,
                    },
                    &b,
                );
            }
            draw_text_line(
                ctx,
                &self.center_fmt,
                lbl,
                tr,
                if sel { rgba(1.0, 1.0, 1.0, 0.98) } else { fg },
            );
            self.hits.push((tr, StartAction::Tab(*cat), false));
        }

        // Scrollbare app-lijst
        let list_top = 132.0;
        let list_bottom = SM_H - 16.0;
        ctx.PushAxisAlignedClip(
            &rect_f(14.0, list_top, SM_W - 14.0, list_bottom),
            D2D1_ANTIALIAS_MODE_PER_PRIMITIVE,
        );

        let apps: Vec<AppCandidate> = self.filtered_apps().into_iter().cloned().collect();
        let mut y = list_top - self.scroll_y;
        if apps.is_empty() {
            let empty_msg = if self.category == StartMenuCategory::Favorites && self.query.is_empty() {
                "Nog geen favorieten. Klik op ★ bij een geïnstalleerde app."
            } else {
                "Geen applicaties gevonden."
            };
            draw_text_line(ctx, &self.small_fmt, empty_msg, rect_f(24.0, list_top + 16.0, SM_W - 24.0, list_top + 42.0), muted);
        } else {
            let row_bg = if dark {
                rgba(1.0, 1.0, 1.0, 0.07)
            } else {
                rgba(1.0, 1.0, 1.0, 0.44)
            };
            for app in &apps {
                let row_r = rect_f(18.0, y, SM_W - 18.0, y + 42.0);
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
                    draw_text_line(ctx, &self.body_fmt, &app.display_name, rect_f(30.0, y + 3.0, SM_W - 118.0, y + 23.0), fg);
                    draw_text_line(ctx, &self.small_fmt, &app.source_label, rect_f(30.0, y + 22.0, SM_W - 118.0, y + 39.0), muted);

                    let fav_r = rect_f(SM_W - 104.0, y + 7.0, SM_W - 68.0, y + 35.0);
                    let is_fav = self
                        .settings
                        .start_menu_favorite_keys
                        .iter()
                        .any(|k| k.eq_ignore_ascii_case(&app.key));
                    let fav_col = if is_fav {
                        rgba(0.98, 0.76, 0.16, 0.96)
                    } else {
                        muted
                    };
                    draw_text_line(ctx, &self.center_fmt, "★", fav_r, fav_col);

                    let pin_r = rect_f(SM_W - 62.0, y + 7.0, SM_W - 24.0, y + 35.0);
                    if let Ok(pb) = ctx.CreateSolidColorBrush(&rgba(0.14, 0.64, 0.56, 0.84), None) {
                        ctx.FillRoundedRectangle(
                            &D2D1_ROUNDED_RECT {
                                rect: pin_r,
                                radiusX: 7.0,
                                radiusY: 7.0,
                            },
                            &pb,
                        );
                    }
                    draw_text_line(ctx, &self.center_fmt, "+", pin_r, rgba(1.0, 1.0, 1.0, 0.98));

                    self.hits.push((fav_r, StartAction::ToggleFav(app.key.clone()), true));
                    self.hits.push((
                        pin_r,
                        StartAction::Pin(app.target_path.clone(), app.display_name.clone()),
                        true,
                    ));
                    self.hits.push((
                        rect_f(row_r.left, row_r.top, fav_r.left - 4.0, row_r.bottom),
                        StartAction::Launch(app.target_path.clone()),
                        true,
                    ));
                }
                y += 48.0;
            }
        }
        ctx.PopAxisAlignedClip();

        let total_h = (y + self.scroll_y) - list_top;
        self.max_scroll = (total_h - (list_bottom - list_top)).max(0.0);
        self.scroll_y = self.scroll_y.clamp(0.0, self.max_scroll);

        let _ = ctx.EndDraw(None, None);
        self.surface.present();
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
        WM_NCHITTEST => LRESULT(1),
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
        WM_ACTIVATE => {
            // Sluit zwevend Startmenu automatisch bij klik buiten het venster
            if (wparam.0 & 0xFFFF) == 0 {
                let _ = PostMessageW(hwnd, WM_CLOSE, WPARAM(0), LPARAM(0));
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
                    if ch == '\u{08}' {
                        st.query.pop();
                        st.scroll_y = 0.0;
                        st.render();
                    } else if ch == '\u{1b}' {
                        let _ = DestroyWindow(hwnd);
                    } else if !ch.is_control() && st.query.len() < 48 {
                        st.query.push(ch);
                        st.scroll_y = 0.0;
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
                for (r, action, scrollable) in hits {
                    if scrollable && (y < 132.0 || y > SM_H - 16.0) {
                        continue;
                    }
                    if rect_contains(r, x, y) {
                        match action {
                            StartAction::Tab(cat) => {
                                st.category = cat;
                                st.query.clear();
                                st.scroll_y = 0.0;
                                st.render();
                            }
                            StartAction::ToggleFav(k) => toggle_start_favorite(&k),
                            StartAction::Pin(path, name) => pin_app_path(&path, Some(&name)),
                            StartAction::Launch(path) => {
                                launch_target(&path, None, None);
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
            let _ = DestroyWindow(hwnd);
            LRESULT(0)
        }
        WM_DESTROY => {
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
    scroll_y: f32,
    max_scroll: f32,
    close_rect: D2D_RECT_F,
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
                scroll_y: 0.0,
                max_scroll: 0.0,
                close_rect: rect_f(AP_W - 42.0, 10.0, AP_W - 14.0, 36.0),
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
            if self.settings.glass_material.eq_ignore_ascii_case("solid") {
                "frosted"
            } else {
                &self.settings.glass_material
            },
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
        draw_liquid_glass_panel(ctx, rect_f(0.0, 0.0, AP_W, AP_H), 16.0, &self.settings, 1.0);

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

        // Zoekbalk + Bladeren-knop
        let search_r = rect_f(18.0, 48.0, AP_W - 196.0, 82.0);
        if let Ok(sb) = ctx.CreateSolidColorBrush(&rgba(1.0, 1.0, 1.0, if dark { 0.10 } else { 0.56 }), None) {
            ctx.FillRoundedRectangle(
                &D2D1_ROUNDED_RECT {
                    rect: search_r,
                    radiusX: 10.0,
                    radiusY: 10.0,
                },
                &sb,
            );
        }
        let q_text = if self.query.is_empty() {
            "Zoek geïnstalleerde app...".to_string()
        } else {
            format!("{}|", self.query)
        };
        draw_text_line(
            ctx,
            &self.body_fmt,
            &q_text,
            rect_f(30.0, 48.0, search_r.right - 10.0, 82.0),
            if self.query.is_empty() { muted } else { fg },
        );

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
        WM_CHAR => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                if let Some(ch) = char::from_u32(wparam.0 as u32) {
                    if ch == '\u{08}' {
                        st.query.pop();
                        st.scroll_y = 0.0;
                        st.render();
                    } else if ch == '\u{1b}' {
                        let _ = DestroyWindow(hwnd);
                    } else if !ch.is_control() && st.query.len() < 48 {
                        st.query.push(ch);
                        st.scroll_y = 0.0;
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
                for (r, action, scrollable) in hits {
                    if scrollable && (y < 96.0 || y > AP_H - 16.0) {
                        continue;
                    }
                    if rect_contains(r, x, y) {
                        match action {
                            PickerAction::Close => {
                                let _ = DestroyWindow(hwnd);
                            }
                            PickerAction::Browse => browse_and_pin_app(hwnd),
                            PickerAction::Pin(path, name) => pin_app_path(&path, Some(&name)),
                        }
                        break;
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
            apply_window_backdrop(hwnd, &settings.glass_material, settings.dark_mode, true, tint);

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
            apply_window_backdrop(self.hwnd, &settings.glass_material, settings.dark_mode, true, tint);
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
`,
    },
  ];
}
