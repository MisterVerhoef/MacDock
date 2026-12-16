# Troubleshooting & Recovery

## 1. Windows 11 Taskbar Is Still Hidden
MacDock automatically restores the Windows 11 taskbar whenever it exits cleanly or crashes. If a forced kill (`End Task` in Task Manager) left the taskbar hidden:

1. If MacDock is still running, press **`Ctrl+Shift+R`** to restore the taskbar immediately.
2. Otherwise, double-click **`Herstel-Windows-Taakbalk.bat`** (included in both release ZIP packages).
3. As a manual fallback from PowerShell, restarting Explorer also restores both taskbars and any stale AppBar work-area reservations:
   ```powershell
   Stop-Process -Name explorer -Force
   ```

---

## 2. Maximized Windows & Fullscreen Games/Videos
- **Maximized windows**: The MacDock top menu bar registers as a Windows AppBar (`ABE_TOP`), so maximized windows snap directly beneath the 30 DIP top bar.
- **Fullscreen games and videos**: The top bar automatically hides on the monitor displaying a fullscreen game or video (including borderless fullscreen windows) and reappears when you exit fullscreen or switch away.
- **If a maximized window was already open before starting MacDock**: Windows typically reflows maximized windows immediately when the AppBar registers; if a legacy app stays behind the bar, unmaximize and re-maximize it once (`Win+Down`, `Win+Up`).
- **If the top strip of screen space stays reserved after force-killing MacDock**: Starting and cleanly closing MacDock unregisters the AppBar (`ABM_REMOVE`), or restart Explorer as shown above.

---

## 3. Windows SmartScreen Warning ("Windows protected your PC")
Because GitHub Actions and locally compiled `.exe` files are not signed with a commercial Authenticode certificate, Windows Defender SmartScreen may show a warning on first launch.

- Verify the file checksum against `SHA256SUMS.txt` from the same GitHub Release:
  ```powershell
  Get-FileHash .\MacDock.exe -Algorithm SHA256
  ```
- In the SmartScreen prompt, click **More info → Run anyway** (or right-click the `.exe` → **Properties** → check **Unblock**).

---

## 4. Resetting MacDock Settings
All native settings (both C# and Rust) are stored in:

```text
%LocalAppData%\MacDock\settings.json
```

To reset MacDock to defaults:
1. Close MacDock.
2. Delete or rename `%LocalAppData%\MacDock\settings.json`.
3. Relaunch `MacDock.exe` — a fresh default configuration is created automatically.

---

## 5. Multi-Monitor & Mixed-DPI Notes
- MacDock supports 3+ monitors with independent DPI scaling (`100%`–`200%`) using `PerMonitorV2`.
- When switching monitors or unplugging an external display, MacDock automatically falls back to the primary display and recalculates the AppBar and dock bounds on `WM_DISPLAYCHANGE` and `WM_DPICHANGED`.
- If you want the dock to float cleanly on the Left or Right edge without crowding the top menu bar, keep `EdgeOffset` at `12` or higher (the built-in quick placement switcher enforces this automatically).
