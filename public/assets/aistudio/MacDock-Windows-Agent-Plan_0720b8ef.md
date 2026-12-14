# Windows macOS-style Dock — Agent Handoff & Implementation Plan

## 1. Mission

Build a polished, reliable Windows 11 desktop application that provides a macOS-inspired floating Dock. It should launch and manage pinned applications, show running applications, support drag-and-drop from Explorer and within the Dock, and offer tasteful glass/translucency and animation effects.

This is a **Dock replacement experience**, not a claim that Windows exposes a supported API to replace Explorer's taskbar completely. Keep Explorer/taskbar recovery safe and predictable. The initial release should coexist with the Windows taskbar; optional taskbar hiding should be user-configured and reversible, never achieved by killing Explorer.

## 2. Recommended stack

- **Language:** C#
- **Target:** Windows 11, x64 initially
- **Framework:** .NET (choose the currently supported LTS after checking the project environment)
- **UI:** WinUI 3 / Windows App SDK
- **Windows integration:** Win32 interop / P/Invoke, Windows AppBar APIs where appropriate
- **Persistence:** versioned JSON configuration in `%LocalAppData%/<AppName>/`
- **Packaging:** MSIX or a reputable installer; decide after signing/update requirements are known
- **Tests:** unit tests for models, persistence, reorder operations, normalization and duplicate detection; integration/manual tests for shell APIs and multi-monitor behavior

Avoid adding Rust solely for performance. The Dock is UI- and Windows-integration-heavy; C# and WinUI 3 provide a more direct implementation path.

## 3. Product principles

1. Native-feeling Windows app, macOS-inspired visual language—not a pixel-for-pixel copy of Apple assets.
2. Smooth interaction without sacrificing responsiveness or accessibility.
3. Drag/drop is predictable, discoverable and transactional.
4. Configuration survives restarts, upgrades and malformed files (with backup/recovery).
5. Never destabilize Explorer or make the desktop difficult to recover.
6. Respect Windows security: do not elevate unnecessarily; do not silently execute arbitrary dropped files.

## 4. MVP scope

### Must-have
- Floating bottom Dock window with rounded background, configurable opacity/blur where supported.
- Pinned application icons and labels/tooltips.
- Launch pinned apps, including `.exe`, `.lnk`, packaged app identities where feasible.
- Drag files/shortcuts from Explorer onto Dock to pin them.
- Reorder pinned items by dragging within Dock; animated insertion marker/live slot movement.
- Detect and prevent duplicate entries using normalized target identity.
- Running-app indicators and basic window activation support where reliable.
- Context menu: Open, Remove from Dock, Move (optional submenu), Properties/Reveal where applicable.
- Optional auto-hide and reveal-on-edge behavior.
- Persist Dock order and settings.
- Safe startup/recovery and multi-monitor-aware placement.

### Later / stretch
- Multiple Docks or per-monitor configuration.
- Magnification ripple and advanced easing.
- Running-app section separate from pinned items.
- Trash target (only if Windows recycle-bin integration is safely implemented).
- System tray integration and notification badges (Windows APIs and permissions may constrain this).
- Themes, profiles, keyboard navigation, accessibility refinements.
- Optional Windows taskbar auto-hide guidance/integration. Do not programmatically disable or kill Explorer.

## 5. UX and interaction requirements

### Add via external drag-and-drop
- Accept one or multiple supported file items from Explorer.
- Supported initially: `.exe`, `.lnk`, and optionally `.appref-ms` / supported packaged-app shortcuts after validation.
- On drag-over, show a clear valid-drop highlight and insertion/add affordance.
- On drop, resolve each item, extract display name and icon, validate, deduplicate, then add to the end (or at hovered insertion position if the user dropped over a specific slot).
- For multiple items, preserve source order as far as Windows provides it.
- Reject folders and unsupported file types with a subtle user-facing explanation; do not silently add arbitrary documents as launchers in MVP.
- Do not launch an item merely because it was dropped.

### Reorder inside Dock
- Drag a pinned icon to another position.
- Show a placeholder/insertion marker and animate neighboring items into slots.
- Commit order only on successful drop; cancel restores original order.
- Support dragging to first/last positions and across the pinned/running boundary only if sections are enabled (define explicit behavior).
- Ensure click-to-launch is not triggered after a drag gesture.
- Support keyboard reorder/accessibility alternatives in a later milestone, ideally MVP if feasible.

### Remove
- Context menu “Remove from Dock”.
- Optional drag to a remove target; do not implement this until the target is visually obvious and tested. Never delete the underlying application/shortcut.

### Duplicate handling
- Normalize paths (environment variables, full path, case-insensitive Windows comparison).
- Resolve `.lnk` target and arguments where possible; distinguish meaningful launch arguments if the product intends to support separate entries.
- If duplicate: no second icon; optionally show a brief “Already pinned” message.

## 6. Proposed solution structure

Use a clean separation between UI, domain logic and shell integration. Suggested solution:

```text
MacDock.sln
src/
  MacDock.App/                 # WinUI 3 app, windows, views, resources
  MacDock.Core/                # models, ordering, validation, settings contracts
  MacDock.Windows/             # Shell/Win32 interop, shortcuts, windows, monitor APIs
  MacDock.Infrastructure/       # JSON persistence, logging, migration
 tests/
  MacDock.Core.Tests/
  MacDock.Infrastructure.Tests/
```

Keep Windows-only interop out of Core. Use dependency injection or explicit interfaces so shell integration can be mocked in tests.

## 7. Suggested domain model

```csharp
public sealed record DockItem
{
    public required Guid Id { get; init; }
    public required string DisplayName { get; set; }
    public required string TargetPath { get; set; }
    public string? Arguments { get; set; }
    public string? WorkingDirectory { get; set; }
    public string? IconPath { get; set; }
    public DockItemKind Kind { get; set; } // Win32Exe, Shortcut, PackagedApp (future)
    public int Order { get; set; }
}

public enum DockItemKind { Win32Exe, Shortcut, PackagedApp }

public sealed class DockSettings
{
    public int SchemaVersion { get; set; } = 1;
    public List<DockItem> PinnedItems { get; set; } = [];
    public DockPlacement Placement { get; set; } = DockPlacement.Bottom;
    public string MonitorId { get; set; } = "Primary";
    public bool AutoHide { get; set; }
    public double Scale { get; set; } = 1.0;
    public double Opacity { get; set; } = 0.88;
    public bool ShowRunningIndicators { get; set; } = true;
}
```

Use observable UI view-models rather than binding the persisted mutable model directly to every control. Keep `Order` contiguous after each successful mutation.

## 8. Suggested interfaces and classes

### Core
- `DockItem` / `DockSettings`
- `DockItemIdentity`: canonical identity and duplicate comparison
- `DockOrderService`: move, insert, remove, normalize order
- `DockItemValidator`: supported file types and safe path validation
- `IDockSettingsStore`
- `IApplicationResolver`
- `IIconProvider`
- `IRunningApplicationService`
- `IDockWindowPlacementService`

### Windows integration
- `WindowsApplicationResolver`: resolve EXE/shortcut target, args, working directory, display name
- `ShortcutResolver`: use Windows Shell Link APIs (e.g. IShellLink/IPersistFile) with robust error handling
- `WindowsIconProvider`: extract shell/application icons and cache them
- `WindowsRunningApplicationService`: enumerate top-level windows/processes, map them to pinned identity; account for packaged apps and process/window mismatches
- `WindowsDockPlacementService`: monitor/DPI-aware placement and optional AppBar reservation
- `ShellLauncher`: launch using ShellExecuteEx or appropriate packaged-app activation; avoid custom unsafe command-line concatenation
- `DragDropFileParser`: parse DataPackage/StorageItems and validate each drop

### UI / view models
- `DockWindow` (transparent, no standard chrome)
- `DockView` / `DockItemControl`
- `DockViewModel`
- `DockItemViewModel`
- `SettingsWindow`
- `DockContextMenuService`
- `DragDropCoordinator` (external add + internal reorder state machine)
- `DockAnimationService`

## 9. Drag-and-drop implementation details

Use WinUI 3 drag/drop APIs and routed events. Verify exact API surface for the selected Windows App SDK version; avoid relying on WPF-only `DoDragDrop` examples.

### External drop flow
1. `DragEnter` / `DragOver`: inspect available formats; set accepted operation only for supported file payloads.
2. Determine target slot from pointer location and show insertion feedback.
3. `Drop`: read `StorageItems`/file items asynchronously.
4. Resolve shortcut or executable metadata off the UI thread when safe.
5. Validate extension, existence, target resolution and policy.
6. Build candidate `DockItem` values.
7. Deduplicate against current collection and among the batch.
8. Apply additions as one logical operation.
9. Save settings atomically; if persistence fails, report and roll back or retain in-memory state with explicit warning.

### Internal reorder flow
1. Pointer down records item and pointer origin; do not start drag until threshold is exceeded.
2. Begin drag with an internal item ID/data format.
3. While dragging, compute insertion index excluding the dragged item itself.
4. Render placeholder/preview; avoid mutating persisted order on every pointer event.
5. On drop, call `DockOrderService.Move(oldIndex, newIndex)` once, normalize order, update view and persist.
6. On cancellation, restore preview without persistence.

### Ordering service expected behavior
- `Move(IList<DockItem>, oldIndex, newIndex)` handles bounds and no-op moves.
- Stable order, no duplicate IDs.
- Tests cover forward/backward, first/last, same-index, empty/single list, canceled drag, and moving among multiple items.

## 10. Windowing, taskbar and shell constraints

- A normal floating Dock can be implemented reliably; fully replacing Explorer's taskbar is not a supported generic contract.
- Investigate AppBar APIs (`SHAppBarMessage`) for reserving screen edge space and positioning. Decide whether MVP uses an overlay or reserves work area; test both with maximized windows.
- Avoid undocumented Explorer injection, patching, or killing/restarting Explorer as a product feature.
- If offering “hide Windows taskbar”, explain it is a Windows setting/behavior and provide a safe reversible path. Never make it mandatory.
- Consider window z-order carefully: Dock should appear above normal windows when appropriate, but not obstruct fullscreen apps or secure desktop.
- Multi-monitor support must handle monitor removal, primary-monitor changes, DPI changes, display scaling and sleep/resume.
- Provide a global recovery/exit path (tray menu and documented hotkey) and restore app-owned window state on exit.

## 11. Visual direction

- Floating pill/rounded rectangle with subtle acrylic-like blur/translucency where Windows supports it.
- Dark/light adaptive surface; do not rely on blur as the only contrast mechanism.
- 48–64 DIP icon baseline, configurable scale and spacing.
- Optional hover magnification with restrained easing and neighboring-icon displacement.
- Tooltip with app title; avoid labels always visible unless user opts in.
- Running indicator dots/lines below icon.
- Respect high contrast, reduced motion where available, and system theme.
- Use app icons from Shell extraction; provide fallback glyph/icon when unavailable.
- Avoid bundling Apple logos, proprietary Dock assets, or trademarked visual assets.

## 12. Persistence and resilience

- JSON schema version and migration strategy.
- Save to temp file then atomic replace; retain last-known-good backup.
- Validate configuration on load; skip invalid entries with diagnostic log rather than crashing.
- Store only user configuration; do not persist transient drag state.
- Log exceptions with rolling logs, but avoid logging sensitive command arguments or personal paths unnecessarily.
- Handle inaccessible/removed targets gracefully: show disabled/broken state and context action to locate/remove.

## 13. Security and reliability

- Dropped executable/shortcut is pinned, not executed.
- Resolve shortcuts without launching targets.
- Avoid elevation; never request admin by default.
- Treat path and shortcut arguments as untrusted input; do not shell-concatenate.
- Avoid deleting or modifying source files during remove/unpin operations.
- Ensure no shell hook or Explorer modification is required for core features.
- Single-instance behavior recommended, with secondary invocation forwarding activation to the existing process.

## 14. Milestones and deliverables

### M0 — Repository/bootstrap
- Create solution and projects, target framework, CI build, nullable enabled, analyzers.
- Deliver: clean build, README, architecture decision record for framework and taskbar coexistence.

### M1 — Static Dock shell
- Window, layout, icon controls, bottom placement, theme surface, settings persistence.
- Deliver: launches reliably, retains position/theme after restart.

### M2 — Launch and pinning
- Add apps via picker initially; launch; extract icons; context menu.
- Deliver: pinned EXE/shortcut launch and remove work.

### M3 — Drag/drop add
- External Explorer drop, validation, batch handling, duplicate prevention, feedback.
- Deliver: EXE and LNK accepted; unsupported items rejected cleanly.

### M4 — Reordering
- Internal drag, insertion preview, animation, transactional commit and persistence.
- Deliver: order remains exact after restart and cancel restores prior order.

### M5 — Running apps and window activation
- Enumerate windows, map to pinned entries, activate/minimize where reliable, indicators.
- Deliver: documented known limitations and tests with multiple windows/processes.

### M6 — Placement, auto-hide and monitor support
- AppBar/overlay evaluation, edge reveal, DPI and monitor transitions.
- Deliver: tested behavior on single/multi-monitor setups and sleep/resume.

### M7 — Polish and release
- Settings UI, accessibility, installer, signing/update plan, crash recovery, QA.
- Deliver: release candidate, installation/uninstallation test, recovery instructions.

## 15. Acceptance criteria

### Drag/drop add
- Dragging a valid `.exe` or `.lnk` from Explorer onto Dock pins it without launching it.
- Unsupported formats are rejected with clear feedback.
- Multiple files are handled without duplicate entries or UI freeze.
- Missing targets are detected and can be removed or relinked.

### Reorder
- User can move any pinned item to any other position with mouse.
- Live insertion feedback is visible and neighboring icons animate.
- Drop commits exactly one order update; cancel leaves order unchanged.
- Restart preserves order.
- Duplicate pin attempts do not create duplicate icons.

### Stability
- No Explorer termination or injection.
- Dock recovers from malformed config and missing files.
- Dock remains usable after sleep/resume, display scaling changes and monitor disconnect/reconnect.
- No sustained high CPU while idle; animation is event-driven and pauses when not needed.

## 16. Test plan

### Unit tests
- Canonical path normalization (case, relative/full paths, environment expansion where supported).
- Shortcut identity resolution and duplicate handling.
- Add batch with duplicates and invalid entries.
- Reorder forward/backward, edge indices and cancellation.
- JSON round-trip, schema migration, malformed configuration recovery.

### Manual/integration matrix
- Windows 11 current stable release; standard user account.
- Explorer drag from Downloads, Desktop and Start menu shortcut locations.
- One, two and three monitors; mixed DPI and scaling.
- Primary monitor changes; unplug/replug; sleep/resume.
- Maximized, fullscreen, UWP/packaged and elevated windows.
- Taskbar auto-hide on/off; Dock auto-hide on/off.
- Theme light/dark, high contrast, reduced motion.
- Installer upgrade, uninstall, startup, crash and recovery.

## 17. Open decisions for agent

1. Confirm current supported .NET LTS and Windows App SDK versions at project start; pin versions.
2. Decide whether MVP Dock overlays bottom edge or reserves work area via AppBar. Document tradeoffs.
3. Decide pinned/running layout: MVP simplest is pinned list plus indicator; dynamic unpinned running apps can follow later.
4. Determine shortcut parsing/launch strategy and packaged-app support boundary.
5. Define minimum supported Windows 11 build and fallback for unavailable blur APIs.
6. Define installer, signing and update channel after repository/hosting constraints are known.

## 18. Agent execution instructions

- Start by inspecting the repository and existing conventions; do not assume it is empty.
- Create a concise `AGENTS.md`/implementation checklist only if the repository does not already have agent instructions.
- Implement milestones in small, reviewable commits; build and test after each milestone.
- Do not claim Windows taskbar replacement is complete when only an overlay Dock exists.
- Avoid broad refactors unrelated to Dock functionality.
- Keep an explicit `KNOWN_LIMITATIONS.md` for shell behaviors that cannot be made robust across Windows builds.
- At each milestone report: files changed, behavior implemented, build/test result, known issues and next milestone.
- Never run destructive shell operations or modify the user's Windows taskbar settings without explicit confirmation.

## 19. Suggested initial issue breakdown

1. Bootstrap C# WinUI 3 solution and CI.
2. Implement Dock item/settings models and JSON store.
3. Create transparent rounded Dock window and icon layout.
4. Implement Shell icon extraction and app launch.
5. Add pin/unpin context menu and file picker.
6. Implement Explorer drag/drop add and validation.
7. Implement internal drag reorder with placeholder and commit/cancel.
8. Add running-window detection and indicators.
9. Add monitor/DPI-aware positioning and auto-hide.
10. Add settings, recovery, installer and release QA.

---

**Definition of done for MVP:** A stable Windows 11 app that displays a polished floating Dock, launches pinned EXE/LNK targets, allows users to add them by Explorer drag-and-drop and reorder them by dragging within the Dock, persists order/settings, and can be exited or recovered without damaging or terminating Explorer.
