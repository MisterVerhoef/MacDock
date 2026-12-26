import type { RustProjectFile } from '../rustTemplates';

export function buildRustRenderCoreFiles(): RustProjectFile[] {
  return [
    {
      path: 'src/render/mod.rs',
      language: 'rust',
      summary: 'GPU Direct2D + DirectComposition render-modules (Liquid Glass, Dock, TopBar, Tahoe Instellingen en popovers)',
      content: `#[cfg(windows)]
pub mod d2d_context_menu;
#[cfg(windows)]
pub mod d2d_dock;
#[cfg(windows)]
pub mod d2d_popovers;
#[cfg(windows)]
pub mod d2d_settings;
#[cfg(windows)]
pub mod d2d_topbar;
#[cfg(windows)]
pub mod glass;
`,
    },
    {
      path: 'src/render/glass.rs',
      language: 'rust',
      summary: 'Gedeelde Direct3D11/Direct2D/DirectComposition surface-helper en volledige macOS Tahoe optische Liquid Glass engine (chromatisch Fresnel-prisma, slagschaduw, bovenbalk- en vensteroppervlak, sliders, toggles, live mini-Dock preview)',
      content: `use crate::settings::{resolve_indicator_rgb, resolve_tint_rgb, DockSettings};
use windows::core::{w, Interface, Result};
use windows::Win32::Foundation::{HMODULE, HWND};
use windows::Win32::Graphics::Direct2D::Common::{
    D2D1_ALPHA_MODE_PREMULTIPLIED, D2D1_COLOR_F, D2D1_GRADIENT_STOP, D2D1_PIXEL_FORMAT,
    D2D_POINT_2F, D2D_RECT_F,
};
use windows::Win32::Graphics::Direct2D::{
    D2D1CreateFactory, ID2D1Device, ID2D1DeviceContext, ID2D1Factory1, ID2D1RenderTarget,
    ID2D1SolidColorBrush, D2D1_BITMAP_OPTIONS_CANNOT_DRAW, D2D1_BITMAP_OPTIONS_TARGET,
    D2D1_BITMAP_PROPERTIES1, D2D1_DEVICE_CONTEXT_OPTIONS_NONE, D2D1_DRAW_TEXT_OPTIONS_CLIP,
    D2D1_ELLIPSE, D2D1_EXTEND_MODE_CLAMP, D2D1_FACTORY_TYPE_SINGLE_THREADED, D2D1_GAMMA_2_2,
    D2D1_LINEAR_GRADIENT_BRUSH_PROPERTIES, D2D1_ROUNDED_RECT,
};
use windows::Win32::Graphics::Direct3D::{
    D3D_DRIVER_TYPE_HARDWARE, D3D_DRIVER_TYPE_WARP, D3D_FEATURE_LEVEL_10_0, D3D_FEATURE_LEVEL_11_0,
};
use windows::Win32::Graphics::Direct3D11::{
    D3D11CreateDevice, ID3D11Device, D3D11_CREATE_DEVICE_BGRA_SUPPORT, D3D11_SDK_VERSION,
};
use windows::Win32::Graphics::DirectComposition::{
    DCompositionCreateDevice, IDCompositionDevice, IDCompositionTarget, IDCompositionVisual,
};
use windows::Win32::Graphics::DirectWrite::{
    DWriteCreateFactory, IDWriteFactory, IDWriteTextFormat, DWRITE_FACTORY_TYPE_SHARED,
    DWRITE_FONT_STRETCH_NORMAL, DWRITE_FONT_STYLE_NORMAL, DWRITE_FONT_WEIGHT_BOLD,
    DWRITE_FONT_WEIGHT_NORMAL, DWRITE_FONT_WEIGHT_SEMI_BOLD, DWRITE_MEASURING_MODE_NATURAL,
    DWRITE_PARAGRAPH_ALIGNMENT_CENTER, DWRITE_PARAGRAPH_ALIGNMENT_NEAR, DWRITE_TEXT_ALIGNMENT,
    DWRITE_TEXT_METRICS, DWRITE_WORD_WRAPPING_NO_WRAP, DWRITE_WORD_WRAPPING_WRAP,
};
use windows::Win32::Graphics::Dxgi::Common::{
    DXGI_ALPHA_MODE_PREMULTIPLIED, DXGI_FORMAT_B8G8R8A8_UNORM, DXGI_SAMPLE_DESC,
};
use windows::Win32::Graphics::Dxgi::{
    IDXGIDevice, IDXGIFactory2, IDXGISurface, IDXGISwapChain1, DXGI_SCALING_STRETCH,
    DXGI_SWAP_CHAIN_DESC1, DXGI_SWAP_EFFECT_FLIP_SEQUENTIAL, DXGI_USAGE_RENDER_TARGET_OUTPUT,
};

pub const WM_MOUSELEAVE_CODE: u32 = 0x02A3;

#[allow(dead_code)]
pub struct D2dSurface {
    pub d3d_device: ID3D11Device,
    pub d2d_device: ID2D1Device,
    pub d2d_context: ID2D1DeviceContext,
    pub dwrite: IDWriteFactory,
    pub swap_chain: IDXGISwapChain1,
    pub dcomp_device: IDCompositionDevice,
    pub dcomp_target: IDCompositionTarget,
    pub dcomp_visual: IDCompositionVisual,
    pub width_px: u32,
    pub height_px: u32,
    pub dpi_scale: f64,
}

impl D2dSurface {
    pub unsafe fn create(hwnd: HWND, width_px: u32, height_px: u32, dpi_scale: f64) -> Result<Self> {
        let d3d_device = create_d3d11_device()?;
        let dxgi_device: IDXGIDevice = d3d_device.cast()?;
        let d2d_factory: ID2D1Factory1 =
            D2D1CreateFactory(D2D1_FACTORY_TYPE_SINGLE_THREADED, None)?;
        let d2d_device: ID2D1Device = d2d_factory.CreateDevice(&dxgi_device)?;
        let d2d_context = d2d_device.CreateDeviceContext(D2D1_DEVICE_CONTEXT_OPTIONS_NONE)?;
        let dwrite: IDWriteFactory = DWriteCreateFactory(DWRITE_FACTORY_TYPE_SHARED)?;

        let adapter = dxgi_device.GetAdapter()?;
        let dxgi_factory: IDXGIFactory2 = adapter.GetParent()?;
        let w = width_px.max(1);
        let h = height_px.max(1);
        let sc_desc = DXGI_SWAP_CHAIN_DESC1 {
            Width: w,
            Height: h,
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
        let swap_chain = dxgi_factory.CreateSwapChainForComposition(&dxgi_device, &sc_desc, None)?;
        let dcomp_device: IDCompositionDevice = DCompositionCreateDevice(&dxgi_device)?;
        let dcomp_target = dcomp_device.CreateTargetForHwnd(hwnd, true)?;
        let dcomp_visual = dcomp_device.CreateVisual()?;
        dcomp_visual.SetContent(&swap_chain)?;
        dcomp_target.SetRoot(&dcomp_visual)?;
        dcomp_device.Commit()?;

        let surface = Self {
            d3d_device,
            d2d_device,
            d2d_context,
            dwrite,
            swap_chain,
            dcomp_device,
            dcomp_target,
            dcomp_visual,
            width_px: w,
            height_px: h,
            dpi_scale: dpi_scale.max(1.0),
        };
        surface.bind_target()?;
        Ok(surface)
    }

    pub unsafe fn resize(&mut self, width_px: u32, height_px: u32, dpi_scale: f64) -> Result<()> {
        let w = width_px.max(1);
        let h = height_px.max(1);
        self.dpi_scale = dpi_scale.max(1.0);
        if self.width_px == w && self.height_px == h {
            return Ok(());
        }
        self.d2d_context.SetTarget(None);
        self.swap_chain
            .ResizeBuffers(2, w, h, DXGI_FORMAT_B8G8R8A8_UNORM, Default::default())?;
        self.width_px = w;
        self.height_px = h;
        self.bind_target()?;
        Ok(())
    }

    pub unsafe fn bind_target(&self) -> Result<()> {
        let back_buffer: IDXGISurface = self.swap_chain.GetBuffer(0)?;
        let dpi = (96.0 * self.dpi_scale) as f32;
        let props = D2D1_BITMAP_PROPERTIES1 {
            pixelFormat: D2D1_PIXEL_FORMAT {
                format: DXGI_FORMAT_B8G8R8A8_UNORM,
                alphaMode: D2D1_ALPHA_MODE_PREMULTIPLIED,
            },
            dpiX: dpi,
            dpiY: dpi,
            bitmapOptions: D2D1_BITMAP_OPTIONS_TARGET | D2D1_BITMAP_OPTIONS_CANNOT_DRAW,
            ..Default::default()
        };
        let target_bmp = self
            .d2d_context
            .CreateBitmapFromDxgiSurface(&back_buffer, Some(&props))?;
        self.d2d_context.SetTarget(&target_bmp);
        self.d2d_context.SetDpi(dpi, dpi);
        Ok(())
    }

    pub unsafe fn present(&self) {
        let _ = self.swap_chain.Present(1, Default::default());
        let _ = self.dcomp_device.Commit();
    }
}

pub unsafe fn create_d3d11_device() -> Result<ID3D11Device> {
    let feature_levels = [D3D_FEATURE_LEVEL_11_0, D3D_FEATURE_LEVEL_10_0];
    let mut device = None;
    let hw = D3D11CreateDevice(
        None,
        D3D_DRIVER_TYPE_HARDWARE,
        HMODULE::default(),
        D3D11_CREATE_DEVICE_BGRA_SUPPORT,
        Some(&feature_levels),
        D3D11_SDK_VERSION,
        Some(&mut device),
        None,
        None,
    );
    if hw.is_ok() {
        if let Some(d) = device {
            return Ok(d);
        }
    }

    let mut warp_device = None;
    D3D11CreateDevice(
        None,
        D3D_DRIVER_TYPE_WARP,
        HMODULE::default(),
        D3D11_CREATE_DEVICE_BGRA_SUPPORT,
        Some(&feature_levels),
        D3D11_SDK_VERSION,
        Some(&mut warp_device),
        None,
        None,
    )?;
    Ok(warp_device.unwrap())
}

pub fn rgba(r: f32, g: f32, b: f32, a: f32) -> D2D1_COLOR_F {
    D2D1_COLOR_F { r, g, b, a }
}

pub fn pt(x: f32, y: f32) -> D2D_POINT_2F {
    D2D_POINT_2F { x, y }
}

pub fn rect_f(left: f32, top: f32, right: f32, bottom: f32) -> D2D_RECT_F {
    D2D_RECT_F {
        left,
        top,
        right,
        bottom,
    }
}

pub fn rect_contains(r: D2D_RECT_F, x: f32, y: f32) -> bool {
    x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
}

pub unsafe fn make_text_format(
    dwrite: &IDWriteFactory,
    size: f32,
    weight_level: u8,
    align: DWRITE_TEXT_ALIGNMENT,
) -> Result<IDWriteTextFormat> {
    let weight = match weight_level {
        2 => DWRITE_FONT_WEIGHT_BOLD,
        1 => DWRITE_FONT_WEIGHT_SEMI_BOLD,
        _ => DWRITE_FONT_WEIGHT_NORMAL,
    };
    let fmt = dwrite.CreateTextFormat(
        w!("Segoe UI Variable Text"),
        None,
        weight,
        DWRITE_FONT_STYLE_NORMAL,
        DWRITE_FONT_STRETCH_NORMAL,
        size,
        w!("nl-NL"),
    )?;
    let _ = fmt.SetTextAlignment(align);
    let _ = fmt.SetParagraphAlignment(DWRITE_PARAGRAPH_ALIGNMENT_CENTER);
    let _ = fmt.SetWordWrapping(DWRITE_WORD_WRAPPING_NO_WRAP);
    Ok(fmt)
}

pub unsafe fn make_wrapped_text_format(
    dwrite: &IDWriteFactory,
    size: f32,
    weight_level: u8,
    align: DWRITE_TEXT_ALIGNMENT,
) -> Result<IDWriteTextFormat> {
    let weight = match weight_level {
        2 => DWRITE_FONT_WEIGHT_BOLD,
        1 => DWRITE_FONT_WEIGHT_SEMI_BOLD,
        _ => DWRITE_FONT_WEIGHT_NORMAL,
    };
    let fmt = dwrite.CreateTextFormat(
        w!("Segoe UI Variable Text"),
        None,
        weight,
        DWRITE_FONT_STYLE_NORMAL,
        DWRITE_FONT_STRETCH_NORMAL,
        size,
        w!("nl-NL"),
    )?;
    let _ = fmt.SetTextAlignment(align);
    let _ = fmt.SetParagraphAlignment(DWRITE_PARAGRAPH_ALIGNMENT_NEAR);
    let _ = fmt.SetWordWrapping(DWRITE_WORD_WRAPPING_WRAP);
    Ok(fmt)
}

pub unsafe fn measure_text_width(
    dwrite: &IDWriteFactory,
    fmt: &IDWriteTextFormat,
    text: &str,
    max_width: f32,
    max_height: f32,
) -> f32 {
    if text.is_empty() {
        return 0.0;
    }
    let wide: Vec<u16> = text.encode_utf16().collect();
    if let Ok(layout) =
        dwrite.CreateTextLayout(&wide, fmt, max_width.max(1.0), max_height.max(1.0))
    {
        let mut metrics = DWRITE_TEXT_METRICS::default();
        if layout.GetMetrics(&mut metrics).is_ok() {
            return metrics.widthIncludingTrailingWhitespace;
        }
    }
    (text.chars().count() as f32) * 7.2
}

pub unsafe fn draw_text_line(
    ctx: &ID2D1DeviceContext,
    fmt: &IDWriteTextFormat,
    text: &str,
    rect: D2D_RECT_F,
    color: D2D1_COLOR_F,
) {
    if let Ok(brush) = ctx.CreateSolidColorBrush(&color, None) {
        let wide: Vec<u16> = text.encode_utf16().collect();
        ctx.DrawText(
            &wide,
            fmt,
            &rect,
            &brush,
            D2D1_DRAW_TEXT_OPTIONS_CLIP,
            DWRITE_MEASURING_MODE_NATURAL,
        );
    }
}

/// Zachte multi-laagse slagschaduw (vergelijkbaar met WPF DropShadowEffect BlurRadius=32..38)
pub unsafe fn draw_soft_drop_shadow(
    ctx: &ID2D1DeviceContext,
    rect: D2D_RECT_F,
    radius: f32,
    is_liquid: bool,
    shadow_intensity: &str,
) {
    let intensity = shadow_intensity.to_ascii_lowercase();
    if intensity == "none" {
        return;
    }
    let is_deep = intensity == "deep";
    let layers: usize = if is_deep { 8 } else { 5 };
    let max_spread = if is_deep { 16.0f32 } else { 10.0f32 };
    let y_shift = if is_deep { 6.0f32 } else { 3.5f32 };
    let base_a = if is_deep { 0.085f32 } else { 0.062f32 };
    let (sr, sg, sb) = if is_liquid {
        (0.016, 0.063, 0.157) // #041028 diepe saffier-schaduw net als C#
    } else {
        (0.0, 0.0, 0.0)
    };

    for i in (1..=layers).rev() {
        let frac = i as f32 / layers as f32;
        let spread = max_spread * frac;
        let dy = y_shift * frac;
        let alpha = base_a * (1.0 - frac * 0.72);
        let sh_rect = rect_f(
            rect.left - spread,
            rect.top - spread * 0.45 + dy,
            rect.right + spread,
            rect.bottom + spread * 0.85 + dy,
        );
        let rr = D2D1_ROUNDED_RECT {
            rect: sh_rect,
            radiusX: radius + spread * 0.65,
            radiusY: radius + spread * 0.65,
        };
        if let Ok(b) = ctx.CreateSolidColorBrush(&rgba(sr, sg, sb, alpha), None) {
            ctx.FillRoundedRectangle(&rr, &b);
        }
    }
}

/// Tekent een horizontale Fresnel specular lichtstraal (bovenrand van venster/Dock of onderrand van TopBar)
pub unsafe fn draw_fresnel_light_beam(
    ctx: &ID2D1DeviceContext,
    x_left: f32,
    x_right: f32,
    y: f32,
    thickness: f32,
    dark: bool,
) {
    let stops = [
        D2D1_GRADIENT_STOP {
            position: 0.0,
            color: rgba(1.0, 1.0, 1.0, 0.0),
        },
        D2D1_GRADIENT_STOP {
            position: 0.30,
            color: rgba(1.0, 1.0, 1.0, if dark { 0.56 } else { 0.88 }),
        },
        D2D1_GRADIENT_STOP {
            position: 0.68,
            color: rgba(0.49, 0.83, 0.99, if dark { 0.48 } else { 0.74 }),
        },
        D2D1_GRADIENT_STOP {
            position: 1.0,
            color: rgba(1.0, 1.0, 1.0, 0.0),
        },
    ];
    if let Ok(sc) = ID2D1RenderTarget::CreateGradientStopCollection(
        ctx,
        &stops,
        D2D1_GAMMA_2_2,
        D2D1_EXTEND_MODE_CLAMP,
    ) {
        let props = D2D1_LINEAR_GRADIENT_BRUSH_PROPERTIES {
            startPoint: pt(x_left, y),
            endPoint: pt(x_right, y),
        };
        if let Ok(b) = ctx.CreateLinearGradientBrush(&props, None, &sc) {
            ctx.DrawLine(pt(x_left, y), pt(x_right, y), &b, thickness, None);
        }
    }
}

/// Volledige 1-op-1 macOS Tahoe optische Liquid Glass renderer voor het Dock en live preview:
/// - Zachte multi-laagse slagschaduw (#041028)
/// - Diagonale prismatische glasvulling (Wit -> Tint -> Sky Cyan #7DD3FC -> Iridescent Orchid #E879F9)
/// - Scherpe bovenste specular halve-maan reflectie + onderste cyan caustiek
/// - 5-stops chromatische Fresnel-prismarand (1.5 DIP) + heldere binnenste glasrand (1.0 DIP)
pub unsafe fn draw_liquid_glass_panel(
    ctx: &ID2D1DeviceContext,
    rect: D2D_RECT_F,
    radius: f32,
    settings: &DockSettings,
    opacity_scale: f32,
    with_shadow: bool,
) {
    let mat = settings.glass_material.to_ascii_lowercase();
    let is_liquid = mat == "liquid-glass";
    let is_solid = mat == "solid";
    let dark = settings.dark_mode;
    let (tr, tg, tb) =
        resolve_tint_rgb(&settings.dock_tint, &settings.custom_tint_hex, dark);
    let op = opacity_scale.clamp(0.0, 1.0);

    if with_shadow {
        draw_soft_drop_shadow(ctx, rect, radius, is_liquid, &settings.shadow_intensity);
    }

    let rr = D2D1_ROUNDED_RECT {
        rect,
        radiusX: radius,
        radiusY: radius,
    };

    if is_liquid {
        let eff_op = (settings.opacity as f32).clamp(0.40, 0.96);
        let tint_alpha = (eff_op * 0.36).clamp(0.11, 0.38) * op;

        // 1. Subtiele diepe contrast-basis (zeer transparant zodat achtergrond scherp zichtbaar blijft)
        let depth_a = if dark { 0.16 * op } else { 0.24 * op };
        if let Ok(depth_b) = ctx.CreateSolidColorBrush(&rgba(tr, tg, tb, depth_a), None) {
            ctx.FillRoundedRectangle(&rr, &depth_b);
        }

        // 2. Diagonale optische Liquid Glass prismavulling (exact gelijk aan C# MacDockNative.cs)
        let stops = if dark {
            [
                D2D1_GRADIENT_STOP {
                    position: 0.0,
                    color: rgba(1.0, 1.0, 1.0, (tint_alpha + 0.17).min(0.48)),
                },
                D2D1_GRADIENT_STOP {
                    position: 0.42,
                    color: rgba(tr, tg, tb, tint_alpha),
                },
                D2D1_GRADIENT_STOP {
                    position: 0.78,
                    color: rgba(0.49, 0.83, 0.99, (tint_alpha + 0.08).min(0.43)), // #7DD3FC
                },
                D2D1_GRADIENT_STOP {
                    position: 1.0,
                    color: rgba(0.91, 0.47, 0.98, (tint_alpha + 0.09).min(0.45)), // #E879F9
                },
            ]
        } else {
            [
                D2D1_GRADIENT_STOP {
                    position: 0.0,
                    color: rgba(1.0, 1.0, 1.0, (tint_alpha + 0.36).min(0.72)),
                },
                D2D1_GRADIENT_STOP {
                    position: 0.42,
                    color: rgba(tr, tg, tb, (tint_alpha + 0.12).min(0.52)),
                },
                D2D1_GRADIENT_STOP {
                    position: 0.78,
                    color: rgba(0.73, 0.90, 0.99, (tint_alpha + 0.16).min(0.58)),
                },
                D2D1_GRADIENT_STOP {
                    position: 1.0,
                    color: rgba(0.94, 0.67, 0.99, (tint_alpha + 0.12).min(0.52)),
                },
            ]
        };

        if let Ok(sc) = ID2D1RenderTarget::CreateGradientStopCollection(
            ctx,
            &stops,
            D2D1_GAMMA_2_2,
            D2D1_EXTEND_MODE_CLAMP,
        ) {
            let props = D2D1_LINEAR_GRADIENT_BRUSH_PROPERTIES {
                startPoint: pt(rect.left, rect.top),
                endPoint: pt(rect.right, rect.bottom),
            };
            if let Ok(gb) = ctx.CreateLinearGradientBrush(&props, None, &sc) {
                ctx.FillRoundedRectangle(&rr, &gb);
            }
        }

        // 3. Scherpe bovenste specular halve-maan lens-glans + onderste cyan caustiek
        let sheen_stops = [
            D2D1_GRADIENT_STOP {
                position: 0.0,
                color: rgba(1.0, 1.0, 1.0, (if dark { 0.36 } else { 0.56 }) * op),
            },
            D2D1_GRADIENT_STOP {
                position: 0.18,
                color: rgba(1.0, 1.0, 1.0, 0.06 * op),
            },
            D2D1_GRADIENT_STOP {
                position: 0.56,
                color: rgba(1.0, 1.0, 1.0, 0.0),
            },
            D2D1_GRADIENT_STOP {
                position: 1.0,
                color: rgba(0.40, 0.91, 0.98, 0.15 * op), // #67E8F9 bottom caustic
            },
        ];
        if let Ok(sc) = ID2D1RenderTarget::CreateGradientStopCollection(
            ctx,
            &sheen_stops,
            D2D1_GAMMA_2_2,
            D2D1_EXTEND_MODE_CLAMP,
        ) {
            let cx = (rect.left + rect.right) * 0.5;
            let props = D2D1_LINEAR_GRADIENT_BRUSH_PROPERTIES {
                startPoint: pt(cx, rect.top),
                endPoint: pt(cx, rect.bottom),
            };
            if let Ok(sb) = ctx.CreateLinearGradientBrush(&props, None, &sc) {
                ctx.FillRoundedRectangle(&rr, &sb);
            }
        }

        // 4. Binnenste heldere optische glasrand (1.0 DIP)
        let inner_rr = D2D1_ROUNDED_RECT {
            rect: rect_f(
                rect.left + 1.3,
                rect.top + 1.3,
                (rect.right - 1.3).max(rect.left + 1.3),
                (rect.bottom - 1.3).max(rect.top + 1.3),
            ),
            radiusX: (radius - 1.3).max(0.0),
            radiusY: (radius - 1.3).max(0.0),
        };
        if let Ok(ib) = ctx.CreateSolidColorBrush(&rgba(1.0, 1.0, 1.0, 0.45 * op), None) {
            ctx.DrawRoundedRectangle(&inner_rr, &ib, 1.0, None);
        }

        // 5. Horizontale Fresnel lichtstraal langs de bovenlip
        let inset_x = (radius * 0.72).min((rect.right - rect.left) * 0.25);
        draw_fresnel_light_beam(
            ctx,
            rect.left + inset_x,
            rect.right - inset_x,
            rect.top + 1.1,
            1.25,
            dark,
        );

        // 6. 5-stops chromatische Fresnel-prismarand (1.5 DIP)
        let bstyle = settings.border_style.to_ascii_lowercase();
        if bstyle != "none" {
            let outer_rr = D2D1_ROUNDED_RECT {
                rect: rect_f(
                    rect.left + 0.75,
                    rect.top + 0.75,
                    (rect.right - 0.75).max(rect.left + 0.75),
                    (rect.bottom - 0.75).max(rect.top + 0.75),
                ),
                radiusX: radius,
                radiusY: radius,
            };
            if bstyle == "accent" {
                let (ar, ag, ab) = resolve_indicator_rgb(
                    if settings.indicator_color.eq_ignore_ascii_case("auto") {
                        "sky"
                    } else {
                        &settings.indicator_color
                    },
                    dark,
                );
                if let Ok(ab_brush) = ctx.CreateSolidColorBrush(&rgba(ar, ag, ab, 0.85 * op), None) {
                    ctx.DrawRoundedRectangle(&outer_rr, &ab_brush, 1.5, None);
                }
            } else {
                let prism_stops = [
                    D2D1_GRADIENT_STOP {
                        position: 0.0,
                        color: rgba(1.0, 1.0, 1.0, 0.92 * op),
                    },
                    D2D1_GRADIENT_STOP {
                        position: 0.35,
                        color: rgba(0.73, 0.90, 0.99, 0.78 * op), // #BAE6FD
                    },
                    D2D1_GRADIENT_STOP {
                        position: 0.62,
                        color: rgba(1.0, 1.0, 1.0, 0.58 * op),
                    },
                    D2D1_GRADIENT_STOP {
                        position: 0.85,
                        color: rgba(0.91, 0.47, 0.98, 0.74 * op), // #E879F9
                    },
                    D2D1_GRADIENT_STOP {
                        position: 1.0,
                        color: rgba(0.40, 0.91, 0.98, 0.88 * op), // #67E8F9
                    },
                ];
                if let Ok(psc) = ID2D1RenderTarget::CreateGradientStopCollection(
                    ctx,
                    &prism_stops,
                    D2D1_GAMMA_2_2,
                    D2D1_EXTEND_MODE_CLAMP,
                ) {
                    let props = D2D1_LINEAR_GRADIENT_BRUSH_PROPERTIES {
                        startPoint: pt(rect.left, rect.top),
                        endPoint: pt(rect.right, rect.bottom),
                    };
                    if let Ok(pb) = ctx.CreateLinearGradientBrush(&props, None, &psc) {
                        ctx.DrawRoundedRectangle(&outer_rr, &pb, 1.5, None);
                    }
                }
            }
        }
        return;
    }

    // Frosted of Solid materiaal
    let base_alpha = if is_solid {
        (settings.opacity as f32).clamp(0.86, 0.98) * op
    } else {
        (settings.opacity as f32).clamp(0.45, 0.92) * op
    };

    if let Ok(base_b) = ctx.CreateSolidColorBrush(&rgba(tr, tg, tb, base_alpha), None) {
        ctx.FillRoundedRectangle(&rr, &base_b);
    }

    if !is_solid {
        // Zachte frosted glans
        let frost_stops = [
            D2D1_GRADIENT_STOP {
                position: 0.0,
                color: rgba(1.0, 1.0, 1.0, if dark { 0.14 } else { 0.34 } * op),
            },
            D2D1_GRADIENT_STOP {
                position: 0.45,
                color: rgba(1.0, 1.0, 1.0, 0.0),
            },
            D2D1_GRADIENT_STOP {
                position: 1.0,
                color: rgba(0.80, 0.90, 1.0, 0.05 * op),
            },
        ];
        if let Ok(sc) = ID2D1RenderTarget::CreateGradientStopCollection(
            ctx,
            &frost_stops,
            D2D1_GAMMA_2_2,
            D2D1_EXTEND_MODE_CLAMP,
        ) {
            let props = D2D1_LINEAR_GRADIENT_BRUSH_PROPERTIES {
                startPoint: pt(rect.left, rect.top),
                endPoint: pt(rect.left, rect.bottom),
            };
            if let Ok(fb) = ctx.CreateLinearGradientBrush(&props, None, &sc) {
                ctx.FillRoundedRectangle(&rr, &fb);
            }
        }
    }

    let border_style = settings.border_style.to_ascii_lowercase();
    if border_style != "none" {
        let (br, bg, bb, ba, sw) = match border_style.as_str() {
            "accent" => (0.22, 0.74, 0.97, 0.76 * op, 1.3),
            "crisp" => {
                if dark {
                    (1.0, 1.0, 1.0, 0.45 * op, 1.2)
                } else {
                    (0.06, 0.09, 0.16, 0.36 * op, 1.2)
                }
            }
            _ => {
                if dark {
                    (1.0, 1.0, 1.0, 0.22 * op, 1.0)
                } else {
                    (0.06, 0.09, 0.16, 0.18 * op, 1.0)
                }
            }
        };
        if let Ok(bb_brush) = ctx.CreateSolidColorBrush(&rgba(br, bg, bb, ba), None) {
            ctx.DrawRoundedRectangle(&rr, &bb_brush, sw, None);
        }
    }
}

/// Exact macOS Tahoe vensteroppervlak (Instellingen, App-kiezer, Startmenu) — diep saffierglas zonder grijze DWM-waas
pub unsafe fn draw_tahoe_window_surface(
    ctx: &ID2D1DeviceContext,
    rect: D2D_RECT_F,
    radius: f32,
    dark: bool,
    translucent_popover: bool,
) {
    let alpha_top = if translucent_popover {
        if dark { 0.78 } else { 0.82 }
    } else if dark {
        0.95
    } else {
        0.96
    };
    let alpha_bot = if translucent_popover {
        if dark { 0.84 } else { 0.86 }
    } else if dark {
        0.97
    } else {
        0.97
    };

    let stops = if dark {
        [
            D2D1_GRADIENT_STOP {
                position: 0.0,
                color: rgba(14.0 / 255.0, 21.0 / 255.0, 36.0 / 255.0, alpha_top),
            },
            D2D1_GRADIENT_STOP {
                position: 1.0,
                color: rgba(10.0 / 255.0, 15.0 / 255.0, 28.0 / 255.0, alpha_bot),
            },
        ]
    } else {
        [
            D2D1_GRADIENT_STOP {
                position: 0.0,
                color: rgba(244.0 / 255.0, 247.0 / 255.0, 252.0 / 255.0, alpha_top),
            },
            D2D1_GRADIENT_STOP {
                position: 1.0,
                color: rgba(236.0 / 255.0, 241.0 / 255.0, 248.0 / 255.0, alpha_bot),
            },
        ]
    };

    let rr = D2D1_ROUNDED_RECT {
        rect,
        radiusX: radius,
        radiusY: radius,
    };
    if let Ok(sc) = ID2D1RenderTarget::CreateGradientStopCollection(
        ctx,
        &stops,
        D2D1_GAMMA_2_2,
        D2D1_EXTEND_MODE_CLAMP,
    ) {
        let props = D2D1_LINEAR_GRADIENT_BRUSH_PROPERTIES {
            startPoint: pt(rect.left, rect.top),
            endPoint: pt(rect.left + (rect.right - rect.left) * 0.2, rect.bottom),
        };
        if let Ok(bg) = ctx.CreateLinearGradientBrush(&props, None, &sc) {
            ctx.FillRoundedRectangle(&rr, &bg);
        }
    }

    // Subtiele bovenste glasglans + Fresnel lichtstraal
    draw_fresnel_light_beam(
        ctx,
        rect.left + radius,
        rect.right - radius,
        rect.top + 1.0,
        1.4,
        dark,
    );

    let rim_col = if dark {
        rgba(1.0, 1.0, 1.0, 0.26)
    } else {
        rgba(1.0, 1.0, 1.0, 0.80)
    };
    if let Ok(rb) = ctx.CreateSolidColorBrush(&rim_col, None) {
        ctx.DrawRoundedRectangle(
            &D2D1_ROUNDED_RECT {
                rect: rect_f(
                    rect.left + 0.5,
                    rect.top + 0.5,
                    rect.right - 0.5,
                    rect.bottom - 0.5,
                ),
                radiusX: radius,
                radiusY: radius,
            },
            &rb,
            1.0,
            None,
        );
    }
}

/// Exact macOS Tahoe Liquid Glass bovenbalk over kristalheldere lage-alfa Acrylic blur
pub unsafe fn draw_topbar_liquid_glass(
    ctx: &ID2D1DeviceContext,
    rect: D2D_RECT_F,
    settings: &DockSettings,
) {
    let dark = settings.dark_mode;
    let is_liquid = settings.glass_material.eq_ignore_ascii_case("liquid-glass");
    let is_solid = settings.glass_material.eq_ignore_ascii_case("solid");

    if is_liquid {
        let stops = if dark {
            [
                D2D1_GRADIENT_STOP {
                    position: 0.0,
                    color: rgba(14.0 / 255.0, 22.0 / 255.0, 38.0 / 255.0, 0.68),
                },
                D2D1_GRADIENT_STOP {
                    position: 0.5,
                    color: rgba(20.0 / 255.0, 34.0 / 255.0, 58.0 / 255.0, 0.58),
                },
                D2D1_GRADIENT_STOP {
                    position: 1.0,
                    color: rgba(16.0 / 255.0, 26.0 / 255.0, 46.0 / 255.0, 0.68),
                },
            ]
        } else {
            [
                D2D1_GRADIENT_STOP {
                    position: 0.0,
                    color: rgba(244.0 / 255.0, 248.0 / 255.0, 1.0, 0.72),
                },
                D2D1_GRADIENT_STOP {
                    position: 0.5,
                    color: rgba(234.0 / 255.0, 244.0 / 255.0, 1.0, 0.64),
                },
                D2D1_GRADIENT_STOP {
                    position: 1.0,
                    color: rgba(242.0 / 255.0, 247.0 / 255.0, 1.0, 0.72),
                },
            ]
        };
        if let Ok(sc) = ID2D1RenderTarget::CreateGradientStopCollection(
            ctx,
            &stops,
            D2D1_GAMMA_2_2,
            D2D1_EXTEND_MODE_CLAMP,
        ) {
            let props = D2D1_LINEAR_GRADIENT_BRUSH_PROPERTIES {
                startPoint: pt(rect.left, rect.top),
                endPoint: pt(rect.right, rect.top),
            };
            if let Ok(bg) = ctx.CreateLinearGradientBrush(&props, None, &sc) {
                ctx.FillRectangle(&rect, &bg);
            }
        }
        // Onderste rand + lichtgevende Fresnel specular lijn
        let rim = if dark {
            rgba(1.0, 1.0, 1.0, 0.22)
        } else {
            rgba(1.0, 1.0, 1.0, 0.48)
        };
        if let Ok(rb) = ctx.CreateSolidColorBrush(&rim, None) {
            ctx.DrawLine(pt(rect.left, rect.bottom - 0.5), pt(rect.right, rect.bottom - 0.5), &rb, 1.0, None);
        }
        draw_fresnel_light_beam(ctx, rect.left, rect.right, rect.bottom - 1.2, 1.2, dark);
    } else {
        let a = if is_solid { 0.94 } else { 0.78 };
        let bg = if dark {
            rgba(15.0 / 255.0, 21.0 / 255.0, 34.0 / 255.0, a)
        } else {
            rgba(244.0 / 255.0, 247.0 / 255.0, 252.0 / 255.0, a)
        };
        if let Ok(b) = ctx.CreateSolidColorBrush(&bg, None) {
            ctx.FillRectangle(&rect, &b);
        }
        let rim = if dark {
            rgba(1.0, 1.0, 1.0, 0.16)
        } else {
            rgba(15.0 / 255.0, 23.0 / 255.0, 42.0 / 255.0, 0.14)
        };
        if let Ok(rb) = ctx.CreateSolidColorBrush(&rim, None) {
            ctx.DrawLine(pt(rect.left, rect.bottom - 0.5), pt(rect.right, rect.bottom - 0.5), &rb, 1.0, None);
        }
    }
}

/// Tekent een glanzende 45-graden Tahoe glas-tegel voor systeempictogrammen en gem-badges
pub unsafe fn draw_gradient_tile(
    ctx: &ID2D1DeviceContext,
    rect: D2D_RECT_F,
    radius: f32,
    top_left: D2D1_COLOR_F,
    bottom_right: D2D1_COLOR_F,
) {
    let stops = [
        D2D1_GRADIENT_STOP {
            position: 0.0,
            color: top_left,
        },
        D2D1_GRADIENT_STOP {
            position: 1.0,
            color: bottom_right,
        },
    ];
    let rr = D2D1_ROUNDED_RECT {
        rect,
        radiusX: radius,
        radiusY: radius,
    };
    if let Ok(sc) = ID2D1RenderTarget::CreateGradientStopCollection(
        ctx,
        &stops,
        D2D1_GAMMA_2_2,
        D2D1_EXTEND_MODE_CLAMP,
    ) {
        let props = D2D1_LINEAR_GRADIENT_BRUSH_PROPERTIES {
            startPoint: pt(rect.left, rect.top),
            endPoint: pt(rect.right, rect.bottom),
        };
        if let Ok(b) = ctx.CreateLinearGradientBrush(&props, None, &sc) {
            ctx.FillRoundedRectangle(&rr, &b);
        }
    }
    // Bovenste glasglans + subtiele rand
    let gloss_stops = [
        D2D1_GRADIENT_STOP {
            position: 0.0,
            color: rgba(1.0, 1.0, 1.0, 0.30),
        },
        D2D1_GRADIENT_STOP {
            position: 0.45,
            color: rgba(1.0, 1.0, 1.0, 0.0),
        },
    ];
    if let Ok(gsc) = ID2D1RenderTarget::CreateGradientStopCollection(
        ctx,
        &gloss_stops,
        D2D1_GAMMA_2_2,
        D2D1_EXTEND_MODE_CLAMP,
    ) {
        let props = D2D1_LINEAR_GRADIENT_BRUSH_PROPERTIES {
            startPoint: pt(rect.left, rect.top),
            endPoint: pt(rect.left, rect.bottom),
        };
        if let Ok(gb) = ctx.CreateLinearGradientBrush(&props, None, &gsc) {
            ctx.FillRoundedRectangle(&rr, &gb);
        }
    }
    if let Ok(rim) = ctx.CreateSolidColorBrush(&rgba(1.0, 1.0, 1.0, 0.34), None) {
        ctx.DrawRoundedRectangle(&rr, &rim, 0.9, None);
    }
}

pub unsafe fn draw_toggle_switch(
    ctx: &ID2D1DeviceContext,
    rect: D2D_RECT_F,
    checked: bool,
    dark: bool,
) {
    let h = (rect.bottom - rect.top).max(16.0);
    let r = h * 0.5;
    let track_color = if checked {
        rgba(0.22, 0.74, 0.97, 0.96)
    } else if dark {
        rgba(1.0, 1.0, 1.0, 0.16)
    } else {
        rgba(0.10, 0.16, 0.26, 0.20)
    };
    let rr = D2D1_ROUNDED_RECT {
        rect,
        radiusX: r,
        radiusY: r,
    };
    if let Ok(b) = ctx.CreateSolidColorBrush(&track_color, None) {
        ctx.FillRoundedRectangle(&rr, &b);
    }
    let knob_r = (h * 0.5) - 2.5;
    let knob_x = if checked {
        rect.right - knob_r - 2.5
    } else {
        rect.left + knob_r + 2.5
    };
    let knob_y = (rect.top + rect.bottom) * 0.5;
    let ellipse = D2D1_ELLIPSE {
        point: pt(knob_x, knob_y),
        radiusX: knob_r,
        radiusY: knob_r,
    };
    if let Ok(kb) = ctx.CreateSolidColorBrush(&rgba(1.0, 1.0, 1.0, 0.98), None) {
        ctx.FillEllipse(&ellipse, &kb);
    }
}

pub unsafe fn draw_slider_bar(
    ctx: &ID2D1DeviceContext,
    track_rect: D2D_RECT_F,
    norm_value: f32,
    dark: bool,
) {
    let t = norm_value.clamp(0.0, 1.0);
    let cy = (track_rect.top + track_rect.bottom) * 0.5;
    let track_h = 5.0;
    let bg_rect = rect_f(
        track_rect.left,
        cy - track_h * 0.5,
        track_rect.right,
        cy + track_h * 0.5,
    );
    let bg_col = if dark {
        rgba(1.0, 1.0, 1.0, 0.16)
    } else {
        rgba(0.12, 0.18, 0.28, 0.18)
    };
    if let Ok(b) = ctx.CreateSolidColorBrush(&bg_col, None) {
        ctx.FillRoundedRectangle(
            &D2D1_ROUNDED_RECT {
                rect: bg_rect,
                radiusX: 2.5,
                radiusY: 2.5,
            },
            &b,
        );
    }

    let knob_x = track_rect.left + (track_rect.right - track_rect.left) * t;
    let fill_rect = rect_f(
        track_rect.left,
        cy - track_h * 0.5,
        knob_x.max(track_rect.left + 4.0),
        cy + track_h * 0.5,
    );
    if let Ok(fb) = ctx.CreateSolidColorBrush(&rgba(0.22, 0.74, 0.98, 0.96), None) {
        ctx.FillRoundedRectangle(
            &D2D1_ROUNDED_RECT {
                rect: fill_rect,
                radiusX: 2.5,
                radiusY: 2.5,
            },
            &fb,
        );
    }

    let knob = D2D1_ELLIPSE {
        point: pt(knob_x, cy),
        radiusX: 7.5,
        radiusY: 7.5,
    };
    if let Ok(kb) = ctx.CreateSolidColorBrush(&rgba(1.0, 1.0, 1.0, 0.98), None) {
        ctx.FillEllipse(&knob, &kb);
    }
    if let Ok(ring) = ctx.CreateSolidColorBrush(&rgba(0.12, 0.56, 0.88, 0.65), None) {
        ctx.DrawEllipse(&knob, &ring, 1.2, None);
    }
}

pub unsafe fn draw_mini_dock_preview(
    ctx: &ID2D1DeviceContext,
    stage_rect: D2D_RECT_F,
    settings: &DockSettings,
) {
    let stops = if settings.dark_mode {
        [
            D2D1_GRADIENT_STOP {
                position: 0.0,
                color: rgba(0.08, 0.14, 0.28, 0.96),
            },
            D2D1_GRADIENT_STOP {
                position: 0.52,
                color: rgba(0.22, 0.15, 0.36, 0.95),
            },
            D2D1_GRADIENT_STOP {
                position: 1.0,
                color: rgba(0.06, 0.22, 0.34, 0.96),
            },
        ]
    } else {
        [
            D2D1_GRADIENT_STOP {
                position: 0.0,
                color: rgba(0.48, 0.76, 0.98, 0.96),
            },
            D2D1_GRADIENT_STOP {
                position: 0.52,
                color: rgba(0.84, 0.70, 0.96, 0.96),
            },
            D2D1_GRADIENT_STOP {
                position: 1.0,
                color: rgba(0.56, 0.88, 0.84, 0.96),
            },
        ]
    };
    let stage_rr = D2D1_ROUNDED_RECT {
        rect: stage_rect,
        radiusX: 14.0,
        radiusY: 14.0,
    };
    if let Ok(sc) = ID2D1RenderTarget::CreateGradientStopCollection(
        ctx,
        &stops,
        D2D1_GAMMA_2_2,
        D2D1_EXTEND_MODE_CLAMP,
    ) {
        let props = D2D1_LINEAR_GRADIENT_BRUSH_PROPERTIES {
            startPoint: pt(stage_rect.left, stage_rect.top),
            endPoint: pt(stage_rect.right, stage_rect.bottom),
        };
        if let Ok(bg) = ctx.CreateLinearGradientBrush(&props, None, &sc) {
            ctx.FillRoundedRectangle(&stage_rr, &bg);
        }
    }
    if let Ok(srim) = ctx.CreateSolidColorBrush(&rgba(1.0, 1.0, 1.0, 0.16), None) {
        ctx.DrawRoundedRectangle(&stage_rr, &srim, 1.0, None);
    }

    let tile_count = 6;
    let tile_sz = (settings.icon_size as f32 * 0.50).clamp(20.0, 34.0);
    let gap = (settings.icon_spacing as f32 * 0.65).clamp(3.0, 11.0);
    let pad = (settings.dock_padding as f32 * 0.65).clamp(5.0, 12.0);
    let dock_w = tile_count as f32 * tile_sz + (tile_count - 1) as f32 * gap + pad * 2.0;
    let dock_h = tile_sz + pad * 2.0 + 4.0;
    let cx = (stage_rect.left + stage_rect.right) * 0.5;
    let dock_left = cx - dock_w * 0.5;
    let dock_bottom = stage_rect.bottom - (settings.edge_offset as f32 * 0.35).clamp(6.0, 16.0);
    let dock_rect = rect_f(dock_left, dock_bottom - dock_h, dock_left + dock_w, dock_bottom);
    let dock_r = (settings.corner_radius as f32 * 0.65).clamp(0.0, dock_h * 0.5);

    draw_liquid_glass_panel(ctx, dock_rect, dock_r, settings, 1.0, true);

    let tile_grads: [(D2D1_COLOR_F, D2D1_COLOR_F); 6] = [
        (rgba(0.22, 0.74, 0.97, 0.98), rgba(0.14, 0.42, 0.92, 0.98)),
        (rgba(0.98, 0.75, 0.16, 0.98), rgba(0.92, 0.42, 0.12, 0.98)),
        (rgba(0.20, 0.83, 0.60, 0.98), rgba(0.06, 0.58, 0.46, 0.98)),
        (rgba(0.66, 0.55, 0.98, 0.98), rgba(0.42, 0.24, 0.86, 0.98)),
        (rgba(0.98, 0.44, 0.52, 0.98), rgba(0.84, 0.18, 0.36, 0.98)),
        (rgba(0.38, 0.65, 0.98, 0.98), rgba(0.22, 0.32, 0.82, 0.98)),
    ];
    let (ir, ig, ib) = resolve_indicator_rgb(&settings.indicator_color, settings.dark_mode);
    let ind_brush: Option<ID2D1SolidColorBrush> =
        ctx.CreateSolidColorBrush(&rgba(ir, ig, ib, 0.96), None).ok();

    for (i, (c_top, c_bot)) in tile_grads.iter().enumerate() {
        let tx = dock_left + pad + i as f32 * (tile_sz + gap);
        let ty = dock_rect.top + pad;
        let t_rect = rect_f(tx, ty, tx + tile_sz, ty + tile_sz);
        if settings.show_icon_backgrounds {
            if let Ok(bg_b) = ctx.CreateSolidColorBrush(
                &rgba(1.0, 1.0, 1.0, if settings.dark_mode { 0.16 } else { 0.42 }),
                None,
            ) {
                ctx.FillRoundedRectangle(
                    &D2D1_ROUNDED_RECT {
                        rect: t_rect,
                        radiusX: tile_sz * 0.25,
                        radiusY: tile_sz * 0.25,
                    },
                    &bg_b,
                );
            }
        }
        let inner = rect_f(tx + 2.5, ty + 2.5, tx + tile_sz - 2.5, ty + tile_sz - 2.5);
        draw_gradient_tile(ctx, inner, tile_sz * 0.22, *c_top, *c_bot);

        if settings.show_running_indicators && (i == 1 || i == 3) {
            if let Some(ref ib_brush) = ind_brush {
                let icx = tx + tile_sz * 0.5;
                let icy = dock_rect.bottom - 3.5;
                if settings.indicator_style.eq_ignore_ascii_case("pill") {
                    ctx.FillRoundedRectangle(
                        &D2D1_ROUNDED_RECT {
                            rect: rect_f(icx - 5.0, icy - 1.5, icx + 5.0, icy + 1.5),
                            radiusX: 1.5,
                            radiusY: 1.5,
                        },
                        ib_brush,
                    );
                } else {
                    ctx.FillEllipse(
                        &D2D1_ELLIPSE {
                            point: pt(icx, icy),
                            radiusX: 2.0,
                            radiusY: 2.0,
                        },
                        ib_brush,
                    );
                }
            }
        }
    }
}
`,
    },
    {
      path: 'src/render/d2d_dock.rs',
      language: 'rust',
      summary: 'Direct2D + DirectComposition macOS Tahoe Liquid Glass Dock (subpixel antialiased hoeken, zachte slagschaduw, chromatisch Fresnel-prisma, echte omhoog-poppende hover-magnificatie, drag-and-drop, Startmenu, App-kiezer & Instellingen)',
      content: `use crate::dock_engine::{
    calculate_magnification_scale, compute_dock_position_px, cubic_ease_out,
    is_protected_system_process,
};
use crate::render::d2d_context_menu::{ContextMenuAction, ContextMenuEntry, MenuIconKind};
use crate::render::glass::{
    draw_gradient_tile, draw_liquid_glass_panel, draw_text_line, make_text_format, pt,
    rect_contains, rect_f, rgba, D2dSurface, WM_MOUSELEAVE_CODE,
};
use crate::settings::{resolve_indicator_rgb, resolve_tint_rgb, DockPlacement, DockSettings};
use crate::state::{
    check_for_updates_async, current_settings, drain_update_events, exit_macdock_cleanly,
    hide_dock_tooltip, is_context_menu_open, open_app_picker_window, open_context_menu,
    open_settings_window, pin_app_path, show_dock_tooltip, toggle_spotlight_window,
    toggle_start_menu_window, update_settings, WM_APP_REFRESH_RUNNING, WM_APP_SETTINGS_CHANGED,
    WM_APP_UPDATE_EVENT,
};
use crate::win32::backdrop::{apply_window_backdrop, BackdropMode};
use crate::win32::monitors::{enumerate_monitors, MonitorDescriptor};
use crate::win32::shell_launch::{extract_icon_bitmap, launch_target, open_windows_start};
use crate::win32::shell_overlay::is_windows_shell_overlay_active;
use crate::win32::system_services::{
    enumerate_running_windows, focus_window, query_recycle_bin, RecycleBinStatus, RunningWindowInfo,
};
use crate::win32::taskbar::restore_all_taskbars_safe;
use std::collections::HashMap;
use std::path::Path;
use windows::core::{w, Result};
use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, POINT, RECT, WPARAM};
use windows::Win32::Graphics::Direct2D::Common::D2D_RECT_F;
use windows::Win32::Graphics::Direct2D::{
    ID2D1Bitmap1, D2D1_ELLIPSE, D2D1_INTERPOLATION_MODE_LINEAR, D2D1_ROUNDED_RECT,
};
use windows::Win32::Graphics::DirectWrite::{IDWriteTextFormat, DWRITE_TEXT_ALIGNMENT_CENTER};
use windows::Win32::Graphics::Gdi::ValidateRect;
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::Input::KeyboardAndMouse::{
    RegisterHotKey, TrackMouseEvent, UnregisterHotKey, MOD_ALT, MOD_CONTROL, MOD_NOREPEAT,
    MOD_SHIFT, TME_LEAVE, TRACKMOUSEEVENT, VK_SPACE,
};
use windows::Win32::UI::Shell::{DragAcceptFiles, DragFinish, DragQueryFileW, HDROP};
use windows::Win32::UI::WindowsAndMessaging::{
    CreateWindowExW, DefWindowProcW, DestroyWindow, GetCursorPos, GetWindowLongPtrW,
    GetWindowRect, KillTimer, LoadCursorW, RegisterClassExW, RegisterWindowMessageW, SetCursor,
    SetTimer, SetWindowLongPtrW, SetWindowPos, ShowWindow, CS_HREDRAW, CS_VREDRAW, GWLP_USERDATA,
    HWND_TOPMOST, IDC_ARROW, SWP_NOACTIVATE, SWP_NOZORDER, SW_SHOWNOACTIVATE, WM_DESTROY,
    WM_DROPFILES, WM_HOTKEY, WM_LBUTTONDOWN, WM_LBUTTONUP, WM_MOUSEMOVE, WM_NCHITTEST, WM_PAINT,
    WM_RBUTTONUP, WM_SETCURSOR, WM_TIMER, WNDCLASSEXW, WS_EX_NOREDIRECTIONBITMAP,
    WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_POPUP,
};

const HOTKEY_RESTORE_TASKBAR: i32 = 1001;
const HOTKEY_QUIT_MACDOCK: i32 = 1002;
const HOTKEY_SPOTLIGHT: i32 = 1003;
const TIMER_TICK: usize = 1;
const TIMER_REFRESH_STATE: usize = 2;
const TIMER_STARTUP_UPDATE: usize = 3;
const TIMER_REFRESH_QUICK: usize = 4;

static STARTUP_UPDATE_SCHEDULED: std::sync::atomic::AtomicBool =
    std::sync::atomic::AtomicBool::new(false);

// Transparante schaduw- en magnificatiemarges rondom de glazen Dock-pil (geen hoekclipping!)
const SHADOW_PAD_X: f32 = 24.0;
const SHADOW_PAD_TOP: f32 = 28.0;
const SHADOW_PAD_BOTTOM: f32 = 22.0;

#[derive(Clone)]
enum SlotKind {
    Start,
    Search,
    Pinned {
        index: usize,
        name: String,
        target: String,
        arguments: Option<String>,
        working_dir: Option<String>,
        running_hwnd: Option<HWND>,
        running_pid: Option<u32>,
        running_exe: Option<String>,
    },
    Running {
        hwnd: HWND,
        pid: u32,
        name: String,
        exe_path: String,
    },
    RecycleBin,
    AddApp,
    Settings,
    Divider,
}

#[derive(Clone)]
struct DockSlot {
    kind: SlotKind,
    label: String,
    icon_key: Option<String>,
    rect: D2D_RECT_F,
    scale: f32,
}

struct DockWindowState {
    hwnd: HWND,
    settings: DockSettings,
    monitor: MonitorDescriptor,
    surface: D2dSurface,
    badge_fmt: IDWriteTextFormat,
    icon_cache: HashMap<String, Option<ID2D1Bitmap1>>,
    slots: Vec<DockSlot>,
    running_windows: Vec<RunningWindowInfo>,
    recycle_bin: RecycleBinStatus,
    hover_pos: Option<(f32, f32)>,
    hovered_slot: Option<usize>,
    tracking_mouse: bool,
    hide_progress: f64,
    target_hidden: bool,
    drag_pinned_index: Option<usize>,
    drag_start_pos: (f32, f32),
    dragging_reorder: bool,
    pill_rect_dip: D2D_RECT_F,
    win_x_px: i32,
    win_y_px: i32,
    width_px: i32,
    height_px: i32,
    frame_counter: u32,
    activate_existing_msg: u32,
}

pub struct D2dDockWindow {
    hwnd: HWND,
}

impl D2dDockWindow {
    pub fn create(settings: DockSettings, monitor: MonitorDescriptor) -> Result<Self> {
        unsafe {
            let hinstance = GetModuleHandleW(None)?;
            let class_name = w!("MacDockRustD2DWindow");
            let arrow_cursor = LoadCursorW(None, IDC_ARROW).unwrap_or_default();

            let wc = WNDCLASSEXW {
                cbSize: std::mem::size_of::<WNDCLASSEXW>() as u32,
                style: CS_HREDRAW | CS_VREDRAW,
                lpfnWndProc: Some(dock_wnd_proc),
                hInstance: hinstance.into(),
                hCursor: arrow_cursor,
                lpszClassName: class_name,
                ..Default::default()
            };
            let _ = RegisterClassExW(&wc);

            let dpi_scale = (monitor.dpi_scale_percent as f64 / 100.0).max(1.0);
            let init_w = (600.0 * dpi_scale).round() as i32;
            let init_h = (130.0 * dpi_scale).round() as i32;

            let hwnd = CreateWindowExW(
                WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOREDIRECTIONBITMAP,
                class_name,
                w!("MacDock"),
                WS_POPUP,
                monitor.work_area.left + 100,
                monitor.work_area.top + 100,
                init_w,
                init_h,
                None,
                None,
                hinstance,
                None,
            )?;

            let surface = D2dSurface::create(hwnd, init_w as u32, init_h as u32, dpi_scale)?;
            let badge_fmt =
                make_text_format(&surface.dwrite, 16.0, 2, DWRITE_TEXT_ALIGNMENT_CENTER)?;

            let running_windows = enumerate_running_windows();
            let recycle_bin = query_recycle_bin();

            let mut state = Box::new(DockWindowState {
                hwnd,
                settings,
                monitor,
                surface,
                badge_fmt,
                icon_cache: HashMap::new(),
                slots: Vec::new(),
                running_windows,
                recycle_bin,
                hover_pos: None,
                hovered_slot: None,
                tracking_mouse: false,
                hide_progress: 0.0,
                target_hidden: false,
                drag_pinned_index: None,
                drag_start_pos: (0.0, 0.0),
                dragging_reorder: false,
                pill_rect_dip: rect_f(SHADOW_PAD_X, SHADOW_PAD_TOP, 540.0, 90.0),
                win_x_px: 0,
                win_y_px: 0,
                width_px: init_w,
                height_px: init_h,
                frame_counter: 0,
                activate_existing_msg: RegisterWindowMessageW(w!("MacDock_ActivateExistingInstance_v1")),
            });

            state.apply_backdrop();
            state.rebuild_slots_and_layout(true);
            state.render();

            let raw_ptr = Box::into_raw(state);
            SetWindowLongPtrW(hwnd, GWLP_USERDATA, raw_ptr as isize);

            DragAcceptFiles(hwnd, true);
            let _ = RegisterHotKey(
                hwnd,
                HOTKEY_RESTORE_TASKBAR,
                MOD_CONTROL | MOD_SHIFT | MOD_NOREPEAT,
                'R' as u32,
            );
            let _ = RegisterHotKey(
                hwnd,
                HOTKEY_QUIT_MACDOCK,
                MOD_CONTROL | MOD_SHIFT | MOD_NOREPEAT,
                'Q' as u32,
            );
            let _ = RegisterHotKey(
                hwnd,
                HOTKEY_SPOTLIGHT,
                MOD_ALT | MOD_NOREPEAT,
                VK_SPACE.0 as u32,
            );

            let check_updates_on_startup = (*raw_ptr).settings.check_for_updates_on_startup;
            let _ = ShowWindow(hwnd, SW_SHOWNOACTIVATE);
            let _ = SetTimer(hwnd, TIMER_TICK, 16, None);
            let _ = SetTimer(hwnd, TIMER_REFRESH_STATE, 1500, None);
            if check_updates_on_startup
                && !STARTUP_UPDATE_SCHEDULED.swap(true, std::sync::atomic::Ordering::SeqCst)
            {
                let _ = SetTimer(hwnd, TIMER_STARTUP_UPDATE, 4000, None);
            }

            Ok(Self { hwnd })
        }
    }

    pub fn hwnd(&self) -> HWND {
        self.hwnd
    }
}

impl Drop for D2dDockWindow {
    fn drop(&mut self) {
        unsafe {
            if !self.hwnd.0.is_null() {
                let _ = UnregisterHotKey(self.hwnd, HOTKEY_RESTORE_TASKBAR);
                let _ = UnregisterHotKey(self.hwnd, HOTKEY_QUIT_MACDOCK);
                let _ = UnregisterHotKey(self.hwnd, HOTKEY_SPOTLIGHT);
                let _ = DestroyWindow(self.hwnd);
            }
        }
    }
}

impl DockWindowState {
    fn dpi_scale(&self) -> f64 {
        (self.monitor.dpi_scale_percent as f64 / 100.0).max(1.0)
    }

    fn is_vertical(&self) -> bool {
        matches!(
            self.settings.placement,
            DockPlacement::Left | DockPlacement::Right
        )
    }

    unsafe fn apply_backdrop(&self) {
        let tint = resolve_tint_rgb(
            &self.settings.dock_tint,
            &self.settings.custom_tint_hex,
            self.settings.dark_mode,
        );
        // Zuiver transparante premultiplied DirectComposition: geen grijze DWM-waas, geen hoekclipping, volledige slagschaduw!
        apply_window_backdrop(
            self.hwnd,
            BackdropMode::ClearTransparent,
            &self.settings.glass_material,
            self.settings.dark_mode,
            false,
            tint,
        );
    }

    fn refresh_monitor_bounds(&mut self) {
        let monitors = enumerate_monitors();
        if let Some(found) = monitors
            .into_iter()
            .find(|m| m.device_name.eq_ignore_ascii_case(&self.monitor.device_name))
        {
            self.monitor = found;
        }
    }

    unsafe fn ensure_icon_loaded(&mut self, key: &str, path: &str) {
        if self.icon_cache.contains_key(key) {
            return;
        }
        let bmp = extract_icon_bitmap(&self.surface.d2d_context, path);
        self.icon_cache.insert(key.to_string(), bmp);
    }

    unsafe fn rebuild_slots_and_layout(&mut self, reposition: bool) {
        let mut slots = Vec::new();

        if self.settings.show_start_and_search_on_dock {
            slots.push(DockSlot {
                kind: SlotKind::Start,
                label: if self.settings.use_mac_dock_start_menu {
                    "MacDock Startmenu".to_string()
                } else {
                    "Windows Start".to_string()
                },
                icon_key: None,
                rect: rect_f(0.0, 0.0, 0.0, 0.0),
                scale: 1.0,
            });
            slots.push(DockSlot {
                kind: SlotKind::Search,
                label: "Spotlight (Alt+Space)".to_string(),
                icon_key: None,
                rect: rect_f(0.0, 0.0, 0.0, 0.0),
                scale: 1.0,
            });
            slots.push(DockSlot {
                kind: SlotKind::Divider,
                label: String::new(),
                icon_key: None,
                rect: rect_f(0.0, 0.0, 0.0, 0.0),
                scale: 1.0,
            });
        }

        let pinned_snapshot = self.settings.pinned_items.clone();
        let mut pinned_stems: Vec<String> = Vec::new();
        for (idx, item) in pinned_snapshot.iter().enumerate() {
            let stem = Path::new(&item.target_path)
                .file_stem()
                .map(|s| s.to_string_lossy().to_ascii_lowercase())
                .unwrap_or_default();
            if !stem.is_empty() {
                pinned_stems.push(stem.clone());
            }
            let matched_win = self.running_windows.iter().find(|w| {
                w.exe_path.eq_ignore_ascii_case(&item.target_path)
                    || (!stem.is_empty() && w.process_stem.eq_ignore_ascii_case(&stem))
            });
            let running_hwnd = matched_win.map(|w| w.hwnd);
            let running_pid = matched_win.map(|w| w.pid);
            let running_exe = matched_win.map(|w| w.exe_path.clone());

            let key = item.target_path.to_ascii_lowercase();
            self.ensure_icon_loaded(&key, &item.target_path);

            slots.push(DockSlot {
                kind: SlotKind::Pinned {
                    index: idx,
                    name: item.display_name.clone(),
                    target: item.target_path.clone(),
                    arguments: item.arguments.clone(),
                    working_dir: item.working_directory.clone(),
                    running_hwnd,
                    running_pid,
                    running_exe,
                },
                label: item.display_name.clone(),
                icon_key: Some(key),
                rect: rect_f(0.0, 0.0, 0.0, 0.0),
                scale: 1.0,
            });
        }

        if self.settings.show_running_apps_section {
            let extras: Vec<RunningWindowInfo> = self
                .running_windows
                .iter()
                .filter(|w| {
                    let s = w.process_stem.to_ascii_lowercase();
                    !pinned_stems.iter().any(|ps| ps == &s)
                        && !pinned_snapshot
                            .iter()
                            .any(|p| p.target_path.eq_ignore_ascii_case(&w.exe_path))
                })
                .take(6)
                .cloned()
                .collect();

            if !extras.is_empty() {
                slots.push(DockSlot {
                    kind: SlotKind::Divider,
                    label: String::new(),
                    icon_key: None,
                    rect: rect_f(0.0, 0.0, 0.0, 0.0),
                    scale: 1.0,
                });
                for rw in extras {
                    let key = rw.exe_path.to_ascii_lowercase();
                    self.ensure_icon_loaded(&key, &rw.exe_path);
                    let label = if rw.title.len() > 26 {
                        rw.process_stem.clone()
                    } else {
                        rw.title.clone()
                    };
                    slots.push(DockSlot {
                        kind: SlotKind::Running {
                            hwnd: rw.hwnd,
                            pid: rw.pid,
                            name: label.clone(),
                            exe_path: rw.exe_path.clone(),
                        },
                        label,
                        icon_key: Some(key),
                        rect: rect_f(0.0, 0.0, 0.0, 0.0),
                        scale: 1.0,
                    });
                }
            }
        }

        slots.push(DockSlot {
            kind: SlotKind::Divider,
            label: String::new(),
            icon_key: None,
            rect: rect_f(0.0, 0.0, 0.0, 0.0),
            scale: 1.0,
        });

        if self.settings.show_recycle_bin_on_dock {
            let label = if self.recycle_bin.has_items {
                format!("Prullenbak ({} items)", self.recycle_bin.item_count)
            } else {
                "Prullenbak (leeg)".to_string()
            };
            slots.push(DockSlot {
                kind: SlotKind::RecycleBin,
                label,
                icon_key: None,
                rect: rect_f(0.0, 0.0, 0.0, 0.0),
                scale: 1.0,
            });
        }

        slots.push(DockSlot {
            kind: SlotKind::AddApp,
            label: "App toevoegen (+)".to_string(),
            icon_key: None,
            rect: rect_f(0.0, 0.0, 0.0, 0.0),
            scale: 1.0,
        });
        slots.push(DockSlot {
            kind: SlotKind::Settings,
            label: "MacDock Instellingen".to_string(),
            icon_key: None,
            rect: rect_f(0.0, 0.0, 0.0, 0.0),
            scale: 1.0,
        });

        // Geometrie van de glazen pil + transparante slagschaduw- en magnificatiemarges
        let icon_sz = self.settings.icon_size as f32;
        let gap = self.settings.icon_spacing as f32;
        let pad = self.settings.dock_padding as f32;
        let divider_span = 12.0f32;
        let indicator_band = 6.0f32;

        let mut total_main = pad * 2.0 + 4.0;
        for (idx, s) in slots.iter().enumerate() {
            total_main += match s.kind {
                SlotKind::Divider => divider_span,
                _ => icon_sz,
            };
            if idx + 1 < slots.len() {
                total_main += gap;
            }
        }
        let cross_dip = icon_sz + pad * 2.0 + indicator_band;
        let dpi_scale = self.dpi_scale();

        let (pill_w_dip, pill_h_dip) = if self.is_vertical() {
            let max_h = (self.monitor.work_area.height as f64 / dpi_scale - 44.0).max(220.0) as f32;
            (cross_dip, total_main.min(max_h))
        } else {
            let max_w = (self.monitor.work_area.width as f64 / dpi_scale - 44.0).max(300.0) as f32;
            (total_main.min(max_w), cross_dip)
        };

        self.pill_rect_dip = rect_f(
            SHADOW_PAD_X,
            SHADOW_PAD_TOP,
            SHADOW_PAD_X + pill_w_dip,
            SHADOW_PAD_TOP + pill_h_dip,
        );

        let mut cursor = pad + 2.0;
        for s in &mut slots {
            let span = match s.kind {
                SlotKind::Divider => divider_span,
                _ => icon_sz,
            };
            if self.is_vertical() {
                let x = self.pill_rect_dip.left + pad + (pill_w_dip - pad * 2.0 - icon_sz) * 0.5;
                let y = self.pill_rect_dip.top + cursor;
                s.rect = rect_f(x, y, x + icon_sz, y + span);
            } else {
                let x = self.pill_rect_dip.left + cursor;
                let y = self.pill_rect_dip.top + pad;
                s.rect = rect_f(x, y, x + span, y + icon_sz);
            }
            cursor += span + gap;
        }
        self.slots = slots;

        let win_w_dip = pill_w_dip + SHADOW_PAD_X * 2.0;
        let win_h_dip = pill_h_dip + SHADOW_PAD_TOP + SHADOW_PAD_BOTTOM;
        let new_w_px = (win_w_dip as f64 * dpi_scale).round().max(96.0) as i32;
        let new_h_px = (win_h_dip as f64 * dpi_scale).round().max(80.0) as i32;
        let pill_w_px = (pill_w_dip as f64 * dpi_scale).round() as i32;
        let pill_h_px = (pill_h_dip as f64 * dpi_scale).round() as i32;
        let pad_x_px = (SHADOW_PAD_X as f64 * dpi_scale).round() as i32;
        let pad_top_px = (SHADOW_PAD_TOP as f64 * dpi_scale).round() as i32;

        let size_changed = new_w_px != self.width_px || new_h_px != self.height_px;
        self.width_px = new_w_px;
        self.height_px = new_h_px;

        let edge_px = (self.settings.edge_offset * dpi_scale).round() as i32;
        let top_inset_px = if self.settings.show_top_menu_bar {
            (30.0 * dpi_scale).round() as i32
        } else {
            0
        };
        let (pill_x_px, pill_y_px) = compute_dock_position_px(
            self.monitor.work_area,
            self.monitor.bounds,
            pill_w_px,
            pill_h_px,
            self.settings.placement,
            edge_px,
            top_inset_px,
        );
        self.win_x_px = pill_x_px - pad_x_px;
        self.win_y_px = pill_y_px - pad_top_px;

        if size_changed {
            let _ = self
                .surface
                .resize(self.width_px as u32, self.height_px as u32, dpi_scale);
        }
        if reposition || size_changed {
            self.apply_animated_window_position();
        }
    }

    unsafe fn apply_animated_window_position(&self) {
        let ease = cubic_ease_out(self.hide_progress);
        let slide_dist = match self.settings.placement {
            DockPlacement::Bottom => (self.height_px as f64 + self.settings.edge_offset * self.dpi_scale() + 16.0) * ease,
            DockPlacement::Top => -(self.height_px as f64 + self.settings.edge_offset * self.dpi_scale() + 16.0) * ease,
            DockPlacement::Left => -(self.width_px as f64 + self.settings.edge_offset * self.dpi_scale() + 16.0) * ease,
            DockPlacement::Right => (self.width_px as f64 + self.settings.edge_offset * self.dpi_scale() + 16.0) * ease,
        };

        let (x, y) = match self.settings.placement {
            DockPlacement::Bottom | DockPlacement::Top => {
                (self.win_x_px, self.win_y_px + slide_dist.round() as i32)
            }
            DockPlacement::Left | DockPlacement::Right => {
                (self.win_x_px + slide_dist.round() as i32, self.win_y_px)
            }
        };

        let _ = SetWindowPos(
            self.hwnd,
            HWND_TOPMOST,
            x,
            y,
            self.width_px,
            self.height_px,
            SWP_NOACTIVATE | SWP_NOZORDER,
        );
    }

    unsafe fn tick(&mut self) {
        self.frame_counter = self.frame_counter.wrapping_add(1);

        let mut should_hide = false;
        if self.settings.duck_dock_for_windows_shell_overlays
            && !self.settings.use_mac_dock_start_menu
            && self.frame_counter % 6 == 0
            && is_windows_shell_overlay_active()
        {
            should_hide = true;
        }

        if self.settings.auto_hide && !should_hide {
            let mut pt_cur = POINT::default();
            if GetCursorPos(&mut pt_cur).is_ok() {
                let b = self.monitor.bounds;
                let near_edge = match self.settings.placement {
                    DockPlacement::Bottom => {
                        pt_cur.x >= b.left
                            && pt_cur.x <= b.left + b.width
                            && pt_cur.y >= b.top + b.height - 6
                    }
                    DockPlacement::Top => {
                        pt_cur.x >= b.left
                            && pt_cur.x <= b.left + b.width
                            && pt_cur.y <= b.top + 8
                    }
                    DockPlacement::Left => {
                        pt_cur.y >= b.top
                            && pt_cur.y <= b.top + b.height
                            && pt_cur.x <= b.left + 6
                    }
                    DockPlacement::Right => {
                        pt_cur.y >= b.top
                            && pt_cur.y <= b.top + b.height
                            && pt_cur.x >= b.left + b.width - 6
                    }
                };
                let dpi = self.dpi_scale();
                let pill_l = self.win_x_px + (self.pill_rect_dip.left as f64 * dpi).round() as i32;
                let pill_t = self.win_y_px + (self.pill_rect_dip.top as f64 * dpi).round() as i32;
                let pill_r = self.win_x_px + (self.pill_rect_dip.right as f64 * dpi).round() as i32;
                let pill_b = self.win_y_px + (self.pill_rect_dip.bottom as f64 * dpi).round() as i32;
                let inside_dock = pt_cur.x >= pill_l - 10
                    && pt_cur.x <= pill_r + 10
                    && pt_cur.y >= pill_t - 16
                    && pt_cur.y <= pill_b + 10;
                should_hide =
                    !near_edge && !inside_dock && self.hover_pos.is_none() && !is_context_menu_open();
            }
        }
        self.target_hidden = should_hide;

        let step = 16.0 / (self.settings.auto_hide_duration_ms.max(120) as f64);
        let prev_hide = self.hide_progress;
        if self.target_hidden {
            self.hide_progress = (self.hide_progress + step).min(1.0);
        } else {
            self.hide_progress = (self.hide_progress - step * 1.4).max(0.0);
        }

        if (self.hide_progress - prev_hide).abs() > 0.001 {
            self.apply_animated_window_position();
        }

        // Vloeiende macOS magnificatie-interpolatie (iconen kunnen echt boven de pil uit tillen!)
        let mut any_scale_delta = false;
        let radius = (self.settings.icon_size * 2.5).max(100.0);
        let max_boost = (self.settings.magnification_boost * 0.72).min(0.42);
        let vertical = self.is_vertical();
        let hover = self.hover_pos;
        let mag_on = self.settings.magnification;

        for slot in &mut self.slots {
            if matches!(slot.kind, SlotKind::Divider) {
                continue;
            }
            let target_scale = if let Some((hx, hy)) = hover {
                let cx = (slot.rect.left + slot.rect.right) * 0.5;
                let cy = (slot.rect.top + slot.rect.bottom) * 0.5;
                let dist = if vertical {
                    (hy - cy) as f64
                } else {
                    (hx - cx) as f64
                };
                calculate_magnification_scale(dist, radius, max_boost, mag_on) as f32
            } else {
                1.0
            };
            let next = slot.scale + (target_scale - slot.scale) * 0.28;
            if (next - slot.scale).abs() > 0.002 {
                any_scale_delta = true;
            }
            slot.scale = next;
        }

        if any_scale_delta {
            self.render();
        }
    }

    fn hit_test_slot(&self, x_dip: f32, y_dip: f32) -> Option<usize> {
        for (i, slot) in self.slots.iter().enumerate() {
            if matches!(slot.kind, SlotKind::Divider) {
                continue;
            }
            let expanded = rect_f(
                slot.rect.left - 3.0,
                slot.rect.top - 10.0,
                slot.rect.right + 3.0,
                slot.rect.bottom + 4.0,
            );
            if rect_contains(expanded, x_dip, y_dip) {
                return Some(i);
            }
        }
        None
    }

    unsafe fn update_tooltip(&mut self) {
        let Some(idx) = self.hovered_slot else {
            hide_dock_tooltip();
            return;
        };
        let Some(slot) = self.slots.get(idx) else {
            hide_dock_tooltip();
            return;
        };
        if slot.label.is_empty() || self.hide_progress > 0.2 {
            hide_dock_tooltip();
            return;
        }
        let dpi = self.dpi_scale();
        let cx_dip = (slot.rect.left + slot.rect.right) * 0.5;
        let center_x_px = self.win_x_px + (cx_dip as f64 * dpi).round() as i32;
        let pill_top_px = self.win_y_px + (self.pill_rect_dip.top as f64 * dpi).round() as i32;
        let pill_bottom_px = self.win_y_px + (self.pill_rect_dip.bottom as f64 * dpi).round() as i32;
        let pill_left_px = self.win_x_px + (self.pill_rect_dip.left as f64 * dpi).round() as i32;
        let pill_right_px = self.win_x_px + (self.pill_rect_dip.right as f64 * dpi).round() as i32;
        let (anchor_x, anchor_y, above) = match self.settings.placement {
            DockPlacement::Bottom => (center_x_px, pill_top_px - 14, true),
            DockPlacement::Top => (center_x_px, pill_bottom_px + 14, false),
            DockPlacement::Left => (
                pill_right_px + 76,
                self.win_y_px + (((slot.rect.top + slot.rect.bottom) * 0.5) as f64 * dpi).round() as i32,
                false,
            ),
            DockPlacement::Right => (
                pill_left_px - 76,
                self.win_y_px + (((slot.rect.top + slot.rect.bottom) * 0.5) as f64 * dpi).round() as i32,
                false,
            ),
        };
        show_dock_tooltip(&slot.label, anchor_x, anchor_y, above, dpi);
    }

    unsafe fn render(&self) {
        let ctx = &self.surface.d2d_context;

        ctx.BeginDraw();
        ctx.Clear(Some(&rgba(0.0, 0.0, 0.0, 0.0)));

        let pill = self.pill_rect_dip;
        let pill_w = pill.right - pill.left;
        let pill_h = pill.bottom - pill.top;
        let radius = (self.settings.corner_radius as f32)
            .min(pill_h * 0.5)
            .min(pill_w * 0.5);
        draw_liquid_glass_panel(ctx, pill, radius, &self.settings, 1.0, true);

        let dark = self.settings.dark_mode;
        let (ir, ig, ib) = resolve_indicator_rgb(&self.settings.indicator_color, dark);
        let vertical = self.is_vertical();

        for (idx, slot) in self.slots.iter().enumerate() {
            if matches!(slot.kind, SlotKind::Divider) {
                let div_col = if dark {
                    rgba(1.0, 1.0, 1.0, 0.30)
                } else {
                    rgba(0.10, 0.16, 0.26, 0.24)
                };
                if let Ok(db) = ctx.CreateSolidColorBrush(&div_col, None) {
                    if vertical {
                        let y = (slot.rect.top + slot.rect.bottom) * 0.5;
                        ctx.DrawLine(
                            pt(slot.rect.left + 8.0, y),
                            pt(slot.rect.right - 8.0, y),
                            &db,
                            1.2,
                            None,
                        );
                    } else {
                        let x = (slot.rect.left + slot.rect.right) * 0.5;
                        ctx.DrawLine(
                            pt(x, slot.rect.top + 8.0),
                            pt(x, slot.rect.bottom - 8.0),
                            &db,
                            1.2,
                            None,
                        );
                    }
                }
                continue;
            }

            let base_w = slot.rect.right - slot.rect.left;
            let base_h = slot.rect.bottom - slot.rect.top;
            let draw_w = base_w * slot.scale;
            let draw_h = base_h * slot.scale;
            let cx = (slot.rect.left + slot.rect.right) * 0.5;
            let cy = (slot.rect.top + slot.rect.bottom) * 0.5;
            let lift = if !vertical {
                (draw_h - base_h) * 0.62
            } else {
                0.0
            };
            let r = rect_f(
                cx - draw_w * 0.5,
                cy - draw_h * 0.5 - lift,
                cx + draw_w * 0.5,
                cy + draw_h * 0.5 - lift,
            );
            let is_hovered = self.hovered_slot == Some(idx);

            // Optionele Tahoe glas-tegel achtergrond of hover-gloed
            if self.settings.show_icon_backgrounds || is_hovered {
                let tile_rad = (draw_w * 0.25).clamp(7.0, 15.0);
                let top_col = if is_hovered {
                    rgba(1.0, 1.0, 1.0, if dark { 0.32 } else { 0.62 })
                } else {
                    rgba(1.0, 1.0, 1.0, if dark { 0.16 } else { 0.42 })
                };
                let bot_col = if is_hovered {
                    rgba(0.73, 0.90, 0.99, if dark { 0.18 } else { 0.38 })
                } else {
                    rgba(1.0, 1.0, 1.0, if dark { 0.06 } else { 0.18 })
                };
                draw_gradient_tile(ctx, r, tile_rad, top_col, bot_col);
            }

            match &slot.kind {
                SlotKind::Start => self.draw_start_icon(ctx, r),
                SlotKind::Search => self.draw_search_icon(ctx, r),
                SlotKind::RecycleBin => self.draw_trash_icon(ctx, r, self.recycle_bin.has_items),
                SlotKind::AddApp => self.draw_plus_icon(ctx, r),
                SlotKind::Settings => self.draw_settings_icon(ctx, r),
                SlotKind::Pinned {
                    name, running_hwnd, ..
                } => {
                    self.draw_app_icon(ctx, r, slot.icon_key.as_deref(), name, idx);
                    if self.settings.show_running_indicators && running_hwnd.is_some() {
                        self.draw_running_indicator(ctx, slot.rect, (ir, ig, ib), vertical);
                    }
                }
                SlotKind::Running { name, .. } => {
                    self.draw_app_icon(ctx, r, slot.icon_key.as_deref(), name, idx + 7);
                    if self.settings.show_running_indicators {
                        self.draw_running_indicator(ctx, slot.rect, (ir, ig, ib), vertical);
                    }
                }
                SlotKind::Divider => {}
            }
        }

        let _ = ctx.EndDraw(None, None);
        self.surface.present();
    }

    unsafe fn draw_app_icon(
        &self,
        ctx: &windows::Win32::Graphics::Direct2D::ID2D1DeviceContext,
        r: D2D_RECT_F,
        icon_key: Option<&str>,
        name: &str,
        color_seed: usize,
    ) {
        if let Some(key) = icon_key {
            if let Some(Some(bmp)) = self.icon_cache.get(key) {
                let inset = (r.right - r.left) * 0.10;
                let dest = rect_f(
                    r.left + inset,
                    r.top + inset,
                    r.right - inset,
                    r.bottom - inset,
                );
                ctx.DrawBitmap(
                    bmp,
                    Some(&dest),
                    1.0,
                    D2D1_INTERPOLATION_MODE_LINEAR,
                    None,
                    None,
                );
                return;
            }
        }

        let palette: [(windows::Win32::Graphics::Direct2D::Common::D2D1_COLOR_F, windows::Win32::Graphics::Direct2D::Common::D2D1_COLOR_F); 6] = [
            (rgba(0.22, 0.74, 0.97, 0.96), rgba(0.14, 0.42, 0.92, 0.96)),
            (rgba(0.66, 0.55, 0.98, 0.96), rgba(0.42, 0.24, 0.86, 0.96)),
            (rgba(0.20, 0.83, 0.60, 0.96), rgba(0.06, 0.58, 0.46, 0.96)),
            (rgba(0.98, 0.68, 0.20, 0.96), rgba(0.90, 0.36, 0.14, 0.96)),
            (rgba(0.98, 0.44, 0.52, 0.96), rgba(0.84, 0.18, 0.36, 0.96)),
            (rgba(0.26, 0.78, 0.92, 0.96), rgba(0.10, 0.48, 0.78, 0.96)),
        ];
        let (c_top, c_bot) = palette[color_seed % palette.len()];
        let inner = rect_f(r.left + 3.0, r.top + 3.0, r.right - 3.0, r.bottom - 3.0);
        let rad = ((inner.right - inner.left) * 0.25).clamp(6.0, 14.0);
        draw_gradient_tile(ctx, inner, rad, c_top, c_bot);
        let letter: String = name
            .chars()
            .next()
            .unwrap_or('A')
            .to_uppercase()
            .collect();
        draw_text_line(ctx, &self.badge_fmt, &letter, inner, rgba(1.0, 1.0, 1.0, 0.98));
    }

    unsafe fn draw_start_icon(
        &self,
        ctx: &windows::Win32::Graphics::Direct2D::ID2D1DeviceContext,
        r: D2D_RECT_F,
    ) {
        let inner = rect_f(r.left + 3.0, r.top + 3.0, r.right - 3.0, r.bottom - 3.0);
        let rad = ((inner.right - inner.left) * 0.26).clamp(6.0, 14.0);
        draw_gradient_tile(
            ctx,
            inner,
            rad,
            rgba(0.22, 0.74, 0.98, 0.96),
            rgba(0.10, 0.36, 0.88, 0.96),
        );
        let cx = (inner.left + inner.right) * 0.5;
        let cy = (inner.top + inner.bottom) * 0.5;
        let cell = (inner.right - inner.left) * 0.20;
        let g = 2.2;
        if let Ok(wb) = ctx.CreateSolidColorBrush(&rgba(1.0, 1.0, 1.0, 0.97), None) {
            let cells = [
                rect_f(cx - cell - g * 0.5, cy - cell - g * 0.5, cx - g * 0.5, cy - g * 0.5),
                rect_f(cx + g * 0.5, cy - cell - g * 0.5, cx + cell + g * 0.5, cy - g * 0.5),
                rect_f(cx - cell - g * 0.5, cy + g * 0.5, cx - g * 0.5, cy + cell + g * 0.5),
                rect_f(cx + g * 0.5, cy + g * 0.5, cx + cell + g * 0.5, cy + cell + g * 0.5),
            ];
            for c in cells {
                ctx.FillRoundedRectangle(
                    &D2D1_ROUNDED_RECT {
                        rect: c,
                        radiusX: 2.0,
                        radiusY: 2.0,
                    },
                    &wb,
                );
            }
        }
    }

    unsafe fn draw_search_icon(
        &self,
        ctx: &windows::Win32::Graphics::Direct2D::ID2D1DeviceContext,
        r: D2D_RECT_F,
    ) {
        let inner = rect_f(r.left + 3.0, r.top + 3.0, r.right - 3.0, r.bottom - 3.0);
        let rad = ((inner.right - inner.left) * 0.26).clamp(6.0, 14.0);
        draw_gradient_tile(
            ctx,
            inner,
            rad,
            rgba(0.38, 0.65, 0.98, 0.94),
            rgba(0.24, 0.34, 0.78, 0.94),
        );
        let cx = (inner.left + inner.right) * 0.5 - 2.0;
        let cy = (inner.top + inner.bottom) * 0.5 - 2.0;
        let rad_lens = (inner.right - inner.left) * 0.18;
        if let Ok(wb) = ctx.CreateSolidColorBrush(&rgba(1.0, 1.0, 1.0, 0.97), None) {
            ctx.DrawEllipse(
                &D2D1_ELLIPSE {
                    point: pt(cx, cy),
                    radiusX: rad_lens,
                    radiusY: rad_lens,
                },
                &wb,
                2.2,
                None,
            );
            ctx.DrawLine(
                pt(cx + rad_lens * 0.72, cy + rad_lens * 0.72),
                pt(cx + rad_lens * 1.65, cy + rad_lens * 1.65),
                &wb,
                2.4,
                None,
            );
        }
    }

    unsafe fn draw_trash_icon(
        &self,
        ctx: &windows::Win32::Graphics::Direct2D::ID2D1DeviceContext,
        r: D2D_RECT_F,
        has_items: bool,
    ) {
        let inner = rect_f(r.left + 3.0, r.top + 3.0, r.right - 3.0, r.bottom - 3.0);
        let rad = ((inner.right - inner.left) * 0.26).clamp(6.0, 14.0);
        let (c_top, c_bot) = if has_items {
            (rgba(0.42, 0.54, 0.70, 0.94), rgba(0.22, 0.30, 0.44, 0.94))
        } else {
            (rgba(0.34, 0.40, 0.52, 0.90), rgba(0.18, 0.22, 0.32, 0.90))
        };
        draw_gradient_tile(ctx, inner, rad, c_top, c_bot);

        let cx = (inner.left + inner.right) * 0.5;
        let cy = (inner.top + inner.bottom) * 0.5;
        let w = (inner.right - inner.left) * 0.36;
        let h = (inner.bottom - inner.top) * 0.42;
        if let Ok(wb) = ctx.CreateSolidColorBrush(&rgba(0.96, 0.98, 1.0, 0.95), None) {
            ctx.DrawLine(
                pt(cx - w * 0.62, cy - h * 0.46),
                pt(cx + w * 0.62, cy - h * 0.46),
                &wb,
                2.0,
                None,
            );
            ctx.DrawLine(
                pt(cx - w * 0.25, cy - h * 0.64),
                pt(cx + w * 0.25, cy - h * 0.64),
                &wb,
                2.0,
                None,
            );
            let body = rect_f(cx - w * 0.48, cy - h * 0.32, cx + w * 0.48, cy + h * 0.58);
            ctx.DrawRoundedRectangle(
                &D2D1_ROUNDED_RECT {
                    rect: body,
                    radiusX: 2.5,
                    radiusY: 2.5,
                },
                &wb,
                1.8,
                None,
            );
            if has_items {
                if let Ok(paper) = ctx.CreateSolidColorBrush(&rgba(0.75, 0.92, 1.0, 0.82), None) {
                    ctx.FillRoundedRectangle(
                        &D2D1_ROUNDED_RECT {
                            rect: rect_f(
                                body.left + 2.5,
                                body.top + 3.0,
                                body.right - 2.5,
                                body.bottom - 2.5,
                            ),
                            radiusX: 1.5,
                            radiusY: 1.5,
                        },
                        &paper,
                    );
                }
            }
        }
    }

    unsafe fn draw_plus_icon(
        &self,
        ctx: &windows::Win32::Graphics::Direct2D::ID2D1DeviceContext,
        r: D2D_RECT_F,
    ) {
        let inner = rect_f(r.left + 3.0, r.top + 3.0, r.right - 3.0, r.bottom - 3.0);
        let rad = ((inner.right - inner.left) * 0.26).clamp(6.0, 14.0);
        draw_gradient_tile(
            ctx,
            inner,
            rad,
            rgba(0.20, 0.83, 0.60, 0.96),
            rgba(0.06, 0.54, 0.46, 0.96),
        );
        let cx = (inner.left + inner.right) * 0.5;
        let cy = (inner.top + inner.bottom) * 0.5;
        let arm = (inner.right - inner.left) * 0.22;
        if let Ok(wb) = ctx.CreateSolidColorBrush(&rgba(1.0, 1.0, 1.0, 0.98), None) {
            ctx.DrawLine(pt(cx - arm, cy), pt(cx + arm, cy), &wb, 2.4, None);
            ctx.DrawLine(pt(cx, cy - arm), pt(cx, cy + arm), &wb, 2.4, None);
        }
    }

    unsafe fn draw_settings_icon(
        &self,
        ctx: &windows::Win32::Graphics::Direct2D::ID2D1DeviceContext,
        r: D2D_RECT_F,
    ) {
        let inner = rect_f(r.left + 3.0, r.top + 3.0, r.right - 3.0, r.bottom - 3.0);
        let rad = ((inner.right - inner.left) * 0.26).clamp(6.0, 14.0);
        draw_gradient_tile(
            ctx,
            inner,
            rad,
            rgba(0.46, 0.52, 0.64, 0.95),
            rgba(0.22, 0.26, 0.36, 0.95),
        );
        let cx = (inner.left + inner.right) * 0.5;
        let cy = (inner.top + inner.bottom) * 0.5;
        let outer_r = (inner.right - inner.left) * 0.24;
        let inner_r = outer_r * 0.48;
        if let Ok(wb) = ctx.CreateSolidColorBrush(&rgba(0.96, 0.98, 1.0, 0.97), None) {
            ctx.DrawEllipse(
                &D2D1_ELLIPSE {
                    point: pt(cx, cy),
                    radiusX: outer_r,
                    radiusY: outer_r,
                },
                &wb,
                2.2,
                None,
            );
            ctx.DrawEllipse(
                &D2D1_ELLIPSE {
                    point: pt(cx, cy),
                    radiusX: inner_r,
                    radiusY: inner_r,
                },
                &wb,
                1.8,
                None,
            );
            for i in 0..8 {
                let angle = (i as f32) * std::f32::consts::FRAC_PI_4;
                let cos = angle.cos();
                let sin = angle.sin();
                ctx.DrawLine(
                    pt(cx + cos * (outer_r - 0.5), cy + sin * (outer_r - 0.5)),
                    pt(cx + cos * (outer_r + 3.4), cy + sin * (outer_r + 3.4)),
                    &wb,
                    2.2,
                    None,
                );
            }
        }
    }

    unsafe fn draw_running_indicator(
        &self,
        ctx: &windows::Win32::Graphics::Direct2D::ID2D1DeviceContext,
        slot_rect: D2D_RECT_F,
        color: (f32, f32, f32),
        vertical: bool,
    ) {
        let (ix, iy) = if vertical {
            if self.settings.placement == DockPlacement::Left {
                (slot_rect.left - 4.0, (slot_rect.top + slot_rect.bottom) * 0.5)
            } else {
                (slot_rect.right + 4.0, (slot_rect.top + slot_rect.bottom) * 0.5)
            }
        } else {
            ((slot_rect.left + slot_rect.right) * 0.5, slot_rect.bottom + 4.5)
        };

        let style = self.settings.indicator_style.to_ascii_lowercase();
        if style == "glow" {
            if let Ok(glow_b) = ctx.CreateSolidColorBrush(&rgba(color.0, color.1, color.2, 0.42), None)
            {
                ctx.FillEllipse(
                    &D2D1_ELLIPSE {
                        point: pt(ix, iy),
                        radiusX: 5.5,
                        radiusY: 5.5,
                    },
                    &glow_b,
                );
            }
        }

        if let Ok(b) = ctx.CreateSolidColorBrush(&rgba(color.0, color.1, color.2, 0.98), None) {
            if style == "pill" {
                let pr = if vertical {
                    rect_f(ix - 1.6, iy - 5.5, ix + 1.6, iy + 5.5)
                } else {
                    rect_f(ix - 6.0, iy - 1.6, ix + 6.0, iy + 1.6)
                };
                ctx.FillRoundedRectangle(
                    &D2D1_ROUNDED_RECT {
                        rect: pr,
                        radiusX: 1.6,
                        radiusY: 1.6,
                    },
                    &b,
                );
            } else {
                ctx.FillEllipse(
                    &D2D1_ELLIPSE {
                        point: pt(ix, iy),
                        radiusX: 2.3,
                        radiusY: 2.3,
                    },
                    &b,
                );
            }
        }
    }

    unsafe fn activate_slot(&self, slot_idx: usize) {
        let Some(slot) = self.slots.get(slot_idx) else {
            return;
        };
        match &slot.kind {
            SlotKind::Start => {
                if self.settings.use_mac_dock_start_menu {
                    toggle_start_menu_window(&self.monitor);
                } else {
                    open_windows_start();
                }
            }
            SlotKind::Search => toggle_spotlight_window(Some(&self.monitor)),
            SlotKind::Pinned {
                target,
                arguments,
                working_dir,
                running_hwnd,
                ..
            } => {
                if let Some(h) = running_hwnd {
                    focus_window(*h);
                } else {
                    launch_target(target, arguments.as_deref(), working_dir.as_deref());
                }
            }
            SlotKind::Running { hwnd, .. } => focus_window(*hwnd),
            SlotKind::RecycleBin => launch_target("shell:RecycleBinFolder", None, None),
            SlotKind::AddApp => open_app_picker_window(),
            SlotKind::Settings => open_settings_window(),
            SlotKind::Divider => {}
        }
    }

    unsafe fn show_context_menu(&mut self, slot_idx: Option<usize>) {
        hide_dock_tooltip();
        let mut header_title = format!("MacDock v{}", crate::APP_VERSION);
        let mut header_badge = "Dock".to_string();
        let mut entries: Vec<ContextMenuEntry> = Vec::new();

        if let Some(idx) = slot_idx {
            if let Some(slot) = self.slots.get(idx) {
                match &slot.kind {
                    SlotKind::Pinned {
                        index,
                        name,
                        target,
                        running_hwnd,
                        running_pid,
                        running_exe,
                        ..
                    } => {
                        header_title = name.clone();
                        header_badge = if running_hwnd.is_some() {
                            "Actief".to_string()
                        } else {
                            "Vastgepind".to_string()
                        };
                        if let Some(rhwnd) = running_hwnd {
                            let match_exe = running_exe
                                .clone()
                                .unwrap_or_else(|| target.clone());
                            entries.push(ContextMenuEntry::Item {
                                label: "Afsluiten".to_string(),
                                shortcut: None,
                                icon: MenuIconKind::CloseApp,
                                destructive: false,
                                action: ContextMenuAction::QuitApp {
                                    target_exe: match_exe.clone(),
                                    hwnd: Some(rhwnd.0 as isize),
                                },
                            });
                            if !is_protected_system_process(&match_exe) {
                                entries.push(ContextMenuEntry::Item {
                                    label: "Geforceerd afsluiten".to_string(),
                                    shortcut: None,
                                    icon: MenuIconKind::ForceQuit,
                                    destructive: true,
                                    action: ContextMenuAction::ForceQuitApp {
                                        target_exe: match_exe,
                                        pid: *running_pid,
                                    },
                                });
                            }
                            entries.push(ContextMenuEntry::Separator);
                        }
                        entries.push(ContextMenuEntry::Item {
                            label: "Verwijderen van Dock".to_string(),
                            shortcut: None,
                            icon: MenuIconKind::Unpin,
                            destructive: true,
                            action: ContextMenuAction::UnpinItem(*index),
                        });
                        entries.push(ContextMenuEntry::Separator);
                    }
                    SlotKind::Running {
                        hwnd,
                        pid,
                        name,
                        exe_path,
                    } => {
                        header_title = name.clone();
                        header_badge = "Actief".to_string();
                        entries.push(ContextMenuEntry::Item {
                            label: "Vastpinnen aan Dock".to_string(),
                            shortcut: None,
                            icon: MenuIconKind::Pin,
                            destructive: false,
                            action: ContextMenuAction::PinRunning {
                                name: name.clone(),
                                path: exe_path.clone(),
                            },
                        });
                        entries.push(ContextMenuEntry::Item {
                            label: "Afsluiten".to_string(),
                            shortcut: None,
                            icon: MenuIconKind::CloseApp,
                            destructive: false,
                            action: ContextMenuAction::QuitApp {
                                target_exe: exe_path.clone(),
                                hwnd: Some(hwnd.0 as isize),
                            },
                        });
                        if !is_protected_system_process(exe_path) {
                            entries.push(ContextMenuEntry::Item {
                                label: "Geforceerd afsluiten".to_string(),
                                shortcut: None,
                                icon: MenuIconKind::ForceQuit,
                                destructive: true,
                                action: ContextMenuAction::ForceQuitApp {
                                    target_exe: exe_path.clone(),
                                    pid: Some(*pid),
                                },
                            });
                        }
                        entries.push(ContextMenuEntry::Separator);
                    }
                    SlotKind::Search => {
                        header_title = "Zoeken".to_string();
                        header_badge = "Spotlight".to_string();
                        entries.push(ContextMenuEntry::Item {
                            label: "MacDock Spotlight openen".to_string(),
                            shortcut: Some("Alt+Space".to_string()),
                            icon: MenuIconKind::Search,
                            destructive: false,
                            action: ContextMenuAction::OpenSpotlight,
                        });
                        entries.push(ContextMenuEntry::Item {
                            label: "Windows Zoeken openen".to_string(),
                            shortcut: Some("Win+S".to_string()),
                            icon: MenuIconKind::Search,
                            destructive: false,
                            action: ContextMenuAction::OpenWindowsSearch,
                        });
                        entries.push(ContextMenuEntry::Separator);
                    }
                    SlotKind::RecycleBin => {
                        header_title = "Prullenbak".to_string();
                        header_badge = if self.recycle_bin.item_count > 0 {
                            format!("{} items", self.recycle_bin.item_count)
                        } else {
                            "Leeg".to_string()
                        };
                        entries.push(ContextMenuEntry::Item {
                            label: "Prullenbak openen".to_string(),
                            shortcut: None,
                            icon: MenuIconKind::TrashOpen,
                            destructive: false,
                            action: ContextMenuAction::OpenTrash,
                        });
                        entries.push(ContextMenuEntry::Item {
                            label: "Prullenbak legen".to_string(),
                            shortcut: None,
                            icon: MenuIconKind::TrashEmpty,
                            destructive: true,
                            action: ContextMenuAction::EmptyTrash,
                        });
                        entries.push(ContextMenuEntry::Separator);
                    }
                    _ => {}
                }
            }
        }

        entries.push(ContextMenuEntry::PlacementBar {
            current: self.settings.placement,
        });
        entries.push(ContextMenuEntry::Separator);
        entries.push(ContextMenuEntry::Item {
            label: "MacDock Instellingen...".to_string(),
            shortcut: None,
            icon: MenuIconKind::Settings,
            destructive: false,
            action: ContextMenuAction::OpenSettings,
        });
        entries.push(ContextMenuEntry::Item {
            label: "App toevoegen via kiezer...".to_string(),
            shortcut: None,
            icon: MenuIconKind::AddApp,
            destructive: false,
            action: ContextMenuAction::OpenAppPicker,
        });
        entries.push(ContextMenuEntry::Item {
            label: "Bladeren naar .exe / .lnk...".to_string(),
            shortcut: None,
            icon: MenuIconKind::Browse,
            destructive: false,
            action: ContextMenuAction::BrowseApp,
        });
        entries.push(ContextMenuEntry::Separator);
        entries.push(ContextMenuEntry::Item {
            label: if self.settings.dark_mode {
                "Licht thema inschakelen".to_string()
            } else {
                "Donker thema inschakelen".to_string()
            },
            shortcut: None,
            icon: MenuIconKind::Theme,
            destructive: false,
            action: ContextMenuAction::ToggleDarkMode,
        });
        entries.push(ContextMenuEntry::Item {
            label: if self.settings.hide_windows_taskbar {
                "Windows-taakbalk tonen".to_string()
            } else {
                "Windows-taakbalk verbergen".to_string()
            },
            shortcut: None,
            icon: MenuIconKind::ToggleTaskbar,
            destructive: false,
            action: ContextMenuAction::ToggleHideTaskbar,
        });
        entries.push(ContextMenuEntry::Item {
            label: "Windows-taakbalk herstellen".to_string(),
            shortcut: Some("Ctrl+Shift+R".to_string()),
            icon: MenuIconKind::RestoreTaskbar,
            destructive: false,
            action: ContextMenuAction::RestoreTaskbar,
        });
        entries.push(ContextMenuEntry::Separator);
        entries.push(ContextMenuEntry::Item {
            label: "MacDock afsluiten".to_string(),
            shortcut: Some("Ctrl+Shift+Q".to_string()),
            icon: MenuIconKind::Exit,
            destructive: true,
            action: ContextMenuAction::ExitMacDock,
        });

        let mut pt_cur = POINT::default();
        let _ = GetCursorPos(&mut pt_cur);
        open_context_menu(
            self.hwnd,
            pt_cur.x,
            pt_cur.y,
            header_title,
            header_badge,
            entries,
        );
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
        WM_NCHITTEST => {
            if !ptr.is_null() {
                let st = &*ptr;
                let mut rc = RECT::default();
                if GetWindowRect(hwnd, &mut rc).is_ok() {
                    let sx = ((lparam.0 & 0xFFFF) as i16) as i32;
                    let sy = (((lparam.0 >> 16) & 0xFFFF) as i16) as i32;
                    let dpi = st.dpi_scale() as f32;
                    let lx = (sx - rc.left) as f32 / dpi;
                    let ly = (sy - rc.top) as f32 / dpi;
                    let interactive = rect_f(
                        st.pill_rect_dip.left - 4.0,
                        st.pill_rect_dip.top - 14.0,
                        st.pill_rect_dip.right + 4.0,
                        st.pill_rect_dip.bottom + 4.0,
                    );
                    if rect_contains(interactive, lx, ly) {
                        return LRESULT(1); // HTCLIENT
                    }
                    return LRESULT(-1); // HTTRANSPARENT: laat klikken door schaduwmarge door!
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
                st.refresh_monitor_bounds();
                st.apply_backdrop();
                st.rebuild_slots_and_layout(true);
                st.render();
            }
            LRESULT(0)
        }
        WM_APP_UPDATE_EVENT => {
            drain_update_events();
            LRESULT(0)
        }
        WM_APP_REFRESH_RUNNING => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                st.running_windows = enumerate_running_windows();
                st.recycle_bin = query_recycle_bin();
                st.rebuild_slots_and_layout(false);
                st.render();
                let _ = SetTimer(hwnd, TIMER_REFRESH_QUICK, 380, None);
            }
            LRESULT(0)
        }
        WM_TIMER => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                if wparam.0 == TIMER_TICK {
                    st.tick();
                } else if wparam.0 == TIMER_REFRESH_STATE {
                    st.running_windows = enumerate_running_windows();
                    st.recycle_bin = query_recycle_bin();
                    st.rebuild_slots_and_layout(false);
                    st.render();
                } else if wparam.0 == TIMER_REFRESH_QUICK {
                    let _ = KillTimer(hwnd, TIMER_REFRESH_QUICK);
                    st.running_windows = enumerate_running_windows();
                    st.recycle_bin = query_recycle_bin();
                    st.rebuild_slots_and_layout(false);
                    st.render();
                } else if wparam.0 == TIMER_STARTUP_UPDATE {
                    let _ = KillTimer(hwnd, TIMER_STARTUP_UPDATE);
                    if st.settings.check_for_updates_on_startup {
                        check_for_updates_async(false);
                    }
                }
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
                let dpi = st.dpi_scale() as f32;
                let x = ((lparam.0 & 0xFFFF) as i16) as f32 / dpi;
                let y = (((lparam.0 >> 16) & 0xFFFF) as i16) as f32 / dpi;
                st.hover_pos = Some((x, y));

                if let Some(src_pin) = st.drag_pinned_index {
                    let dx = x - st.drag_start_pos.0;
                    let dy = y - st.drag_start_pos.1;
                    if (dx * dx + dy * dy).sqrt() > 10.0 {
                        st.dragging_reorder = true;
                        if let Some(hit) = st.hit_test_slot(x, y) {
                            if let Some(SlotKind::Pinned { index: dst_pin, .. }) =
                                st.slots.get(hit).map(|s| &s.kind)
                            {
                                let dst = *dst_pin;
                                if dst != src_pin {
                                    st.drag_pinned_index = Some(dst);
                                    st.drag_start_pos = (x, y);
                                    update_settings(|s| {
                                        if src_pin < s.pinned_items.len()
                                            && dst < s.pinned_items.len()
                                        {
                                            let moved = s.pinned_items.remove(src_pin);
                                            s.pinned_items.insert(dst, moved);
                                        }
                                    });
                                }
                            }
                        }
                    }
                }

                let prev_hover = st.hovered_slot;
                st.hovered_slot = st.hit_test_slot(x, y);
                if st.hovered_slot != prev_hover {
                    st.update_tooltip();
                    st.render();
                }
            }
            LRESULT(0)
        }
        WM_MOUSELEAVE_CODE => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                st.tracking_mouse = false;
                st.hover_pos = None;
                st.hovered_slot = None;
                st.drag_pinned_index = None;
                st.dragging_reorder = false;
                hide_dock_tooltip();
                st.render();
            }
            LRESULT(0)
        }
        WM_LBUTTONDOWN => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                let dpi = st.dpi_scale() as f32;
                let x = ((lparam.0 & 0xFFFF) as i16) as f32 / dpi;
                let y = (((lparam.0 >> 16) & 0xFFFF) as i16) as f32 / dpi;
                st.drag_start_pos = (x, y);
                st.dragging_reorder = false;
                st.drag_pinned_index = st.hit_test_slot(x, y).and_then(|hit| {
                    match st.slots.get(hit).map(|s| &s.kind) {
                        Some(SlotKind::Pinned { index, .. }) => Some(*index),
                        _ => None,
                    }
                });
            }
            LRESULT(0)
        }
        WM_LBUTTONUP => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                let was_dragging = st.dragging_reorder;
                st.drag_pinned_index = None;
                st.dragging_reorder = false;
                if !was_dragging {
                    let dpi = st.dpi_scale() as f32;
                    let x = ((lparam.0 & 0xFFFF) as i16) as f32 / dpi;
                    let y = (((lparam.0 >> 16) & 0xFFFF) as i16) as f32 / dpi;
                    if let Some(hit) = st.hit_test_slot(x, y) {
                        hide_dock_tooltip();
                        st.activate_slot(hit);
                    }
                }
            }
            LRESULT(0)
        }
        WM_RBUTTONUP => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                let dpi = st.dpi_scale() as f32;
                let x = ((lparam.0 & 0xFFFF) as i16) as f32 / dpi;
                let y = (((lparam.0 >> 16) & 0xFFFF) as i16) as f32 / dpi;
                let hit = st.hit_test_slot(x, y);
                st.show_context_menu(hit);
            }
            LRESULT(0)
        }
        WM_DROPFILES => {
            let hdrop = HDROP(wparam.0 as *mut core::ffi::c_void);
            let count = DragQueryFileW(hdrop, 0xFFFF_FFFF, None);
            for i in 0..count {
                let needed = DragQueryFileW(hdrop, i, None);
                if needed > 0 {
                    let mut buf = vec![0u16; (needed + 1) as usize];
                    let got = DragQueryFileW(hdrop, i, Some(&mut buf));
                    if got > 0 {
                        let path = String::from_utf16_lossy(&buf[..got as usize]);
                        let lower = path.to_ascii_lowercase();
                        if lower.ends_with(".exe") || lower.ends_with(".lnk") {
                            pin_app_path(&path, None);
                        }
                    }
                }
            }
            DragFinish(hdrop);
            LRESULT(0)
        }
        WM_HOTKEY => {
            if wparam.0 as i32 == HOTKEY_RESTORE_TASKBAR {
                restore_all_taskbars_safe();
                update_settings(|s| s.hide_windows_taskbar = false);
            } else if wparam.0 as i32 == HOTKEY_QUIT_MACDOCK {
                exit_macdock_cleanly();
            } else if wparam.0 as i32 == HOTKEY_SPOTLIGHT {
                toggle_spotlight_window(None);
            }
            LRESULT(0)
        }
        WM_DESTROY => {
            if !ptr.is_null() {
                let _ = Box::from_raw(ptr);
                SetWindowLongPtrW(hwnd, GWLP_USERDATA, 0);
            }
            LRESULT(0)
        }
        _ => {
            if !ptr.is_null() {
                let activate_msg = (*ptr).activate_existing_msg;
                if activate_msg != 0 && msg == activate_msg {
                    open_settings_window();
                    return LRESULT(0);
                }
            }
            DefWindowProcW(hwnd, msg, wparam, lparam)
        }
    }
}
`,
    },
    {
      path: 'src/render/d2d_topbar.rs',
      language: 'rust',
      summary: 'Direct2D + kristalheldere lage-alfa Acrylic Tahoe Liquid Glass bovenbalk met AppBar (ABE_TOP), fullscreen auto-hide, MacDock-gem menu, Wi-Fi/Volume/Batterij/Bel en live NL klok',
      content: `use crate::render::glass::{
    draw_gradient_tile, draw_text_line, draw_topbar_liquid_glass, make_text_format, pt,
    rect_contains, rect_f, rgba, D2dSurface, WM_MOUSELEAVE_CODE,
};
use crate::settings::{resolve_tint_rgb, DockSettings};
use crate::state::{
    available_update_info, check_for_updates_async, current_settings, exit_macdock_cleanly,
    open_app_picker_window, open_settings_window, open_update_window, toggle_spotlight_window,
    update_settings, WM_APP_SETTINGS_CHANGED,
};
use crate::win32::appbar::{is_fullscreen_window_on_monitor, TopBarAppBar};
use crate::win32::backdrop::{apply_window_backdrop, BackdropMode};
use crate::win32::monitors::MonitorDescriptor;
use crate::win32::shell_launch::{
    format_dutch_clock_now, get_foreground_app_label, open_notification_center, open_quick_settings,
    to_wide,
};
use crate::win32::system_services::{query_battery_status, BatteryStatus};
use crate::win32::taskbar::restore_all_taskbars_safe;
use windows::core::{w, Result, PCWSTR};
use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, POINT, WPARAM};
use windows::Win32::Graphics::Direct2D::Common::D2D_RECT_F;
use windows::Win32::Graphics::Direct2D::{D2D1_ELLIPSE, D2D1_ROUNDED_RECT};
use windows::Win32::Graphics::DirectWrite::{
    IDWriteTextFormat, DWRITE_TEXT_ALIGNMENT_CENTER, DWRITE_TEXT_ALIGNMENT_LEADING,
    DWRITE_TEXT_ALIGNMENT_TRAILING,
};
use windows::Win32::Graphics::Gdi::ValidateRect;
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::Input::KeyboardAndMouse::{TrackMouseEvent, TME_LEAVE, TRACKMOUSEEVENT};
use windows::Win32::UI::Shell::{ABN_FULLSCREENAPP, ABN_POSCHANGED};
use windows::Win32::UI::WindowsAndMessaging::{
    AppendMenuW, CreatePopupMenu, CreateWindowExW, DefWindowProcW, DestroyMenu, DestroyWindow,
    GetCursorPos, GetWindowLongPtrW, LoadCursorW, RegisterClassExW, SetCursor, SetTimer,
    SetWindowLongPtrW, ShowWindow, TrackPopupMenu, CS_HREDRAW, CS_VREDRAW, GWLP_USERDATA,
    IDC_ARROW, MF_GRAYED, MF_SEPARATOR, MF_STRING, SW_HIDE, SW_SHOWNOACTIVATE, TPM_RETURNCMD,
    TPM_RIGHTBUTTON, WM_DESTROY, WM_LBUTTONUP, WM_MOUSEMOVE, WM_NCHITTEST, WM_PAINT, WM_RBUTTONUP,
    WM_SETCURSOR, WM_TIMER, WNDCLASSEXW, WS_EX_NOREDIRECTIONBITMAP, WS_EX_TOOLWINDOW,
    WS_EX_TOPMOST, WS_POPUP,
};

const TOP_BAR_HEIGHT_DIP: f64 = 30.0;
const TIMER_TOPBAR_POLL: usize = 11;

const TB_CMD_SETTINGS: usize = 1;
const TB_CMD_ADD_APP: usize = 2;
const TB_CMD_TOGGLE_TASKBAR: usize = 3;
const TB_CMD_RESTORE_TASKBAR: usize = 4;
const TB_CMD_EXIT: usize = 5;
const TB_CMD_SPOTLIGHT: usize = 6;
const TB_CMD_CHECK_UPDATES: usize = 7;

struct TopBarState {
    hwnd: HWND,
    settings: DockSettings,
    monitor: MonitorDescriptor,
    surface: D2dSurface,
    brand_fmt: IDWriteTextFormat,
    app_fmt: IDWriteTextFormat,
    status_fmt: IDWriteTextFormat,
    update_fmt: IDWriteTextFormat,
    appbar: Option<TopBarAppBar>,
    hidden_for_fullscreen: bool,
    active_app: String,
    clock_text: String,
    battery: BatteryStatus,
    hover_zone: u8,
    tracking_mouse: bool,
    brand_rect: D2D_RECT_F,
    update_rect: D2D_RECT_F,
    has_update_badge: bool,
    quick_rect: D2D_RECT_F,
    clock_rect: D2D_RECT_F,
}

pub struct D2dTopBarWindow {
    hwnd: HWND,
}

impl D2dTopBarWindow {
    pub fn create(settings: DockSettings, monitor: MonitorDescriptor) -> Result<Self> {
        unsafe {
            let hinstance = GetModuleHandleW(None)?;
            let class_name = w!("MacDockRustTopBarWindow");
            let arrow_cursor = LoadCursorW(None, IDC_ARROW).unwrap_or_default();

            let wc = WNDCLASSEXW {
                cbSize: std::mem::size_of::<WNDCLASSEXW>() as u32,
                style: CS_HREDRAW | CS_VREDRAW,
                lpfnWndProc: Some(topbar_wnd_proc),
                hInstance: hinstance.into(),
                hCursor: arrow_cursor,
                lpszClassName: class_name,
                ..Default::default()
            };
            let _ = RegisterClassExW(&wc);

            let dpi_scale = (monitor.dpi_scale_percent as f64 / 100.0).max(1.0);
            let bar_h_px = (TOP_BAR_HEIGHT_DIP * dpi_scale).round().max(26.0) as i32;
            let bar_w_px = monitor.bounds.width.max(320);

            let hwnd = CreateWindowExW(
                WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOREDIRECTIONBITMAP,
                class_name,
                w!("MacDock TopBar"),
                WS_POPUP,
                monitor.bounds.left,
                monitor.bounds.top,
                bar_w_px,
                bar_h_px,
                None,
                None,
                hinstance,
                None,
            )?;

            let appbar = TopBarAppBar::register(hwnd, &monitor, TOP_BAR_HEIGHT_DIP);
            let final_w = appbar
                .as_ref()
                .map(|a| (a.last_rect().right - a.last_rect().left).max(1))
                .unwrap_or(bar_w_px);
            let final_h = appbar
                .as_ref()
                .map(|a| (a.last_rect().bottom - a.last_rect().top).max(1))
                .unwrap_or(bar_h_px);

            let surface = D2dSurface::create(hwnd, final_w as u32, final_h as u32, dpi_scale)?;
            let brand_fmt =
                make_text_format(&surface.dwrite, 12.5, 2, DWRITE_TEXT_ALIGNMENT_LEADING)?;
            let app_fmt =
                make_text_format(&surface.dwrite, 12.5, 1, DWRITE_TEXT_ALIGNMENT_LEADING)?;
            let status_fmt =
                make_text_format(&surface.dwrite, 12.0, 1, DWRITE_TEXT_ALIGNMENT_TRAILING)?;
            let update_fmt =
                make_text_format(&surface.dwrite, 10.8, 2, DWRITE_TEXT_ALIGNMENT_CENTER)?;

            let mut state = Box::new(TopBarState {
                hwnd,
                settings,
                monitor,
                surface,
                brand_fmt,
                app_fmt,
                status_fmt,
                update_fmt,
                appbar,
                hidden_for_fullscreen: false,
                active_app: get_foreground_app_label().unwrap_or_else(|| "Bureaublad".to_string()),
                clock_text: format_dutch_clock_now(),
                battery: query_battery_status(),
                hover_zone: 0,
                tracking_mouse: false,
                brand_rect: rect_f(0.0, 0.0, 0.0, 0.0),
                update_rect: rect_f(0.0, 0.0, 0.0, 0.0),
                has_update_badge: false,
                quick_rect: rect_f(0.0, 0.0, 0.0, 0.0),
                clock_rect: rect_f(0.0, 0.0, 0.0, 0.0),
            });

            state.apply_backdrop();
            state.render();

            let raw_ptr = Box::into_raw(state);
            SetWindowLongPtrW(hwnd, GWLP_USERDATA, raw_ptr as isize);

            let _ = ShowWindow(hwnd, SW_SHOWNOACTIVATE);
            let _ = SetTimer(hwnd, TIMER_TOPBAR_POLL, 500, None);

            Ok(Self { hwnd })
        }
    }

    pub fn hwnd(&self) -> HWND {
        self.hwnd
    }
}

impl Drop for D2dTopBarWindow {
    fn drop(&mut self) {
        unsafe {
            if !self.hwnd.0.is_null() {
                let _ = DestroyWindow(self.hwnd);
            }
        }
    }
}

impl TopBarState {
    fn dpi_scale(&self) -> f64 {
        (self.monitor.dpi_scale_percent as f64 / 100.0).max(1.0)
    }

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
            false,
            tint,
        );
    }

    unsafe fn set_fullscreen_hidden(&mut self, hidden: bool) {
        if self.hidden_for_fullscreen == hidden {
            return;
        }
        self.hidden_for_fullscreen = hidden;
        if hidden {
            let _ = ShowWindow(self.hwnd, SW_HIDE);
        } else {
            let _ = ShowWindow(self.hwnd, SW_SHOWNOACTIVATE);
            if let Some(ref mut ab) = self.appbar {
                let _ = ab.update_position(&self.monitor, TOP_BAR_HEIGHT_DIP);
            }
            self.render();
        }
    }

    unsafe fn show_brand_menu(&self) {
        let Ok(menu) = CreatePopupMenu() else {
            return;
        };
        let ver_w = to_wide(&format!("MacDock Rust v{}", crate::APP_VERSION));
        let _ = AppendMenuW(menu, MF_STRING | MF_GRAYED, 0, PCWSTR(ver_w.as_ptr()));
        let _ = AppendMenuW(menu, MF_SEPARATOR, 0, PCWSTR::null());
        let _ = AppendMenuW(
            menu,
            MF_STRING,
            TB_CMD_SPOTLIGHT,
            w!("Spotlight zoeken (Alt+Space)"),
        );
        let _ = AppendMenuW(
            menu,
            MF_STRING,
            TB_CMD_SETTINGS,
            w!("MacDock Instellingen..."),
        );
        let _ = AppendMenuW(
            menu,
            MF_STRING,
            TB_CMD_ADD_APP,
            w!("App toevoegen aan Dock..."),
        );
        let upd_label_str = if let Some(info) = available_update_info() {
            format!("Update beschikbaar (v{})...", info.version)
        } else {
            "Controleren op updates...".to_string()
        };
        let upd_w = to_wide(&upd_label_str);
        let _ = AppendMenuW(menu, MF_STRING, TB_CMD_CHECK_UPDATES, PCWSTR(upd_w.as_ptr()));
        let _ = AppendMenuW(menu, MF_SEPARATOR, 0, PCWSTR::null());
        let tb_label = if self.settings.hide_windows_taskbar {
            w!("Windows-taakbalk weer tonen")
        } else {
            w!("Windows-taakbalk verbergen")
        };
        let _ = AppendMenuW(menu, MF_STRING, TB_CMD_TOGGLE_TASKBAR, tb_label);
        let _ = AppendMenuW(
            menu,
            MF_STRING,
            TB_CMD_RESTORE_TASKBAR,
            w!("Taakbalk direct herstellen (Ctrl+Shift+R)"),
        );
        let _ = AppendMenuW(menu, MF_SEPARATOR, 0, PCWSTR::null());
        let _ = AppendMenuW(
            menu,
            MF_STRING,
            TB_CMD_EXIT,
            w!("MacDock afsluiten (Ctrl+Shift+Q)"),
        );

        let mut pt_cur = POINT::default();
        let _ = GetCursorPos(&mut pt_cur);
        let cmd = TrackPopupMenu(
            menu,
            TPM_RETURNCMD | TPM_RIGHTBUTTON,
            pt_cur.x,
            (self.monitor.bounds.top + (TOP_BAR_HEIGHT_DIP * self.dpi_scale()).round() as i32).max(pt_cur.y),
            0,
            self.hwnd,
            None,
        )
        .0 as usize;
        let _ = DestroyMenu(menu);

        match cmd {
            TB_CMD_SPOTLIGHT => toggle_spotlight_window(Some(&self.monitor)),
            TB_CMD_SETTINGS => open_settings_window(),
            TB_CMD_ADD_APP => open_app_picker_window(),
            TB_CMD_CHECK_UPDATES => {
                if available_update_info().is_some() {
                    open_update_window();
                } else {
                    check_for_updates_async(true);
                }
            }
            TB_CMD_TOGGLE_TASKBAR => update_settings(|s| {
                s.hide_windows_taskbar = !s.hide_windows_taskbar;
            }),
            TB_CMD_RESTORE_TASKBAR => {
                restore_all_taskbars_safe();
                update_settings(|s| s.hide_windows_taskbar = false);
            }
            TB_CMD_EXIT => exit_macdock_cleanly(),
            _ => {}
        }
    }

    unsafe fn render(&mut self) {
        let ctx = &self.surface.d2d_context;
        let w = (self.surface.width_px as f64 / self.dpi_scale()) as f32;
        let h = (self.surface.height_px as f64 / self.dpi_scale()) as f32;
        let dark = self.settings.dark_mode;

        self.brand_rect = rect_f(6.0, 3.0, 102.0, h - 3.0);
        let clock_w = 132.0;
        let bell_w = 26.0;
        let quick_w = if self.battery.has_battery { 114.0 } else { 64.0 };
        self.clock_rect = rect_f((w - clock_w - bell_w - 8.0).max(200.0), 3.0, w - 6.0, h - 3.0);
        self.quick_rect = rect_f(
            (self.clock_rect.left - quick_w - 6.0).max(140.0),
            3.0,
            self.clock_rect.left - 4.0,
            h - 3.0,
        );
        let avail_update = available_update_info();
        if avail_update.is_some() && self.quick_rect.left > 280.0 {
            let pill_w = 104.0;
            self.update_rect = rect_f(
                self.quick_rect.left - pill_w - 8.0,
                4.0,
                self.quick_rect.left - 8.0,
                h - 4.0,
            );
            self.has_update_badge = true;
        } else {
            self.update_rect = rect_f(0.0, 0.0, 0.0, 0.0);
            self.has_update_badge = false;
        }

        ctx.BeginDraw();
        ctx.Clear(Some(&rgba(0.0, 0.0, 0.0, 0.0)));

        draw_topbar_liquid_glass(ctx, rect_f(0.0, 0.0, w, h), &self.settings);

        let fg = if dark {
            rgba(0.96, 0.98, 1.0, 0.96)
        } else {
            rgba(0.06, 0.09, 0.16, 0.95)
        };
        let muted = if dark {
            rgba(0.86, 0.91, 0.98, 0.82)
        } else {
            rgba(0.20, 0.25, 0.34, 0.82)
        };
        let hover_bg = if dark {
            rgba(1.0, 1.0, 1.0, 0.15)
        } else {
            rgba(0.06, 0.09, 0.16, 0.10)
        };

        if self.hover_zone != 0 && self.hover_zone != 4 {
            let hr = match self.hover_zone {
                1 => self.brand_rect,
                2 => self.quick_rect,
                _ => self.clock_rect,
            };
            if let Ok(hb) = ctx.CreateSolidColorBrush(&hover_bg, None) {
                ctx.FillRoundedRectangle(
                    &D2D1_ROUNDED_RECT {
                        rect: hr,
                        radiusX: 6.0,
                        radiusY: 6.0,
                    },
                    &hb,
                );
            }
        }

        // Links: 45-graden MacDock-gem badge (#38BDF8 -> #818CF8) + titel + actieve app
        let gem_r = rect_f(13.0, h * 0.5 - 5.5, 24.0, h * 0.5 + 5.5);
        draw_gradient_tile(
            ctx,
            gem_r,
            3.2,
            rgba(0.22, 0.74, 0.97, 0.98),
            rgba(0.51, 0.55, 0.97, 0.98),
        );
        draw_text_line(
            ctx,
            &self.brand_fmt,
            "MacDock",
            rect_f(30.0, 0.0, 102.0, h),
            fg,
        );
        let app_right = if self.has_update_badge {
            (self.update_rect.left - 12.0).max(160.0)
        } else {
            (self.quick_rect.left - 12.0).max(160.0)
        };
        draw_text_line(
            ctx,
            &self.app_fmt,
            &self.active_app,
            rect_f(114.0, 0.0, app_right, h),
            muted,
        );

        // Klikbare "Update vX.Y.Z" badge zodra een nieuwe versie op GitHub klaarstaat
        if let Some(info) = avail_update {
            if self.has_update_badge {
                let top_c = if self.hover_zone == 4 {
                    rgba(0.22, 0.74, 0.98, 0.98)
                } else {
                    rgba(0.06, 0.65, 0.91, 0.94)
                };
                let bot_c = if self.hover_zone == 4 {
                    rgba(0.24, 0.51, 0.96, 0.98)
                } else {
                    rgba(0.15, 0.39, 0.92, 0.94)
                };
                draw_gradient_tile(ctx, self.update_rect, 9.0, top_c, bot_c);
                if let Ok(rb) = ctx.CreateSolidColorBrush(&rgba(0.74, 0.92, 1.0, 0.62), None) {
                    ctx.DrawRoundedRectangle(
                        &D2D1_ROUNDED_RECT {
                            rect: self.update_rect,
                            radiusX: 9.0,
                            radiusY: 9.0,
                        },
                        &rb,
                        1.0,
                        None,
                    );
                }
                let badge_txt = format!("Update v{}", info.version);
                draw_text_line(
                    ctx,
                    &self.update_fmt,
                    &badge_txt,
                    self.update_rect,
                    rgba(1.0, 1.0, 1.0, 0.98),
                );
            }
        }

        let cy = h * 0.5;
        if let Ok(icon_b) = ctx.CreateSolidColorBrush(&fg, None) {
            let wx = self.quick_rect.left + 16.0;
            let wy = cy + 4.0;
            ctx.FillEllipse(
                &D2D1_ELLIPSE {
                    point: pt(wx, wy),
                    radiusX: 1.4,
                    radiusY: 1.4,
                },
                &icon_b,
            );
            ctx.DrawLine(pt(wx - 3.5, wy - 2.8), pt(wx + 3.5, wy - 2.8), &icon_b, 1.3, None);
            ctx.DrawLine(pt(wx - 5.5, wy - 5.6), pt(wx + 5.5, wy - 5.6), &icon_b, 1.3, None);
            ctx.DrawLine(pt(wx - 7.5, wy - 8.4), pt(wx + 7.5, wy - 8.4), &icon_b, 1.3, None);

            let vx = wx + 22.0;
            ctx.FillRoundedRectangle(
                &D2D1_ROUNDED_RECT {
                    rect: rect_f(vx - 4.0, cy - 2.5, vx, cy + 2.5),
                    radiusX: 1.0,
                    radiusY: 1.0,
                },
                &icon_b,
            );
            ctx.DrawLine(pt(vx, cy - 2.5), pt(vx + 3.5, cy - 5.0), &icon_b, 1.5, None);
            ctx.DrawLine(pt(vx, cy + 2.5), pt(vx + 3.5, cy + 5.0), &icon_b, 1.5, None);
            ctx.DrawLine(pt(vx + 3.5, cy - 5.0), pt(vx + 3.5, cy + 5.0), &icon_b, 1.4, None);
            ctx.DrawLine(pt(vx + 6.5, cy - 3.0), pt(vx + 6.5, cy + 3.0), &icon_b, 1.3, None);

            if self.battery.has_battery {
                let bx = vx + 16.0;
                let bw = 20.0;
                let bh = 10.0;
                let body = rect_f(bx, cy - bh * 0.5, bx + bw, cy + bh * 0.5);
                ctx.DrawRoundedRectangle(
                    &D2D1_ROUNDED_RECT {
                        rect: body,
                        radiusX: 2.5,
                        radiusY: 2.5,
                    },
                    &icon_b,
                    1.2,
                    None,
                );
                ctx.FillRoundedRectangle(
                    &D2D1_ROUNDED_RECT {
                        rect: rect_f(bx + bw + 0.5, cy - 2.2, bx + bw + 2.5, cy + 2.2),
                        radiusX: 0.8,
                        radiusY: 0.8,
                    },
                    &icon_b,
                );
                let frac = (self.battery.percent as f32 / 100.0).clamp(0.05, 1.0);
                let fill_col = if self.battery.charging {
                    rgba(0.22, 0.84, 0.52, 0.96)
                } else if self.battery.percent <= 20 {
                    rgba(0.96, 0.36, 0.38, 0.96)
                } else {
                    fg
                };
                if let Ok(fb) = ctx.CreateSolidColorBrush(&fill_col, None) {
                    ctx.FillRoundedRectangle(
                        &D2D1_ROUNDED_RECT {
                            rect: rect_f(
                                body.left + 2.0,
                                body.top + 2.0,
                                body.left + 2.0 + (bw - 4.0) * frac,
                                body.bottom - 2.0,
                            ),
                            radiusX: 1.2,
                            radiusY: 1.2,
                        },
                        &fb,
                    );
                }
                let pct_txt = format!("{}%", self.battery.percent);
                draw_text_line(
                    ctx,
                    &self.status_fmt,
                    &pct_txt,
                    rect_f(bx + bw + 2.0, 0.0, self.quick_rect.right - 4.0, h),
                    muted,
                );
            }

            let nx = self.clock_rect.left + 13.0;
            ctx.DrawRoundedRectangle(
                &D2D1_ROUNDED_RECT {
                    rect: rect_f(nx - 4.2, cy - 5.0, nx + 4.2, cy + 2.5),
                    radiusX: 3.5,
                    radiusY: 3.5,
                },
                &icon_b,
                1.3,
                None,
            );
            ctx.DrawLine(pt(nx - 5.5, cy + 2.8), pt(nx + 5.5, cy + 2.8), &icon_b, 1.3, None);
            ctx.FillEllipse(
                &D2D1_ELLIPSE {
                    point: pt(nx, cy + 4.8),
                    radiusX: 1.3,
                    radiusY: 1.3,
                },
                &icon_b,
            );
        }

        draw_text_line(
            ctx,
            &self.status_fmt,
            &self.clock_text,
            rect_f(self.clock_rect.left + 22.0, 0.0, self.clock_rect.right - 6.0, h),
            fg,
        );

        let _ = ctx.EndDraw(None, None);
        self.surface.present();
    }
}

unsafe extern "system" fn topbar_wnd_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    let ptr = GetWindowLongPtrW(hwnd, GWLP_USERDATA) as *mut TopBarState;

    if !ptr.is_null() {
        let st = &mut *ptr;
        if let Some(ref mut ab) = st.appbar {
            if msg == ab.callback_msg() {
                match wparam.0 as u32 {
                    ABN_POSCHANGED => {
                        let _ = ab.update_position(&st.monitor, TOP_BAR_HEIGHT_DIP);
                        st.render();
                    }
                    ABN_FULLSCREENAPP => {
                        let entering = lparam.0 != 0;
                        if entering && is_fullscreen_window_on_monitor(hwnd, &st.monitor) {
                            st.set_fullscreen_hidden(true);
                        } else if !entering {
                            st.set_fullscreen_hidden(false);
                        }
                    }
                    _ => {}
                }
                return LRESULT(0);
            }
        }
    }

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
                let dpi = st.dpi_scale() as f32;
                let x = ((lparam.0 & 0xFFFF) as i16) as f32 / dpi;
                let y = (((lparam.0 >> 16) & 0xFFFF) as i16) as f32 / dpi;
                let zone = if rect_contains(st.brand_rect, x, y) {
                    1
                } else if st.has_update_badge && rect_contains(st.update_rect, x, y) {
                    4
                } else if rect_contains(st.quick_rect, x, y) {
                    2
                } else if rect_contains(st.clock_rect, x, y) {
                    3
                } else {
                    0
                };
                if zone != st.hover_zone {
                    st.hover_zone = zone;
                    st.render();
                }
            }
            LRESULT(0)
        }
        WM_MOUSELEAVE_CODE => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                st.tracking_mouse = false;
                if st.hover_zone != 0 {
                    st.hover_zone = 0;
                    st.render();
                }
            }
            LRESULT(0)
        }
        WM_LBUTTONUP => {
            if !ptr.is_null() {
                let st = &mut *ptr;
                let dpi = st.dpi_scale() as f32;
                let x = ((lparam.0 & 0xFFFF) as i16) as f32 / dpi;
                let y = (((lparam.0 >> 16) & 0xFFFF) as i16) as f32 / dpi;
                if rect_contains(st.brand_rect, x, y) {
                    st.show_brand_menu();
                } else if st.has_update_badge && rect_contains(st.update_rect, x, y) {
                    open_update_window();
                } else if rect_contains(st.quick_rect, x, y) {
                    open_quick_settings();
                } else if rect_contains(st.clock_rect, x, y) {
                    open_notification_center();
                }
            }
            LRESULT(0)
        }
        WM_RBUTTONUP => {
            if !ptr.is_null() {
                (*ptr).show_brand_menu();
            }
            LRESULT(0)
        }
        WM_TIMER => {
            if !ptr.is_null() && wparam.0 == TIMER_TOPBAR_POLL {
                let st = &mut *ptr;
                let full = is_fullscreen_window_on_monitor(hwnd, &st.monitor);
                st.set_fullscreen_hidden(full);

                if !st.hidden_for_fullscreen {
                    let mut changed = false;
                    if let Some(app) = get_foreground_app_label() {
                        if app != st.active_app {
                            st.active_app = app;
                            changed = true;
                        }
                    }
                    let clk = format_dutch_clock_now();
                    if clk != st.clock_text {
                        st.clock_text = clk;
                        changed = true;
                    }
                    let bat = query_battery_status();
                    if bat.percent != st.battery.percent
                        || bat.charging != st.battery.charging
                        || bat.has_battery != st.battery.has_battery
                    {
                        st.battery = bat;
                        changed = true;
                    }
                    if changed {
                        st.render();
                    }
                }
            }
            LRESULT(0)
        }
        WM_DESTROY => {
            if !ptr.is_null() {
                let mut boxed = Box::from_raw(ptr);
                if let Some(ref mut ab) = boxed.appbar {
                    ab.unregister();
                }
                SetWindowLongPtrW(hwnd, GWLP_USERDATA, 0);
            }
            LRESULT(0)
        }
        _ => DefWindowProcW(hwnd, msg, wparam, lparam),
    }
}
`,
    },
  ];
}
