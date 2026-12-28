# MacDock for Windows 11

**MacDock** is a macOS Tahoe Liquid Glass floating dock and top menu bar replacement for **Windows 11**.

This repository contains:
1. **Interactive Web Configurator & Exporter** (`React` + `Vite` + `TypeScript`) — preview dock presets, customize appearance, simulate multi-monitor setups, and download ready-to-run Windows 11 packages.
2. **Native C# Windows 11 Executable (`MacDock.exe`, v0.5.0)** — zero-SDK standalone `.NET Framework 4.8` WPF + Win32 implementation.
3. **Pure Rust Windows 11 Executable (`MacDock-Rust.exe`, v0.5.0)** — native Raw Win32 + Direct2D + DirectComposition Tahoe Liquid Glass implementation with feature parity and shared settings compatibility.
4. **Pure Blood Windows 11 Package (`MacDock-Blood-Windows11.zip`, v0.5.0 · Experimental)** — pure [Blood](https://github.com/anomalyco/blood) (`anomalyco/blood`) implementation separating 0-`unsafe` core logic and typed effects (`service`/`layer`/`needs`/`provide`) from capability-gated direct Win32 FFI (`allow_ffi = true`, `std.Unsafe`), built via an isolated GitHub Actions workflow (`.github/workflows/build-blood-experimental.yml`).
5. **Automated GitHub Actions Builds** — compiles and publishes `MacDock.exe` and `MacDock-Rust.exe` on every push without being affected by experimental Blood pre-alpha toolchain changes.

---

## Key Features

- **In-App Auto-Updater with Release Info**: Automatically checks GitHub Releases on startup (toggleable), shows a clickable `Update vX.Y.Z` badge in the top menu bar plus a floating Tahoe Liquid Glass update dialog with scrollable release notes, verifies every downloaded `.exe` against `SHA256SUMS.txt` over HTTPS, and atomically updates and relaunches MacDock.
- **Tahoe Liquid Glass Launchpad Start Menu**: Floating translucent 5-column app-icon grid with real extracted Windows icons, unified `Alles` view (**Favorieten** on top + **Alle apps** right underneath), `Favorieten` / `Geïnstalleerd` / `Systeem` filters, hover star/pin badges, `I-beam` search cursor + blinking caret, and Hibernate (`Sluimerstand`) power controls.
- **Dock Right-Click Quit & Protected Force Quit**: Right-clicking any running app on the Dock (pinned or unpinned) lets you gracefully **`Afsluiten`** or **`Geforceerd afsluiten`** with built-in protection preventing termination of critical Windows shell/system processes.
- **MacDock Spotlight (`Alt+Space`)**: Floating Tahoe Liquid Glass quick launcher across both C# and Rust builds—switch between individual open app windows by title, launch installed or pinned apps, calculate math expressions inline (press `Enter` to copy), and trigger quick system actions (`Sluimerstand`, `Slaapstand`, `Vergrendelen`, `Instellingen`, `Controleren op updates`, taskbar toggle/restore). Left-click the Dock Search icon for Spotlight, or right-click for Windows Search (`Win+S`).
- **Liquid Glass Dock**: Translucent optical glass (`liquid-glass`, `frosted`, `solid`), tint presets, corner radius, edge offset, icon spacing, padding, running-app indicators, and smooth hover magnification.
- **Native Windows AppBar Top Menu Bar**: Registers via `SHAppBarMessage` (`ABE_TOP`) so maximized app windows snap cleanly below the top bar without overlapping.
- **Fullscreen Game & Video Auto-Hide**: Automatically hides the top bar on the affected monitor when a fullscreen game or video runs, without shifting background maximized windows.
- **Safe Windows 11 Taskbar Replacement & Single-Instance Protection**: Hides primary and secondary Windows taskbars (`Shell_TrayWnd` / `Shell_SecondaryTrayWnd`) cleanly without ever killing `explorer.exe`. A shared single-instance guard prevents duplicate launches (even across C# and Rust builds) and focuses Settings on the running instance instead.
- **Shell-Overlay Ducking & Multi-Monitor PerMonitorV2 DPI Support**: Automatically ducks out of the way when native Windows Start, Search, or Quick Settings overlays open, and handles 3+ displays with mixed DPI scaling (`100%`–`200%`), bottom/top/left/right floating placement, and smooth animated auto-hide.
- **Shared Settings File**: Both C# and Rust builds read and write `%LocalAppData%\MacDock\settings.json`.

---

## Quick Start (Windows 11 Users)

### Option 1: Download Prebuilt `.exe` from GitHub Releases (Recommended)
1. Open the repository's **Releases** page and select the **`latest`** release (or a tagged `v*` release).
2. Download one of the ready-to-run packages:
   - **`MacDock.exe`** or **`MacDock-CSharp-Windows11.zip`** — full-featured C# Windows 11 build (no runtime or SDK installation required).
   - **`MacDock-Rust.exe`** or **`MacDock-Rust-Windows11.zip`** — pure Rust Direct2D + DirectComposition build.
   - **`SHA256SUMS.txt`** — SHA-256 checksums for verifying downloads.
3. Run `MacDock.exe` (or `MacDock-Rust.exe`).

### Option 2: Zero-SDK Local Install from the Web Configurator
1. Open the interactive web app, configure your dock, and export the **C# Windows 11 ZIP**.
2. Extract the ZIP and double-click `Installeer-MacDock.bat`. It compiles `MacDock.exe` locally using Windows' built-in `.NET Framework 4.x` `csc.exe` compiler—no Visual Studio or .NET SDK required.

---

## Safety & Emergency Recovery

MacDock never terminates `explorer.exe` and installs exit, crash, session-end, and panic cleanup hooks to restore both your Windows taskbar and your monitor work area (`ABM_REMOVE`).

If you ever need to bring back the Windows 11 taskbar immediately:
- Press **`Ctrl+Shift+R`** while MacDock is running, **or**
- Double-click **`Herstel-Windows-Taakbalk.bat`** (included in both release ZIP packages).

---

## Quick Start (Developers)

### Prerequisites
- Node.js 22+
- *(Optional, for local Rust builds on Windows)* Rust toolchain (`rustup` + MSVC C++ Build Tools)

### Run the Web Configurator Locally
```bash
npm install
npm run dev
```
The dev server starts at `http://localhost:3000`.

### Run Tests & Typecheck
```bash
npx --yes tsx --test src/core/dockEngine.test.ts src/core/zipBuilder.test.ts
npm run lint
npm run build
```

### Export Native Windows Sources Locally
```bash
npx --yes tsx scripts/export-windows-sources.ts --target=all --out=.ci-export
```
This exports the generated C# project to `.ci-export/csharp`, the Rust Cargo crate to `.ci-export/rust`, and the experimental Pure Blood package to `.ci-export/blood` (or pass `--target=blood` individually).

---

## Documentation

- **[Architecture & OS Integration](docs/ARCHITECTURE.md)** — Repository layout, shared settings schema, Windows AppBar reservation, fullscreen auto-hide, and taskbar safety.
- **[Building, Testing & GitHub Actions CI](docs/BUILDING-AND-CI.md)** — Local C#/Rust compilation, C# 5.0 constraints, automated `.exe` builds, artifacts, and rolling `latest` releases.
- **[Troubleshooting & Recovery](docs/TROUBLESHOOTING.md)** — Restoring the taskbar, fullscreen and multi-monitor notes, resetting settings, and SmartScreen guidance.
