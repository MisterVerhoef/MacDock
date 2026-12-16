# Architecture & Windows 11 Integration

MacDock is structured as a single TypeScript codebase that powers an interactive browser configurator while generating two self-contained native Windows 11 builds (C# and Rust) from deterministic templates.

---

## Repository Layout

```text
.
├── .github/workflows/
│   └── build-windows-exe.yml     # Automated CI: builds C# & Rust .exe + latest Release
├── docs/
│   ├── ARCHITECTURE.md           # System design & Win32 OS integration details
│   ├── BUILDING-AND-CI.md        # Local builds, unit tests & GitHub Actions workflow
│   └── TROUBLESHOOTING.md        # Recovery steps, SmartScreen & display notes
├── scripts/
│   └── export-windows-sources.ts # CLI exporter used locally and by GitHub Actions
├── src/
│   ├── core/
│   │   ├── dockEngine.ts         # Pure dock logic: magnification, drops, multi-monitor, recovery
│   │   ├── dockEngine.test.ts    # Node unit tests for dock engine math & validation
│   │   ├── types.ts              # Shared TypeScript interfaces and presets
│   │   ├── zipBuilder.ts         # Zero-dependency ZIP archive writer + IEEE CRC-32
│   │   └── zipBuilder.test.ts    # Unit tests for ZIP integrity, C# 5.0 rules, Rust crate & CI
│   ├── data/
│   │   ├── seedData.ts           # Default pinned apps, presets, wallpapers, and settings
│   │   ├── winuiTemplates.ts     # Generator for C# .NET Framework 4.8 native app & WinUI files
│   │   └── rustTemplates.ts      # Generator for pure Rust (Raw Win32 + Direct2D) Cargo crate
│   ├── components/               # Interactive web desktop preview, settings modal & exporter UI
│   ├── App.tsx                   # Web configurator state & layout orchestration
│   └── main.tsx                  # React entry point
├── package.json
└── README.md
```

---

## Three Build Targets from One Source

| Target | Technology | Source Generator | Best For |
| --- | --- | --- | --- |
| **Web Configurator** | React 19, Vite 8, Tailwind CSS 4 | `src/App.tsx`, `src/components/*` | Live visual design, preset previewing, and exporting configured Windows ZIPs |
| **C# `MacDock.exe`** | C# 5.0, `.NET Framework 4.8`, WPF + Win32 P/Invoke | `src/data/winuiTemplates.ts` (`installer/MacDockNative.cs`) | Primary daily-driver Windows 11 executable with zero-SDK compilation (`csc.exe`) |
| **Rust `MacDock-Rust.exe`** | Rust 2021, `windows 0.58` (`windows-rs`), Direct2D, DirectComposition | `src/data/rustTemplates.ts` | Ultra-lightweight native Win32 + GPU-composited executable (`~2–4 MB`) |

---

## Shared Settings Storage (`settings.json`)

Both the C# and Rust native builds store user settings in the same PascalCase JSON format at:

```text
%LocalAppData%\MacDock\settings.json
```

Key persisted fields include:
- `PinnedItems`: ordered list of pinned executables, shortcuts, or packaged apps (`Id`, `DisplayName`, `TargetPath`, `SourcePath`, `Arguments`, `WorkingDirectory`, `Kind`, `Order`).
- Layout & behavior: `Placement` (`Bottom`, `Left`, `Right`), `MonitorDeviceName`, `ShowOnAllMonitors`, `AutoHide`, `AutoHideDurationMs`, `EdgeOffset`, `IconSize`, `Magnification`, `MagnificationBoost`.
- Appearance: `GlassMaterial` (`liquid-glass`, `frosted`, `solid`), `Opacity`, `DarkMode`, `CornerRadius`, `IconSpacing`, `DockPadding`, `ShowRunningIndicators`.
- Windows shell integration: `HideWindowsTaskbar`, `ShowTopMenuBar`, `ShowStartAndSearchOnDock`, `ShowRunningAppsSection`, `ShowRecycleBinOnDock`, `UseMacDockStartMenu`, `DuckDockForWindowsShellOverlays`, `StartMenuFavoriteKeys`.

Writes are atomic (written to a temporary file and replaced) and malformed or out-of-range values are sanitized on load.

---

## Windows 11 OS Integration

### 1. Top Menu Bar as a Native Windows AppBar (`ABE_TOP`)
To prevent maximized application windows from overlapping the top status bar, both builds register the top bar with Windows Explorer via `SHAppBarMessage`:

1. **Registration**: Registers a unique callback window message (`RegisterWindowMessage`) and calls `SHAppBarMessage(ABM_NEW, ...)`.
2. **Work-Area Negotiation**: Calls `ABM_QUERYPOS` with `uEdge = ABE_TOP`, clamps the rect to the target monitor's width and DPI-scaled height (`30 DIP`), calls `ABM_SETPOS`, and positions the window via `SetWindowPos`.
3. **Re-entrancy Protection**: Guards `ABN_POSCHANGED`, `WM_DPICHANGED`, and `WM_DISPLAYCHANGE` updates with a re-entrancy flag so Windows Shell callbacks never loop.
4. **No Double Top-Inset**: When placing a Left or Right floating dock, vertical positioning computes `max(area.top, monitor.bounds.top + topBarInset)` so `work_area` already shifted by the AppBar is never inset twice.

### 2. Per-Monitor Fullscreen Game & Video Auto-Hide
- Both builds listen for `ABN_FULLSCREENAPP` notifications and run a 1-second sanity check to catch borderless fullscreen apps that do not emit shell notifications.
- Foreground window detection verifies the active window is visible, belongs to another process, is not a desktop/taskbar class (`Progman`, `WorkerW`, `Shell_TrayWnd`, `Shell_SecondaryTrayWnd`), resides on the same monitor (`MonitorFromWindow`), and covers the full monitor bounds within a `2 px` tolerance.
- **No Background Window Jitter**: When hiding for fullscreen, MacDock hides the top bar window (`SW_HIDE` / `HWND_BOTTOM`) **without** calling `ABM_REMOVE`, keeping maximized windows behind the fullscreen app stable.

### 3. Failsafe Cleanup (Taskbar & AppBar)
- **Never kills `explorer.exe`**: Taskbars (`Shell_TrayWnd` and `Shell_SecondaryTrayWnd`) are hidden via `ShowWindow(SW_HIDE)` and restored via `ShowWindow(SW_SHOW)`.
- **Guaranteed Restoration**:
  - **C#**: Tracks all registered AppBar handles in a thread-safe registry and restores both taskbars and AppBars (`ABM_REMOVE`) in `Closed`, `AppDomain.ProcessExit`, `UnhandledException`, `SystemEvents.SessionEnding`, `Application.OnExit`, and `Main`'s `finally` block.
  - **Rust**: Uses RAII `Drop` guards (`TaskbarFailsafeGuard`, `TopBarAppBar`, `D2dTopBarWindow`) plus a `panic::set_hook` (with `panic = "unwind"` in release mode) calling both `unregister_all_appbars_safe()` and `restore_all_taskbars_safe()`.
- **Emergency Hotkey**: `Ctrl+Shift+R` immediately restores the Windows taskbar at any time.

### 4. Windows Shell-Overlay Ducking
When `DuckDockForWindowsShellOverlays` is enabled, MacDock inspects the foreground window using `PROCESS_QUERY_LIMITED_INFORMATION` (no admin rights required) and `DwmGetWindowAttribute(DWMWA_CLOAKED)`. When Windows Start (`StartMenuExperienceHost`), Search (`SearchHost` / `SearchApp` / `SearchUI`), or Quick Settings / Notification Center (`ShellExperienceHost` / `ShellHost`) opens, the dock smoothly slides out of the way and returns automatically when dismissed.

### 5. PerMonitorV2 DPI & Multi-Monitor Support
Both executables embed a `PerMonitorV2` DPI-awareness manifest (`app.manifest`) and enumerate monitors via `EnumDisplayMonitors` + `GetDpiForMonitor`, keeping layout sharp across 3+ monitors with mixed `100%`–`200%` scaling.
