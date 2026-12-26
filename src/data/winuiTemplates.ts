import type { DockSettings } from '../core/types';
import { serializeSettingsJson } from '../core/dockEngine';

export interface WinUIProjectFile {
  path: string;
  language: 'csharp' | 'xaml' | 'json' | 'xml' | 'batch' | 'markdown' | 'yaml';
  summary: string;
  content: string;
}

export function buildWinUIProjectFiles(settings: DockSettings): WinUIProjectFile[] {
  const settingsJson = serializeSettingsJson(settings);
  const crlf = (text: string) => text.replace(/\r?\n/g, '\r\n');

  const seededPinsCSharp = settings.pinnedItems
    .filter((i) => !i.broken && i.targetPath && !i.targetPath.endsWith('.sln'))
    .map(
      (i, idx) =>
        `        new DockItem
        {
            Id = Guid.NewGuid(),
            DisplayName = ${JSON.stringify(i.displayName)},
            TargetPath = ${JSON.stringify(i.targetPath)},
            SourcePath = ${JSON.stringify(i.sourcePath ?? i.targetPath)},
            Arguments = ${i.arguments ? JSON.stringify(i.arguments) : 'null'},
            WorkingDirectory = ${i.workingDirectory ? JSON.stringify(i.workingDirectory) : 'null'},
            Kind = DockItemKind.${i.kind},
            Order = ${idx}
        }`,
    )
    .join(',\n');

  const seededPinsNativeCSharp = settings.pinnedItems
    .filter((i) => !i.broken && i.targetPath && !i.targetPath.endsWith('.sln'))
    .map(
      (i, idx) =>
        `            candidates.Add(new DockItem(Guid.NewGuid(), ${JSON.stringify(i.displayName)}, ${JSON.stringify(i.targetPath)}, ${JSON.stringify(i.sourcePath ?? i.targetPath)}, ${i.arguments ? JSON.stringify(i.arguments) : 'null'}, ${i.workingDirectory ? JSON.stringify(i.workingDirectory) : 'null'}, DockItemKind.${i.kind}, ${idx}));`,
    )
    .join('\n');

  return [
    {
      path: 'Installeer-MacDock.bat',
      language: 'batch',
      summary: '1-klik Windows 11 installatie: GEEN SDK of downloads nodig, bouwt en start MacDock.exe in 2 seconden',
      content: crlf(`@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion
cd /d "%~dp0"
title MacDock voor Windows 11 - Installeren

echo ========================================================
echo   MacDock voor Windows 11 - Direct installeren
echo ========================================================
echo.
echo Geen SDK, geen downloads en geen administratorrechten nodig.
echo.

set "CSC="
set "FW="
set "PLAT=anycpu"

if exist "%WINDIR%\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe" (
    set "FW=%WINDIR%\\Microsoft.NET\\Framework64\\v4.0.30319"
    set "CSC=%WINDIR%\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe"
    set "PLAT=x64"
) else if exist "%WINDIR%\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe" (
    set "FW=%WINDIR%\\Microsoft.NET\\Framework\\v4.0.30319"
    set "CSC=%WINDIR%\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe"
    set "PLAT=anycpu"
)

if not defined CSC (
    echo [FOUT] Standaard Windows .NET Framework 4.x onderdelen niet gevonden.
    pause
    exit /b 1
)

taskkill /IM MacDock.exe /F >nul 2>&1

set "INSTALL_DIR=%LocalAppData%\\MacDock"
if not exist "%INSTALL_DIR%" mkdir "%INSTALL_DIR%"
if not exist "%~dp0dist" mkdir "%~dp0dist"
if exist "%~dp0Herstel-Windows-Taakbalk.bat" copy /Y "%~dp0Herstel-Windows-Taakbalk.bat" "%INSTALL_DIR%\\Herstel-Windows-Taakbalk.bat" >nul 2>&1

echo [1/3] MacDock.exe maken met ingebouwde Windows-onderdelen...
"%CSC%" /nologo /optimize+ /target:winexe /platform:%PLAT% /codepage:65001 ^
  /win32manifest:"src\\MacDock.App\\app.manifest" ^
  /out:"%INSTALL_DIR%\\MacDock.exe" ^
  /r:"%FW%\\System.dll" ^
  /r:"%FW%\\System.Core.dll" ^
  /r:"%FW%\\System.Xml.dll" ^
  /r:"%FW%\\System.Drawing.dll" ^
  /r:"%FW%\\System.Windows.Forms.dll" ^
  /r:"%FW%\\System.Xaml.dll" ^
  /r:"%FW%\\System.Runtime.Serialization.dll" ^
  /r:"%FW%\\WPF\\WindowsBase.dll" ^
  /r:"%FW%\\WPF\\PresentationCore.dll" ^
  /r:"%FW%\\WPF\\PresentationFramework.dll" ^
  "installer\\MacDockNative.cs"

if !errorlevel! neq 0 (
    echo.
    echo [FOUT] Installeren is mislukt. Windows-taakbalk wordt voor de zekerheid hersteld...
    if exist "%~dp0Herstel-Windows-Taakbalk.bat" call "%~dp0Herstel-Windows-Taakbalk.bat" --silent
    pause
    exit /b 1
)

copy /Y "%INSTALL_DIR%\\MacDock.exe" "%~dp0dist\\MacDock.exe" >nul 2>&1

echo [2/3] Snelkoppeling plaatsen op Bureaublad en in Startmenu...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ws = New-Object -ComObject WScript.Shell; $exe = Join-Path $env:LocalAppData 'MacDock\\MacDock.exe'; foreach ($dir in @([Environment]::GetFolderPath('Desktop'), (Join-Path $env:AppData 'Microsoft\\Windows\\Start Menu\\Programs'))) { if ($dir -and (Test-Path $dir)) { $lnk = $ws.CreateShortcut((Join-Path $dir 'MacDock.lnk')); $lnk.TargetPath = $exe; $lnk.WorkingDirectory = Split-Path $exe; $lnk.Description = 'MacDock voor Windows 11'; $lnk.Save() } }" >nul 2>&1

echo [3/3] MacDock wordt gestart...
start "" "%INSTALL_DIR%\\MacDock.exe"

echo.
echo Klaar! MacDock is geinstalleerd op:
echo   %INSTALL_DIR%\\MacDock.exe
echo.
echo Tip: Druk op elk moment op Ctrl+Shift+R om de originele Windows-taakbalk
echo      direct te herstellen, of start Herstel-Windows-Taakbalk.bat.
pause
`),
    },
    {
      path: 'Herstel-Windows-Taakbalk.bat',
      language: 'batch',
      summary: 'Noodherstelscript om de originele Windows 11-taakbalk op alle monitoren direct weer zichtbaar te maken',
      content: crlf(`@echo off
chcp 65001 >nul
title Windows-taakbalk herstellen
powershell -NoProfile -ExecutionPolicy Bypass -Command "Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public class TbRestore { [DllImport(\\"user32.dll\\", CharSet=CharSet.Auto)] public static extern IntPtr FindWindow(string cls, string title); [DllImport(\\"user32.dll\\", CharSet=CharSet.Auto)] public static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string cls, string title); [DllImport(\\"user32.dll\\")] public static extern bool ShowWindow(IntPtr h, int cmd); }'; $p = [TbRestore]::FindWindow('Shell_TrayWnd', $null); if ($p -ne [IntPtr]::Zero) { [void][TbRestore]::ShowWindow($p, 5) }; $s = [IntPtr]::Zero; while ($true) { $s = [TbRestore]::FindWindowEx([IntPtr]::Zero, $s, 'Shell_SecondaryTrayWnd', $null); if ($s -eq [IntPtr]::Zero) { break }; [void][TbRestore]::ShowWindow($s, 5) }"
if /I not "%~1"=="--silent" (
    echo.
    echo De originele Windows 11-taakbalk is op alle beeldschermen hersteld.
    echo.
    pause
)
`),
    },
    {
      path: 'installer/MacDockNative.cs',
      language: 'csharp',
      summary: 'Zelfstandige Windows 11 WPF Dock & Taakbalk-vervanger (C# 5.0 / ingebouwde .NET 4.8, 3+ monitoren, PerMonitorV2, geen SDK nodig)',
      content: `using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Runtime.Serialization;
using System.Runtime.Serialization.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Markup;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Effects;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using Microsoft.Win32;
using Drawing = System.Drawing;
using WinForms = System.Windows.Forms;

[assembly: AssemblyTitle("MacDock voor Windows 11")]
[assembly: AssemblyProduct("MacDock")]
[assembly: AssemblyVersion("0.5.0.0")]
[assembly: AssemblyFileVersion("0.5.0.0")]
[assembly: AssemblyInformationalVersion("0.5.0")]

namespace MacDock.Native
{
    public static class AppMetadata
    {
        public const string Version = "0.5.0";
        public const string SingleInstanceMutexName = "Local\\\\MacDock_SingleInstance_Mutex_v1";
        public const string ActivateMessageName = "MacDock_ActivateExistingInstance_v1";
        public const string GitHubOwner = "MisterVerhoef";
        public const string GitHubRepo = "MacDock";
        public const string ReleasesApiUrl = "https://api.github.com/repos/MisterVerhoef/MacDock/releases/latest";
        public const string ReleasesPageUrl = "https://github.com/MisterVerhoef/MacDock/releases";
        public const string AssetFileName = "MacDock.exe";
        public const string ChecksumsAssetName = "SHA256SUMS.txt";
    }
    public enum DockItemKind
    {
        Win32Exe = 0,
        Shortcut = 1,
        PackagedApp = 2
    }

    public enum DockPlacement
    {
        Bottom = 0,
        Left = 1,
        Right = 2,
        Top = 3
    }

    public enum StartMenuCategory
    {
        All = 0,
        Favorites = 1,
        Installed = 2,
        System = 3
    }

    [DataContract]
    public sealed class DockItem
    {
        [DataMember] public Guid Id { get; set; }
        [DataMember] public string DisplayName { get; set; }
        [DataMember] public string TargetPath { get; set; }
        [DataMember] public string SourcePath { get; set; }
        [DataMember] public string Arguments { get; set; }
        [DataMember] public string WorkingDirectory { get; set; }
        [DataMember] public DockItemKind Kind { get; set; }
        [DataMember] public int Order { get; set; }

        public DockItem()
        {
            Id = Guid.NewGuid();
            DisplayName = string.Empty;
            TargetPath = string.Empty;
            Kind = DockItemKind.Win32Exe;
        }

        public DockItem(
            Guid id,
            string displayName,
            string targetPath,
            string sourcePath,
            string arguments,
            string workingDirectory,
            DockItemKind kind,
            int order)
        {
            Id = id;
            DisplayName = displayName;
            TargetPath = targetPath;
            SourcePath = sourcePath;
            Arguments = arguments;
            WorkingDirectory = workingDirectory;
            Kind = kind;
            Order = order;
        }

        public DockItem CloneWithOrder(int order)
        {
            return new DockItem(
                Id,
                DisplayName,
                TargetPath,
                SourcePath,
                Arguments,
                WorkingDirectory,
                Kind,
                order);
        }
    }

    [DataContract]
    public sealed class DockSettings
    {
        [DataMember] public int SchemaVersion { get; set; }
        [DataMember] public List<DockItem> PinnedItems { get; set; }
        [DataMember] public DockPlacement Placement { get; set; }
        [DataMember] public string MonitorDeviceName { get; set; }
        [DataMember] public bool ShowOnAllMonitors { get; set; }
        [DataMember] public bool AutoHide { get; set; }
        [DataMember] public int AutoHideDurationMs { get; set; }
        [DataMember] public bool HasAutoHideV4 { get; set; }
        [DataMember] public double IconSize { get; set; }
        [DataMember] public bool Magnification { get; set; }
        [DataMember] public double MagnificationBoost { get; set; }
        [DataMember] public double Opacity { get; set; }
        [DataMember] public bool DarkMode { get; set; }
        [DataMember] public bool ShowRunningIndicators { get; set; }
        [DataMember] public bool HasAppearanceV2 { get; set; }
        [DataMember] public string GlassMaterial { get; set; }
        [DataMember] public double CornerRadius { get; set; }
        [DataMember] public double EdgeOffset { get; set; }
        [DataMember] public double IconSpacing { get; set; }
        [DataMember] public double DockPadding { get; set; }
        [DataMember] public string DockTint { get; set; }
        [DataMember] public string CustomTintHex { get; set; }
        [DataMember] public string BorderStyle { get; set; }
        [DataMember] public string ShadowIntensity { get; set; }
        [DataMember] public bool ShowIconBackgrounds { get; set; }
        [DataMember] public string IndicatorStyle { get; set; }
        [DataMember] public string IndicatorColor { get; set; }
        [DataMember] public bool HasTaskbarV3 { get; set; }
        [DataMember] public bool HideWindowsTaskbar { get; set; }
        [DataMember] public bool ShowTopMenuBar { get; set; }
        [DataMember] public bool ShowStartAndSearchOnDock { get; set; }
        [DataMember] public bool ShowRunningAppsSection { get; set; }
        [DataMember] public bool ShowRecycleBinOnDock { get; set; }
        [DataMember] public bool StartWithWindows { get; set; }
        [DataMember] public bool HasStartOverlayV5 { get; set; }
        [DataMember] public bool UseMacDockStartMenu { get; set; }
        [DataMember] public bool DuckDockForWindowsShellOverlays { get; set; }
        [DataMember] public List<string> StartMenuFavoriteKeys { get; set; }
        [DataMember] public bool HasUpdateV6 { get; set; }
        [DataMember] public bool CheckForUpdatesOnStartup { get; set; }
        [DataMember] public string DismissedUpdateVersion { get; set; }

        public DockSettings()
        {
            SchemaVersion = 1;
            PinnedItems = new List<DockItem>();
            Placement = DockPlacement.${settings.placement};
            MonitorDeviceName = "Primary";
            ShowOnAllMonitors = ${settings.showOnAllMonitors ? 'true' : 'false'};
            AutoHide = ${settings.autoHide ? 'true' : 'false'};
            AutoHideDurationMs = ${settings.autoHideDurationMs};
            HasAutoHideV4 = true;
            IconSize = ${settings.iconSize};
            Magnification = ${settings.magnification ? 'true' : 'false'};
            MagnificationBoost = ${settings.magnificationBoost.toFixed(2)};
            Opacity = ${settings.opacity.toFixed(2)};
            DarkMode = ${settings.theme !== 'light' ? 'true' : 'false'};
            ShowRunningIndicators = ${settings.showRunningIndicators ? 'true' : 'false'};
            HasAppearanceV2 = true;
            GlassMaterial = "${settings.glassMaterial}";
            CornerRadius = ${settings.cornerRadius};
            EdgeOffset = ${settings.edgeOffset};
            IconSpacing = ${settings.iconSpacing};
            DockPadding = ${settings.dockPadding};
            DockTint = "${settings.dockTint}";
            CustomTintHex = "${settings.customTintHex}";
            BorderStyle = "${settings.borderStyle}";
            ShadowIntensity = "${settings.shadowIntensity}";
            ShowIconBackgrounds = ${settings.showIconBackgrounds ? 'true' : 'false'};
            IndicatorStyle = "${settings.indicatorStyle}";
            IndicatorColor = "${settings.indicatorColor}";
            HasTaskbarV3 = true;
            HideWindowsTaskbar = true;
            ShowTopMenuBar = true;
            ShowStartAndSearchOnDock = true;
            ShowRunningAppsSection = true;
            ShowRecycleBinOnDock = true;
            StartWithWindows = false;
            HasStartOverlayV5 = true;
            UseMacDockStartMenu = true;
            DuckDockForWindowsShellOverlays = true;
            StartMenuFavoriteKeys = new List<string>();
            HasUpdateV6 = true;
            CheckForUpdatesOnStartup = true;
            DismissedUpdateVersion = string.Empty;
        }
    }

    public static class DockItemIdentity
    {
        private static readonly HashSet<string> SupportedExtensions =
            new HashSet<string>(StringComparer.OrdinalIgnoreCase) { ".exe", ".lnk", ".appref-ms" };

        public static double Clamp(double value, double min, double max)
        {
            if (value < min) return min;
            if (value > max) return max;
            return value;
        }

        public static int ClampInt(int value, int min, int max)
        {
            if (value < min) return min;
            if (value > max) return max;
            return value;
        }

        public static bool IsSupportedExtension(string path)
        {
            if (string.IsNullOrWhiteSpace(path)) return false;
            string ext = Path.GetExtension(path.Trim().Trim('"'));
            return !string.IsNullOrEmpty(ext) && SupportedExtensions.Contains(ext);
        }

        public static string NormalizePath(string rawPath)
        {
            if (string.IsNullOrWhiteSpace(rawPath))
                return string.Empty;

            string trimmed = rawPath.Trim().Trim('"');
            string expanded = Environment.ExpandEnvironmentVariables(trimmed);
            try
            {
                string full = Path.GetFullPath(expanded);
                return full.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar)
                           .ToLowerInvariant();
            }
            catch
            {
                return expanded.Replace('/', '\\\\').TrimEnd('\\\\').ToLowerInvariant();
            }
        }

        public static string ComputeCanonicalKey(string targetPath, string arguments)
        {
            string normalizedPath = NormalizePath(targetPath);
            if (string.IsNullOrWhiteSpace(arguments))
                return normalizedPath;

            string[] parts = arguments.Trim().Split(new char[] { ' ' }, StringSplitOptions.RemoveEmptyEntries);
            string normalizedArgs = string.Join(" ", parts).ToLowerInvariant();
            return normalizedPath + "::" + normalizedArgs;
        }
    }

    public sealed class DockOrderService
    {
        public List<DockItem> Move(IList<DockItem> items, int oldIndex, int newIndex)
        {
            if (items.Count <= 1 || oldIndex < 0 || oldIndex >= items.Count)
                return Normalize(items);

            int clamped = DockItemIdentity.ClampInt(newIndex, 0, items.Count - 1);
            if (oldIndex == clamped)
                return Normalize(items);

            List<DockItem> list = new List<DockItem>(items);
            DockItem moved = list[oldIndex];
            list.RemoveAt(oldIndex);
            list.Insert(clamped, moved);
            return Normalize(list);
        }

        public List<DockItem> Remove(IList<DockItem> items, Guid id)
        {
            return Normalize(items.Where(delegate(DockItem i) { return i.Id != id; }));
        }

        public List<DockItem> Normalize(IEnumerable<DockItem> items)
        {
            List<DockItem> result = new List<DockItem>();
            int idx = 0;
            foreach (DockItem item in items)
            {
                result.Add(item.CloneWithOrder(idx));
                idx++;
            }
            return result;
        }
    }

    public sealed class DockSettingsStore
    {
        private readonly string _directory;
        private readonly string _settingsPath;
        private readonly string _backupPath;

        public DockSettingsStore()
        {
            _directory = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "MacDock");
            _settingsPath = Path.Combine(_directory, "settings.json");
            _backupPath = Path.Combine(_directory, "settings.backup.json");
        }

        public DockSettings LoadOrCreateDefault()
        {
            DockSettings loaded;
            if (TryLoadFile(_settingsPath, out loaded))
                return Sanitize(loaded);

            DockSettings backup;
            if (TryLoadFile(_backupPath, out backup))
                return Sanitize(backup);

            DockSettings defaults = CreateDefaultSettings();
            Save(defaults);
            return defaults;
        }

        public void Save(DockSettings settings)
        {
            try
            {
                Directory.CreateDirectory(_directory);
                DockSettings sanitized = Sanitize(settings);
                DataContractJsonSerializer serializer = new DataContractJsonSerializer(typeof(DockSettings));
                string tempFile = Path.Combine(_directory, "settings." + Guid.NewGuid().ToString("N") + ".tmp");

                using (FileStream fs = File.Create(tempFile))
                {
                    serializer.WriteObject(fs, sanitized);
                }

                if (File.Exists(_settingsPath))
                {
                    File.Copy(_settingsPath, _backupPath, true);
                    File.Delete(_settingsPath);
                }

                File.Move(tempFile, _settingsPath);
            }
            catch
            {
                // Voorkom crash bij tijdelijke bestandslock
            }
        }

        private static bool TryLoadFile(string path, out DockSettings settings)
        {
            settings = null;
            if (!File.Exists(path)) return false;

            try
            {
                DataContractJsonSerializer serializer = new DataContractJsonSerializer(typeof(DockSettings));
                using (FileStream fs = File.OpenRead(path))
                {
                    DockSettings parsed = serializer.ReadObject(fs) as DockSettings;
                    if (parsed == null) return false;
                    settings = parsed;
                    return true;
                }
            }
            catch
            {
                return false;
            }
        }

        private static DockSettings Sanitize(DockSettings input)
        {
            HashSet<string> seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            List<DockItem> cleanItems = new List<DockItem>();

            if (input.PinnedItems != null)
            {
                foreach (DockItem item in input.PinnedItems)
                {
                    if (item == null || string.IsNullOrWhiteSpace(item.DisplayName) || string.IsNullOrWhiteSpace(item.TargetPath))
                        continue;

                    string key = DockItemIdentity.ComputeCanonicalKey(item.TargetPath, item.Arguments);
                    if (!seen.Add(key)) continue;

                    cleanItems.Add(item.CloneWithOrder(cleanItems.Count));
                }
            }

            input.SchemaVersion = 1;
            input.IconSize = DockItemIdentity.Clamp(input.IconSize, 40, 72);
            input.Opacity = DockItemIdentity.Clamp(input.Opacity, 0.40, 0.96);
            input.MagnificationBoost = DockItemIdentity.Clamp(input.MagnificationBoost, 0.0, 0.65);
            if (!input.HasAppearanceV2)
            {
                input.HasAppearanceV2 = true;
                input.GlassMaterial = "frosted";
                input.CornerRadius = 22;
                input.EdgeOffset = 12;
                input.IconSpacing = 6;
                input.DockPadding = 10;
                input.DockTint = "auto";
                input.CustomTintHex = "#141924";
                input.BorderStyle = "subtle";
                input.ShadowIntensity = "soft";
                input.ShowIconBackgrounds = false;
                input.IndicatorStyle = "dot";
                input.IndicatorColor = "auto";
            }
            if (!input.HasTaskbarV3)
            {
                input.HasTaskbarV3 = true;
                input.HideWindowsTaskbar = true;
                input.ShowTopMenuBar = true;
                input.ShowStartAndSearchOnDock = true;
                input.ShowRunningAppsSection = true;
                input.ShowRecycleBinOnDock = true;
                input.StartWithWindows = StartupRegistryService.IsEnabled();
            }
            if (!input.HasAutoHideV4)
            {
                input.HasAutoHideV4 = true;
                input.AutoHideDurationMs = 320;
            }
            if (!input.HasStartOverlayV5)
            {
                input.HasStartOverlayV5 = true;
                input.UseMacDockStartMenu = true;
                input.DuckDockForWindowsShellOverlays = true;
            }
            if (!input.HasUpdateV6)
            {
                input.HasUpdateV6 = true;
                input.CheckForUpdatesOnStartup = true;
                input.DismissedUpdateVersion = string.Empty;
            }
            if (input.DismissedUpdateVersion == null)
            {
                input.DismissedUpdateVersion = string.Empty;
            }
            List<string> cleanFavs = new List<string>();
            HashSet<string> seenFavs = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            if (input.StartMenuFavoriteKeys != null)
            {
                foreach (string favKey in input.StartMenuFavoriteKeys)
                {
                    if (!string.IsNullOrWhiteSpace(favKey) && seenFavs.Add(favKey.Trim()))
                    {
                        cleanFavs.Add(favKey.Trim());
                    }
                }
            }
            input.StartMenuFavoriteKeys = cleanFavs;
            input.AutoHideDurationMs = DockItemIdentity.ClampInt(input.AutoHideDurationMs, 120, 700);
            input.CornerRadius = DockItemIdentity.Clamp(input.CornerRadius, 0, 32);
            input.EdgeOffset = DockItemIdentity.Clamp(input.EdgeOffset, 0, 32);
            input.IconSpacing = DockItemIdentity.Clamp(input.IconSpacing, 2, 18);
            input.DockPadding = DockItemIdentity.Clamp(input.DockPadding, 4, 18);
            if (string.IsNullOrWhiteSpace(input.GlassMaterial)) input.GlassMaterial = "frosted";
            if (string.IsNullOrWhiteSpace(input.DockTint)) input.DockTint = "auto";
            if (string.IsNullOrWhiteSpace(input.CustomTintHex)) input.CustomTintHex = "#141924";
            if (string.IsNullOrWhiteSpace(input.BorderStyle)) input.BorderStyle = "subtle";
            if (string.IsNullOrWhiteSpace(input.ShadowIntensity)) input.ShadowIntensity = "soft";
            if (string.IsNullOrWhiteSpace(input.IndicatorStyle)) input.IndicatorStyle = "dot";
            if (string.IsNullOrWhiteSpace(input.IndicatorColor)) input.IndicatorColor = "auto";
            if (string.IsNullOrWhiteSpace(input.MonitorDeviceName))
                input.MonitorDeviceName = "Primary";
            input.PinnedItems = cleanItems;
            return input;
        }

        public static DockSettings CreateDefaultSettings()
        {
            List<DockItem> candidates = new List<DockItem>();
${seededPinsNativeCSharp}

            List<DockItem> existing = new List<DockItem>();
            foreach (DockItem item in candidates)
            {
                string expanded = Environment.ExpandEnvironmentVariables(item.TargetPath);
                if (File.Exists(expanded))
                {
                    existing.Add(item.CloneWithOrder(existing.Count));
                }
            }

            if (existing.Count == 0)
            {
                existing.Add(new DockItem(Guid.NewGuid(), "Verkenner", @"C:\\Windows\\explorer.exe", @"C:\\Windows\\explorer.exe", null, null, DockItemKind.Win32Exe, 0));
                existing.Add(new DockItem(Guid.NewGuid(), "Kladblok", @"C:\\Windows\\System32\\notepad.exe", @"C:\\Windows\\System32\\notepad.exe", null, null, DockItemKind.Win32Exe, 1));
                existing.Add(new DockItem(Guid.NewGuid(), "Rekenmachine", @"C:\\Windows\\System32\\calc.exe", @"C:\\Windows\\System32\\calc.exe", null, null, DockItemKind.Win32Exe, 2));
            }

            DockSettings result = new DockSettings();
            result.PinnedItems = existing;
            return result;
        }
    }

    public sealed class ResolvedShortcut
    {
        public string TargetPath { get; private set; }
        public string Arguments { get; private set; }
        public string WorkingDirectory { get; private set; }

        public ResolvedShortcut(string targetPath, string arguments, string workingDirectory)
        {
            TargetPath = targetPath;
            Arguments = arguments;
            WorkingDirectory = workingDirectory;
        }
    }

    public sealed class ShortcutResolver
    {
        public ResolvedShortcut Resolve(string shortcutPath)
        {
            if (!File.Exists(shortcutPath))
                return null;

            IShellLinkW link = (IShellLinkW)new ShellLinkCoClass();
            try
            {
                IPersistFile persistFile = (IPersistFile)link;
                persistFile.Load(shortcutPath, 0);

                StringBuilder target = new StringBuilder(260);
                link.GetPath(target, target.Capacity, IntPtr.Zero, 0);

                StringBuilder args = new StringBuilder(1024);
                link.GetArguments(args, args.Capacity);

                StringBuilder workDir = new StringBuilder(260);
                link.GetWorkingDirectory(workDir, workDir.Capacity);

                string resolved = target.ToString();
                if (string.IsNullOrWhiteSpace(resolved))
                    return null;

                return new ResolvedShortcut(
                    resolved,
                    string.IsNullOrWhiteSpace(args.ToString()) ? null : args.ToString(),
                    string.IsNullOrWhiteSpace(workDir.ToString()) ? null : workDir.ToString());
            }
            catch
            {
                return null;
            }
            finally
            {
                Marshal.FinalReleaseComObject(link);
            }
        }

        [ComImport, Guid("00021401-0000-0000-C000-000000000046")]
        private class ShellLinkCoClass { }

        [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown),
         Guid("000214F9-0000-0000-C000-000000000046")]
        private interface IShellLinkW
        {
            void GetPath([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszFile, int cchMaxPath, IntPtr pfd, uint fFlags);
            void GetIDList(out IntPtr ppidl);
            void SetIDList(IntPtr pidl);
            void GetDescription([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszName, int cchMaxName);
            void SetDescription([MarshalAs(UnmanagedType.LPWStr)] string pszName);
            void GetWorkingDirectory([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszDir, int cchMaxPath);
            void SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)] string pszDir);
            void GetArguments([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszArgs, int cchMaxPath);
            void SetArguments([MarshalAs(UnmanagedType.LPWStr)] string pszArgs);
            void GetHotkey(out short pwHotkey);
            void SetHotkey(short wHotkey);
            void GetShowCmd(out int piShowCmd);
            void SetShowCmd(int iShowCmd);
            void GetIconLocation([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszIconPath, int cchIconPath, out int piIcon);
        }

        [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown),
         Guid("0000010b-0000-0000-C000-000000000046")]
        private interface IPersistFile
        {
            void GetClassID(out Guid pClassID);
            void IsDirty();
            void Load([MarshalAs(UnmanagedType.LPWStr)] string pszFileName, uint dwMode);
        }
    }

    public sealed class IconExtractor
    {
        private readonly ConcurrentDictionary<string, ImageSource> _cache =
            new ConcurrentDictionary<string, ImageSource>(StringComparer.OrdinalIgnoreCase);

        public ImageSource GetIconForFile(string filePath)
        {
            if (string.IsNullOrWhiteSpace(filePath))
                return null;

            string expanded = Environment.ExpandEnvironmentVariables(filePath);
            return _cache.GetOrAdd(expanded, ExtractCore);
        }

        private static ImageSource ExtractCore(string path)
        {
            if (!File.Exists(path))
                return null;

            try
            {
                using (Drawing.Icon icon = Drawing.Icon.ExtractAssociatedIcon(path))
                {
                    if (icon == null) return null;

                    BitmapSource source = Imaging.CreateBitmapSourceFromHIcon(
                        icon.Handle,
                        Int32Rect.Empty,
                        BitmapSizeOptions.FromEmptyOptions());
                    source.Freeze();
                    return source;
                }
            }
            catch
            {
                return null;
            }
        }
    }

    public sealed class ShellLauncher
    {
        public bool TryLaunch(DockItem item, out string error)
        {
            error = null;
            string launchTarget = (!string.IsNullOrWhiteSpace(item.SourcePath) && File.Exists(item.SourcePath))
                ? item.SourcePath
                : Environment.ExpandEnvironmentVariables(item.TargetPath);

            if (!File.Exists(launchTarget) && !launchTarget.StartsWith("shell:", StringComparison.OrdinalIgnoreCase))
            {
                error = "Bestand niet gevonden: " + launchTarget;
                return false;
            }

            try
            {
                ProcessStartInfo psi = new ProcessStartInfo();
                psi.FileName = launchTarget;
                psi.UseShellExecute = true;

                if (!string.IsNullOrWhiteSpace(item.Arguments) &&
                    !launchTarget.EndsWith(".lnk", StringComparison.OrdinalIgnoreCase))
                {
                    psi.Arguments = item.Arguments;
                }

                if (!string.IsNullOrWhiteSpace(item.WorkingDirectory) && Directory.Exists(item.WorkingDirectory))
                {
                    psi.WorkingDirectory = item.WorkingDirectory;
                }

                Process.Start(psi);
                return true;
            }
            catch (Exception ex)
            {
                error = ex.Message;
                return false;
            }
        }
    }

    public static class TaskbarController
    {
        private const int SW_HIDE = 0;
        private const int SW_SHOW = 5;

        public static void SetTaskbarHidden(bool hide)
        {
            int cmd = hide ? SW_HIDE : SW_SHOW;
            try
            {
                IntPtr primary = FindWindow("Shell_TrayWnd", null);
                if (primary != IntPtr.Zero)
                {
                    ShowWindow(primary, cmd);
                }

                IntPtr secondary = IntPtr.Zero;
                for (int guard = 0; guard < 16; guard++)
                {
                    secondary = FindWindowEx(IntPtr.Zero, secondary, "Shell_SecondaryTrayWnd", null);
                    if (secondary == IntPtr.Zero) break;
                    ShowWindow(secondary, cmd);
                }
            }
            catch
            {
                // Voorkom foutmelding als Shell nog opstart
            }
        }

        public static void RestoreAllTaskbarsSafe()
        {
            SetTaskbarHidden(false);
        }

        [DllImport("user32.dll", CharSet = CharSet.Auto)]
        private static extern IntPtr FindWindow(string lpClassName, string lpWindowName);

        [DllImport("user32.dll", CharSet = CharSet.Auto)]
        private static extern IntPtr FindWindowEx(IntPtr hwndParent, IntPtr hwndChildAfter, string lpszClass, string lpszWindow);

        [DllImport("user32.dll")]
        private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
    }

    public sealed class TaskbarHotkeyListener : IDisposable
    {
        private const int WM_HOTKEY = 0x0312;
        private const int HOTKEY_ID_RESTORE = 0x4D44;
        private const int HOTKEY_ID_SPOTLIGHT = 0x4D45;
        private const uint MOD_ALT = 0x0001;
        private const uint MOD_CONTROL = 0x0002;
        private const uint MOD_SHIFT = 0x0004;
        private const uint MOD_NOREPEAT = 0x4000;
        private const uint VK_R = 0x52;
        private const uint VK_SPACE = 0x20;
        private const int WS_EX_TOOLWINDOW = 0x00000080;

        private readonly Action _onRestoreHotkey;
        private readonly Action _onSpotlightHotkey;
        private readonly Action _onActivateExistingInstance;
        private readonly uint _activateExistingMsg;
        private HwndSource _source;
        private bool _registeredRestore;
        private bool _registeredSpotlight;

        public TaskbarHotkeyListener(
            Action onRestoreHotkey,
            Action onSpotlightHotkey,
            Action onActivateExistingInstance)
        {
            _onRestoreHotkey = onRestoreHotkey;
            _onSpotlightHotkey = onSpotlightHotkey;
            _onActivateExistingInstance = onActivateExistingInstance;
            _activateExistingMsg = RegisterWindowMessage(AppMetadata.ActivateMessageName);
            try
            {
                // Onzichtbaar top-level toolvenster ontvangt zowel WM_HOTKEY als HWND_BROADCAST single-instance signalen
                HwndSourceParameters p = new HwndSourceParameters("MacDockHotkeySink");
                p.ParentWindow = IntPtr.Zero;
                p.WindowStyle = 0;
                p.ExtendedWindowStyle = WS_EX_TOOLWINDOW;
                p.Width = 0;
                p.Height = 0;
                _source = new HwndSource(p);
                _source.AddHook(WndProc);
                _registeredRestore = RegisterHotKey(_source.Handle, HOTKEY_ID_RESTORE, MOD_CONTROL | MOD_SHIFT | MOD_NOREPEAT, VK_R);
                _registeredSpotlight = RegisterHotKey(_source.Handle, HOTKEY_ID_SPOTLIGHT, MOD_ALT | MOD_NOREPEAT, VK_SPACE);
            }
            catch
            {
                _registeredRestore = false;
                _registeredSpotlight = false;
            }
        }

        private IntPtr WndProc(IntPtr hwnd, int msg, IntPtr wParam, IntPtr lParam, ref bool handled)
        {
            if (msg == WM_HOTKEY)
            {
                int id = wParam.ToInt32();
                if (id == HOTKEY_ID_RESTORE)
                {
                    handled = true;
                    if (_onRestoreHotkey != null) _onRestoreHotkey();
                }
                else if (id == HOTKEY_ID_SPOTLIGHT)
                {
                    handled = true;
                    if (_onSpotlightHotkey != null) _onSpotlightHotkey();
                }
            }
            else if (_activateExistingMsg != 0 && (uint)msg == _activateExistingMsg)
            {
                handled = true;
                if (_onActivateExistingInstance != null) _onActivateExistingInstance();
            }
            return IntPtr.Zero;
        }

        public void Dispose()
        {
            try
            {
                if (_source != null)
                {
                    if (_registeredRestore)
                    {
                        UnregisterHotKey(_source.Handle, HOTKEY_ID_RESTORE);
                        _registeredRestore = false;
                    }
                    if (_registeredSpotlight)
                    {
                        UnregisterHotKey(_source.Handle, HOTKEY_ID_SPOTLIGHT);
                        _registeredSpotlight = false;
                    }
                    _source.RemoveHook(WndProc);
                    _source.Dispose();
                    _source = null;
                }
            }
            catch
            {
                // veilig afsluiten
            }
        }

        [DllImport("user32.dll")]
        private static extern bool RegisterHotKey(IntPtr hWnd, int id, uint fsModifiers, uint vk);

        [DllImport("user32.dll")]
        private static extern bool UnregisterHotKey(IntPtr hWnd, int id);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern uint RegisterWindowMessage(string lpString);
    }

    public static class ShellInputHelper
    {
        private const byte VK_LWIN = 0x5B;
        private const byte VK_A = 0x41;
        private const byte VK_D = 0x44;
        private const byte VK_N = 0x4E;
        private const byte VK_S = 0x53;
        private const uint KEYEVENTF_KEYUP = 0x0002;

        public static void OpenStartMenu()
        {
            try
            {
                keybd_event(VK_LWIN, 0, 0, UIntPtr.Zero);
                keybd_event(VK_LWIN, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
            }
            catch { }
        }

        public static void OpenWindowsSearch()
        {
            SendWinCombo(VK_S);
        }

        public static void OpenQuickSettings()
        {
            SendWinCombo(VK_A);
        }

        public static void OpenNotificationCenter()
        {
            SendWinCombo(VK_N);
        }

        public static void ShowDesktop()
        {
            SendWinCombo(VK_D);
        }

        public static void LockWorkstation()
        {
            try
            {
                LockWorkStation();
            }
            catch { }
        }

        public static void SleepComputer()
        {
            try
            {
                SetSuspendState(false, false, false);
            }
            catch { }
        }

        public static void HibernateComputer()
        {
            try
            {
                if (!SetSuspendState(true, false, false))
                {
                    ProcessStartInfo psi = new ProcessStartInfo("shutdown.exe", "/h");
                    psi.UseShellExecute = false;
                    psi.CreateNoWindow = true;
                    Process.Start(psi);
                }
            }
            catch { }
        }

        public static void RestartComputer()
        {
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo("shutdown.exe", "/r /t 0");
                psi.UseShellExecute = false;
                psi.CreateNoWindow = true;
                Process.Start(psi);
            }
            catch { }
        }

        public static void ShutdownComputer()
        {
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo("shutdown.exe", "/s /t 0");
                psi.UseShellExecute = false;
                psi.CreateNoWindow = true;
                Process.Start(psi);
            }
            catch { }
        }

        private static void SendWinCombo(byte key)
        {
            try
            {
                keybd_event(VK_LWIN, 0, 0, UIntPtr.Zero);
                keybd_event(key, 0, 0, UIntPtr.Zero);
                keybd_event(key, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
                keybd_event(VK_LWIN, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
            }
            catch { }
        }

        [DllImport("user32.dll")]
        private static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool LockWorkStation();

        [DllImport("powrprof.dll", SetLastError = true)]
        [return: MarshalAs(UnmanagedType.U1)]
        private static extern bool SetSuspendState(
            [MarshalAs(UnmanagedType.U1)] bool hibernate,
            [MarshalAs(UnmanagedType.U1)] bool forceCritical,
            [MarshalAs(UnmanagedType.U1)] bool disableWakeEvent);
    }

    public static class WindowsShellOverlayDetector
    {
        private const int DWMWA_CLOAKED = 14;
        private const uint PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;

        private static readonly HashSet<string> ShellOverlayProcesses = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "StartMenuExperienceHost",
            "SearchHost",
            "SearchApp",
            "SearchUI",
            "ShellExperienceHost",
            "ShellHost"
        };

        private static readonly HashSet<string> IgnoredDesktopClasses = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "Shell_TrayWnd",
            "Shell_SecondaryTrayWnd",
            "Progman",
            "WorkerW"
        };

        public static bool IsWindowsShellOverlayActive()
        {
            try
            {
                IntPtr fg = GetForegroundWindow();
                if (fg == IntPtr.Zero || !IsWindowVisible(fg))
                    return false;

                int cloaked = 0;
                try
                {
                    int hr = DwmGetWindowAttribute(fg, DWMWA_CLOAKED, out cloaked, Marshal.SizeOf(typeof(int)));
                    if (hr == 0 && cloaked != 0)
                        return false;
                }
                catch { }

                StringBuilder clsBuf = new StringBuilder(128);
                GetClassName(fg, clsBuf, clsBuf.Capacity);
                string className = clsBuf.ToString();
                if (IgnoredDesktopClasses.Contains(className))
                    return false;

                RECT rect;
                if (!GetWindowRect(fg, out rect))
                    return false;
                if ((rect.Right - rect.Left) < 40 || (rect.Bottom - rect.Top) < 40)
                    return false;

                uint pid;
                GetWindowThreadProcessId(fg, out pid);
                if (pid == 0)
                    return false;

                string procName = TryGetProcessNameSafe(pid);
                if (string.IsNullOrWhiteSpace(procName))
                    return false;

                if (ShellOverlayProcesses.Contains(procName))
                    return true;

                if (string.Equals(procName, "explorer", StringComparison.OrdinalIgnoreCase))
                {
                    if (string.Equals(className, "Xaml_WindowedPopupClass", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(className, "TopLevelWindowForOverflowXamlIsland", StringComparison.OrdinalIgnoreCase) ||
                        string.Equals(className, "ControlCenterWindow", StringComparison.OrdinalIgnoreCase))
                    {
                        return true;
                    }
                }

                return false;
            }
            catch
            {
                return false;
            }
        }

        private static string TryGetProcessNameSafe(uint pid)
        {
            IntPtr hProc = IntPtr.Zero;
            try
            {
                hProc = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid);
                if (hProc != IntPtr.Zero)
                {
                    StringBuilder pathBuf = new StringBuilder(1024);
                    uint size = (uint)pathBuf.Capacity;
                    if (QueryFullProcessImageName(hProc, 0, pathBuf, ref size) && size > 0)
                    {
                        return Path.GetFileNameWithoutExtension(pathBuf.ToString());
                    }
                }
            }
            catch { }
            finally
            {
                if (hProc != IntPtr.Zero)
                {
                    CloseHandle(hProc);
                }
            }

            try
            {
                using (Process proc = Process.GetProcessById((int)pid))
                {
                    return proc.ProcessName ?? string.Empty;
                }
            }
            catch
            {
                return string.Empty;
            }
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct RECT { public int Left; public int Top; public int Right; public int Bottom; }

        [DllImport("user32.dll")]
        private static extern IntPtr GetForegroundWindow();

        [DllImport("user32.dll")]
        private static extern bool IsWindowVisible(IntPtr hWnd);

        [DllImport("user32.dll", CharSet = CharSet.Auto)]
        private static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);

        [DllImport("user32.dll")]
        private static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

        [DllImport("user32.dll")]
        private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

        [DllImport("dwmapi.dll")]
        private static extern int DwmGetWindowAttribute(IntPtr hwnd, int dwAttribute, out int pvAttribute, int cbAttribute);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern IntPtr OpenProcess(uint dwDesiredAccess, bool bInheritHandle, uint dwProcessId);

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern bool QueryFullProcessImageName(IntPtr hProcess, uint dwFlags, StringBuilder lpExeName, ref uint lpdwSize);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool CloseHandle(IntPtr hObject);
    }

    public sealed class RecycleBinStatus
    {
        public long ItemCount { get; private set; }
        public long TotalBytes { get; private set; }
        public bool IsEmpty { get { return ItemCount <= 0; } }

        public RecycleBinStatus(long itemCount, long totalBytes)
        {
            ItemCount = itemCount;
            TotalBytes = totalBytes;
        }
    }

    public static class RecycleBinService
    {
        public static RecycleBinStatus GetStatus()
        {
            try
            {
                SHQUERYRBINFO info = new SHQUERYRBINFO();
                info.cbSize = Marshal.SizeOf(typeof(SHQUERYRBINFO));
                int hr = SHQueryRecycleBinW(null, ref info);
                if (hr == 0)
                {
                    return new RecycleBinStatus(info.i64NumItems, info.i64Size);
                }
            }
            catch
            {
                // Fallback naar leeg
            }
            return new RecycleBinStatus(0, 0);
        }

        public static void OpenRecycleBin()
        {
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo();
                psi.FileName = "explorer.exe";
                psi.Arguments = "shell:RecycleBinFolder";
                psi.UseShellExecute = true;
                Process.Start(psi);
            }
            catch { }
        }

        public static void EmptyRecycleBin(IntPtr ownerHwnd)
        {
            try
            {
                SHEmptyRecycleBinW(ownerHwnd, null, 0);
            }
            catch { }
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct SHQUERYRBINFO
        {
            public int cbSize;
            public long i64Size;
            public long i64NumItems;
        }

        [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
        private static extern int SHQueryRecycleBinW(string pszRootPath, ref SHQUERYRBINFO pSHQueryRBInfo);

        [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
        private static extern uint SHEmptyRecycleBinW(IntPtr hwnd, string pszRootPath, uint dwFlags);
    }

    public static class StartupRegistryService
    {
        private const string RunSubKey = @"Software\\Microsoft\\Windows\\CurrentVersion\\Run";
        private const string ValueName = "MacDock";

        public static bool IsEnabled()
        {
            try
            {
                using (RegistryKey key = Registry.CurrentUser.OpenSubKey(RunSubKey, false))
                {
                    if (key == null) return false;
                    object val = key.GetValue(ValueName);
                    return val != null && !string.IsNullOrWhiteSpace(val.ToString());
                }
            }
            catch
            {
                return false;
            }
        }

        public static bool SetEnabled(bool enable)
        {
            try
            {
                using (RegistryKey key = enable
                    ? Registry.CurrentUser.CreateSubKey(RunSubKey)
                    : Registry.CurrentUser.OpenSubKey(RunSubKey, true))
                {
                    if (key == null) return false;
                    if (enable)
                    {
                        string exePath = Process.GetCurrentProcess().MainModule != null
                            ? Process.GetCurrentProcess().MainModule.FileName
                            : null;
                        if (string.IsNullOrWhiteSpace(exePath)) return false;
                        key.SetValue(ValueName, '"' + exePath + '"');
                    }
                    else
                    {
                        key.DeleteValue(ValueName, false);
                    }
                    return true;
                }
            }
            catch
            {
                return false;
            }
        }
    }

    public sealed class RunningWindowInfo
    {
        public IntPtr Hwnd { get; private set; }
        public int ProcessId { get; private set; }
        public string ExecutablePath { get; private set; }
        public string NormalizedPath { get; private set; }
        public string WindowTitle { get; private set; }
        public string AppName { get; private set; }
        public bool IsMinimized { get; private set; }
        public bool IsForeground { get; private set; }
        public bool IsUwpFrame { get; private set; }

        public RunningWindowInfo(
            IntPtr hwnd,
            int processId,
            string executablePath,
            string normalizedPath,
            string windowTitle,
            string appName,
            bool isMinimized,
            bool isForeground,
            bool isUwpFrame)
        {
            Hwnd = hwnd;
            ProcessId = processId;
            ExecutablePath = executablePath;
            NormalizedPath = normalizedPath;
            WindowTitle = windowTitle;
            AppName = appName;
            IsMinimized = isMinimized;
            IsForeground = isForeground;
            IsUwpFrame = isUwpFrame;
        }
    }

    public sealed class RunningApplicationService
    {
        private const int SW_MINIMIZE = 6;
        private const int SW_RESTORE = 9;
        private const int GW_OWNER = 4;
        private const int GWL_EXSTYLE = -20;
        private const int WS_EX_TOOLWINDOW = 0x00000080;
        private const int DWMWA_CLOAKED = 14;
        private const uint WM_CLOSE = 0x0010;
        private const uint PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;

        private static readonly HashSet<string> IgnoredProcessNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "shellexperiencehost",
            "searchhost",
            "searchapp",
            "startmenuexperiencehost",
            "textinputhost",
            "lockapp",
            "systemsettingsbroker",
            "widgets",
            "widgetservice",
            "macdock"
        };

        private static readonly HashSet<string> IgnoredTitles = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "Program Manager",
            "Windows Input Experience",
            "Microsoft Text Input Application",
            "Settings",
            "MacDock",
            "MacDock Instellingen",
            "MacDock Startmenu",
            "MacDock Spotlight",
            "MacDock TopBar"
        };

        public List<RunningWindowInfo> GetOpenWindows()
        {
            List<RunningWindowInfo> results = new List<RunningWindowInfo>();
            int myPid = Process.GetCurrentProcess().Id;
            IntPtr fgHwnd = GetForegroundWindow();

            EnumWindows(delegate(IntPtr hwnd, IntPtr lParam)
            {
                if (!IsWindowVisible(hwnd)) return true;
                if (GetWindow(hwnd, GW_OWNER) != IntPtr.Zero) return true;

                int exStyle = GetWindowLong(hwnd, GWL_EXSTYLE);
                if ((exStyle & WS_EX_TOOLWINDOW) != 0) return true;

                int cloaked = 0;
                try
                {
                    int hr = DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED, out cloaked, Marshal.SizeOf(typeof(int)));
                    if (hr == 0 && cloaked != 0) return true;
                }
                catch { }

                int textLen = GetWindowTextLength(hwnd);
                if (textLen <= 0) return true;

                StringBuilder titleBuf = new StringBuilder(textLen + 2);
                GetWindowText(hwnd, titleBuf, titleBuf.Capacity);
                string title = titleBuf.ToString().Trim();
                if (string.IsNullOrWhiteSpace(title) || IgnoredTitles.Contains(title)) return true;

                uint pid;
                GetWindowThreadProcessId(hwnd, out pid);
                if (pid == 0 || (int)pid == myPid) return true;

                string exePath = TryGetProcessExecutablePath((int)pid);
                string procName = string.Empty;
                if (!string.IsNullOrWhiteSpace(exePath))
                {
                    procName = Path.GetFileNameWithoutExtension(exePath);
                }
                else
                {
                    try
                    {
                        using (Process p = Process.GetProcessById((int)pid))
                        {
                            procName = p.ProcessName ?? string.Empty;
                        }
                    }
                    catch { }
                }

                if (!string.IsNullOrWhiteSpace(procName) && IgnoredProcessNames.Contains(procName))
                    return true;

                bool isUwpFrame = string.Equals(procName, "ApplicationFrameHost", StringComparison.OrdinalIgnoreCase);
                string normalized = string.IsNullOrWhiteSpace(exePath)
                    ? ("pid:" + pid.ToString())
                    : DockItemIdentity.NormalizePath(exePath);
                string appName = DeriveFriendlyAppName(title, procName, isUwpFrame);

                results.Add(new RunningWindowInfo(
                    hwnd,
                    (int)pid,
                    exePath ?? string.Empty,
                    normalized,
                    title,
                    appName,
                    IsIconic(hwnd),
                    hwnd == fgHwnd,
                    isUwpFrame));

                return true;
            }, IntPtr.Zero);

            return results;
        }

        public string GetForegroundAppName()
        {
            try
            {
                IntPtr fg = GetForegroundWindow();
                if (fg == IntPtr.Zero) return "Bureaublad";

                uint pid;
                GetWindowThreadProcessId(fg, out pid);
                if (pid == 0 || (int)pid == Process.GetCurrentProcess().Id)
                    return null; // Behoud vorige actieve app-naam wanneer gebruiker op bovenbalk/Dock klikt

                int len = GetWindowTextLength(fg);
                string title = string.Empty;
                if (len > 0)
                {
                    StringBuilder sb = new StringBuilder(len + 2);
                    GetWindowText(fg, sb, sb.Capacity);
                    title = sb.ToString().Trim();
                }

                string exePath = TryGetProcessExecutablePath((int)pid);
                string procName = !string.IsNullOrWhiteSpace(exePath) ? Path.GetFileNameWithoutExtension(exePath) : string.Empty;

                if (string.Equals(procName, "explorer", StringComparison.OrdinalIgnoreCase) &&
                    (string.IsNullOrWhiteSpace(title) || string.Equals(title, "Program Manager", StringComparison.OrdinalIgnoreCase)))
                {
                    return "Bureaublad";
                }

                bool isUwp = string.Equals(procName, "ApplicationFrameHost", StringComparison.OrdinalIgnoreCase);
                string friendly = DeriveFriendlyAppName(title, procName, isUwp);
                return string.IsNullOrWhiteSpace(friendly) ? "Bureaublad" : friendly;
            }
            catch
            {
                return "Bureaublad";
            }
        }

        public HashSet<string> GetRunningExecutablePaths()
        {
            HashSet<string> running = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            List<RunningWindowInfo> wins = GetOpenWindows();
            foreach (RunningWindowInfo w in wins)
            {
                if (!string.IsNullOrWhiteSpace(w.NormalizedPath))
                {
                    running.Add(w.NormalizedPath);
                }
            }
            return running;
        }

        public void FocusWindow(IntPtr hwnd)
        {
            if (hwnd == IntPtr.Zero) return;
            try
            {
                if (IsIconic(hwnd))
                {
                    ShowWindow(hwnd, SW_RESTORE);
                }
                SetForegroundWindow(hwnd);
            }
            catch { }
        }

        public void ActivateOrToggleWindow(IntPtr hwnd)
        {
            if (hwnd == IntPtr.Zero) return;
            try
            {
                IntPtr fg = GetForegroundWindow();
                if (fg == hwnd && !IsIconic(hwnd))
                {
                    ShowWindow(hwnd, SW_MINIMIZE);
                    return;
                }

                if (IsIconic(hwnd))
                {
                    ShowWindow(hwnd, SW_RESTORE);
                }
                SetForegroundWindow(hwnd);
            }
            catch { }
        }

        public bool TryActivateOrToggleByPath(string targetPath)
        {
            string normalizedTarget = DockItemIdentity.NormalizePath(targetPath);
            if (string.IsNullOrWhiteSpace(normalizedTarget)) return false;

            List<RunningWindowInfo> wins = GetOpenWindows();
            foreach (RunningWindowInfo w in wins)
            {
                if (string.Equals(w.NormalizedPath, normalizedTarget, StringComparison.OrdinalIgnoreCase))
                {
                    ActivateOrToggleWindow(w.Hwnd);
                    return true;
                }
            }
            return false;
        }

        private static readonly HashSet<string> ProtectedSystemProcessNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "explorer",
            "dwm",
            "csrss",
            "winlogon",
            "wininit",
            "smss",
            "services",
            "lsass",
            "svchost",
            "sihost",
            "ctfmon",
            "taskhostw",
            "shellexperiencehost",
            "startmenuexperiencehost",
            "searchhost",
            "searchapp",
            "textinputhost",
            "lockapp",
            "runtimebroker",
            "applicationframehost",
            "taskmgr",
            "system",
            "registry",
            "idle",
            "macdock",
            "macdock-rust"
        };

        public static bool IsProtectedSystemProcess(string exeOrStem)
        {
            if (string.IsNullOrWhiteSpace(exeOrStem)) return true;
            try
            {
                string trimmed = exeOrStem.Trim();
                string stem = Path.GetFileNameWithoutExtension(trimmed);
                if (string.IsNullOrWhiteSpace(stem)) stem = trimmed;
                return ProtectedSystemProcessNames.Contains(stem);
            }
            catch
            {
                return true;
            }
        }

        public bool IsAppRunning(string targetPath)
        {
            string normalizedTarget = DockItemIdentity.NormalizePath(targetPath);
            if (string.IsNullOrWhiteSpace(normalizedTarget)) return false;
            string targetStem = string.Empty;
            try { targetStem = Path.GetFileNameWithoutExtension(targetPath ?? string.Empty); } catch { }

            List<RunningWindowInfo> wins = GetOpenWindows();
            foreach (RunningWindowInfo w in wins)
            {
                if (string.Equals(w.NormalizedPath, normalizedTarget, StringComparison.OrdinalIgnoreCase))
                {
                    return true;
                }
                if (!string.IsNullOrWhiteSpace(targetStem) && !string.IsNullOrWhiteSpace(w.ExecutablePath))
                {
                    string winStem = string.Empty;
                    try { winStem = Path.GetFileNameWithoutExtension(w.ExecutablePath); } catch { }
                    if (string.Equals(winStem, targetStem, StringComparison.OrdinalIgnoreCase))
                    {
                        return true;
                    }
                }
            }
            return false;
        }

        public void CloseWindow(IntPtr hwnd)
        {
            if (hwnd == IntPtr.Zero) return;
            try
            {
                PostMessage(hwnd, WM_CLOSE, IntPtr.Zero, IntPtr.Zero);
            }
            catch { }
        }

        public int CloseAppGracefully(string targetPath, IntPtr fallbackHwnd)
        {
            string normalizedTarget = DockItemIdentity.NormalizePath(targetPath);
            string targetStem = string.Empty;
            try { targetStem = Path.GetFileNameWithoutExtension(targetPath ?? string.Empty); } catch { }

            int closed = 0;
            HashSet<long> posted = new HashSet<long>();
            List<RunningWindowInfo> wins = GetOpenWindows();
            foreach (RunningWindowInfo w in wins)
            {
                bool matches = !string.IsNullOrWhiteSpace(normalizedTarget) &&
                    string.Equals(w.NormalizedPath, normalizedTarget, StringComparison.OrdinalIgnoreCase);
                if (!matches && !string.IsNullOrWhiteSpace(targetStem) && !string.IsNullOrWhiteSpace(w.ExecutablePath))
                {
                    string winStem = string.Empty;
                    try { winStem = Path.GetFileNameWithoutExtension(w.ExecutablePath); } catch { }
                    matches = string.Equals(winStem, targetStem, StringComparison.OrdinalIgnoreCase);
                }
                if (matches && w.Hwnd != IntPtr.Zero && posted.Add(w.Hwnd.ToInt64()))
                {
                    CloseWindow(w.Hwnd);
                    closed++;
                }
            }

            if (closed == 0 && fallbackHwnd != IntPtr.Zero)
            {
                CloseWindow(fallbackHwnd);
                closed = 1;
            }
            return closed;
        }

        public int ForceQuitApp(string targetPath, int fallbackPid)
        {
            if (!string.IsNullOrWhiteSpace(targetPath) && IsProtectedSystemProcess(targetPath))
            {
                return 0;
            }

            string normalizedTarget = DockItemIdentity.NormalizePath(targetPath);
            string targetStem = string.Empty;
            try { targetStem = Path.GetFileNameWithoutExtension(targetPath ?? string.Empty); } catch { }

            int currentPid = Process.GetCurrentProcess().Id;
            HashSet<int> pidsToKill = new HashSet<int>();

            List<RunningWindowInfo> wins = GetOpenWindows();
            foreach (RunningWindowInfo w in wins)
            {
                if (w.IsUwpFrame) continue;
                bool matches = !string.IsNullOrWhiteSpace(normalizedTarget) &&
                    string.Equals(w.NormalizedPath, normalizedTarget, StringComparison.OrdinalIgnoreCase);
                if (!matches && !string.IsNullOrWhiteSpace(targetStem) && !string.IsNullOrWhiteSpace(w.ExecutablePath))
                {
                    string winStem = string.Empty;
                    try { winStem = Path.GetFileNameWithoutExtension(w.ExecutablePath); } catch { }
                    matches = string.Equals(winStem, targetStem, StringComparison.OrdinalIgnoreCase);
                }
                if (matches && w.ProcessId > 4 && w.ProcessId != currentPid)
                {
                    pidsToKill.Add(w.ProcessId);
                }
            }

            if (pidsToKill.Count == 0 && fallbackPid > 4 && fallbackPid != currentPid)
            {
                pidsToKill.Add(fallbackPid);
            }

            int killed = 0;
            foreach (int pid in pidsToKill)
            {
                try
                {
                    using (Process proc = Process.GetProcessById(pid))
                    {
                        string procName = proc.ProcessName ?? string.Empty;
                        if (IsProtectedSystemProcess(procName)) continue;
                        string procExe = TryGetProcessExecutablePath(pid);
                        if (!string.IsNullOrWhiteSpace(procExe) && IsProtectedSystemProcess(procExe)) continue;
                        proc.Kill();
                        killed++;
                    }
                }
                catch { }
            }
            return killed;
        }

        private static string DeriveFriendlyAppName(string title, string procName, bool isUwpFrame)
        {
            if (isUwpFrame && !string.IsNullOrWhiteSpace(title))
            {
                return title;
            }

            if (!string.IsNullOrWhiteSpace(procName))
            {
                string low = procName.ToLowerInvariant();
                if (low == "explorer") return "Verkenner";
                if (low == "msedge") return "Microsoft Edge";
                if (low == "chrome") return "Google Chrome";
                if (low == "firefox") return "Firefox";
                if (low == "code") return "VS Code";
                if (low == "notepad") return "Kladblok";
                if (low == "windowsterminal") return "Windows Terminal";
                if (low == "taskmgr") return "Taakbeheer";
                if (low == "spotify") return "Spotify";
                if (low == "discord") return "Discord";
                if (low == "slack") return "Slack";

                if (procName.Length > 1)
                {
                    return char.ToUpperInvariant(procName[0]) + procName.Substring(1);
                }
                return procName;
            }

            return title;
        }

        private static string TryGetProcessExecutablePath(int pid)
        {
            try
            {
                using (Process proc = Process.GetProcessById(pid))
                {
                    if (proc.MainModule != null && !string.IsNullOrWhiteSpace(proc.MainModule.FileName))
                    {
                        return proc.MainModule.FileName;
                    }
                }
            }
            catch { }

            IntPtr hProc = IntPtr.Zero;
            try
            {
                hProc = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, (uint)pid);
                if (hProc != IntPtr.Zero)
                {
                    StringBuilder sb = new StringBuilder(1024);
                    int size = sb.Capacity;
                    if (QueryFullProcessImageName(hProc, 0, sb, ref size))
                    {
                        return sb.ToString();
                    }
                }
            }
            catch { }
            finally
            {
                if (hProc != IntPtr.Zero)
                {
                    CloseHandle(hProc);
                }
            }
            return null;
        }

        private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

        [DllImport("user32.dll")]
        private static extern bool IsWindowVisible(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern IntPtr GetWindow(IntPtr hWnd, int uCmd);

        [DllImport("user32.dll")]
        private static extern int GetWindowLong(IntPtr hWnd, int nIndex);

        [DllImport("user32.dll")]
        private static extern IntPtr GetForegroundWindow();

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int GetWindowTextLength(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

        [DllImport("user32.dll")]
        private static extern bool IsIconic(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

        [DllImport("user32.dll")]
        private static extern bool SetForegroundWindow(IntPtr hWnd);

        [DllImport("user32.dll")]
        private static extern bool PostMessage(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);

        [DllImport("dwmapi.dll")]
        private static extern int DwmGetWindowAttribute(IntPtr hwnd, int dwAttribute, out int pvAttribute, int cbAttribute);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern IntPtr OpenProcess(uint processAccess, bool bInheritHandle, uint processId);

        [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
        private static extern bool QueryFullProcessImageName(IntPtr hProcess, int dwFlags, StringBuilder lpExeName, ref int lpdwSize);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool CloseHandle(IntPtr hObject);
    }

    public sealed class MonitorDescriptor
    {
        public string DeviceName { get; private set; }
        public int Index { get; private set; }
        public bool IsPrimary { get; private set; }
        public int BoundsLeftPx { get; private set; }
        public int BoundsTopPx { get; private set; }
        public int BoundsWidthPx { get; private set; }
        public int BoundsHeightPx { get; private set; }
        public int WorkLeftPx { get; private set; }
        public int WorkTopPx { get; private set; }
        public int WorkWidthPx { get; private set; }
        public int WorkHeightPx { get; private set; }
        public int DpiScalePercent { get; private set; }

        public MonitorDescriptor(
            string deviceName,
            int index,
            bool isPrimary,
            int boundsLeftPx,
            int boundsTopPx,
            int boundsWidthPx,
            int boundsHeightPx,
            int workLeftPx,
            int workTopPx,
            int workWidthPx,
            int workHeightPx,
            int dpiScalePercent)
        {
            DeviceName = deviceName;
            Index = index;
            IsPrimary = isPrimary;
            BoundsLeftPx = boundsLeftPx;
            BoundsTopPx = boundsTopPx;
            BoundsWidthPx = boundsWidthPx;
            BoundsHeightPx = boundsHeightPx;
            WorkLeftPx = workLeftPx;
            WorkTopPx = workTopPx;
            WorkWidthPx = workWidthPx;
            WorkHeightPx = workHeightPx;
            DpiScalePercent = dpiScalePercent;
        }

        public string DisplayLabel
        {
            get
            {
                return string.Format(
                    "Beeldscherm {0}{1} - {2}x{3} ({4}%)",
                    Index,
                    IsPrimary ? " (Primair)" : "",
                    BoundsWidthPx,
                    BoundsHeightPx,
                    DpiScalePercent);
            }
        }
    }

    public sealed class MonitorService
    {
        private const uint MONITOR_DEFAULTTONEAREST = 0x00000002;
        private const int MDT_EFFECTIVE_DPI = 0;
        private static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);
        private const uint SWP_NOSIZE = 0x0001;
        private const uint SWP_NOACTIVATE = 0x0010;

        public List<MonitorDescriptor> GetMonitors()
        {
            List<WinForms.Screen> screens = WinForms.Screen.AllScreens
                .OrderBy(delegate(WinForms.Screen s) { return s.Bounds.Left; })
                .ThenBy(delegate(WinForms.Screen s) { return s.Bounds.Top; })
                .ToList();

            List<MonitorDescriptor> result = new List<MonitorDescriptor>(screens.Count);
            for (int i = 0; i < screens.Count; i++)
            {
                WinForms.Screen s = screens[i];
                int dpiPct = GetScreenDpiPercent(s);
                result.Add(new MonitorDescriptor(
                    s.DeviceName,
                    i + 1,
                    s.Primary,
                    s.Bounds.Left,
                    s.Bounds.Top,
                    s.Bounds.Width,
                    s.Bounds.Height,
                    s.WorkingArea.Left,
                    s.WorkingArea.Top,
                    s.WorkingArea.Width,
                    s.WorkingArea.Height,
                    dpiPct));
            }
            return result;
        }

        public MonitorDescriptor ResolveTargetMonitor(string requestedDeviceName)
        {
            List<MonitorDescriptor> monitors = GetMonitors();
            if (monitors.Count == 0)
            {
                return new MonitorDescriptor("Primary", 1, true, 0, 0, 1920, 1080, 0, 0, 1920, 1040, 100);
            }

            if (!string.IsNullOrWhiteSpace(requestedDeviceName) &&
                !requestedDeviceName.Equals("Primary", StringComparison.OrdinalIgnoreCase))
            {
                foreach (MonitorDescriptor m in monitors)
                {
                    if (m.DeviceName.Equals(requestedDeviceName, StringComparison.OrdinalIgnoreCase))
                        return m;
                }
            }

            foreach (MonitorDescriptor m in monitors)
            {
                if (m.IsPrimary) return m;
            }
            return monitors[0];
        }

        public void PositionWindowOnMonitor(
            IntPtr hwnd,
            MonitorDescriptor monitor,
            DockPlacement placement,
            double edgeOffsetDip,
            bool useFullBounds,
            double topBarHeightDip)
        {
            RECT rect;
            if (hwnd == IntPtr.Zero || !GetWindowRect(hwnd, out rect))
                return;

            int winWidthPx = Math.Max(1, rect.Right - rect.Left);
            int winHeightPx = Math.Max(1, rect.Bottom - rect.Top);
            double dpiFactor = monitor.DpiScalePercent / 100.0;
            int shadowPadPx = (int)Math.Round(14.0 * dpiFactor);
            int topShadowPadPx = (int)Math.Round(22.0 * dpiFactor);
            int offsetPx = (int)Math.Round(DockItemIdentity.Clamp(edgeOffsetDip, 0, 32) * dpiFactor);
            int topInsetPx = (int)Math.Round(Math.Max(0.0, topBarHeightDip) * dpiFactor);

            int areaLeft = useFullBounds ? monitor.BoundsLeftPx : monitor.WorkLeftPx;
            int baseTop = useFullBounds ? monitor.BoundsTopPx : monitor.WorkTopPx;
            int baseBottom = useFullBounds
                ? (monitor.BoundsTopPx + monitor.BoundsHeightPx)
                : (monitor.WorkTopPx + monitor.WorkHeightPx);
            int areaTop = Math.Max(baseTop, monitor.BoundsTopPx + topInsetPx);
            int areaWidth = useFullBounds ? monitor.BoundsWidthPx : monitor.WorkWidthPx;
            int areaHeight = Math.Max(200, baseBottom - areaTop);

            int targetX;
            int targetY;
            int minFloatY = areaTop - topShadowPadPx + offsetPx;
            int maxFloatY = areaTop + areaHeight - winHeightPx + shadowPadPx - offsetPx;

            switch (placement)
            {
                case DockPlacement.Top:
                    targetX = areaLeft + (areaWidth - winWidthPx) / 2;
                    targetY = areaTop - topShadowPadPx + offsetPx;
                    break;
                case DockPlacement.Left:
                    targetX = areaLeft - shadowPadPx + offsetPx;
                    targetY = areaTop + (areaHeight - winHeightPx) / 2;
                    if (maxFloatY >= minFloatY)
                        targetY = DockItemIdentity.ClampInt(targetY, minFloatY, maxFloatY);
                    break;
                case DockPlacement.Right:
                    targetX = areaLeft + areaWidth - winWidthPx + shadowPadPx - offsetPx;
                    targetY = areaTop + (areaHeight - winHeightPx) / 2;
                    if (maxFloatY >= minFloatY)
                        targetY = DockItemIdentity.ClampInt(targetY, minFloatY, maxFloatY);
                    break;
                default:
                    targetX = areaLeft + (areaWidth - winWidthPx) / 2;
                    targetY = areaTop + areaHeight - winHeightPx + shadowPadPx - offsetPx;
                    break;
            }

            SetWindowPos(hwnd, HWND_TOPMOST, targetX, targetY, 0, 0, SWP_NOSIZE | SWP_NOACTIVATE);
        }

        public void PositionTopBarOnMonitor(IntPtr hwnd, MonitorDescriptor monitor, double barHeightDip)
        {
            if (hwnd == IntPtr.Zero || monitor == null) return;
            double dpiFactor = monitor.DpiScalePercent / 100.0;
            int barHeightPx = Math.Max(26, (int)Math.Round(barHeightDip * dpiFactor));
            SetWindowPos(
                hwnd,
                HWND_TOPMOST,
                monitor.BoundsLeftPx,
                monitor.BoundsTopPx,
                monitor.BoundsWidthPx,
                barHeightPx,
                SWP_NOACTIVATE);
        }

        public void PositionStartMenuRelativeToDock(
            IntPtr menuHwnd,
            MonitorDescriptor monitor,
            DockPlacement placement,
            double dockSpanDip,
            double edgeOffsetDip,
            bool useFullBounds,
            double topBarHeightDip,
            double gapDip)
        {
            RECT rect;
            if (menuHwnd == IntPtr.Zero || monitor == null || !GetWindowRect(menuHwnd, out rect))
                return;

            int menuWidthPx = Math.Max(1, rect.Right - rect.Left);
            int menuHeightPx = Math.Max(1, rect.Bottom - rect.Top);
            double dpiFactor = Math.Max(1.0, monitor.DpiScalePercent / 100.0);
            int topInsetPx = (int)Math.Round(Math.Max(0.0, topBarHeightDip) * dpiFactor);
            int marginPx = (int)Math.Round(12.0 * dpiFactor);
            int dockClearancePx = (int)Math.Round((Math.Max(56.0, dockSpanDip) + DockItemIdentity.Clamp(edgeOffsetDip, 0, 32) + Math.Max(12.0, gapDip)) * dpiFactor);

            int areaLeft = useFullBounds ? monitor.BoundsLeftPx : monitor.WorkLeftPx;
            int areaTop = (useFullBounds ? monitor.BoundsTopPx : monitor.WorkTopPx) + topInsetPx;
            int areaWidth = useFullBounds ? monitor.BoundsWidthPx : monitor.WorkWidthPx;
            int areaHeight = Math.Max(260, (useFullBounds ? monitor.BoundsHeightPx : monitor.WorkHeightPx) - topInsetPx);

            int targetX;
            int targetY;

            switch (placement)
            {
                case DockPlacement.Top:
                    targetX = areaLeft + (areaWidth - menuWidthPx) / 2;
                    targetY = areaTop + dockClearancePx;
                    break;
                case DockPlacement.Left:
                    targetX = areaLeft + dockClearancePx;
                    targetY = areaTop + (areaHeight - menuHeightPx) / 2;
                    break;
                case DockPlacement.Right:
                    targetX = areaLeft + areaWidth - dockClearancePx - menuWidthPx;
                    targetY = areaTop + (areaHeight - menuHeightPx) / 2;
                    break;
                default:
                    targetX = areaLeft + (areaWidth - menuWidthPx) / 2;
                    targetY = areaTop + areaHeight - dockClearancePx - menuHeightPx;
                    break;
            }

            int minX = areaLeft + marginPx;
            int maxX = Math.Max(minX, areaLeft + areaWidth - menuWidthPx - marginPx);
            int minY = areaTop + marginPx;
            int maxY = Math.Max(minY, areaTop + areaHeight - menuHeightPx - marginPx);

            targetX = DockItemIdentity.ClampInt(targetX, minX, maxX);
            targetY = DockItemIdentity.ClampInt(targetY, minY, maxY);

            SetWindowPos(menuHwnd, HWND_TOPMOST, targetX, targetY, 0, 0, SWP_NOSIZE);
        }

        public MonitorDescriptor ResolveMonitorAtCursor()
        {
            List<MonitorDescriptor> monitors = GetMonitors();
            if (monitors.Count == 0)
            {
                return ResolveTargetMonitor("Primary");
            }
            try
            {
                Drawing.Point pt = WinForms.Cursor.Position;
                foreach (MonitorDescriptor m in monitors)
                {
                    if (pt.X >= m.BoundsLeftPx && pt.X < m.BoundsLeftPx + m.BoundsWidthPx &&
                        pt.Y >= m.BoundsTopPx && pt.Y < m.BoundsTopPx + m.BoundsHeightPx)
                    {
                        return m;
                    }
                }
            }
            catch { }
            return ResolveTargetMonitor("Primary");
        }

        public void PositionSpotlightOnMonitor(IntPtr hwnd, MonitorDescriptor monitor, double widthDip)
        {
            if (hwnd == IntPtr.Zero || monitor == null) return;
            double dpiFactor = monitor.DpiScalePercent / 100.0;
            int winWidthPx = (int)Math.Round(widthDip * dpiFactor);
            int targetX = monitor.WorkLeftPx + (monitor.WorkWidthPx - winWidthPx) / 2;
            int targetY = monitor.WorkTopPx + (int)Math.Round(monitor.WorkHeightPx * 0.16);
            int minX = monitor.WorkLeftPx + (int)Math.Round(16.0 * dpiFactor);
            int maxX = Math.Max(minX, monitor.WorkLeftPx + monitor.WorkWidthPx - winWidthPx - (int)Math.Round(16.0 * dpiFactor));
            int minY = monitor.WorkTopPx + (int)Math.Round(40.0 * dpiFactor);
            targetX = DockItemIdentity.ClampInt(targetX, minX, maxX);
            targetY = Math.Max(minY, targetY);
            SetWindowPos(hwnd, HWND_TOPMOST, targetX, targetY, 0, 0, SWP_NOSIZE);
        }

        private static int GetScreenDpiPercent(WinForms.Screen screen)
        {
            try
            {
                POINT center = new POINT();
                center.X = screen.Bounds.Left + screen.Bounds.Width / 2;
                center.Y = screen.Bounds.Top + screen.Bounds.Height / 2;

                IntPtr hMonitor = MonitorFromPoint(center, MONITOR_DEFAULTTONEAREST);
                uint dpiX;
                uint dpiY;
                if (hMonitor != IntPtr.Zero && GetDpiForMonitor(hMonitor, MDT_EFFECTIVE_DPI, out dpiX, out dpiY) == 0)
                {
                    return (int)Math.Round(dpiX * 100.0 / 96.0);
                }
            }
            catch
            {
                // Fallback naar 100%
            }
            return 100;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct POINT { public int X; public int Y; }

        [StructLayout(LayoutKind.Sequential)]
        private struct RECT { public int Left; public int Top; public int Right; public int Bottom; }

        [DllImport("user32.dll")]
        private static extern IntPtr MonitorFromPoint(POINT pt, uint dwFlags);

        [DllImport("shcore.dll")]
        private static extern int GetDpiForMonitor(IntPtr hmonitor, int dpiType, out uint dpiX, out uint dpiY);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int x, int y, int cx, int cy, uint uFlags);
    }

    public sealed class AppCandidate
    {
        public string DisplayName { get; private set; }
        public string TargetPath { get; private set; }
        public string SourcePath { get; private set; }
        public string Arguments { get; private set; }
        public string WorkingDirectory { get; private set; }
        public DockItemKind Kind { get; private set; }
        public string SourceLabel { get; private set; }
        public string CanonicalKey { get; private set; }
        public bool AlreadyPinned { get; private set; }

        public AppCandidate(
            string displayName,
            string targetPath,
            string sourcePath,
            string arguments,
            string workingDirectory,
            DockItemKind kind,
            string sourceLabel,
            string canonicalKey,
            bool alreadyPinned)
        {
            DisplayName = displayName;
            TargetPath = targetPath;
            SourcePath = sourcePath;
            Arguments = arguments;
            WorkingDirectory = workingDirectory;
            Kind = kind;
            SourceLabel = sourceLabel;
            CanonicalKey = canonicalKey;
            AlreadyPinned = alreadyPinned;
        }
    }

    public sealed class InstalledAppScanner
    {
        private static readonly string[] IgnoredKeywords = new string[]
        {
            "uninstall",
            "uninst",
            "verwijder",
            "readme",
            "lees mij",
            "help",
            "manual",
            "handleiding",
            "documentation",
            "website",
            "license",
            "licentie",
            "release notes",
            "update tool",
            "repair"
        };

        private readonly ShortcutResolver _shortcutResolver;

        public InstalledAppScanner(ShortcutResolver shortcutResolver)
        {
            _shortcutResolver = shortcutResolver;
        }

        public List<AppCandidate> ScanInstalledApps(IEnumerable<DockItem> pinnedItems)
        {
            HashSet<string> pinnedKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            if (pinnedItems != null)
            {
                foreach (DockItem item in pinnedItems)
                {
                    pinnedKeys.Add(DockItemIdentity.ComputeCanonicalKey(item.TargetPath, item.Arguments));
                }
            }

            Dictionary<string, AppCandidate> byKey = new Dictionary<string, AppCandidate>(StringComparer.OrdinalIgnoreCase);

            AddBuiltInWindowsTools(byKey, pinnedKeys);

            string commonPrograms = Environment.GetFolderPath(Environment.SpecialFolder.CommonPrograms);
            string userPrograms = Environment.GetFolderPath(Environment.SpecialFolder.Programs);
            string desktopDir = Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);

            ScanShortcutRoot(commonPrograms, "Startmenu", byKey, pinnedKeys);
            ScanShortcutRoot(userPrograms, "Startmenu (Gebruiker)", byKey, pinnedKeys);
            ScanShortcutRoot(desktopDir, "Bureaublad", byKey, pinnedKeys);

            List<AppCandidate> sorted = byKey.Values.ToList();
            sorted.Sort(delegate(AppCandidate a, AppCandidate b)
            {
                return StringComparer.CurrentCultureIgnoreCase.Compare(a.DisplayName, b.DisplayName);
            });
            return sorted;
        }

        public static bool IsSystemApp(AppCandidate app)
        {
            if (app == null) return false;
            if (string.Equals(app.SourceLabel, "Windows", StringComparison.OrdinalIgnoreCase))
                return true;

            string target = app.TargetPath ?? string.Empty;
            if (target.Length == 0) return false;

            string expanded = Environment.ExpandEnvironmentVariables(target);
            string winDir = Environment.GetFolderPath(Environment.SpecialFolder.Windows);
            if (!string.IsNullOrWhiteSpace(winDir) &&
                expanded.StartsWith(winDir, StringComparison.OrdinalIgnoreCase))
            {
                return true;
            }

            if (expanded.EndsWith(".msc", StringComparison.OrdinalIgnoreCase) ||
                expanded.EndsWith(".cpl", StringComparison.OrdinalIgnoreCase))
            {
                return true;
            }

            return false;
        }

        private static void AddBuiltInWindowsTools(
            Dictionary<string, AppCandidate> byKey,
            HashSet<string> pinnedKeys)
        {
            string[,] builtIns = new string[,]
            {
                { "Verkenner", @"C:\\Windows\\explorer.exe" },
                { "Configuratiescherm", @"C:\\Windows\\System32\\control.exe" },
                { "Taakbeheer", @"C:\\Windows\\System32\\Taskmgr.exe" },
                { "Opdrachtprompt", @"C:\\Windows\\System32\\cmd.exe" },
                { "Windows PowerShell", @"C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe" },
                { "Kladblok", @"C:\\Windows\\System32\\notepad.exe" },
                { "Rekenmachine", @"C:\\Windows\\System32\\calc.exe" },
                { "Paint", @"C:\\Windows\\System32\\mspaint.exe" },
                { "Knipprogramma", @"C:\\Windows\\System32\\SnippingTool.exe" },
                { "Systeeminfo", @"C:\\Windows\\System32\\msinfo32.exe" },
                { "Schijfopruiming", @"C:\\Windows\\System32\\cleanmgr.exe" },
                { "Register-editor", @"C:\\Windows\\regedit.exe" },
                { "Services", @"C:\\Windows\\System32\\services.msc" },
                { "Apparaatbeheer", @"C:\\Windows\\System32\\devmgmt.msc" }
            };

            int count = builtIns.GetLength(0);
            for (int i = 0; i < count; i++)
            {
                string name = builtIns[i, 0];
                string path = builtIns[i, 1];
                if (!File.Exists(path)) continue;

                string key = DockItemIdentity.ComputeCanonicalKey(path, null);
                if (byKey.ContainsKey(key)) continue;

                byKey[key] = new AppCandidate(
                    name,
                    path,
                    path,
                    null,
                    Path.GetDirectoryName(path),
                    DockItemKind.Win32Exe,
                    "Windows",
                    key,
                    pinnedKeys.Contains(key));
            }
        }

        private void ScanShortcutRoot(
            string rootDir,
            string sourceLabel,
            Dictionary<string, AppCandidate> byKey,
            HashSet<string> pinnedKeys)
        {
            if (string.IsNullOrWhiteSpace(rootDir) || !Directory.Exists(rootDir))
                return;

            List<string> shortcutFiles = new List<string>();
            CollectShortcutFilesSafe(rootDir, shortcutFiles, 0);

            foreach (string lnkPath in shortcutFiles)
            {
                string name = Path.GetFileNameWithoutExtension(lnkPath);
                if (string.IsNullOrWhiteSpace(name) || IsIgnoredName(name))
                    continue;

                ResolvedShortcut resolved = _shortcutResolver.Resolve(lnkPath);
                if (resolved == null || string.IsNullOrWhiteSpace(resolved.TargetPath))
                    continue;

                string target = Environment.ExpandEnvironmentVariables(resolved.TargetPath);
                if (!target.EndsWith(".exe", StringComparison.OrdinalIgnoreCase))
                    continue;
                if (!File.Exists(target))
                    continue;

                string targetName = Path.GetFileNameWithoutExtension(target);
                if (IsIgnoredName(targetName))
                    continue;

                string key = DockItemIdentity.ComputeCanonicalKey(target, resolved.Arguments);
                if (byKey.ContainsKey(key))
                    continue;

                byKey[key] = new AppCandidate(
                    name.Trim(),
                    target,
                    lnkPath,
                    resolved.Arguments,
                    string.IsNullOrWhiteSpace(resolved.WorkingDirectory) ? Path.GetDirectoryName(target) : resolved.WorkingDirectory,
                    DockItemKind.Shortcut,
                    sourceLabel,
                    key,
                    pinnedKeys.Contains(key));
            }
        }

        private static void CollectShortcutFilesSafe(string dir, List<string> results, int depth)
        {
            if (depth > 4) return;
            try
            {
                string[] files = Directory.GetFiles(dir, "*.lnk");
                foreach (string f in files)
                {
                    results.Add(f);
                }
            }
            catch
            {
                // Onleesbare map veilig overslaan
            }

            try
            {
                string[] subdirs = Directory.GetDirectories(dir);
                foreach (string sub in subdirs)
                {
                    CollectShortcutFilesSafe(sub, results, depth + 1);
                }
            }
            catch
            {
                // Onleesbare submap veilig overslaan
            }
        }

        private static bool IsIgnoredName(string name)
        {
            if (string.IsNullOrWhiteSpace(name)) return true;
            string lower = name.ToLowerInvariant();
            foreach (string kw in IgnoredKeywords)
            {
                if (lower.Contains(kw)) return true;
            }
            return false;
        }
    }

    public sealed class AppPickerWindow : Window
    {
        private readonly DockSettings _settings;
        private readonly IconExtractor _iconExtractor;
        private readonly InstalledAppScanner _scanner;
        private readonly Action<List<DockItem>> _onAddItems;
        private readonly Action _onBrowseFiles;

        private readonly List<AppCandidate> _allCandidates;
        private readonly HashSet<string> _selectedKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        private readonly TextBox _searchBox;
        private readonly TextBlock _countLabel;
        private readonly StackPanel _listPanel;
        private readonly Button _addButton;

        public AppPickerWindow(
            DockSettings settings,
            IconExtractor iconExtractor,
            ShortcutResolver shortcutResolver,
            Action<List<DockItem>> onAddItems,
            Action onBrowseFiles)
        {
            _settings = settings;
            _iconExtractor = iconExtractor;
            _scanner = new InstalledAppScanner(shortcutResolver);
            _onAddItems = onAddItems;
            _onBrowseFiles = onBrowseFiles;

            _allCandidates = _scanner.ScanInstalledApps(settings.PinnedItems);

            bool dark = settings.DarkMode;
            Brush bgWindow = new SolidColorBrush(dark ? Color.FromRgb(20, 25, 36) : Color.FromRgb(248, 250, 252));
            Brush bgSurface = new SolidColorBrush(dark ? Color.FromRgb(30, 37, 52) : Color.FromRgb(255, 255, 255));
            Brush borderBrush = new SolidColorBrush(dark ? Color.FromArgb(55, 255, 255, 255) : Color.FromRgb(226, 232, 240));
            Brush fgPrimary = new SolidColorBrush(dark ? Color.FromRgb(241, 245, 249) : Color.FromRgb(15, 23, 42));
            Brush fgMuted = new SolidColorBrush(dark ? Color.FromRgb(148, 163, 184) : Color.FromRgb(100, 116, 139));
            Brush accentBrush = new SolidColorBrush(Color.FromRgb(2, 132, 199));

            Title = "Applicatie toevoegen aan MacDock";
            Width = 560;
            Height = 600;
            MinWidth = 460;
            MinHeight = 460;
            WindowStartupLocation = WindowStartupLocation.CenterScreen;
            Background = bgWindow;
            Foreground = fgPrimary;
            FontFamily = new FontFamily("Segoe UI");

            Grid root = new Grid();
            root.Margin = new Thickness(18);
            root.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
            root.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
            root.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });
            root.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });

            // Header
            StackPanel header = new StackPanel();
            header.Margin = new Thickness(0, 0, 0, 12);

            TextBlock titleTxt = new TextBlock();
            titleTxt.Text = "Applicaties kiezen voor MacDock";
            titleTxt.FontSize = 17;
            titleTxt.FontWeight = FontWeights.SemiBold;
            titleTxt.Foreground = fgPrimary;
            header.Children.Add(titleTxt);

            TextBlock subTxt = new TextBlock();
            subTxt.Text = "Zoek een geinstalleerde app of blader naar een .exe- of .lnk-bestand op je pc.";
            subTxt.FontSize = 12;
            subTxt.Foreground = fgMuted;
            subTxt.Margin = new Thickness(0, 3, 0, 0);
            header.Children.Add(subTxt);

            Grid.SetRow(header, 0);
            root.Children.Add(header);

            // Search bar row
            Grid searchRow = new Grid();
            searchRow.Margin = new Thickness(0, 0, 0, 10);
            searchRow.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            searchRow.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });

            Border searchBorder = new Border();
            searchBorder.Background = bgSurface;
            searchBorder.BorderBrush = borderBrush;
            searchBorder.BorderThickness = new Thickness(1.2);
            searchBorder.CornerRadius = new CornerRadius(9);
            searchBorder.Padding = new Thickness(10, 6, 10, 6);
            searchBorder.Cursor = Cursors.IBeam;

            Brush focusBorderBrush = new SolidColorBrush(dark ? Color.FromRgb(56, 189, 248) : Color.FromRgb(2, 132, 199));

            _searchBox = new TextBox();
            _searchBox.Background = Brushes.Transparent;
            _searchBox.Foreground = fgPrimary;
            _searchBox.CaretBrush = new SolidColorBrush(dark ? Color.FromRgb(125, 211, 252) : Color.FromRgb(2, 132, 199));
            _searchBox.BorderThickness = new Thickness(0);
            _searchBox.FontSize = 13;
            _searchBox.Cursor = Cursors.IBeam;
            _searchBox.ToolTip = "Typ een app-naam om te filteren";
            _searchBox.TextChanged += delegate(object s, TextChangedEventArgs e) { RenderList(); };
            _searchBox.GotKeyboardFocus += delegate { searchBorder.BorderBrush = focusBorderBrush; };
            _searchBox.LostKeyboardFocus += delegate { searchBorder.BorderBrush = borderBrush; };
            searchBorder.MouseLeftButtonDown += delegate
            {
                _searchBox.Focus();
                Keyboard.Focus(_searchBox);
            };
            searchBorder.Child = _searchBox;
            Grid.SetColumn(searchBorder, 0);
            searchRow.Children.Add(searchBorder);

            _countLabel = new TextBlock();
            _countLabel.VerticalAlignment = VerticalAlignment.Center;
            _countLabel.Margin = new Thickness(10, 0, 0, 0);
            _countLabel.FontSize = 11;
            _countLabel.Foreground = fgMuted;
            Grid.SetColumn(_countLabel, 1);
            searchRow.Children.Add(_countLabel);

            Grid.SetRow(searchRow, 1);
            root.Children.Add(searchRow);

            // Scrollable app list
            Border listContainer = new Border();
            listContainer.Background = bgSurface;
            listContainer.BorderBrush = borderBrush;
            listContainer.BorderThickness = new Thickness(1);
            listContainer.CornerRadius = new CornerRadius(10);

            ScrollViewer scroller = new ScrollViewer();
            scroller.VerticalScrollBarVisibility = ScrollBarVisibility.Auto;
            scroller.HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled;

            _listPanel = new StackPanel();
            _listPanel.Margin = new Thickness(6);
            scroller.Content = _listPanel;
            listContainer.Child = scroller;

            Grid.SetRow(listContainer, 2);
            root.Children.Add(listContainer);

            // Footer action bar
            Grid footer = new Grid();
            footer.Margin = new Thickness(0, 14, 0, 0);
            footer.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
            footer.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            footer.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
            footer.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });

            Button browseBtn = new Button();
            browseBtn.Content = "Bladeren naar .exe / .lnk...";
            browseBtn.Padding = new Thickness(12, 7, 12, 7);
            browseBtn.Background = bgSurface;
            browseBtn.Foreground = fgPrimary;
            browseBtn.BorderBrush = borderBrush;
            browseBtn.BorderThickness = new Thickness(1);
            browseBtn.Cursor = Cursors.Hand;
            browseBtn.FontSize = 12;
            browseBtn.Click += delegate(object s, RoutedEventArgs e)
            {
                _onBrowseFiles();
                Close();
            };
            Grid.SetColumn(browseBtn, 0);
            footer.Children.Add(browseBtn);

            Button cancelBtn = new Button();
            cancelBtn.Content = "Annuleren";
            cancelBtn.Padding = new Thickness(12, 7, 12, 7);
            cancelBtn.Margin = new Thickness(0, 0, 8, 0);
            cancelBtn.Background = bgSurface;
            cancelBtn.Foreground = fgMuted;
            cancelBtn.BorderBrush = borderBrush;
            cancelBtn.BorderThickness = new Thickness(1);
            cancelBtn.Cursor = Cursors.Hand;
            cancelBtn.FontSize = 12;
            cancelBtn.Click += delegate(object s, RoutedEventArgs e) { Close(); };
            Grid.SetColumn(cancelBtn, 2);
            footer.Children.Add(cancelBtn);

            _addButton = new Button();
            _addButton.Content = "Toevoegen aan Dock";
            _addButton.Padding = new Thickness(14, 7, 14, 7);
            _addButton.Background = accentBrush;
            _addButton.Foreground = Brushes.White;
            _addButton.BorderThickness = new Thickness(0);
            _addButton.Cursor = Cursors.Hand;
            _addButton.FontSize = 12;
            _addButton.FontWeight = FontWeights.SemiBold;
            _addButton.IsEnabled = false;
            _addButton.Opacity = 0.5;
            _addButton.Click += delegate(object s, RoutedEventArgs e) { CommitSelectedAndClose(); };
            Grid.SetColumn(_addButton, 3);
            footer.Children.Add(_addButton);

            Grid.SetRow(footer, 3);
            root.Children.Add(footer);

            Content = root;

            Loaded += delegate(object s, RoutedEventArgs e)
            {
                RenderList();
                Dispatcher.BeginInvoke(new Action(delegate
                {
                    _searchBox.Focus();
                    Keyboard.Focus(_searchBox);
                }), DispatcherPriority.Input);
            };
            Activated += delegate
            {
                Dispatcher.BeginInvoke(new Action(delegate
                {
                    _searchBox.Focus();
                    Keyboard.Focus(_searchBox);
                }), DispatcherPriority.Input);
            };
        }

        private void RenderList()
        {
            _listPanel.Children.Clear();
            bool dark = _settings.DarkMode;
            Brush fgPrimary = new SolidColorBrush(dark ? Color.FromRgb(241, 245, 249) : Color.FromRgb(15, 23, 42));
            Brush fgMuted = new SolidColorBrush(dark ? Color.FromRgb(148, 163, 184) : Color.FromRgb(100, 116, 139));
            Brush rowHover = new SolidColorBrush(dark ? Color.FromArgb(26, 255, 255, 255) : Color.FromRgb(241, 245, 249));
            Brush rowSelected = new SolidColorBrush(dark ? Color.FromArgb(45, 14, 165, 233) : Color.FromRgb(224, 242, 254));
            Brush borderSubtle = new SolidColorBrush(dark ? Color.FromArgb(40, 255, 255, 255) : Color.FromRgb(203, 213, 225));
            Brush accentBrush = new SolidColorBrush(Color.FromRgb(2, 132, 199));

            string query = (_searchBox.Text ?? string.Empty).Trim().ToLowerInvariant();
            List<AppCandidate> filtered = new List<AppCandidate>();
            foreach (AppCandidate cand in _allCandidates)
            {
                if (string.IsNullOrEmpty(query) ||
                    cand.DisplayName.ToLowerInvariant().Contains(query) ||
                    cand.SourceLabel.ToLowerInvariant().Contains(query) ||
                    Path.GetFileName(cand.TargetPath).ToLowerInvariant().Contains(query))
                {
                    filtered.Add(cand);
                }
            }

            _countLabel.Text = filtered.Count + " apps";

            if (filtered.Count == 0)
            {
                TextBlock empty = new TextBlock();
                empty.Text = "Geen applicaties gevonden. Probeer een andere zoekterm of klik onderaan op 'Bladeren naar .exe / .lnk...'.";
                empty.Foreground = fgMuted;
                empty.FontSize = 12;
                empty.TextWrapping = TextWrapping.Wrap;
                empty.Margin = new Thickness(14, 24, 14, 24);
                _listPanel.Children.Add(empty);
                return;
            }

            foreach (AppCandidate cand in filtered)
            {
                AppCandidate captured = cand;
                bool isSelected = _selectedKeys.Contains(captured.CanonicalKey);

                Border row = new Border();
                row.CornerRadius = new CornerRadius(7);
                row.Padding = new Thickness(10, 7, 10, 7);
                row.Margin = new Thickness(0, 1, 0, 1);
                row.Background = isSelected ? rowSelected : Brushes.Transparent;
                row.Cursor = captured.AlreadyPinned ? Cursors.Arrow : Cursors.Hand;
                row.Opacity = captured.AlreadyPinned ? 0.58 : 1.0;

                Grid rowGrid = new Grid();
                rowGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
                rowGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
                rowGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
                rowGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });

                // Custom high-contrast checkbox square
                Border checkBox = new Border();
                checkBox.Width = 18;
                checkBox.Height = 18;
                checkBox.CornerRadius = new CornerRadius(4);
                checkBox.Margin = new Thickness(0, 0, 10, 0);
                checkBox.VerticalAlignment = VerticalAlignment.Center;
                checkBox.BorderThickness = new Thickness(1.5);
                checkBox.BorderBrush = (isSelected || captured.AlreadyPinned) ? accentBrush : borderSubtle;
                checkBox.Background = isSelected ? accentBrush : Brushes.Transparent;

                if (isSelected || captured.AlreadyPinned)
                {
                    TextBlock checkMark = new TextBlock();
                    checkMark.Text = "\u2713";
                    checkMark.FontSize = 11;
                    checkMark.FontWeight = FontWeights.Bold;
                    checkMark.Foreground = isSelected ? Brushes.White : accentBrush;
                    checkMark.HorizontalAlignment = HorizontalAlignment.Center;
                    checkMark.VerticalAlignment = VerticalAlignment.Center;
                    checkBox.Child = checkMark;
                }
                Grid.SetColumn(checkBox, 0);
                rowGrid.Children.Add(checkBox);

                // App icon
                ImageSource iconSrc = _iconExtractor.GetIconForFile(captured.TargetPath);
                if (iconSrc == null && !string.IsNullOrWhiteSpace(captured.SourcePath))
                {
                    iconSrc = _iconExtractor.GetIconForFile(captured.SourcePath);
                }

                Border iconFrame = new Border();
                iconFrame.Width = 28;
                iconFrame.Height = 28;
                iconFrame.CornerRadius = new CornerRadius(6);
                iconFrame.Margin = new Thickness(0, 0, 10, 0);
                iconFrame.Background = new SolidColorBrush(dark ? Color.FromArgb(30, 255, 255, 255) : Color.FromRgb(226, 232, 240));
                if (iconSrc != null)
                {
                    Image img = new Image();
                    img.Source = iconSrc;
                    img.Width = 22;
                    img.Height = 22;
                    RenderOptions.SetBitmapScalingMode(img, BitmapScalingMode.HighQuality);
                    iconFrame.Child = img;
                }
                else
                {
                    TextBlock letter = new TextBlock();
                    letter.Text = captured.DisplayName.Substring(0, 1).ToUpperInvariant();
                    letter.Foreground = fgPrimary;
                    letter.FontWeight = FontWeights.SemiBold;
                    letter.HorizontalAlignment = HorizontalAlignment.Center;
                    letter.VerticalAlignment = VerticalAlignment.Center;
                    iconFrame.Child = letter;
                }
                Grid.SetColumn(iconFrame, 1);
                rowGrid.Children.Add(iconFrame);

                // Title & subtitle
                StackPanel textCol = new StackPanel();
                textCol.VerticalAlignment = VerticalAlignment.Center;

                TextBlock nameTxt = new TextBlock();
                nameTxt.Text = captured.DisplayName;
                nameTxt.FontSize = 13;
                nameTxt.FontWeight = FontWeights.Medium;
                nameTxt.Foreground = fgPrimary;
                nameTxt.TextTrimming = TextTrimming.CharacterEllipsis;
                textCol.Children.Add(nameTxt);

                TextBlock metaTxt = new TextBlock();
                metaTxt.Text = captured.SourceLabel + " - " + Path.GetFileName(captured.TargetPath);
                metaTxt.FontSize = 11;
                metaTxt.Foreground = fgMuted;
                metaTxt.TextTrimming = TextTrimming.CharacterEllipsis;
                textCol.Children.Add(metaTxt);

                Grid.SetColumn(textCol, 2);
                rowGrid.Children.Add(textCol);

                if (captured.AlreadyPinned)
                {
                    TextBlock pinnedTxt = new TextBlock();
                    pinnedTxt.Text = "Al in Dock";
                    pinnedTxt.FontSize = 11;
                    pinnedTxt.Foreground = fgMuted;
                    pinnedTxt.VerticalAlignment = VerticalAlignment.Center;
                    pinnedTxt.Margin = new Thickness(8, 0, 0, 0);
                    Grid.SetColumn(pinnedTxt, 3);
                    rowGrid.Children.Add(pinnedTxt);
                }
                else
                {
                    row.MouseEnter += delegate(object s, MouseEventArgs e)
                    {
                        if (!_selectedKeys.Contains(captured.CanonicalKey))
                            row.Background = rowHover;
                    };
                    row.MouseLeave += delegate(object s, MouseEventArgs e)
                    {
                        row.Background = _selectedKeys.Contains(captured.CanonicalKey) ? rowSelected : Brushes.Transparent;
                    };
                    row.MouseLeftButtonDown += delegate(object s, MouseButtonEventArgs e)
                    {
                        if (e.ClickCount >= 2)
                        {
                            _selectedKeys.Add(captured.CanonicalKey);
                            CommitSelectedAndClose();
                            return;
                        }
                        if (_selectedKeys.Contains(captured.CanonicalKey))
                            _selectedKeys.Remove(captured.CanonicalKey);
                        else
                            _selectedKeys.Add(captured.CanonicalKey);

                        UpdateAddButtonState();
                        RenderList();
                    };
                }

                row.Child = rowGrid;
                _listPanel.Children.Add(row);
            }

            UpdateAddButtonState();
        }

        private void UpdateAddButtonState()
        {
            int count = _selectedKeys.Count;
            _addButton.IsEnabled = count > 0;
            _addButton.Opacity = count > 0 ? 1.0 : 0.5;
            _addButton.Content = count > 0
                ? string.Format("Toevoegen ({0})", count)
                : "Toevoegen aan Dock";
        }

        private void CommitSelectedAndClose()
        {
            List<DockItem> toAdd = new List<DockItem>();
            foreach (AppCandidate cand in _allCandidates)
            {
                if (!cand.AlreadyPinned && _selectedKeys.Contains(cand.CanonicalKey))
                {
                    toAdd.Add(new DockItem(
                        Guid.NewGuid(),
                        cand.DisplayName,
                        cand.TargetPath,
                        cand.SourcePath,
                        cand.Arguments,
                        cand.WorkingDirectory,
                        cand.Kind,
                        0));
                }
            }

            if (toAdd.Count > 0)
            {
                _onAddItems(toAdd);
            }
            Close();
        }
    }

    [DataContract]
    public sealed class GitHubAssetDto
    {
        [DataMember(Name = "name")] public string Name { get; set; }
        [DataMember(Name = "browser_download_url")] public string BrowserDownloadUrl { get; set; }
        [DataMember(Name = "size")] public long Size { get; set; }
    }

    [DataContract]
    public sealed class GitHubReleaseDto
    {
        [DataMember(Name = "tag_name")] public string TagName { get; set; }
        [DataMember(Name = "name")] public string Name { get; set; }
        [DataMember(Name = "body")] public string Body { get; set; }
        [DataMember(Name = "html_url")] public string HtmlUrl { get; set; }
        [DataMember(Name = "published_at")] public string PublishedAt { get; set; }
        [DataMember(Name = "assets")] public List<GitHubAssetDto> Assets { get; set; }
    }

    public sealed class UpdateInfo
    {
        public string Version;
        public string TagName;
        public string ReleaseTitle;
        public string ReleaseNotes;
        public string PublishedAt;
        public string HtmlUrl;
        public string DownloadUrl;
        public string ChecksumsUrl;
        public long AssetSize;
        public bool IsNewer;
    }

    public sealed class UpdateCheckResult
    {
        public bool Success;
        public string ErrorMessage;
        public UpdateInfo Info;
        public DateTime CheckedAtUtc;
    }

    public static class UpdateService
    {
        private const int MinExeBytes = 50 * 1024;
        private const int MaxExeBytes = 50 * 1024 * 1024;
        private const int MaxMetaBytes = 2 * 1024 * 1024;
        private static readonly string[] AllowedHosts = new string[]
        {
            "api.github.com",
            "github.com",
            "objects.githubusercontent.com",
            "release-assets.githubusercontent.com",
            "github-releases.githubusercontent.com"
        };

        public static void CleanupOldExecutableSafe()
        {
            try
            {
                string currentExe = GetCurrentExecutablePath();
                if (string.IsNullOrWhiteSpace(currentExe)) return;
                string oldExe = currentExe + ".old";
                if (File.Exists(oldExe))
                {
                    File.Delete(oldExe);
                }
            }
            catch
            {
                // Stil overslaan als bestand tijdelijk nog wordt losgelaten
            }
        }

        public static string GetCurrentExecutablePath()
        {
            try
            {
                Process proc = Process.GetCurrentProcess();
                if (proc != null && proc.MainModule != null && !string.IsNullOrWhiteSpace(proc.MainModule.FileName))
                {
                    return proc.MainModule.FileName;
                }
            }
            catch { }
            try
            {
                return Assembly.GetExecutingAssembly().Location;
            }
            catch
            {
                return string.Empty;
            }
        }

        public static bool IsAllowedGitHubUrl(string url)
        {
            if (string.IsNullOrWhiteSpace(url)) return false;
            Uri uri;
            if (!Uri.TryCreate(url.Trim(), UriKind.Absolute, out uri)) return false;
            if (!string.Equals(uri.Scheme, Uri.UriSchemeHttps, StringComparison.OrdinalIgnoreCase)) return false;
            string host = uri.Host ?? string.Empty;
            for (int i = 0; i < AllowedHosts.Length; i++)
            {
                if (string.Equals(host, AllowedHosts[i], StringComparison.OrdinalIgnoreCase))
                {
                    return true;
                }
            }
            return false;
        }

        public static bool TryParseSemVer(string raw, out int major, out int minor, out int patch)
        {
            major = 0;
            minor = 0;
            patch = 0;
            if (string.IsNullOrWhiteSpace(raw)) return false;
            string clean = raw.Trim();
            if (clean.StartsWith("v", StringComparison.OrdinalIgnoreCase))
            {
                clean = clean.Substring(1);
            }
            int dashIdx = clean.IndexOf('-');
            if (dashIdx > 0) clean = clean.Substring(0, dashIdx);
            int plusIdx = clean.IndexOf('+');
            if (plusIdx > 0) clean = clean.Substring(0, plusIdx);

            string[] parts = clean.Split('.');
            if (parts.Length < 2 || parts.Length > 4) return false;
            if (!int.TryParse(parts[0], out major) || major < 0) return false;
            if (!int.TryParse(parts[1], out minor) || minor < 0) return false;
            if (parts.Length >= 3)
            {
                if (!int.TryParse(parts[2], out patch) || patch < 0) return false;
            }
            return true;
        }

        public static bool IsRemoteNewer(string currentVersion, string remoteVersion)
        {
            int cMaj, cMin, cPat;
            int rMaj, rMin, rPat;
            if (!TryParseSemVer(currentVersion, out cMaj, out cMin, out cPat)) return false;
            if (!TryParseSemVer(remoteVersion, out rMaj, out rMin, out rPat)) return false;
            if (rMaj != cMaj) return rMaj > cMaj;
            if (rMin != cMin) return rMin > cMin;
            return rPat > cPat;
        }

        public static string ExtractVersionFromRelease(GitHubReleaseDto dto)
        {
            if (dto == null) return string.Empty;
            int maj, min, pat;
            if (TryParseSemVer(dto.TagName, out maj, out min, out pat))
            {
                return maj + "." + min + "." + pat;
            }
            if (!string.IsNullOrWhiteSpace(dto.Body))
            {
                Match marker = Regex.Match(dto.Body, "macdock-version:\\\\s*v?(\\\\d+\\\\.\\\\d+\\\\.\\\\d+)", RegexOptions.IgnoreCase);
                if (marker.Success && TryParseSemVer(marker.Groups[1].Value, out maj, out min, out pat))
                {
                    return maj + "." + min + "." + pat;
                }
            }
            if (!string.IsNullOrWhiteSpace(dto.Name))
            {
                Match titleVer = Regex.Match(dto.Name, "\\\\bv(\\\\d+\\\\.\\\\d+\\\\.\\\\d+)\\\\b", RegexOptions.IgnoreCase);
                if (titleVer.Success && TryParseSemVer(titleVer.Groups[1].Value, out maj, out min, out pat))
                {
                    return maj + "." + min + "." + pat;
                }
            }
            if (!string.IsNullOrWhiteSpace(dto.Body))
            {
                Match bodyVer = Regex.Match(dto.Body, "\\\\bv(\\\\d+\\\\.\\\\d+\\\\.\\\\d+)\\\\b", RegexOptions.IgnoreCase);
                if (bodyVer.Success && TryParseSemVer(bodyVer.Groups[1].Value, out maj, out min, out pat))
                {
                    return maj + "." + min + "." + pat;
                }
            }
            return string.Empty;
        }

        public static string FormatReleaseNotes(string rawBody)
        {
            if (string.IsNullOrWhiteSpace(rawBody))
            {
                return "Geen aanvullende release-informatie beschikbaar voor deze versie.";
            }

            string noComments = Regex.Replace(rawBody, "<!--.*?-->", string.Empty, RegexOptions.Singleline);
            string[] lines = noComments.Replace("\\r\\n", "\\n").Replace('\\r', '\\n').Split('\\n');
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < lines.Length; i++)
            {
                string line = lines[i].Trim();
                if (line.Length == 0)
                {
                    if (sb.Length > 0 && !sb.ToString().EndsWith("\\r\\n\\r\\n"))
                    {
                        sb.AppendLine();
                    }
                    continue;
                }
                if (line.StartsWith("### "))
                {
                    line = line.Substring(4).Trim();
                }
                else if (line.StartsWith("## "))
                {
                    line = line.Substring(3).Trim();
                }
                else if (line.StartsWith("# "))
                {
                    line = line.Substring(2).Trim();
                }
                else if (line.StartsWith("- ") || line.StartsWith("* "))
                {
                    line = "• " + line.Substring(2).Trim();
                }

                line = line.Replace("**", string.Empty).Replace("\`", string.Empty);
                sb.AppendLine(line);
            }
            string formatted = sb.ToString().Trim();
            return string.IsNullOrWhiteSpace(formatted)
                ? "Geen aanvullende release-informatie beschikbaar voor deze versie."
                : formatted;
        }

        public static string FormatPublishedDate(string isoDate)
        {
            if (string.IsNullOrWhiteSpace(isoDate)) return string.Empty;
            DateTime dt;
            if (DateTime.TryParse(isoDate, CultureInfo.InvariantCulture, DateTimeStyles.AdjustToUniversal, out dt))
            {
                try
                {
                    return dt.ToLocalTime().ToString("d MMMM yyyy", new CultureInfo("nl-NL"));
                }
                catch
                {
                    return dt.ToLocalTime().ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
                }
            }
            return string.Empty;
        }

        private static void EnsureTls12()
        {
            try
            {
                ServicePointManager.SecurityProtocol |= (SecurityProtocolType)3072;
            }
            catch { }
        }

        private static byte[] DownloadAllowedBytes(string url, int maxBytes, int timeoutMs, Action<int> onPercent)
        {
            EnsureTls12();
            string currentUrl = url;
            for (int hop = 0; hop < 6; hop++)
            {
                if (!IsAllowedGitHubUrl(currentUrl))
                {
                    throw new InvalidOperationException("Onveilige of niet-toegestane download-URL geblokkeerd.");
                }

                HttpWebRequest req = (HttpWebRequest)WebRequest.Create(currentUrl);
                req.Method = "GET";
                req.AllowAutoRedirect = false;
                req.Timeout = timeoutMs;
                req.ReadWriteTimeout = timeoutMs;
                req.UserAgent = "MacDock/" + AppMetadata.Version + " (Windows 11)";
                req.Accept = "application/vnd.github+json";

                using (HttpWebResponse resp = (HttpWebResponse)req.GetResponse())
                {
                    int status = (int)resp.StatusCode;
                    if (status == 301 || status == 302 || status == 303 || status == 307 || status == 308)
                    {
                        string loc = resp.Headers["Location"];
                        if (string.IsNullOrWhiteSpace(loc))
                        {
                            throw new InvalidOperationException("Ongeldige redirect zonder doellocatie.");
                        }
                        Uri nextUri;
                        if (!Uri.TryCreate(new Uri(currentUrl), loc, out nextUri))
                        {
                            throw new InvalidOperationException("Ongeldige redirect-URL.");
                        }
                        currentUrl = nextUri.AbsoluteUri;
                        continue;
                    }

                    if (status < 200 || status >= 300)
                    {
                        throw new InvalidOperationException("GitHub gaf HTTP-status " + status + " terug.");
                    }

                    long expectedLen = resp.ContentLength;
                    if (expectedLen > maxBytes)
                    {
                        throw new InvalidOperationException("Bestand overschrijdt de maximaal toegestane grootte.");
                    }

                    using (Stream stream = resp.GetResponseStream())
                    using (MemoryStream ms = new MemoryStream())
                    {
                        byte[] buffer = new byte[32768];
                        int read;
                        long total = 0;
                        int lastPct = -1;
                        while ((read = stream.Read(buffer, 0, buffer.Length)) > 0)
                        {
                            total += read;
                            if (total > maxBytes)
                            {
                                throw new InvalidOperationException("Download overschrijdt de maximaal toegestane grootte.");
                            }
                            ms.Write(buffer, 0, read);
                            if (onPercent != null && expectedLen > 0)
                            {
                                int pct = (int)Math.Min(100, (total * 100L) / expectedLen);
                                if (pct != lastPct)
                                {
                                    lastPct = pct;
                                    onPercent(pct);
                                }
                            }
                        }
                        if (onPercent != null) onPercent(100);
                        return ms.ToArray();
                    }
                }
            }
            throw new InvalidOperationException("Te veel redirects tijdens het downloaden van de update.");
        }

        public static UpdateCheckResult CheckForUpdates()
        {
            UpdateCheckResult res = new UpdateCheckResult();
            res.CheckedAtUtc = DateTime.UtcNow;
            try
            {
                byte[] jsonBytes = DownloadAllowedBytes(AppMetadata.ReleasesApiUrl, MaxMetaBytes, 12000, null);
                DataContractJsonSerializer ser = new DataContractJsonSerializer(typeof(GitHubReleaseDto));
                GitHubReleaseDto dto;
                using (MemoryStream ms = new MemoryStream(jsonBytes))
                {
                    dto = ser.ReadObject(ms) as GitHubReleaseDto;
                }
                if (dto == null)
                {
                    res.Success = false;
                    res.ErrorMessage = "Release-informatie van GitHub kon niet worden gelezen.";
                    return res;
                }

                string remoteVersion = ExtractVersionFromRelease(dto);
                if (string.IsNullOrWhiteSpace(remoteVersion))
                {
                    remoteVersion = AppMetadata.Version;
                }

                string exeUrl = string.Empty;
                string shaUrl = string.Empty;
                long exeSize = 0;
                if (dto.Assets != null)
                {
                    foreach (GitHubAssetDto asset in dto.Assets)
                    {
                        if (asset == null || string.IsNullOrWhiteSpace(asset.Name)) continue;
                        if (string.Equals(asset.Name, AppMetadata.AssetFileName, StringComparison.OrdinalIgnoreCase) &&
                            IsAllowedGitHubUrl(asset.BrowserDownloadUrl))
                        {
                            exeUrl = asset.BrowserDownloadUrl;
                            exeSize = asset.Size;
                        }
                        else if (string.Equals(asset.Name, AppMetadata.ChecksumsAssetName, StringComparison.OrdinalIgnoreCase) &&
                                 IsAllowedGitHubUrl(asset.BrowserDownloadUrl))
                        {
                            shaUrl = asset.BrowserDownloadUrl;
                        }
                    }
                }

                UpdateInfo info = new UpdateInfo();
                info.Version = remoteVersion;
                info.TagName = dto.TagName ?? "latest";
                info.ReleaseTitle = string.IsNullOrWhiteSpace(dto.Name) ? ("MacDock v" + remoteVersion) : dto.Name.Trim();
                info.ReleaseNotes = FormatReleaseNotes(dto.Body);
                info.PublishedAt = FormatPublishedDate(dto.PublishedAt);
                info.HtmlUrl = IsAllowedGitHubUrl(dto.HtmlUrl) ? dto.HtmlUrl : AppMetadata.ReleasesPageUrl;
                info.DownloadUrl = exeUrl;
                info.ChecksumsUrl = shaUrl;
                info.AssetSize = exeSize;
                info.IsNewer = IsRemoteNewer(AppMetadata.Version, remoteVersion);

                res.Success = true;
                res.Info = info;
                return res;
            }
            catch (Exception ex)
            {
                res.Success = false;
                res.ErrorMessage = "Kan nu niet controleren op updates: " + ex.Message;
                return res;
            }
        }

        public static string ParseSha256ForAsset(string sumsText, string assetFileName)
        {
            if (string.IsNullOrWhiteSpace(sumsText) || string.IsNullOrWhiteSpace(assetFileName))
                return string.Empty;

            string[] lines = sumsText.Replace("\\r\\n", "\\n").Replace('\\r', '\\n').Split('\\n');
            for (int i = 0; i < lines.Length; i++)
            {
                string line = lines[i].Trim();
                if (line.Length < 66) continue;
                int splitIdx = line.IndexOfAny(new char[] { ' ', '\\t' });
                if (splitIdx != 64) continue;
                string hashPart = line.Substring(0, 64).Trim();
                string filePart = line.Substring(splitIdx).Trim().TrimStart('*');
                string fileNameOnly = Path.GetFileName(filePart);
                if (string.Equals(fileNameOnly, assetFileName, StringComparison.OrdinalIgnoreCase) &&
                    IsHex64(hashPart))
                {
                    return hashPart.ToLowerInvariant();
                }
            }
            return string.Empty;
        }

        private static bool IsHex64(string value)
        {
            if (value == null || value.Length != 64) return false;
            for (int i = 0; i < value.Length; i++)
            {
                char c = value[i];
                bool ok = (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F');
                if (!ok) return false;
            }
            return true;
        }

        public static string ComputeSha256Hex(byte[] data)
        {
            using (SHA256 sha = SHA256.Create())
            {
                byte[] hash = sha.ComputeHash(data);
                StringBuilder sb = new StringBuilder(hash.Length * 2);
                for (int i = 0; i < hash.Length; i++)
                {
                    sb.Append(hash[i].ToString("x2", CultureInfo.InvariantCulture));
                }
                return sb.ToString();
            }
        }

        public static bool DownloadVerifyAndApplyUpdate(UpdateInfo info, Action<int, string> onProgress, out string installedExePath, out string errorMessage)
        {
            installedExePath = string.Empty;
            errorMessage = string.Empty;

            if (info == null || !IsAllowedGitHubUrl(info.DownloadUrl))
            {
                errorMessage = "Geen geldige downloadlink voor MacDock.exe gevonden in deze release.";
                return false;
            }
            if (!IsAllowedGitHubUrl(info.ChecksumsUrl))
            {
                errorMessage = "SHA256SUMS.txt ontbreekt in deze release; update wordt uit veiligheidsoverwegingen niet automatisch geïnstalleerd.";
                return false;
            }

            string currentExe = GetCurrentExecutablePath();
            if (string.IsNullOrWhiteSpace(currentExe) || !File.Exists(currentExe))
            {
                errorMessage = "Huidige MacDock.exe locatie kon niet worden bepaald.";
                return false;
            }

            string dir = Path.GetDirectoryName(currentExe);
            if (string.IsNullOrWhiteSpace(dir))
            {
                errorMessage = "Doelmap van MacDock.exe is ongeldig.";
                return false;
            }

            string stagedPath = Path.Combine(dir, "MacDock.update." + Guid.NewGuid().ToString("N") + ".tmp");
            string backupPath = currentExe + ".old";

            try
            {
                if (onProgress != null) onProgress(5, "Beveiligingscheck (SHA256SUMS.txt) ophalen...");
                byte[] sumsBytes = DownloadAllowedBytes(info.ChecksumsUrl, MaxMetaBytes, 15000, null);
                string sumsText = Encoding.UTF8.GetString(sumsBytes);
                string expectedHash = ParseSha256ForAsset(sumsText, AppMetadata.AssetFileName);
                if (string.IsNullOrWhiteSpace(expectedHash))
                {
                    errorMessage = "Geen geldige SHA-256 controlewaarde voor MacDock.exe gevonden in SHA256SUMS.txt.";
                    return false;
                }

                if (onProgress != null) onProgress(12, "MacDock v" + info.Version + " downloaden...");
                byte[] exeBytes = DownloadAllowedBytes(info.DownloadUrl, MaxExeBytes, 60000, delegate(int dlPct)
                {
                    if (onProgress != null)
                    {
                        int mapped = 12 + (int)Math.Round(dlPct * 0.72);
                        onProgress(mapped, "MacDock v" + info.Version + " downloaden (" + dlPct + "%)...");
                    }
                });

                if (exeBytes.Length < MinExeBytes || exeBytes.Length > MaxExeBytes || exeBytes[0] != 0x4D || exeBytes[1] != 0x5A)
                {
                    errorMessage = "Gedownload bestand is geen geldige Windows-executable.";
                    return false;
                }

                if (onProgress != null) onProgress(88, "SHA-256 integriteit controleren...");
                string actualHash = ComputeSha256Hex(exeBytes);
                if (!string.Equals(actualHash, expectedHash, StringComparison.OrdinalIgnoreCase))
                {
                    errorMessage = "SHA-256 controle mislukt. Download wordt niet geïnstalleerd.";
                    return false;
                }

                if (onProgress != null) onProgress(94, "Nieuwe versie klaarmaken...");
                File.WriteAllBytes(stagedPath, exeBytes);

                if (File.Exists(backupPath))
                {
                    try { File.Delete(backupPath); } catch { }
                }

                File.Move(currentExe, backupPath);
                try
                {
                    File.Move(stagedPath, currentExe);
                }
                catch
                {
                    // Herstel originele versie direct als het verplaatsen mislukt
                    try
                    {
                        if (!File.Exists(currentExe) && File.Exists(backupPath))
                        {
                            File.Move(backupPath, currentExe);
                        }
                    }
                    catch { }
                    throw;
                }

                if (onProgress != null) onProgress(100, "Update geverifieerd! MacDock wordt opnieuw gestart...");
                installedExePath = currentExe;
                return true;
            }
            catch (Exception ex)
            {
                try
                {
                    if (File.Exists(stagedPath)) File.Delete(stagedPath);
                }
                catch { }
                errorMessage = "Update kon niet worden geïnstalleerd: " + ex.Message;
                return false;
            }
        }
    }

    public sealed class NativeSettingsWindow : Window
    {
        private readonly DockSettings _settings;
        private readonly MonitorService _monitorService;
        private readonly Action<DockSettings, bool> _onApplySettings;
        private readonly Action _onOpenAppPicker;
        private readonly Action _onRestoreTaskbarNow;
        private readonly Action _onExitApp;
        private readonly Func<UpdateCheckResult> _getLatestUpdateResult;
        private readonly Action<bool> _onCheckForUpdates;
        private readonly Action _onOpenUpdateWindow;

        private string _activeTab = "style";
        private ScrollViewer _bodyScroller;

        // Live Mini-Dock Preview elements updated smoothly without full UI rebuild
        private Border _previewDockOuter;
        private Border _previewDockSurface;
        private Border _previewLiquidOverlay;
        private StackPanel _previewIconsPanel;
        private TextBlock _previewMetaLeft;
        private TextBlock _previewMetaRight;

        public NativeSettingsWindow(
            DockSettings settings,
            MonitorService monitorService,
            Action<DockSettings, bool> onApplySettings,
            Action onOpenAppPicker,
            Action onRestoreTaskbarNow,
            Action onExitApp,
            Func<UpdateCheckResult> getLatestUpdateResult,
            Action<bool> onCheckForUpdates,
            Action onOpenUpdateWindow)
        {
            _settings = settings;
            _monitorService = monitorService;
            _onApplySettings = onApplySettings;
            _onOpenAppPicker = onOpenAppPicker;
            _onRestoreTaskbarNow = onRestoreTaskbarNow;
            _onExitApp = onExitApp;
            _getLatestUpdateResult = getLatestUpdateResult;
            _onCheckForUpdates = onCheckForUpdates;
            _onOpenUpdateWindow = onOpenUpdateWindow;

            Title = "MacDock Instellingen";
            Width = 880;
            Height = 656;
            WindowStartupLocation = WindowStartupLocation.CenterScreen;
            WindowStyle = WindowStyle.None;
            AllowsTransparency = true;
            Background = Brushes.Transparent;
            ResizeMode = ResizeMode.NoResize;
            FontFamily = new FontFamily("Segoe UI");

            Focusable = true;
            Loaded += delegate
            {
                Activate();
                Focus();
            };
            PreviewKeyDown += delegate(object s, KeyEventArgs e)
            {
                if (e.Key == Key.Escape)
                {
                    e.Handled = true;
                    Close();
                }
            };

            RebuildUi();
        }

        public void RebuildUi()
        {
            double prevScrollOffset = _bodyScroller != null ? _bodyScroller.VerticalOffset : 0;
            bool dark = _settings.DarkMode;

            // Reset preview refs before building active tab
            _previewDockOuter = null;
            _previewDockSurface = null;
            _previewLiquidOverlay = null;
            _previewIconsPanel = null;
            _previewMetaLeft = null;
            _previewMetaRight = null;

            // macOS Tahoe Liquid Glass palette (60-30-10 discipline, crisp WCAG contrast)
            LinearGradientBrush windowBg = new LinearGradientBrush();
            windowBg.StartPoint = new Point(0, 0);
            windowBg.EndPoint = new Point(0.2, 1);
            if (dark)
            {
                windowBg.GradientStops.Add(new GradientStop(Color.FromArgb(242, 14, 21, 36), 0.0));
                windowBg.GradientStops.Add(new GradientStop(Color.FromArgb(245, 10, 15, 28), 1.0));
            }
            else
            {
                windowBg.GradientStops.Add(new GradientStop(Color.FromArgb(244, 244, 247, 252), 0.0));
                windowBg.GradientStops.Add(new GradientStop(Color.FromArgb(246, 236, 241, 248), 1.0));
            }

            Brush sidebarBg = new SolidColorBrush(dark ? Color.FromArgb(20, 255, 255, 255) : Color.FromArgb(155, 255, 255, 255));
            Brush titlebarBg = new SolidColorBrush(dark ? Color.FromArgb(14, 255, 255, 255) : Color.FromArgb(165, 255, 255, 255));
            Brush cardBg = new SolidColorBrush(dark ? Color.FromArgb(16, 255, 255, 255) : Color.FromArgb(215, 255, 255, 255));
            Brush cardHoverBg = new SolidColorBrush(dark ? Color.FromArgb(26, 255, 255, 255) : Color.FromArgb(245, 255, 255, 255));
            Brush hairline = new SolidColorBrush(dark ? Color.FromArgb(28, 255, 255, 255) : Color.FromArgb(22, 15, 23, 42));
            Brush windowBorder = new SolidColorBrush(dark ? Color.FromArgb(64, 255, 255, 255) : Color.FromArgb(200, 255, 255, 255));
            Brush fgPrimary = new SolidColorBrush(dark ? Color.FromRgb(244, 248, 255) : Color.FromRgb(15, 23, 42));
            Brush fgSecondary = new SolidColorBrush(dark ? Color.FromRgb(196, 208, 224) : Color.FromRgb(51, 65, 85));
            Brush fgMuted = new SolidColorBrush(dark ? Color.FromRgb(142, 159, 184) : Color.FromRgb(100, 116, 139));
            Brush accentBrush = new SolidColorBrush(dark ? Color.FromRgb(56, 189, 248) : Color.FromRgb(2, 132, 199));

            Foreground = fgPrimary;

            // Shadow container for floating macOS window feel
            Grid outerHost = new Grid();
            outerHost.Margin = new Thickness(16);

            Border windowFrame = new Border();
            windowFrame.CornerRadius = new CornerRadius(20);
            windowFrame.Background = windowBg;
            windowFrame.BorderBrush = windowBorder;
            windowFrame.BorderThickness = new Thickness(1);
            windowFrame.ClipToBounds = true;
            windowFrame.Effect = new DropShadowEffect
            {
                Color = Colors.Black,
                BlurRadius = 32,
                ShadowDepth = 10,
                Opacity = dark ? 0.56 : 0.24
            };

            Grid shell = new Grid();
            shell.RowDefinitions.Add(new RowDefinition { Height = new GridLength(46) });
            shell.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });

            // Top Fresnel Liquid Glass specular rim line
            Border topSpecular = new Border();
            topSpecular.Height = 1;
            topSpecular.VerticalAlignment = VerticalAlignment.Top;
            topSpecular.IsHitTestVisible = false;
            LinearGradientBrush specBrush = new LinearGradientBrush();
            specBrush.StartPoint = new Point(0, 0);
            specBrush.EndPoint = new Point(1, 0);
            specBrush.GradientStops.Add(new GradientStop(Color.FromArgb(0, 255, 255, 255), 0.0));
            specBrush.GradientStops.Add(new GradientStop(Color.FromArgb(dark ? (byte)110 : (byte)220, 255, 255, 255), 0.3));
            specBrush.GradientStops.Add(new GradientStop(Color.FromArgb(dark ? (byte)90 : (byte)180, 125, 211, 252), 0.7));
            specBrush.GradientStops.Add(new GradientStop(Color.FromArgb(0, 255, 255, 255), 1.0));
            topSpecular.Background = specBrush;
            Grid.SetRowSpan(topSpecular, 2);

            // Titlebar (left title + draggable empty space + right theme toggle and crisp X close button)
            Border titlebar = new Border();
            titlebar.Background = titlebarBg;
            titlebar.BorderBrush = hairline;
            titlebar.BorderThickness = new Thickness(0, 0, 0, 1);
            titlebar.Padding = new Thickness(16, 0, 12, 0);
            titlebar.MouseLeftButtonDown += delegate(object s, MouseButtonEventArgs e)
            {
                if (e.ChangedButton == MouseButton.Left && e.ButtonState == MouseButtonState.Pressed && e.ClickCount == 1)
                {
                    try { DragMove(); } catch { }
                }
            };

            Grid titleGrid = new Grid();
            titleGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            titleGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });

            StackPanel titleLeft = new StackPanel();
            titleLeft.Orientation = Orientation.Horizontal;
            titleLeft.VerticalAlignment = VerticalAlignment.Center;

            Border titleBadge = new Border();
            titleBadge.Width = 22;
            titleBadge.Height = 22;
            titleBadge.CornerRadius = new CornerRadius(6);
            titleBadge.Margin = new Thickness(0, 0, 9, 0);
            titleBadge.Background = new LinearGradientBrush(
                Color.FromRgb(56, 189, 248),
                Color.FromRgb(37, 99, 235),
                45.0);
            System.Windows.Shapes.Path gearGlyph = new System.Windows.Shapes.Path();
            gearGlyph.Width = 12;
            gearGlyph.Height = 12;
            gearGlyph.Stretch = Stretch.Uniform;
            gearGlyph.Fill = Brushes.White;
            gearGlyph.HorizontalAlignment = HorizontalAlignment.Center;
            gearGlyph.VerticalAlignment = VerticalAlignment.Center;
            gearGlyph.Data = Geometry.Parse(
                "M 10,1 L 12,1 L 12.6,3.4 C 13.4,3.7 14.1,4.1 14.7,4.6 L 17.1,3.8 L 18.1,5.5 L 16.3,7.3 " +
                "C 16.5,8.1 16.5,8.9 16.3,9.7 L 18.1,11.5 L 17.1,13.2 L 14.7,12.4 C 14.1,12.9 13.4,13.3 12.6,13.6 " +
                "L 12,16 L 10,16 L 9.4,13.6 C 8.6,13.3 7.9,12.9 7.3,12.4 L 4.9,13.2 L 3.9,11.5 L 5.7,9.7 " +
                "C 5.5,8.9 5.5,8.1 5.7,7.3 L 3.9,5.5 L 4.9,3.8 L 7.3,4.6 C 7.9,4.1 8.6,3.7 9.4,3.4 Z " +
                "M 11,5.6 C 9.4,5.6 8.1,6.9 8.1,8.5 C 8.1,10.1 9.4,11.4 11,11.4 C 12.6,11.4 13.9,10.1 13.9,8.5 C 13.9,6.9 12.6,5.6 11,5.6 Z");
            titleBadge.Child = gearGlyph;
            titleLeft.Children.Add(titleBadge);

            TextBlock titleText = new TextBlock();
            titleText.Text = "MacDock Instellingen";
            titleText.FontSize = 13.5;
            titleText.FontWeight = FontWeights.SemiBold;
            titleText.Foreground = fgPrimary;
            titleText.VerticalAlignment = VerticalAlignment.Center;
            titleLeft.Children.Add(titleText);

            Border verBadge = new Border();
            verBadge.CornerRadius = new CornerRadius(5);
            verBadge.Padding = new Thickness(6, 2, 6, 2);
            verBadge.Margin = new Thickness(8, 0, 0, 0);
            verBadge.VerticalAlignment = VerticalAlignment.Center;
            verBadge.Background = new SolidColorBrush(dark ? Color.FromArgb(30, 56, 189, 248) : Color.FromArgb(26, 2, 132, 199));
            TextBlock verText = new TextBlock();
            verText.Text = "v" + AppMetadata.Version;
            verText.FontSize = 10.5;
            verText.FontWeight = FontWeights.SemiBold;
            verText.Foreground = new SolidColorBrush(dark ? Color.FromRgb(125, 211, 252) : Color.FromRgb(3, 105, 161));
            verBadge.Child = verText;
            titleLeft.Children.Add(verBadge);

            Grid.SetColumn(titleLeft, 0);
            titleGrid.Children.Add(titleLeft);

            StackPanel titleRight = new StackPanel();
            titleRight.Orientation = Orientation.Horizontal;
            titleRight.VerticalAlignment = VerticalAlignment.Center;

            Border quickThemeBtn = CreateGlassPillAction(
                dark ? "Licht thema" : "Donker thema",
                dark,
                fgSecondary,
                hairline,
                delegate
                {
                    _settings.DarkMode = !_settings.DarkMode;
                    _onApplySettings(_settings, false);
                    RebuildUi();
                });
            quickThemeBtn.Margin = new Thickness(0, 0, 8, 0);
            quickThemeBtn.VerticalAlignment = VerticalAlignment.Center;
            titleRight.Children.Add(quickThemeBtn);

            Border closeBtn = CreateCloseTitlebarButton(dark, fgSecondary, fgPrimary, delegate { Close(); });
            closeBtn.VerticalAlignment = VerticalAlignment.Center;
            titleRight.Children.Add(closeBtn);

            Grid.SetColumn(titleRight, 1);
            titleGrid.Children.Add(titleRight);

            titlebar.Child = titleGrid;
            Grid.SetRow(titlebar, 0);
            shell.Children.Add(titlebar);

            // Split Workspace: Left Liquid Glass Sidebar + Right Content Pane
            Grid workspace = new Grid();
            workspace.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(216) });
            workspace.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });

            // Left Sidebar
            Border sidebar = new Border();
            sidebar.Background = sidebarBg;
            sidebar.BorderBrush = hairline;
            sidebar.BorderThickness = new Thickness(0, 0, 1, 0);
            sidebar.Padding = new Thickness(12, 14, 12, 12);

            Grid sidebarGrid = new Grid();
            sidebarGrid.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });
            sidebarGrid.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });

            StackPanel navStack = new StackPanel();
            navStack.Children.Add(CreateSidebarNavItem(
                "style",
                "Stijl & Glas",
                "Liquid Glass, presets & tint",
                Color.FromRgb(56, 189, 248),
                Color.FromRgb(37, 99, 235),
                "G",
                dark,
                fgPrimary,
                fgMuted));
            navStack.Children.Add(CreateSidebarNavItem(
                "shape",
                "Vorm & Iconen",
                "Grootte, radius & indicatoren",
                Color.FromRgb(129, 140, 248),
                Color.FromRgb(124, 58, 237),
                "V",
                dark,
                fgPrimary,
                fgMuted));
            navStack.Children.Add(CreateSidebarNavItem(
                "monitors",
                "Beeldschermen",
                "Plaatsing & 3+ monitoren",
                Color.FromRgb(52, 211, 153),
                Color.FromRgb(13, 148, 136),
                "M",
                dark,
                fgPrimary,
                fgMuted));
            navStack.Children.Add(CreateSidebarNavItem(
                "system",
                "Taakbalk & Apps",
                "Taakbalk, bovenbalk & opstart",
                Color.FromRgb(251, 191, 36),
                Color.FromRgb(234, 88, 12),
                "T",
                dark,
                fgPrimary,
                fgMuted));
            UpdateCheckResult navUpdateState = _getLatestUpdateResult != null ? _getLatestUpdateResult() : null;
            bool hasNavUpdate = navUpdateState != null && navUpdateState.Success && navUpdateState.Info != null && navUpdateState.Info.IsNewer;
            navStack.Children.Add(CreateSidebarNavItem(
                "updates",
                hasNavUpdate ? ("Updates (v" + navUpdateState.Info.Version + ")") : "Updates",
                hasNavUpdate ? "Nieuwe versie & release info" : "Versie, controle & release info",
                Color.FromRgb(56, 189, 248),
                Color.FromRgb(14, 165, 233),
                "U",
                dark,
                fgPrimary,
                fgMuted));
            Grid.SetRow(navStack, 0);
            sidebarGrid.Children.Add(navStack);

            // Sidebar bottom quick actions + always-accessible Dock position switcher
            StackPanel sidebarFooter = new StackPanel();
            sidebarFooter.Margin = new Thickness(0, 10, 0, 0);
            Border sideDivider = new Border();
            sideDivider.Height = 1;
            sideDivider.Background = hairline;
            sideDivider.Margin = new Thickness(2, 0, 2, 10);
            sidebarFooter.Children.Add(sideDivider);

            Grid quickPosHeader = new Grid();
            quickPosHeader.Margin = new Thickness(2, 0, 2, 6);
            quickPosHeader.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            quickPosHeader.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });

            TextBlock quickPosLabel = new TextBlock();
            quickPosLabel.Text = "Dock-positie";
            quickPosLabel.FontSize = 11;
            quickPosLabel.FontWeight = FontWeights.SemiBold;
            quickPosLabel.Foreground = fgSecondary;
            Grid.SetColumn(quickPosLabel, 0);
            quickPosHeader.Children.Add(quickPosLabel);

            TextBlock quickPosMargin = new TextBlock();
            quickPosMargin.Text = Math.Max(12, (int)Math.Round(_settings.EdgeOffset)) + "px marge";
            quickPosMargin.FontSize = 10;
            quickPosMargin.Foreground = fgMuted;
            quickPosMargin.VerticalAlignment = VerticalAlignment.Center;
            Grid.SetColumn(quickPosMargin, 1);
            quickPosHeader.Children.Add(quickPosMargin);
            sidebarFooter.Children.Add(quickPosHeader);

            Border quickPosCtrl = CreateSegmentedControl(
                new string[] { "Left", "Bottom", "Top", "Right" },
                new string[] { "Links", "Onder", "Boven", "Rechts" },
                _settings.Placement.ToString(),
                dark,
                fgPrimary,
                fgMuted,
                delegate(string val)
                {
                    DockPlacement nextPlacement = DockPlacement.Bottom;
                    if (val == "Left") nextPlacement = DockPlacement.Left;
                    else if (val == "Right") nextPlacement = DockPlacement.Right;
                    else if (val == "Top") nextPlacement = DockPlacement.Top;
                    _settings.Placement = nextPlacement;
                    if (_settings.EdgeOffset < 12.0)
                    {
                        _settings.EdgeOffset = 12.0;
                    }
                    _onApplySettings(_settings, false);
                    RebuildUi();
                });
            quickPosCtrl.HorizontalAlignment = HorizontalAlignment.Stretch;
            quickPosCtrl.Margin = new Thickness(0, 0, 0, 10);
            sidebarFooter.Children.Add(quickPosCtrl);

            sidebarFooter.Children.Add(CreateSidebarActionButton(
                "+ Applicatie toevoegen...",
                dark,
                fgPrimary,
                accentBrush,
                true,
                delegate { _onOpenAppPicker(); }));

            sidebarFooter.Children.Add(CreateSidebarActionButton(
                "Standaard Liquid Glass",
                dark,
                fgSecondary,
                hairline,
                false,
                delegate
                {
                    ApplyLiquidGlassPreset();
                    _onApplySettings(_settings, false);
                    RebuildUi();
                }));

            sidebarFooter.Children.Add(CreateSidebarActionButton(
                "MacDock afsluiten",
                dark,
                new SolidColorBrush(Color.FromRgb(248, 113, 113)),
                hairline,
                false,
                delegate { _onExitApp(); }));

            Grid.SetRow(sidebarFooter, 1);
            sidebarGrid.Children.Add(sidebarFooter);

            sidebar.Child = sidebarGrid;
            Grid.SetColumn(sidebar, 0);
            workspace.Children.Add(sidebar);

            // Right Main Panel (Pinned Live Mini-Dock Preview + Scrollable Grouped Cards)
            Grid rightPane = new Grid();
            rightPane.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
            rightPane.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });

            bool showPreview = (_activeTab == "style" || _activeTab == "shape");
            if (showPreview)
            {
                Border previewStage = BuildLivePreviewStage(dark, hairline);
                Grid.SetRow(previewStage, 0);
                rightPane.Children.Add(previewStage);
                RefreshLivePreview();
            }

            ScrollViewer scroller = new ScrollViewer();
            scroller.VerticalScrollBarVisibility = ScrollBarVisibility.Auto;
            scroller.HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled;
            scroller.Padding = new Thickness(20, 16, 14, 20);
            Style tahoeScrollStyle = CreateTahoeScrollBarStyle(dark);
            if (tahoeScrollStyle != null)
            {
                scroller.Resources[typeof(ScrollBar)] = tahoeScrollStyle;
            }
            _bodyScroller = scroller;

            StackPanel body = new StackPanel();
            if (_activeTab == "style")
            {
                BuildStyleTab(body, dark, cardBg, cardHoverBg, hairline, fgPrimary, fgSecondary, fgMuted, accentBrush);
            }
            else if (_activeTab == "shape")
            {
                BuildShapeTab(body, dark, cardBg, hairline, fgPrimary, fgSecondary, fgMuted, accentBrush);
            }
            else if (_activeTab == "monitors")
            {
                BuildMonitorsTab(body, dark, cardBg, hairline, fgPrimary, fgSecondary, fgMuted, accentBrush);
            }
            else if (_activeTab == "updates")
            {
                BuildUpdatesTab(body, dark, cardBg, hairline, fgPrimary, fgSecondary, fgMuted, accentBrush);
            }
            else
            {
                BuildSystemTab(body, dark, cardBg, hairline, fgPrimary, fgSecondary, fgMuted, accentBrush);
            }

            scroller.Content = body;
            Grid.SetRow(scroller, 1);
            rightPane.Children.Add(scroller);

            Grid.SetColumn(rightPane, 1);
            workspace.Children.Add(rightPane);

            Grid.SetRow(workspace, 1);
            shell.Children.Add(workspace);
            shell.Children.Add(topSpecular);

            windowFrame.Child = shell;
            outerHost.Children.Add(windowFrame);
            Content = outerHost;

            if (prevScrollOffset > 0)
            {
                scroller.ScrollToVerticalOffset(prevScrollOffset);
            }
        }

        private Border BuildLivePreviewStage(bool dark, Brush hairline)
        {
            Border stage = new Border();
            stage.Height = 132;
            stage.BorderBrush = hairline;
            stage.BorderThickness = new Thickness(0, 0, 0, 1);
            stage.ClipToBounds = true;

            LinearGradientBrush wpBg = new LinearGradientBrush();
            wpBg.StartPoint = new Point(0, 0);
            wpBg.EndPoint = new Point(1, 1);
            if (dark)
            {
                wpBg.GradientStops.Add(new GradientStop(Color.FromRgb(10, 23, 52), 0.0));
                wpBg.GradientStops.Add(new GradientStop(Color.FromRgb(20, 58, 114), 0.52));
                wpBg.GradientStops.Add(new GradientStop(Color.FromRgb(30, 96, 168), 1.0));
            }
            else
            {
                wpBg.GradientStops.Add(new GradientStop(Color.FromRgb(219, 234, 254), 0.0));
                wpBg.GradientStops.Add(new GradientStop(Color.FromRgb(186, 220, 254), 0.52));
                wpBg.GradientStops.Add(new GradientStop(Color.FromRgb(147, 197, 253), 1.0));
            }
            stage.Background = wpBg;

            Grid stageGrid = new Grid();

            // Soft ambient orb behind mini-Dock so translucent refraction reads clearly
            System.Windows.Shapes.Ellipse ambientOrb = new System.Windows.Shapes.Ellipse();
            ambientOrb.Width = 280;
            ambientOrb.Height = 120;
            ambientOrb.HorizontalAlignment = HorizontalAlignment.Center;
            ambientOrb.VerticalAlignment = VerticalAlignment.Bottom;
            ambientOrb.Margin = new Thickness(0, 0, 0, -28);
            ambientOrb.IsHitTestVisible = false;
            RadialGradientBrush orbBrush = new RadialGradientBrush();
            orbBrush.GradientStops.Add(new GradientStop(dark ? Color.FromArgb(100, 56, 189, 248) : Color.FromArgb(140, 255, 255, 255), 0.0));
            orbBrush.GradientStops.Add(new GradientStop(Color.FromArgb(0, 56, 189, 248), 1.0));
            ambientOrb.Fill = orbBrush;
            stageGrid.Children.Add(ambientOrb);

            // Top quiet metadata line (Zero-Pill discipline)
            Grid metaRow = new Grid();
            metaRow.VerticalAlignment = VerticalAlignment.Top;
            metaRow.Margin = new Thickness(16, 10, 16, 0);
            metaRow.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            metaRow.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });

            _previewMetaLeft = new TextBlock();
            _previewMetaLeft.FontSize = 11;
            _previewMetaLeft.FontWeight = FontWeights.Medium;
            _previewMetaLeft.Foreground = new SolidColorBrush(dark ? Color.FromArgb(215, 255, 255, 255) : Color.FromArgb(205, 15, 23, 42));
            Grid.SetColumn(_previewMetaLeft, 0);
            metaRow.Children.Add(_previewMetaLeft);

            _previewMetaRight = new TextBlock();
            _previewMetaRight.FontSize = 10.5;
            _previewMetaRight.FontFamily = new FontFamily("Consolas");
            _previewMetaRight.Foreground = new SolidColorBrush(dark ? Color.FromArgb(190, 226, 232, 240) : Color.FromArgb(175, 15, 23, 42));
            Grid.SetColumn(_previewMetaRight, 1);
            metaRow.Children.Add(_previewMetaRight);

            stageGrid.Children.Add(metaRow);

            // Live Mini-Dock Surface
            _previewDockOuter = new Border();
            _previewDockOuter.HorizontalAlignment = HorizontalAlignment.Center;
            _previewDockOuter.VerticalAlignment = VerticalAlignment.Bottom;
            _previewDockOuter.Margin = new Thickness(0, 0, 0, 10);

            _previewDockSurface = new Border();
            Grid dockLayer = new Grid();

            _previewLiquidOverlay = new Border();
            _previewLiquidOverlay.IsHitTestVisible = false;

            _previewIconsPanel = new StackPanel();
            _previewIconsPanel.Orientation = Orientation.Horizontal;
            _previewIconsPanel.HorizontalAlignment = HorizontalAlignment.Center;
            _previewIconsPanel.VerticalAlignment = VerticalAlignment.Center;

            dockLayer.Children.Add(_previewLiquidOverlay);
            dockLayer.Children.Add(_previewIconsPanel);
            _previewDockSurface.Child = dockLayer;
            _previewDockOuter.Child = _previewDockSurface;
            stageGrid.Children.Add(_previewDockOuter);

            stage.Child = stageGrid;
            return stage;
        }

        private void RefreshLivePreview()
        {
            if (_previewDockSurface == null || _previewIconsPanel == null) return;

            bool dark = _settings.DarkMode;
            string material = (_settings.GlassMaterial ?? "liquid-glass").ToLowerInvariant();
            bool isLiquid = (material == "liquid-glass");
            bool isSolid = (material == "solid");

            string matLabel = isLiquid ? "Liquid Glass" : (isSolid ? "Effen" : "Matglas");
            string placeLabel = _settings.Placement == DockPlacement.Left
                ? "Links"
                : (_settings.Placement == DockPlacement.Right
                    ? "Rechts"
                    : (_settings.Placement == DockPlacement.Top ? "Bovenkant" : "Onderkant"));

            if (_previewMetaLeft != null)
            {
                _previewMetaLeft.Text = string.Format("Live Dock-voorbeeld  ·  {0}  ·  {1}", matLabel, placeLabel);
            }
            if (_previewMetaRight != null)
            {
                _previewMetaRight.Text = string.Format("{0}px  ·  R{1}  ·  {2}%", (int)Math.Round(_settings.IconSize), (int)Math.Round(_settings.CornerRadius), (int)Math.Round(_settings.Opacity * 100));
            }

            double scaledRadius = Math.Round(_settings.CornerRadius * 0.72);
            double scaledEdge = Math.Max(4, Math.Round(_settings.EdgeOffset * 0.55));
            double scaledPadX = Math.Max(8, Math.Round(_settings.DockPadding * 0.9));
            double scaledPadY = Math.Max(5, Math.Round(_settings.DockPadding * 0.55));
            double scaledGap = Math.Max(3, Math.Round(_settings.IconSpacing * 0.65));
            double scaledIcon = Math.Max(22, Math.Min(36, Math.Round(_settings.IconSize * 0.52)));

            _previewDockOuter.Margin = new Thickness(0, 0, 0, scaledEdge);
            _previewDockSurface.CornerRadius = new CornerRadius(scaledRadius);
            _previewDockSurface.Padding = new Thickness(scaledPadX, scaledPadY, scaledPadX, scaledPadY);

            Color tintColor = ResolveNativeTintColor(_settings.DockTint, _settings.CustomTintHex, dark);
            byte surfaceAlpha = (byte)DockItemIdentity.Clamp(
                Math.Round((isSolid ? Math.Max(0.88, _settings.Opacity) : (isLiquid ? Math.Min(0.42, _settings.Opacity * 0.56) : _settings.Opacity)) * 255.0),
                60,
                245);

            if (isLiquid)
            {
                LinearGradientBrush lg = new LinearGradientBrush();
                lg.StartPoint = new Point(0, 0);
                lg.EndPoint = new Point(0.25, 1);
                lg.GradientStops.Add(new GradientStop(Color.FromArgb(dark ? (byte)76 : (byte)145, 255, 255, 255), 0.0));
                lg.GradientStops.Add(new GradientStop(Color.FromArgb((byte)Math.Max(34, (int)(surfaceAlpha * 0.52)), tintColor.R, tintColor.G, tintColor.B), 0.52));
                lg.GradientStops.Add(new GradientStop(Color.FromArgb(dark ? (byte)54 : (byte)120, 186, 230, 253), 1.0));
                _previewDockSurface.Background = lg;
            }
            else
            {
                _previewDockSurface.Background = new SolidColorBrush(Color.FromArgb(surfaceAlpha, tintColor.R, tintColor.G, tintColor.B));
            }

            string bStyle = (_settings.BorderStyle ?? "crisp").ToLowerInvariant();
            if (bStyle == "none")
            {
                _previewDockSurface.BorderThickness = new Thickness(0);
            }
            else
            {
                _previewDockSurface.BorderThickness = new Thickness(1);
                if (bStyle == "accent")
                {
                    _previewDockSurface.BorderBrush = new SolidColorBrush(Color.FromArgb(185, 56, 189, 248));
                }
                else if (bStyle == "crisp")
                {
                    _previewDockSurface.BorderBrush = new SolidColorBrush(isLiquid ? Color.FromArgb(195, 255, 255, 255) : (dark ? Color.FromArgb(115, 255, 255, 255) : Color.FromArgb(80, 15, 23, 42)));
                }
                else
                {
                    _previewDockSurface.BorderBrush = new SolidColorBrush(isLiquid ? Color.FromArgb(125, 255, 255, 255) : (dark ? Color.FromArgb(55, 255, 255, 255) : Color.FromArgb(40, 15, 23, 42)));
                }
            }

            string sStyle = (_settings.ShadowIntensity ?? "soft").ToLowerInvariant();
            if (sStyle == "none")
            {
                _previewDockSurface.Effect = null;
            }
            else
            {
                _previewDockSurface.Effect = new DropShadowEffect
                {
                    Color = isLiquid ? Color.FromRgb(4, 16, 40) : Colors.Black,
                    BlurRadius = sStyle == "deep" ? 24 : 14,
                    ShadowDepth = sStyle == "deep" ? 6 : 3,
                    Opacity = sStyle == "deep" ? 0.52 : 0.34
                };
            }

            if (_previewLiquidOverlay != null)
            {
                if (isLiquid)
                {
                    _previewLiquidOverlay.Visibility = Visibility.Visible;
                    _previewLiquidOverlay.CornerRadius = new CornerRadius(Math.Max(0, scaledRadius - 1));
                    _previewLiquidOverlay.Margin = new Thickness(-scaledPadX + 1, -scaledPadY + 1, -scaledPadX + 1, -scaledPadY + 1);
                    LinearGradientBrush sheen = new LinearGradientBrush();
                    sheen.StartPoint = new Point(0, 0);
                    sheen.EndPoint = new Point(0, 1);
                    sheen.GradientStops.Add(new GradientStop(Color.FromArgb(125, 255, 255, 255), 0.0));
                    sheen.GradientStops.Add(new GradientStop(Color.FromArgb(20, 255, 255, 255), 0.45));
                    sheen.GradientStops.Add(new GradientStop(Color.FromArgb(0, 255, 255, 255), 1.0));
                    _previewLiquidOverlay.Background = sheen;
                    LinearGradientBrush rim = new LinearGradientBrush();
                    rim.StartPoint = new Point(0, 0);
                    rim.EndPoint = new Point(1, 0);
                    rim.GradientStops.Add(new GradientStop(Color.FromArgb(135, 125, 211, 252), 0.0));
                    rim.GradientStops.Add(new GradientStop(Color.FromArgb(65, 255, 255, 255), 0.5));
                    rim.GradientStops.Add(new GradientStop(Color.FromArgb(120, 232, 121, 249), 1.0));
                    _previewLiquidOverlay.BorderBrush = rim;
                    _previewLiquidOverlay.BorderThickness = new Thickness(1);
                }
                else
                {
                    _previewLiquidOverlay.Visibility = Visibility.Collapsed;
                }
            }

            // Rebuild miniature Dock app tiles + running indicators
            _previewIconsPanel.Children.Clear();
            Color[] tileTops = new Color[]
            {
                Color.FromRgb(56, 189, 248),
                Color.FromRgb(59, 130, 246),
                Color.FromRgb(52, 211, 153),
                Color.FromRgb(167, 139, 250),
                Color.FromRgb(100, 116, 139)
            };
            Color[] tileBottoms = new Color[]
            {
                Color.FromRgb(2, 132, 199),
                Color.FromRgb(29, 78, 216),
                Color.FromRgb(5, 150, 105),
                Color.FromRgb(109, 40, 217),
                Color.FromRgb(51, 65, 85)
            };
            bool[] runningFlags = new bool[] { true, true, false, true, false };
            Color indColor = ResolveNativeIndicatorColor(_settings.IndicatorColor, dark);
            string indStyle = (_settings.IndicatorStyle ?? "glow").ToLowerInvariant();

            for (int i = 0; i < tileTops.Length; i++)
            {
                StackPanel slot = new StackPanel();
                slot.VerticalAlignment = VerticalAlignment.Center;
                slot.Margin = new Thickness(i == 0 ? 0 : scaledGap, 0, 0, 0);

                Border tileFrame = new Border();
                double frameSize = scaledIcon + (_settings.ShowIconBackgrounds ? 6 : 0);
                tileFrame.Width = frameSize;
                tileFrame.Height = frameSize;
                tileFrame.CornerRadius = new CornerRadius(Math.Max(6, Math.Round(frameSize * 0.26)));
                if (_settings.ShowIconBackgrounds)
                {
                    tileFrame.Background = new SolidColorBrush(dark ? Color.FromArgb(42, 255, 255, 255) : Color.FromArgb(30, 15, 23, 42));
                    tileFrame.BorderBrush = new SolidColorBrush(dark ? Color.FromArgb(65, 255, 255, 255) : Color.FromArgb(45, 15, 23, 42));
                    tileFrame.BorderThickness = new Thickness(1);
                }

                Border iconSquircle = new Border();
                iconSquircle.Width = scaledIcon;
                iconSquircle.Height = scaledIcon;
                iconSquircle.CornerRadius = new CornerRadius(Math.Max(5, Math.Round(scaledIcon * 0.25)));
                LinearGradientBrush iconGrad = new LinearGradientBrush(tileTops[i], tileBottoms[i], 45.0);
                iconSquircle.Background = iconGrad;
                iconSquircle.BorderBrush = new SolidColorBrush(Color.FromArgb(90, 255, 255, 255));
                iconSquircle.BorderThickness = new Thickness(0.8);
                tileFrame.Child = iconSquircle;
                slot.Children.Add(tileFrame);

                if (_settings.ShowRunningIndicators)
                {
                    Border indicator = new Border();
                    indicator.HorizontalAlignment = HorizontalAlignment.Center;
                    indicator.Margin = new Thickness(0, 3, 0, 0);
                    indicator.Opacity = runningFlags[i] ? 1.0 : 0.0;
                    indicator.Background = new SolidColorBrush(indColor);
                    if (indStyle == "pill")
                    {
                        indicator.Width = 11;
                        indicator.Height = 2.5;
                        indicator.CornerRadius = new CornerRadius(1.5);
                    }
                    else if (indStyle == "glow")
                    {
                        indicator.Width = 5;
                        indicator.Height = 5;
                        indicator.CornerRadius = new CornerRadius(2.5);
                        indicator.Effect = new DropShadowEffect
                        {
                            Color = indColor,
                            BlurRadius = 7,
                            ShadowDepth = 0,
                            Opacity = 0.95
                        };
                    }
                    else
                    {
                        indicator.Width = 4;
                        indicator.Height = 4;
                        indicator.CornerRadius = new CornerRadius(2);
                    }
                    slot.Children.Add(indicator);
                }

                _previewIconsPanel.Children.Add(slot);
            }
        }

        private void BuildStyleTab(
            StackPanel body,
            bool dark,
            Brush cardBg,
            Brush cardHoverBg,
            Brush hairline,
            Brush fgPrimary,
            Brush fgSecondary,
            Brush fgMuted,
            Brush accentBrush)
        {
            body.Children.Add(CreateGroupHeading("Dock stijl-presets", fgSecondary));

            System.Windows.Controls.Primitives.UniformGrid presetGrid = new System.Windows.Controls.Primitives.UniformGrid();
            presetGrid.Columns = 3;
            presetGrid.Margin = new Thickness(0, 0, 0, 16);

            presetGrid.Children.Add(CreateVisualPresetCard(
                "Liquid Glass",
                "Helder glas & prismarand",
                _settings.GlassMaterial == "liquid-glass" && _settings.CornerRadius == 26,
                true,
                Color.FromRgb(15, 23, 42),
                12,
                Color.FromRgb(56, 189, 248),
                dark,
                cardBg,
                cardHoverBg,
                hairline,
                fgPrimary,
                fgMuted,
                accentBrush,
                delegate
                {
                    ApplyLiquidGlassPreset();
                    _onApplySettings(_settings, false);
                    RebuildUi();
                }));

            presetGrid.Children.Add(CreateVisualPresetCard(
                "macOS Matglas",
                "Klassiek gebalanceerd acryl",
                _settings.GlassMaterial == "frosted" && _settings.CornerRadius == 22 && _settings.DockTint == "auto",
                false,
                dark ? Color.FromRgb(22, 30, 48) : Color.FromRgb(245, 248, 255),
                10,
                dark ? Colors.White : Color.FromRgb(30, 41, 59),
                dark,
                cardBg,
                cardHoverBg,
                hairline,
                fgPrimary,
                fgMuted,
                accentBrush,
                delegate
                {
                    _settings.GlassMaterial = "frosted";
                    _settings.CornerRadius = 22;
                    _settings.EdgeOffset = 12;
                    _settings.IconSpacing = 6;
                    _settings.DockPadding = 10;
                    _settings.Opacity = 0.72;
                    _settings.DockTint = "auto";
                    _settings.BorderStyle = "subtle";
                    _settings.ShadowIntensity = "soft";
                    _settings.ShowIconBackgrounds = false;
                    _settings.IndicatorStyle = "dot";
                    _settings.IndicatorColor = "auto";
                    _onApplySettings(_settings, false);
                    RebuildUi();
                }));

            presetGrid.Children.Add(CreateVisualPresetCard(
                "Zwevende Pil",
                "Diepe schaduw & oceaan-tint",
                _settings.GlassMaterial == "frosted" && _settings.CornerRadius == 30,
                false,
                Color.FromRgb(15, 41, 74),
                14,
                Color.FromRgb(56, 189, 248),
                dark,
                cardBg,
                cardHoverBg,
                hairline,
                fgPrimary,
                fgMuted,
                accentBrush,
                delegate
                {
                    _settings.GlassMaterial = "frosted";
                    _settings.CornerRadius = 30;
                    _settings.EdgeOffset = 20;
                    _settings.IconSpacing = 10;
                    _settings.DockPadding = 12;
                    _settings.Opacity = 0.66;
                    _settings.DockTint = "ocean";
                    _settings.BorderStyle = "crisp";
                    _settings.ShadowIntensity = "deep";
                    _settings.ShowIconBackgrounds = true;
                    _settings.IndicatorStyle = "pill";
                    _settings.IndicatorColor = "sky";
                    _onApplySettings(_settings, false);
                    RebuildUi();
                }));

            presetGrid.Children.Add(CreateVisualPresetCard(
                "Strak & Compact",
                "Minimalistisch dicht aan rand",
                _settings.GlassMaterial == "solid" && _settings.CornerRadius == 10,
                false,
                Color.FromRgb(12, 16, 26),
                5,
                Colors.White,
                dark,
                cardBg,
                cardHoverBg,
                hairline,
                fgPrimary,
                fgMuted,
                accentBrush,
                delegate
                {
                    _settings.GlassMaterial = "solid";
                    _settings.CornerRadius = 10;
                    _settings.EdgeOffset = 4;
                    _settings.IconSpacing = 4;
                    _settings.DockPadding = 6;
                    _settings.Opacity = 0.88;
                    _settings.DockTint = "obsidian";
                    _settings.BorderStyle = "crisp";
                    _settings.ShadowIntensity = "none";
                    _settings.ShowIconBackgrounds = false;
                    _settings.IndicatorStyle = "pill";
                    _settings.IndicatorColor = "auto";
                    _onApplySettings(_settings, false);
                    RebuildUi();
                }));

            presetGrid.Children.Add(CreateVisualPresetCard(
                "Matte Studio",
                "Obsidiaan met accentrand",
                _settings.GlassMaterial == "solid" && _settings.CornerRadius == 16,
                false,
                Color.FromRgb(9, 13, 22),
                8,
                Color.FromRgb(52, 211, 153),
                dark,
                cardBg,
                cardHoverBg,
                hairline,
                fgPrimary,
                fgMuted,
                accentBrush,
                delegate
                {
                    _settings.GlassMaterial = "solid";
                    _settings.CornerRadius = 16;
                    _settings.EdgeOffset = 14;
                    _settings.IconSpacing = 8;
                    _settings.DockPadding = 10;
                    _settings.Opacity = 0.94;
                    _settings.DockTint = "obsidian";
                    _settings.BorderStyle = "accent";
                    _settings.ShadowIntensity = "deep";
                    _settings.ShowIconBackgrounds = true;
                    _settings.IndicatorStyle = "glow";
                    _settings.IndicatorColor = "emerald";
                    _onApplySettings(_settings, false);
                    RebuildUi();
                }));

            presetGrid.Children.Add(CreateVisualPresetCard(
                "Middernacht Glas",
                "Diep oceaan Liquid Glass",
                _settings.GlassMaterial == "liquid-glass" && _settings.DockTint == "ocean",
                true,
                Color.FromRgb(15, 41, 74),
                11,
                Color.FromRgb(56, 189, 248),
                dark,
                cardBg,
                cardHoverBg,
                hairline,
                fgPrimary,
                fgMuted,
                accentBrush,
                delegate
                {
                    _settings.GlassMaterial = "liquid-glass";
                    _settings.CornerRadius = 24;
                    _settings.EdgeOffset = 14;
                    _settings.IconSpacing = 8;
                    _settings.DockPadding = 10;
                    _settings.Opacity = 0.56;
                    _settings.DockTint = "ocean";
                    _settings.BorderStyle = "accent";
                    _settings.ShadowIntensity = "deep";
                    _settings.ShowIconBackgrounds = true;
                    _settings.IndicatorStyle = "glow";
                    _settings.IndicatorColor = "sky";
                    _onApplySettings(_settings, false);
                    RebuildUi();
                }));

            body.Children.Add(presetGrid);

            // Grouped Card: Glass Material, Tint, Border, Shadow
            body.Children.Add(CreateGroupHeading("Glasmateriaal & oppervlak", fgSecondary));
            StackPanel surfaceCardRows = new StackPanel();

            surfaceCardRows.Children.Add(CreateSettingRow(
                "Glaseffect & materiaal",
                "Helder Liquid Glass met prismarand, matglas of effen.",
                CreateSegmentedControl(
                    new string[] { "liquid-glass", "frosted", "solid" },
                    new string[] { "Liquid Glass", "Matglas", "Effen" },
                    _settings.GlassMaterial ?? "liquid-glass",
                    dark,
                    fgPrimary,
                    fgMuted,
                    delegate(string val)
                    {
                        _settings.GlassMaterial = val;
                        _onApplySettings(_settings, false);
                        RebuildUi();
                    }),
                fgPrimary,
                fgMuted));

            surfaceCardRows.Children.Add(CreateHairline(hairline));

            // Circular tint swatches + HEX
            StackPanel tintBlock = new StackPanel();
            tintBlock.Margin = new Thickness(14, 12, 14, 12);

            TextBlock tintTitle = new TextBlock();
            tintTitle.Text = "Dock-achtergrondtint";
            tintTitle.FontSize = 12.5;
            tintTitle.FontWeight = FontWeights.Medium;
            tintTitle.Foreground = fgPrimary;
            tintBlock.Children.Add(tintTitle);

            WrapPanel swatchWrap = new WrapPanel();
            swatchWrap.Margin = new Thickness(0, 8, 0, 8);
            string[] tintIds = new string[] { "auto", "obsidian", "ocean", "emerald", "plum", "warm" };
            string[] tintLabels = new string[] { "Standaard", "Obsidiaan", "Oceaan", "Smaragd", "Nachtpaars", "Brons" };
            for (int i = 0; i < tintIds.Length; i++)
            {
                string capturedTint = tintIds[i];
                Color swColor = ResolveNativeTintColor(capturedTint, _settings.CustomTintHex, dark);
                swatchWrap.Children.Add(CreateColorSwatchChip(
                    tintLabels[i],
                    swColor,
                    string.Equals(_settings.DockTint, capturedTint, StringComparison.OrdinalIgnoreCase),
                    dark,
                    fgPrimary,
                    fgMuted,
                    accentBrush,
                    delegate
                    {
                        _settings.DockTint = capturedTint;
                        _onApplySettings(_settings, false);
                        RebuildUi();
                    }));
            }
            tintBlock.Children.Add(swatchWrap);

            // Custom HEX color row
            StackPanel hexRow = new StackPanel();
            hexRow.Orientation = Orientation.Horizontal;
            TextBlock hexLbl = new TextBlock();
            hexLbl.Text = "Eigen kleur (HEX)";
            hexLbl.FontSize = 11.5;
            hexLbl.Foreground = fgMuted;
            hexLbl.VerticalAlignment = VerticalAlignment.Center;
            hexLbl.Margin = new Thickness(0, 0, 10, 0);
            hexRow.Children.Add(hexLbl);

            Border hexWrap = new Border();
            hexWrap.CornerRadius = new CornerRadius(8);
            hexWrap.BorderBrush = hairline;
            hexWrap.BorderThickness = new Thickness(1);
            hexWrap.Background = new SolidColorBrush(dark ? Color.FromArgb(80, 0, 0, 0) : Color.FromArgb(200, 255, 255, 255));
            hexWrap.Padding = new Thickness(6, 3, 6, 3);
            hexWrap.Margin = new Thickness(0, 0, 8, 0);

            TextBox hexInput = new TextBox();
            hexInput.Text = string.IsNullOrWhiteSpace(_settings.CustomTintHex) ? "#141924" : _settings.CustomTintHex;
            hexInput.Width = 76;
            hexInput.Background = Brushes.Transparent;
            hexInput.BorderThickness = new Thickness(0);
            hexInput.Foreground = fgPrimary;
            hexInput.CaretBrush = fgPrimary;
            hexInput.FontFamily = new FontFamily("Consolas");
            hexInput.FontSize = 12;
            hexWrap.Child = hexInput;
            hexRow.Children.Add(hexWrap);

            Border applyHex = CreateGlassPillAction(
                "Toepassen",
                dark,
                fgPrimary,
                string.Equals(_settings.DockTint, "custom", StringComparison.OrdinalIgnoreCase) ? accentBrush : hairline,
                delegate
                {
                    string cleanHex = (hexInput.Text ?? "").Trim();
                    if (!cleanHex.StartsWith("#")) cleanHex = "#" + cleanHex;
                    if (cleanHex.Length == 7)
                    {
                        _settings.CustomTintHex = cleanHex;
                        _settings.DockTint = "custom";
                        _onApplySettings(_settings, false);
                        RebuildUi();
                    }
                });
            hexRow.Children.Add(applyHex);
            tintBlock.Children.Add(hexRow);
            surfaceCardRows.Children.Add(tintBlock);

            surfaceCardRows.Children.Add(CreateHairline(hairline));

            surfaceCardRows.Children.Add(CreateSettingRow(
                "Randstijl",
                "Omlijning van de zwevende Dock-balk.",
                CreateSegmentedControl(
                    new string[] { "none", "subtle", "crisp", "accent" },
                    new string[] { "Geen", "Subtiel", "Helder", "Accent" },
                    _settings.BorderStyle ?? "crisp",
                    dark,
                    fgPrimary,
                    fgMuted,
                    delegate(string val)
                    {
                        _settings.BorderStyle = val;
                        _onApplySettings(_settings, false);
                        RebuildUi();
                    }),
                fgPrimary,
                fgMuted));

            surfaceCardRows.Children.Add(CreateHairline(hairline));

            surfaceCardRows.Children.Add(CreateSettingRow(
                "Schaduwsterkte",
                "Diepte van de zwevende slagschaduw onder de Dock.",
                CreateSegmentedControl(
                    new string[] { "none", "soft", "deep" },
                    new string[] { "Geen", "Zacht", "Diep" },
                    _settings.ShadowIntensity ?? "soft",
                    dark,
                    fgPrimary,
                    fgMuted,
                    delegate(string val)
                    {
                        _settings.ShadowIntensity = val;
                        _onApplySettings(_settings, false);
                        RebuildUi();
                    }),
                fgPrimary,
                fgMuted));

            surfaceCardRows.Children.Add(CreateHairline(hairline));

            surfaceCardRows.Children.Add(CreateSettingRow(
                "Kleurenthema",
                "Donkere of lichte glasuitstraling voor Dock en Instellingen.",
                CreateSegmentedControl(
                    new string[] { "dark", "light" },
                    new string[] { "Donker", "Licht" },
                    _settings.DarkMode ? "dark" : "light",
                    dark,
                    fgPrimary,
                    fgMuted,
                    delegate(string val)
                    {
                        _settings.DarkMode = (val == "dark");
                        _onApplySettings(_settings, false);
                        RebuildUi();
                    }),
                fgPrimary,
                fgMuted));

            body.Children.Add(CreateGroupCard(surfaceCardRows, cardBg, hairline, dark));
        }

        private void BuildShapeTab(
            StackPanel body,
            bool dark,
            Brush cardBg,
            Brush hairline,
            Brush fgPrimary,
            Brush fgSecondary,
            Brush fgMuted,
            Brush accentBrush)
        {
            body.Children.Add(CreateGroupHeading("Vorm, grootte & tussenruimte", fgSecondary));

            StackPanel geoCardRows = new StackPanel();
            System.Windows.Controls.Primitives.UniformGrid sliderGrid = new System.Windows.Controls.Primitives.UniformGrid();
            sliderGrid.Columns = 2;
            sliderGrid.Margin = new Thickness(14, 14, 14, 6);

            sliderGrid.Children.Add(CreateTahoeSliderRow(
                "Pictogramgrootte",
                40,
                72,
                2,
                _settings.IconSize,
                delegate(double v) { return ((int)Math.Round(v)) + " px"; },
                dark,
                fgPrimary,
                fgMuted,
                accentBrush,
                delegate(double v)
                {
                    _settings.IconSize = Math.Round(v);
                    _onApplySettings(_settings, false);
                    RefreshLivePreview();
                }));

            sliderGrid.Children.Add(CreateTahoeSliderRow(
                "Hoekradius",
                0,
                32,
                2,
                _settings.CornerRadius,
                delegate(double v) { return ((int)Math.Round(v)) + " px"; },
                dark,
                fgPrimary,
                fgMuted,
                accentBrush,
                delegate(double v)
                {
                    _settings.CornerRadius = Math.Round(v);
                    _onApplySettings(_settings, false);
                    RefreshLivePreview();
                }));

            sliderGrid.Children.Add(CreateTahoeSliderRow(
                "Afstand tot schermrand",
                0,
                32,
                2,
                _settings.EdgeOffset,
                delegate(double v) { return ((int)Math.Round(v)) + " px"; },
                dark,
                fgPrimary,
                fgMuted,
                accentBrush,
                delegate(double v)
                {
                    _settings.EdgeOffset = Math.Round(v);
                    _onApplySettings(_settings, false);
                    RefreshLivePreview();
                }));

            sliderGrid.Children.Add(CreateTahoeSliderRow(
                "Pictogramafstand",
                2,
                18,
                2,
                _settings.IconSpacing,
                delegate(double v) { return ((int)Math.Round(v)) + " px"; },
                dark,
                fgPrimary,
                fgMuted,
                accentBrush,
                delegate(double v)
                {
                    _settings.IconSpacing = Math.Round(v);
                    _onApplySettings(_settings, false);
                    RefreshLivePreview();
                }));

            sliderGrid.Children.Add(CreateTahoeSliderRow(
                "Binnenmarge (Padding)",
                4,
                18,
                2,
                _settings.DockPadding,
                delegate(double v) { return ((int)Math.Round(v)) + " px"; },
                dark,
                fgPrimary,
                fgMuted,
                accentBrush,
                delegate(double v)
                {
                    _settings.DockPadding = Math.Round(v);
                    _onApplySettings(_settings, false);
                    RefreshLivePreview();
                }));

            sliderGrid.Children.Add(CreateTahoeSliderRow(
                "Achtergrond dekking",
                40,
                96,
                2,
                Math.Round(_settings.Opacity * 100),
                delegate(double v) { return ((int)Math.Round(v)) + "%"; },
                dark,
                fgPrimary,
                fgMuted,
                accentBrush,
                delegate(double v)
                {
                    _settings.Opacity = v / 100.0;
                    _onApplySettings(_settings, false);
                    RefreshLivePreview();
                }));

            geoCardRows.Children.Add(sliderGrid);
            body.Children.Add(CreateGroupCard(geoCardRows, cardBg, hairline, dark));

            // Grouped Card: Indicators & Magnification
            body.Children.Add(CreateGroupHeading("Pictogramstijl & actieve indicatoren", fgSecondary));
            StackPanel iconCardRows = new StackPanel();

            iconCardRows.Children.Add(CreateToggleRow(
                "Pictogramkaders tonen",
                "Plaatst een subtiel afgerond glaskader achter elk app-pictogram.",
                _settings.ShowIconBackgrounds,
                dark,
                fgPrimary,
                fgMuted,
                accentBrush,
                delegate(bool nextVal)
                {
                    _settings.ShowIconBackgrounds = nextVal;
                    _onApplySettings(_settings, false);
                    RebuildUi();
                }));

            iconCardRows.Children.Add(CreateHairline(hairline));

            iconCardRows.Children.Add(CreateToggleRow(
                "Actieve-app indicatoren",
                "Toont een indicator onder geopende Windows-vensters.",
                _settings.ShowRunningIndicators,
                dark,
                fgPrimary,
                fgMuted,
                accentBrush,
                delegate(bool nextVal)
                {
                    _settings.ShowRunningIndicators = nextVal;
                    _onApplySettings(_settings, false);
                    RebuildUi();
                }));

            if (_settings.ShowRunningIndicators)
            {
                iconCardRows.Children.Add(CreateHairline(hairline));
                iconCardRows.Children.Add(CreateSettingRow(
                    "Indicatorvorm",
                    "Stijl van de actieve-app markering onder iconen.",
                    CreateSegmentedControl(
                        new string[] { "dot", "pill", "glow" },
                        new string[] { "Puntje", "Streepje", "Gloed" },
                        _settings.IndicatorStyle ?? "glow",
                        dark,
                        fgPrimary,
                        fgMuted,
                        delegate(string val)
                        {
                            _settings.IndicatorStyle = val;
                            _onApplySettings(_settings, false);
                            RebuildUi();
                        }),
                    fgPrimary,
                    fgMuted));

                iconCardRows.Children.Add(CreateHairline(hairline));

                StackPanel indColorBlock = new StackPanel();
                indColorBlock.Margin = new Thickness(14, 10, 14, 10);
                TextBlock indLbl = new TextBlock();
                indLbl.Text = "Indicatorkleur";
                indLbl.FontSize = 12.5;
                indLbl.FontWeight = FontWeights.Medium;
                indLbl.Foreground = fgPrimary;
                indColorBlock.Children.Add(indLbl);

                WrapPanel indWrap = new WrapPanel();
                indWrap.Margin = new Thickness(0, 8, 0, 2);
                string[] indIds = new string[] { "auto", "sky", "emerald", "amber", "rose" };
                string[] indLabels = new string[] { "Thema", "Blauw", "Groen", "Amber", "Koraal" };
                for (int i = 0; i < indIds.Length; i++)
                {
                    string capturedColor = indIds[i];
                    indWrap.Children.Add(CreateColorSwatchChip(
                        indLabels[i],
                        ResolveNativeIndicatorColor(capturedColor, dark),
                        string.Equals(_settings.IndicatorColor, capturedColor, StringComparison.OrdinalIgnoreCase),
                        dark,
                        fgPrimary,
                        fgMuted,
                        accentBrush,
                        delegate
                        {
                            _settings.IndicatorColor = capturedColor;
                            _onApplySettings(_settings, false);
                            RebuildUi();
                        }));
                }
                indColorBlock.Children.Add(indWrap);
                iconCardRows.Children.Add(indColorBlock);
            }

            iconCardRows.Children.Add(CreateHairline(hairline));

            iconCardRows.Children.Add(CreateToggleRow(
                "Vergroting bij aanwijzen",
                "Vloeiende macOS-vergroting wanneer de muis over de iconen beweegt.",
                _settings.Magnification,
                dark,
                fgPrimary,
                fgMuted,
                accentBrush,
                delegate(bool nextVal)
                {
                    _settings.Magnification = nextVal;
                    _onApplySettings(_settings, false);
                    RebuildUi();
                }));

            if (_settings.Magnification)
            {
                Border magWrap = new Border();
                magWrap.Padding = new Thickness(14, 0, 14, 6);
                magWrap.Child = CreateTahoeSliderRow(
                    "Vergrotingssterkte",
                    10,
                    65,
                    5,
                    Math.Round(_settings.MagnificationBoost * 100),
                    delegate(double v) { return "+" + ((int)Math.Round(v)) + "%"; },
                    dark,
                    fgPrimary,
                    fgMuted,
                    accentBrush,
                    delegate(double v)
                    {
                        _settings.MagnificationBoost = v / 100.0;
                        _onApplySettings(_settings, false);
                    });
                iconCardRows.Children.Add(magWrap);
            }

            body.Children.Add(CreateGroupCard(iconCardRows, cardBg, hairline, dark));
        }

        private void BuildMonitorsTab(
            StackPanel body,
            bool dark,
            Brush cardBg,
            Brush hairline,
            Brush fgPrimary,
            Brush fgSecondary,
            Brush fgMuted,
            Brush accentBrush)
        {
            body.Children.Add(CreateGroupHeading("Schermrand & plaatsing", fgSecondary));
            StackPanel placeRows = new StackPanel();
            string curPlace = _settings.Placement == DockPlacement.Left
                ? "Left"
                : (_settings.Placement == DockPlacement.Right
                    ? "Right"
                    : (_settings.Placement == DockPlacement.Top ? "Top" : "Bottom"));

            placeRows.Children.Add(CreateSettingRow(
                "Plaatsing op scherm",
                "Kies aan welke schermrand de zwevende MacDock verankerd wordt.",
                CreateSegmentedControl(
                    new string[] { "Bottom", "Top", "Left", "Right" },
                    new string[] { "Onder", "Boven", "Links", "Rechts" },
                    curPlace,
                    dark,
                    fgPrimary,
                    fgMuted,
                    delegate(string val)
                    {
                        if (val == "Left") _settings.Placement = DockPlacement.Left;
                        else if (val == "Right") _settings.Placement = DockPlacement.Right;
                        else if (val == "Top") _settings.Placement = DockPlacement.Top;
                        else _settings.Placement = DockPlacement.Bottom;
                        _onApplySettings(_settings, false);
                        RebuildUi();
                    }),
                fgPrimary,
                fgMuted));

            body.Children.Add(CreateGroupCard(placeRows, cardBg, hairline, dark));

            body.Children.Add(CreateGroupHeading("Multi-Monitor opstelling (Per-Monitor DPI)", fgSecondary));
            StackPanel monRows = new StackPanel();

            monRows.Children.Add(CreateToggleRow(
                "Op alle beeldschermen tonen",
                "Toont een gesynchroniseerde MacDock op elke aangesloten monitor.",
                _settings.ShowOnAllMonitors,
                dark,
                fgPrimary,
                fgMuted,
                accentBrush,
                delegate(bool nextVal)
                {
                    _settings.ShowOnAllMonitors = nextVal;
                    _onApplySettings(_settings, true);
                    RebuildUi();
                }));

            monRows.Children.Add(CreateHairline(hairline));

            StackPanel monList = new StackPanel();
            monList.Margin = new Thickness(14, 10, 14, 12);
            MonitorDescriptor resolvedMon = _monitorService.ResolveTargetMonitor(_settings.MonitorDeviceName);
            foreach (MonitorDescriptor mon in _monitorService.GetMonitors())
            {
                MonitorDescriptor capturedMon = mon;
                bool activeMon = _settings.ShowOnAllMonitors ||
                                 resolvedMon.DeviceName.Equals(capturedMon.DeviceName, StringComparison.OrdinalIgnoreCase);

                Border monCard = new Border();
                monCard.CornerRadius = new CornerRadius(11);
                monCard.Padding = new Thickness(12, 10, 12, 10);
                monCard.Margin = new Thickness(0, 0, 0, 8);
                monCard.Cursor = Cursors.Hand;
                monCard.BorderThickness = new Thickness(1);
                monCard.BorderBrush = activeMon ? accentBrush : hairline;
                monCard.Background = activeMon
                    ? new SolidColorBrush(dark ? Color.FromArgb(42, 56, 189, 248) : Color.FromArgb(26, 2, 132, 199))
                    : new SolidColorBrush(dark ? Color.FromArgb(14, 255, 255, 255) : Color.FromArgb(160, 255, 255, 255));

                Grid monGrid = new Grid();
                monGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
                monGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });

                TextBlock monLabel = new TextBlock();
                monLabel.Text = capturedMon.DisplayLabel;
                monLabel.FontSize = 12.5;
                monLabel.FontWeight = activeMon ? FontWeights.SemiBold : FontWeights.Normal;
                monLabel.Foreground = fgPrimary;
                Grid.SetColumn(monLabel, 0);
                monGrid.Children.Add(monLabel);

                TextBlock monState = new TextBlock();
                monState.Text = activeMon ? "Actief" : "Selecteer";
                monState.FontSize = 11;
                monState.Foreground = activeMon ? accentBrush : fgMuted;
                monState.VerticalAlignment = VerticalAlignment.Center;
                Grid.SetColumn(monState, 1);
                monGrid.Children.Add(monState);

                monCard.Child = monGrid;
                monCard.MouseLeftButtonUp += delegate(object s, MouseButtonEventArgs e)
                {
                    _settings.ShowOnAllMonitors = false;
                    _settings.MonitorDeviceName = capturedMon.DeviceName;
                    _onApplySettings(_settings, true);
                    RebuildUi();
                };
                monList.Children.Add(monCard);
            }
            monRows.Children.Add(monList);

            body.Children.Add(CreateGroupCard(monRows, cardBg, hairline, dark));
        }

        private void BuildSystemTab(
            StackPanel body,
            bool dark,
            Brush cardBg,
            Brush hairline,
            Brush fgPrimary,
            Brush fgSecondary,
            Brush fgMuted,
            Brush accentBrush)
        {
            body.Children.Add(CreateGroupHeading("Automatisch verbergen & animatie", fgSecondary));
            StackPanel autoHideRows = new StackPanel();

            autoHideRows.Children.Add(CreateToggleRow(
                "Automatisch verbergen (Auto-Hide)",
                "Schuift de Dock soepel weg tot je met de muis de schermrand aanraakt.",
                _settings.AutoHide,
                dark,
                fgPrimary,
                fgMuted,
                accentBrush,
                delegate(bool nextVal)
                {
                    _settings.AutoHide = nextVal;
                    _onApplySettings(_settings, false);
                    RebuildUi();
                }));

            autoHideRows.Children.Add(CreateHairline(hairline));

            string currentSpeedPreset = _settings.AutoHideDurationMs <= 200
                ? "180"
                : (_settings.AutoHideDurationMs <= 420 ? "320" : "520");

            autoHideRows.Children.Add(CreateSettingRow(
                "Transitiesnelheid verbergen",
                "Bepaalt hoe soepel de Dock in- en uitschuift langs de schermrand.",
                CreateSegmentedControl(
                    new string[] { "180", "320", "520" },
                    new string[] { "Snel", "Vloeiend", "Rustig" },
                    currentSpeedPreset,
                    dark,
                    fgPrimary,
                    fgMuted,
                    delegate(string val)
                    {
                        int parsedMs;
                        if (int.TryParse(val, out parsedMs))
                        {
                            _settings.AutoHideDurationMs = DockItemIdentity.ClampInt(parsedMs, 120, 700);
                            _onApplySettings(_settings, false);
                            RebuildUi();
                        }
                    }),
                fgPrimary,
                fgMuted));

            Border autoHideSliderPad = new Border();
            autoHideSliderPad.Padding = new Thickness(14, 0, 14, 12);
            autoHideSliderPad.Opacity = _settings.AutoHide ? 1.0 : 0.62;
            autoHideSliderPad.Child = CreateTahoeSliderRow(
                "Animatieduur",
                120,
                700,
                20,
                _settings.AutoHideDurationMs,
                delegate(double v)
                {
                    int ms = (int)Math.Round(v);
                    string lbl = ms <= 200 ? "Snel" : (ms <= 420 ? "Vloeiend" : "Rustig");
                    return lbl + " · " + ms + " ms";
                },
                dark,
                fgPrimary,
                fgMuted,
                accentBrush,
                delegate(double v)
                {
                    _settings.AutoHideDurationMs = DockItemIdentity.ClampInt((int)Math.Round(v), 120, 700);
                    _onApplySettings(_settings, false);
                });
            autoHideRows.Children.Add(autoHideSliderPad);

            body.Children.Add(CreateGroupCard(autoHideRows, cardBg, hairline, dark));

            body.Children.Add(CreateGroupHeading("Windows 11 Taakbalk-vervanger & Bovenbalk", fgSecondary));
            StackPanel taskbarRows = new StackPanel();

            taskbarRows.Children.Add(CreateToggleRow(
                "Originele Windows-taakbalk verbergen",
                "Verbergt de Windows-taakbalk op alle monitoren zolang MacDock draait. Herstelt automatisch bij afsluiten of via Ctrl+Shift+R.",
                _settings.HideWindowsTaskbar,
                dark,
                fgPrimary,
                fgMuted,
                accentBrush,
                delegate(bool nextVal)
                {
                    _settings.HideWindowsTaskbar = nextVal;
                    _onApplySettings(_settings, false);
                    RebuildUi();
                }));

            taskbarRows.Children.Add(CreateHairline(hairline));

            taskbarRows.Children.Add(CreateToggleRow(
                "macOS-bovenbalk tonen",
                "Toont een doorschijnende Liquid Glass-bovenbalk met actieve app, Wi-Fi/Geluid (Win+A), batterij en Nederlandse klok (Win+N).",
                _settings.ShowTopMenuBar,
                dark,
                fgPrimary,
                fgMuted,
                accentBrush,
                delegate(bool nextVal)
                {
                    _settings.ShowTopMenuBar = nextVal;
                    _onApplySettings(_settings, true);
                    RebuildUi();
                }));

            taskbarRows.Children.Add(CreateHairline(hairline));

            taskbarRows.Children.Add(CreateToggleRow(
                "Startmenu & Windows Zoeken op Dock",
                "Plaatst directe knoppen voor het Startmenu en Windows Zoeken links op de Dock.",
                _settings.ShowStartAndSearchOnDock,
                dark,
                fgPrimary,
                fgMuted,
                accentBrush,
                delegate(bool nextVal)
                {
                    _settings.ShowStartAndSearchOnDock = nextVal;
                    _onApplySettings(_settings, false);
                    RebuildUi();
                }));

            taskbarRows.Children.Add(CreateHairline(hairline));

            taskbarRows.Children.Add(CreateToggleRow(
                "Eigen MacDock-startmenu (vrij boven het Dock)",
                "Opent een eigen zwevend MacDock app-menu boven of naast het Dock zodat het Dock nooit wordt bedekt. Rechtsklik op Start opent altijd Windows Start.",
                _settings.UseMacDockStartMenu,
                dark,
                fgPrimary,
                fgMuted,
                accentBrush,
                delegate(bool nextVal)
                {
                    _settings.UseMacDockStartMenu = nextVal;
                    _onApplySettings(_settings, false);
                    RebuildUi();
                }));

            taskbarRows.Children.Add(CreateHairline(hairline));

            taskbarRows.Children.Add(CreateToggleRow(
                "Dock wegduiken bij Windows-menu's",
                "Schuift het Dock automatisch soepel weg zodra Windows Start (Win-toets), Zoeken (Win+S) of Snelle instellingen (Win+A/N) openen.",
                _settings.DuckDockForWindowsShellOverlays,
                dark,
                fgPrimary,
                fgMuted,
                accentBrush,
                delegate(bool nextVal)
                {
                    _settings.DuckDockForWindowsShellOverlays = nextVal;
                    _onApplySettings(_settings, false);
                    RebuildUi();
                }));

            taskbarRows.Children.Add(CreateHairline(hairline));

            taskbarRows.Children.Add(CreateToggleRow(
                "Alle open apps tonen op Dock",
                "Toont geopende, niet-vastgezette Windows-vensters in een eigen Dock-sectie om direct te wisselen, vast te zetten of te sluiten.",
                _settings.ShowRunningAppsSection,
                dark,
                fgPrimary,
                fgMuted,
                accentBrush,
                delegate(bool nextVal)
                {
                    _settings.ShowRunningAppsSection = nextVal;
                    _onApplySettings(_settings, false);
                    RebuildUi();
                }));

            taskbarRows.Children.Add(CreateHairline(hairline));

            taskbarRows.Children.Add(CreateToggleRow(
                "Echte Windows Prullenbak op Dock",
                "Toont de Prullenbak rechts op de Dock met itemteller, openen, legen en veilig losmaken van Dock-iconen via slepen.",
                _settings.ShowRecycleBinOnDock,
                dark,
                fgPrimary,
                fgMuted,
                accentBrush,
                delegate(bool nextVal)
                {
                    _settings.ShowRecycleBinOnDock = nextVal;
                    _onApplySettings(_settings, false);
                    RebuildUi();
                }));

            taskbarRows.Children.Add(CreateHairline(hairline));

            taskbarRows.Children.Add(CreateToggleRow(
                "Automatisch starten met Windows",
                "Start MacDock automatisch mee bij het inloggen in Windows (zonder beheerdersrechten).",
                _settings.StartWithWindows,
                dark,
                fgPrimary,
                fgMuted,
                accentBrush,
                delegate(bool nextVal)
                {
                    bool ok = StartupRegistryService.SetEnabled(nextVal);
                    _settings.StartWithWindows = ok ? nextVal : StartupRegistryService.IsEnabled();
                    _onApplySettings(_settings, false);
                    RebuildUi();
                }));

            taskbarRows.Children.Add(CreateHairline(hairline));

            taskbarRows.Children.Add(CreateSettingRow(
                "Noodherstel Windows-taakbalk",
                "Maakt de originele Windows-taakbalk direct weer zichtbaar op alle schermen (sneltoets: Ctrl+Shift+R).",
                CreateGlassPillAction("Taakbalk nu herstellen", dark, fgPrimary, hairline, delegate
                {
                    _onRestoreTaskbarNow();
                    RebuildUi();
                }),
                fgPrimary,
                fgMuted));

            body.Children.Add(CreateGroupCard(taskbarRows, cardBg, hairline, dark));

            body.Children.Add(CreateGroupHeading("Applicaties op de Dock", fgSecondary));
            StackPanel appRows = new StackPanel();
            appRows.Children.Add(CreateSettingRow(
                "Applicaties kiezen & toevoegen",
                "Doorzoek geinstalleerde Windows-apps of blader naar een .exe of .lnk snelkoppeling.",
                CreateGlassPillAction("+ Open app-kiezer", dark, Brushes.White, accentBrush, delegate { _onOpenAppPicker(); }, accentBrush),
                fgPrimary,
                fgMuted));
            body.Children.Add(CreateGroupCard(appRows, cardBg, hairline, dark));

            body.Children.Add(CreateGroupHeading("Configuratie & beheer", fgSecondary));
            StackPanel sysRows = new StackPanel();

            sysRows.Children.Add(CreateSettingRow(
                "Standaard Liquid Glass herstellen",
                "Zet glaseffect, randafstand, hoekradius en indicatoren terug op de aanbevolen waarden (je apps blijven behouden).",
                CreateGlassPillAction("Herstellen", dark, fgPrimary, hairline, delegate
                {
                    ApplyLiquidGlassPreset();
                    _onApplySettings(_settings, false);
                    RebuildUi();
                }),
                fgPrimary,
                fgMuted));

            sysRows.Children.Add(CreateHairline(hairline));

            sysRows.Children.Add(CreateSettingRow(
                "MacDock volledig afsluiten",
                "Sluit MacDock af en herstelt de originele Windows-taakbalk direct. Je instellingen blijven opgeslagen in %LocalAppData%\\\\MacDock.",
                CreateGlassPillAction("Afsluiten", dark, new SolidColorBrush(Color.FromRgb(248, 113, 113)), hairline, delegate { _onExitApp(); }),
                fgPrimary,
                fgMuted));

            body.Children.Add(CreateGroupCard(sysRows, cardBg, hairline, dark));
        }

        private void BuildUpdatesTab(
            StackPanel body,
            bool dark,
            Brush cardBg,
            Brush hairline,
            Brush fgPrimary,
            Brush fgSecondary,
            Brush fgMuted,
            Brush accentBrush)
        {
            UpdateCheckResult check = _getLatestUpdateResult != null ? _getLatestUpdateResult() : null;
            bool hasNewer = check != null && check.Success && check.Info != null && check.Info.IsNewer;

            body.Children.Add(CreateGroupHeading("Versie & software-update", fgSecondary));
            StackPanel verRows = new StackPanel();

            string statusTitle = hasNewer
                ? ("Update beschikbaar: MacDock v" + check.Info.Version)
                : ("MacDock v" + AppMetadata.Version + " (C# Windows 11)");
            string statusSubtitle;
            if (hasNewer)
            {
                string pub = string.IsNullOrWhiteSpace(check.Info.PublishedAt) ? "" : ("  •  Uitgebracht op " + check.Info.PublishedAt);
                statusSubtitle = "Geïnstalleerd: v" + AppMetadata.Version + pub + ". Geverifieerd via GitHub Releases & SHA-256.";
            }
            else if (check != null && check.Success && check.Info != null)
            {
                statusSubtitle = "Je gebruikt de nieuwste versie (laatste controle: " + check.CheckedAtUtc.ToLocalTime().ToString("HH:mm") + ").";
            }
            else if (check != null && !check.Success && !string.IsNullOrWhiteSpace(check.ErrorMessage))
            {
                statusSubtitle = check.ErrorMessage;
            }
            else
            {
                statusSubtitle = "Klik op 'Controleren op updates' om de nieuwste release en release info van GitHub op te halen.";
            }

            StackPanel actionRow = new StackPanel();
            actionRow.Orientation = Orientation.Horizontal;
            actionRow.VerticalAlignment = VerticalAlignment.Center;

            Border checkBtn = CreateGlassPillAction("Controleren", dark, fgPrimary, hairline, delegate
            {
                if (_onCheckForUpdates != null) _onCheckForUpdates(true);
            });
            checkBtn.Margin = new Thickness(0, 0, 8, 0);
            actionRow.Children.Add(checkBtn);

            Border openDialogBtn = CreateGlassPillAction(
                hasNewer ? "Nu updaten..." : "Release info",
                dark,
                hasNewer ? Brushes.White : fgPrimary,
                hasNewer ? accentBrush : hairline,
                delegate
                {
                    if (_onOpenUpdateWindow != null) _onOpenUpdateWindow();
                },
                hasNewer ? accentBrush : null);
            actionRow.Children.Add(openDialogBtn);

            verRows.Children.Add(CreateSettingRow(
                statusTitle,
                statusSubtitle,
                actionRow,
                fgPrimary,
                fgMuted));

            verRows.Children.Add(CreateHairline(hairline));

            verRows.Children.Add(CreateToggleRow(
                "Automatisch controleren op updates bij opstarten",
                "Toont automatisch een Tahoe Liquid Glass updatemelding met release info zodra een nieuwe MacDock-versie uitkomt.",
                _settings.CheckForUpdatesOnStartup,
                dark,
                fgPrimary,
                fgMuted,
                accentBrush,
                delegate(bool nextVal)
                {
                    _settings.CheckForUpdatesOnStartup = nextVal;
                    _onApplySettings(_settings, false);
                    RebuildUi();
                }));

            body.Children.Add(CreateGroupCard(verRows, cardBg, hairline, dark));

            body.Children.Add(CreateGroupHeading("Release-informatie", fgSecondary));
            StackPanel notesRows = new StackPanel();
            Border notesPad = new Border();
            notesPad.Padding = new Thickness(16, 14, 16, 14);
            StackPanel notesInner = new StackPanel();

            TextBlock notesHead = new TextBlock();
            notesHead.Text = (check != null && check.Info != null && !string.IsNullOrWhiteSpace(check.Info.ReleaseTitle))
                ? check.Info.ReleaseTitle
                : ("MacDock v" + AppMetadata.Version + " — In-app Updater & Spotlight");
            notesHead.FontSize = 13;
            notesHead.FontWeight = FontWeights.SemiBold;
            notesHead.Foreground = fgPrimary;
            notesHead.Margin = new Thickness(0, 0, 0, 6);
            notesInner.Children.Add(notesHead);

            TextBlock notesBody = new TextBlock();
            notesBody.Text = (check != null && check.Info != null && !string.IsNullOrWhiteSpace(check.Info.ReleaseNotes))
                ? check.Info.ReleaseNotes
                : "• In-app auto-updater met Tahoe Liquid Glass updatemelding en release info.\\r\\n• Beveiligde HTTPS-download vanaf GitHub Releases met verplichte SHA-256 controle.\\r\\n• Klik op 'Controleren' om de nieuwste release-notities op te halen.";
            notesBody.FontSize = 12;
            notesBody.Foreground = fgSecondary;
            notesBody.TextWrapping = TextWrapping.Wrap;
            notesBody.LineHeight = 19;
            notesInner.Children.Add(notesBody);

            notesPad.Child = notesInner;
            notesRows.Children.Add(notesPad);
            body.Children.Add(CreateGroupCard(notesRows, cardBg, hairline, dark));
        }

        private void ApplyLiquidGlassPreset()
        {
            _settings.GlassMaterial = "liquid-glass";
            _settings.CornerRadius = 26;
            _settings.EdgeOffset = 16;
            _settings.IconSpacing = 8;
            _settings.DockPadding = 11;
            _settings.Opacity = 0.44;
            _settings.DockTint = "auto";
            _settings.BorderStyle = "crisp";
            _settings.ShadowIntensity = "soft";
            _settings.ShowIconBackgrounds = false;
            _settings.IndicatorStyle = "glow";
            _settings.IndicatorColor = "sky";
        }

        private static Color ResolveNativeTintColor(string dockTint, string customHex, bool dark)
        {
            string key = (dockTint ?? "auto").ToLowerInvariant();
            if (key == "custom" && !string.IsNullOrWhiteSpace(customHex))
            {
                try
                {
                    object parsed = ColorConverter.ConvertFromString(customHex.Trim());
                    if (parsed is Color) return (Color)parsed;
                }
                catch { }
            }
            if (key == "obsidian") return dark ? Color.FromRgb(9, 13, 22) : Color.FromRgb(226, 232, 240);
            if (key == "ocean") return dark ? Color.FromRgb(15, 41, 74) : Color.FromRgb(219, 234, 254);
            if (key == "emerald") return dark ? Color.FromRgb(12, 47, 45) : Color.FromRgb(209, 250, 229);
            if (key == "plum") return dark ? Color.FromRgb(40, 23, 60) : Color.FromRgb(237, 233, 254);
            if (key == "warm") return dark ? Color.FromRgb(45, 31, 20) : Color.FromRgb(254, 243, 199);
            return dark ? Color.FromRgb(15, 23, 42) : Color.FromRgb(255, 255, 255);
        }

        private static Color ResolveNativeIndicatorColor(string indicatorColor, bool dark)
        {
            string key = (indicatorColor ?? "auto").ToLowerInvariant();
            if (key == "sky") return dark ? Color.FromRgb(56, 189, 248) : Color.FromRgb(2, 132, 199);
            if (key == "emerald") return dark ? Color.FromRgb(52, 211, 153) : Color.FromRgb(5, 150, 105);
            if (key == "amber") return dark ? Color.FromRgb(251, 191, 36) : Color.FromRgb(217, 119, 6);
            if (key == "rose") return dark ? Color.FromRgb(251, 113, 133) : Color.FromRgb(225, 29, 72);
            return dark ? Colors.White : Color.FromRgb(15, 23, 42);
        }

        private static Border CreateCloseTitlebarButton(bool dark, Brush fgIdle, Brush fgHover, Action onClick)
        {
            Border btn = new Border();
            btn.Width = 28;
            btn.Height = 28;
            btn.CornerRadius = new CornerRadius(8);
            btn.Background = Brushes.Transparent;
            btn.BorderBrush = Brushes.Transparent;
            btn.BorderThickness = new Thickness(1);
            btn.Cursor = Cursors.Hand;
            btn.ToolTip = "Sluiten (Esc)";

            Brush hoverBg = new SolidColorBrush(dark ? Color.FromArgb(34, 255, 255, 255) : Color.FromArgb(20, 15, 23, 42));
            Brush hoverBorder = new SolidColorBrush(dark ? Color.FromArgb(46, 255, 255, 255) : Color.FromArgb(26, 15, 23, 42));

            System.Windows.Shapes.Path closePath = new System.Windows.Shapes.Path();
            closePath.Width = 10;
            closePath.Height = 10;
            closePath.Stroke = fgIdle;
            closePath.StrokeThickness = 1.65;
            closePath.StrokeStartLineCap = PenLineCap.Round;
            closePath.StrokeEndLineCap = PenLineCap.Round;
            closePath.HorizontalAlignment = HorizontalAlignment.Center;
            closePath.VerticalAlignment = VerticalAlignment.Center;
            closePath.Data = Geometry.Parse("M 1,1 L 9,9 M 9,1 L 1,9");
            btn.Child = closePath;

            bool pressed = false;
            btn.MouseEnter += delegate
            {
                btn.Background = hoverBg;
                btn.BorderBrush = hoverBorder;
                closePath.Stroke = fgHover;
            };
            btn.MouseLeave += delegate
            {
                if (!pressed)
                {
                    btn.Background = Brushes.Transparent;
                    btn.BorderBrush = Brushes.Transparent;
                    closePath.Stroke = fgIdle;
                }
            };
            btn.MouseLeftButtonDown += delegate(object s, MouseButtonEventArgs e)
            {
                e.Handled = true;
                pressed = true;
                btn.Opacity = 0.72;
                btn.CaptureMouse();
            };
            btn.MouseLeftButtonUp += delegate(object s, MouseButtonEventArgs e)
            {
                e.Handled = true;
                Point pt = e.GetPosition(btn);
                bool inside = pt.X >= 0 && pt.X <= btn.ActualWidth && pt.Y >= 0 && pt.Y <= btn.ActualHeight;
                bool trigger = pressed && inside;
                pressed = false;
                btn.Opacity = 1.0;
                if (btn.IsMouseCaptured) btn.ReleaseMouseCapture();
                if (!inside)
                {
                    btn.Background = Brushes.Transparent;
                    btn.BorderBrush = Brushes.Transparent;
                    closePath.Stroke = fgIdle;
                }
                if (trigger)
                {
                    onClick();
                }
            };
            btn.LostMouseCapture += delegate
            {
                pressed = false;
                btn.Opacity = 1.0;
            };

            return btn;
        }

        public static Style CreateTahoeScrollBarStyle(bool dark)
        {
            string thumbIdle = dark ? "#3BFFFFFF" : "#380F172A";
            string thumbHover = dark ? "#6BFFFFFF" : "#660F172A";
            string thumbDrag = dark ? "#94FFFFFF" : "#8F0F172A";

            string xaml =
                "<Style xmlns='http://schemas.microsoft.com/winfx/2006/xaml/presentation' " +
                "xmlns:x='http://schemas.microsoft.com/winfx/2006/xaml' " +
                "TargetType='{x:Type ScrollBar}'>" +
                "<Setter Property='Stylus.IsFlicksEnabled' Value='False'/>" +
                "<Setter Property='Background' Value='Transparent'/>" +
                "<Setter Property='BorderBrush' Value='Transparent'/>" +
                "<Setter Property='Width' Value='8'/>" +
                "<Setter Property='MinWidth' Value='8'/>" +
                "<Setter Property='Margin' Value='0,8,4,8'/>" +
                "<Setter Property='Template'>" +
                "<Setter.Value>" +
                "<ControlTemplate TargetType='{x:Type ScrollBar}'>" +
                "<Grid x:Name='Bg' Background='Transparent' SnapsToDevicePixels='True'>" +
                "<Track x:Name='PART_Track' IsDirectionReversed='True'>" +
                "<Track.DecreaseRepeatButton>" +
                "<RepeatButton Command='{x:Static ScrollBar.PageUpCommand}' Opacity='0' Focusable='False' IsTabStop='False'/>" +
                "</Track.DecreaseRepeatButton>" +
                "<Track.IncreaseRepeatButton>" +
                "<RepeatButton Command='{x:Static ScrollBar.PageDownCommand}' Opacity='0' Focusable='False' IsTabStop='False'/>" +
                "</Track.IncreaseRepeatButton>" +
                "<Track.Thumb>" +
                "<Thumb MinHeight='28'>" +
                "<Thumb.Template>" +
                "<ControlTemplate TargetType='{x:Type Thumb}'>" +
                "<Border x:Name='ThumbPill' CornerRadius='3.5' Margin='1,0,1,0' Background='" + thumbIdle + "' SnapsToDevicePixels='True'/>" +
                "<ControlTemplate.Triggers>" +
                "<Trigger Property='IsMouseOver' Value='True'>" +
                "<Setter TargetName='ThumbPill' Property='Background' Value='" + thumbHover + "'/>" +
                "</Trigger>" +
                "<Trigger Property='IsDragging' Value='True'>" +
                "<Setter TargetName='ThumbPill' Property='Background' Value='" + thumbDrag + "'/>" +
                "</Trigger>" +
                "</ControlTemplate.Triggers>" +
                "</ControlTemplate>" +
                "</Thumb.Template>" +
                "</Thumb>" +
                "</Track.Thumb>" +
                "</Track>" +
                "</Grid>" +
                "</ControlTemplate>" +
                "</Setter.Value>" +
                "</Setter>" +
                "</Style>";

            try
            {
                return (Style)XamlReader.Parse(xaml);
            }
            catch
            {
                return null;
            }
        }

        public static ContextMenu CreateTahoeContextMenu(bool dark)
        {
            string bgTop = dark ? "#EB0E1524" : "#F5F7FAFE";
            string bgBot = dark ? "#F20A0F1C" : "#F5ECF2FA";
            string borderCol = dark ? "#45FFFFFF" : "#260F172A";
            string fgCol = dark ? "#F5F8FF" : "#141D2E";
            string mutedCol = dark ? "#B8C7DC" : "#556478";
            string hoverBg = "#E62898F0";
            string sepCol = dark ? "#24FFFFFF" : "#1C0F172A";
            string checkCol = dark ? "#5CC8FF" : "#0EA5E9";
            string fresnelCol = dark ? "#78FFFFFF" : "#C8FFFFFF";

            string xaml =
                "<ContextMenu xmlns='http://schemas.microsoft.com/winfx/2006/xaml/presentation' " +
                "xmlns:x='http://schemas.microsoft.com/winfx/2006/xaml' " +
                "HasDropShadow='False' SnapsToDevicePixels='True' FontFamily='Segoe UI Variable Text, Segoe UI' FontSize='12.5' Foreground='" + fgCol + "'>" +
                "<ContextMenu.Template>" +
                "<ControlTemplate TargetType='{x:Type ContextMenu}'>" +
                "<Grid Background='Transparent' Margin='12,8,12,16'>" +
                "<Border CornerRadius='13' BorderThickness='1' BorderBrush='" + borderCol + "' Padding='6,7,6,7' MinWidth='226'>" +
                "<Border.Background>" +
                "<LinearGradientBrush StartPoint='0,0' EndPoint='0.2,1'>" +
                "<GradientStop Color='" + bgTop + "' Offset='0'/>" +
                "<GradientStop Color='" + bgBot + "' Offset='1'/>" +
                "</LinearGradientBrush>" +
                "</Border.Background>" +
                "<Border.Effect>" +
                "<DropShadowEffect BlurRadius='24' ShadowDepth='6' Direction='270' Opacity='0.44' Color='#041028'/>" +
                "</Border.Effect>" +
                "<Grid>" +
                "<Border Height='1.2' VerticalAlignment='Top' Margin='10,-7,10,0' CornerRadius='1' Background='" + fresnelCol + "' Opacity='0.55' IsHitTestVisible='False'/>" +
                "<StackPanel IsItemsHost='True' KeyboardNavigation.DirectionalNavigation='Cycle'/>" +
                "</Grid>" +
                "</Border>" +
                "</Grid>" +
                "</ControlTemplate>" +
                "</ContextMenu.Template>" +
                "<ContextMenu.Resources>" +
                "<Style TargetType='{x:Type Separator}'>" +
                "<Setter Property='Margin' Value='8,5,8,5'/>" +
                "<Setter Property='Template'>" +
                "<Setter.Value>" +
                "<ControlTemplate TargetType='{x:Type Separator}'>" +
                "<Border Height='1' Background='" + sepCol + "' SnapsToDevicePixels='True'/>" +
                "</ControlTemplate>" +
                "</Setter.Value>" +
                "</Setter>" +
                "</Style>" +
                "<Style TargetType='{x:Type MenuItem}'>" +
                "<Setter Property='Foreground' Value='" + fgCol + "'/>" +
                "<Setter Property='FontWeight' Value='SemiBold'/>" +
                "<Setter Property='Padding' Value='10,6.5,10,6.5'/>" +
                "<Setter Property='Margin' Value='0,1,0,1'/>" +
                "<Setter Property='Template'>" +
                "<Setter.Value>" +
                "<ControlTemplate TargetType='{x:Type MenuItem}'>" +
                "<Border x:Name='ItemPill' Background='Transparent' CornerRadius='8' Padding='{TemplateBinding Padding}' Margin='{TemplateBinding Margin}' SnapsToDevicePixels='True'>" +
                "<Grid>" +
                "<Grid.ColumnDefinitions>" +
                "<ColumnDefinition Width='18'/>" +
                "<ColumnDefinition Width='*'/>" +
                "<ColumnDefinition Width='Auto'/>" +
                "</Grid.ColumnDefinitions>" +
                "<TextBlock x:Name='CheckGlyph' Grid.Column='0' Text='&#x2713;' FontSize='11.5' FontWeight='Bold' Foreground='" + checkCol + "' VerticalAlignment='Center' HorizontalAlignment='Left' Visibility='Collapsed'/>" +
                "<ContentPresenter Grid.Column='1' ContentSource='Header' RecognizesAccessKey='True' VerticalAlignment='Center'/>" +
                "<TextBlock x:Name='GestureTxt' Grid.Column='2' Text='{TemplateBinding InputGestureText}' Margin='16,0,0,0' FontSize='11' FontWeight='Normal' Foreground='" + mutedCol + "' VerticalAlignment='Center'/>" +
                "</Grid>" +
                "</Border>" +
                "<ControlTemplate.Triggers>" +
                "<Trigger Property='IsChecked' Value='True'>" +
                "<Setter TargetName='CheckGlyph' Property='Visibility' Value='Visible'/>" +
                "</Trigger>" +
                "<Trigger Property='IsHighlighted' Value='True'>" +
                "<Setter TargetName='ItemPill' Property='Background' Value='" + hoverBg + "'/>" +
                "<Setter Property='Foreground' Value='#FFFFFFFF'/>" +
                "<Setter TargetName='CheckGlyph' Property='Foreground' Value='#FFFFFFFF'/>" +
                "<Setter TargetName='GestureTxt' Property='Foreground' Value='#DCFFFFFF'/>" +
                "</Trigger>" +
                "<Trigger Property='IsEnabled' Value='False'>" +
                "<Setter Property='Opacity' Value='0.45'/>" +
                "</Trigger>" +
                "</ControlTemplate.Triggers>" +
                "</ControlTemplate>" +
                "</Setter.Value>" +
                "</Setter>" +
                "</Style>" +
                "</ContextMenu.Resources>" +
                "</ContextMenu>";

            try
            {
                return (ContextMenu)XamlReader.Parse(xaml);
            }
            catch
            {
                return new ContextMenu();
            }
        }

        private Border CreateSidebarNavItem(
            string tabId,
            string label,
            string subtitle,
            Color wellTop,
            Color wellBottom,
            string glyph,
            bool dark,
            Brush fgPrimary,
            Brush fgMuted)
        {
            bool active = (_activeTab == tabId);
            Border item = new Border();
            item.CornerRadius = new CornerRadius(11);
            item.Padding = new Thickness(9, 8, 9, 8);
            item.Margin = new Thickness(0, 0, 0, 4);
            item.Cursor = Cursors.Hand;
            item.BorderThickness = new Thickness(1);

            Brush activeBg = new SolidColorBrush(dark ? Color.FromArgb(46, 56, 189, 248) : Color.FromArgb(30, 2, 132, 199));
            Brush activeBorder = new SolidColorBrush(dark ? Color.FromArgb(95, 56, 189, 248) : Color.FromArgb(95, 2, 132, 199));
            Brush hoverBg = new SolidColorBrush(dark ? Color.FromArgb(18, 255, 255, 255) : Color.FromArgb(15, 15, 23, 42));

            item.Background = active ? activeBg : Brushes.Transparent;
            item.BorderBrush = active ? activeBorder : Brushes.Transparent;

            item.MouseEnter += delegate { if (!active) item.Background = hoverBg; };
            item.MouseLeave += delegate { if (!active) item.Background = Brushes.Transparent; };
            item.MouseLeftButtonUp += delegate
            {
                if (_activeTab != tabId)
                {
                    _activeTab = tabId;
                    RebuildUi();
                }
            };

            Grid row = new Grid();
            row.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
            row.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });

            Border iconWell = new Border();
            iconWell.Width = 24;
            iconWell.Height = 24;
            iconWell.CornerRadius = new CornerRadius(7);
            iconWell.Margin = new Thickness(0, 0, 10, 0);
            iconWell.Background = new LinearGradientBrush(wellTop, wellBottom, 45.0);
            iconWell.VerticalAlignment = VerticalAlignment.Center;

            TextBlock glyphTb = new TextBlock();
            glyphTb.Text = glyph;
            glyphTb.FontSize = 11.5;
            glyphTb.FontWeight = FontWeights.Bold;
            glyphTb.Foreground = Brushes.White;
            glyphTb.HorizontalAlignment = HorizontalAlignment.Center;
            glyphTb.VerticalAlignment = VerticalAlignment.Center;
            iconWell.Child = glyphTb;
            Grid.SetColumn(iconWell, 0);
            row.Children.Add(iconWell);

            StackPanel texts = new StackPanel();
            texts.VerticalAlignment = VerticalAlignment.Center;

            TextBlock titleTb = new TextBlock();
            titleTb.Text = label;
            titleTb.FontSize = 12.5;
            titleTb.FontWeight = active ? FontWeights.SemiBold : FontWeights.Medium;
            titleTb.Foreground = fgPrimary;
            texts.Children.Add(titleTb);

            TextBlock subTb = new TextBlock();
            subTb.Text = subtitle;
            subTb.FontSize = 10.5;
            subTb.Foreground = fgMuted;
            subTb.TextTrimming = TextTrimming.CharacterEllipsis;
            texts.Children.Add(subTb);

            Grid.SetColumn(texts, 1);
            row.Children.Add(texts);

            item.Child = row;
            return item;
        }

        private static Border CreateSidebarActionButton(
            string label,
            bool dark,
            Brush fg,
            Brush borderBrush,
            bool primaryTint,
            Action onClick)
        {
            Border btn = new Border();
            btn.CornerRadius = new CornerRadius(9);
            btn.Padding = new Thickness(10, 7, 10, 7);
            btn.Margin = new Thickness(0, 0, 0, 5);
            btn.Cursor = Cursors.Hand;
            btn.BorderThickness = new Thickness(1);
            Brush idleBg = primaryTint
                ? new SolidColorBrush(dark ? Color.FromArgb(44, 56, 189, 248) : Color.FromArgb(26, 2, 132, 199))
                : Brushes.Transparent;
            Brush hoverBg = primaryTint
                ? new SolidColorBrush(dark ? Color.FromArgb(72, 56, 189, 248) : Color.FromArgb(46, 2, 132, 199))
                : new SolidColorBrush(dark ? Color.FromArgb(18, 255, 255, 255) : Color.FromArgb(16, 15, 23, 42));

            btn.Background = idleBg;
            btn.BorderBrush = primaryTint ? borderBrush : Brushes.Transparent;
            btn.MouseEnter += delegate { btn.Background = hoverBg; };
            btn.MouseLeave += delegate { btn.Background = idleBg; };
            btn.MouseLeftButtonUp += delegate { onClick(); };

            TextBlock tb = new TextBlock();
            tb.Text = label;
            tb.FontSize = 12;
            tb.FontWeight = primaryTint ? FontWeights.SemiBold : FontWeights.Medium;
            tb.Foreground = fg;
            btn.Child = tb;
            return btn;
        }

        private static Border CreateGlassPillAction(
            string label,
            bool dark,
            Brush fg,
            Brush borderBrush,
            Action onClick,
            Brush filledBackground = null)
        {
            Border btn = new Border();
            btn.CornerRadius = new CornerRadius(9);
            btn.Padding = new Thickness(11, 5, 11, 5);
            btn.Cursor = Cursors.Hand;
            btn.BorderThickness = new Thickness(1);
            btn.BorderBrush = borderBrush;
            Brush idleBg = filledBackground != null
                ? filledBackground
                : new SolidColorBrush(dark ? Color.FromArgb(20, 255, 255, 255) : Color.FromArgb(200, 255, 255, 255));
            Brush hoverBg = filledBackground != null
                ? filledBackground
                : new SolidColorBrush(dark ? Color.FromArgb(36, 255, 255, 255) : Color.FromArgb(245, 255, 255, 255));

            btn.Background = idleBg;
            bool pressed = false;
            btn.MouseEnter += delegate
            {
                if (filledBackground != null) btn.Opacity = 0.88;
                else btn.Background = hoverBg;
            };
            btn.MouseLeave += delegate
            {
                if (!pressed)
                {
                    btn.Opacity = 1.0;
                    btn.Background = idleBg;
                }
            };
            btn.MouseLeftButtonDown += delegate(object s, MouseButtonEventArgs e)
            {
                e.Handled = true;
                pressed = true;
                btn.Opacity = 0.78;
                btn.CaptureMouse();
            };
            btn.MouseLeftButtonUp += delegate(object s, MouseButtonEventArgs e)
            {
                e.Handled = true;
                Point pt = e.GetPosition(btn);
                bool inside = pt.X >= 0 && pt.X <= btn.ActualWidth && pt.Y >= 0 && pt.Y <= btn.ActualHeight;
                bool trigger = pressed && inside;
                pressed = false;
                btn.Opacity = 1.0;
                if (btn.IsMouseCaptured) btn.ReleaseMouseCapture();
                if (!inside)
                {
                    btn.Background = idleBg;
                }
                if (trigger)
                {
                    onClick();
                }
            };
            btn.LostMouseCapture += delegate
            {
                pressed = false;
                btn.Opacity = 1.0;
                btn.Background = idleBg;
            };

            TextBlock tb = new TextBlock();
            tb.Text = label;
            tb.FontSize = 11.5;
            tb.FontWeight = FontWeights.Medium;
            tb.Foreground = fg;
            btn.Child = tb;
            return btn;
        }

        private static TextBlock CreateGroupHeading(string text, Brush fg)
        {
            TextBlock tb = new TextBlock();
            tb.Text = text;
            tb.FontSize = 12;
            tb.FontWeight = FontWeights.SemiBold;
            tb.Foreground = fg;
            tb.Margin = new Thickness(4, 2, 0, 7);
            return tb;
        }

        private static Border CreateGroupCard(UIElement content, Brush cardBg, Brush hairline, bool dark)
        {
            Border card = new Border();
            card.CornerRadius = new CornerRadius(14);
            card.Background = cardBg;
            card.BorderBrush = hairline;
            card.BorderThickness = new Thickness(1);
            card.Margin = new Thickness(0, 0, 0, 16);
            card.Child = content;
            return card;
        }

        private static Border CreateHairline(Brush hairline)
        {
            Border line = new Border();
            line.Height = 1;
            line.Background = hairline;
            line.Margin = new Thickness(14, 0, 14, 0);
            return line;
        }

        private static Grid CreateSettingRow(
            string title,
            string subtitle,
            UIElement rightControl,
            Brush fgPrimary,
            Brush fgMuted)
        {
            Grid row = new Grid();
            row.Margin = new Thickness(14, 11, 14, 11);
            row.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            row.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });

            StackPanel left = new StackPanel();
            left.VerticalAlignment = VerticalAlignment.Center;
            left.Margin = new Thickness(0, 0, 12, 0);

            TextBlock t = new TextBlock();
            t.Text = title;
            t.FontSize = 12.5;
            t.FontWeight = FontWeights.Medium;
            t.Foreground = fgPrimary;
            left.Children.Add(t);

            if (!string.IsNullOrEmpty(subtitle))
            {
                TextBlock d = new TextBlock();
                d.Text = subtitle;
                d.FontSize = 11;
                d.Foreground = fgMuted;
                d.TextWrapping = TextWrapping.Wrap;
                d.Margin = new Thickness(0, 2, 0, 0);
                left.Children.Add(d);
            }

            Grid.SetColumn(left, 0);
            row.Children.Add(left);

            FrameworkElement fe = rightControl as FrameworkElement;
            if (fe != null) fe.VerticalAlignment = VerticalAlignment.Center;
            Grid.SetColumn(rightControl, 1);
            row.Children.Add(rightControl);

            return row;
        }

        private static Border CreateVisualPresetCard(
            string title,
            string subtitle,
            bool active,
            bool isLiquid,
            Color barColor,
            double barRadius,
            Color indColor,
            bool dark,
            Brush cardBg,
            Brush cardHoverBg,
            Brush hairline,
            Brush fgPrimary,
            Brush fgMuted,
            Brush accentBrush,
            Action onSelect)
        {
            Border card = new Border();
            card.CornerRadius = new CornerRadius(14);
            card.Padding = new Thickness(10);
            card.Margin = new Thickness(0, 0, 8, 8);
            card.Cursor = Cursors.Hand;
            card.BorderThickness = new Thickness(active ? 1.5 : 1);
            card.BorderBrush = active ? accentBrush : hairline;
            Brush idleBg = active
                ? new SolidColorBrush(dark ? Color.FromArgb(34, 56, 189, 248) : Color.FromArgb(22, 2, 132, 199))
                : cardBg;
            card.Background = idleBg;

            card.MouseEnter += delegate { if (!active) card.Background = cardHoverBg; };
            card.MouseLeave += delegate { if (!active) card.Background = idleBg; };
            card.MouseLeftButtonUp += delegate { onSelect(); };

            StackPanel stack = new StackPanel();

            // Miniature visual preview strip inside preset card
            Border strip = new Border();
            strip.Height = 44;
            strip.CornerRadius = new CornerRadius(9);
            strip.Margin = new Thickness(0, 0, 0, 8);
            strip.ClipToBounds = true;
            LinearGradientBrush stripBg = new LinearGradientBrush(
                dark ? Color.FromRgb(11, 25, 54) : Color.FromRgb(219, 234, 254),
                dark ? Color.FromRgb(29, 92, 168) : Color.FromRgb(147, 197, 253),
                35.0);
            strip.Background = stripBg;

            Border miniBar = new Border();
            miniBar.HorizontalAlignment = HorizontalAlignment.Center;
            miniBar.VerticalAlignment = VerticalAlignment.Bottom;
            miniBar.Margin = new Thickness(0, 0, 0, 6);
            miniBar.Padding = new Thickness(8, 4, 8, 4);
            miniBar.CornerRadius = new CornerRadius(barRadius);
            miniBar.BorderThickness = new Thickness(1);
            miniBar.BorderBrush = new SolidColorBrush(isLiquid ? Color.FromArgb(195, 255, 255, 255) : Color.FromArgb(90, 255, 255, 255));
            miniBar.Background = isLiquid
                ? (Brush)new LinearGradientBrush(Color.FromArgb(115, 255, 255, 255), Color.FromArgb(75, 125, 211, 252), 90.0)
                : new SolidColorBrush(Color.FromArgb(205, barColor.R, barColor.G, barColor.B));

            StackPanel miniIcons = new StackPanel();
            miniIcons.Orientation = Orientation.Horizontal;
            Color[] dots = new Color[]
            {
                Color.FromRgb(56, 189, 248),
                Color.FromRgb(251, 146, 60),
                Color.FromRgb(52, 211, 153),
                Color.FromRgb(167, 139, 250)
            };
            for (int i = 0; i < dots.Length; i++)
            {
                StackPanel s = new StackPanel();
                s.Margin = new Thickness(i == 0 ? 0 : 4, 0, 0, 0);
                Border sq = new Border();
                sq.Width = 10;
                sq.Height = 10;
                sq.CornerRadius = new CornerRadius(3);
                sq.Background = new SolidColorBrush(dots[i]);
                s.Children.Add(sq);

                if (i == 0)
                {
                    Border ind = new Border();
                    ind.Width = 4;
                    ind.Height = 2;
                    ind.CornerRadius = new CornerRadius(1);
                    ind.Background = new SolidColorBrush(indColor);
                    ind.HorizontalAlignment = HorizontalAlignment.Center;
                    ind.Margin = new Thickness(0, 2, 0, 0);
                    s.Children.Add(ind);
                }
                miniIcons.Children.Add(s);
            }
            miniBar.Child = miniIcons;
            strip.Child = miniBar;
            stack.Children.Add(strip);

            TextBlock t = new TextBlock();
            t.Text = title;
            t.FontSize = 12;
            t.FontWeight = FontWeights.SemiBold;
            t.Foreground = fgPrimary;
            stack.Children.Add(t);

            TextBlock sub = new TextBlock();
            sub.Text = subtitle;
            sub.FontSize = 10.5;
            sub.Foreground = fgMuted;
            sub.TextTrimming = TextTrimming.CharacterEllipsis;
            sub.Margin = new Thickness(0, 2, 0, 0);
            stack.Children.Add(sub);

            card.Child = stack;
            return card;
        }

        private static Border CreateSegmentedControl(
            string[] ids,
            string[] labels,
            string activeId,
            bool dark,
            Brush fgPrimary,
            Brush fgMuted,
            Action<string> onSelect)
        {
            Border track = new Border();
            track.CornerRadius = new CornerRadius(10);
            track.Padding = new Thickness(3);
            track.Background = new SolidColorBrush(dark ? Color.FromArgb(95, 0, 0, 0) : Color.FromArgb(18, 15, 23, 42));
            track.BorderBrush = new SolidColorBrush(dark ? Color.FromArgb(24, 255, 255, 255) : Color.FromArgb(16, 15, 23, 42));
            track.BorderThickness = new Thickness(1);

            StackPanel panel = new StackPanel();
            panel.Orientation = Orientation.Horizontal;

            for (int i = 0; i < ids.Length; i++)
            {
                string capturedId = ids[i];
                bool isSelected = string.Equals(activeId, capturedId, StringComparison.OrdinalIgnoreCase);

                Border seg = new Border();
                seg.CornerRadius = new CornerRadius(7);
                seg.Padding = new Thickness(10, 5, 10, 5);
                seg.Cursor = Cursors.Hand;
                seg.Background = isSelected
                    ? new SolidColorBrush(dark ? Color.FromArgb(46, 255, 255, 255) : Colors.White)
                    : Brushes.Transparent;
                if (isSelected)
                {
                    seg.Effect = new DropShadowEffect
                    {
                        Color = Colors.Black,
                        BlurRadius = 6,
                        ShadowDepth = 1,
                        Opacity = dark ? 0.35 : 0.12
                    };
                }

                TextBlock tb = new TextBlock();
                tb.Text = labels[i];
                tb.FontSize = 11.5;
                tb.FontWeight = isSelected ? FontWeights.SemiBold : FontWeights.Normal;
                tb.Foreground = isSelected ? fgPrimary : fgMuted;
                seg.Child = tb;

                seg.MouseLeftButtonUp += delegate(object s, MouseButtonEventArgs e)
                {
                    e.Handled = true;
                    onSelect(capturedId);
                };

                panel.Children.Add(seg);
            }

            track.Child = panel;
            return track;
        }

        private static Border CreateColorSwatchChip(
            string label,
            Color swatchColor,
            bool active,
            bool dark,
            Brush fgPrimary,
            Brush fgMuted,
            Brush accentBrush,
            Action onSelect)
        {
            Border chip = new Border();
            chip.CornerRadius = new CornerRadius(10);
            chip.Padding = new Thickness(7, 5, 9, 5);
            chip.Margin = new Thickness(0, 0, 6, 6);
            chip.Cursor = Cursors.Hand;
            chip.BorderThickness = new Thickness(1);
            chip.BorderBrush = active ? accentBrush : new SolidColorBrush(dark ? Color.FromArgb(26, 255, 255, 255) : Color.FromArgb(22, 15, 23, 42));
            chip.Background = active
                ? new SolidColorBrush(dark ? Color.FromArgb(38, 56, 189, 248) : Color.FromArgb(24, 2, 132, 199))
                : Brushes.Transparent;

            StackPanel row = new StackPanel();
            row.Orientation = Orientation.Horizontal;

            System.Windows.Shapes.Ellipse dot = new System.Windows.Shapes.Ellipse();
            dot.Width = 14;
            dot.Height = 14;
            dot.Fill = new SolidColorBrush(swatchColor);
            dot.Stroke = new SolidColorBrush(active ? Colors.White : Color.FromArgb(120, 148, 163, 184));
            dot.StrokeThickness = active ? 1.8 : 1.0;
            dot.VerticalAlignment = VerticalAlignment.Center;
            dot.Margin = new Thickness(0, 0, 6, 0);
            row.Children.Add(dot);

            TextBlock tb = new TextBlock();
            tb.Text = label;
            tb.FontSize = 11.5;
            tb.FontWeight = active ? FontWeights.SemiBold : FontWeights.Normal;
            tb.Foreground = active ? fgPrimary : fgMuted;
            tb.VerticalAlignment = VerticalAlignment.Center;
            row.Children.Add(tb);

            chip.Child = row;
            chip.MouseLeftButtonUp += delegate { onSelect(); };
            return chip;
        }

        private static Grid CreateToggleRow(
            string title,
            string description,
            bool checkedState,
            bool dark,
            Brush fgPrimary,
            Brush fgMuted,
            Brush accentBrush,
            Action<bool> onToggle)
        {
            Grid row = new Grid();
            row.Margin = new Thickness(14, 11, 14, 11);
            row.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            row.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });

            StackPanel textCol = new StackPanel();
            textCol.VerticalAlignment = VerticalAlignment.Center;
            textCol.Margin = new Thickness(0, 0, 14, 0);

            TextBlock t = new TextBlock();
            t.Text = title;
            t.FontSize = 12.5;
            t.FontWeight = FontWeights.Medium;
            t.Foreground = fgPrimary;
            textCol.Children.Add(t);

            TextBlock d = new TextBlock();
            d.Text = description;
            d.FontSize = 11;
            d.Foreground = fgMuted;
            d.TextWrapping = TextWrapping.Wrap;
            d.Margin = new Thickness(0, 2, 0, 0);
            textCol.Children.Add(d);

            Grid.SetColumn(textCol, 0);
            row.Children.Add(textCol);

            Border switchTrack = new Border();
            switchTrack.Width = 42;
            switchTrack.Height = 23;
            switchTrack.CornerRadius = new CornerRadius(11.5);
            switchTrack.Background = checkedState
                ? accentBrush
                : new SolidColorBrush(dark ? Color.FromArgb(55, 255, 255, 255) : Color.FromRgb(203, 213, 225));
            switchTrack.VerticalAlignment = VerticalAlignment.Center;
            switchTrack.Cursor = Cursors.Hand;

            Border knob = new Border();
            knob.Width = 17;
            knob.Height = 17;
            knob.CornerRadius = new CornerRadius(8.5);
            knob.Background = Brushes.White;
            knob.HorizontalAlignment = checkedState ? HorizontalAlignment.Right : HorizontalAlignment.Left;
            knob.Margin = new Thickness(3);
            knob.Effect = new DropShadowEffect
            {
                Color = Colors.Black,
                BlurRadius = 5,
                ShadowDepth = 1,
                Opacity = 0.28
            };
            switchTrack.Child = knob;

            switchTrack.MouseLeftButtonUp += delegate(object s, MouseButtonEventArgs e)
            {
                onToggle(!checkedState);
            };

            Grid.SetColumn(switchTrack, 1);
            row.Children.Add(switchTrack);
            return row;
        }

        private static StackPanel CreateTahoeSliderRow(
            string label,
            double min,
            double max,
            double step,
            double initialValue,
            Func<double, string> formatter,
            bool dark,
            Brush fgPrimary,
            Brush fgMuted,
            Brush accentBrush,
            Action<double> onChanged)
        {
            StackPanel panel = new StackPanel();
            panel.Margin = new Thickness(0, 0, 14, 14);

            Grid top = new Grid();
            top.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            top.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });

            TextBlock lbl = new TextBlock();
            lbl.Text = label;
            lbl.FontSize = 12;
            lbl.FontWeight = FontWeights.Medium;
            lbl.Foreground = fgPrimary;
            Grid.SetColumn(lbl, 0);
            top.Children.Add(lbl);

            TextBlock valTxt = new TextBlock();
            valTxt.Text = formatter(initialValue);
            valTxt.FontSize = 11.5;
            valTxt.FontFamily = new FontFamily("Consolas");
            valTxt.Foreground = fgMuted;
            Grid.SetColumn(valTxt, 1);
            top.Children.Add(valTxt);
            panel.Children.Add(top);

            double currentValue = DockItemIdentity.Clamp(initialValue, min, max);

            Grid trackHost = new Grid();
            trackHost.Height = 22;
            trackHost.Margin = new Thickness(0, 4, 0, 0);
            trackHost.Background = Brushes.Transparent;
            trackHost.Cursor = Cursors.Hand;

            Border trackBg = new Border();
            trackBg.Height = 5;
            trackBg.CornerRadius = new CornerRadius(2.5);
            trackBg.VerticalAlignment = VerticalAlignment.Center;
            trackBg.Background = new SolidColorBrush(dark ? Color.FromArgb(40, 255, 255, 255) : Color.FromArgb(35, 15, 23, 42));
            trackHost.Children.Add(trackBg);

            Border trackFill = new Border();
            trackFill.Height = 5;
            trackFill.CornerRadius = new CornerRadius(2.5);
            trackFill.VerticalAlignment = VerticalAlignment.Center;
            trackFill.HorizontalAlignment = HorizontalAlignment.Left;
            trackFill.Background = accentBrush;
            trackHost.Children.Add(trackFill);

            Border thumb = new Border();
            thumb.Width = 16;
            thumb.Height = 16;
            thumb.CornerRadius = new CornerRadius(8);
            thumb.HorizontalAlignment = HorizontalAlignment.Left;
            thumb.VerticalAlignment = VerticalAlignment.Center;
            thumb.Background = Brushes.White;
            thumb.BorderBrush = new SolidColorBrush(Color.FromArgb(40, 15, 23, 42));
            thumb.BorderThickness = new Thickness(1);
            thumb.Effect = new DropShadowEffect
            {
                Color = Colors.Black,
                BlurRadius = 6,
                ShadowDepth = 1,
                Opacity = 0.30
            };
            trackHost.Children.Add(thumb);

            Action updateVisual = delegate
            {
                double totalWidth = trackHost.ActualWidth;
                if (totalWidth <= 16) return;
                double ratio = (max > min) ? (currentValue - min) / (max - min) : 0.0;
                ratio = DockItemIdentity.Clamp(ratio, 0.0, 1.0);
                double usable = totalWidth - 16.0;
                double left = ratio * usable;
                trackFill.Width = left + 8.0;
                thumb.Margin = new Thickness(left, 0, 0, 0);
            };

            Action<Point> applyPointer = delegate(Point pt)
            {
                double totalWidth = trackHost.ActualWidth;
                if (totalWidth <= 16) return;
                double usable = totalWidth - 16.0;
                double ratio = DockItemIdentity.Clamp((pt.X - 8.0) / usable, 0.0, 1.0);
                double raw = min + ratio * (max - min);
                double snapped = Math.Round((raw - min) / step) * step + min;
                snapped = DockItemIdentity.Clamp(snapped, min, max);
                if (Math.Abs(snapped - currentValue) > 0.0001)
                {
                    currentValue = snapped;
                    valTxt.Text = formatter(currentValue);
                    updateVisual();
                    onChanged(currentValue);
                }
            };

            bool dragging = false;
            trackHost.SizeChanged += delegate { updateVisual(); };
            trackHost.MouseLeftButtonDown += delegate(object s, MouseButtonEventArgs e)
            {
                dragging = true;
                trackHost.CaptureMouse();
                applyPointer(e.GetPosition(trackHost));
                e.Handled = true;
            };
            trackHost.MouseMove += delegate(object s, MouseEventArgs e)
            {
                if (dragging)
                {
                    applyPointer(e.GetPosition(trackHost));
                }
            };
            trackHost.MouseLeftButtonUp += delegate(object s, MouseButtonEventArgs e)
            {
                if (dragging)
                {
                    dragging = false;
                    trackHost.ReleaseMouseCapture();
                    e.Handled = true;
                }
            };

            panel.Children.Add(trackHost);
            return panel;
        }
    }

    public sealed class MacDockStartMenuWindow : Window
    {
        private const int GWL_EXSTYLE = -20;
        private const int WS_EX_TOOLWINDOW = 0x00000080;

        private const string SearchGlyphData =
            "M15.5,14H14.71L14.43,13.73C15.41,12.59 16,11.11 16,9.5C16,5.91 13.09,3 9.5,3C5.91,3 3,5.91 3,9.5C3,13.09 5.91,16 9.5,16C11.11,16 12.59,15.41 13.73,14.43L14,14.71V15.5L19,20.49L20.49,19L15.5,14M9.5,14C7.01,14 5,11.99 5,9.5C5,7.01 7.01,5 9.5,5C11.99,5 14,7.01 14,9.5C14,11.99 11.99,14 9.5,14Z";
        private const string LockGlyphData =
            "M12,17A2,2 0 0,0 14,15C14,13.89 13.1,13 12,13A2,2 0 0,0 10,15A2,2 0 0,0 12,17M18,8A2,2 0 0,1 20,10V20A2,2 0 0,1 18,22H6A2,2 0 0,1 4,20V10C4,8.89 4.9,8 6,8H7V6A5,5 0 0,1 12,1A5,5 0 0,1 17,6V8H18M12,3A3,3 0 0,0 9,6V8H15V6A3,3 0 0,0 12,3Z";
        private const string PowerGlyphData =
            "M13,3H11V13H13V3M17.83,5.17L16.41,6.59C17.99,7.86 19,9.81 19,12A7,7 0 0,1 12,19A7,7 0 0,1 5,12C5,9.81 6.01,7.86 7.58,6.58L6.17,5.17C4.23,6.82 3,9.26 3,12A9,9 0 0,0 12,21A9,9 0 0,0 21,12C21,9.26 19.77,6.82 17.83,5.17Z";
        private const string RefreshGlyphData =
            "M17.65,6.35C16.2,4.9 14.21,4 12,4A8,8 0 0,0 4,12A8,8 0 0,0 12,20C15.73,20 18.84,17.45 19.73,14H17.65C16.83,16.33 14.61,18 12,18A6,6 0 0,1 6,12A6,6 0 0,1 12,6C13.66,6 15.14,6.69 16.22,7.78L13,11H20V4L17.65,6.35Z";

        private const string StarGlyphData =
            "M12,17.27L18.18,21L16.54,13.97L22,9.24L14.81,8.62L12,2L9.19,8.62L2,9.24L7.45,13.97L5.82,21L12,17.27Z";

        private readonly DockSettings _settings;
        private readonly MonitorDescriptor _monitor;
        private readonly MonitorService _monitorService;
        private readonly IconExtractor _iconExtractor;
        private readonly double _dockSpanDip;
        private readonly Func<bool, List<AppCandidate>> _getInstalledApps;
        private readonly Action<AppCandidate> _onPinCandidate;
        private readonly Action<AppCandidate> _onToggleFavorite;
        private readonly Action<StartMenuCategory> _onCategoryChanged;
        private readonly Action _onOpenWindowsStart;
        private readonly Action _onOpenWindowsSearch;
        private readonly Action _onClosedCallback;

        private readonly Border _shellCard;
        private readonly TranslateTransform _openSlideTransform = new TranslateTransform(0, 0);
        private readonly Border _searchBarBorder;
        private readonly TextBox _searchBox;
        private readonly TextBlock _searchPlaceholder;
        private readonly Border _clearSearchBtn;
        private readonly StackPanel _tabsHost;
        private readonly ScrollViewer _gridScroller;
        private readonly StackPanel _contentHost;
        private readonly TextBlock _footerCountText;

        private List<AppCandidate> _allApps = new List<AppCandidate>();
        private List<AppCandidate> _visibleApps = new List<AppCandidate>();
        private List<Border> _tileBorders = new List<Border>();
        private int _selectedIndex = 0;
        private StartMenuCategory _activeCategory = StartMenuCategory.All;
        private bool _suppressDeactivateClose = false;
        private bool _isClosing = false;
        private DateTime _openedUtc = DateTime.UtcNow;

        public MacDockStartMenuWindow(
            DockSettings settings,
            MonitorDescriptor monitor,
            MonitorService monitorService,
            IconExtractor iconExtractor,
            double dockSpanDip,
            StartMenuCategory initialCategory,
            Func<bool, List<AppCandidate>> getInstalledApps,
            Action<AppCandidate> onPinCandidate,
            Action<AppCandidate> onToggleFavorite,
            Action<StartMenuCategory> onCategoryChanged,
            Action onOpenWindowsStart,
            Action onOpenWindowsSearch,
            Action onClosedCallback)
        {
            _settings = settings;
            _monitor = monitor;
            _monitorService = monitorService;
            _iconExtractor = iconExtractor;
            _dockSpanDip = Math.Max(56.0, dockSpanDip);
            _activeCategory = initialCategory;
            _getInstalledApps = getInstalledApps;
            _onPinCandidate = onPinCandidate;
            _onToggleFavorite = onToggleFavorite;
            _onCategoryChanged = onCategoryChanged;
            _onOpenWindowsStart = onOpenWindowsStart;
            _onOpenWindowsSearch = onOpenWindowsSearch;
            _onClosedCallback = onClosedCallback;

            bool dark = _settings.DarkMode;
            bool isLiquid = string.Equals(_settings.GlassMaterial, "liquid-glass", StringComparison.OrdinalIgnoreCase);

            double dpiFactor = Math.Max(1.0, _monitor.DpiScalePercent / 100.0);
            double monitorWidthDip = _monitor.BoundsWidthPx / dpiFactor;
            double monitorHeightDip = _monitor.BoundsHeightPx / dpiFactor;
            double topBarDip = _settings.ShowTopMenuBar ? TopMenuBarWindow.TopBarHeightDip : 0.0;
            bool isHorizDock = (_settings.Placement == DockPlacement.Bottom || _settings.Placement == DockPlacement.Top);
            double verticalAllowance = isHorizDock
                ? (monitorHeightDip - topBarDip - _dockSpanDip - _settings.EdgeOffset - 42.0)
                : (monitorHeightDip - topBarDip - 48.0);
            double horizontalAllowance = isHorizDock
                ? (monitorWidthDip - 48.0)
                : (monitorWidthDip - _dockSpanDip - _settings.EdgeOffset - 48.0);

            double cardWidth = DockItemIdentity.Clamp(640.0, 440.0, Math.Max(440.0, horizontalAllowance));
            double cardHeight = DockItemIdentity.Clamp(540.0, 340.0, Math.Max(340.0, verticalAllowance));

            Title = "MacDock Startmenu";
            WindowStyle = WindowStyle.None;
            AllowsTransparency = true;
            Background = Brushes.Transparent;
            Topmost = true;
            ShowInTaskbar = false;
            ResizeMode = ResizeMode.NoResize;
            Width = cardWidth + 32.0;
            Height = cardHeight + 32.0;

            Color accentRgb = ResolveAccentRgb(dark);
            Brush fgPrimary = new SolidColorBrush(dark ? Color.FromRgb(245, 248, 255) : Color.FromRgb(15, 23, 42));
            Brush fgMuted = new SolidColorBrush(dark ? Color.FromRgb(158, 174, 198) : Color.FromRgb(92, 108, 132));
            Brush hairline = new SolidColorBrush(dark ? Color.FromArgb(34, 255, 255, 255) : Color.FromArgb(26, 15, 23, 42));
            Brush inputBgIdle = new SolidColorBrush(dark ? Color.FromArgb(36, 255, 255, 255) : Color.FromArgb(140, 255, 255, 255));
            Brush inputBgFocus = new SolidColorBrush(dark ? Color.FromArgb(52, 255, 255, 255) : Color.FromArgb(204, 255, 255, 255));
            Brush inputBorderIdle = new SolidColorBrush(dark ? Color.FromArgb(56, 255, 255, 255) : Color.FromArgb(46, 15, 23, 42));
            Brush inputBorderFocus = new SolidColorBrush(dark ? Color.FromArgb(230, 56, 189, 248) : Color.FromArgb(220, 2, 132, 199));

            LinearGradientBrush glassBg = new LinearGradientBrush();
            glassBg.StartPoint = new Point(0, 0);
            glassBg.EndPoint = new Point(1, 1);
            if (dark)
            {
                glassBg.GradientStops.Add(new GradientStop(Color.FromArgb(isLiquid ? (byte)218 : (byte)238, 18, 28, 46), 0.0));
                glassBg.GradientStops.Add(new GradientStop(Color.FromArgb(isLiquid ? (byte)210 : (byte)236, 14, 22, 38), 0.55));
                glassBg.GradientStops.Add(new GradientStop(Color.FromArgb(isLiquid ? (byte)222 : (byte)242, 20, 30, 50), 1.0));
            }
            else
            {
                glassBg.GradientStops.Add(new GradientStop(Color.FromArgb(isLiquid ? (byte)228 : (byte)244, 246, 250, 255), 0.0));
                glassBg.GradientStops.Add(new GradientStop(Color.FromArgb(isLiquid ? (byte)220 : (byte)240, 236, 244, 255), 0.55));
                glassBg.GradientStops.Add(new GradientStop(Color.FromArgb(isLiquid ? (byte)230 : (byte)246, 244, 248, 255), 1.0));
            }

            LinearGradientBrush rimBrush = new LinearGradientBrush();
            rimBrush.StartPoint = new Point(0, 0);
            rimBrush.EndPoint = new Point(1, 1);
            if (dark)
            {
                rimBrush.GradientStops.Add(new GradientStop(Color.FromArgb(148, 255, 255, 255), 0.0));
                rimBrush.GradientStops.Add(new GradientStop(Color.FromArgb(128, 125, 211, 252), 0.46));
                rimBrush.GradientStops.Add(new GradientStop(Color.FromArgb(116, 192, 132, 252), 1.0));
            }
            else
            {
                rimBrush.GradientStops.Add(new GradientStop(Color.FromArgb(235, 255, 255, 255), 0.0));
                rimBrush.GradientStops.Add(new GradientStop(Color.FromArgb(150, 56, 189, 248), 0.52));
                rimBrush.GradientStops.Add(new GradientStop(Color.FromArgb(120, 148, 163, 184), 1.0));
            }

            Grid outerRoot = new Grid();
            outerRoot.Margin = new Thickness(16);

            _shellCard = new Border();
            _shellCard.Width = cardWidth;
            _shellCard.Height = cardHeight;
            _shellCard.CornerRadius = new CornerRadius(24);
            _shellCard.Background = glassBg;
            _shellCard.BorderBrush = rimBrush;
            _shellCard.BorderThickness = new Thickness(1.2);
            _shellCard.SnapsToDevicePixels = true;
            _shellCard.RenderTransform = _openSlideTransform;
            _shellCard.Opacity = 0.0;
            _shellCard.Effect = new DropShadowEffect
            {
                Color = Colors.Black,
                BlurRadius = 30,
                ShadowDepth = 10,
                Opacity = dark ? 0.62 : 0.26
            };

            Grid layout = new Grid();
            layout.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
            layout.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });
            layout.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });

            // Top Fresnel specular light beam
            Border topSpecular = new Border();
            topSpecular.Height = 1.2;
            topSpecular.Margin = new Thickness(26, 0, 26, 0);
            topSpecular.VerticalAlignment = VerticalAlignment.Top;
            topSpecular.IsHitTestVisible = false;
            LinearGradientBrush specBrush = new LinearGradientBrush();
            specBrush.StartPoint = new Point(0, 0);
            specBrush.EndPoint = new Point(1, 0);
            specBrush.GradientStops.Add(new GradientStop(Color.FromArgb(0, 255, 255, 255), 0.0));
            specBrush.GradientStops.Add(new GradientStop(Color.FromArgb(dark ? (byte)155 : (byte)245, 255, 255, 255), 0.30));
            specBrush.GradientStops.Add(new GradientStop(Color.FromArgb(dark ? (byte)125 : (byte)195, 125, 211, 252), 0.72));
            specBrush.GradientStops.Add(new GradientStop(Color.FromArgb(0, 255, 255, 255), 1.0));
            topSpecular.Background = specBrush;
            Grid.SetRowSpan(topSpecular, 3);
            layout.Children.Add(topSpecular);

            // --- Header: Zoekbalk (volledige I-beam cursor + focus ring) + Segmented Filter ---
            StackPanel headerStack = new StackPanel();
            headerStack.Margin = new Thickness(20, 18, 20, 10);

            _searchBarBorder = new Border();
            _searchBarBorder.CornerRadius = new CornerRadius(14);
            _searchBarBorder.Background = inputBgIdle;
            _searchBarBorder.BorderBrush = inputBorderIdle;
            _searchBarBorder.BorderThickness = new Thickness(1.2);
            _searchBarBorder.Padding = new Thickness(13, 9, 11, 9);
            _searchBarBorder.Cursor = Cursors.IBeam;

            Grid searchGrid = new Grid();
            searchGrid.Cursor = Cursors.IBeam;
            searchGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
            searchGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            searchGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });

            System.Windows.Shapes.Path searchIcon = CreateGlyph(
                SearchGlyphData,
                16,
                new SolidColorBrush(dark ? Color.FromRgb(125, 211, 252) : Color.FromRgb(2, 132, 199)));
            searchIcon.Margin = new Thickness(0, 0, 10, 0);
            searchIcon.IsHitTestVisible = false;
            searchGrid.Children.Add(searchIcon);

            Grid inputSlot = new Grid();
            inputSlot.VerticalAlignment = VerticalAlignment.Center;
            inputSlot.Cursor = Cursors.IBeam;

            _searchPlaceholder = new TextBlock();
            _searchPlaceholder.Text = "Zoek apps en programma's...";
            _searchPlaceholder.FontSize = 14;
            _searchPlaceholder.Foreground = fgMuted;
            _searchPlaceholder.IsHitTestVisible = false;
            _searchPlaceholder.VerticalAlignment = VerticalAlignment.Center;
            inputSlot.Children.Add(_searchPlaceholder);

            _searchBox = new TextBox();
            _searchBox.FontSize = 14;
            _searchBox.Foreground = fgPrimary;
            _searchBox.CaretBrush = new SolidColorBrush(dark ? Color.FromRgb(125, 211, 252) : Color.FromRgb(2, 132, 199));
            _searchBox.SelectionBrush = new SolidColorBrush(Color.FromArgb(120, 56, 189, 248));
            _searchBox.Background = Brushes.Transparent;
            _searchBox.BorderThickness = new Thickness(0);
            _searchBox.Cursor = Cursors.IBeam;
            _searchBox.VerticalContentAlignment = VerticalAlignment.Center;
            _searchBox.GotKeyboardFocus += delegate
            {
                _searchBarBorder.BorderBrush = inputBorderFocus;
                _searchBarBorder.Background = inputBgFocus;
            };
            _searchBox.LostKeyboardFocus += delegate
            {
                _searchBarBorder.BorderBrush = inputBorderIdle;
                _searchBarBorder.Background = inputBgIdle;
            };
            _searchBox.TextChanged += delegate
            {
                bool hasText = !string.IsNullOrEmpty(_searchBox.Text);
                _searchPlaceholder.Visibility = hasText ? Visibility.Collapsed : Visibility.Visible;
                _clearSearchBtn.Visibility = hasText ? Visibility.Visible : Visibility.Collapsed;
                _selectedIndex = 0;
                RenderAppGrid();
            };
            inputSlot.Children.Add(_searchBox);

            Grid.SetColumn(inputSlot, 1);
            searchGrid.Children.Add(inputSlot);

            _clearSearchBtn = new Border();
            _clearSearchBtn.Width = 22;
            _clearSearchBtn.Height = 22;
            _clearSearchBtn.CornerRadius = new CornerRadius(11);
            _clearSearchBtn.Background = new SolidColorBrush(dark ? Color.FromArgb(36, 255, 255, 255) : Color.FromArgb(24, 15, 23, 42));
            _clearSearchBtn.Cursor = Cursors.Hand;
            _clearSearchBtn.Visibility = Visibility.Collapsed;
            _clearSearchBtn.ToolTip = "Zoekopdracht wissen";
            TextBlock clearTxt = new TextBlock();
            clearTxt.Text = "×";
            clearTxt.FontSize = 14;
            clearTxt.FontWeight = FontWeights.SemiBold;
            clearTxt.Foreground = fgPrimary;
            clearTxt.HorizontalAlignment = HorizontalAlignment.Center;
            clearTxt.VerticalAlignment = VerticalAlignment.Center;
            clearTxt.Margin = new Thickness(0, -1, 0, 0);
            _clearSearchBtn.Child = clearTxt;
            _clearSearchBtn.MouseLeftButtonUp += delegate(object s, MouseButtonEventArgs e)
            {
                e.Handled = true;
                _searchBox.Text = string.Empty;
                _searchBox.Focus();
                Keyboard.Focus(_searchBox);
            };
            Grid.SetColumn(_clearSearchBtn, 2);
            searchGrid.Children.Add(_clearSearchBtn);

            _searchBarBorder.MouseLeftButtonDown += delegate(object s, MouseButtonEventArgs e)
            {
                if (_clearSearchBtn.IsMouseOver) return;
                _searchBox.Focus();
                Keyboard.Focus(_searchBox);
            };

            _searchBarBorder.Child = searchGrid;
            headerStack.Children.Add(_searchBarBorder);

            // Filter tabs + refresh row
            Grid subHeader = new Grid();
            subHeader.Margin = new Thickness(0, 11, 0, 0);
            subHeader.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            subHeader.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });

            _tabsHost = new StackPanel();
            _tabsHost.Orientation = Orientation.Horizontal;
            _tabsHost.VerticalAlignment = VerticalAlignment.Center;
            subHeader.Children.Add(_tabsHost);

            Border refreshBtn = CreateIconActionButton(
                RefreshGlyphData,
                14,
                "Geinstalleerde apps opnieuw scannen",
                dark,
                fgMuted,
                fgPrimary,
                delegate
                {
                    LoadApps(true);
                });
            Grid.SetColumn(refreshBtn, 1);
            subHeader.Children.Add(refreshBtn);

            headerStack.Children.Add(subHeader);
            Grid.SetRow(headerStack, 0);
            layout.Children.Add(headerStack);

            // --- Scrollable Launchpad App Grid ---
            _gridScroller = new ScrollViewer();
            _gridScroller.VerticalScrollBarVisibility = ScrollBarVisibility.Auto;
            _gridScroller.HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled;
            _gridScroller.Padding = new Thickness(16, 4, 12, 12);
            Style thinScroll = NativeSettingsWindow.CreateTahoeScrollBarStyle(dark);
            if (thinScroll != null)
            {
                _gridScroller.Resources[typeof(ScrollBar)] = thinScroll;
            }

            _contentHost = new StackPanel();
            _gridScroller.Content = _contentHost;
            Grid.SetRow(_gridScroller, 1);
            layout.Children.Add(_gridScroller);

            // --- Footer: Gebruiker + Windows Start + Energieknoppen ---
            Border footerBorder = new Border();
            footerBorder.BorderBrush = hairline;
            footerBorder.BorderThickness = new Thickness(0, 1, 0, 0);
            footerBorder.Background = new SolidColorBrush(dark ? Color.FromArgb(26, 0, 0, 0) : Color.FromArgb(22, 15, 23, 42));
            footerBorder.CornerRadius = new CornerRadius(0, 0, 23, 23);
            footerBorder.Padding = new Thickness(20, 10, 18, 11);

            Grid footerGrid = new Grid();
            footerGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            footerGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });

            StackPanel userInfo = new StackPanel();
            userInfo.Orientation = Orientation.Horizontal;
            userInfo.VerticalAlignment = VerticalAlignment.Center;

            string userName = Environment.UserName ?? "Gebruiker";
            string initials = userName.Length > 0 ? userName.Substring(0, 1).ToUpperInvariant() : "G";

            Border avatar = new Border();
            avatar.Width = 26;
            avatar.Height = 26;
            avatar.CornerRadius = new CornerRadius(13);
            avatar.Background = new SolidColorBrush(Color.FromArgb(dark ? (byte)78 : (byte)48, accentRgb.R, accentRgb.G, accentRgb.B));
            avatar.BorderBrush = new SolidColorBrush(Color.FromArgb(90, 255, 255, 255));
            avatar.BorderThickness = new Thickness(1);
            avatar.Margin = new Thickness(0, 0, 9, 0);
            TextBlock avatarText = new TextBlock();
            avatarText.Text = initials;
            avatarText.FontSize = 12;
            avatarText.FontWeight = FontWeights.SemiBold;
            avatarText.Foreground = fgPrimary;
            avatarText.HorizontalAlignment = HorizontalAlignment.Center;
            avatarText.VerticalAlignment = VerticalAlignment.Center;
            avatar.Child = avatarText;
            userInfo.Children.Add(avatar);

            _footerCountText = new TextBlock();
            _footerCountText.Text = userName;
            _footerCountText.FontSize = 12;
            _footerCountText.Foreground = fgMuted;
            _footerCountText.VerticalAlignment = VerticalAlignment.Center;
            userInfo.Children.Add(_footerCountText);

            footerGrid.Children.Add(userInfo);

            StackPanel footerActions = new StackPanel();
            footerActions.Orientation = Orientation.Horizontal;
            footerActions.VerticalAlignment = VerticalAlignment.Center;

            Border winStartBtn = CreateSubtleFooterButton("Windows Start", dark, fgMuted, fgPrimary, delegate
            {
                CloseGracefully();
                if (_onOpenWindowsStart != null) _onOpenWindowsStart();
            });
            winStartBtn.Margin = new Thickness(0, 0, 8, 0);
            footerActions.Children.Add(winStartBtn);

            Border lockBtn = CreateIconActionButton(
                LockGlyphData,
                14.5,
                "Scherm vergrendelen (Win+L)",
                dark,
                fgMuted,
                fgPrimary,
                delegate
                {
                    CloseGracefully();
                    ShellInputHelper.LockWorkstation();
                });
            lockBtn.Margin = new Thickness(0, 0, 4, 0);
            footerActions.Children.Add(lockBtn);

            Border powerBtn = null;
            powerBtn = CreateIconActionButton(
                PowerGlyphData,
                15,
                "Energie-opties (Slaapstand, Sluimerstand, Opnieuw opstarten, Afsluiten)",
                dark,
                fgMuted,
                fgPrimary,
                delegate
                {
                    OpenPowerMenu(powerBtn);
                });
            footerActions.Children.Add(powerBtn);

            Grid.SetColumn(footerActions, 1);
            footerGrid.Children.Add(footerActions);

            footerBorder.Child = footerGrid;
            Grid.SetRow(footerBorder, 2);
            layout.Children.Add(footerBorder);

            _shellCard.Child = layout;
            outerRoot.Children.Add(_shellCard);
            Content = outerRoot;

            PreviewKeyDown += OnPreviewKeyDownHandler;
            Deactivated += delegate
            {
                if (_suppressDeactivateClose || _isClosing) return;
                if ((DateTime.UtcNow - _openedUtc).TotalMilliseconds < 180.0) return;
                CloseGracefully();
            };

            Loaded += delegate
            {
                _openedUtc = DateTime.UtcNow;
                PositionNearDock();
                RebuildTabs();
                LoadApps(false);
                PlayOpenAnimation();
                Dispatcher.BeginInvoke(new Action(delegate
                {
                    Activate();
                    _searchBox.Focus();
                    Keyboard.Focus(_searchBox);
                }), DispatcherPriority.Input);
            };

            Activated += delegate
            {
                Dispatcher.BeginInvoke(new Action(delegate
                {
                    if (!_isClosing)
                    {
                        _searchBox.Focus();
                        Keyboard.Focus(_searchBox);
                    }
                }), DispatcherPriority.Input);
            };

            Closed += delegate
            {
                _isClosing = true;
                if (_onClosedCallback != null) _onClosedCallback();
            };
        }

        protected override void OnSourceInitialized(EventArgs e)
        {
            base.OnSourceInitialized(e);
            IntPtr hwnd = new WindowInteropHelper(this).Handle;
            if (hwnd != IntPtr.Zero)
            {
                int ex = GetWindowLong(hwnd, GWL_EXSTYLE);
                SetWindowLong(hwnd, GWL_EXSTYLE, ex | WS_EX_TOOLWINDOW);
            }
        }

        public void CloseGracefully()
        {
            if (_isClosing) return;
            _isClosing = true;
            try
            {
                Close();
            }
            catch { }
        }

        private void PositionNearDock()
        {
            IntPtr hwnd = new WindowInteropHelper(this).Handle;
            if (hwnd == IntPtr.Zero) return;
            double topBarDip = _settings.ShowTopMenuBar ? TopMenuBarWindow.TopBarHeightDip : 0.0;
            _monitorService.PositionStartMenuRelativeToDock(
                hwnd,
                _monitor,
                _settings.Placement,
                _dockSpanDip,
                _settings.EdgeOffset,
                _settings.HideWindowsTaskbar,
                topBarDip,
                16.0);
        }

        private void PlayOpenAnimation()
        {
            double startX = 0.0;
            double startY = 0.0;
            if (_settings.Placement == DockPlacement.Bottom) startY = 12.0;
            else if (_settings.Placement == DockPlacement.Top) startY = -12.0;
            else if (_settings.Placement == DockPlacement.Left) startX = -12.0;
            else startX = 12.0;

            _openSlideTransform.X = startX;
            _openSlideTransform.Y = startY;
            _shellCard.Opacity = 0.0;

            CubicEase ease = new CubicEase();
            ease.EasingMode = EasingMode.EaseOut;
            Duration dur = new Duration(TimeSpan.FromMilliseconds(170));

            DoubleAnimation animX = new DoubleAnimation(startX, 0.0, dur);
            animX.EasingFunction = ease;
            DoubleAnimation animY = new DoubleAnimation(startY, 0.0, dur);
            animY.EasingFunction = ease;
            DoubleAnimation animOpacity = new DoubleAnimation(0.0, 1.0, new Duration(TimeSpan.FromMilliseconds(150)));
            animOpacity.EasingFunction = ease;

            _openSlideTransform.BeginAnimation(TranslateTransform.XProperty, animX);
            _openSlideTransform.BeginAnimation(TranslateTransform.YProperty, animY);
            _shellCard.BeginAnimation(UIElement.OpacityProperty, animOpacity);
        }

        private void OnPreviewKeyDownHandler(object sender, KeyEventArgs e)
        {
            if (e.Key == Key.Escape)
            {
                e.Handled = true;
                CloseGracefully();
                return;
            }
            if (e.Key == Key.Enter && _visibleApps.Count > 0)
            {
                e.Handled = true;
                int launchIdx = (_selectedIndex >= 0 && _selectedIndex < _visibleApps.Count) ? _selectedIndex : 0;
                LaunchApp(_visibleApps[launchIdx]);
                return;
            }
            if (e.Key == Key.Tab)
            {
                e.Handled = true;
                int nextIdx = ((int)_activeCategory + 1) % 4;
                SelectCategory((StartMenuCategory)nextIdx);
                return;
            }
            if ((Keyboard.Modifiers & ModifierKeys.Control) == ModifierKeys.Control)
            {
                if (e.Key == Key.D1) { e.Handled = true; SelectCategory(StartMenuCategory.All); return; }
                if (e.Key == Key.D2) { e.Handled = true; SelectCategory(StartMenuCategory.Favorites); return; }
                if (e.Key == Key.D3) { e.Handled = true; SelectCategory(StartMenuCategory.Installed); return; }
                if (e.Key == Key.D4) { e.Handled = true; SelectCategory(StartMenuCategory.System); return; }
            }
            if (_visibleApps.Count > 0)
            {
                bool queryEmpty = string.IsNullOrEmpty(_searchBox.Text);
                if (e.Key == Key.Down)
                {
                    e.Handled = true;
                    _selectedIndex = Math.Min(_visibleApps.Count - 1, _selectedIndex + 5);
                    UpdateSelectedTileVisuals();
                    return;
                }
                if (e.Key == Key.Up)
                {
                    e.Handled = true;
                    _selectedIndex = Math.Max(0, _selectedIndex - 5);
                    UpdateSelectedTileVisuals();
                    return;
                }
                if (queryEmpty && e.Key == Key.Right)
                {
                    e.Handled = true;
                    _selectedIndex = Math.Min(_visibleApps.Count - 1, _selectedIndex + 1);
                    UpdateSelectedTileVisuals();
                    return;
                }
                if (queryEmpty && e.Key == Key.Left)
                {
                    e.Handled = true;
                    _selectedIndex = Math.Max(0, _selectedIndex - 1);
                    UpdateSelectedTileVisuals();
                    return;
                }
            }
        }

        private void UpdateSelectedTileVisuals()
        {
            bool dark = _settings.DarkMode;
            Brush selBg = new SolidColorBrush(dark ? Color.FromArgb(44, 56, 189, 248) : Color.FromArgb(34, 2, 132, 199));
            Brush selBorder = new SolidColorBrush(dark ? Color.FromArgb(145, 125, 211, 252) : Color.FromArgb(145, 2, 132, 199));
            for (int i = 0; i < _tileBorders.Count; i++)
            {
                Border b = _tileBorders[i];
                if (i == _selectedIndex)
                {
                    b.Background = selBg;
                    b.BorderBrush = selBorder;
                    b.BringIntoView();
                }
                else
                {
                    b.Background = Brushes.Transparent;
                    b.BorderBrush = Brushes.Transparent;
                }
            }
        }

        private void SelectCategory(StartMenuCategory category)
        {
            if (_activeCategory == category) return;
            _activeCategory = category;
            _selectedIndex = 0;
            if (_onCategoryChanged != null)
            {
                _onCategoryChanged(_activeCategory);
            }
            RebuildTabs();
            RenderAppGrid();
            _gridScroller.ScrollToTop();
        }

        private void LoadApps(bool forceRefresh)
        {
            try
            {
                _allApps = _getInstalledApps != null
                    ? _getInstalledApps(forceRefresh)
                    : new List<AppCandidate>();
            }
            catch
            {
                _allApps = new List<AppCandidate>();
            }

            RenderAppGrid();
        }

        private bool IsExplicitFavorite(string canonicalKey)
        {
            if (string.IsNullOrWhiteSpace(canonicalKey) || _settings.StartMenuFavoriteKeys == null)
                return false;
            foreach (string key in _settings.StartMenuFavoriteKeys)
            {
                if (string.Equals(key, canonicalKey, StringComparison.OrdinalIgnoreCase))
                    return true;
            }
            return false;
        }

        private void RebuildTabs()
        {
            _tabsHost.Children.Clear();
            bool dark = _settings.DarkMode;
            Brush fgPrimary = new SolidColorBrush(dark ? Color.FromRgb(245, 248, 255) : Color.FromRgb(15, 23, 42));
            Brush fgMuted = new SolidColorBrush(dark ? Color.FromRgb(158, 174, 198) : Color.FromRgb(92, 108, 132));
            Brush trackBg = new SolidColorBrush(dark ? Color.FromArgb(30, 255, 255, 255) : Color.FromArgb(20, 15, 23, 42));
            Brush activeBg = new SolidColorBrush(dark ? Color.FromArgb(68, 255, 255, 255) : Color.FromRgb(255, 255, 255));

            Border segmented = new Border();
            segmented.CornerRadius = new CornerRadius(10);
            segmented.Background = trackBg;
            segmented.BorderBrush = new SolidColorBrush(dark ? Color.FromArgb(28, 255, 255, 255) : Color.FromArgb(22, 15, 23, 42));
            segmented.BorderThickness = new Thickness(1);
            segmented.Padding = new Thickness(2);

            StackPanel row = new StackPanel();
            row.Orientation = Orientation.Horizontal;

            row.Children.Add(CreateTabButton(
                "Alles",
                _activeCategory == StartMenuCategory.All,
                "Favorieten bovenaan met direct alle apps eronder (Ctrl+1)",
                activeBg,
                fgPrimary,
                fgMuted,
                delegate { SelectCategory(StartMenuCategory.All); }));

            row.Children.Add(CreateTabButton(
                "Favorieten",
                _activeCategory == StartMenuCategory.Favorites,
                "Alleen favoriete en vastgezette apps (Ctrl+2)",
                activeBg,
                fgPrimary,
                fgMuted,
                delegate { SelectCategory(StartMenuCategory.Favorites); }));

            row.Children.Add(CreateTabButton(
                "Geïnstalleerd",
                _activeCategory == StartMenuCategory.Installed,
                "Geïnstalleerde apps op deze pc (Ctrl+3)",
                activeBg,
                fgPrimary,
                fgMuted,
                delegate { SelectCategory(StartMenuCategory.Installed); }));

            row.Children.Add(CreateTabButton(
                "Systeem",
                _activeCategory == StartMenuCategory.System,
                "Windows systeemhulpmiddelen (Ctrl+4)",
                activeBg,
                fgPrimary,
                fgMuted,
                delegate { SelectCategory(StartMenuCategory.System); }));

            segmented.Child = row;
            _tabsHost.Children.Add(segmented);
        }

        private static Border CreateTabButton(
            string label,
            bool active,
            string tooltip,
            Brush activeBg,
            Brush fgPrimary,
            Brush fgMuted,
            Action onClick)
        {
            Border btn = new Border();
            btn.CornerRadius = new CornerRadius(7.5);
            btn.Padding = new Thickness(12, 4.5, 12, 4.5);
            btn.Background = active ? activeBg : Brushes.Transparent;
            btn.Cursor = Cursors.Hand;
            btn.ToolTip = tooltip;

            TextBlock txt = new TextBlock();
            txt.Text = label;
            txt.FontSize = 12;
            txt.FontWeight = active ? FontWeights.SemiBold : FontWeights.Normal;
            txt.Foreground = active ? fgPrimary : fgMuted;
            btn.Child = txt;

            btn.MouseLeftButtonUp += delegate(object s, MouseButtonEventArgs e)
            {
                e.Handled = true;
                onClick();
            };
            return btn;
        }

        private List<AppCandidate> BuildFavoritesList(HashSet<string> favoriteKeys)
        {
            List<AppCandidate> favs = new List<AppCandidate>();
            HashSet<string> added = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (AppCandidate app in _allApps)
            {
                if (favoriteKeys.Contains(app.CanonicalKey) && added.Add(app.CanonicalKey))
                {
                    favs.Add(app);
                }
            }
            foreach (DockItem pin in _settings.PinnedItems)
            {
                string key = DockItemIdentity.ComputeCanonicalKey(pin.TargetPath, pin.Arguments);
                if (!added.Add(key)) continue;
                favs.Add(new AppCandidate(
                    pin.DisplayName,
                    pin.TargetPath,
                    pin.SourcePath ?? pin.TargetPath,
                    pin.Arguments,
                    pin.WorkingDirectory,
                    pin.Kind,
                    "Vastgezet",
                    key,
                    true));
            }
            return favs;
        }

        private TextBlock CreateSectionHeading(string text, Brush fgMuted, bool topSpacing)
        {
            TextBlock heading = new TextBlock();
            heading.Text = text;
            heading.FontSize = 10.5;
            heading.FontWeight = FontWeights.SemiBold;
            heading.Foreground = fgMuted;
            heading.Margin = new Thickness(6, topSpacing ? 10 : 2, 6, 6);
            return heading;
        }

        private void RenderAppGrid()
        {
            _contentHost.Children.Clear();
            _visibleApps = new List<AppCandidate>();
            _tileBorders = new List<Border>();

            bool dark = _settings.DarkMode;
            Brush fgPrimary = new SolidColorBrush(dark ? Color.FromRgb(245, 248, 255) : Color.FromRgb(15, 23, 42));
            Brush fgMuted = new SolidColorBrush(dark ? Color.FromRgb(158, 174, 198) : Color.FromRgb(92, 108, 132));
            Brush hoverBg = new SolidColorBrush(dark ? Color.FromArgb(40, 255, 255, 255) : Color.FromArgb(26, 15, 23, 42));
            Brush hoverBorder = new SolidColorBrush(dark ? Color.FromArgb(62, 255, 255, 255) : Color.FromArgb(44, 15, 23, 42));
            Brush dividerBrush = new SolidColorBrush(dark ? Color.FromArgb(30, 255, 255, 255) : Color.FromArgb(24, 15, 23, 42));

            string query = (_searchBox.Text ?? string.Empty).Trim();
            bool searching = query.Length > 0;
            HashSet<string> favoriteKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            if (_settings.StartMenuFavoriteKeys != null)
            {
                foreach (string fk in _settings.StartMenuFavoriteKeys)
                {
                    if (!string.IsNullOrWhiteSpace(fk)) favoriteKeys.Add(fk);
                }
            }

            List<AppCandidate> favSection = new List<AppCandidate>();
            List<AppCandidate> mainSection = new List<AppCandidate>();

            if (searching)
            {
                HashSet<string> added = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                foreach (AppCandidate app in _allApps)
                {
                    if (app.DisplayName.IndexOf(query, StringComparison.OrdinalIgnoreCase) >= 0 && added.Add(app.CanonicalKey))
                    {
                        mainSection.Add(app);
                        if (mainSection.Count >= 75) break;
                    }
                }
                foreach (DockItem pin in _settings.PinnedItems)
                {
                    if (mainSection.Count >= 75) break;
                    string key = DockItemIdentity.ComputeCanonicalKey(pin.TargetPath, pin.Arguments);
                    if (pin.DisplayName.IndexOf(query, StringComparison.OrdinalIgnoreCase) >= 0 && added.Add(key))
                    {
                        mainSection.Add(new AppCandidate(
                            pin.DisplayName,
                            pin.TargetPath,
                            pin.SourcePath ?? pin.TargetPath,
                            pin.Arguments,
                            pin.WorkingDirectory,
                            pin.Kind,
                            "Vastgezet",
                            key,
                            true));
                    }
                }
            }
            else if (_activeCategory == StartMenuCategory.All)
            {
                favSection = BuildFavoritesList(favoriteKeys);
                HashSet<string> favSet = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                foreach (AppCandidate f in favSection) favSet.Add(f.CanonicalKey);
                foreach (AppCandidate app in _allApps)
                {
                    if (!favSet.Contains(app.CanonicalKey))
                    {
                        mainSection.Add(app);
                    }
                }
            }
            else if (_activeCategory == StartMenuCategory.Favorites)
            {
                mainSection = BuildFavoritesList(favoriteKeys);
            }
            else if (_activeCategory == StartMenuCategory.Installed)
            {
                foreach (AppCandidate app in _allApps)
                {
                    if (!InstalledAppScanner.IsSystemApp(app))
                    {
                        mainSection.Add(app);
                    }
                }
            }
            else
            {
                foreach (AppCandidate app in _allApps)
                {
                    if (InstalledAppScanner.IsSystemApp(app))
                    {
                        mainSection.Add(app);
                    }
                }
            }

            foreach (AppCandidate c in favSection) _visibleApps.Add(c);
            foreach (AppCandidate c in mainSection) _visibleApps.Add(c);

            if (_selectedIndex >= _visibleApps.Count) _selectedIndex = 0;

            string userName = Environment.UserName ?? "Gebruiker";
            string categoryWord = searching
                ? (_visibleApps.Count == 1 ? "resultaat" : "resultaten")
                : (_activeCategory == StartMenuCategory.All
                    ? "apps"
                    : (_activeCategory == StartMenuCategory.Favorites
                        ? "favorieten"
                        : (_activeCategory == StartMenuCategory.Installed ? "geïnstalleerd" : "systeem")));
            _footerCountText.Text = userName + "  ·  " + _visibleApps.Count + " " + categoryWord;

            if (_visibleApps.Count == 0)
            {
                StackPanel empty = new StackPanel();
                empty.HorizontalAlignment = HorizontalAlignment.Center;
                empty.Margin = new Thickness(24, 52, 24, 0);

                TextBlock msg = new TextBlock();
                if (searching)
                {
                    msg.Text = "Geen apps gevonden voor '" + query + "'";
                }
                else if (_activeCategory == StartMenuCategory.Favorites)
                {
                    msg.Text = "Nog geen favorieten. Klik op de ster op een app-tegel om als favoriet op te slaan.";
                }
                else if (_activeCategory == StartMenuCategory.Installed)
                {
                    msg.Text = "Geen losse geïnstalleerde apps gevonden.";
                }
                else
                {
                    msg.Text = "Geen apps gevonden.";
                }
                msg.FontSize = 13;
                msg.Foreground = fgMuted;
                msg.TextWrapping = TextWrapping.Wrap;
                msg.TextAlignment = TextAlignment.Center;
                msg.HorizontalAlignment = HorizontalAlignment.Center;
                empty.Children.Add(msg);

                if (searching)
                {
                    Border winSearchBtn = CreateSubtleFooterButton("Zoeken in Windows (Win+S)", dark, fgPrimary, fgPrimary, delegate
                    {
                        CloseGracefully();
                        if (_onOpenWindowsSearch != null) _onOpenWindowsSearch();
                    });
                    winSearchBtn.Margin = new Thickness(0, 12, 0, 0);
                    winSearchBtn.HorizontalAlignment = HorizontalAlignment.Center;
                    empty.Children.Add(winSearchBtn);
                }
                else if (_activeCategory == StartMenuCategory.Favorites)
                {
                    Border browseBtn = CreateSubtleFooterButton("Bekijk Alles", dark, fgPrimary, fgPrimary, delegate
                    {
                        SelectCategory(StartMenuCategory.All);
                    });
                    browseBtn.Margin = new Thickness(0, 12, 0, 0);
                    browseBtn.HorizontalAlignment = HorizontalAlignment.Center;
                    empty.Children.Add(browseBtn);
                }

                _contentHost.Children.Add(empty);
                return;
            }

            int tileOrdinal = 0;

            if (!searching && _activeCategory == StartMenuCategory.All && favSection.Count > 0)
            {
                _contentHost.Children.Add(CreateSectionHeading("FAVORIETEN (" + favSection.Count + ")", fgMuted, false));
                UniformGrid favGrid = new UniformGrid();
                favGrid.Columns = 5;
                favGrid.HorizontalAlignment = HorizontalAlignment.Stretch;
                foreach (AppCandidate candidate in favSection)
                {
                    AppCandidate captured = candidate;
                    bool isStarred = favoriteKeys.Contains(captured.CanonicalKey);
                    Border tile = CreateAppTile(captured, tileOrdinal, isStarred, fgPrimary, hoverBg, hoverBorder);
                    _tileBorders.Add(tile);
                    favGrid.Children.Add(tile);
                    tileOrdinal++;
                }
                _contentHost.Children.Add(favGrid);

                if (mainSection.Count > 0)
                {
                    Border sep = new Border();
                    sep.Height = 1;
                    sep.Background = dividerBrush;
                    sep.Margin = new Thickness(6, 10, 6, 4);
                    _contentHost.Children.Add(sep);
                    _contentHost.Children.Add(CreateSectionHeading("ALLE APPS (" + mainSection.Count + ")", fgMuted, false));
                }
            }
            else if (searching)
            {
                _contentHost.Children.Add(CreateSectionHeading("ZOEKRESULTATEN (" + mainSection.Count + ")", fgMuted, false));
            }
            else if (_activeCategory == StartMenuCategory.All && mainSection.Count > 0)
            {
                _contentHost.Children.Add(CreateSectionHeading("ALLE APPS (" + mainSection.Count + ")", fgMuted, false));
            }

            if (mainSection.Count > 0)
            {
                UniformGrid grid = new UniformGrid();
                grid.Columns = 5;
                grid.HorizontalAlignment = HorizontalAlignment.Stretch;

                foreach (AppCandidate candidate in mainSection)
                {
                    AppCandidate captured = candidate;
                    bool isStarred = favoriteKeys.Contains(captured.CanonicalKey);
                    Border tile = CreateAppTile(captured, tileOrdinal, isStarred, fgPrimary, hoverBg, hoverBorder);
                    _tileBorders.Add(tile);
                    grid.Children.Add(tile);
                    tileOrdinal++;
                }

                _contentHost.Children.Add(grid);
            }

            if (_tileBorders.Count > 0)
            {
                UpdateSelectedTileVisuals();
            }
        }

        private Border CreateAppTile(
            AppCandidate app,
            int tileIndex,
            bool isStarred,
            Brush fgPrimary,
            Brush hoverBg,
            Brush hoverBorder)
        {
            bool dark = _settings.DarkMode;

            Border tile = new Border();
            tile.CornerRadius = new CornerRadius(14);
            tile.Padding = new Thickness(6, 10, 6, 9);
            tile.Margin = new Thickness(3);
            tile.Background = Brushes.Transparent;
            tile.BorderBrush = Brushes.Transparent;
            tile.BorderThickness = new Thickness(1);
            tile.Cursor = Cursors.Hand;
            tile.ToolTip = app.DisplayName;

            Grid tileLayers = new Grid();

            StackPanel stack = new StackPanel();
            stack.HorizontalAlignment = HorizontalAlignment.Center;

            ImageSource iconSrc = _iconExtractor.GetIconForFile(app.TargetPath);
            if (iconSrc == null && !string.IsNullOrWhiteSpace(app.SourcePath))
            {
                iconSrc = _iconExtractor.GetIconForFile(app.SourcePath);
            }

            if (iconSrc != null)
            {
                Image img = new Image();
                img.Source = iconSrc;
                img.Width = 44;
                img.Height = 44;
                img.HorizontalAlignment = HorizontalAlignment.Center;
                RenderOptions.SetBitmapScalingMode(img, BitmapScalingMode.HighQuality);
                stack.Children.Add(img);
            }
            else
            {
                Border fallback = new Border();
                fallback.Width = 44;
                fallback.Height = 44;
                fallback.CornerRadius = new CornerRadius(12);
                fallback.Background = new LinearGradientBrush(
                    Color.FromRgb(56, 189, 248),
                    Color.FromRgb(37, 99, 235),
                    new Point(0, 0),
                    new Point(1, 1));
                fallback.HorizontalAlignment = HorizontalAlignment.Center;
                TextBlock letter = new TextBlock();
                letter.Text = string.IsNullOrEmpty(app.DisplayName) ? "A" : app.DisplayName.Substring(0, 1).ToUpperInvariant();
                letter.FontSize = 18;
                letter.FontWeight = FontWeights.SemiBold;
                letter.Foreground = Brushes.White;
                letter.HorizontalAlignment = HorizontalAlignment.Center;
                letter.VerticalAlignment = VerticalAlignment.Center;
                fallback.Child = letter;
                stack.Children.Add(fallback);
            }

            TextBlock title = new TextBlock();
            title.Text = app.DisplayName;
            title.FontSize = 11.5;
            title.Foreground = fgPrimary;
            title.TextAlignment = TextAlignment.Center;
            title.TextWrapping = TextWrapping.Wrap;
            title.TextTrimming = TextTrimming.CharacterEllipsis;
            title.MaxWidth = 100;
            title.MaxHeight = 32;
            title.Margin = new Thickness(0, 7, 0, 0);
            stack.Children.Add(title);

            tileLayers.Children.Add(stack);

            // Top-right favorite star toggle button
            Border starBtn = new Border();
            starBtn.Width = 20;
            starBtn.Height = 20;
            starBtn.CornerRadius = new CornerRadius(10);
            starBtn.HorizontalAlignment = HorizontalAlignment.Right;
            starBtn.VerticalAlignment = VerticalAlignment.Top;
            starBtn.Margin = new Thickness(0, -4, -1, 0);
            starBtn.Cursor = Cursors.Hand;
            starBtn.Background = isStarred
                ? new SolidColorBrush(dark ? Color.FromArgb(42, 251, 191, 36) : Color.FromArgb(34, 245, 158, 11))
                : new SolidColorBrush(dark ? Color.FromArgb(46, 15, 23, 42) : Color.FromArgb(34, 15, 23, 42));
            starBtn.ToolTip = isStarred ? "Verwijderen uit Favorieten" : "Toevoegen aan Favorieten";
            starBtn.Visibility = isStarred ? Visibility.Visible : Visibility.Collapsed;
            System.Windows.Shapes.Path starGlyph = CreateGlyph(
                StarGlyphData,
                11,
                new SolidColorBrush(isStarred ? Color.FromRgb(251, 191, 36) : (dark ? Color.FromRgb(203, 213, 225) : Color.FromRgb(71, 85, 105))));
            starBtn.Child = starGlyph;
            starBtn.MouseLeftButtonUp += delegate(object s, MouseButtonEventArgs e)
            {
                e.Handled = true;
                if (_onToggleFavorite != null)
                {
                    _onToggleFavorite(app);
                    RenderAppGrid();
                }
            };
            tileLayers.Children.Add(starBtn);

            // Top-left pin / already-pinned badge on hover
            Border pinBtn = new Border();
            pinBtn.Width = 20;
            pinBtn.Height = 20;
            pinBtn.CornerRadius = new CornerRadius(10);
            pinBtn.HorizontalAlignment = HorizontalAlignment.Left;
            pinBtn.VerticalAlignment = VerticalAlignment.Top;
            pinBtn.Margin = new Thickness(-1, -4, 0, 0);
            pinBtn.Cursor = app.AlreadyPinned ? Cursors.Arrow : Cursors.Hand;
            pinBtn.Background = app.AlreadyPinned
                ? new SolidColorBrush(Color.FromArgb(190, 16, 185, 129))
                : new SolidColorBrush(Color.FromArgb(205, 14, 165, 233));
            pinBtn.ToolTip = app.AlreadyPinned ? "Al vastgezet in Dock" : "Vastzetten in Dock";
            pinBtn.Visibility = Visibility.Collapsed;
            TextBlock pinTxt = new TextBlock();
            pinTxt.Text = app.AlreadyPinned ? "✓" : "+";
            pinTxt.FontSize = 11.5;
            pinTxt.FontWeight = FontWeights.Bold;
            pinTxt.Foreground = Brushes.White;
            pinTxt.HorizontalAlignment = HorizontalAlignment.Center;
            pinTxt.VerticalAlignment = VerticalAlignment.Center;
            pinBtn.Child = pinTxt;
            if (!app.AlreadyPinned && _onPinCandidate != null)
            {
                pinBtn.MouseLeftButtonUp += delegate(object s, MouseButtonEventArgs e)
                {
                    e.Handled = true;
                    _onPinCandidate(app);
                    LoadApps(true);
                };
            }
            tileLayers.Children.Add(pinBtn);

            tile.Child = tileLayers;

            int capturedIdx = tileIndex;
            tile.MouseEnter += delegate
            {
                _selectedIndex = capturedIdx;
                tile.Background = hoverBg;
                tile.BorderBrush = hoverBorder;
                starBtn.Visibility = Visibility.Visible;
                pinBtn.Visibility = Visibility.Visible;
            };
            tile.MouseLeave += delegate
            {
                if (_selectedIndex != capturedIdx)
                {
                    tile.Background = Brushes.Transparent;
                    tile.BorderBrush = Brushes.Transparent;
                }
                else
                {
                    UpdateSelectedTileVisuals();
                }
                starBtn.Visibility = isStarred ? Visibility.Visible : Visibility.Collapsed;
                pinBtn.Visibility = Visibility.Collapsed;
            };
            tile.MouseLeftButtonUp += delegate(object s, MouseButtonEventArgs e)
            {
                e.Handled = true;
                LaunchApp(app);
            };

            ContextMenu ctx = NativeSettingsWindow.CreateTahoeContextMenu(_settings.DarkMode);
            ctx.Opened += delegate { _suppressDeactivateClose = true; };
            ctx.Closed += delegate { _suppressDeactivateClose = false; };

            MenuItem openItem = new MenuItem();
            openItem.Header = "Starten";
            openItem.Click += delegate { LaunchApp(app); };
            ctx.Items.Add(openItem);

            if (_onToggleFavorite != null)
            {
                MenuItem favItem = new MenuItem();
                favItem.Header = isStarred ? "Verwijderen uit Favorieten" : "Toevoegen aan Favorieten";
                favItem.Click += delegate
                {
                    _onToggleFavorite(app);
                    RenderAppGrid();
                };
                ctx.Items.Add(favItem);
            }

            if (!app.AlreadyPinned && _onPinCandidate != null)
            {
                MenuItem pinItem = new MenuItem();
                pinItem.Header = "Vastzetten in Dock";
                pinItem.Click += delegate
                {
                    _onPinCandidate(app);
                    LoadApps(true);
                };
                ctx.Items.Add(pinItem);
            }

            MenuItem folderItem = new MenuItem();
            folderItem.Header = "Bestandslocatie openen";
            folderItem.Click += delegate
            {
                try
                {
                    string fileToSelect = !string.IsNullOrWhiteSpace(app.TargetPath) ? app.TargetPath : app.SourcePath;
                    string expanded = Environment.ExpandEnvironmentVariables(fileToSelect ?? string.Empty);
                    if (!string.IsNullOrWhiteSpace(expanded) && File.Exists(expanded))
                    {
                        string q = ((char)34).ToString();
                        Process.Start("explorer.exe", "/select," + q + expanded + q);
                        CloseGracefully();
                    }
                }
                catch { }
            };
            ctx.Items.Add(folderItem);

            tile.ContextMenu = ctx;
            return tile;
        }

        private void LaunchApp(AppCandidate app)
        {
            if (app == null) return;
            CloseGracefully();
            try
            {
                string launchPath = !string.IsNullOrWhiteSpace(app.SourcePath) && File.Exists(Environment.ExpandEnvironmentVariables(app.SourcePath))
                    ? Environment.ExpandEnvironmentVariables(app.SourcePath)
                    : Environment.ExpandEnvironmentVariables(app.TargetPath ?? string.Empty);

                ProcessStartInfo psi = new ProcessStartInfo();
                psi.FileName = launchPath;
                psi.UseShellExecute = true;
                if (!string.IsNullOrWhiteSpace(app.Arguments) &&
                    !launchPath.EndsWith(".lnk", StringComparison.OrdinalIgnoreCase))
                {
                    psi.Arguments = app.Arguments;
                }
                if (!string.IsNullOrWhiteSpace(app.WorkingDirectory) && Directory.Exists(app.WorkingDirectory))
                {
                    psi.WorkingDirectory = app.WorkingDirectory;
                }
                Process.Start(psi);
            }
            catch { }
        }

        private void OpenPowerMenu(Border anchor)
        {
            ContextMenu powerMenu = NativeSettingsWindow.CreateTahoeContextMenu(_settings.DarkMode);
            powerMenu.PlacementTarget = anchor;
            powerMenu.Placement = PlacementMode.Top;
            powerMenu.Opened += delegate { _suppressDeactivateClose = true; };
            powerMenu.Closed += delegate { _suppressDeactivateClose = false; };

            MenuItem lockItem = new MenuItem();
            lockItem.Header = "Vergrendelen";
            lockItem.Click += delegate
            {
                CloseGracefully();
                ShellInputHelper.LockWorkstation();
            };
            powerMenu.Items.Add(lockItem);

            MenuItem sleepItem = new MenuItem();
            sleepItem.Header = "Slaapstand";
            sleepItem.Click += delegate
            {
                CloseGracefully();
                ShellInputHelper.SleepComputer();
            };
            powerMenu.Items.Add(sleepItem);

            MenuItem hibernateItem = new MenuItem();
            hibernateItem.Header = "Sluimerstand";
            hibernateItem.Click += delegate
            {
                CloseGracefully();
                ShellInputHelper.HibernateComputer();
            };
            powerMenu.Items.Add(hibernateItem);

            powerMenu.Items.Add(new Separator());

            MenuItem restartItem = new MenuItem();
            restartItem.Header = "Opnieuw opstarten...";
            restartItem.Click += delegate
            {
                _suppressDeactivateClose = true;
                MessageBoxResult res = MessageBox.Show(
                    "Weet je zeker dat je Windows opnieuw wilt opstarten?",
                    "MacDock - Opnieuw opstarten",
                    MessageBoxButton.YesNo,
                    MessageBoxImage.Question);
                _suppressDeactivateClose = false;
                if (res == MessageBoxResult.Yes)
                {
                    CloseGracefully();
                    ShellInputHelper.RestartComputer();
                }
            };
            powerMenu.Items.Add(restartItem);

            MenuItem shutdownItem = new MenuItem();
            shutdownItem.Header = "Afsluiten...";
            shutdownItem.Click += delegate
            {
                _suppressDeactivateClose = true;
                MessageBoxResult res = MessageBox.Show(
                    "Weet je zeker dat je de pc wilt afsluiten?",
                    "MacDock - Afsluiten",
                    MessageBoxButton.YesNo,
                    MessageBoxImage.Warning);
                _suppressDeactivateClose = false;
                if (res == MessageBoxResult.Yes)
                {
                    CloseGracefully();
                    ShellInputHelper.ShutdownComputer();
                }
            };
            powerMenu.Items.Add(shutdownItem);

            powerMenu.IsOpen = true;
        }

        private static Border CreateSubtleFooterButton(
            string text,
            bool dark,
            Brush fgIdle,
            Brush fgHover,
            Action onClick)
        {
            Brush hoverBg = new SolidColorBrush(dark ? Color.FromArgb(34, 255, 255, 255) : Color.FromArgb(20, 15, 23, 42));
            Border btn = new Border();
            btn.CornerRadius = new CornerRadius(8);
            btn.Padding = new Thickness(10, 5, 10, 5);
            btn.Background = Brushes.Transparent;
            btn.Cursor = Cursors.Hand;

            TextBlock lbl = new TextBlock();
            lbl.Text = text;
            lbl.FontSize = 12;
            lbl.FontWeight = FontWeights.Medium;
            lbl.Foreground = fgIdle;
            btn.Child = lbl;

            btn.MouseEnter += delegate
            {
                btn.Background = hoverBg;
                lbl.Foreground = fgHover;
            };
            btn.MouseLeave += delegate
            {
                btn.Background = Brushes.Transparent;
                lbl.Foreground = fgIdle;
            };
            btn.MouseLeftButtonUp += delegate(object s, MouseButtonEventArgs e)
            {
                e.Handled = true;
                onClick();
            };
            return btn;
        }

        private static Border CreateIconActionButton(
            string pathData,
            double glyphSize,
            string tooltip,
            bool dark,
            Brush fgIdle,
            Brush fgHover,
            Action onClick)
        {
            Brush hoverBg = new SolidColorBrush(dark ? Color.FromArgb(34, 255, 255, 255) : Color.FromArgb(20, 15, 23, 42));
            Border btn = new Border();
            btn.Width = 28;
            btn.Height = 28;
            btn.CornerRadius = new CornerRadius(8);
            btn.Background = Brushes.Transparent;
            btn.Cursor = Cursors.Hand;
            btn.ToolTip = tooltip;

            System.Windows.Shapes.Path glyph = CreateGlyph(pathData, glyphSize, fgIdle);
            glyph.HorizontalAlignment = HorizontalAlignment.Center;
            glyph.VerticalAlignment = VerticalAlignment.Center;
            btn.Child = glyph;

            btn.MouseEnter += delegate
            {
                btn.Background = hoverBg;
                glyph.Fill = fgHover;
            };
            btn.MouseLeave += delegate
            {
                btn.Background = Brushes.Transparent;
                glyph.Fill = fgIdle;
            };
            btn.MouseLeftButtonUp += delegate(object s, MouseButtonEventArgs e)
            {
                e.Handled = true;
                onClick();
            };
            return btn;
        }

        private static System.Windows.Shapes.Path CreateGlyph(string pathData, double size, Brush fill)
        {
            System.Windows.Shapes.Path p = new System.Windows.Shapes.Path();
            p.Data = Geometry.Parse(pathData);
            p.Fill = fill;
            p.Stretch = Stretch.Uniform;
            p.Width = size;
            p.Height = size;
            p.VerticalAlignment = VerticalAlignment.Center;
            return p;
        }

        private static Color ResolveAccentRgb(bool dark)
        {
            return dark ? Color.FromRgb(56, 189, 248) : Color.FromRgb(2, 132, 199);
        }

        [DllImport("user32.dll")]
        private static extern int GetWindowLong(IntPtr hwnd, int index);

        [DllImport("user32.dll")]
        private static extern int SetWindowLong(IntPtr hwnd, int index, int newStyle);
    }

    public static class SpotlightCalculator
    {
        public static bool TryEvaluate(string rawInput, out string formattedResult)
        {
            formattedResult = null;
            if (string.IsNullOrWhiteSpace(rawInput)) return false;

            string trimmed = rawInput.Trim();
            if (trimmed.StartsWith("="))
            {
                trimmed = trimmed.Substring(1).Trim();
            }
            if (trimmed.Length == 0 || trimmed.Length > 96) return false;

            // Vereis een operator, haakjes of wiskundefunctie zodat losse jaartallen (zoals "2026") als zoekopdracht werken
            bool hasOperator = false;
            bool hasDigit = false;
            for (int i = 0; i < trimmed.Length; i++)
            {
                char ch = trimmed[i];
                if (ch >= '0' && ch <= '9') hasDigit = true;
                if (ch == '+' || ch == '-' || ch == '*' || ch == '/' || ch == '%' || ch == '^' || ch == '(' || ch == ')' || ch == 'x' || ch == 'X' || ch == '×' || ch == '÷')
                {
                    if (i > 0 || ch == '(') hasOperator = true;
                }
            }
            string lowerCheck = trimmed.ToLowerInvariant();
            if (lowerCheck.Contains("sqrt(") || lowerCheck.Contains("abs(")) hasOperator = true;
            if (!hasDigit || !hasOperator) return false;

            string normalized = trimmed
                .Replace(',', '.')
                .Replace('×', '*')
                .Replace('÷', '/');

            // Vervang 'x'/'X' alleen wanneer het tussen getallen/haakjes staat als vermenigvuldiging
            StringBuilder clean = new StringBuilder(normalized.Length);
            for (int i = 0; i < normalized.Length; i++)
            {
                char c = normalized[i];
                if ((c == 'x' || c == 'X') && i > 0 && i + 1 < normalized.Length)
                {
                    clean.Append('*');
                }
                else
                {
                    clean.Append(c);
                }
            }

            Parser parser = new Parser(clean.ToString());
            double value;
            if (!parser.TryParseExpression(out value) || !parser.IsAtEnd()) return false;
            if (double.IsNaN(value) || double.IsInfinity(value)) return false;

            double rounded = Math.Round(value, 10);
            if (Math.Abs(rounded - Math.Round(rounded)) < 1e-9 && Math.Abs(rounded) < 1e15)
            {
                formattedResult = ((long)Math.Round(rounded)).ToString(CultureInfo.InvariantCulture);
            }
            else
            {
                formattedResult = rounded.ToString("G12", CultureInfo.InvariantCulture);
            }
            return true;
        }

        private sealed class Parser
        {
            private readonly string _text;
            private int _pos;

            public Parser(string text)
            {
                _text = text;
                _pos = 0;
            }

            public bool IsAtEnd()
            {
                SkipWs();
                return _pos >= _text.Length;
            }

            public bool TryParseExpression(out double result)
            {
                return TryParseAddSub(out result);
            }

            private void SkipWs()
            {
                while (_pos < _text.Length && char.IsWhiteSpace(_text[_pos])) _pos++;
            }

            private bool TryParseAddSub(out double result)
            {
                if (!TryParseMulDiv(out result)) return false;
                while (true)
                {
                    SkipWs();
                    if (_pos >= _text.Length) break;
                    char op = _text[_pos];
                    if (op != '+' && op != '-') break;
                    _pos++;
                    double rhs;
                    if (!TryParseMulDiv(out rhs)) return false;
                    result = op == '+' ? (result + rhs) : (result - rhs);
                }
                return true;
            }

            private bool TryParseMulDiv(out double result)
            {
                if (!TryParsePower(out result)) return false;
                while (true)
                {
                    SkipWs();
                    if (_pos >= _text.Length) break;
                    char op = _text[_pos];
                    if (op != '*' && op != '/' && op != '%') break;
                    _pos++;
                    double rhs;
                    if (!TryParsePower(out rhs)) return false;
                    if (op == '*') result = result * rhs;
                    else if (op == '/')
                    {
                        if (Math.Abs(rhs) < 1e-15) return false;
                        result = result / rhs;
                    }
                    else
                    {
                        if (Math.Abs(rhs) < 1e-15) return false;
                        result = result % rhs;
                    }
                }
                return true;
            }

            private bool TryParsePower(out double result)
            {
                if (!TryParseUnary(out result)) return false;
                SkipWs();
                if (_pos < _text.Length && _text[_pos] == '^')
                {
                    _pos++;
                    double exp;
                    if (!TryParsePower(out exp)) return false;
                    result = Math.Pow(result, exp);
                }
                return true;
            }

            private bool TryParseUnary(out double result)
            {
                SkipWs();
                if (_pos < _text.Length && _text[_pos] == '+')
                {
                    _pos++;
                    return TryParseUnary(out result);
                }
                if (_pos < _text.Length && _text[_pos] == '-')
                {
                    _pos++;
                    if (!TryParseUnary(out result)) return false;
                    result = -result;
                    return true;
                }
                return TryParsePrimary(out result);
            }

            private bool TryParsePrimary(out double result)
            {
                result = 0;
                SkipWs();
                if (_pos >= _text.Length) return false;

                if (_text[_pos] == '(')
                {
                    _pos++;
                    if (!TryParseAddSub(out result)) return false;
                    SkipWs();
                    if (_pos >= _text.Length || _text[_pos] != ')') return false;
                    _pos++;
                    return true;
                }

                if (char.IsLetter(_text[_pos]))
                {
                    int start = _pos;
                    while (_pos < _text.Length && char.IsLetter(_text[_pos])) _pos++;
                    string fn = _text.Substring(start, _pos - start).ToLowerInvariant();
                    SkipWs();
                    if (fn == "pi") { result = Math.PI; return true; }
                    if (_pos >= _text.Length || _text[_pos] != '(') return false;
                    _pos++;
                    double arg;
                    if (!TryParseAddSub(out arg)) return false;
                    SkipWs();
                    if (_pos >= _text.Length || _text[_pos] != ')') return false;
                    _pos++;
                    if (fn == "sqrt") { if (arg < 0) return false; result = Math.Sqrt(arg); return true; }
                    if (fn == "abs") { result = Math.Abs(arg); return true; }
                    return false;
                }

                int numStart = _pos;
                bool hasDot = false;
                bool hasDigits = false;
                while (_pos < _text.Length)
                {
                    char c = _text[_pos];
                    if (c >= '0' && c <= '9') { hasDigits = true; _pos++; }
                    else if (c == '.' && !hasDot) { hasDot = true; _pos++; }
                    else break;
                }
                if (!hasDigits) return false;
                string numStr = _text.Substring(numStart, _pos - numStart);
                if (!double.TryParse(numStr, NumberStyles.Float, CultureInfo.InvariantCulture, out result)) return false;

                // Optioneel percentage-teken achter getal (bijv. 15% -> 0.15)
                SkipWs();
                if (_pos < _text.Length && _text[_pos] == '%')
                {
                    int next = _pos + 1;
                    while (next < _text.Length && char.IsWhiteSpace(_text[next])) next++;
                    if (next >= _text.Length || _text[next] == ')' || _text[next] == '+' || _text[next] == '-' || _text[next] == '*' || _text[next] == '/')
                    {
                        _pos++;
                        result = result / 100.0;
                    }
                }
                return true;
            }
        }
    }

    public sealed class MacDockSpotlightWindow : Window
    {
        private const int GWL_EXSTYLE = -20;
        private const int WS_EX_TOOLWINDOW = 0x00000080;
        private const double SpotlightWidthDip = 660.0;

        private sealed class SpotlightEntry
        {
            public string KindBadge;
            public Color BadgeColor;
            public string Title;
            public string Subtitle;
            public string IconPath;
            public Action Execute;
        }

        private readonly DockSettings _settings;
        private readonly MonitorDescriptor _monitor;
        private readonly MonitorService _monitorService;
        private readonly IconExtractor _iconExtractor;
        private readonly RunningApplicationService _runningService = new RunningApplicationService();
        private readonly List<AppCandidate> _installedApps;
        private readonly List<RunningWindowInfo> _openWindows;
        private readonly Action _onOpenSettings;
        private readonly Action _onToggleHideTaskbar;
        private readonly Action _onRestoreTaskbarNow;
        private readonly Action _onOpenWindowsSearch;
        private readonly Action _onCheckForUpdates;

        private readonly TextBox _searchBox;
        private readonly TextBlock _placeholderText;
        private readonly StackPanel _resultsPanel;
        private readonly TextBlock _statusText;
        private readonly List<SpotlightEntry> _currentEntries = new List<SpotlightEntry>();
        private readonly List<Border> _rowBorders = new List<Border>();

        private int _selectedIndex = 0;
        private bool _closingGracefully = false;
        private bool _suppressDeactivateClose = false;

        public MacDockSpotlightWindow(
            DockSettings settings,
            MonitorDescriptor monitor,
            MonitorService monitorService,
            IconExtractor iconExtractor,
            List<AppCandidate> installedApps,
            Action onOpenSettings,
            Action onToggleHideTaskbar,
            Action onRestoreTaskbarNow,
            Action onOpenWindowsSearch,
            Action onCheckForUpdates)
        {
            _settings = settings;
            _monitor = monitor;
            _monitorService = monitorService;
            _iconExtractor = iconExtractor;
            _installedApps = installedApps ?? new List<AppCandidate>();
            _openWindows = _runningService.GetOpenWindows();
            _onOpenSettings = onOpenSettings;
            _onToggleHideTaskbar = onToggleHideTaskbar;
            _onRestoreTaskbarNow = onRestoreTaskbarNow;
            _onOpenWindowsSearch = onOpenWindowsSearch;
            _onCheckForUpdates = onCheckForUpdates;

            bool dark = _settings.DarkMode;

            Title = "MacDock Spotlight";
            WindowStyle = WindowStyle.None;
            AllowsTransparency = true;
            Background = Brushes.Transparent;
            Topmost = true;
            ShowInTaskbar = false;
            ResizeMode = ResizeMode.NoResize;
            SizeToContent = SizeToContent.Height;
            Width = SpotlightWidthDip + 36.0;
            FontFamily = new FontFamily("Segoe UI");

            Brush fgPrimary = new SolidColorBrush(dark ? Color.FromRgb(245, 249, 255) : Color.FromRgb(15, 23, 42));
            Brush fgMuted = new SolidColorBrush(dark ? Color.FromArgb(175, 203, 213, 225) : Color.FromArgb(170, 71, 85, 105));
            Brush hairline = new SolidColorBrush(dark ? Color.FromArgb(38, 255, 255, 255) : Color.FromArgb(30, 15, 23, 42));

            Border shadowHost = new Border();
            shadowHost.Padding = new Thickness(18, 14, 18, 22);

            Border glassShell = new Border();
            glassShell.Width = SpotlightWidthDip;
            glassShell.CornerRadius = new CornerRadius(20);
            glassShell.BorderThickness = new Thickness(1.25);
            glassShell.SnapsToDevicePixels = true;

            LinearGradientBrush bgBrush = new LinearGradientBrush();
            bgBrush.StartPoint = new Point(0, 0);
            bgBrush.EndPoint = new Point(0.25, 1);
            if (dark)
            {
                bgBrush.GradientStops.Add(new GradientStop(Color.FromArgb(242, 16, 24, 42), 0.0));
                bgBrush.GradientStops.Add(new GradientStop(Color.FromArgb(244, 10, 15, 29), 0.65));
                bgBrush.GradientStops.Add(new GradientStop(Color.FromArgb(246, 13, 20, 38), 1.0));
            }
            else
            {
                bgBrush.GradientStops.Add(new GradientStop(Color.FromArgb(246, 250, 252, 255), 0.0));
                bgBrush.GradientStops.Add(new GradientStop(Color.FromArgb(244, 240, 246, 253), 1.0));
            }
            glassShell.Background = bgBrush;

            LinearGradientBrush rimBrush = new LinearGradientBrush();
            rimBrush.StartPoint = new Point(0, 0);
            rimBrush.EndPoint = new Point(1, 1);
            rimBrush.GradientStops.Add(new GradientStop(dark ? Color.FromArgb(145, 255, 255, 255) : Color.FromArgb(220, 255, 255, 255), 0.0));
            rimBrush.GradientStops.Add(new GradientStop(Color.FromArgb(120, 125, 211, 252), 0.35));
            rimBrush.GradientStops.Add(new GradientStop(Color.FromArgb(95, 232, 121, 249), 0.72));
            rimBrush.GradientStops.Add(new GradientStop(Color.FromArgb(110, 103, 232, 249), 1.0));
            glassShell.BorderBrush = rimBrush;

            glassShell.Effect = new DropShadowEffect
            {
                Color = Color.FromRgb(4, 12, 32),
                BlurRadius = 38,
                ShadowDepth = 14,
                Direction = 270,
                Opacity = dark ? 0.68 : 0.32
            };

            Grid mainGrid = new Grid();
            mainGrid.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
            mainGrid.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
            mainGrid.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });

            // Fresnel top light beam
            Border topSpecular = new Border();
            topSpecular.Height = 1;
            topSpecular.VerticalAlignment = VerticalAlignment.Top;
            topSpecular.IsHitTestVisible = false;
            LinearGradientBrush specBrush = new LinearGradientBrush();
            specBrush.StartPoint = new Point(0, 0);
            specBrush.EndPoint = new Point(1, 0);
            specBrush.GradientStops.Add(new GradientStop(Color.FromArgb(0, 255, 255, 255), 0.0));
            specBrush.GradientStops.Add(new GradientStop(Color.FromArgb(dark ? (byte)135 : (byte)230, 255, 255, 255), 0.30));
            specBrush.GradientStops.Add(new GradientStop(Color.FromArgb(dark ? (byte)110 : (byte)190, 125, 211, 252), 0.70));
            specBrush.GradientStops.Add(new GradientStop(Color.FromArgb(0, 255, 255, 255), 1.0));
            topSpecular.Background = specBrush;
            Grid.SetRowSpan(topSpecular, 3);
            mainGrid.Children.Add(topSpecular);

            // Row 0: Search bar
            Border searchHeader = new Border();
            searchHeader.Padding = new Thickness(18, 14, 16, 14);
            searchHeader.BorderBrush = hairline;
            searchHeader.BorderThickness = new Thickness(0, 0, 0, 1);
            searchHeader.Background = Brushes.Transparent;
            searchHeader.Cursor = Cursors.IBeam;

            Grid searchRow = new Grid();
            searchRow.Cursor = Cursors.IBeam;
            searchRow.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
            searchRow.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            searchRow.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });

            System.Windows.Shapes.Path searchIcon = new System.Windows.Shapes.Path();
            searchIcon.Width = 20;
            searchIcon.Height = 20;
            searchIcon.Stretch = Stretch.Uniform;
            searchIcon.Fill = new SolidColorBrush(dark ? Color.FromRgb(125, 211, 252) : Color.FromRgb(2, 132, 199));
            searchIcon.VerticalAlignment = VerticalAlignment.Center;
            searchIcon.Margin = new Thickness(0, 0, 14, 0);
            searchIcon.IsHitTestVisible = false;
            searchIcon.Data = Geometry.Parse("M9.5,3A6.5,6.5 0 0,1 16,9.5C16,11.11 15.41,12.59 14.44,13.73L14.71,14H15.5L20.5,19L19,20.5L14,15.5V14.71L13.73,14.44C12.59,15.41 11.11,16 9.5,16A6.5,6.5 0 0,1 3,9.5A6.5,6.5 0 0,1 9.5,3M9.5,5C7,5 5,7 5,9.5C5,12 7,14 9.5,14C12,14 14,12 14,9.5C14,7 12,5 9.5,5Z");
            Grid.SetColumn(searchIcon, 0);
            searchRow.Children.Add(searchIcon);

            Grid inputOverlay = new Grid();
            inputOverlay.VerticalAlignment = VerticalAlignment.Center;
            inputOverlay.Cursor = Cursors.IBeam;

            _placeholderText = new TextBlock();
            _placeholderText.Text = "Zoek open vensters, apps, berekeningen (bijv. 128 * 4.5) of acties...";
            _placeholderText.FontSize = 16.5;
            _placeholderText.Foreground = fgMuted;
            _placeholderText.VerticalAlignment = VerticalAlignment.Center;
            _placeholderText.IsHitTestVisible = false;
            inputOverlay.Children.Add(_placeholderText);

            _searchBox = new TextBox();
            _searchBox.FontSize = 17.5;
            _searchBox.FontWeight = FontWeights.Normal;
            _searchBox.Foreground = fgPrimary;
            _searchBox.CaretBrush = new SolidColorBrush(dark ? Color.FromRgb(125, 211, 252) : Color.FromRgb(2, 132, 199));
            _searchBox.SelectionBrush = new SolidColorBrush(Color.FromArgb(120, 56, 189, 248));
            _searchBox.Background = Brushes.Transparent;
            _searchBox.BorderThickness = new Thickness(0);
            _searchBox.Cursor = Cursors.IBeam;
            _searchBox.VerticalContentAlignment = VerticalAlignment.Center;
            _searchBox.TextChanged += delegate
            {
                _placeholderText.Visibility = string.IsNullOrEmpty(_searchBox.Text) ? Visibility.Visible : Visibility.Collapsed;
                _selectedIndex = 0;
                RebuildResults();
            };
            inputOverlay.Children.Add(_searchBox);

            Grid.SetColumn(inputOverlay, 1);
            searchRow.Children.Add(inputOverlay);

            Border shortcutChip = new Border();
            shortcutChip.CornerRadius = new CornerRadius(6);
            shortcutChip.Padding = new Thickness(8, 3, 8, 3);
            shortcutChip.Margin = new Thickness(10, 0, 0, 0);
            shortcutChip.VerticalAlignment = VerticalAlignment.Center;
            shortcutChip.Background = new SolidColorBrush(dark ? Color.FromArgb(26, 255, 255, 255) : Color.FromArgb(18, 15, 23, 42));
            TextBlock chipText = new TextBlock();
            chipText.Text = "Alt+Space";
            chipText.FontSize = 11;
            chipText.FontWeight = FontWeights.SemiBold;
            chipText.Foreground = fgMuted;
            shortcutChip.Child = chipText;
            Grid.SetColumn(shortcutChip, 2);
            searchRow.Children.Add(shortcutChip);

            searchHeader.MouseLeftButtonDown += delegate
            {
                _searchBox.Focus();
                Keyboard.Focus(_searchBox);
            };

            searchHeader.Child = searchRow;
            Grid.SetRow(searchHeader, 0);
            mainGrid.Children.Add(searchHeader);

            // Row 1: Results list
            _resultsPanel = new StackPanel();
            _resultsPanel.Margin = new Thickness(10, 8, 10, 8);
            Grid.SetRow(_resultsPanel, 1);
            mainGrid.Children.Add(_resultsPanel);

            // Row 2: Footer hints + version
            Border footer = new Border();
            footer.Padding = new Thickness(16, 8, 16, 10);
            footer.BorderBrush = hairline;
            footer.BorderThickness = new Thickness(0, 1, 0, 0);

            Grid footerGrid = new Grid();
            footerGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            footerGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });

            _statusText = new TextBlock();
            _statusText.Text = "↑↓ Navigeren   •   Enter Openen / Kopiëren   •   Esc Sluiten";
            _statusText.FontSize = 11;
            _statusText.Foreground = fgMuted;
            Grid.SetColumn(_statusText, 0);
            footerGrid.Children.Add(_statusText);

            TextBlock verLabel = new TextBlock();
            verLabel.Text = "MacDock v" + AppMetadata.Version;
            verLabel.FontSize = 11;
            verLabel.FontWeight = FontWeights.SemiBold;
            verLabel.Foreground = fgMuted;
            Grid.SetColumn(verLabel, 1);
            footerGrid.Children.Add(verLabel);

            footer.Child = footerGrid;
            Grid.SetRow(footer, 2);
            mainGrid.Children.Add(footer);

            glassShell.Child = mainGrid;
            shadowHost.Child = glassShell;
            Content = shadowHost;

            PreviewKeyDown += OnSpotlightPreviewKeyDown;
            Deactivated += delegate
            {
                if (!_suppressDeactivateClose) CloseGracefully();
            };

            SourceInitialized += delegate
            {
                IntPtr hwnd = new WindowInteropHelper(this).Handle;
                int ex = GetWindowLong(hwnd, GWL_EXSTYLE);
                SetWindowLong(hwnd, GWL_EXSTYLE, ex | WS_EX_TOOLWINDOW);
                _monitorService.PositionSpotlightOnMonitor(hwnd, _monitor, Width);
            };

            Loaded += delegate
            {
                RebuildResults();
                IntPtr hwnd = new WindowInteropHelper(this).Handle;
                _monitorService.PositionSpotlightOnMonitor(hwnd, _monitor, Width);
                Dispatcher.BeginInvoke(new Action(delegate
                {
                    Activate();
                    _searchBox.Focus();
                    Keyboard.Focus(_searchBox);
                }), DispatcherPriority.Input);
            };
            Activated += delegate
            {
                Dispatcher.BeginInvoke(new Action(delegate
                {
                    if (!_closingGracefully)
                    {
                        _searchBox.Focus();
                        Keyboard.Focus(_searchBox);
                    }
                }), DispatcherPriority.Input);
            };
        }

        public void CloseGracefully()
        {
            if (_closingGracefully) return;
            _closingGracefully = true;
            try { Close(); } catch { }
        }

        private void OnSpotlightPreviewKeyDown(object sender, KeyEventArgs e)
        {
            if (e.Key == Key.Escape)
            {
                e.Handled = true;
                CloseGracefully();
                return;
            }
            if (e.Key == Key.Down || (e.Key == Key.Tab && (Keyboard.Modifiers & ModifierKeys.Shift) == 0))
            {
                if (_currentEntries.Count > 0)
                {
                    e.Handled = true;
                    _selectedIndex = (_selectedIndex + 1) % _currentEntries.Count;
                    UpdateSelectionHighlight();
                }
                return;
            }
            if (e.Key == Key.Up || (e.Key == Key.Tab && (Keyboard.Modifiers & ModifierKeys.Shift) != 0))
            {
                if (_currentEntries.Count > 0)
                {
                    e.Handled = true;
                    _selectedIndex = (_selectedIndex - 1 + _currentEntries.Count) % _currentEntries.Count;
                    UpdateSelectionHighlight();
                }
                return;
            }
            if (e.Key == Key.Enter)
            {
                e.Handled = true;
                ExecuteSelected();
            }
        }

        private void ExecuteSelected()
        {
            if (_selectedIndex < 0 || _selectedIndex >= _currentEntries.Count) return;
            SpotlightEntry entry = _currentEntries[_selectedIndex];
            if (entry != null && entry.Execute != null)
            {
                entry.Execute();
            }
        }

        private static int ScoreQueryMatch(string queryLower, string text)
        {
            if (string.IsNullOrWhiteSpace(text)) return 0;
            string hay = text.ToLowerInvariant();
            if (hay == queryLower) return 100;
            if (hay.StartsWith(queryLower)) return 85;
            if (hay.Contains(" " + queryLower) || hay.Contains("-" + queryLower) || hay.Contains("_" + queryLower)) return 65;
            if (hay.Contains(queryLower)) return 45;
            return 0;
        }

        private void RebuildResults()
        {
            _currentEntries.Clear();
            _rowBorders.Clear();
            _resultsPanel.Children.Clear();

            string rawQuery = (_searchBox.Text ?? string.Empty).Trim();
            string q = rawQuery.ToLowerInvariant();

            // 1. Live Inline Rekenmachine
            string calcAnswer;
            if (SpotlightCalculator.TryEvaluate(rawQuery, out calcAnswer))
            {
                string capturedAnswer = calcAnswer;
                _currentEntries.Add(new SpotlightEntry
                {
                    KindBadge = "REKENMACHINE",
                    BadgeColor = Color.FromRgb(56, 189, 248),
                    Title = "= " + capturedAnswer,
                    Subtitle = rawQuery + "   •   Druk op Enter om resultaat te kopiëren",
                    IconPath = null,
                    Execute = delegate
                    {
                        try { Clipboard.SetText(capturedAnswer); } catch { }
                        CloseGracefully();
                    }
                });
            }

            // 2. Open Vensters (snel schakelen tussen meerdere vensters van dezelfde app)
            List<KeyValuePair<int, RunningWindowInfo>> matchedWindows = new List<KeyValuePair<int, RunningWindowInfo>>();
            foreach (RunningWindowInfo win in _openWindows)
            {
                if (string.IsNullOrEmpty(q))
                {
                    matchedWindows.Add(new KeyValuePair<int, RunningWindowInfo>(win.IsForeground ? 50 : 60, win));
                }
                else
                {
                    int s1 = ScoreQueryMatch(q, win.WindowTitle);
                    int s2 = ScoreQueryMatch(q, win.AppName);
                    int best = Math.Max(s1, s2);
                    if (best > 0)
                    {
                        matchedWindows.Add(new KeyValuePair<int, RunningWindowInfo>(best, win));
                    }
                }
            }
            matchedWindows.Sort(delegate(KeyValuePair<int, RunningWindowInfo> a, KeyValuePair<int, RunningWindowInfo> b)
            {
                return b.Key.CompareTo(a.Key);
            });
            int maxWinResults = string.IsNullOrEmpty(q) ? 5 : 4;
            for (int i = 0; i < matchedWindows.Count && i < maxWinResults; i++)
            {
                RunningWindowInfo capturedWin = matchedWindows[i].Value;
                string sub = capturedWin.AppName;
                if (capturedWin.IsMinimized) sub = sub + "  •  Geminimaliseerd";
                _currentEntries.Add(new SpotlightEntry
                {
                    KindBadge = "OPEN VENSTER",
                    BadgeColor = Color.FromRgb(52, 211, 153),
                    Title = capturedWin.WindowTitle,
                    Subtitle = sub,
                    IconPath = capturedWin.ExecutablePath,
                    Execute = delegate
                    {
                        CloseGracefully();
                        _runningService.FocusWindow(capturedWin.Hwnd);
                    }
                });
            }

            // 3. Vastgezette & Geïnstalleerde Apps
            if (!string.IsNullOrEmpty(q) || _currentEntries.Count < 7)
            {
                HashSet<string> seenApps = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                List<KeyValuePair<int, SpotlightEntry>> matchedApps = new List<KeyValuePair<int, SpotlightEntry>>();

                foreach (DockItem pinned in _settings.PinnedItems)
                {
                    string key = DockItemIdentity.NormalizePath(pinned.TargetPath);
                    if (string.IsNullOrWhiteSpace(key) || !seenApps.Add(key)) continue;
                    int score = string.IsNullOrEmpty(q) ? 40 : ScoreQueryMatch(q, pinned.DisplayName);
                    if (score <= 0) continue;
                    DockItem capturedItem = pinned;
                    matchedApps.Add(new KeyValuePair<int, SpotlightEntry>(score + 10, new SpotlightEntry
                    {
                        KindBadge = "DOCK APP",
                        BadgeColor = Color.FromRgb(96, 165, 250),
                        Title = capturedItem.DisplayName,
                        Subtitle = "Vastgezet in MacDock",
                        IconPath = capturedItem.TargetPath,
                        Execute = delegate
                        {
                            CloseGracefully();
                            LaunchPathSafe(capturedItem.TargetPath, capturedItem.Arguments, capturedItem.WorkingDirectory);
                        }
                    }));
                }

                if (!string.IsNullOrEmpty(q))
                {
                    foreach (AppCandidate app in _installedApps)
                    {
                        string key = DockItemIdentity.NormalizePath(app.TargetPath);
                        if (!string.IsNullOrWhiteSpace(key) && !seenApps.Add(key)) continue;
                        int score = ScoreQueryMatch(q, app.DisplayName);
                        if (score <= 0) continue;
                        AppCandidate capturedApp = app;
                        matchedApps.Add(new KeyValuePair<int, SpotlightEntry>(score, new SpotlightEntry
                        {
                            KindBadge = InstalledAppScanner.IsSystemApp(capturedApp) ? "SYSTEEM APP" : "APP",
                            BadgeColor = Color.FromRgb(129, 140, 248),
                            Title = capturedApp.DisplayName,
                            Subtitle = capturedApp.SourceLabel,
                            IconPath = capturedApp.TargetPath,
                            Execute = delegate
                            {
                                CloseGracefully();
                                LaunchPathSafe(
                                    !string.IsNullOrWhiteSpace(capturedApp.SourcePath) ? capturedApp.SourcePath : capturedApp.TargetPath,
                                    capturedApp.Arguments,
                                    capturedApp.WorkingDirectory);
                            }
                        }));
                    }
                }

                matchedApps.Sort(delegate(KeyValuePair<int, SpotlightEntry> a, KeyValuePair<int, SpotlightEntry> b)
                {
                    return b.Key.CompareTo(a.Key);
                });
                int maxApps = string.IsNullOrEmpty(q) ? 3 : 4;
                for (int i = 0; i < matchedApps.Count && i < maxApps; i++)
                {
                    _currentEntries.Add(matchedApps[i].Value);
                }
            }

            // 4. Snelle Systeemacties (Sluimerstand, Slaapstand, Vergrendelen, Instellingen, Taakbalk, enz.)
            List<SpotlightEntry> systemCommands = BuildQuickSystemCommands(q);
            for (int i = 0; i < systemCommands.Count && _currentEntries.Count < 9; i++)
            {
                _currentEntries.Add(systemCommands[i]);
            }

            bool dark = _settings.DarkMode;
            Brush fgPrimary = new SolidColorBrush(dark ? Color.FromRgb(245, 249, 255) : Color.FromRgb(15, 23, 42));
            Brush fgMuted = new SolidColorBrush(dark ? Color.FromArgb(170, 203, 213, 225) : Color.FromArgb(165, 71, 85, 105));

            if (_currentEntries.Count == 0)
            {
                TextBlock empty = new TextBlock();
                empty.Text = "Geen overeenkomende vensters, apps of systeemacties gevonden.";
                empty.FontSize = 13;
                empty.Foreground = fgMuted;
                empty.Margin = new Thickness(12, 16, 12, 16);
                _resultsPanel.Children.Add(empty);
                return;
            }

            if (_selectedIndex >= _currentEntries.Count) _selectedIndex = 0;

            for (int i = 0; i < _currentEntries.Count; i++)
            {
                int idx = i;
                SpotlightEntry entry = _currentEntries[i];

                Border row = new Border();
                row.CornerRadius = new CornerRadius(11);
                row.Padding = new Thickness(12, 8, 12, 8);
                row.Margin = new Thickness(0, 1, 0, 1);
                row.Cursor = Cursors.Hand;

                Grid rowGrid = new Grid();
                rowGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });
                rowGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
                rowGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });

                // Compact icon or badge square
                Border iconBox = new Border();
                iconBox.Width = 30;
                iconBox.Height = 30;
                iconBox.CornerRadius = new CornerRadius(8);
                iconBox.Margin = new Thickness(0, 0, 12, 0);
                iconBox.VerticalAlignment = VerticalAlignment.Center;
                iconBox.Background = new SolidColorBrush(Color.FromArgb(dark ? (byte)36 : (byte)28, entry.BadgeColor.R, entry.BadgeColor.G, entry.BadgeColor.B));

                ImageSource iconImg = null;
                if (!string.IsNullOrWhiteSpace(entry.IconPath))
                {
                    try { iconImg = _iconExtractor.GetIconForFile(entry.IconPath); } catch { }
                }
                if (iconImg != null)
                {
                    Image img = new Image();
                    img.Source = iconImg;
                    img.Width = 22;
                    img.Height = 22;
                    RenderOptions.SetBitmapScalingMode(img, BitmapScalingMode.HighQuality);
                    iconBox.Child = img;
                }
                else
                {
                    TextBlock glyph = new TextBlock();
                    glyph.Text = entry.KindBadge == "REKENMACHINE" ? "=" : (entry.KindBadge == "SYSTEEM" ? "⌘" : "●");
                    glyph.FontSize = 14;
                    glyph.FontWeight = FontWeights.Bold;
                    glyph.Foreground = new SolidColorBrush(entry.BadgeColor);
                    glyph.HorizontalAlignment = HorizontalAlignment.Center;
                    glyph.VerticalAlignment = VerticalAlignment.Center;
                    iconBox.Child = glyph;
                }
                Grid.SetColumn(iconBox, 0);
                rowGrid.Children.Add(iconBox);

                StackPanel textCol = new StackPanel();
                textCol.VerticalAlignment = VerticalAlignment.Center;
                TextBlock titleBlock = new TextBlock();
                titleBlock.Text = entry.Title;
                titleBlock.FontSize = 13.5;
                titleBlock.FontWeight = FontWeights.SemiBold;
                titleBlock.Foreground = fgPrimary;
                titleBlock.TextTrimming = TextTrimming.CharacterEllipsis;
                textCol.Children.Add(titleBlock);

                TextBlock subBlock = new TextBlock();
                subBlock.Text = entry.Subtitle;
                subBlock.FontSize = 11.2;
                subBlock.Foreground = fgMuted;
                subBlock.TextTrimming = TextTrimming.CharacterEllipsis;
                textCol.Children.Add(subBlock);

                Grid.SetColumn(textCol, 1);
                rowGrid.Children.Add(textCol);

                Border badge = new Border();
                badge.CornerRadius = new CornerRadius(5);
                badge.Padding = new Thickness(7, 2.5, 7, 2.5);
                badge.Margin = new Thickness(10, 0, 0, 0);
                badge.VerticalAlignment = VerticalAlignment.Center;
                badge.Background = new SolidColorBrush(Color.FromArgb(dark ? (byte)42 : (byte)28, entry.BadgeColor.R, entry.BadgeColor.G, entry.BadgeColor.B));
                TextBlock badgeTxt = new TextBlock();
                badgeTxt.Text = entry.KindBadge;
                badgeTxt.FontSize = 9.5;
                badgeTxt.FontWeight = FontWeights.Bold;
                badgeTxt.Foreground = new SolidColorBrush(entry.BadgeColor);
                badge.Child = badgeTxt;
                Grid.SetColumn(badge, 2);
                rowGrid.Children.Add(badge);

                row.Child = rowGrid;
                row.MouseEnter += delegate
                {
                    _selectedIndex = idx;
                    UpdateSelectionHighlight();
                };
                row.MouseLeftButtonUp += delegate(object s, MouseButtonEventArgs e)
                {
                    e.Handled = true;
                    _selectedIndex = idx;
                    ExecuteSelected();
                };

                _rowBorders.Add(row);
                _resultsPanel.Children.Add(row);
            }

            UpdateSelectionHighlight();
        }

        private List<SpotlightEntry> BuildQuickSystemCommands(string q)
        {
            List<SpotlightEntry> result = new List<SpotlightEntry>();
            if (string.IsNullOrEmpty(q)) return result;

            Action<string, string, string, Action> maybeAdd = delegate(string title, string subtitle, string keywords, Action action)
            {
                if (ScoreQueryMatch(q, title) > 0 || ScoreQueryMatch(q, keywords) > 0)
                {
                    result.Add(new SpotlightEntry
                    {
                        KindBadge = "SYSTEEM",
                        BadgeColor = Color.FromRgb(232, 121, 249),
                        Title = title,
                        Subtitle = subtitle,
                        IconPath = null,
                        Execute = action
                    });
                }
            };

            maybeAdd("Sluimerstand", "Pc in sluimerstand zetten (Hibernate)", "sluimerstand hibernate energie power", delegate
            {
                CloseGracefully();
                ShellInputHelper.HibernateComputer();
            });
            maybeAdd("Slaapstand", "Pc in slaapstand zetten (Sleep)", "slaapstand sleep energie power", delegate
            {
                CloseGracefully();
                ShellInputHelper.SleepComputer();
            });
            maybeAdd("Scherm vergrendelen", "Windows-sessie vergrendelen (Win+L)", "vergrendelen lock screen", delegate
            {
                CloseGracefully();
                ShellInputHelper.LockWorkstation();
            });
            maybeAdd("MacDock Instellingen", "Tahoe Liquid Glass instellingen openen", "instellingen settings configuratie thema", delegate
            {
                CloseGracefully();
                if (_onOpenSettings != null) _onOpenSettings();
            });
            maybeAdd("Controleren op updates", "Zoek naar nieuwe MacDock-versies & release info", "update updates versie release nieuw upgrade", delegate
            {
                CloseGracefully();
                if (_onCheckForUpdates != null) _onCheckForUpdates();
            });
            maybeAdd("Windows-taakbalk tonen / verbergen", "Schakel de Windows 11-taakbalk in of uit", "taakbalk taskbar toggle verbergen tonen", delegate
            {
                CloseGracefully();
                if (_onToggleHideTaskbar != null) _onToggleHideTaskbar();
            });
            maybeAdd("Windows-taakbalk nu herstellen", "Noodherstel voor de originele taakbalk (Ctrl+Shift+R)", "herstel restore taakbalk taskbar", delegate
            {
                CloseGracefully();
                if (_onRestoreTaskbarNow != null) _onRestoreTaskbarNow();
            });
            maybeAdd("Prullenbak openen", "Windows Prullenbak verkennen", "prullenbak trash recycle bin", delegate
            {
                CloseGracefully();
                LaunchPathSafe("shell:RecycleBinFolder", null, null);
            });
            maybeAdd("Windows Zoeken (Win+S)", "Standaard Windows 11 Zoeken openen", "windows zoeken search", delegate
            {
                CloseGracefully();
                if (_onOpenWindowsSearch != null) _onOpenWindowsSearch();
            });
            maybeAdd("Opnieuw opstarten...", "Windows opnieuw opstarten (met bevestiging)", "opnieuw opstarten restart reboot herstarten", delegate
            {
                _suppressDeactivateClose = true;
                MessageBoxResult res = MessageBox.Show(
                    "Weet je zeker dat je Windows opnieuw wilt opstarten?",
                    "MacDock - Opnieuw opstarten",
                    MessageBoxButton.YesNo,
                    MessageBoxImage.Question);
                _suppressDeactivateClose = false;
                if (res == MessageBoxResult.Yes)
                {
                    CloseGracefully();
                    ShellInputHelper.RestartComputer();
                }
            });
            maybeAdd("Afsluiten...", "De pc uitschakelen (met bevestiging)", "afsluiten shutdown uitschakelen power off", delegate
            {
                _suppressDeactivateClose = true;
                MessageBoxResult res = MessageBox.Show(
                    "Weet je zeker dat je de pc wilt afsluiten?",
                    "MacDock - Afsluiten",
                    MessageBoxButton.YesNo,
                    MessageBoxImage.Warning);
                _suppressDeactivateClose = false;
                if (res == MessageBoxResult.Yes)
                {
                    CloseGracefully();
                    ShellInputHelper.ShutdownComputer();
                }
            });

            return result;
        }

        private void UpdateSelectionHighlight()
        {
            bool dark = _settings.DarkMode;
            Brush selectedBg = new SolidColorBrush(dark ? Color.FromArgb(62, 56, 189, 248) : Color.FromArgb(40, 2, 132, 199));
            Brush selectedRim = new SolidColorBrush(dark ? Color.FromArgb(115, 125, 211, 252) : Color.FromArgb(110, 2, 132, 199));

            for (int i = 0; i < _rowBorders.Count; i++)
            {
                bool sel = i == _selectedIndex;
                _rowBorders[i].Background = sel ? selectedBg : Brushes.Transparent;
                _rowBorders[i].BorderThickness = new Thickness(1);
                _rowBorders[i].BorderBrush = sel ? selectedRim : Brushes.Transparent;
            }
        }

        private static void LaunchPathSafe(string targetPath, string arguments, string workingDirectory)
        {
            if (string.IsNullOrWhiteSpace(targetPath)) return;
            try
            {
                string expanded = Environment.ExpandEnvironmentVariables(targetPath);
                ProcessStartInfo psi = new ProcessStartInfo(expanded);
                psi.UseShellExecute = true;
                if (!string.IsNullOrWhiteSpace(arguments) && !expanded.EndsWith(".lnk", StringComparison.OrdinalIgnoreCase))
                {
                    psi.Arguments = arguments;
                }
                if (!string.IsNullOrWhiteSpace(workingDirectory) && Directory.Exists(workingDirectory))
                {
                    psi.WorkingDirectory = workingDirectory;
                }
                Process.Start(psi);
            }
            catch { }
        }

        [DllImport("user32.dll")]
        private static extern int GetWindowLong(IntPtr hwnd, int index);

        [DllImport("user32.dll")]
        private static extern int SetWindowLong(IntPtr hwnd, int index, int newStyle);
    }

    public sealed class TopMenuBarWindow : Window
    {
        public const double TopBarHeightDip = 30.0;
        private const int WM_DPICHANGED = 0x02E0;
        private const int WM_DISPLAYCHANGE = 0x007E;
        private const int GWL_EXSTYLE = -20;
        private const int WS_EX_TOOLWINDOW = 0x00000080;
        private const uint ABM_NEW = 0x00000000;
        private const uint ABM_REMOVE = 0x00000001;
        private const uint ABM_QUERYPOS = 0x00000002;
        private const uint ABM_SETPOS = 0x00000003;
        private const uint ABE_TOP = 1;
        private const int ABN_POSCHANGED = 0x00000001;
        private const int ABN_FULLSCREENAPP = 0x00000002;
        private const uint SWP_NOSIZE = 0x0001;
        private const uint SWP_NOMOVE = 0x0002;
        private const uint SWP_NOACTIVATE = 0x0010;
        private const int SW_HIDE = 0;
        private const int SW_SHOWNOACTIVATE = 4;
        private const uint MONITOR_DEFAULTTONEAREST = 2;
        private static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);
        private static readonly IntPtr HWND_BOTTOM = new IntPtr(1);
        private static readonly object AppBarRegistryLock = new object();
        private static readonly List<IntPtr> RegisteredAppBarHandles = new List<IntPtr>();

        private const string WifiIconPathData =
            "M12,21L15.6,16.2C14.6,15.45 13.35,15 12,15C10.65,15 9.4,15.45 8.4,16.2L12,21M12,3C7.95,3 4.21,4.34 1.2,6.6L3,9C5.5,7.12 8.62,6 12,6C15.38,6 18.5,7.12 21,9L22.8,6.6C19.79,4.34 16.05,3 12,3M12,9C9.3,9 6.81,9.89 4.8,11.4L6.6,13.8C8.1,12.67 9.97,12 12,12C14.03,12 15.9,12.67 17.4,13.8L19.2,11.4C17.19,9.89 14.7,9 12,9Z";
        private const string SpeakerIconPathData =
            "M14,3.23V5.29C16.89,6.15 19,8.83 19,12C19,15.17 16.89,17.84 14,18.7V20.77C18,19.86 21,16.28 21,12C21,7.72 18,4.14 14,3.23M16.5,12C16.5,10.23 15.5,8.71 14,7.97V16C15.5,15.29 16.5,13.76 16.5,12M3,9V15H7L12,20V4L7,9H3Z";
        private const string BellIconPathData =
            "M12,22A2,2 0 0,0 14,20H10A2,2 0 0,0 12,22M18,16V11C18,7.93 16.37,5.36 13.5,4.68V4A1.5,1.5 0 0,0 12,2.5A1.5,1.5 0 0,0 10.5,4V4.68C7.64,5.36 6,7.92 6,11V16L4,18V19H20V18L18,16Z";

        private readonly string _targetMonitorDeviceName;
        private readonly MonitorService _monitorService;
        private readonly RunningApplicationService _runningService = new RunningApplicationService();
        private readonly Action _onOpenSettings;
        private readonly Action _onOpenAppPicker;
        private readonly Action _onToggleSpotlight;
        private readonly Action _onToggleHideTaskbar;
        private readonly Action _onRestoreTaskbarNow;
        private readonly Action _onExitApp;
        private readonly Action<Action> _onTriggerWindowsShellOverlay;
        private readonly Action _onOpenUpdateWindow;
        private readonly Action _onCheckForUpdates;
        private readonly CultureInfo _dutchCulture;

        private readonly Border _barSurface;
        private readonly Border _specularLine;
        private readonly DispatcherTimer _clockTimer;

        private DockSettings _settings;
        private UpdateInfo _availableUpdate;
        private TextBlock _activeAppText;
        private TextBlock _clockText;
        private Border _batteryPill;
        private TextBlock _batteryText;
        private Border _batteryFill;
        private string _lastActiveApp = "Bureaublad";
        private uint _appBarCallbackMsg;
        private bool _appBarRegistered;
        private bool _isUpdatingAppBar;
        private bool _hiddenForFullscreen;
        private IntPtr _appBarHwnd = IntPtr.Zero;

        public TopMenuBarWindow(
            DockSettings settings,
            string targetMonitorDeviceName,
            MonitorService monitorService,
            Action onOpenSettings,
            Action onOpenAppPicker,
            Action onToggleSpotlight,
            Action onToggleHideTaskbar,
            Action onRestoreTaskbarNow,
            Action onExitApp,
            Action<Action> onTriggerWindowsShellOverlay,
            Action onOpenUpdateWindow,
            Action onCheckForUpdates,
            UpdateInfo initialAvailableUpdate)
        {
            _settings = settings;
            _availableUpdate = initialAvailableUpdate;
            _targetMonitorDeviceName = targetMonitorDeviceName;
            _monitorService = monitorService;
            _onOpenSettings = onOpenSettings;
            _onOpenAppPicker = onOpenAppPicker;
            _onToggleSpotlight = onToggleSpotlight;
            _onToggleHideTaskbar = onToggleHideTaskbar;
            _onRestoreTaskbarNow = onRestoreTaskbarNow;
            _onExitApp = onExitApp;
            _onTriggerWindowsShellOverlay = onTriggerWindowsShellOverlay;
            _onOpenUpdateWindow = onOpenUpdateWindow;
            _onCheckForUpdates = onCheckForUpdates;

            try
            {
                _dutchCulture = new CultureInfo("nl-NL");
            }
            catch
            {
                _dutchCulture = CultureInfo.CurrentCulture;
            }

            Title = "MacDock TopBar";
            WindowStyle = WindowStyle.None;
            AllowsTransparency = true;
            Background = Brushes.Transparent;
            Topmost = true;
            ShowInTaskbar = false;
            ResizeMode = ResizeMode.NoResize;
            Height = TopBarHeightDip;
            FontFamily = new FontFamily("Segoe UI");

            Grid host = new Grid();
            _barSurface = new Border();
            _barSurface.BorderThickness = new Thickness(0, 0, 0, 1);

            _specularLine = new Border();
            _specularLine.Height = 1;
            _specularLine.VerticalAlignment = VerticalAlignment.Bottom;
            _specularLine.IsHitTestVisible = false;

            host.Children.Add(_barSurface);
            host.Children.Add(_specularLine);
            Content = host;

            _clockTimer = new DispatcherTimer();
            _clockTimer.Interval = TimeSpan.FromSeconds(1.0);
            _clockTimer.Tick += delegate(object s, EventArgs args) { RefreshLiveIndicators(); };

            Loaded += delegate(object s, RoutedEventArgs args)
            {
                RebuildBarVisual();
                RefreshLiveIndicators();
                _clockTimer.Start();
                PositionOnScreen();
            };

            Closed += delegate(object s, EventArgs args)
            {
                _clockTimer.Stop();
                UnregisterAppBar();
            };
        }

        protected override void OnSourceInitialized(EventArgs e)
        {
            base.OnSourceInitialized(e);
            IntPtr hwnd = new WindowInteropHelper(this).Handle;
            if (hwnd != IntPtr.Zero)
            {
                int ex = GetWindowLong(hwnd, GWL_EXSTYLE);
                SetWindowLong(hwnd, GWL_EXSTYLE, ex | WS_EX_TOOLWINDOW);
            }
            HwndSource source = PresentationSource.FromVisual(this) as HwndSource;
            if (source != null)
            {
                source.AddHook(WndProc);
            }
            RegisterAppBar();
        }

        private IntPtr WndProc(IntPtr hwnd, int msg, IntPtr wParam, IntPtr lParam, ref bool handled)
        {
            if (_appBarCallbackMsg != 0 && (uint)msg == _appBarCallbackMsg)
            {
                int notification = wParam.ToInt32();
                if (notification == ABN_POSCHANGED)
                {
                    Dispatcher.BeginInvoke(new Action(PositionOnScreen), DispatcherPriority.Render);
                }
                else if (notification == ABN_FULLSCREENAPP)
                {
                    bool entering = lParam != IntPtr.Zero;
                    Dispatcher.BeginInvoke(new Action(delegate
                    {
                        HandleFullscreenNotification(entering);
                    }), DispatcherPriority.Send);
                }
                return IntPtr.Zero;
            }
            if (msg == WM_DPICHANGED || msg == WM_DISPLAYCHANGE)
            {
                Dispatcher.BeginInvoke(new Action(PositionOnScreen), DispatcherPriority.Render);
            }
            return IntPtr.Zero;
        }

        private void RegisterAppBar()
        {
            IntPtr hwnd = new WindowInteropHelper(this).Handle;
            if (hwnd == IntPtr.Zero || _appBarRegistered) return;

            try
            {
                if (_appBarCallbackMsg == 0)
                {
                    _appBarCallbackMsg = RegisterWindowMessage("MacDock_TopBar_AppBarMsg");
                }

                APPBARDATA abd = new APPBARDATA();
                abd.cbSize = Marshal.SizeOf(typeof(APPBARDATA));
                abd.hWnd = hwnd;
                abd.uCallbackMessage = _appBarCallbackMsg;

                UIntPtr res = SHAppBarMessage(ABM_NEW, ref abd);
                if (res != UIntPtr.Zero)
                {
                    _appBarRegistered = true;
                    _appBarHwnd = hwnd;
                    lock (AppBarRegistryLock)
                    {
                        if (!RegisteredAppBarHandles.Contains(hwnd))
                        {
                            RegisteredAppBarHandles.Add(hwnd);
                        }
                    }
                    PositionOnScreen();
                }
            }
            catch
            {
                _appBarRegistered = false;
            }
        }

        public void UnregisterAppBar()
        {
            if (!_appBarRegistered || _appBarHwnd == IntPtr.Zero) return;
            IntPtr hwnd = _appBarHwnd;
            _appBarRegistered = false;
            _appBarHwnd = IntPtr.Zero;
            RemoveAppBarHandleSafe(hwnd);
        }

        private static void RemoveAppBarHandleSafe(IntPtr hwnd)
        {
            if (hwnd == IntPtr.Zero) return;
            try
            {
                APPBARDATA abd = new APPBARDATA();
                abd.cbSize = Marshal.SizeOf(typeof(APPBARDATA));
                abd.hWnd = hwnd;
                SHAppBarMessage(ABM_REMOVE, ref abd);
            }
            catch
            {
                // Ignore if window handle is already destroyed
            }
            lock (AppBarRegistryLock)
            {
                RegisteredAppBarHandles.Remove(hwnd);
            }
        }

        public static void UnregisterAllAppBarsSafe()
        {
            List<IntPtr> snapshot;
            lock (AppBarRegistryLock)
            {
                snapshot = new List<IntPtr>(RegisteredAppBarHandles);
                RegisteredAppBarHandles.Clear();
            }
            foreach (IntPtr hwnd in snapshot)
            {
                try
                {
                    APPBARDATA abd = new APPBARDATA();
                    abd.cbSize = Marshal.SizeOf(typeof(APPBARDATA));
                    abd.hWnd = hwnd;
                    SHAppBarMessage(ABM_REMOVE, ref abd);
                }
                catch
                {
                    // Ignore best-effort failsafe cleanup
                }
            }
        }

        private void HandleFullscreenNotification(bool entering)
        {
            IntPtr hwnd = new WindowInteropHelper(this).Handle;
            if (hwnd == IntPtr.Zero) return;

            if (!entering)
            {
                SetFullscreenHidden(false);
                return;
            }

            MonitorDescriptor monitor = _monitorService.ResolveTargetMonitor(_targetMonitorDeviceName);
            if (IsFullscreenWindowOnThisMonitor(hwnd, monitor))
            {
                SetFullscreenHidden(true);
            }
        }

        private void SetFullscreenHidden(bool hidden)
        {
            if (_hiddenForFullscreen == hidden) return;
            _hiddenForFullscreen = hidden;

            IntPtr hwnd = new WindowInteropHelper(this).Handle;
            if (hwnd == IntPtr.Zero) return;

            if (hidden)
            {
                Topmost = false;
                ShowWindow(hwnd, SW_HIDE);
            }
            else
            {
                Topmost = true;
                ShowWindow(hwnd, SW_SHOWNOACTIVATE);
                SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
            }
        }

        private static bool IsFullscreenWindowOnThisMonitor(IntPtr topBarHwnd, MonitorDescriptor monitor)
        {
            if (topBarHwnd == IntPtr.Zero || monitor == null) return false;
            try
            {
                IntPtr fg = GetForegroundWindow();
                if (fg == IntPtr.Zero || fg == topBarHwnd) return false;

                uint fgPid;
                GetWindowThreadProcessId(fg, out fgPid);
                if (fgPid == (uint)Process.GetCurrentProcess().Id) return false;

                StringBuilder cls = new StringBuilder(128);
                GetClassName(fg, cls, cls.Capacity);
                string clsName = cls.ToString();
                if (string.Equals(clsName, "Progman", StringComparison.OrdinalIgnoreCase) ||
                    string.Equals(clsName, "WorkerW", StringComparison.OrdinalIgnoreCase) ||
                    string.Equals(clsName, "Shell_TrayWnd", StringComparison.OrdinalIgnoreCase) ||
                    string.Equals(clsName, "Shell_SecondaryTrayWnd", StringComparison.OrdinalIgnoreCase))
                {
                    return false;
                }

                IntPtr fgMon = MonitorFromWindow(fg, MONITOR_DEFAULTTONEAREST);
                IntPtr barMon = MonitorFromWindow(topBarHwnd, MONITOR_DEFAULTTONEAREST);
                if (fgMon == IntPtr.Zero || barMon == IntPtr.Zero || fgMon != barMon)
                {
                    return false;
                }

                APPBAR_RECT fgRect;
                if (!GetWindowRect(fg, out fgRect)) return false;

                int right = monitor.BoundsLeftPx + monitor.BoundsWidthPx;
                int bottom = monitor.BoundsTopPx + monitor.BoundsHeightPx;
                return fgRect.Left <= monitor.BoundsLeftPx + 2 &&
                       fgRect.Top <= monitor.BoundsTopPx + 2 &&
                       fgRect.Right >= right - 2 &&
                       fgRect.Bottom >= bottom - 2;
            }
            catch
            {
                return false;
            }
        }

        public void ApplyExternalSettings(DockSettings updated)
        {
            _settings = updated;
            RebuildBarVisual();
            RefreshLiveIndicators();
            PositionOnScreen();
        }

        public void SetAvailableUpdate(UpdateInfo info)
        {
            _availableUpdate = (info != null && info.IsNewer) ? info : null;
            RebuildBarVisual();
            RefreshLiveIndicators();
        }

        public void PositionOnScreen()
        {
            if (_isUpdatingAppBar) return;
            IntPtr hwnd = new WindowInteropHelper(this).Handle;
            if (hwnd == IntPtr.Zero) return;

            _isUpdatingAppBar = true;
            try
            {
                MonitorDescriptor monitor = _monitorService.ResolveTargetMonitor(_targetMonitorDeviceName);
                double dpiFactor = Math.Max(1.0, monitor.DpiScalePercent / 100.0);
                int barHeightPx = Math.Max(26, (int)Math.Round(TopBarHeightDip * dpiFactor));

                if (_appBarRegistered)
                {
                    APPBARDATA abd = new APPBARDATA();
                    abd.cbSize = Marshal.SizeOf(typeof(APPBARDATA));
                    abd.hWnd = hwnd;
                    abd.uEdge = ABE_TOP;
                    abd.rc.Left = monitor.BoundsLeftPx;
                    abd.rc.Top = monitor.BoundsTopPx;
                    abd.rc.Right = monitor.BoundsLeftPx + monitor.BoundsWidthPx;
                    abd.rc.Bottom = monitor.BoundsTopPx + barHeightPx;

                    SHAppBarMessage(ABM_QUERYPOS, ref abd);
                    abd.rc.Left = monitor.BoundsLeftPx;
                    abd.rc.Right = monitor.BoundsLeftPx + monitor.BoundsWidthPx;
                    abd.rc.Bottom = abd.rc.Top + barHeightPx;
                    SHAppBarMessage(ABM_SETPOS, ref abd);

                    int widthPx = Math.Max(1, abd.rc.Right - abd.rc.Left);
                    int heightPx = Math.Max(1, abd.rc.Bottom - abd.rc.Top);
                    SetWindowPos(
                        hwnd,
                        _hiddenForFullscreen ? HWND_BOTTOM : HWND_TOPMOST,
                        abd.rc.Left,
                        abd.rc.Top,
                        widthPx,
                        heightPx,
                        SWP_NOACTIVATE);
                }
                else
                {
                    _monitorService.PositionTopBarOnMonitor(hwnd, monitor, TopBarHeightDip);
                }
            }
            finally
            {
                _isUpdatingAppBar = false;
            }
        }

        private void RebuildBarVisual()
        {
            bool dark = _settings.DarkMode;
            bool isLiquid = string.Equals(_settings.GlassMaterial, "liquid-glass", StringComparison.OrdinalIgnoreCase);

            Brush fgPrimary = new SolidColorBrush(dark ? Color.FromRgb(245, 249, 255) : Color.FromRgb(15, 23, 42));
            Brush fgMuted = new SolidColorBrush(dark ? Color.FromArgb(205, 226, 232, 240) : Color.FromArgb(205, 51, 65, 85));
            Brush hoverBg = new SolidColorBrush(dark ? Color.FromArgb(38, 255, 255, 255) : Color.FromArgb(26, 15, 23, 42));

            if (isLiquid)
            {
                LinearGradientBrush lg = new LinearGradientBrush();
                lg.StartPoint = new Point(0, 0);
                lg.EndPoint = new Point(1, 0);
                if (dark)
                {
                    lg.GradientStops.Add(new GradientStop(Color.FromArgb(182, 14, 22, 38), 0.0));
                    lg.GradientStops.Add(new GradientStop(Color.FromArgb(166, 20, 34, 58), 0.5));
                    lg.GradientStops.Add(new GradientStop(Color.FromArgb(182, 16, 26, 46), 1.0));
                }
                else
                {
                    lg.GradientStops.Add(new GradientStop(Color.FromArgb(196, 244, 248, 255), 0.0));
                    lg.GradientStops.Add(new GradientStop(Color.FromArgb(184, 234, 244, 255), 0.5));
                    lg.GradientStops.Add(new GradientStop(Color.FromArgb(196, 242, 247, 255), 1.0));
                }
                _barSurface.Background = lg;
                _barSurface.BorderBrush = new SolidColorBrush(dark ? Color.FromArgb(56, 255, 255, 255) : Color.FromArgb(115, 255, 255, 255));

                LinearGradientBrush spec = new LinearGradientBrush();
                spec.StartPoint = new Point(0, 0);
                spec.EndPoint = new Point(1, 0);
                spec.GradientStops.Add(new GradientStop(Color.FromArgb(0, 255, 255, 255), 0.0));
                spec.GradientStops.Add(new GradientStop(Color.FromArgb(dark ? (byte)95 : (byte)150, 186, 230, 253), 0.35));
                spec.GradientStops.Add(new GradientStop(Color.FromArgb(dark ? (byte)80 : (byte)130, 255, 255, 255), 0.65));
                spec.GradientStops.Add(new GradientStop(Color.FromArgb(0, 255, 255, 255), 1.0));
                _specularLine.Background = spec;
                _specularLine.Visibility = Visibility.Visible;
            }
            else
            {
                _barSurface.Background = new SolidColorBrush(dark
                    ? Color.FromArgb(208, 15, 21, 34)
                    : Color.FromArgb(224, 244, 247, 252));
                _barSurface.BorderBrush = new SolidColorBrush(dark
                    ? Color.FromArgb(40, 255, 255, 255)
                    : Color.FromArgb(30, 15, 23, 42));
                _specularLine.Visibility = Visibility.Collapsed;
            }

            Grid layout = new Grid();
            layout.Margin = new Thickness(10, 0, 10, 0);
            layout.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            layout.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });

            // Left cluster: MacDock Menu + Active App + Quick items
            StackPanel leftPanel = new StackPanel();
            leftPanel.Orientation = Orientation.Horizontal;
            leftPanel.VerticalAlignment = VerticalAlignment.Center;

            StackPanel brandRow = new StackPanel();
            brandRow.Orientation = Orientation.Horizontal;
            brandRow.VerticalAlignment = VerticalAlignment.Center;

            Border brandGem = new Border();
            brandGem.Width = 10;
            brandGem.Height = 10;
            brandGem.CornerRadius = new CornerRadius(3);
            brandGem.Margin = new Thickness(0, 0, 6, 0);
            brandGem.VerticalAlignment = VerticalAlignment.Center;
            brandGem.Background = new LinearGradientBrush(
                Color.FromRgb(56, 189, 248),
                Color.FromRgb(129, 140, 248),
                45.0);
            brandRow.Children.Add(brandGem);

            TextBlock brandLabel = new TextBlock();
            brandLabel.Text = "MacDock";
            brandLabel.FontSize = 12;
            brandLabel.FontWeight = FontWeights.SemiBold;
            brandLabel.Foreground = fgPrimary;
            brandLabel.VerticalAlignment = VerticalAlignment.Center;
            brandRow.Children.Add(brandLabel);

            Border brandBtn = CreateTopBarPill(brandRow, hoverBg, "MacDock-menu openen", null);
            brandBtn.MouseLeftButtonUp += delegate(object s, MouseButtonEventArgs e)
            {
                e.Handled = true;
                ContextMenu cm = BuildTopBarBrandMenu();
                cm.PlacementTarget = brandBtn;
                cm.IsOpen = true;
            };
            leftPanel.Children.Add(brandBtn);

            // Subtle separator dot
            Border leftSep = new Border();
            leftSep.Width = 1;
            leftSep.Height = 12;
            leftSep.Margin = new Thickness(6, 0, 8, 0);
            leftSep.VerticalAlignment = VerticalAlignment.Center;
            leftSep.Background = new SolidColorBrush(dark ? Color.FromArgb(46, 255, 255, 255) : Color.FromArgb(40, 15, 23, 42));
            leftPanel.Children.Add(leftSep);

            _activeAppText = new TextBlock();
            _activeAppText.Text = _lastActiveApp;
            _activeAppText.FontSize = 12;
            _activeAppText.FontWeight = FontWeights.SemiBold;
            _activeAppText.Foreground = fgPrimary;
            _activeAppText.VerticalAlignment = VerticalAlignment.Center;
            _activeAppText.Margin = new Thickness(0, 0, 12, 0);
            _activeAppText.MaxWidth = 260;
            _activeAppText.TextTrimming = TextTrimming.CharacterEllipsis;
            leftPanel.Children.Add(_activeAppText);

            TextBlock appsLink = new TextBlock();
            appsLink.Text = "Apps";
            appsLink.FontSize = 11.5;
            appsLink.Foreground = fgMuted;
            appsLink.VerticalAlignment = VerticalAlignment.Center;
            leftPanel.Children.Add(CreateTopBarPill(appsLink, hoverBg, "Applicatie toevoegen aan Dock", _onOpenAppPicker));

            TextBlock settingsLink = new TextBlock();
            settingsLink.Text = "Instellingen";
            settingsLink.FontSize = 11.5;
            settingsLink.Foreground = fgMuted;
            settingsLink.VerticalAlignment = VerticalAlignment.Center;
            leftPanel.Children.Add(CreateTopBarPill(settingsLink, hoverBg, "MacDock Instellingen openen", _onOpenSettings));

            Grid.SetColumn(leftPanel, 0);
            layout.Children.Add(leftPanel);

            // Right cluster: Update badge (when available) + Battery + Wi-Fi/Sound (Win+A) + Notifications & Dutch Clock (Win+N)
            StackPanel rightPanel = new StackPanel();
            rightPanel.Orientation = Orientation.Horizontal;
            rightPanel.VerticalAlignment = VerticalAlignment.Center;

            if (_availableUpdate != null && _availableUpdate.IsNewer)
            {
                Border updateBadge = new Border();
                updateBadge.CornerRadius = new CornerRadius(10);
                updateBadge.Padding = new Thickness(9, 2.5, 9, 2.5);
                updateBadge.Margin = new Thickness(0, 0, 8, 0);
                updateBadge.VerticalAlignment = VerticalAlignment.Center;
                updateBadge.Cursor = Cursors.Hand;
                updateBadge.ToolTip = "MacDock v" + _availableUpdate.Version + " is beschikbaar — Klik voor release info & update";
                updateBadge.Background = new LinearGradientBrush(
                    Color.FromRgb(14, 165, 233),
                    Color.FromRgb(37, 99, 235),
                    0.0);
                updateBadge.BorderThickness = new Thickness(1);
                updateBadge.BorderBrush = new SolidColorBrush(Color.FromArgb(140, 224, 242, 254));

                StackPanel upRow = new StackPanel();
                upRow.Orientation = Orientation.Horizontal;
                upRow.VerticalAlignment = VerticalAlignment.Center;

                System.Windows.Shapes.Ellipse dot = new System.Windows.Shapes.Ellipse();
                dot.Width = 6;
                dot.Height = 6;
                dot.Margin = new Thickness(0, 0, 5, 0);
                dot.VerticalAlignment = VerticalAlignment.Center;
                dot.Fill = new SolidColorBrush(Color.FromRgb(224, 242, 254));
                upRow.Children.Add(dot);

                TextBlock upText = new TextBlock();
                upText.Text = "Update v" + _availableUpdate.Version;
                upText.FontSize = 11;
                upText.FontWeight = FontWeights.SemiBold;
                upText.Foreground = Brushes.White;
                upText.VerticalAlignment = VerticalAlignment.Center;
                upRow.Children.Add(upText);

                updateBadge.Child = upRow;
                updateBadge.MouseLeftButtonUp += delegate(object s, MouseButtonEventArgs e)
                {
                    e.Handled = true;
                    if (_onOpenUpdateWindow != null) _onOpenUpdateWindow();
                };
                rightPanel.Children.Add(updateBadge);
            }

            // Battery indicator (auto-hidden on desktops without battery)
            StackPanel batContent = new StackPanel();
            batContent.Orientation = Orientation.Horizontal;
            batContent.VerticalAlignment = VerticalAlignment.Center;

            Border batShell = new Border();
            batShell.Width = 18;
            batShell.Height = 10;
            batShell.CornerRadius = new CornerRadius(2.5);
            batShell.BorderThickness = new Thickness(1);
            batShell.BorderBrush = fgPrimary;
            batShell.Padding = new Thickness(1.5);
            batShell.VerticalAlignment = VerticalAlignment.Center;
            batShell.Margin = new Thickness(0, 0, 5, 0);

            _batteryFill = new Border();
            _batteryFill.HorizontalAlignment = HorizontalAlignment.Left;
            _batteryFill.CornerRadius = new CornerRadius(1);
            _batteryFill.Background = fgPrimary;
            _batteryFill.Width = 12;
            batShell.Child = _batteryFill;
            batContent.Children.Add(batShell);

            _batteryText = new TextBlock();
            _batteryText.Text = "100%";
            _batteryText.FontSize = 11.5;
            _batteryText.Foreground = fgPrimary;
            _batteryText.VerticalAlignment = VerticalAlignment.Center;
            batContent.Children.Add(_batteryText);

            _batteryPill = CreateTopBarPill(batContent, hoverBg, "Accustatus - Klik voor Snelle instellingen (Win+A)", delegate
            {
                if (_onTriggerWindowsShellOverlay != null) _onTriggerWindowsShellOverlay(ShellInputHelper.OpenQuickSettings);
                else ShellInputHelper.OpenQuickSettings();
            });
            _batteryPill.Margin = new Thickness(0, 0, 4, 0);
            rightPanel.Children.Add(_batteryPill);

            // Wi-Fi + Sound Quick Settings button (Win+A)
            StackPanel quickRow = new StackPanel();
            quickRow.Orientation = Orientation.Horizontal;
            quickRow.VerticalAlignment = VerticalAlignment.Center;
            quickRow.Children.Add(CreateVectorGlyph(WifiIconPathData, 13.5, fgPrimary, new Thickness(0, 0, 7, 0)));
            quickRow.Children.Add(CreateVectorGlyph(SpeakerIconPathData, 13.5, fgPrimary, new Thickness(0)));

            Border quickPill = CreateTopBarPill(quickRow, hoverBg, "Snelle instellingen openen (Wi-Fi, Geluid, Helderheid - Win+A)", delegate
            {
                if (_onTriggerWindowsShellOverlay != null) _onTriggerWindowsShellOverlay(ShellInputHelper.OpenQuickSettings);
                else ShellInputHelper.OpenQuickSettings();
            });
            quickPill.Margin = new Thickness(0, 0, 4, 0);
            rightPanel.Children.Add(quickPill);

            // Notifications + Live Dutch Clock & Date button (Win+N)
            StackPanel clockRow = new StackPanel();
            clockRow.Orientation = Orientation.Horizontal;
            clockRow.VerticalAlignment = VerticalAlignment.Center;
            clockRow.Children.Add(CreateVectorGlyph(BellIconPathData, 12.5, fgMuted, new Thickness(0, 0, 7, 0)));

            _clockText = new TextBlock();
            _clockText.FontSize = 12;
            _clockText.FontWeight = FontWeights.Medium;
            _clockText.Foreground = fgPrimary;
            _clockText.VerticalAlignment = VerticalAlignment.Center;
            clockRow.Children.Add(_clockText);

            Border clockPill = CreateTopBarPill(clockRow, hoverBg, "Meldingencentrum & Kalender openen (Win+N)", delegate
            {
                if (_onTriggerWindowsShellOverlay != null) _onTriggerWindowsShellOverlay(ShellInputHelper.OpenNotificationCenter);
                else ShellInputHelper.OpenNotificationCenter();
            });
            rightPanel.Children.Add(clockPill);

            Grid.SetColumn(rightPanel, 1);
            layout.Children.Add(rightPanel);

            _barSurface.Child = layout;
        }

        private void RefreshLiveIndicators()
        {
            IntPtr barHwnd = new WindowInteropHelper(this).Handle;
            if (barHwnd != IntPtr.Zero)
            {
                MonitorDescriptor monitor = _monitorService.ResolveTargetMonitor(_targetMonitorDeviceName);
                bool fsNow = IsFullscreenWindowOnThisMonitor(barHwnd, monitor);
                if (fsNow != _hiddenForFullscreen)
                {
                    SetFullscreenHidden(fsNow);
                }
            }

            if (_clockText != null)
            {
                DateTime now = DateTime.Now;
                string datePart = now.ToString("ddd d MMM", _dutchCulture).Replace(".", "");
                string timePart = now.ToString("HH:mm", _dutchCulture);
                _clockText.Text = datePart + "  " + timePart;
            }

            string fg = _runningService.GetForegroundAppName();
            if (!string.IsNullOrWhiteSpace(fg))
            {
                _lastActiveApp = fg;
            }
            if (_activeAppText != null)
            {
                _activeAppText.Text = _lastActiveApp;
            }

            if (_batteryPill != null && _batteryText != null && _batteryFill != null)
            {
                try
                {
                    WinForms.PowerStatus power = WinForms.SystemInformation.PowerStatus;
                    bool hasBattery = (power.BatteryChargeStatus & WinForms.BatteryChargeStatus.NoSystemBattery) == 0 &&
                                      power.BatteryChargeStatus != WinForms.BatteryChargeStatus.Unknown;
                    if (!hasBattery)
                    {
                        _batteryPill.Visibility = Visibility.Collapsed;
                    }
                    else
                    {
                        _batteryPill.Visibility = Visibility.Visible;
                        int pct = DockItemIdentity.ClampInt((int)Math.Round(power.BatteryLifePercent * 100.0), 0, 100);
                        bool charging = power.PowerLineStatus == WinForms.PowerLineStatus.Online;
                        _batteryText.Text = charging ? (pct + "% +") : (pct + "%");
                        _batteryFill.Width = Math.Max(2.0, 13.0 * (pct / 100.0));
                        if (pct <= 20 && !charging)
                        {
                            _batteryFill.Background = new SolidColorBrush(Color.FromRgb(248, 113, 113));
                        }
                        else if (charging)
                        {
                            _batteryFill.Background = new SolidColorBrush(Color.FromRgb(52, 211, 153));
                        }
                        else
                        {
                            _batteryFill.Background = new SolidColorBrush(_settings.DarkMode ? Color.FromRgb(245, 249, 255) : Color.FromRgb(15, 23, 42));
                        }
                    }
                }
                catch
                {
                    _batteryPill.Visibility = Visibility.Collapsed;
                }
            }
        }

        private ContextMenu BuildTopBarBrandMenu()
        {
            ContextMenu menu = NativeSettingsWindow.CreateTahoeContextMenu(_settings.DarkMode);

            MenuItem versionHeader = new MenuItem();
            versionHeader.Header = "MacDock v" + AppMetadata.Version;
            versionHeader.IsEnabled = false;
            menu.Items.Add(versionHeader);
            menu.Items.Add(new Separator());

            MenuItem spotlightItem = new MenuItem();
            spotlightItem.Header = "Spotlight zoeken (Alt+Space)";
            spotlightItem.Click += delegate { if (_onToggleSpotlight != null) _onToggleSpotlight(); };
            menu.Items.Add(spotlightItem);

            MenuItem settingsItem = new MenuItem();
            settingsItem.Header = "MacDock Instellingen...";
            settingsItem.Click += delegate { _onOpenSettings(); };
            menu.Items.Add(settingsItem);

            MenuItem updateItem = new MenuItem();
            updateItem.Header = (_availableUpdate != null && _availableUpdate.IsNewer)
                ? ("Update beschikbaar (v" + _availableUpdate.Version + ")...")
                : "Controleren op updates...";
            updateItem.Click += delegate
            {
                if (_availableUpdate != null && _availableUpdate.IsNewer && _onOpenUpdateWindow != null)
                {
                    _onOpenUpdateWindow();
                }
                else if (_onCheckForUpdates != null)
                {
                    _onCheckForUpdates();
                }
            };
            menu.Items.Add(updateItem);

            MenuItem addItem = new MenuItem();
            addItem.Header = "Applicatie toevoegen...";
            addItem.Click += delegate { _onOpenAppPicker(); };
            menu.Items.Add(addItem);

            MenuItem desktopItem = new MenuItem();
            desktopItem.Header = "Bureaublad tonen (Win+D)";
            desktopItem.Click += delegate { ShellInputHelper.ShowDesktop(); };
            menu.Items.Add(desktopItem);

            menu.Items.Add(new Separator());

            MenuItem hideTbItem = new MenuItem();
            hideTbItem.Header = "Windows-taakbalk verbergen";
            hideTbItem.IsCheckable = true;
            hideTbItem.IsChecked = _settings.HideWindowsTaskbar;
            hideTbItem.Click += delegate { _onToggleHideTaskbar(); };
            menu.Items.Add(hideTbItem);

            MenuItem restoreTbItem = new MenuItem();
            restoreTbItem.Header = "Windows-taakbalk nu herstellen (Ctrl+Shift+R)";
            restoreTbItem.Click += delegate { _onRestoreTaskbarNow(); };
            menu.Items.Add(restoreTbItem);

            menu.Items.Add(new Separator());

            MenuItem exitItem = new MenuItem();
            exitItem.Header = "MacDock afsluiten";
            exitItem.Click += delegate { _onExitApp(); };
            menu.Items.Add(exitItem);

            return menu;
        }

        private static FrameworkElement CreateVectorGlyph(string pathData, double size, Brush fill, Thickness margin)
        {
            System.Windows.Shapes.Path p = new System.Windows.Shapes.Path();
            p.Data = Geometry.Parse(pathData);
            p.Fill = fill;
            p.Stretch = Stretch.Uniform;

            Viewbox vb = new Viewbox();
            vb.Width = size;
            vb.Height = size;
            vb.Margin = margin;
            vb.VerticalAlignment = VerticalAlignment.Center;
            vb.Child = p;
            return vb;
        }

        private static Border CreateTopBarPill(UIElement child, Brush hoverBg, string tooltip, Action onClick)
        {
            Border pill = new Border();
            pill.CornerRadius = new CornerRadius(6);
            pill.Padding = new Thickness(7, 3, 7, 3);
            pill.VerticalAlignment = VerticalAlignment.Center;
            pill.Background = Brushes.Transparent;
            pill.Cursor = Cursors.Hand;
            pill.ToolTip = tooltip;
            pill.Child = child;

            pill.MouseEnter += delegate { pill.Background = hoverBg; };
            pill.MouseLeave += delegate { pill.Background = Brushes.Transparent; };
            if (onClick != null)
            {
                pill.MouseLeftButtonUp += delegate(object s, MouseButtonEventArgs e)
                {
                    e.Handled = true;
                    onClick();
                };
            }
            return pill;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct APPBAR_RECT
        {
            public int Left;
            public int Top;
            public int Right;
            public int Bottom;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct APPBARDATA
        {
            public int cbSize;
            public IntPtr hWnd;
            public uint uCallbackMessage;
            public uint uEdge;
            public APPBAR_RECT rc;
            public IntPtr lParam;
        }

        [DllImport("shell32.dll", CallingConvention = CallingConvention.StdCall)]
        private static extern UIntPtr SHAppBarMessage(uint dwMessage, ref APPBARDATA pData);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern uint RegisterWindowMessage(string lpString);

        [DllImport("user32.dll")]
        private static extern int GetWindowLong(IntPtr hWnd, int nIndex);

        [DllImport("user32.dll")]
        private static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);

        [DllImport("user32.dll", SetLastError = true)]
        private static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);

        [DllImport("user32.dll")]
        private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

        [DllImport("user32.dll")]
        private static extern IntPtr GetForegroundWindow();

        [DllImport("user32.dll")]
        private static extern bool GetWindowRect(IntPtr hWnd, out APPBAR_RECT lpRect);

        [DllImport("user32.dll")]
        private static extern IntPtr MonitorFromWindow(IntPtr hwnd, uint dwFlags);

        [DllImport("user32.dll")]
        private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern int GetClassName(IntPtr hWnd, StringBuilder lpClassName, int nMaxCount);
    }

    public sealed class MainWindow : Window
    {
        private const string InternalDragFormat = "MacDock.InternalItemId";
        private const int WM_DPICHANGED = 0x02E0;
        private const int GWL_EXSTYLE = -20;
        private const int WS_EX_TOOLWINDOW = 0x00000080;
        private const string SettingsGearPathData =
            "M12,15.5A3.5,3.5 0 0,1 8.5,12A3.5,3.5 0 0,1 12,8.5A3.5,3.5 0 0,1 15.5,12A3.5,3.5 0 0,1 12,15.5M19.43,12.97C19.47,12.65 19.5,12.33 19.5,12C19.5,11.67 19.47,11.34 19.43,11L21.54,9.37C21.73,9.22 21.78,8.95 21.66,8.73L19.66,5.27C19.54,5.05 19.27,4.96 19.05,5.05L16.56,6.05C16.04,5.66 15.5,5.32 14.87,5.07L14.5,2.42C14.46,2.18 14.25,2 14,2H10C9.75,2 9.54,2.18 9.5,2.42L9.13,5.07C8.5,5.32 7.96,5.66 7.44,6.05L4.95,5.05C4.73,4.96 4.46,5.05 4.34,5.27L2.34,8.73C2.21,8.95 2.27,9.22 2.46,9.37L4.57,11C4.53,11.34 4.5,11.67 4.5,12C4.5,12.33 4.53,12.65 4.57,12.97L2.46,14.63C2.27,14.78 2.21,15.05 2.34,15.27L4.34,18.73C4.46,18.95 4.73,19.03 4.95,18.95L7.44,17.94C7.96,18.34 8.5,18.68 9.13,18.93L9.5,21.58C9.54,21.82 9.75,22 10,22H14C14.25,22 14.46,21.82 14.5,21.58L14.87,18.93C15.5,18.67 16.04,18.34 16.56,17.94L19.05,18.95C19.27,19.03 19.54,18.95 19.66,18.73L21.66,15.27C21.78,15.05 21.73,14.78 21.54,14.63L19.43,12.97Z";
        private const string WindowsStartPathData =
            "M3,3H11V11H3V3M13,3H21V11H13V3M3,13H11V21H3V13M13,13H21V21H13V13Z";
        private const string SearchIconPathData =
            "M9.5,3A6.5,6.5 0 0,1 16,9.5C16,11.11 15.41,12.59 14.44,13.73L14.71,14H15.5L20.5,19L19,20.5L14,15.5V14.71L13.73,14.44C12.59,15.41 11.11,16 9.5,16A6.5,6.5 0 0,1 3,9.5A6.5,6.5 0 0,1 9.5,3M9.5,5C7,5 5,7 5,9.5C5,12 7,14 9.5,14C12,14 14,12 14,9.5C14,7 12,5 9.5,5Z";
        private const string RecycleBinEmptyPathData =
            "M9,3V4H4V6H5V19A2,2 0 0,0 7,21H17A2,2 0 0,0 19,19V6H20V4H15V3H9M7,6H17V19H7V6M9,8V17H11V8H9M13,8V17H15V8H13Z";
        private const string RecycleBinFullPathData =
            "M9,3V4H4V6H5V19A2,2 0 0,0 7,21H17A2,2 0 0,0 19,19V6H20V4H15V3H9M7,6H17V19H7V6M8.5,9L10.5,12L8.5,17H15.5L14,10.5L12,12.5L10.5,9H8.5Z";

        private readonly DockOrderService _orderService = new DockOrderService();
        private readonly ShortcutResolver _shortcutResolver;
        private readonly IconExtractor _iconExtractor;
        private readonly ShellLauncher _launcher = new ShellLauncher();
        private readonly RunningApplicationService _runningService = new RunningApplicationService();
        private readonly MonitorService _monitorService;
        private readonly string _targetMonitorDeviceName;
        private readonly Action<DockSettings> _notifySettingsChanged;
        private readonly Action _onOpenAppPicker;
        private readonly Action _onBrowseFiles;
        private readonly Action _onOpenSettings;
        private readonly Action<MainWindow> _onToggleStartMenu;
        private readonly Action _onOpenWindowsStart;
        private readonly Action<MainWindow> _onToggleSpotlight;
        private readonly Action _onOpenWindowsSearch;

        private readonly Border _dockSurface;
        private readonly Border _liquidGlassOverlay;
        private readonly StackPanel _dockItemsPanel;
        private readonly TranslateTransform _autoHideTransform = new TranslateTransform(0, 0);
        private readonly DispatcherTimer _runningPollTimer;
        private readonly DispatcherTimer _autoHidePollTimer;
        private readonly List<FrameworkElement> _pinnedButtons = new List<FrameworkElement>();
        private readonly List<FrameworkElement> _magnifiableButtons = new List<FrameworkElement>();

        private DockSettings _settings;
        private HashSet<string> _runningPaths = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        private List<RunningWindowInfo> _openWindows = new List<RunningWindowInfo>();
        private RecycleBinStatus _recycleBinStatus = new RecycleBinStatus(0, 0);
        private string _lastPollSignature = string.Empty;
        private bool _autoHideRevealed = true;
        private bool _duckedForWindowsOverlay = false;
        private bool _visualShown = true;
        private DateTime? _autoHideLeaveUtc;
        private Point? _dragStartPoint;
        private Guid? _draggingItemId;

        public string TargetMonitorDeviceName { get { return _targetMonitorDeviceName; } }

        public double GetVisualDockSpanDip()
        {
            if (_settings.Placement == DockPlacement.Bottom || _settings.Placement == DockPlacement.Top)
            {
                return _dockSurface.ActualHeight > 20.0 ? _dockSurface.ActualHeight : (_settings.IconSize + 36.0);
            }
            return _dockSurface.ActualWidth > 20.0 ? _dockSurface.ActualWidth : (_settings.IconSize + 36.0);
        }

        public MainWindow(
            DockSettings settings,
            string targetMonitorDeviceName,
            MonitorService monitorService,
            IconExtractor iconExtractor,
            ShortcutResolver shortcutResolver,
            Action<DockSettings> notifySettingsChanged,
            Action onOpenAppPicker,
            Action onBrowseFiles,
            Action onOpenSettings,
            Action<MainWindow> onToggleStartMenu,
            Action onOpenWindowsStart,
            Action<MainWindow> onToggleSpotlight,
            Action onOpenWindowsSearch)
        {
            _settings = settings;
            _targetMonitorDeviceName = targetMonitorDeviceName;
            _monitorService = monitorService;
            _iconExtractor = iconExtractor;
            _shortcutResolver = shortcutResolver;
            _notifySettingsChanged = notifySettingsChanged;
            _onOpenAppPicker = onOpenAppPicker;
            _onBrowseFiles = onBrowseFiles;
            _onOpenSettings = onOpenSettings;
            _onToggleStartMenu = onToggleStartMenu;
            _onOpenWindowsStart = onOpenWindowsStart;
            _onToggleSpotlight = onToggleSpotlight;
            _onOpenWindowsSearch = onOpenWindowsSearch;

            Title = "MacDock";
            WindowStyle = WindowStyle.None;
            AllowsTransparency = true;
            Background = Brushes.Transparent;
            Topmost = true;
            ShowInTaskbar = false;
            ResizeMode = ResizeMode.NoResize;
            SizeToContent = SizeToContent.WidthAndHeight;
            AllowDrop = true;

            DragOver += OnDockDragOver;
            Drop += OnDockDrop;

            Grid root = new Grid();
            root.Margin = new Thickness(14, 22, 14, 14);

            _dockSurface = new Border();
            _dockSurface.CornerRadius = new CornerRadius(22);
            _dockSurface.Padding = new Thickness(0);
            _dockSurface.BorderThickness = new Thickness(1);
            _dockSurface.RenderTransform = _autoHideTransform;
            _dockSurface.MouseMove += OnDockMouseMove;
            _dockSurface.MouseLeave += OnDockMouseLeave;

            Grid surfaceLayers = new Grid();

            _liquidGlassOverlay = new Border();
            _liquidGlassOverlay.IsHitTestVisible = false;
            _liquidGlassOverlay.Visibility = Visibility.Collapsed;
            surfaceLayers.Children.Add(_liquidGlassOverlay);

            _dockItemsPanel = new StackPanel();
            _dockItemsPanel.Orientation = Orientation.Horizontal;
            _dockItemsPanel.VerticalAlignment = VerticalAlignment.Center;
            _dockItemsPanel.HorizontalAlignment = HorizontalAlignment.Center;
            _dockItemsPanel.Margin = new Thickness(12, 10, 12, 8);
            surfaceLayers.Children.Add(_dockItemsPanel);

            _dockSurface.Child = surfaceLayers;
            root.Children.Add(_dockSurface);
            Content = root;

            _runningPollTimer = new DispatcherTimer();
            _runningPollTimer.Interval = TimeSpan.FromSeconds(1.8);
            _runningPollTimer.Tick += delegate(object s, EventArgs args) { RefreshRunningIndicators(false); };

            _autoHidePollTimer = new DispatcherTimer();
            _autoHidePollTimer.Interval = TimeSpan.FromMilliseconds(45);
            _autoHidePollTimer.Tick += delegate(object s, EventArgs args) { PollAutoHideState(); };

            Loaded += delegate(object s, RoutedEventArgs args)
            {
                ApplyThemeAndOrientation();
                RefreshRunningIndicators(true);
                _runningPollTimer.Start();
                PositionOnScreen();
                SyncAutoHideMode(true);
            };

            Closed += delegate(object s, EventArgs args)
            {
                _runningPollTimer.Stop();
                _autoHidePollTimer.Stop();
            };
            SizeChanged += delegate(object s, SizeChangedEventArgs args) { PositionOnScreen(); };
        }

        protected override void OnSourceInitialized(EventArgs e)
        {
            base.OnSourceInitialized(e);
            IntPtr hwnd = new WindowInteropHelper(this).Handle;
            if (hwnd != IntPtr.Zero)
            {
                int ex = GetWindowLong(hwnd, GWL_EXSTYLE);
                SetWindowLong(hwnd, GWL_EXSTYLE, ex | WS_EX_TOOLWINDOW);
            }
            HwndSource source = PresentationSource.FromVisual(this) as HwndSource;
            if (source != null)
            {
                source.AddHook(WndProc);
            }
        }

        private IntPtr WndProc(IntPtr hwnd, int msg, IntPtr wParam, IntPtr lParam, ref bool handled)
        {
            if (msg == WM_DPICHANGED)
            {
                Dispatcher.BeginInvoke(new Action(PositionOnScreen), DispatcherPriority.Render);
            }
            return IntPtr.Zero;
        }

        public void ApplyExternalSettings(DockSettings updated)
        {
            _settings = updated;
            ApplyThemeAndOrientation();
            RebuildDockItems();
            PositionOnScreen();
            SyncAutoHideMode(false);
        }

        public void BringToFrontAndPosition()
        {
            Show();
            Topmost = false;
            Topmost = true;
            PositionOnScreen();
            if (_settings.AutoHide && !_autoHideRevealed)
            {
                SetAutoHideRevealed(true, true);
            }
        }

        public void SetShellOverlayDucking(bool duck)
        {
            if (_duckedForWindowsOverlay == duck)
                return;
            _duckedForWindowsOverlay = duck;
            UpdateEffectiveVisibility(true);
        }

        private void SyncAutoHideMode(bool immediate)
        {
            if (!_settings.AutoHide)
            {
                _autoHidePollTimer.Stop();
                _autoHideLeaveUtc = null;
                _autoHideRevealed = true;
                UpdateEffectiveVisibility(!immediate);
                return;
            }

            if (!_autoHidePollTimer.IsEnabled)
            {
                _autoHidePollTimer.Start();
            }

            if (immediate)
            {
                _autoHideLeaveUtc = DateTime.UtcNow;
                _autoHideRevealed = false;
                UpdateEffectiveVisibility(false);
            }
            else
            {
                UpdateEffectiveVisibility(true);
            }
        }

        private void PollAutoHideState()
        {
            if (!_settings.AutoHide || _duckedForWindowsOverlay)
                return;

            NativePoint cursor;
            if (!GetCursorPos(out cursor))
                return;

            MonitorDescriptor monitor = _monitorService.ResolveTargetMonitor(_targetMonitorDeviceName);
            double dpiScale = Math.Max(1.0, monitor.DpiScalePercent / 100.0);
            int triggerBandPx = (int)Math.Round(10.0 * dpiScale);

            int left = monitor.BoundsLeftPx;
            int top = monitor.BoundsTopPx;
            int right = left + monitor.BoundsWidthPx;
            int bottom = top + monitor.BoundsHeightPx;
            bool onMonitor = cursor.X >= left && cursor.X < right && cursor.Y >= top && cursor.Y < bottom;

            bool atEdge = false;
            if (onMonitor)
            {
                if (_settings.Placement == DockPlacement.Bottom)
                {
                    atEdge = cursor.Y >= bottom - triggerBandPx;
                }
                else if (_settings.Placement == DockPlacement.Top)
                {
                    int topZonePx = _settings.ShowTopMenuBar
                        ? (int)Math.Round(TopMenuBarWindow.TopBarHeightDip * dpiScale) + triggerBandPx
                        : triggerBandPx;
                    atEdge = cursor.Y <= top + topZonePx;
                }
                else if (_settings.Placement == DockPlacement.Left)
                {
                    atEdge = cursor.X <= left + triggerBandPx;
                }
                else
                {
                    atEdge = cursor.X >= right - triggerBandPx;
                }
            }

            bool hoveringDock = _autoHideRevealed && IsMouseOver;
            bool menuOpen = _dockSurface.ContextMenu != null && _dockSurface.ContextMenu.IsOpen;
            bool dragging = _draggingItemId.HasValue;

            if (atEdge || hoveringDock || menuOpen || dragging)
            {
                _autoHideLeaveUtc = null;
                if (!_autoHideRevealed)
                {
                    SetAutoHideRevealed(true, true);
                }
            }
            else if (_autoHideRevealed)
            {
                if (!_autoHideLeaveUtc.HasValue)
                {
                    _autoHideLeaveUtc = DateTime.UtcNow;
                }
                else if ((DateTime.UtcNow - _autoHideLeaveUtc.Value).TotalMilliseconds >= 220.0)
                {
                    SetAutoHideRevealed(false, true);
                }
            }
        }

        private void SetAutoHideRevealed(bool reveal, bool animate)
        {
            _autoHideRevealed = reveal;
            UpdateEffectiveVisibility(animate);
        }

        private void UpdateEffectiveVisibility(bool animate)
        {
            bool shouldShow = !_duckedForWindowsOverlay && (!_settings.AutoHide || _autoHideRevealed);
            if (animate && shouldShow == _visualShown)
                return;

            _visualShown = shouldShow;
            bool isHorizontalSpan = (_settings.Placement == DockPlacement.Bottom || _settings.Placement == DockPlacement.Top);
            double span = isHorizontalSpan
                ? (ActualHeight > 0 ? ActualHeight : _settings.IconSize + 44.0)
                : (ActualWidth > 0 ? ActualWidth : _settings.IconSize + 44.0);
            double hiddenDistance = Math.Max(96.0, span + _settings.EdgeOffset + 16.0);

            double targetX = 0.0;
            double targetY = 0.0;
            if (!shouldShow)
            {
                if (_settings.Placement == DockPlacement.Bottom)
                {
                    targetY = hiddenDistance;
                }
                else if (_settings.Placement == DockPlacement.Top)
                {
                    targetY = -(hiddenDistance + (_settings.ShowTopMenuBar ? TopMenuBarWindow.TopBarHeightDip : 0.0));
                }
                else if (_settings.Placement == DockPlacement.Left)
                {
                    targetX = -hiddenDistance;
                }
                else
                {
                    targetX = hiddenDistance;
                }
            }

            double targetOpacity = shouldShow ? 1.0 : 0.0;
            _dockSurface.IsHitTestVisible = shouldShow;

            if (!animate)
            {
                _autoHideTransform.BeginAnimation(TranslateTransform.XProperty, null);
                _autoHideTransform.BeginAnimation(TranslateTransform.YProperty, null);
                _dockSurface.BeginAnimation(UIElement.OpacityProperty, null);
                _autoHideTransform.X = targetX;
                _autoHideTransform.Y = targetY;
                _dockSurface.Opacity = targetOpacity;
                return;
            }

            int durMs = DockItemIdentity.ClampInt(_settings.AutoHideDurationMs, 120, 700);
            int opacityMs = Math.Max(90, (int)Math.Round(durMs * 0.85));
            CubicEase ease = new CubicEase();
            ease.EasingMode = shouldShow ? EasingMode.EaseOut : EasingMode.EaseInOut;

            DoubleAnimation animX = new DoubleAnimation(targetX, new Duration(TimeSpan.FromMilliseconds(durMs)));
            animX.EasingFunction = ease;
            DoubleAnimation animY = new DoubleAnimation(targetY, new Duration(TimeSpan.FromMilliseconds(durMs)));
            animY.EasingFunction = ease;
            DoubleAnimation animOpacity = new DoubleAnimation(targetOpacity, new Duration(TimeSpan.FromMilliseconds(opacityMs)));
            animOpacity.EasingFunction = ease;

            _autoHideTransform.BeginAnimation(TranslateTransform.XProperty, animX);
            _autoHideTransform.BeginAnimation(TranslateTransform.YProperty, animY);
            _dockSurface.BeginAnimation(UIElement.OpacityProperty, animOpacity);
        }

        private static bool TryParseHexRgb(string hex, out byte r, out byte g, out byte b)
        {
            r = 20;
            g = 25;
            b = 36;
            if (string.IsNullOrWhiteSpace(hex)) return false;
            string clean = hex.Trim();
            if (clean.StartsWith("#")) clean = clean.Substring(1);
            if (clean.Length != 6) return false;
            try
            {
                r = Convert.ToByte(clean.Substring(0, 2), 16);
                g = Convert.ToByte(clean.Substring(2, 2), 16);
                b = Convert.ToByte(clean.Substring(4, 2), 16);
                return true;
            }
            catch
            {
                return false;
            }
        }

        private Color ResolveDockTintRgb()
        {
            string tint = _settings.DockTint ?? "auto";
            bool dark = _settings.DarkMode;
            if (string.Equals(tint, "custom", StringComparison.OrdinalIgnoreCase))
            {
                byte r;
                byte g;
                byte b;
                if (TryParseHexRgb(_settings.CustomTintHex, out r, out g, out b))
                {
                    return Color.FromRgb(r, g, b);
                }
            }
            if (string.Equals(tint, "obsidian", StringComparison.OrdinalIgnoreCase))
                return dark ? Color.FromRgb(9, 13, 22) : Color.FromRgb(226, 232, 240);
            if (string.Equals(tint, "ocean", StringComparison.OrdinalIgnoreCase))
                return dark ? Color.FromRgb(15, 41, 74) : Color.FromRgb(219, 234, 254);
            if (string.Equals(tint, "emerald", StringComparison.OrdinalIgnoreCase))
                return dark ? Color.FromRgb(12, 47, 45) : Color.FromRgb(209, 250, 229);
            if (string.Equals(tint, "plum", StringComparison.OrdinalIgnoreCase))
                return dark ? Color.FromRgb(40, 23, 60) : Color.FromRgb(237, 233, 254);
            if (string.Equals(tint, "warm", StringComparison.OrdinalIgnoreCase))
                return dark ? Color.FromRgb(45, 31, 20) : Color.FromRgb(254, 243, 199);

            return dark ? Color.FromRgb(20, 25, 36) : Color.FromRgb(245, 248, 252);
        }

        private Color ResolveIndicatorRgb()
        {
            string c = _settings.IndicatorColor ?? "auto";
            bool dark = _settings.DarkMode;
            if (string.Equals(c, "sky", StringComparison.OrdinalIgnoreCase))
                return dark ? Color.FromRgb(56, 189, 248) : Color.FromRgb(2, 132, 199);
            if (string.Equals(c, "emerald", StringComparison.OrdinalIgnoreCase))
                return dark ? Color.FromRgb(52, 211, 153) : Color.FromRgb(5, 150, 105);
            if (string.Equals(c, "amber", StringComparison.OrdinalIgnoreCase))
                return dark ? Color.FromRgb(251, 191, 36) : Color.FromRgb(217, 119, 6);
            if (string.Equals(c, "rose", StringComparison.OrdinalIgnoreCase))
                return dark ? Color.FromRgb(251, 113, 133) : Color.FromRgb(225, 29, 72);
            return dark ? Color.FromRgb(248, 250, 252) : Color.FromRgb(15, 23, 42);
        }

        private void ApplyThemeAndOrientation()
        {
            bool isLiquid = string.Equals(_settings.GlassMaterial, "liquid-glass", StringComparison.OrdinalIgnoreCase);
            bool isSolid = string.Equals(_settings.GlassMaterial, "solid", StringComparison.OrdinalIgnoreCase);
            double radius = DockItemIdentity.Clamp(_settings.CornerRadius, 0, 32);
            double pad = DockItemIdentity.Clamp(_settings.DockPadding, 4, 18);
            bool horizontal = (_settings.Placement == DockPlacement.Bottom || _settings.Placement == DockPlacement.Top);

            _dockSurface.CornerRadius = new CornerRadius(radius);
            _dockItemsPanel.Margin = horizontal
                ? new Thickness(pad + 2, pad, pad + 2, Math.Max(4, pad - 4))
                : new Thickness(pad, pad + 2, pad, pad + 2);

            Color baseRgb = ResolveDockTintRgb();
            double effectiveOpacity = isSolid
                ? Math.Max(0.86, DockItemIdentity.Clamp(_settings.Opacity, 0.4, 0.96))
                : DockItemIdentity.Clamp(_settings.Opacity, 0.4, 0.96);

            if (isLiquid)
            {
                // Multi-layer optical Liquid Glass surface + chromatic Fresnel rim
                byte glassTintAlpha = (byte)DockItemIdentity.Clamp(effectiveOpacity * 92.0, 24, 96);
                LinearGradientBrush liquidBg = new LinearGradientBrush();
                liquidBg.StartPoint = new Point(0, 0);
                liquidBg.EndPoint = new Point(1, 1);
                liquidBg.GradientStops.Add(new GradientStop(Color.FromArgb((byte)Math.Min(120, glassTintAlpha + 44), 255, 255, 255), 0.0));
                liquidBg.GradientStops.Add(new GradientStop(Color.FromArgb(glassTintAlpha, baseRgb.R, baseRgb.G, baseRgb.B), 0.42));
                liquidBg.GradientStops.Add(new GradientStop(Color.FromArgb((byte)Math.Min(110, glassTintAlpha + 18), 125, 211, 252), 0.78));
                liquidBg.GradientStops.Add(new GradientStop(Color.FromArgb((byte)Math.Min(115, glassTintAlpha + 22), 232, 121, 249), 1.0));
                _dockSurface.Background = liquidBg;

                LinearGradientBrush prismBorder = new LinearGradientBrush();
                prismBorder.StartPoint = new Point(0, 0);
                prismBorder.EndPoint = new Point(1, 1);
                prismBorder.GradientStops.Add(new GradientStop(Color.FromArgb(235, 255, 255, 255), 0.0));
                prismBorder.GradientStops.Add(new GradientStop(Color.FromArgb(195, 186, 230, 253), 0.35));
                prismBorder.GradientStops.Add(new GradientStop(Color.FromArgb(145, 255, 255, 255), 0.62));
                prismBorder.GradientStops.Add(new GradientStop(Color.FromArgb(185, 232, 121, 249), 0.85));
                prismBorder.GradientStops.Add(new GradientStop(Color.FromArgb(220, 103, 232, 249), 1.0));

                if (string.Equals(_settings.BorderStyle, "none", StringComparison.OrdinalIgnoreCase))
                {
                    _dockSurface.BorderThickness = new Thickness(0);
                    _dockSurface.BorderBrush = Brushes.Transparent;
                }
                else
                {
                    _dockSurface.BorderThickness = new Thickness(1.5);
                    _dockSurface.BorderBrush = prismBorder;
                }

                // Specular top crescent highlight overlay
                _liquidGlassOverlay.Visibility = Visibility.Visible;
                _liquidGlassOverlay.CornerRadius = new CornerRadius(Math.Max(0, radius - 1));
                LinearGradientBrush sheen = new LinearGradientBrush();
                sheen.StartPoint = new Point(0.5, 0);
                sheen.EndPoint = new Point(0.5, 1);
                sheen.GradientStops.Add(new GradientStop(Color.FromArgb(88, 255, 255, 255), 0.0));
                sheen.GradientStops.Add(new GradientStop(Color.FromArgb(16, 255, 255, 255), 0.18));
                sheen.GradientStops.Add(new GradientStop(Color.FromArgb(0, 255, 255, 255), 0.56));
                sheen.GradientStops.Add(new GradientStop(Color.FromArgb(34, 103, 232, 249), 1.0));
                _liquidGlassOverlay.Background = sheen;
                _liquidGlassOverlay.BorderThickness = new Thickness(1);
                _liquidGlassOverlay.BorderBrush = new SolidColorBrush(Color.FromArgb(115, 255, 255, 255));
            }
            else
            {
                _liquidGlassOverlay.Visibility = Visibility.Collapsed;
                byte alpha = (byte)(effectiveOpacity * 255);
                _dockSurface.Background = new SolidColorBrush(Color.FromArgb(alpha, baseRgb.R, baseRgb.G, baseRgb.B));

                string bStyle = _settings.BorderStyle ?? "subtle";
                if (string.Equals(bStyle, "none", StringComparison.OrdinalIgnoreCase))
                {
                    _dockSurface.BorderThickness = new Thickness(0);
                    _dockSurface.BorderBrush = Brushes.Transparent;
                }
                else if (string.Equals(bStyle, "accent", StringComparison.OrdinalIgnoreCase))
                {
                    _dockSurface.BorderThickness = new Thickness(1.2);
                    _dockSurface.BorderBrush = new SolidColorBrush(Color.FromArgb(185, 56, 189, 248));
                }
                else if (string.Equals(bStyle, "crisp", StringComparison.OrdinalIgnoreCase))
                {
                    _dockSurface.BorderThickness = new Thickness(1.2);
                    _dockSurface.BorderBrush = new SolidColorBrush(_settings.DarkMode
                        ? Color.FromArgb(115, 255, 255, 255)
                        : Color.FromArgb(95, 15, 23, 42));
                }
                else
                {
                    _dockSurface.BorderThickness = new Thickness(1);
                    _dockSurface.BorderBrush = new SolidColorBrush(_settings.DarkMode
                        ? Color.FromArgb(65, 255, 255, 255)
                        : Color.FromArgb(145, 255, 255, 255));
                }
            }

            string sStyle = _settings.ShadowIntensity ?? "soft";
            if (string.Equals(sStyle, "none", StringComparison.OrdinalIgnoreCase))
            {
                _dockSurface.Effect = null;
            }
            else if (string.Equals(sStyle, "deep", StringComparison.OrdinalIgnoreCase))
            {
                DropShadowEffect deepShadow = new DropShadowEffect();
                deepShadow.BlurRadius = 38;
                deepShadow.ShadowDepth = 10;
                deepShadow.Opacity = 0.62;
                deepShadow.Color = Colors.Black;
                _dockSurface.Effect = deepShadow;
            }
            else
            {
                DropShadowEffect softShadow = new DropShadowEffect();
                softShadow.BlurRadius = 26;
                softShadow.ShadowDepth = 7;
                softShadow.Opacity = isLiquid ? 0.36 : 0.42;
                softShadow.Color = Colors.Black;
                _dockSurface.Effect = softShadow;
            }

            _dockItemsPanel.Orientation = horizontal
                ? Orientation.Horizontal
                : Orientation.Vertical;
            _dockSurface.ContextMenu = BuildDockContextMenu();
        }

        public void PositionOnScreen()
        {
            IntPtr hwnd = new WindowInteropHelper(this).Handle;
            if (hwnd == IntPtr.Zero) return;

            MonitorDescriptor monitor = _monitorService.ResolveTargetMonitor(_targetMonitorDeviceName);
            double topInset = _settings.ShowTopMenuBar ? TopMenuBarWindow.TopBarHeightDip : 0.0;
            _monitorService.PositionWindowOnMonitor(
                hwnd,
                monitor,
                _settings.Placement,
                _settings.EdgeOffset,
                _settings.HideWindowsTaskbar,
                topInset);
        }

        private void RefreshRunningIndicators(bool forceRebuild)
        {
            List<RunningWindowInfo> wins = _runningService.GetOpenWindows();
            HashSet<string> runningSet = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            StringBuilder sig = new StringBuilder();

            foreach (RunningWindowInfo w in wins)
            {
                if (!string.IsNullOrWhiteSpace(w.NormalizedPath))
                {
                    runningSet.Add(w.NormalizedPath);
                }
                sig.Append(w.Hwnd.ToInt64());
                sig.Append('|');
                sig.Append(w.IsForeground ? '1' : '0');
                sig.Append('|');
                sig.Append(w.AppName);
                sig.Append(';');
            }

            RecycleBinStatus rb = _settings.ShowRecycleBinOnDock
                ? RecycleBinService.GetStatus()
                : new RecycleBinStatus(0, 0);
            sig.Append("#rb:");
            sig.Append(rb.ItemCount);

            string newSig = sig.ToString();
            _openWindows = wins;
            _runningPaths = runningSet;
            _recycleBinStatus = rb;

            if (forceRebuild || !string.Equals(newSig, _lastPollSignature, StringComparison.Ordinal))
            {
                _lastPollSignature = newSig;
                RebuildDockItems();
            }
        }

        private void RebuildDockItems()
        {
            _dockItemsPanel.Children.Clear();
            _pinnedButtons.Clear();
            _magnifiableButtons.Clear();

            // 1. Startmenu & Windows Zoeken (links op de Dock)
            if (_settings.ShowStartAndSearchOnDock)
            {
                string startTooltip = _settings.UseMacDockStartMenu
                    ? "MacDock Startmenu openen (rechtsklik voor Windows Start)"
                    : "Windows Startmenu openen";
                Border startTile = CreateAccentActionTile(
                    startTooltip,
                    CreateStartIconVisual(_settings.IconSize),
                    Color.FromRgb(14, 165, 233),
                    Color.FromRgb(37, 99, 235),
                    delegate
                    {
                        if (_onToggleStartMenu != null) _onToggleStartMenu(this);
                        else if (_onOpenWindowsStart != null) _onOpenWindowsStart();
                        else ShellInputHelper.OpenStartMenu();
                    });
                ContextMenu startCtx = NativeSettingsWindow.CreateTahoeContextMenu(_settings.DarkMode);
                MenuItem macStartItem = new MenuItem();
                macStartItem.Header = "MacDock Startmenu openen";
                macStartItem.Click += delegate
                {
                    if (_onToggleStartMenu != null) _onToggleStartMenu(this);
                };
                startCtx.Items.Add(macStartItem);

                MenuItem winStartItem = new MenuItem();
                winStartItem.Header = "Windows Startmenu openen (Win)";
                winStartItem.Click += delegate
                {
                    if (_onOpenWindowsStart != null) _onOpenWindowsStart();
                    else ShellInputHelper.OpenStartMenu();
                };
                startCtx.Items.Add(winStartItem);

                startCtx.Items.Add(new Separator());
                MenuItem settingsShortcut = new MenuItem();
                settingsShortcut.Header = "MacDock Instellingen...";
                settingsShortcut.Click += delegate { _onOpenSettings(); };
                startCtx.Items.Add(settingsShortcut);
                startTile.ContextMenu = startCtx;

                _dockItemsPanel.Children.Add(startTile);
                _magnifiableButtons.Add(startTile);

                Border searchTile = CreateSystemActionTile(
                    "MacDock Spotlight (Alt+Space) — Rechtermuisklik: Windows Zoeken",
                    CreateSearchIconVisual(_settings.IconSize),
                    false,
                    delegate
                    {
                        if (_onToggleSpotlight != null) _onToggleSpotlight(this);
                        else if (_onOpenWindowsSearch != null) _onOpenWindowsSearch();
                        else ShellInputHelper.OpenWindowsSearch();
                    });
                ContextMenu searchCtx = NativeSettingsWindow.CreateTahoeContextMenu(_settings.DarkMode);
                MenuItem openSpotlightItem = new MenuItem();
                openSpotlightItem.Header = "MacDock Spotlight openen (Alt+Space)";
                openSpotlightItem.Click += delegate
                {
                    if (_onToggleSpotlight != null) _onToggleSpotlight(this);
                };
                searchCtx.Items.Add(openSpotlightItem);
                MenuItem openWinSearchItem = new MenuItem();
                openWinSearchItem.Header = "Windows Zoeken openen (Win+S)";
                openWinSearchItem.Click += delegate
                {
                    if (_onOpenWindowsSearch != null) _onOpenWindowsSearch();
                    else ShellInputHelper.OpenWindowsSearch();
                };
                searchCtx.Items.Add(openWinSearchItem);
                searchTile.ContextMenu = searchCtx;
                _dockItemsPanel.Children.Add(searchTile);
                _magnifiableButtons.Add(searchTile);

                _dockItemsPanel.Children.Add(CreateDockDivider());
            }

            // 2. Vastgezette apps
            HashSet<string> pinnedNormalized = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            for (int index = 0; index < _settings.PinnedItems.Count; index++)
            {
                DockItem item = _settings.PinnedItems[index];
                pinnedNormalized.Add(DockItemIdentity.NormalizePath(item.TargetPath));
                Border tile = CreateIconTile(item, index);
                _dockItemsPanel.Children.Add(tile);
                _pinnedButtons.Add(tile);
                _magnifiableButtons.Add(tile);
            }

            // 3. Niet-vastgezette open Windows-apps (vensterwisselaar)
            if (_settings.ShowRunningAppsSection && _openWindows.Count > 0)
            {
                List<RunningWindowInfo> unpinnedOpen = new List<RunningWindowInfo>();
                HashSet<string> seenKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

                foreach (RunningWindowInfo win in _openWindows)
                {
                    if (!win.IsUwpFrame && pinnedNormalized.Contains(win.NormalizedPath))
                        continue;

                    string dedupeKey = win.IsUwpFrame
                        ? ("uwp:" + win.Hwnd.ToInt64().ToString())
                        : win.NormalizedPath;
                    if (!seenKeys.Add(dedupeKey))
                        continue;

                    unpinnedOpen.Add(win);
                    if (unpinnedOpen.Count >= 10) break;
                }

                if (unpinnedOpen.Count > 0)
                {
                    _dockItemsPanel.Children.Add(CreateDockDivider());
                    foreach (RunningWindowInfo win in unpinnedOpen)
                    {
                        Border runningTile = CreateRunningAppTile(win);
                        _dockItemsPanel.Children.Add(runningTile);
                        _magnifiableButtons.Add(runningTile);
                    }
                }
            }

            // 4. Vaste systeemscheiding + [+] Applicatie toevoegen + MacDock Instellingen + Echte Prullenbak
            _dockItemsPanel.Children.Add(CreateDockDivider());

            Border addTile = CreateSystemActionTile(
                "Applicatie toevoegen",
                CreatePlusIconVisual(_settings.IconSize),
                false,
                _onOpenAppPicker);
            _dockItemsPanel.Children.Add(addTile);
            _magnifiableButtons.Add(addTile);

            Border settingsTile = CreateSystemActionTile(
                "MacDock Instellingen",
                CreateSettingsGearVisual(_settings.IconSize),
                true,
                _onOpenSettings);
            _dockItemsPanel.Children.Add(settingsTile);
            _magnifiableButtons.Add(settingsTile);

            if (_settings.ShowRecycleBinOnDock)
            {
                Border trashTile = CreateRecycleBinTile();
                _dockItemsPanel.Children.Add(trashTile);
                _magnifiableButtons.Add(trashTile);
            }

            Dispatcher.BeginInvoke(new Action(PositionOnScreen), DispatcherPriority.Render);
        }

        private Border CreateDockDivider()
        {
            double size = _settings.IconSize;
            bool horizontal = (_settings.Placement == DockPlacement.Bottom || _settings.Placement == DockPlacement.Top);

            Border divider = new Border();
            divider.Background = new SolidColorBrush(_settings.DarkMode
                ? Color.FromArgb(65, 255, 255, 255)
                : Color.FromArgb(75, 15, 23, 42));
            if (horizontal)
            {
                divider.Width = 1;
                divider.Height = size * 0.62;
                divider.Margin = new Thickness(6, 0, 6, 8);
            }
            else
            {
                divider.Height = 1;
                divider.Width = size * 0.62;
                divider.Margin = new Thickness(0, 6, 0, 6);
            }
            return divider;
        }

        private FrameworkElement CreateStartIconVisual(double size)
        {
            System.Windows.Shapes.Path startPath = new System.Windows.Shapes.Path();
            startPath.Data = Geometry.Parse(WindowsStartPathData);
            startPath.Fill = Brushes.White;
            startPath.Stretch = Stretch.Uniform;

            Viewbox vb = new Viewbox();
            vb.Width = size * 0.50;
            vb.Height = size * 0.50;
            vb.Child = startPath;
            return vb;
        }

        private FrameworkElement CreateSearchIconVisual(double size)
        {
            System.Windows.Shapes.Path searchPath = new System.Windows.Shapes.Path();
            searchPath.Data = Geometry.Parse(SearchIconPathData);
            searchPath.Fill = _settings.DarkMode
                ? Brushes.White
                : new SolidColorBrush(Color.FromRgb(15, 23, 42));
            searchPath.Stretch = Stretch.Uniform;

            Viewbox vb = new Viewbox();
            vb.Width = size * 0.52;
            vb.Height = size * 0.52;
            vb.Child = searchPath;
            return vb;
        }

        private FrameworkElement CreateRecycleBinVisual(double size, bool hasItems)
        {
            Grid host = new Grid();
            host.Width = size * 0.62;
            host.Height = size * 0.62;

            System.Windows.Shapes.Path binPath = new System.Windows.Shapes.Path();
            binPath.Data = Geometry.Parse(hasItems ? RecycleBinFullPathData : RecycleBinEmptyPathData);
            binPath.Fill = Brushes.White;
            binPath.Stretch = Stretch.Uniform;

            Viewbox vb = new Viewbox();
            vb.Width = size * 0.54;
            vb.Height = size * 0.54;
            vb.Child = binPath;
            host.Children.Add(vb);

            if (hasItems)
            {
                System.Windows.Shapes.Ellipse badgeDot = new System.Windows.Shapes.Ellipse();
                badgeDot.Width = Math.Max(8, size * 0.18);
                badgeDot.Height = Math.Max(8, size * 0.18);
                badgeDot.Fill = new SolidColorBrush(Color.FromRgb(56, 189, 248));
                badgeDot.Stroke = Brushes.White;
                badgeDot.StrokeThickness = 1.2;
                badgeDot.HorizontalAlignment = HorizontalAlignment.Right;
                badgeDot.VerticalAlignment = VerticalAlignment.Top;
                host.Children.Add(badgeDot);
            }

            return host;
        }

        private Border CreateAccentActionTile(
            string tooltip,
            FrameworkElement iconVisual,
            Color gradTop,
            Color gradBottom,
            Action onClick)
        {
            double size = _settings.IconSize;

            Border badge = new Border();
            badge.Width = size;
            badge.Height = size;
            badge.CornerRadius = new CornerRadius(size * 0.24);
            badge.BorderThickness = new Thickness(1);
            badge.Background = new LinearGradientBrush(gradTop, gradBottom, new Point(0, 0), new Point(1, 1));
            badge.BorderBrush = new SolidColorBrush(Color.FromArgb(110, 255, 255, 255));
            badge.Child = iconVisual;

            System.Windows.Shapes.Ellipse spacerDot = new System.Windows.Shapes.Ellipse();
            spacerDot.Width = 5;
            spacerDot.Height = 5;
            spacerDot.Margin = new Thickness(0, 4, 0, 0);
            spacerDot.Fill = Brushes.Transparent;

            StackPanel stack = new StackPanel();
            stack.HorizontalAlignment = HorizontalAlignment.Center;
            stack.VerticalAlignment = VerticalAlignment.Center;
            stack.Children.Add(badge);
            stack.Children.Add(spacerDot);

            double halfGap = DockItemIdentity.Clamp(_settings.IconSpacing, 2, 18) / 2.0;
            bool horizontalTile = (_settings.Placement == DockPlacement.Bottom || _settings.Placement == DockPlacement.Top);

            Border container = new Border();
            container.Margin = horizontalTile
                ? new Thickness(halfGap, 2, halfGap, 2)
                : new Thickness(2, halfGap, 2, halfGap);
            container.Cursor = Cursors.Hand;
            container.ToolTip = tooltip;
            container.RenderTransformOrigin = new Point(0.5, 0.85);
            container.RenderTransform = new ScaleTransform(1, 1);
            container.Child = stack;

            container.MouseLeftButtonUp += delegate(object s, MouseButtonEventArgs e)
            {
                onClick();
            };
            container.ContextMenu = BuildDockContextMenu();
            return container;
        }

        private Border CreateRunningAppTile(RunningWindowInfo win)
        {
            double size = _settings.IconSize;
            bool isLiquid = string.Equals(_settings.GlassMaterial, "liquid-glass", StringComparison.OrdinalIgnoreCase);

            ImageSource iconImg = !string.IsNullOrWhiteSpace(win.ExecutablePath) && !win.IsUwpFrame
                ? _iconExtractor.GetIconForFile(win.ExecutablePath)
                : null;

            FrameworkElement iconVisual;
            if (iconImg != null)
            {
                Image img = new Image();
                img.Source = iconImg;
                double imgFactor = _settings.ShowIconBackgrounds ? 0.76 : 0.88;
                img.Width = size * imgFactor;
                img.Height = size * imgFactor;
                RenderOptions.SetBitmapScalingMode(img, BitmapScalingMode.HighQuality);
                iconVisual = img;
            }
            else
            {
                TextBlock txt = new TextBlock();
                txt.Text = !string.IsNullOrWhiteSpace(win.AppName) ? win.AppName.Substring(0, 1).ToUpperInvariant() : "W";
                txt.Foreground = Brushes.White;
                txt.FontWeight = FontWeights.SemiBold;
                txt.FontSize = size * 0.36;
                txt.HorizontalAlignment = HorizontalAlignment.Center;
                txt.VerticalAlignment = VerticalAlignment.Center;
                iconVisual = txt;
            }

            Border badge = new Border();
            badge.Width = size;
            badge.Height = size;
            badge.CornerRadius = new CornerRadius(size * 0.24);
            if (_settings.ShowIconBackgrounds || iconImg == null)
            {
                badge.Background = new LinearGradientBrush(
                    Color.FromArgb(145, 51, 65, 85),
                    Color.FromArgb(175, 30, 41, 59),
                    45.0);
                badge.BorderThickness = new Thickness(1);
                badge.BorderBrush = new SolidColorBrush(win.IsForeground
                    ? Color.FromArgb(200, 56, 189, 248)
                    : (isLiquid ? Color.FromArgb(120, 255, 255, 255) : Color.FromArgb(65, 255, 255, 255)));
            }
            else
            {
                badge.Background = win.IsForeground
                    ? new SolidColorBrush(Color.FromArgb(32, 56, 189, 248))
                    : Brushes.Transparent;
                badge.BorderThickness = new Thickness(win.IsForeground ? 1 : 0);
                badge.BorderBrush = win.IsForeground
                    ? new SolidColorBrush(Color.FromArgb(120, 56, 189, 248))
                    : Brushes.Transparent;
            }
            badge.Child = iconVisual;

            string indStyle = _settings.IndicatorStyle ?? "dot";
            Color indRgb = ResolveIndicatorRgb();
            Border indicator = new Border();
            indicator.Margin = new Thickness(0, 4, 0, 0);
            indicator.HorizontalAlignment = HorizontalAlignment.Center;
            if (string.Equals(indStyle, "pill", StringComparison.OrdinalIgnoreCase))
            {
                indicator.Width = win.IsForeground ? 16 : 12;
                indicator.Height = 4;
                indicator.CornerRadius = new CornerRadius(2);
            }
            else if (string.Equals(indStyle, "glow", StringComparison.OrdinalIgnoreCase))
            {
                indicator.Width = win.IsForeground ? 12 : 9;
                indicator.Height = 5;
                indicator.CornerRadius = new CornerRadius(2.5);
                DropShadowEffect glow = new DropShadowEffect();
                glow.BlurRadius = 10;
                glow.ShadowDepth = 0;
                glow.Opacity = 0.9;
                glow.Color = indRgb;
                indicator.Effect = glow;
            }
            else
            {
                indicator.Width = 5;
                indicator.Height = 5;
                indicator.CornerRadius = new CornerRadius(2.5);
            }
            indicator.Background = new SolidColorBrush(indRgb);

            StackPanel stack = new StackPanel();
            stack.HorizontalAlignment = HorizontalAlignment.Center;
            stack.VerticalAlignment = VerticalAlignment.Center;
            stack.Children.Add(badge);
            stack.Children.Add(indicator);

            double halfGap = DockItemIdentity.Clamp(_settings.IconSpacing, 2, 18) / 2.0;
            bool horizontalTile = (_settings.Placement == DockPlacement.Bottom || _settings.Placement == DockPlacement.Top);

            Border container = new Border();
            container.Margin = horizontalTile
                ? new Thickness(halfGap, 2, halfGap, 2)
                : new Thickness(2, halfGap, 2, halfGap);
            container.Cursor = Cursors.Hand;
            container.ToolTip = win.WindowTitle;
            container.RenderTransformOrigin = new Point(0.5, 0.85);
            container.RenderTransform = new ScaleTransform(1, 1);
            container.Child = stack;

            RunningWindowInfo capturedWin = win;
            container.MouseLeftButtonUp += delegate(object s, MouseButtonEventArgs e)
            {
                _runningService.ActivateOrToggleWindow(capturedWin.Hwnd);
                RefreshRunningIndicators(false);
            };

            ContextMenu menu = NativeSettingsWindow.CreateTahoeContextMenu(_settings.DarkMode);
            MenuItem focusItem = new MenuItem();
            focusItem.Header = capturedWin.IsForeground && !capturedWin.IsMinimized
                ? ("Minimaliseren (" + capturedWin.AppName + ")")
                : ("Naar voren halen (" + capturedWin.AppName + ")");
            focusItem.Click += delegate
            {
                _runningService.ActivateOrToggleWindow(capturedWin.Hwnd);
                RefreshRunningIndicators(false);
            };
            menu.Items.Add(focusItem);

            if (!capturedWin.IsUwpFrame &&
                !string.IsNullOrWhiteSpace(capturedWin.ExecutablePath) &&
                File.Exists(capturedWin.ExecutablePath))
            {
                MenuItem pinItem = new MenuItem();
                pinItem.Header = "Vastzetten in Dock";
                pinItem.Click += delegate { PinRunningWindowToDock(capturedWin); };
                menu.Items.Add(pinItem);
            }

            MenuItem closeItem = new MenuItem();
            closeItem.Header = "Afsluiten";
            closeItem.Click += delegate
            {
                _runningService.CloseAppGracefully(capturedWin.ExecutablePath, capturedWin.Hwnd);
                DispatcherTimer t = new DispatcherTimer();
                t.Interval = TimeSpan.FromMilliseconds(350);
                t.Tick += delegate
                {
                    t.Stop();
                    RefreshRunningIndicators(true);
                };
                t.Start();
            };
            menu.Items.Add(closeItem);

            if (!capturedWin.IsUwpFrame &&
                !RunningApplicationService.IsProtectedSystemProcess(capturedWin.ExecutablePath))
            {
                MenuItem forceQuitItem = new MenuItem();
                forceQuitItem.Header = "Geforceerd afsluiten";
                forceQuitItem.Foreground = new SolidColorBrush(_settings.DarkMode ? Color.FromRgb(255, 69, 58) : Color.FromRgb(220, 38, 38));
                forceQuitItem.FontWeight = FontWeights.SemiBold;
                forceQuitItem.Click += delegate
                {
                    _runningService.ForceQuitApp(capturedWin.ExecutablePath, capturedWin.ProcessId);
                    RefreshRunningIndicators(true);
                    DispatcherTimer t = new DispatcherTimer();
                    t.Interval = TimeSpan.FromMilliseconds(350);
                    t.Tick += delegate
                    {
                        t.Stop();
                        RefreshRunningIndicators(true);
                    };
                    t.Start();
                };
                menu.Items.Add(forceQuitItem);
            }

            menu.Items.Add(new Separator());
            AppendDockManagementMenuItems(menu);
            container.ContextMenu = menu;
            return container;
        }

        private void PinRunningWindowToDock(RunningWindowInfo win)
        {
            if (win == null || string.IsNullOrWhiteSpace(win.ExecutablePath) || !File.Exists(win.ExecutablePath))
                return;

            string key = DockItemIdentity.ComputeCanonicalKey(win.ExecutablePath, null);
            foreach (DockItem existing in _settings.PinnedItems)
            {
                if (string.Equals(DockItemIdentity.ComputeCanonicalKey(existing.TargetPath, existing.Arguments), key, StringComparison.OrdinalIgnoreCase))
                    return;
            }

            _settings.PinnedItems.Add(new DockItem(
                Guid.NewGuid(),
                win.AppName,
                win.ExecutablePath,
                win.ExecutablePath,
                null,
                Path.GetDirectoryName(win.ExecutablePath),
                DockItemKind.Win32Exe,
                _settings.PinnedItems.Count));
            _settings.PinnedItems = _orderService.Normalize(_settings.PinnedItems);
            _notifySettingsChanged(_settings);
        }

        private Border CreateRecycleBinTile()
        {
            double size = _settings.IconSize;
            bool hasItems = !_recycleBinStatus.IsEmpty;
            string tooltip = hasItems
                ? string.Format("Prullenbak ({0} item{1}) - Klik om te openen", _recycleBinStatus.ItemCount, _recycleBinStatus.ItemCount == 1 ? "" : "s")
                : "Prullenbak (leeg) - Klik om te openen, sleep een Dock-icoon hierheen om los te maken";

            Border badge = new Border();
            badge.Width = size;
            badge.Height = size;
            badge.CornerRadius = new CornerRadius(size * 0.24);
            badge.BorderThickness = new Thickness(1);
            badge.Background = new LinearGradientBrush(
                hasItems ? Color.FromRgb(71, 85, 105) : Color.FromRgb(100, 116, 139),
                hasItems ? Color.FromRgb(30, 41, 59) : Color.FromRgb(51, 65, 85),
                new Point(0, 0),
                new Point(1, 1));
            badge.BorderBrush = new SolidColorBrush(hasItems
                ? Color.FromArgb(145, 56, 189, 248)
                : Color.FromArgb(90, 255, 255, 255));
            badge.Child = CreateRecycleBinVisual(size, hasItems);

            System.Windows.Shapes.Ellipse spacerDot = new System.Windows.Shapes.Ellipse();
            spacerDot.Width = 5;
            spacerDot.Height = 5;
            spacerDot.Margin = new Thickness(0, 4, 0, 0);
            spacerDot.Fill = Brushes.Transparent;

            StackPanel stack = new StackPanel();
            stack.HorizontalAlignment = HorizontalAlignment.Center;
            stack.VerticalAlignment = VerticalAlignment.Center;
            stack.Children.Add(badge);
            stack.Children.Add(spacerDot);

            double halfGap = DockItemIdentity.Clamp(_settings.IconSpacing, 2, 18) / 2.0;
            bool horizontalTile = (_settings.Placement == DockPlacement.Bottom || _settings.Placement == DockPlacement.Top);

            Border container = new Border();
            container.Margin = horizontalTile
                ? new Thickness(halfGap, 2, halfGap, 2)
                : new Thickness(2, halfGap, 2, halfGap);
            container.Cursor = Cursors.Hand;
            container.ToolTip = tooltip;
            container.AllowDrop = true;
            container.RenderTransformOrigin = new Point(0.5, 0.85);
            container.RenderTransform = new ScaleTransform(1, 1);
            container.Child = stack;

            container.MouseLeftButtonUp += delegate(object s, MouseButtonEventArgs e)
            {
                RecycleBinService.OpenRecycleBin();
            };

            // Dragging a pinned Dock item onto Recycle Bin safely unpins it without deleting real files
            container.DragOver += delegate(object s, System.Windows.DragEventArgs e)
            {
                if (e.Data.GetDataPresent(InternalDragFormat))
                {
                    e.Effects = System.Windows.DragDropEffects.Move;
                    e.Handled = true;
                }
            };
            container.Drop += delegate(object s, System.Windows.DragEventArgs e)
            {
                if (e.Data.GetDataPresent(InternalDragFormat))
                {
                    string rawId = e.Data.GetData(InternalDragFormat) as string;
                    Guid id;
                    if (Guid.TryParse(rawId, out id))
                    {
                        _settings.PinnedItems = _orderService.Remove(_settings.PinnedItems, id);
                        _notifySettingsChanged(_settings);
                    }
                    e.Handled = true;
                }
            };

            ContextMenu menu = NativeSettingsWindow.CreateTahoeContextMenu(_settings.DarkMode);
            MenuItem openBin = new MenuItem();
            openBin.Header = "Prullenbak openen";
            openBin.Click += delegate { RecycleBinService.OpenRecycleBin(); };
            menu.Items.Add(openBin);

            MenuItem emptyBin = new MenuItem();
            emptyBin.Header = hasItems
                ? string.Format("Prullenbak legen ({0} item{1})...", _recycleBinStatus.ItemCount, _recycleBinStatus.ItemCount == 1 ? "" : "s")
                : "Prullenbak legen (leeg)";
            emptyBin.IsEnabled = hasItems;
            emptyBin.Click += delegate
            {
                IntPtr ownerHwnd = new WindowInteropHelper(this).Handle;
                RecycleBinService.EmptyRecycleBin(ownerHwnd);
                RefreshRunningIndicators(true);
            };
            menu.Items.Add(emptyBin);

            menu.Items.Add(new Separator());
            AppendDockManagementMenuItems(menu);
            container.ContextMenu = menu;
            return container;
        }

        private FrameworkElement CreatePlusIconVisual(double size)
        {
            Grid g = new Grid();
            g.Width = size * 0.52;
            g.Height = size * 0.52;

            Brush stroke = _settings.DarkMode
                ? Brushes.White
                : new SolidColorBrush(Color.FromRgb(15, 23, 42));

            Border horiz = new Border();
            horiz.Width = size * 0.44;
            horiz.Height = Math.Max(2.5, size * 0.065);
            horiz.CornerRadius = new CornerRadius(2);
            horiz.Background = stroke;
            horiz.HorizontalAlignment = HorizontalAlignment.Center;
            horiz.VerticalAlignment = VerticalAlignment.Center;
            g.Children.Add(horiz);

            Border vert = new Border();
            vert.Height = size * 0.44;
            vert.Width = Math.Max(2.5, size * 0.065);
            vert.CornerRadius = new CornerRadius(2);
            vert.Background = stroke;
            vert.HorizontalAlignment = HorizontalAlignment.Center;
            vert.VerticalAlignment = VerticalAlignment.Center;
            g.Children.Add(vert);

            return g;
        }

        private FrameworkElement CreateSettingsGearVisual(double size)
        {
            System.Windows.Shapes.Path gearPath = new System.Windows.Shapes.Path();
            gearPath.Data = Geometry.Parse(SettingsGearPathData);
            gearPath.Fill = Brushes.White;
            gearPath.Stretch = Stretch.Uniform;

            Viewbox vb = new Viewbox();
            vb.Width = size * 0.58;
            vb.Height = size * 0.58;
            vb.Child = gearPath;
            return vb;
        }

        private Border CreateSystemActionTile(
            string tooltip,
            FrameworkElement iconVisual,
            bool isSettingsAccent,
            Action onClick)
        {
            double size = _settings.IconSize;

            Border badge = new Border();
            badge.Width = size;
            badge.Height = size;
            badge.CornerRadius = new CornerRadius(size * 0.24);
            badge.BorderThickness = new Thickness(1);

            if (isSettingsAccent)
            {
                LinearGradientBrush gearBg = new LinearGradientBrush(
                    Color.FromRgb(100, 116, 139),
                    Color.FromRgb(51, 65, 85),
                    new Point(0, 0),
                    new Point(1, 1));
                badge.Background = gearBg;
                badge.BorderBrush = new SolidColorBrush(Color.FromArgb(90, 255, 255, 255));
            }
            else
            {
                badge.Background = new SolidColorBrush(_settings.DarkMode
                    ? Color.FromArgb(42, 255, 255, 255)
                    : Color.FromArgb(120, 255, 255, 255));
                badge.BorderBrush = new SolidColorBrush(_settings.DarkMode
                    ? Color.FromArgb(70, 255, 255, 255)
                    : Color.FromArgb(140, 15, 23, 42));
            }
            badge.Child = iconVisual;

            System.Windows.Shapes.Ellipse spacerDot = new System.Windows.Shapes.Ellipse();
            spacerDot.Width = 5;
            spacerDot.Height = 5;
            spacerDot.Margin = new Thickness(0, 4, 0, 0);
            spacerDot.Fill = Brushes.Transparent;

            StackPanel stack = new StackPanel();
            stack.HorizontalAlignment = HorizontalAlignment.Center;
            stack.VerticalAlignment = VerticalAlignment.Center;
            stack.Children.Add(badge);
            stack.Children.Add(spacerDot);

            double halfGap = DockItemIdentity.Clamp(_settings.IconSpacing, 2, 18) / 2.0;
            bool horizontalTile = (_settings.Placement == DockPlacement.Bottom || _settings.Placement == DockPlacement.Top);

            Border container = new Border();
            container.Margin = horizontalTile
                ? new Thickness(halfGap, 2, halfGap, 2)
                : new Thickness(2, halfGap, 2, halfGap);
            container.Cursor = Cursors.Hand;
            container.ToolTip = tooltip;
            container.RenderTransformOrigin = new Point(0.5, 0.85);
            container.RenderTransform = new ScaleTransform(1, 1);
            container.Child = stack;

            container.MouseLeftButtonUp += delegate(object s, MouseButtonEventArgs e)
            {
                onClick();
            };
            container.ContextMenu = BuildDockContextMenu();
            return container;
        }

        private Border CreateIconTile(DockItem item, int index)
        {
            double size = _settings.IconSize;
            bool isRunning = _settings.ShowRunningIndicators &&
                             _runningPaths.Contains(DockItemIdentity.NormalizePath(item.TargetPath));
            bool isLiquid = string.Equals(_settings.GlassMaterial, "liquid-glass", StringComparison.OrdinalIgnoreCase);

            ImageSource iconImg = _iconExtractor.GetIconForFile(item.TargetPath);
            if (iconImg == null && !string.IsNullOrWhiteSpace(item.SourcePath))
            {
                iconImg = _iconExtractor.GetIconForFile(item.SourcePath);
            }

            FrameworkElement iconVisual;
            if (iconImg != null)
            {
                Image img = new Image();
                img.Source = iconImg;
                double imgFactor = _settings.ShowIconBackgrounds ? 0.76 : 0.90;
                img.Width = size * imgFactor;
                img.Height = size * imgFactor;
                RenderOptions.SetBitmapScalingMode(img, BitmapScalingMode.HighQuality);
                iconVisual = img;
            }
            else
            {
                TextBlock txt = new TextBlock();
                txt.Text = item.DisplayName.Length > 0 ? item.DisplayName.Substring(0, 1).ToUpperInvariant() : "?";
                txt.Foreground = Brushes.White;
                txt.FontWeight = FontWeights.SemiBold;
                txt.FontSize = size * 0.36;
                txt.HorizontalAlignment = HorizontalAlignment.Center;
                txt.VerticalAlignment = VerticalAlignment.Center;
                iconVisual = txt;
            }

            Border badge = new Border();
            badge.Width = size;
            badge.Height = size;
            badge.CornerRadius = new CornerRadius(size * 0.24);
            if (_settings.ShowIconBackgrounds || iconImg == null)
            {
                badge.Background = new SolidColorBrush(isLiquid
                    ? Color.FromArgb(52, 255, 255, 255)
                    : _settings.DarkMode
                        ? Color.FromArgb(40, 255, 255, 255)
                        : Color.FromArgb(110, 255, 255, 255));
                badge.BorderThickness = new Thickness(1);
                badge.BorderBrush = new SolidColorBrush(isLiquid
                    ? Color.FromArgb(120, 255, 255, 255)
                    : _settings.DarkMode
                        ? Color.FromArgb(48, 255, 255, 255)
                        : Color.FromArgb(145, 255, 255, 255));
            }
            else
            {
                badge.Background = Brushes.Transparent;
                badge.BorderThickness = new Thickness(0);
            }
            badge.Child = iconVisual;

            string indStyle = _settings.IndicatorStyle ?? "dot";
            Color indRgb = ResolveIndicatorRgb();
            Border indicator = new Border();
            indicator.Margin = new Thickness(0, 4, 0, 0);
            indicator.HorizontalAlignment = HorizontalAlignment.Center;
            if (string.Equals(indStyle, "pill", StringComparison.OrdinalIgnoreCase))
            {
                indicator.Width = 14;
                indicator.Height = 4;
                indicator.CornerRadius = new CornerRadius(2);
            }
            else if (string.Equals(indStyle, "glow", StringComparison.OrdinalIgnoreCase))
            {
                indicator.Width = 10;
                indicator.Height = 5;
                indicator.CornerRadius = new CornerRadius(2.5);
                if (isRunning)
                {
                    DropShadowEffect glow = new DropShadowEffect();
                    glow.BlurRadius = 10;
                    glow.ShadowDepth = 0;
                    glow.Opacity = 0.9;
                    glow.Color = indRgb;
                    indicator.Effect = glow;
                }
            }
            else
            {
                indicator.Width = 5;
                indicator.Height = 5;
                indicator.CornerRadius = new CornerRadius(2.5);
            }
            indicator.Background = isRunning
                ? new SolidColorBrush(indRgb)
                : Brushes.Transparent;

            StackPanel stack = new StackPanel();
            stack.HorizontalAlignment = HorizontalAlignment.Center;
            stack.VerticalAlignment = VerticalAlignment.Center;
            stack.Children.Add(badge);
            stack.Children.Add(indicator);

            double halfGap = DockItemIdentity.Clamp(_settings.IconSpacing, 2, 18) / 2.0;
            bool horizontalTile = (_settings.Placement == DockPlacement.Bottom || _settings.Placement == DockPlacement.Top);

            Border container = new Border();
            container.Margin = horizontalTile
                ? new Thickness(halfGap, 2, halfGap, 2)
                : new Thickness(2, halfGap, 2, halfGap);
            container.Cursor = Cursors.Hand;
            container.ToolTip = item.DisplayName;
            container.RenderTransformOrigin = new Point(0.5, 0.85);
            container.RenderTransform = new ScaleTransform(1, 1);
            container.Child = stack;

            DockItem capturedItem = item;
            int capturedIndex = index;

            container.MouseLeftButtonDown += delegate(object s, MouseButtonEventArgs e)
            {
                _dragStartPoint = e.GetPosition(this);
                _draggingItemId = capturedItem.Id;
            };

            container.MouseMove += delegate(object s, MouseEventArgs e)
            {
                if (e.LeftButton == MouseButtonState.Pressed &&
                    _dragStartPoint.HasValue &&
                    _draggingItemId == capturedItem.Id)
                {
                    Point pos = e.GetPosition(this);
                    if (Math.Abs(pos.X - _dragStartPoint.Value.X) > 6 ||
                        Math.Abs(pos.Y - _dragStartPoint.Value.Y) > 6)
                    {
                        _dragStartPoint = null;
                        System.Windows.DataObject data = new System.Windows.DataObject(InternalDragFormat, capturedItem.Id.ToString());
                        System.Windows.DragDrop.DoDragDrop(container, data, System.Windows.DragDropEffects.Move);
                    }
                }
            };

            container.MouseLeftButtonUp += delegate(object s, MouseButtonEventArgs e)
            {
                if (_draggingItemId == capturedItem.Id)
                {
                    _dragStartPoint = null;
                    _draggingItemId = null;
                    LaunchOrActivate(capturedItem);
                }
            };

            container.ContextMenu = BuildItemContextMenu(capturedItem, capturedIndex);
            container.ContextMenuOpening += delegate
            {
                container.ContextMenu = BuildItemContextMenu(capturedItem, capturedIndex);
            };
            return container;
        }

        private ContextMenu BuildDockContextMenu()
        {
            ContextMenu menu = NativeSettingsWindow.CreateTahoeContextMenu(_settings.DarkMode);
            AppendDockManagementMenuItems(menu);
            return menu;
        }

        private void AppendDockManagementMenuItems(ContextMenu menu)
        {
            MenuItem settingsItem = new MenuItem();
            settingsItem.Header = "MacDock Instellingen...";
            settingsItem.Click += delegate(object s, RoutedEventArgs e) { _onOpenSettings(); };
            menu.Items.Add(settingsItem);

            MenuItem addAppItem = new MenuItem();
            addAppItem.Header = "Applicatie toevoegen...";
            addAppItem.Click += delegate(object s, RoutedEventArgs e) { _onOpenAppPicker(); };
            menu.Items.Add(addAppItem);

            MenuItem browseItem = new MenuItem();
            browseItem.Header = "Bladeren naar .exe / .lnk...";
            browseItem.Click += delegate(object s, RoutedEventArgs e) { _onBrowseFiles(); };
            menu.Items.Add(browseItem);

            menu.Items.Add(new Separator());

            MenuItem bottomItem = new MenuItem();
            bottomItem.Header = "Plaatsing: Onderkant";
            bottomItem.IsCheckable = true;
            bottomItem.IsChecked = (_settings.Placement == DockPlacement.Bottom);
            bottomItem.Click += delegate(object s, RoutedEventArgs e) { SetPlacement(DockPlacement.Bottom); };
            menu.Items.Add(bottomItem);

            MenuItem topItem = new MenuItem();
            topItem.Header = "Plaatsing: Bovenkant";
            topItem.IsCheckable = true;
            topItem.IsChecked = (_settings.Placement == DockPlacement.Top);
            topItem.Click += delegate(object s, RoutedEventArgs e) { SetPlacement(DockPlacement.Top); };
            menu.Items.Add(topItem);

            MenuItem leftItem = new MenuItem();
            leftItem.Header = "Plaatsing: Links";
            leftItem.IsCheckable = true;
            leftItem.IsChecked = (_settings.Placement == DockPlacement.Left);
            leftItem.Click += delegate(object s, RoutedEventArgs e) { SetPlacement(DockPlacement.Left); };
            menu.Items.Add(leftItem);

            MenuItem rightItem = new MenuItem();
            rightItem.Header = "Plaatsing: Rechts";
            rightItem.IsCheckable = true;
            rightItem.IsChecked = (_settings.Placement == DockPlacement.Right);
            rightItem.Click += delegate(object s, RoutedEventArgs e) { SetPlacement(DockPlacement.Right); };
            menu.Items.Add(rightItem);

            MenuItem themeItem = new MenuItem();
            themeItem.Header = _settings.DarkMode ? "Wissel naar licht thema" : "Wissel naar donker thema";
            themeItem.Click += delegate(object s, RoutedEventArgs e)
            {
                _settings.DarkMode = !_settings.DarkMode;
                _notifySettingsChanged(_settings);
            };
            menu.Items.Add(themeItem);

            menu.Items.Add(new Separator());

            MenuItem exitItem = new MenuItem();
            exitItem.Header = "MacDock afsluiten";
            exitItem.InputGestureText = "Ctrl+Shift+Q";
            exitItem.Click += delegate(object s, RoutedEventArgs e) { Application.Current.Shutdown(); };
            menu.Items.Add(exitItem);
        }

        private ContextMenu BuildItemContextMenu(DockItem item, int index)
        {
            ContextMenu menu = NativeSettingsWindow.CreateTahoeContextMenu(_settings.DarkMode);

            bool isAppRunning = _runningPaths.Contains(DockItemIdentity.NormalizePath(item.TargetPath)) ||
                                _runningService.IsAppRunning(item.TargetPath);

            MenuItem openItem = new MenuItem();
            openItem.Header = isAppRunning
                ? ("Naar voren halen (" + item.DisplayName + ")")
                : ("Openen (" + item.DisplayName + ")");
            openItem.Click += delegate(object s, RoutedEventArgs e) { LaunchOrActivate(item); };
            menu.Items.Add(openItem);

            if (isAppRunning)
            {
                MenuItem quitItem = new MenuItem();
                quitItem.Header = "Afsluiten";
                quitItem.Click += delegate(object s, RoutedEventArgs e)
                {
                    _runningService.CloseAppGracefully(item.TargetPath, IntPtr.Zero);
                    DispatcherTimer t = new DispatcherTimer();
                    t.Interval = TimeSpan.FromMilliseconds(350);
                    t.Tick += delegate
                    {
                        t.Stop();
                        RefreshRunningIndicators(true);
                    };
                    t.Start();
                };
                menu.Items.Add(quitItem);

                if (!RunningApplicationService.IsProtectedSystemProcess(item.TargetPath))
                {
                    MenuItem forceQuitItem = new MenuItem();
                    forceQuitItem.Header = "Geforceerd afsluiten";
                    forceQuitItem.Foreground = new SolidColorBrush(_settings.DarkMode ? Color.FromRgb(255, 69, 58) : Color.FromRgb(220, 38, 38));
                    forceQuitItem.FontWeight = FontWeights.SemiBold;
                    forceQuitItem.Click += delegate(object s, RoutedEventArgs e)
                    {
                        _runningService.ForceQuitApp(item.TargetPath, 0);
                        RefreshRunningIndicators(true);
                        DispatcherTimer t = new DispatcherTimer();
                        t.Interval = TimeSpan.FromMilliseconds(350);
                        t.Tick += delegate
                        {
                            t.Stop();
                            RefreshRunningIndicators(true);
                        };
                        t.Start();
                    };
                    menu.Items.Add(forceQuitItem);
                }
            }

            menu.Items.Add(new Separator());

            if (index > 0)
            {
                MenuItem moveLeft = new MenuItem();
                moveLeft.Header = "Naar links / boven verplaatsen";
                moveLeft.Click += delegate(object s, RoutedEventArgs e)
                {
                    _settings.PinnedItems = _orderService.Move(_settings.PinnedItems, index, index - 1);
                    _notifySettingsChanged(_settings);
                };
                menu.Items.Add(moveLeft);
            }

            if (index < _settings.PinnedItems.Count - 1)
            {
                MenuItem moveRight = new MenuItem();
                moveRight.Header = "Naar rechts / onder verplaatsen";
                moveRight.Click += delegate(object s, RoutedEventArgs e)
                {
                    _settings.PinnedItems = _orderService.Move(_settings.PinnedItems, index, index + 1);
                    _notifySettingsChanged(_settings);
                };
                menu.Items.Add(moveRight);
            }

            MenuItem unpinItem = new MenuItem();
            unpinItem.Header = "Losmaken uit Dock";
            unpinItem.Click += delegate(object s, RoutedEventArgs e)
            {
                _settings.PinnedItems = _orderService.Remove(_settings.PinnedItems, item.Id);
                _notifySettingsChanged(_settings);
            };
            menu.Items.Add(unpinItem);

            menu.Items.Add(new Separator());
            AppendDockManagementMenuItems(menu);
            return menu;
        }

        private void SetPlacement(DockPlacement placement)
        {
            _settings.Placement = placement;
            _notifySettingsChanged(_settings);
        }

        private void LaunchOrActivate(DockItem item)
        {
            if (!_runningService.TryActivateOrToggleByPath(item.TargetPath))
            {
                string err;
                if (!_launcher.TryLaunch(item, out err) && !string.IsNullOrWhiteSpace(err))
                {
                    MessageBox.Show(err, "MacDock", MessageBoxButton.OK, MessageBoxImage.Warning);
                }
            }
            RefreshRunningIndicators(false);
        }

        private void OnDockMouseMove(object sender, MouseEventArgs e)
        {
            if (!_settings.Magnification || _magnifiableButtons.Count == 0)
                return;

            Point cursor = e.GetPosition(_dockItemsPanel);
            bool horizontal = (_settings.Placement == DockPlacement.Bottom || _settings.Placement == DockPlacement.Top);

            foreach (FrameworkElement btn in _magnifiableButtons)
            {
                Point origin = btn.TranslatePoint(new Point(btn.ActualWidth / 2, btn.ActualHeight / 2), _dockItemsPanel);
                double dist = horizontal ? Math.Abs(cursor.X - origin.X) : Math.Abs(cursor.Y - origin.Y);
                double radius = _settings.IconSize * 2.2;
                double scale = 1.0;

                if (dist < radius)
                {
                    double t = dist / radius;
                    scale = 1.0 + _settings.MagnificationBoost * (0.5 * (1.0 + Math.Cos(Math.PI * t)));
                }

                ScaleTransform st = btn.RenderTransform as ScaleTransform;
                if (st != null)
                {
                    st.ScaleX = scale;
                    st.ScaleY = scale;
                }
            }
        }

        private void OnDockMouseLeave(object sender, MouseEventArgs e)
        {
            foreach (FrameworkElement btn in _magnifiableButtons)
            {
                ScaleTransform st = btn.RenderTransform as ScaleTransform;
                if (st != null)
                {
                    st.ScaleX = 1.0;
                    st.ScaleY = 1.0;
                }
            }
        }

        private void OnDockDragOver(object sender, System.Windows.DragEventArgs e)
        {
            if (_settings.AutoHide && !_autoHideRevealed)
            {
                _autoHideLeaveUtc = null;
                SetAutoHideRevealed(true, true);
            }

            if (e.Data.GetDataPresent(InternalDragFormat))
            {
                e.Effects = System.Windows.DragDropEffects.Move;
                e.Handled = true;
                return;
            }

            if (e.Data.GetDataPresent(System.Windows.DataFormats.FileDrop))
            {
                string[] files = e.Data.GetData(System.Windows.DataFormats.FileDrop) as string[];
                bool hasValid = false;
                if (files != null)
                {
                    foreach (string f in files)
                    {
                        if (DockItemIdentity.IsSupportedExtension(f))
                        {
                            hasValid = true;
                            break;
                        }
                    }
                }
                e.Effects = hasValid ? System.Windows.DragDropEffects.Copy : System.Windows.DragDropEffects.None;
                e.Handled = true;
            }
        }

        private void OnDockDrop(object sender, System.Windows.DragEventArgs e)
        {
            if (e.Data.GetDataPresent(InternalDragFormat))
            {
                string rawId = e.Data.GetData(InternalDragFormat) as string;
                Guid id;
                if (Guid.TryParse(rawId, out id))
                {
                    int oldIndex = _settings.PinnedItems.FindIndex(delegate(DockItem i) { return i.Id == id; });
                    int targetIndex = ComputeDropIndex(e.GetPosition(_dockItemsPanel));
                    if (oldIndex >= 0 && targetIndex >= 0)
                    {
                        _settings.PinnedItems = _orderService.Move(_settings.PinnedItems, oldIndex, targetIndex);
                        _notifySettingsChanged(_settings);
                    }
                }
                e.Handled = true;
                return;
            }

            if (e.Data.GetDataPresent(System.Windows.DataFormats.FileDrop))
            {
                string[] files = e.Data.GetData(System.Windows.DataFormats.FileDrop) as string[];
                if (files != null)
                {
                    PinDroppedFiles(files);
                }
                e.Handled = true;
            }
        }

        private int ComputeDropIndex(Point dropPoint)
        {
            if (_pinnedButtons.Count == 0) return 0;
            bool horizontal = (_settings.Placement == DockPlacement.Bottom || _settings.Placement == DockPlacement.Top);

            for (int i = 0; i < _pinnedButtons.Count; i++)
            {
                FrameworkElement btn = _pinnedButtons[i];
                Point center = btn.TranslatePoint(new Point(btn.ActualWidth / 2, btn.ActualHeight / 2), _dockItemsPanel);
                if (horizontal ? dropPoint.X < center.X : dropPoint.Y < center.Y)
                    return i;
            }

            return _pinnedButtons.Count - 1;
        }

        public void PinDroppedFiles(string[] paths)
        {
            HashSet<string> existingKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (DockItem item in _settings.PinnedItems)
            {
                existingKeys.Add(DockItemIdentity.ComputeCanonicalKey(item.TargetPath, item.Arguments));
            }

            bool changed = false;
            foreach (string raw in paths)
            {
                if (!DockItemIdentity.IsSupportedExtension(raw)) continue;

                string ext = Path.GetExtension(raw).ToLowerInvariant();
                string target = raw;
                string args = null;
                string workDir = Path.GetDirectoryName(raw);
                DockItemKind kind = DockItemKind.Win32Exe;

                if (ext == ".lnk")
                {
                    ResolvedShortcut resolved = _shortcutResolver.Resolve(raw);
                    if (resolved == null) continue;
                    target = resolved.TargetPath;
                    args = resolved.Arguments;
                    workDir = resolved.WorkingDirectory ?? workDir;
                    kind = DockItemKind.Shortcut;
                }
                else if (ext == ".appref-ms")
                {
                    kind = DockItemKind.PackagedApp;
                }

                string key = DockItemIdentity.ComputeCanonicalKey(target, args);
                if (!existingKeys.Add(key)) continue;

                _settings.PinnedItems.Add(new DockItem(
                    Guid.NewGuid(),
                    Path.GetFileNameWithoutExtension(raw),
                    target,
                    raw,
                    args,
                    workDir,
                    kind,
                    _settings.PinnedItems.Count));
                changed = true;
            }

            if (changed)
            {
                _settings.PinnedItems = _orderService.Normalize(_settings.PinnedItems);
                _notifySettingsChanged(_settings);
            }
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct NativePoint
        {
            public int X;
            public int Y;
        }

        [DllImport("user32.dll")]
        private static extern bool GetCursorPos(out NativePoint lpPoint);

        [DllImport("user32.dll")]
        private static extern int GetWindowLong(IntPtr hWnd, int nIndex);

        [DllImport("user32.dll")]
        private static extern int SetWindowLong(IntPtr hWnd, int nIndex, int dwNewLong);
    }

    public sealed class MacDockUpdateWindow : Window
    {
        private readonly DockSettings _settings;
        private readonly Action<bool> _onCheckAgain;
        private readonly Action<string> _onDismissVersion;
        private readonly Action<string> _onRelaunchAfterUpdate;

        private UpdateCheckResult _checkResult;
        private bool _isChecking = false;
        private bool _isUpdating = false;
        private int _progressPercent = 0;
        private string _statusMessage = string.Empty;

        public MacDockUpdateWindow(
            DockSettings settings,
            UpdateCheckResult initialResult,
            bool isChecking,
            Action<bool> onCheckAgain,
            Action<string> onDismissVersion,
            Action<string> onRelaunchAfterUpdate)
        {
            _settings = settings;
            _checkResult = initialResult;
            _isChecking = isChecking;
            _onCheckAgain = onCheckAgain;
            _onDismissVersion = onDismissVersion;
            _onRelaunchAfterUpdate = onRelaunchAfterUpdate;

            Title = "MacDock Updates";
            Width = 560;
            Height = 520;
            WindowStartupLocation = WindowStartupLocation.CenterScreen;
            WindowStyle = WindowStyle.None;
            AllowsTransparency = true;
            Background = Brushes.Transparent;
            ResizeMode = ResizeMode.NoResize;
            Topmost = true;
            FontFamily = new FontFamily("Segoe UI");

            PreviewKeyDown += delegate(object s, KeyEventArgs e)
            {
                if (e.Key == Key.Escape && !_isUpdating)
                {
                    e.Handled = true;
                    Close();
                }
            };

            RebuildUi();
        }

        public void SetCheckingState()
        {
            _isChecking = true;
            _statusMessage = "Controleren op nieuwe MacDock-versies via GitHub...";
            RebuildUi();
        }

        public void SetCheckResult(UpdateCheckResult result)
        {
            _isChecking = false;
            _checkResult = result;
            if (result != null && !result.Success)
            {
                _statusMessage = result.ErrorMessage ?? "Controleren op updates mislukt.";
            }
            else if (result != null && result.Info != null && result.Info.IsNewer)
            {
                _statusMessage = "Klaar om MacDock v" + result.Info.Version + " veilig te installeren (met SHA-256 controle).";
            }
            else
            {
                _statusMessage = "Je gebruikt de nieuwste versie van MacDock (v" + AppMetadata.Version + ").";
            }
            RebuildUi();
        }

        private void StartUpdateInstall()
        {
            if (_isUpdating || _checkResult == null || !_checkResult.Success || _checkResult.Info == null)
                return;

            UpdateInfo targetInfo = _checkResult.Info;
            _isUpdating = true;
            _progressPercent = 4;
            _statusMessage = "Update voorbereiden...";
            RebuildUi();

            Thread worker = new Thread(delegate()
            {
                string installedPath;
                string err;
                bool ok = UpdateService.DownloadVerifyAndApplyUpdate(
                    targetInfo,
                    delegate(int pct, string msg)
                    {
                        Dispatcher.BeginInvoke(new Action(delegate()
                        {
                            _progressPercent = pct;
                            _statusMessage = msg;
                            RebuildUi();
                        }));
                    },
                    out installedPath,
                    out err);

                Dispatcher.BeginInvoke(new Action(delegate()
                {
                    if (ok)
                    {
                        _progressPercent = 100;
                        _statusMessage = "Update voltooid! MacDock start opnieuw op...";
                        RebuildUi();
                        if (_onRelaunchAfterUpdate != null)
                        {
                            _onRelaunchAfterUpdate(installedPath);
                        }
                    }
                    else
                    {
                        _isUpdating = false;
                        _progressPercent = 0;
                        _statusMessage = string.IsNullOrWhiteSpace(err) ? "Update mislukt." : err;
                        RebuildUi();
                    }
                }));
            });
            worker.IsBackground = true;
            worker.Start();
        }

        private static Border CreateDialogButton(string label, bool dark, bool primary, bool enabled, Action onClick)
        {
            Border btn = new Border();
            btn.CornerRadius = new CornerRadius(10);
            btn.Padding = new Thickness(14, 8, 14, 8);
            btn.BorderThickness = new Thickness(1);
            btn.Cursor = enabled ? Cursors.Hand : Cursors.Arrow;
            btn.Opacity = enabled ? 1.0 : 0.45;

            if (primary)
            {
                btn.Background = new LinearGradientBrush(
                    Color.FromRgb(14, 165, 233),
                    Color.FromRgb(37, 99, 235),
                    0.0);
                btn.BorderBrush = new SolidColorBrush(Color.FromArgb(140, 186, 230, 253));
            }
            else
            {
                btn.Background = new SolidColorBrush(dark ? Color.FromArgb(24, 255, 255, 255) : Color.FromArgb(205, 255, 255, 255));
                btn.BorderBrush = new SolidColorBrush(dark ? Color.FromArgb(42, 255, 255, 255) : Color.FromArgb(32, 15, 23, 42));
            }

            TextBlock txt = new TextBlock();
            txt.Text = label;
            txt.FontSize = 12.2;
            txt.FontWeight = primary ? FontWeights.SemiBold : FontWeights.Medium;
            txt.Foreground = primary
                ? Brushes.White
                : new SolidColorBrush(dark ? Color.FromRgb(236, 242, 252) : Color.FromRgb(30, 41, 59));
            txt.HorizontalAlignment = HorizontalAlignment.Center;
            txt.VerticalAlignment = VerticalAlignment.Center;
            btn.Child = txt;

            if (enabled && onClick != null)
            {
                btn.MouseLeftButtonUp += delegate(object s, MouseButtonEventArgs e)
                {
                    e.Handled = true;
                    onClick();
                };
            }
            return btn;
        }

        public void RebuildUi()
        {
            bool dark = _settings.DarkMode;
            UpdateInfo info = (_checkResult != null && _checkResult.Success) ? _checkResult.Info : null;
            bool hasNewer = info != null && info.IsNewer;
            bool canAutoInstall = hasNewer &&
                                  UpdateService.IsAllowedGitHubUrl(info.DownloadUrl) &&
                                  UpdateService.IsAllowedGitHubUrl(info.ChecksumsUrl);

            Brush fgPrimary = new SolidColorBrush(dark ? Color.FromRgb(245, 249, 255) : Color.FromRgb(15, 23, 42));
            Brush fgSecondary = new SolidColorBrush(dark ? Color.FromRgb(196, 210, 228) : Color.FromRgb(51, 65, 85));
            Brush fgMuted = new SolidColorBrush(dark ? Color.FromRgb(144, 162, 188) : Color.FromRgb(100, 116, 139));
            Brush hairline = new SolidColorBrush(dark ? Color.FromArgb(32, 255, 255, 255) : Color.FromArgb(24, 15, 23, 42));
            Brush cardBg = new SolidColorBrush(dark ? Color.FromArgb(18, 255, 255, 255) : Color.FromArgb(220, 255, 255, 255));

            Grid outerHost = new Grid();
            outerHost.Margin = new Thickness(16);

            Border frame = new Border();
            frame.CornerRadius = new CornerRadius(20);
            frame.BorderThickness = new Thickness(1.2);
            frame.ClipToBounds = true;

            LinearGradientBrush bg = new LinearGradientBrush();
            bg.StartPoint = new Point(0, 0);
            bg.EndPoint = new Point(0.25, 1);
            if (dark)
            {
                bg.GradientStops.Add(new GradientStop(Color.FromArgb(245, 14, 22, 39), 0.0));
                bg.GradientStops.Add(new GradientStop(Color.FromArgb(248, 9, 15, 28), 1.0));
            }
            else
            {
                bg.GradientStops.Add(new GradientStop(Color.FromArgb(248, 248, 251, 255), 0.0));
                bg.GradientStops.Add(new GradientStop(Color.FromArgb(248, 236, 243, 252), 1.0));
            }
            frame.Background = bg;

            LinearGradientBrush rim = new LinearGradientBrush();
            rim.StartPoint = new Point(0, 0);
            rim.EndPoint = new Point(1, 1);
            rim.GradientStops.Add(new GradientStop(dark ? Color.FromArgb(135, 255, 255, 255) : Color.FromArgb(220, 255, 255, 255), 0.0));
            rim.GradientStops.Add(new GradientStop(Color.FromArgb(130, 56, 189, 248), 0.5));
            rim.GradientStops.Add(new GradientStop(Color.FromArgb(95, 129, 140, 248), 1.0));
            frame.BorderBrush = rim;

            frame.Effect = new DropShadowEffect
            {
                Color = Color.FromRgb(4, 12, 32),
                BlurRadius = 34,
                ShadowDepth = 10,
                Opacity = dark ? 0.58 : 0.24
            };

            Grid shell = new Grid();
            shell.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
            shell.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });
            shell.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });

            // Header (draggable)
            Border header = new Border();
            header.Padding = new Thickness(18, 14, 14, 14);
            header.BorderBrush = hairline;
            header.BorderThickness = new Thickness(0, 0, 0, 1);
            header.Background = new SolidColorBrush(dark ? Color.FromArgb(14, 255, 255, 255) : Color.FromArgb(170, 255, 255, 255));
            header.MouseLeftButtonDown += delegate(object s, MouseButtonEventArgs e)
            {
                if (e.ChangedButton == MouseButton.Left && e.ButtonState == MouseButtonState.Pressed)
                {
                    try { DragMove(); } catch { }
                }
            };

            Grid headerGrid = new Grid();
            headerGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            headerGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });

            StackPanel headLeft = new StackPanel();
            TextBlock titleTxt = new TextBlock();
            titleTxt.Text = _isChecking
                ? "Controleren op updates..."
                : (hasNewer ? ("Nieuwe MacDock-update beschikbaar!") : "MacDock Software-updates");
            titleTxt.FontSize = 15.5;
            titleTxt.FontWeight = FontWeights.SemiBold;
            titleTxt.Foreground = fgPrimary;
            headLeft.Children.Add(titleTxt);

            StackPanel verRow = new StackPanel();
            verRow.Orientation = Orientation.Horizontal;
            verRow.Margin = new Thickness(0, 6, 0, 0);

            Border curBadge = new Border();
            curBadge.CornerRadius = new CornerRadius(6);
            curBadge.Padding = new Thickness(8, 2.5, 8, 2.5);
            curBadge.Background = new SolidColorBrush(dark ? Color.FromArgb(26, 255, 255, 255) : Color.FromArgb(24, 15, 23, 42));
            TextBlock curTxt = new TextBlock();
            curTxt.Text = "Huidig: v" + AppMetadata.Version;
            curTxt.FontSize = 11;
            curTxt.FontWeight = FontWeights.Medium;
            curTxt.Foreground = fgSecondary;
            curBadge.Child = curTxt;
            verRow.Children.Add(curBadge);

            if (info != null && !string.IsNullOrWhiteSpace(info.Version))
            {
                TextBlock arrow = new TextBlock();
                arrow.Text = "  →  ";
                arrow.FontSize = 11.5;
                arrow.Foreground = fgMuted;
                arrow.VerticalAlignment = VerticalAlignment.Center;
                verRow.Children.Add(arrow);

                Border newBadge = new Border();
                newBadge.CornerRadius = new CornerRadius(6);
                newBadge.Padding = new Thickness(8, 2.5, 8, 2.5);
                newBadge.Background = new SolidColorBrush(hasNewer
                    ? (dark ? Color.FromArgb(52, 56, 189, 248) : Color.FromArgb(34, 2, 132, 199))
                    : (dark ? Color.FromArgb(44, 52, 211, 153) : Color.FromArgb(32, 16, 185, 129)));
                TextBlock newTxt = new TextBlock();
                newTxt.Text = (hasNewer ? "Nieuw: v" : "Actueel: v") + info.Version;
                newTxt.FontSize = 11;
                newTxt.FontWeight = FontWeights.SemiBold;
                newTxt.Foreground = new SolidColorBrush(hasNewer
                    ? (dark ? Color.FromRgb(125, 211, 252) : Color.FromRgb(3, 105, 161))
                    : (dark ? Color.FromRgb(110, 231, 183) : Color.FromRgb(4, 120, 87)));
                newBadge.Child = newTxt;
                verRow.Children.Add(newBadge);

                if (!string.IsNullOrWhiteSpace(info.PublishedAt))
                {
                    TextBlock dateTxt = new TextBlock();
                    dateTxt.Text = "   •   " + info.PublishedAt;
                    dateTxt.FontSize = 11;
                    dateTxt.Foreground = fgMuted;
                    dateTxt.VerticalAlignment = VerticalAlignment.Center;
                    verRow.Children.Add(dateTxt);
                }
            }
            headLeft.Children.Add(verRow);
            Grid.SetColumn(headLeft, 0);
            headerGrid.Children.Add(headLeft);

            Border closeBtn = CreateDialogButton("✕", dark, false, !_isUpdating, delegate { Close(); });
            closeBtn.Padding = new Thickness(9, 4, 9, 4);
            closeBtn.VerticalAlignment = VerticalAlignment.Top;
            Grid.SetColumn(closeBtn, 1);
            headerGrid.Children.Add(closeBtn);

            header.Child = headerGrid;
            Grid.SetRow(header, 0);
            shell.Children.Add(header);

            // Body: Release info scrollable card + progress bar
            Grid bodyGrid = new Grid();
            bodyGrid.Margin = new Thickness(18, 14, 18, 12);
            bodyGrid.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });
            bodyGrid.RowDefinitions.Add(new RowDefinition { Height = new GridLength(1, GridUnitType.Star) });
            bodyGrid.RowDefinitions.Add(new RowDefinition { Height = GridLength.Auto });

            TextBlock releaseHeader = new TextBlock();
            releaseHeader.Text = info != null && !string.IsNullOrWhiteSpace(info.ReleaseTitle)
                ? ("Release info — " + info.ReleaseTitle)
                : "Release-informatie";
            releaseHeader.FontSize = 12;
            releaseHeader.FontWeight = FontWeights.SemiBold;
            releaseHeader.Foreground = fgSecondary;
            releaseHeader.Margin = new Thickness(2, 0, 0, 8);
            Grid.SetRow(releaseHeader, 0);
            bodyGrid.Children.Add(releaseHeader);

            Border notesCard = new Border();
            notesCard.CornerRadius = new CornerRadius(14);
            notesCard.Background = cardBg;
            notesCard.BorderBrush = hairline;
            notesCard.BorderThickness = new Thickness(1);
            notesCard.Padding = new Thickness(14, 12, 8, 12);

            ScrollViewer scroller = new ScrollViewer();
            scroller.VerticalScrollBarVisibility = ScrollBarVisibility.Auto;
            scroller.HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled;
            Style sbStyle = NativeSettingsWindow.CreateTahoeScrollBarStyle(dark);
            if (sbStyle != null) scroller.Resources[typeof(ScrollBar)] = sbStyle;

            TextBlock notesText = new TextBlock();
            if (_isChecking)
            {
                notesText.Text = "Release-informatie en versiegegevens worden opgehaald van GitHub...";
            }
            else if (info != null)
            {
                notesText.Text = info.ReleaseNotes;
            }
            else if (_checkResult != null && !_checkResult.Success && !string.IsNullOrWhiteSpace(_checkResult.ErrorMessage))
            {
                notesText.Text = _checkResult.ErrorMessage + "\\r\\n\\r\\nControleer je internetverbinding en probeer opnieuw.";
            }
            else
            {
                notesText.Text = "Klik op 'Opnieuw controleren' om de nieuwste release-notities op te halen.";
            }
            notesText.FontSize = 12.2;
            notesText.Foreground = fgPrimary;
            notesText.TextWrapping = TextWrapping.Wrap;
            notesText.LineHeight = 19.5;
            notesText.Margin = new Thickness(0, 0, 8, 0);
            scroller.Content = notesText;
            notesCard.Child = scroller;
            Grid.SetRow(notesCard, 1);
            bodyGrid.Children.Add(notesCard);

            StackPanel progressBox = new StackPanel();
            progressBox.Margin = new Thickness(2, 12, 2, 0);

            TextBlock statusTxt = new TextBlock();
            statusTxt.Text = string.IsNullOrWhiteSpace(_statusMessage)
                ? (hasNewer ? "Beveiligde update via HTTPS + SHA-256 verificatie." : "MacDock is up-to-date.")
                : _statusMessage;
            statusTxt.FontSize = 11.5;
            statusTxt.Foreground = fgMuted;
            statusTxt.TextWrapping = TextWrapping.Wrap;
            progressBox.Children.Add(statusTxt);

            if (_isUpdating || _progressPercent > 0)
            {
                Border barTrack = new Border();
                barTrack.Height = 6;
                barTrack.CornerRadius = new CornerRadius(3);
                barTrack.Margin = new Thickness(0, 8, 0, 0);
                barTrack.Background = new SolidColorBrush(dark ? Color.FromArgb(30, 255, 255, 255) : Color.FromArgb(26, 15, 23, 42));
                barTrack.ClipToBounds = true;

                Border barFill = new Border();
                barFill.Height = 6;
                barFill.CornerRadius = new CornerRadius(3);
                barFill.HorizontalAlignment = HorizontalAlignment.Left;
                barFill.Width = Math.Max(8.0, 488.0 * (DockItemIdentity.Clamp(_progressPercent, 0, 100) / 100.0));
                barFill.Background = new LinearGradientBrush(
                    Color.FromRgb(56, 189, 248),
                    Color.FromRgb(37, 99, 235),
                    0.0);
                barTrack.Child = barFill;
                progressBox.Children.Add(barTrack);
            }

            Grid.SetRow(progressBox, 2);
            bodyGrid.Children.Add(progressBox);

            Grid.SetRow(bodyGrid, 1);
            shell.Children.Add(bodyGrid);

            // Footer buttons
            Border footer = new Border();
            footer.Padding = new Thickness(18, 12, 18, 14);
            footer.BorderBrush = hairline;
            footer.BorderThickness = new Thickness(0, 1, 0, 0);

            Grid footGrid = new Grid();
            footGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            footGrid.ColumnDefinitions.Add(new ColumnDefinition { Width = GridLength.Auto });

            StackPanel leftBtns = new StackPanel();
            leftBtns.Orientation = Orientation.Horizontal;

            string ghUrl = (info != null && UpdateService.IsAllowedGitHubUrl(info.HtmlUrl))
                ? info.HtmlUrl
                : AppMetadata.ReleasesPageUrl;
            Border ghBtn = CreateDialogButton("Release op GitHub", dark, false, !_isUpdating, delegate
            {
                if (UpdateService.IsAllowedGitHubUrl(ghUrl))
                {
                    try { Process.Start(new ProcessStartInfo(ghUrl) { UseShellExecute = true }); } catch { }
                }
            });
            ghBtn.Margin = new Thickness(0, 0, 8, 0);
            leftBtns.Children.Add(ghBtn);

            if (hasNewer && info != null)
            {
                string skipVer = info.Version;
                Border skipBtn = CreateDialogButton("Overslaan", dark, false, !_isUpdating, delegate
                {
                    if (_onDismissVersion != null) _onDismissVersion(skipVer);
                    Close();
                });
                leftBtns.Children.Add(skipBtn);
            }

            Grid.SetColumn(leftBtns, 0);
            footGrid.Children.Add(leftBtns);

            StackPanel rightBtns = new StackPanel();
            rightBtns.Orientation = Orientation.Horizontal;

            if (!hasNewer)
            {
                Border recheckBtn = CreateDialogButton("Opnieuw controleren", dark, true, !_isChecking && !_isUpdating, delegate
                {
                    if (_onCheckAgain != null) _onCheckAgain(true);
                });
                recheckBtn.Margin = new Thickness(0, 0, 8, 0);
                rightBtns.Children.Add(recheckBtn);
            }

            Border laterBtn = CreateDialogButton(hasNewer ? "Later" : "Sluiten", dark, false, !_isUpdating, delegate { Close(); });
            if (hasNewer) laterBtn.Margin = new Thickness(0, 0, 8, 0);
            rightBtns.Children.Add(laterBtn);

            if (hasNewer)
            {
                Border installBtn = CreateDialogButton(
                    _isUpdating ? "Installeren..." : ("Nu updaten naar v" + info.Version),
                    dark,
                    true,
                    canAutoInstall && !_isUpdating && !_isChecking,
                    StartUpdateInstall);
                rightBtns.Children.Add(installBtn);
            }

            Grid.SetColumn(rightBtns, 1);
            footGrid.Children.Add(rightBtns);

            footer.Child = footGrid;
            Grid.SetRow(footer, 2);
            shell.Children.Add(footer);

            frame.Child = shell;
            outerHost.Children.Add(frame);
            Content = outerHost;
        }
    }

    public sealed class MacDockApp : Application
    {
        public static string PendingRelaunchExePath { get; private set; }

        private WinForms.NotifyIcon _trayIcon;
        private readonly DockSettingsStore _store = new DockSettingsStore();
        private readonly DockOrderService _orderService = new DockOrderService();
        private readonly MonitorService _monitorService = new MonitorService();
        private readonly IconExtractor _iconExtractor = new IconExtractor();
        private readonly ShortcutResolver _shortcutResolver = new ShortcutResolver();
        private readonly InstalledAppScanner _installedAppScanner;
        private readonly List<MainWindow> _dockWindows = new List<MainWindow>();
        private readonly List<TopMenuBarWindow> _topBarWindows = new List<TopMenuBarWindow>();
        private DockSettings _settings = new DockSettings();
        private List<AppCandidate> _cachedInstalledApps;
        private MacDockStartMenuWindow _startMenuWindow;
        private MacDockSpotlightWindow _spotlightWindow;
        private MacDockUpdateWindow _updateWindow;
        private AppPickerWindow _appPickerWindow;
        private NativeSettingsWindow _settingsWindow;
        private UpdateCheckResult _latestUpdateCheck;
        private bool _updateCheckInProgress = false;
        private TaskbarHotkeyListener _hotkeyListener;
        private DispatcherTimer _taskbarWatchdogTimer;
        private DispatcherTimer _shellOverlayPollTimer;
        private DispatcherTimer _startupUpdateTimer;
        private bool _shellOverlayActive = false;
        private DateTime _preemptiveDuckUntilUtc = DateTime.MinValue;

        public MacDockApp()
        {
            ShutdownMode = ShutdownMode.OnExplicitShutdown;
            _installedAppScanner = new InstalledAppScanner(_shortcutResolver);
        }

        protected override void OnStartup(StartupEventArgs e)
        {
            base.OnStartup(e);

            UpdateService.CleanupOldExecutableSafe();
            _settings = _store.LoadOrCreateDefault();
            _settings.StartWithWindows = StartupRegistryService.IsEnabled();

            AppDomain.CurrentDomain.ProcessExit += OnProcessExitOrCrash;
            AppDomain.CurrentDomain.UnhandledException += OnUnhandledException;
            SystemEvents.SessionEnding += OnSessionEnding;
            SystemEvents.DisplaySettingsChanged += OnDisplayOrPowerChanged;
            SystemEvents.PowerModeChanged += OnPowerModeChanged;

            _hotkeyListener = new TaskbarHotkeyListener(
                RestoreTaskbarEmergency,
                delegate { ToggleSpotlight(null); },
                OpenSettingsWindow);
            TaskbarController.SetTaskbarHidden(_settings.HideWindowsTaskbar);

            _taskbarWatchdogTimer = new DispatcherTimer();
            _taskbarWatchdogTimer.Interval = TimeSpan.FromSeconds(3.0);
            _taskbarWatchdogTimer.Tick += delegate
            {
                if (_settings.HideWindowsTaskbar)
                {
                    TaskbarController.SetTaskbarHidden(true);
                }
            };
            _taskbarWatchdogTimer.Start();

            _shellOverlayPollTimer = new DispatcherTimer();
            _shellOverlayPollTimer.Interval = TimeSpan.FromMilliseconds(120);
            _shellOverlayPollTimer.Tick += delegate { PollWindowsShellOverlayState(); };
            _shellOverlayPollTimer.Start();

            SetupTrayIcon();
            SyncDockWindows();

            if (_settings.CheckForUpdatesOnStartup)
            {
                _startupUpdateTimer = new DispatcherTimer();
                _startupUpdateTimer.Interval = TimeSpan.FromSeconds(4.0);
                _startupUpdateTimer.Tick += delegate
                {
                    _startupUpdateTimer.Stop();
                    CheckForUpdatesAsync(false);
                };
                _startupUpdateTimer.Start();
            }
        }

        private UpdateInfo GetAvailableUpdateInfo()
        {
            if (_latestUpdateCheck != null && _latestUpdateCheck.Success && _latestUpdateCheck.Info != null && _latestUpdateCheck.Info.IsNewer)
            {
                return _latestUpdateCheck.Info;
            }
            return null;
        }

        public void OpenUpdateWindow()
        {
            if (_updateWindow != null)
            {
                if (_updateWindow.WindowState == WindowState.Minimized)
                    _updateWindow.WindowState = WindowState.Normal;
                _updateWindow.SetCheckResult(_latestUpdateCheck);
                _updateWindow.Activate();
                return;
            }

            _updateWindow = new MacDockUpdateWindow(
                _settings,
                _latestUpdateCheck,
                _updateCheckInProgress,
                CheckForUpdatesAsync,
                DismissUpdateVersion,
                PerformUpdateRelaunch);
            _updateWindow.Closed += delegate { _updateWindow = null; };
            _updateWindow.Show();
            _updateWindow.Activate();

            if (_latestUpdateCheck == null && !_updateCheckInProgress)
            {
                CheckForUpdatesAsync(true);
            }
        }

        private void DismissUpdateVersion(string version)
        {
            if (string.IsNullOrWhiteSpace(version)) return;
            _settings.DismissedUpdateVersion = version.Trim();
            _store.Save(_settings);
        }

        private void PerformUpdateRelaunch(string installedExePath)
        {
            PendingRelaunchExePath = installedExePath;
            Shutdown();
        }

        public void CheckForUpdatesAsync(bool showWindowEvenIfCurrent)
        {
            if (showWindowEvenIfCurrent)
            {
                OpenUpdateWindow();
                if (_updateWindow != null)
                {
                    _updateWindow.SetCheckingState();
                }
            }

            if (_updateCheckInProgress) return;
            _updateCheckInProgress = true;

            Thread worker = new Thread(delegate()
            {
                UpdateCheckResult result = UpdateService.CheckForUpdates();
                Dispatcher.BeginInvoke(new Action(delegate()
                {
                    _updateCheckInProgress = false;
                    _latestUpdateCheck = result;

                    UpdateInfo available = GetAvailableUpdateInfo();
                    foreach (TopMenuBarWindow bar in _topBarWindows)
                    {
                        bar.SetAvailableUpdate(available);
                    }
                    RebuildTrayMenu();
                    if (_settingsWindow != null)
                    {
                        _settingsWindow.RebuildUi();
                    }
                    if (_updateWindow != null)
                    {
                        _updateWindow.SetCheckResult(result);
                    }
                    else if (available != null)
                    {
                        bool dismissed = string.Equals(
                            _settings.DismissedUpdateVersion ?? string.Empty,
                            available.Version ?? string.Empty,
                            StringComparison.OrdinalIgnoreCase);
                        if (showWindowEvenIfCurrent || !dismissed)
                        {
                            OpenUpdateWindow();
                        }
                    }
                }));
            });
            worker.IsBackground = true;
            worker.Start();
        }

        private void PollWindowsShellOverlayState()
        {
            bool shouldDuck = false;
            if (_settings.DuckDockForWindowsShellOverlays)
            {
                bool detected = WindowsShellOverlayDetector.IsWindowsShellOverlayActive();
                bool inGrace = DateTime.UtcNow < _preemptiveDuckUntilUtc;
                shouldDuck = detected || inGrace;
            }

            if (shouldDuck == _shellOverlayActive)
                return;

            _shellOverlayActive = shouldDuck;
            if (shouldDuck && _startMenuWindow != null)
            {
                _startMenuWindow.CloseGracefully();
            }
            foreach (MainWindow win in _dockWindows)
            {
                win.SetShellOverlayDucking(shouldDuck);
            }
        }

        public void TriggerWindowsShellOverlay(Action shellAction)
        {
            if (_startMenuWindow != null)
            {
                _startMenuWindow.CloseGracefully();
            }

            if (_settings.DuckDockForWindowsShellOverlays)
            {
                _preemptiveDuckUntilUtc = DateTime.UtcNow.AddMilliseconds(900);
                if (!_shellOverlayActive)
                {
                    _shellOverlayActive = true;
                    foreach (MainWindow win in _dockWindows)
                    {
                        win.SetShellOverlayDucking(true);
                    }
                }
            }

            if (shellAction != null)
            {
                shellAction();
            }
        }

        private List<AppCandidate> GetCachedInstalledApps(bool forceRefresh)
        {
            if (forceRefresh || _cachedInstalledApps == null)
            {
                _cachedInstalledApps = _installedAppScanner.ScanInstalledApps(_settings.PinnedItems);
            }
            return _cachedInstalledApps;
        }

        private void PinAppCandidateFromStartMenu(AppCandidate candidate)
        {
            if (candidate == null) return;
            DockItem newItem = new DockItem(
                Guid.NewGuid(),
                candidate.DisplayName,
                candidate.TargetPath,
                candidate.SourcePath,
                candidate.Arguments,
                candidate.WorkingDirectory,
                candidate.Kind,
                _settings.PinnedItems.Count);
            AddSelectedDockItems(new List<DockItem> { newItem });
            _cachedInstalledApps = null;
        }

        private StartMenuCategory _lastStartMenuCategory = StartMenuCategory.All;

        private void ToggleFavoriteCandidateFromStartMenu(AppCandidate candidate)
        {
            if (candidate == null || string.IsNullOrWhiteSpace(candidate.CanonicalKey)) return;
            if (_settings.StartMenuFavoriteKeys == null)
            {
                _settings.StartMenuFavoriteKeys = new List<string>();
            }

            int existingIdx = -1;
            for (int i = 0; i < _settings.StartMenuFavoriteKeys.Count; i++)
            {
                if (string.Equals(_settings.StartMenuFavoriteKeys[i], candidate.CanonicalKey, StringComparison.OrdinalIgnoreCase))
                {
                    existingIdx = i;
                    break;
                }
            }

            if (existingIdx >= 0)
            {
                _settings.StartMenuFavoriteKeys.RemoveAt(existingIdx);
            }
            else
            {
                _settings.StartMenuFavoriteKeys.Add(candidate.CanonicalKey);
            }
            _store.Save(_settings);
        }

        public void ToggleSpotlight(MainWindow sourceDock)
        {
            if (_spotlightWindow != null)
            {
                _spotlightWindow.CloseGracefully();
                return;
            }
            if (_startMenuWindow != null)
            {
                _startMenuWindow.CloseGracefully();
            }

            MonitorDescriptor monitor = sourceDock != null
                ? _monitorService.ResolveTargetMonitor(sourceDock.TargetMonitorDeviceName)
                : _monitorService.ResolveMonitorAtCursor();

            List<AppCandidate> candidates = GetCachedInstalledApps(false);
            _spotlightWindow = new MacDockSpotlightWindow(
                _settings,
                monitor,
                _monitorService,
                _iconExtractor,
                candidates,
                OpenSettingsWindow,
                ToggleHideTaskbarFromMenu,
                RestoreTaskbarEmergency,
                delegate { TriggerWindowsShellOverlay(ShellInputHelper.OpenWindowsSearch); },
                delegate { CheckForUpdatesAsync(true); });
            _spotlightWindow.Closed += delegate { _spotlightWindow = null; };
            _spotlightWindow.Show();
        }

        public void ToggleStartMenuForDock(MainWindow dockWindow)
        {
            if (!_settings.UseMacDockStartMenu)
            {
                TriggerWindowsShellOverlay(ShellInputHelper.OpenStartMenu);
                return;
            }

            if (_startMenuWindow != null)
            {
                _startMenuWindow.CloseGracefully();
                return;
            }

            string deviceName = dockWindow != null ? dockWindow.TargetMonitorDeviceName : _settings.MonitorDeviceName;
            MonitorDescriptor monitor = _monitorService.ResolveTargetMonitor(deviceName);
            double dockSpan = dockWindow != null ? dockWindow.GetVisualDockSpanDip() : (_settings.IconSize + 36.0);

            _startMenuWindow = new MacDockStartMenuWindow(
                _settings,
                monitor,
                _monitorService,
                _iconExtractor,
                dockSpan,
                _lastStartMenuCategory,
                GetCachedInstalledApps,
                PinAppCandidateFromStartMenu,
                ToggleFavoriteCandidateFromStartMenu,
                delegate(StartMenuCategory cat) { _lastStartMenuCategory = cat; },
                delegate { TriggerWindowsShellOverlay(ShellInputHelper.OpenStartMenu); },
                delegate { TriggerWindowsShellOverlay(ShellInputHelper.OpenWindowsSearch); },
                delegate { _startMenuWindow = null; });
            _startMenuWindow.Show();
        }

        private static void OnProcessExitOrCrash(object sender, EventArgs e)
        {
            TopMenuBarWindow.UnregisterAllAppBarsSafe();
            TaskbarController.RestoreAllTaskbarsSafe();
        }

        private static void OnUnhandledException(object sender, UnhandledExceptionEventArgs e)
        {
            TopMenuBarWindow.UnregisterAllAppBarsSafe();
            TaskbarController.RestoreAllTaskbarsSafe();
        }

        private void OnSessionEnding(object sender, SessionEndingEventArgs e)
        {
            TopMenuBarWindow.UnregisterAllAppBarsSafe();
            TaskbarController.RestoreAllTaskbarsSafe();
        }

        private void OnDisplayOrPowerChanged(object sender, EventArgs e)
        {
            Dispatcher.Invoke(new Action(delegate
            {
                TaskbarController.SetTaskbarHidden(_settings.HideWindowsTaskbar);
                RebuildTrayMenu();
                SyncDockWindows();
                if (_settingsWindow != null)
                {
                    _settingsWindow.RebuildUi();
                }
            }));
        }

        private void OnPowerModeChanged(object sender, PowerModeChangedEventArgs e)
        {
            if (e.Mode == PowerModes.Resume)
            {
                OnDisplayOrPowerChanged(sender, e);
            }
        }

        public void OnSettingsMutatedByWindow(DockSettings updated)
        {
            ApplySettingsUpdate(updated, false);
        }

        private void ToggleHideTaskbarFromMenu()
        {
            _settings.HideWindowsTaskbar = !_settings.HideWindowsTaskbar;
            ApplySettingsUpdate(_settings, false);
            if (_settingsWindow != null)
            {
                _settingsWindow.RebuildUi();
            }
        }

        public void RestoreTaskbarEmergency()
        {
            TaskbarController.RestoreAllTaskbarsSafe();
            _settings.HideWindowsTaskbar = false;
            ApplySettingsUpdate(_settings, false);
            if (_settingsWindow != null)
            {
                _settingsWindow.RebuildUi();
            }
        }

        private void ApplySettingsUpdate(DockSettings updated, bool rebuildMonitorWindows)
        {
            _settings = updated;
            _store.Save(_settings);
            TaskbarController.SetTaskbarHidden(_settings.HideWindowsTaskbar);

            if (rebuildMonitorWindows)
            {
                SyncDockWindows();
            }
            else
            {
                foreach (MainWindow win in _dockWindows)
                {
                    win.ApplyExternalSettings(_settings);
                }
                if (_settings.ShowTopMenuBar != (_topBarWindows.Count > 0))
                {
                    SyncTopBarWindows();
                }
                else
                {
                    foreach (TopMenuBarWindow bar in _topBarWindows)
                    {
                        bar.ApplyExternalSettings(_settings);
                    }
                }
            }
            RebuildTrayMenu();
        }

        public void OpenAppPicker()
        {
            if (_appPickerWindow != null)
            {
                if (_appPickerWindow.WindowState == WindowState.Minimized)
                    _appPickerWindow.WindowState = WindowState.Normal;
                _appPickerWindow.Activate();
                return;
            }

            _appPickerWindow = new AppPickerWindow(
                _settings,
                _iconExtractor,
                _shortcutResolver,
                AddSelectedDockItems,
                BrowseAndAddFiles);
            _appPickerWindow.Closed += delegate(object s, EventArgs args) { _appPickerWindow = null; };
            _appPickerWindow.Show();
            _appPickerWindow.Activate();
        }

        public void OpenSettingsWindow()
        {
            if (_settingsWindow != null)
            {
                if (_settingsWindow.WindowState == WindowState.Minimized)
                    _settingsWindow.WindowState = WindowState.Normal;
                _settingsWindow.RebuildUi();
                _settingsWindow.Activate();
                return;
            }

            _settingsWindow = new NativeSettingsWindow(
                _settings,
                _monitorService,
                ApplySettingsUpdate,
                OpenAppPicker,
                RestoreTaskbarEmergency,
                delegate { Shutdown(); },
                delegate { return _latestUpdateCheck; },
                CheckForUpdatesAsync,
                OpenUpdateWindow);
            _settingsWindow.Closed += delegate(object s, EventArgs args) { _settingsWindow = null; };
            _settingsWindow.Show();
            _settingsWindow.Activate();
        }

        public void BrowseAndAddFiles()
        {
            OpenFileDialog dlg = new OpenFileDialog();
            dlg.Title = "Kies applicaties of snelkoppelingen voor MacDock";
            dlg.Filter = "Programma's en snelkoppelingen (*.exe;*.lnk;*.appref-ms)|*.exe;*.lnk;*.appref-ms|Alle bestanden (*.*)|*.*";
            dlg.Multiselect = true;
            dlg.DereferenceLinks = false;

            bool? result = dlg.ShowDialog();
            if (result == true && dlg.FileNames != null && dlg.FileNames.Length > 0)
            {
                PinFilesIntoSettings(dlg.FileNames);
            }
        }

        private void AddSelectedDockItems(List<DockItem> newItems)
        {
            HashSet<string> existingKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (DockItem item in _settings.PinnedItems)
            {
                existingKeys.Add(DockItemIdentity.ComputeCanonicalKey(item.TargetPath, item.Arguments));
            }

            bool changed = false;
            foreach (DockItem item in newItems)
            {
                string key = DockItemIdentity.ComputeCanonicalKey(item.TargetPath, item.Arguments);
                if (!existingKeys.Add(key)) continue;
                _settings.PinnedItems.Add(item.CloneWithOrder(_settings.PinnedItems.Count));
                changed = true;
            }

            if (changed)
            {
                _settings.PinnedItems = _orderService.Normalize(_settings.PinnedItems);
                ApplySettingsUpdate(_settings, false);
            }
        }

        private void PinFilesIntoSettings(string[] paths)
        {
            if (_dockWindows.Count > 0)
            {
                _dockWindows[0].PinDroppedFiles(paths);
                return;
            }

            HashSet<string> existingKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (DockItem item in _settings.PinnedItems)
            {
                existingKeys.Add(DockItemIdentity.ComputeCanonicalKey(item.TargetPath, item.Arguments));
            }

            bool changed = false;
            foreach (string raw in paths)
            {
                if (!DockItemIdentity.IsSupportedExtension(raw)) continue;
                string ext = Path.GetExtension(raw).ToLowerInvariant();
                string target = raw;
                string args = null;
                string workDir = Path.GetDirectoryName(raw);
                DockItemKind kind = DockItemKind.Win32Exe;

                if (ext == ".lnk")
                {
                    ResolvedShortcut resolved = _shortcutResolver.Resolve(raw);
                    if (resolved == null) continue;
                    target = resolved.TargetPath;
                    args = resolved.Arguments;
                    workDir = resolved.WorkingDirectory ?? workDir;
                    kind = DockItemKind.Shortcut;
                }
                else if (ext == ".appref-ms")
                {
                    kind = DockItemKind.PackagedApp;
                }

                string key = DockItemIdentity.ComputeCanonicalKey(target, args);
                if (!existingKeys.Add(key)) continue;

                _settings.PinnedItems.Add(new DockItem(
                    Guid.NewGuid(),
                    Path.GetFileNameWithoutExtension(raw),
                    target,
                    raw,
                    args,
                    workDir,
                    kind,
                    _settings.PinnedItems.Count));
                changed = true;
            }

            if (changed)
            {
                _settings.PinnedItems = _orderService.Normalize(_settings.PinnedItems);
                ApplySettingsUpdate(_settings, false);
            }
        }

        private List<MonitorDescriptor> ResolveTargetMonitors()
        {
            List<MonitorDescriptor> targets = new List<MonitorDescriptor>();
            if (_settings.ShowOnAllMonitors)
            {
                targets.AddRange(_monitorService.GetMonitors());
            }
            else
            {
                targets.Add(_monitorService.ResolveTargetMonitor(_settings.MonitorDeviceName));
            }
            return targets;
        }

        private void SyncTopBarWindows()
        {
            List<TopMenuBarWindow> prevBars = new List<TopMenuBarWindow>(_topBarWindows);
            foreach (TopMenuBarWindow oldBar in prevBars)
            {
                oldBar.Close();
            }
            _topBarWindows.Clear();

            if (!_settings.ShowTopMenuBar) return;

            UpdateInfo availableUpdate = GetAvailableUpdateInfo();
            List<MonitorDescriptor> targets = ResolveTargetMonitors();
            foreach (MonitorDescriptor monitor in targets)
            {
                TopMenuBarWindow bar = new TopMenuBarWindow(
                    _settings,
                    monitor.DeviceName,
                    _monitorService,
                    OpenSettingsWindow,
                    OpenAppPicker,
                    delegate { ToggleSpotlight(null); },
                    ToggleHideTaskbarFromMenu,
                    RestoreTaskbarEmergency,
                    delegate { Shutdown(); },
                    TriggerWindowsShellOverlay,
                    OpenUpdateWindow,
                    delegate { CheckForUpdatesAsync(true); },
                    availableUpdate);
                _topBarWindows.Add(bar);
                bar.Show();
            }
        }

        private void SyncDockWindows()
        {
            if (_startMenuWindow != null)
            {
                _startMenuWindow.CloseGracefully();
            }
            if (_spotlightWindow != null)
            {
                _spotlightWindow.CloseGracefully();
            }
            SyncTopBarWindows();

            List<MainWindow> previous = new List<MainWindow>(_dockWindows);
            foreach (MainWindow old in previous)
            {
                old.Close();
            }
            _dockWindows.Clear();

            List<MonitorDescriptor> targets = ResolveTargetMonitors();
            foreach (MonitorDescriptor monitor in targets)
            {
                MainWindow win = new MainWindow(
                    _settings,
                    monitor.DeviceName,
                    _monitorService,
                    _iconExtractor,
                    _shortcutResolver,
                    OnSettingsMutatedByWindow,
                    OpenAppPicker,
                    BrowseAndAddFiles,
                    OpenSettingsWindow,
                    ToggleStartMenuForDock,
                    delegate { TriggerWindowsShellOverlay(ShellInputHelper.OpenStartMenu); },
                    ToggleSpotlight,
                    delegate { TriggerWindowsShellOverlay(ShellInputHelper.OpenWindowsSearch); });
                _dockWindows.Add(win);
                win.Show();
            }
        }

        private void SetupTrayIcon()
        {
            _trayIcon = new WinForms.NotifyIcon();
            _trayIcon.Icon = Drawing.SystemIcons.Application;
            _trayIcon.Text = "MacDock voor Windows 11 v" + AppMetadata.Version;
            _trayIcon.Visible = true;
            _trayIcon.DoubleClick += delegate(object s, EventArgs args)
            {
                foreach (MainWindow win in _dockWindows) win.BringToFrontAndPosition();
            };
            RebuildTrayMenu();
        }

        private void RebuildTrayMenu()
        {
            if (_trayIcon == null) return;

            WinForms.ContextMenuStrip menu = new WinForms.ContextMenuStrip();
            WinForms.ToolStripMenuItem verItem = new WinForms.ToolStripMenuItem("MacDock v" + AppMetadata.Version);
            verItem.Enabled = false;
            menu.Items.Add(verItem);
            menu.Items.Add(new WinForms.ToolStripSeparator());
            menu.Items.Add("Spotlight zoeken (Alt+Space)", null, delegate(object s, EventArgs args)
            {
                ToggleSpotlight(null);
            });
            menu.Items.Add("MacDock tonen", null, delegate(object s, EventArgs args)
            {
                foreach (MainWindow win in _dockWindows) win.BringToFrontAndPosition();
            });
            menu.Items.Add("Applicatie toevoegen...", null, delegate(object s, EventArgs args)
            {
                OpenAppPicker();
            });
            menu.Items.Add("MacDock Instellingen...", null, delegate(object s, EventArgs args)
            {
                OpenSettingsWindow();
            });
            UpdateInfo trayUpdate = GetAvailableUpdateInfo();
            string trayUpdateLabel = trayUpdate != null
                ? ("Update beschikbaar (v" + trayUpdate.Version + ")...")
                : "Controleren op updates...";
            menu.Items.Add(trayUpdateLabel, null, delegate(object s, EventArgs args)
            {
                if (trayUpdate != null) OpenUpdateWindow();
                else CheckForUpdatesAsync(true);
            });

            menu.Items.Add(new WinForms.ToolStripSeparator());

            WinForms.ToolStripMenuItem hideTaskbarItem = new WinForms.ToolStripMenuItem("Windows-taakbalk verbergen");
            hideTaskbarItem.Checked = _settings.HideWindowsTaskbar;
            hideTaskbarItem.Click += delegate(object s, EventArgs args) { ToggleHideTaskbarFromMenu(); };
            menu.Items.Add(hideTaskbarItem);

            WinForms.ToolStripMenuItem topBarItem = new WinForms.ToolStripMenuItem("macOS-bovenbalk tonen");
            topBarItem.Checked = _settings.ShowTopMenuBar;
            topBarItem.Click += delegate(object s, EventArgs args)
            {
                _settings.ShowTopMenuBar = !_settings.ShowTopMenuBar;
                ApplySettingsUpdate(_settings, true);
            };
            menu.Items.Add(topBarItem);

            menu.Items.Add("Windows-taakbalk nu herstellen (Ctrl+Shift+R)", null, delegate(object s, EventArgs args)
            {
                RestoreTaskbarEmergency();
            });

            menu.Items.Add(new WinForms.ToolStripSeparator());

            WinForms.ToolStripMenuItem monitorsMenu = new WinForms.ToolStripMenuItem("Beeldscherm (3+ monitoren)");
            WinForms.ToolStripMenuItem allItem = new WinForms.ToolStripMenuItem("Op alle beeldschermen tonen");
            allItem.Checked = _settings.ShowOnAllMonitors;
            allItem.Click += delegate(object s, EventArgs args)
            {
                _settings.ShowOnAllMonitors = !_settings.ShowOnAllMonitors;
                ApplySettingsUpdate(_settings, true);
            };
            monitorsMenu.DropDownItems.Add(allItem);
            monitorsMenu.DropDownItems.Add(new WinForms.ToolStripSeparator());

            MonitorDescriptor resolved = _monitorService.ResolveTargetMonitor(_settings.MonitorDeviceName);
            foreach (MonitorDescriptor mon in _monitorService.GetMonitors())
            {
                MonitorDescriptor captured = mon;
                WinForms.ToolStripMenuItem item = new WinForms.ToolStripMenuItem(captured.DisplayLabel);
                item.Checked = !_settings.ShowOnAllMonitors &&
                               resolved.DeviceName.Equals(captured.DeviceName, StringComparison.OrdinalIgnoreCase);
                item.Click += delegate(object s, EventArgs args)
                {
                    _settings.ShowOnAllMonitors = false;
                    _settings.MonitorDeviceName = captured.DeviceName;
                    ApplySettingsUpdate(_settings, true);
                };
                monitorsMenu.DropDownItems.Add(item);
            }
            menu.Items.Add(monitorsMenu);

            menu.Items.Add(new WinForms.ToolStripSeparator());
            menu.Items.Add("Plaatsing: Onderkant", null, delegate(object s, EventArgs args) { UpdatePlacement(DockPlacement.Bottom); });
            menu.Items.Add("Plaatsing: Bovenkant", null, delegate(object s, EventArgs args) { UpdatePlacement(DockPlacement.Top); });
            menu.Items.Add("Plaatsing: Links", null, delegate(object s, EventArgs args) { UpdatePlacement(DockPlacement.Left); });
            menu.Items.Add("Plaatsing: Rechts", null, delegate(object s, EventArgs args) { UpdatePlacement(DockPlacement.Right); });
            menu.Items.Add("Donker / Licht thema wisselen", null, delegate(object s, EventArgs args)
            {
                _settings.DarkMode = !_settings.DarkMode;
                ApplySettingsUpdate(_settings, false);
            });
            menu.Items.Add(new WinForms.ToolStripSeparator());
            menu.Items.Add("MacDock afsluiten", null, delegate(object s, EventArgs args) { Shutdown(); });

            _trayIcon.ContextMenuStrip = menu;
        }

        private void UpdatePlacement(DockPlacement placement)
        {
            _settings.Placement = placement;
            ApplySettingsUpdate(_settings, false);
        }

        protected override void OnExit(ExitEventArgs e)
        {
            if (_taskbarWatchdogTimer != null)
            {
                _taskbarWatchdogTimer.Stop();
            }
            if (_shellOverlayPollTimer != null)
            {
                _shellOverlayPollTimer.Stop();
            }
            if (_startupUpdateTimer != null)
            {
                _startupUpdateTimer.Stop();
            }
            if (_hotkeyListener != null)
            {
                _hotkeyListener.Dispose();
                _hotkeyListener = null;
            }

            AppDomain.CurrentDomain.ProcessExit -= OnProcessExitOrCrash;
            AppDomain.CurrentDomain.UnhandledException -= OnUnhandledException;
            SystemEvents.SessionEnding -= OnSessionEnding;
            SystemEvents.DisplaySettingsChanged -= OnDisplayOrPowerChanged;
            SystemEvents.PowerModeChanged -= OnPowerModeChanged;

            TaskbarController.RestoreAllTaskbarsSafe();

            if (_startMenuWindow != null) _startMenuWindow.CloseGracefully();
            if (_spotlightWindow != null) _spotlightWindow.CloseGracefully();
            if (_updateWindow != null) _updateWindow.Close();
            if (_appPickerWindow != null) _appPickerWindow.Close();
            if (_settingsWindow != null) _settingsWindow.Close();

            List<TopMenuBarWindow> existingBars = new List<TopMenuBarWindow>(_topBarWindows);
            foreach (TopMenuBarWindow bar in existingBars)
            {
                bar.UnregisterAppBar();
                bar.Close();
            }
            _topBarWindows.Clear();
            TopMenuBarWindow.UnregisterAllAppBarsSafe();

            List<MainWindow> existing = new List<MainWindow>(_dockWindows);
            foreach (MainWindow win in existing)
            {
                win.Close();
            }
            _dockWindows.Clear();

            if (_trayIcon != null)
            {
                _trayIcon.Visible = false;
                _trayIcon.Dispose();
            }
            base.OnExit(e);
        }
    }

    public static class Program
    {
        private static readonly IntPtr HWND_BROADCAST = new IntPtr(0xFFFF);

        [STAThread]
        public static void Main(string[] args)
        {
            bool afterUpdate = false;
            if (args != null)
            {
                for (int i = 0; i < args.Length; i++)
                {
                    if (string.Equals(args[i], "--after-update", StringComparison.OrdinalIgnoreCase))
                    {
                        afterUpdate = true;
                        break;
                    }
                }
            }

            bool createdNew = false;
            Mutex singleInstanceMutex = null;
            int maxAttempts = afterUpdate ? 28 : 1;
            for (int attempt = 0; attempt < maxAttempts; attempt++)
            {
                try
                {
                    singleInstanceMutex = new Mutex(true, AppMetadata.SingleInstanceMutexName, out createdNew);
                }
                catch
                {
                    createdNew = false;
                }
                if (createdNew) break;
                if (singleInstanceMutex != null)
                {
                    singleInstanceMutex.Dispose();
                    singleInstanceMutex = null;
                }
                if (attempt + 1 < maxAttempts)
                {
                    Thread.Sleep(150);
                }
            }

            if (!createdNew)
            {
                // Activeer het al draaiende MacDock-exemplaar zonder taakbalk of AppBar aan te raken
                try
                {
                    uint msg = RegisterWindowMessage(AppMetadata.ActivateMessageName);
                    if (msg != 0)
                    {
                        PostMessage(HWND_BROADCAST, msg, IntPtr.Zero, IntPtr.Zero);
                    }
                }
                catch { }
                return;
            }

            string relaunchExe = null;
            try
            {
                MacDockApp app = new MacDockApp();
                app.Run();
                relaunchExe = MacDockApp.PendingRelaunchExePath;
            }
            finally
            {
                TopMenuBarWindow.UnregisterAllAppBarsSafe();
                TaskbarController.RestoreAllTaskbarsSafe();
                if (singleInstanceMutex != null)
                {
                    try { singleInstanceMutex.ReleaseMutex(); } catch { }
                    singleInstanceMutex.Dispose();
                }
            }

            if (!string.IsNullOrWhiteSpace(relaunchExe) && File.Exists(relaunchExe))
            {
                try
                {
                    ProcessStartInfo psi = new ProcessStartInfo(relaunchExe, "--after-update");
                    psi.UseShellExecute = false;
                    psi.WorkingDirectory = Path.GetDirectoryName(relaunchExe);
                    Process.Start(psi);
                }
                catch { }
            }
        }

        [DllImport("user32.dll", CharSet = CharSet.Unicode)]
        private static extern uint RegisterWindowMessage(string lpString);

        [DllImport("user32.dll")]
        private static extern bool PostMessage(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);
    }
}
`,
    },
    {
      path: 'README-WINDOWS.md',
      language: 'markdown',
      summary: 'Stappenplan om MacDock op Windows 11 te installeren zonder SDK',
      content: `# MacDock voor Windows 11

## Direct installeren (geen SDK of downloads nodig!)
1. Pak **MacDock-Windows11.zip** uit naar een map op je pc (bijv. \`C:\\MacDock\`).
2. Dubbelklik op **\`Installeer-MacDock.bat\`**.
   - Gebruikt uitsluitend standaard ingebouwde Windows 11-onderdelen (geen .NET SDK, geen \`winget\`, geen administratorrechten).
   - Installeert **\`MacDock.exe\`** in \`%LocalAppData%\\MacDock\\\`, plaatst een snelkoppeling op je Bureaublad en in het Startmenu en start de Dock direct.

## Wat werkt direct in \`MacDock.exe\`
- Zwevende, afgeronde macOS-stijl Dock onderaan, links of rechts op je Windows 11-scherm.
- **Applicaties kiezen & toevoegen (\`+\`-icoon op de Dock)**: klik op het **\`+\`**-icoon aan het einde van de Dock (of via rechtermuisklik / systeemvak) om te zoeken in je geïnstalleerde Windows-apps uit het Startmenu of te bladeren naar elk \`.exe\`-, \`.lnk\`- of \`.appref-ms\`-bestand.
- **MacDock Instellingen-icoon op de Dock**: klik op het tandwiel-icoon rechts op de Dock om direct beeldschermkeuze (3+ monitoren), plaatsing, pictogramgrootte, transparantie, vergroting en donker/licht thema aan te passen.
- **Slepen vanuit Windows Verkenner**: sleep \`.exe\`, \`.lnk\` of \`.appref-ms\` direct op de Dock om vast te zetten (wordt niet automatisch uitgevoerd bij neerzetten).
- **Herschikken**: sleep vastgezette iconen binnen de Dock naar een andere positie.
- **Duplicaatdetectie**: herkent dezelfde app via genormaliseerd Windows-doelpad en argumenten.
- **Echte Windows-iconen & snelkoppelingen**: leest iconen uit Windows Shell en herleidt \`.lnk\` via \`IShellLinkW\`.
- **Actieve-app indicatoren**: herkent geopende vensters en haalt ze naar voren of start de app.
- **3+ monitoren & gemengde DPI (PerMonitorV2)**: kies via MacDock Instellingen of het systeemvak-icoon op welk beeldscherm de Dock staat (scherm 1, 2, 3, ...) of schakel **Op alle beeldschermen tonen** in.
- **Veiligheid**: laat \`explorer.exe\` en de Windows-taakbalk volledig intact. Via Instellingen of het systeemvak-icoon kun je de Dock altijd tonen of afsluiten.

## Configuratiebestand
Wordt atomisch opgeslagen met back-up in:
\`%LocalAppData%\\MacDock\\settings.json\`
`,
    },
    {
      path: 'MacDock.sln',
      language: 'xml',
      summary: 'Visual Studio / dotnet solution met Core, Windows en App projecten',
      content: crlf(`Microsoft Visual Studio Solution File, Format Version 12.00
# Visual Studio Version 17
VisualStudioVersion = 17.8.34330.188
MinimumVisualStudioVersion = 10.0.40219.1
Project("{FAE04EC0-301F-11D3-BF4B-00C04F79EFBC}") = "MacDock.Core", "src\\MacDock.Core\\MacDock.Core.csproj", "{11111111-1111-1111-1111-111111111111}"
EndProject
Project("{FAE04EC0-301F-11D3-BF4B-00C04F79EFBC}") = "MacDock.Windows", "src\\MacDock.Windows\\MacDock.Windows.csproj", "{22222222-2222-2222-2222-222222222222}"
EndProject
Project("{FAE04EC0-301F-11D3-BF4B-00C04F79EFBC}") = "MacDock.App", "src\\MacDock.App\\MacDock.App.csproj", "{33333333-3333-3333-3333-333333333333}"
EndProject
Global
	GlobalSection(SolutionConfigurationPlatforms) = preSolution
		Debug|Any CPU = Debug|Any CPU
		Release|Any CPU = Release|Any CPU
	EndGlobalSection
	GlobalSection(ProjectConfigurationPlatforms) = postSolution
		{11111111-1111-1111-1111-111111111111}.Debug|Any CPU.ActiveCfg = Debug|Any CPU
		{11111111-1111-1111-1111-111111111111}.Debug|Any CPU.Build.0 = Debug|Any CPU
		{11111111-1111-1111-1111-111111111111}.Release|Any CPU.ActiveCfg = Release|Any CPU
		{11111111-1111-1111-1111-111111111111}.Release|Any CPU.Build.0 = Release|Any CPU
		{22222222-2222-2222-2222-222222222222}.Debug|Any CPU.ActiveCfg = Debug|Any CPU
		{22222222-2222-2222-2222-222222222222}.Debug|Any CPU.Build.0 = Debug|Any CPU
		{22222222-2222-2222-2222-222222222222}.Release|Any CPU.ActiveCfg = Release|Any CPU
		{22222222-2222-2222-2222-222222222222}.Release|Any CPU.Build.0 = Release|Any CPU
		{33333333-3333-3333-3333-333333333333}.Debug|Any CPU.ActiveCfg = Debug|Any CPU
		{33333333-3333-3333-3333-333333333333}.Debug|Any CPU.Build.0 = Debug|Any CPU
		{33333333-3333-3333-3333-333333333333}.Release|Any CPU.ActiveCfg = Release|Any CPU
		{33333333-3333-3333-3333-333333333333}.Release|Any CPU.Build.0 = Release|Any CPU
	EndGlobalSection
EndGlobal
`),
    },
    {
      path: 'src/MacDock.Core/MacDock.Core.csproj',
      language: 'xml',
      summary: 'Platform-onafhankelijke kernlogica (.NET 8)',
      content: `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net8.0</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
  </PropertyGroup>
</Project>
`,
    },
    {
      path: 'src/MacDock.Core/Models/DockItem.cs',
      language: 'csharp',
      summary: 'Domeinmodel voor vastgezette apps en configuratie (Schema v1)',
      content: `namespace MacDock.Core.Models;

public enum DockItemKind
{
    Win32Exe,
    Shortcut,
    PackagedApp
}

public enum DockPlacement
{
    Bottom,
    Left,
    Right,
    Top
}

public sealed record DockItem
{
    public required Guid Id { get; init; }
    public required string DisplayName { get; set; }
    public required string TargetPath { get; set; }
    public string? SourcePath { get; set; }
    public string? Arguments { get; set; }
    public string? WorkingDirectory { get; set; }
    public DockItemKind Kind { get; set; } = DockItemKind.Win32Exe;
    public int Order { get; set; }
}

public sealed class DockSettings
{
    public int SchemaVersion { get; set; } = 1;
    public List<DockItem> PinnedItems { get; set; } = [];
    public DockPlacement Placement { get; set; } = DockPlacement.${settings.placement};
    public string MonitorDeviceName { get; set; } = "Primary";
    public bool ShowOnAllMonitors { get; set; } = ${settings.showOnAllMonitors ? 'true' : 'false'};
    public bool AutoHide { get; set; } = ${settings.autoHide ? 'true' : 'false'};
    public int AutoHideDurationMs { get; set; } = ${settings.autoHideDurationMs};
    public double IconSize { get; set; } = ${settings.iconSize};
    public bool Magnification { get; set; } = ${settings.magnification ? 'true' : 'false'};
    public double MagnificationBoost { get; set; } = ${settings.magnificationBoost.toFixed(2)};
    public double Opacity { get; set; } = ${settings.opacity.toFixed(2)};
    public bool DarkMode { get; set; } = ${settings.theme !== 'light' ? 'true' : 'false'};
    public bool ShowRunningIndicators { get; set; } = ${settings.showRunningIndicators ? 'true' : 'false'};
}
`,
    },
    {
      path: 'src/MacDock.Core/Services/DockItemIdentity.cs',
      language: 'csharp',
      summary: 'Pad-normalisatie en deterministische duplicaatdetectie',
      content: `namespace MacDock.Core.Services;

public static class DockItemIdentity
{
    private static readonly HashSet<string> SupportedExtensions =
        new(StringComparer.OrdinalIgnoreCase) { ".exe", ".lnk", ".appref-ms" };

    public static bool IsSupportedExtension(string path)
    {
        if (string.IsNullOrWhiteSpace(path)) return false;
        var ext = Path.GetExtension(path.Trim().Trim('"'));
        return !string.IsNullOrEmpty(ext) && SupportedExtensions.Contains(ext);
    }

    public static string NormalizePath(string rawPath)
    {
        if (string.IsNullOrWhiteSpace(rawPath))
            return string.Empty;

        var trimmed = rawPath.Trim().Trim('"');
        var expanded = Environment.ExpandEnvironmentVariables(trimmed);
        try
        {
            var full = Path.GetFullPath(expanded);
            return full.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar)
                       .ToLowerInvariant();
        }
        catch
        {
            return expanded.Replace('/', '\\\\').TrimEnd('\\\\').ToLowerInvariant();
        }
    }

    public static string ComputeCanonicalKey(string targetPath, string? arguments)
    {
        var normalizedPath = NormalizePath(targetPath);
        if (string.IsNullOrWhiteSpace(arguments))
            return normalizedPath;

        var normalizedArgs = string.Join(
            ' ',
            arguments.Trim().Split(' ', StringSplitOptions.RemoveEmptyEntries)
        ).ToLowerInvariant();

        return $"{normalizedPath}::{normalizedArgs}";
    }
}
`,
    },
    {
      path: 'src/MacDock.Core/Services/DockOrderService.cs',
      language: 'csharp',
      summary: 'Transactionele volgorde-operaties zonder corruptie bij annuleren',
      content: `using MacDock.Core.Models;

namespace MacDock.Core.Services;

public sealed class DockOrderService
{
    public List<DockItem> Move(IList<DockItem> items, int oldIndex, int newIndex)
    {
        if (items.Count <= 1 || oldIndex < 0 || oldIndex >= items.Count)
            return Normalize(items);

        var clamped = Math.Clamp(newIndex, 0, items.Count - 1);
        if (oldIndex == clamped)
            return Normalize(items);

        var list = items.ToList();
        var moved = list[oldIndex];
        list.RemoveAt(oldIndex);
        list.Insert(clamped, moved);
        return Normalize(list);
    }

    public List<DockItem> Remove(IList<DockItem> items, Guid id)
    {
        return Normalize(items.Where(i => i.Id != id));
    }

    public List<DockItem> Normalize(IEnumerable<DockItem> items)
    {
        return items.Select((item, idx) => item with { Order = idx }).ToList();
    }
}
`,
    },
    {
      path: 'src/MacDock.Core/Services/DockSettingsStore.cs',
      language: 'csharp',
      summary: 'Atomische JSON opslag met automatische back-up en corruptie-herstel',
      content: `using System.Text.Json;
using System.Text.Json.Serialization;
using MacDock.Core.Models;

namespace MacDock.Core.Services;

public sealed class DockSettingsStore
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        WriteIndented = true,
        Converters = { new JsonStringEnumConverter() }
    };

    private readonly string _directory;
    private readonly string _settingsPath;
    private readonly string _backupPath;

    public DockSettingsStore(string? baseDirectory = null)
    {
        _directory = baseDirectory ?? Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "MacDock");
        _settingsPath = Path.Combine(_directory, "settings.json");
        _backupPath = Path.Combine(_directory, "settings.backup.json");
    }

    public string SettingsPath => _settingsPath;

    public DockSettings LoadOrCreateDefault()
    {
        if (TryLoadFile(_settingsPath, out var loaded))
            return Sanitize(loaded);

        if (TryLoadFile(_backupPath, out var backup))
            return Sanitize(backup);

        var defaults = CreateDefaultSettings();
        Save(defaults);
        return defaults;
    }

    public void Save(DockSettings settings)
    {
        Directory.CreateDirectory(_directory);
        var sanitized = Sanitize(settings);
        var json = JsonSerializer.Serialize(sanitized, JsonOptions);

        var tempFile = Path.Combine(_directory, $"settings.{Guid.NewGuid():N}.tmp");
        File.WriteAllText(tempFile, json);

        if (File.Exists(_settingsPath))
        {
            File.Copy(_settingsPath, _backupPath, overwrite: true);
        }

        File.Move(tempFile, _settingsPath, overwrite: true);
    }

    private static bool TryLoadFile(string path, out DockSettings settings)
    {
        settings = default!;
        if (!File.Exists(path)) return false;

        try
        {
            var raw = File.ReadAllText(path);
            var parsed = JsonSerializer.Deserialize<DockSettings>(raw, JsonOptions);
            if (parsed is null) return false;
            settings = parsed;
            return true;
        }
        catch
        {
            return false;
        }
    }

    private static DockSettings Sanitize(DockSettings input)
    {
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var cleanItems = new List<DockItem>();

        foreach (var item in input.PinnedItems ?? [])
        {
            if (string.IsNullOrWhiteSpace(item.DisplayName) || string.IsNullOrWhiteSpace(item.TargetPath))
                continue;

            var key = DockItemIdentity.ComputeCanonicalKey(item.TargetPath, item.Arguments);
            if (!seen.Add(key)) continue;

            cleanItems.Add(item with { Order = cleanItems.Count });
        }

        input.SchemaVersion = 1;
        input.IconSize = Math.Clamp(input.IconSize, 40, 72);
        input.Opacity = Math.Clamp(input.Opacity, 0.40, 0.96);
        input.MagnificationBoost = Math.Clamp(input.MagnificationBoost, 0.0, 0.65);
        input.PinnedItems = cleanItems;
        return input;
    }

    public static DockSettings CreateDefaultSettings()
    {
        var candidates = new List<DockItem>
        {
${seededPinsCSharp}
        };

        // Voeg alleen programma's toe die ook echt op deze Windows 11 pc bestaan (of standaard Windows-tools)
        var existing = candidates
            .Where(item => File.Exists(Environment.ExpandEnvironmentVariables(item.TargetPath)))
            .ToList();

        if (existing.Count == 0)
        {
            existing =
            [
                new DockItem { Id = Guid.NewGuid(), DisplayName = "Verkenner", TargetPath = @"C:\\Windows\\explorer.exe", Kind = DockItemKind.Win32Exe, Order = 0 },
                new DockItem { Id = Guid.NewGuid(), DisplayName = "Kladblok", TargetPath = @"C:\\Windows\\System32\\notepad.exe", Kind = DockItemKind.Win32Exe, Order = 1 },
                new DockItem { Id = Guid.NewGuid(), DisplayName = "Rekenmachine", TargetPath = @"C:\\Windows\\System32\\calc.exe", Kind = DockItemKind.Win32Exe, Order = 2 }
            ];
        }

        return new DockSettings
        {
            SchemaVersion = 1,
            PinnedItems = existing.Select((item, i) => item with { Order = i }).ToList(),
            Placement = DockPlacement.${settings.placement},
            MonitorDeviceName = "Primary",
            ShowOnAllMonitors = ${settings.showOnAllMonitors ? 'true' : 'false'},
            AutoHide = ${settings.autoHide ? 'true' : 'false'},
            AutoHideDurationMs = ${settings.autoHideDurationMs},
            IconSize = ${settings.iconSize},
            Magnification = ${settings.magnification ? 'true' : 'false'},
            MagnificationBoost = ${settings.magnificationBoost.toFixed(2)},
            Opacity = ${settings.opacity.toFixed(2)},
            DarkMode = ${settings.theme !== 'light' ? 'true' : 'false'},
            ShowRunningIndicators = ${settings.showRunningIndicators ? 'true' : 'false'}
        };
    }
}
`,
    },
    {
      path: 'src/MacDock.Windows/MacDock.Windows.csproj',
      language: 'xml',
      summary: 'Windows 11 Shell, IShellLink, icon-extractie en vensterbeheer',
      content: `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net8.0-windows</TargetFramework>
    <UseWPF>true</UseWPF>
    <UseWindowsForms>true</UseWindowsForms>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
  </PropertyGroup>
  <ItemGroup>
    <ProjectReference Include="..\\MacDock.Core\\MacDock.Core.csproj" />
  </ItemGroup>
</Project>
`,
    },
    {
      path: 'src/MacDock.Windows/Shell/ShortcutResolver.cs',
      language: 'csharp',
      summary: 'Veilige .lnk resolutie via IShellLinkW zonder doelbestanden uit te voeren',
      content: `using System.IO;
using System.Runtime.InteropServices;
using System.Text;

namespace MacDock.Windows.Shell;

public sealed record ResolvedShortcut(
    string TargetPath,
    string? Arguments,
    string? WorkingDirectory
);

public sealed class ShortcutResolver
{
    public ResolvedShortcut? Resolve(string shortcutPath)
    {
        if (!File.Exists(shortcutPath))
            return null;

        var link = (IShellLinkW)new ShellLinkCoClass();
        try
        {
            var persistFile = (IPersistFile)link;
            persistFile.Load(shortcutPath, 0);

            var target = new StringBuilder(260);
            link.GetPath(target, target.Capacity, IntPtr.Zero, 0);

            var args = new StringBuilder(1024);
            link.GetArguments(args, args.Capacity);

            var workDir = new StringBuilder(260);
            link.GetWorkingDirectory(workDir, workDir.Capacity);

            var resolved = target.ToString();
            return string.IsNullOrWhiteSpace(resolved)
                ? null
                : new ResolvedShortcut(
                    resolved,
                    string.IsNullOrWhiteSpace(args.ToString()) ? null : args.ToString(),
                    string.IsNullOrWhiteSpace(workDir.ToString()) ? null : workDir.ToString()
                );
        }
        catch
        {
            return null;
        }
        finally
        {
            Marshal.FinalReleaseComObject(link);
        }
    }

    [ComImport, Guid("00021401-0000-0000-C000-000000000046")]
    private class ShellLinkCoClass { }

    [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown),
     Guid("000214F9-0000-0000-C000-000000000046")]
    private interface IShellLinkW
    {
        void GetPath([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszFile, int cchMaxPath, IntPtr pfd, uint fFlags);
        void GetIDList(out IntPtr ppidl);
        void SetIDList(IntPtr pidl);
        void GetDescription([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszName, int cchMaxName);
        void SetDescription([MarshalAs(UnmanagedType.LPWStr)] string pszName);
        void GetWorkingDirectory([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszDir, int cchMaxPath);
        void SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)] string pszDir);
        void GetArguments([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszArgs, int cchMaxPath);
        void SetArguments([MarshalAs(UnmanagedType.LPWStr)] string pszArgs);
        void GetHotkey(out short pwHotkey);
        void SetHotkey(short wHotkey);
        void GetShowCmd(out int piShowCmd);
        void SetShowCmd(int iShowCmd);
        void GetIconLocation([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder pszIconPath, int cchIconPath, out int piIcon);
    }

    [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown),
     Guid("0000010b-0000-0000-C000-000000000046")]
    private interface IPersistFile
    {
        void GetClassID(out Guid pClassID);
        void IsDirty();
        void Load([MarshalAs(UnmanagedType.LPWStr)] string pszFileName, uint dwMode);
    }
}
`,
    },
    {
      path: 'src/MacDock.Windows/Shell/IconExtractor.cs',
      language: 'csharp',
      summary: 'Extraheert echte Windows-pictogrammen uit .exe en .lnk met cache',
      content: `using System.Collections.Concurrent;
using System.IO;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using Drawing = System.Drawing;

namespace MacDock.Windows.Shell;

public sealed class IconExtractor
{
    private readonly ConcurrentDictionary<string, ImageSource?> _cache =
        new(StringComparer.OrdinalIgnoreCase);

    public ImageSource? GetIconForFile(string filePath)
    {
        if (string.IsNullOrWhiteSpace(filePath))
            return null;

        var expanded = Environment.ExpandEnvironmentVariables(filePath);
        return _cache.GetOrAdd(expanded, ExtractCore);
    }

    private static ImageSource? ExtractCore(string path)
    {
        if (!File.Exists(path))
            return null;

        try
        {
            using var icon = Drawing.Icon.ExtractAssociatedIcon(path);
            if (icon is null) return null;

            var source = Imaging.CreateBitmapSourceFromHIcon(
                icon.Handle,
                Int32Rect.Empty,
                BitmapSizeOptions.FromEmptyOptions());
            source.Freeze();
            return source;
        }
        catch
        {
            return null;
        }
    }
}
`,
    },
    {
      path: 'src/MacDock.Windows/Shell/ShellLauncher.cs',
      language: 'csharp',
      summary: 'Veilige app-starter via ProcessStartInfo zonder shell-concatenatie',
      content: `using System.Diagnostics;
using System.IO;
using MacDock.Core.Models;

namespace MacDock.Windows.Shell;

public sealed class ShellLauncher
{
    public bool TryLaunch(DockItem item, out string? error)
    {
        error = null;
        var launchTarget = !string.IsNullOrWhiteSpace(item.SourcePath) && File.Exists(item.SourcePath)
            ? item.SourcePath
            : Environment.ExpandEnvironmentVariables(item.TargetPath);

        if (!File.Exists(launchTarget) && !launchTarget.StartsWith("shell:", StringComparison.OrdinalIgnoreCase))
        {
            error = $"Bestand niet gevonden: {launchTarget}";
            return false;
        }

        try
        {
            var psi = new ProcessStartInfo
            {
                FileName = launchTarget,
                UseShellExecute = true
            };

            if (!string.IsNullOrWhiteSpace(item.Arguments) &&
                !launchTarget.EndsWith(".lnk", StringComparison.OrdinalIgnoreCase))
            {
                psi.Arguments = item.Arguments;
            }

            if (!string.IsNullOrWhiteSpace(item.WorkingDirectory) && Directory.Exists(item.WorkingDirectory))
            {
                psi.WorkingDirectory = item.WorkingDirectory;
            }

            Process.Start(psi);
            return true;
        }
        catch (Exception ex)
        {
            error = ex.Message;
            return false;
        }
    }
}
`,
    },
    {
      path: 'src/MacDock.Windows/Shell/RunningApplicationService.cs',
      language: 'csharp',
      summary: 'Detecteert draaiende Windows-vensters en activeert bestaande instanties',
      content: `using System.Diagnostics;
using System.Runtime.InteropServices;
using MacDock.Core.Services;

namespace MacDock.Windows.Shell;

public sealed class RunningApplicationService
{
    private const int SW_RESTORE = 9;

    public HashSet<string> GetRunningExecutablePaths()
    {
        var running = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        EnumWindows((hwnd, _) =>
        {
            if (!IsWindowVisible(hwnd)) return true;

            _ = GetWindowThreadProcessId(hwnd, out var pid);
            if (pid == 0) return true;

            try
            {
                using var proc = Process.GetProcessById((int)pid);
                var file = proc.MainModule?.FileName;
                if (!string.IsNullOrWhiteSpace(file))
                {
                    running.Add(DockItemIdentity.NormalizePath(file));
                }
            }
            catch
            {
                // Verhoogde of systeemprocessen veilig overslaan zonder adminrechten
            }

            return true;
        }, IntPtr.Zero);

        return running;
    }

    public bool TryActivateRunningWindow(string targetPath)
    {
        var normalizedTarget = DockItemIdentity.NormalizePath(targetPath);
        IntPtr foundHwnd = IntPtr.Zero;

        EnumWindows((hwnd, _) =>
        {
            if (!IsWindowVisible(hwnd)) return true;

            _ = GetWindowThreadProcessId(hwnd, out var pid);
            if (pid == 0) return true;

            try
            {
                using var proc = Process.GetProcessById((int)pid);
                var file = proc.MainModule?.FileName;
                if (!string.IsNullOrWhiteSpace(file) &&
                    DockItemIdentity.NormalizePath(file) == normalizedTarget)
                {
                    foundHwnd = hwnd;
                    return false;
                }
            }
            catch
            {
                // skip inaccessible process
            }

            return true;
        }, IntPtr.Zero);

        if (foundHwnd == IntPtr.Zero) return false;

        if (IsIconic(foundHwnd))
            ShowWindow(foundHwnd, SW_RESTORE);

        return SetForegroundWindow(foundHwnd);
    }

    private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    [DllImport("user32.dll")]
    private static extern bool EnumWindows(EnumWindowsProc lpEnumFunc, IntPtr lParam);

    [DllImport("user32.dll")]
    private static extern bool IsWindowVisible(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

    [DllImport("user32.dll")]
    private static extern bool IsIconic(IntPtr hWnd);

    [DllImport("user32.dll")]
    private static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr hWnd);
}
`,
    },
    {
      path: 'src/MacDock.Windows/Windowing/MonitorService.cs',
      language: 'csharp',
      summary: 'Multi-monitor (3+ schermen) & Per-Monitor DPI positieberekening met SetWindowPos',
      content: `using System.Runtime.InteropServices;
using MacDock.Core.Models;
using WinForms = System.Windows.Forms;

namespace MacDock.Windows.Windowing;

public sealed record MonitorDescriptor(
    string DeviceName,
    int Index,
    bool IsPrimary,
    int WorkLeftPx,
    int WorkTopPx,
    int WorkWidthPx,
    int WorkHeightPx,
    int DpiScalePercent
)
{
    public string DisplayLabel =>
        $"Beeldscherm {Index}{(IsPrimary ? " (Primair)" : "")} · {WorkWidthPx}x{WorkHeightPx} · {DpiScalePercent}%";
}

public sealed class MonitorService
{
    private const uint MONITOR_DEFAULTTONEAREST = 0x00000002;
    private const int MDT_EFFECTIVE_DPI = 0;
    private static readonly IntPtr HWND_TOPMOST = new(-1);
    private const uint SWP_NOSIZE = 0x0001;
    private const uint SWP_NOACTIVATE = 0x0010;

    public IReadOnlyList<MonitorDescriptor> GetMonitors()
    {
        var screens = WinForms.Screen.AllScreens
            .OrderBy(s => s.Bounds.Left)
            .ThenBy(s => s.Bounds.Top)
            .ToList();

        var result = new List<MonitorDescriptor>(screens.Count);
        for (int i = 0; i < screens.Count; i++)
        {
            var s = screens[i];
            int dpiPct = GetScreenDpiPercent(s);
            result.Add(new MonitorDescriptor(
                s.DeviceName,
                i + 1,
                s.Primary,
                s.WorkingArea.Left,
                s.WorkingArea.Top,
                s.WorkingArea.Width,
                s.WorkingArea.Height,
                dpiPct));
        }

        return result;
    }

    public MonitorDescriptor ResolveTargetMonitor(string? requestedDeviceName)
    {
        var monitors = GetMonitors();
        if (monitors.Count == 0)
        {
            return new MonitorDescriptor("Primary", 1, true, 0, 0, 1920, 1040, 100);
        }

        if (!string.IsNullOrWhiteSpace(requestedDeviceName) &&
            !requestedDeviceName.Equals("Primary", StringComparison.OrdinalIgnoreCase))
        {
            var match = monitors.FirstOrDefault(
                m => m.DeviceName.Equals(requestedDeviceName, StringComparison.OrdinalIgnoreCase));
            if (match is not null)
                return match;
        }

        return monitors.FirstOrDefault(m => m.IsPrimary) ?? monitors[0];
    }

    /// <summary>
    /// Plaatst het Dock-venster met fysieke pixels via SetWindowPos zodat negatieve X-coordinaten
    /// en gemengde DPI-schaling (bijv. 100% / 125% / 150% over 3 monitoren) exact uitlijnen.
    /// </summary>
    public void PositionWindowOnMonitor(IntPtr hwnd, MonitorDescriptor monitor, DockPlacement placement)
    {
        if (hwnd == IntPtr.Zero || !GetWindowRect(hwnd, out var rect))
            return;

        int winWidthPx = Math.Max(1, rect.Right - rect.Left);
        int winHeightPx = Math.Max(1, rect.Bottom - rect.Top);
        int marginPx = Math.Max(4, (int)Math.Round(6.0 * monitor.DpiScalePercent / 100.0));

        int targetX;
        int targetY;

        switch (placement)
        {
            case DockPlacement.Top:
                targetX = monitor.WorkLeftPx + (monitor.WorkWidthPx - winWidthPx) / 2;
                targetY = monitor.WorkTopPx + marginPx;
                break;
            case DockPlacement.Left:
                targetX = monitor.WorkLeftPx + marginPx;
                targetY = monitor.WorkTopPx + (monitor.WorkHeightPx - winHeightPx) / 2;
                break;
            case DockPlacement.Right:
                targetX = monitor.WorkLeftPx + monitor.WorkWidthPx - winWidthPx - marginPx;
                targetY = monitor.WorkTopPx + (monitor.WorkHeightPx - winHeightPx) / 2;
                break;
            default:
                targetX = monitor.WorkLeftPx + (monitor.WorkWidthPx - winWidthPx) / 2;
                targetY = monitor.WorkTopPx + monitor.WorkHeightPx - winHeightPx + marginPx;
                break;
        }

        SetWindowPos(hwnd, HWND_TOPMOST, targetX, targetY, 0, 0, SWP_NOSIZE | SWP_NOACTIVATE);
    }

    private static int GetScreenDpiPercent(WinForms.Screen screen)
    {
        try
        {
            var center = new POINT
            {
                X = screen.Bounds.Left + screen.Bounds.Width / 2,
                Y = screen.Bounds.Top + screen.Bounds.Height / 2
            };
            var hMonitor = MonitorFromPoint(center, MONITOR_DEFAULTTONEAREST);
            if (hMonitor != IntPtr.Zero && GetDpiForMonitor(hMonitor, MDT_EFFECTIVE_DPI, out uint dpiX, out _) == 0)
            {
                return (int)Math.Round(dpiX * 100.0 / 96.0);
            }
        }
        catch
        {
            // Fallback wanneer shcore.dll niet beschikbaar is
        }

        return 100;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct POINT { public int X; public int Y; }

    [StructLayout(LayoutKind.Sequential)]
    private struct RECT { public int Left; public int Top; public int Right; public int Bottom; }

    [DllImport("user32.dll")]
    private static extern IntPtr MonitorFromPoint(POINT pt, uint dwFlags);

    [DllImport("shcore.dll")]
    private static extern int GetDpiForMonitor(IntPtr hmonitor, int dpiType, out uint dpiX, out uint dpiY);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

    [DllImport("user32.dll", SetLastError = true)]
    private static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int x, int y, int cx, int cy, uint uFlags);
}
`,
    },
    {
      path: 'src/MacDock.App/app.manifest',
      language: 'xml',
      summary: 'PerMonitorV2 DPI-manifest voor haarscherpe weergave op gemengde monitoren',
      content: `<?xml version="1.0" encoding="utf-8"?>
<assembly manifestVersion="1.0" xmlns="urn:schemas-microsoft-com:asm.v1">
  <assemblyIdentity version="0.5.0.0" name="MacDock.app" />
  <trustInfo xmlns="urn:schemas-microsoft-com:asm.v2">
    <security>
      <requestedPrivileges xmlns="urn:schemas-microsoft-com:asm.v3">
        <requestedExecutionLevel level="asInvoker" uiAccess="false" />
      </requestedPrivileges>
    </security>
  </trustInfo>
  <application xmlns="urn:schemas-microsoft-com:asm.v3">
    <windowsSettings>
      <dpiAware xmlns="http://schemas.microsoft.com/SMI/2005/WindowsSettings">true/pm</dpiAware>
      <dpiAwareness xmlns="http://schemas.microsoft.com/SMI/2016/WindowsSettings">PerMonitorV2</dpiAwareness>
    </windowsSettings>
  </application>
</assembly>
`,
    },
    {
      path: 'src/MacDock.App/MacDock.App.csproj',
      language: 'xml',
      summary: 'Native Windows 11 Desktop executable (MacDock.exe met PerMonitorV2)',
      content: `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>WinExe</OutputType>
    <TargetFramework>net8.0-windows</TargetFramework>
    <UseWPF>true</UseWPF>
    <UseWindowsForms>true</UseWindowsForms>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
    <AssemblyName>MacDock</AssemblyName>
    <RootNamespace>MacDock.App</RootNamespace>
    <ApplicationManifest>app.manifest</ApplicationManifest>
    <EnableWindowsTargeting>true</EnableWindowsTargeting>
  </PropertyGroup>
  <ItemGroup>
    <ProjectReference Include="..\\MacDock.Core\\MacDock.Core.csproj" />
    <ProjectReference Include="..\\MacDock.Windows\\MacDock.Windows.csproj" />
  </ItemGroup>
</Project>
`,
    },
    {
      path: 'src/MacDock.App/App.xaml',
      language: 'xaml',
      summary: 'WPF applicatiedefinitie met expliciet afsluiten voor multi-monitor vensters',
      content: `<Application x:Class="MacDock.App.App"
             xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
             xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
             ShutdownMode="OnExplicitShutdown">
</Application>
`,
    },
    {
      path: 'src/MacDock.App/App.xaml.cs',
      language: 'csharp',
      summary: 'Multi-monitor Dock-coördinator, slaapstand-herstel en systeemvak-schermkeuze',
      content: `using System.Threading;
using System.Windows;
using MacDock.Core.Models;
using MacDock.Core.Services;
using MacDock.Windows.Windowing;
using Microsoft.Win32;
using WinForms = System.Windows.Forms;
using Drawing = System.Drawing;

namespace MacDock.App;

public partial class App : System.Windows.Application
{
    private Mutex? _singleInstanceMutex;
    private WinForms.NotifyIcon? _trayIcon;
    private readonly DockSettingsStore _store = new();
    private readonly MonitorService _monitorService = new();
    private readonly List<MainWindow> _dockWindows = [];
    private DockSettings _settings = new();

    protected override void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);

        _singleInstanceMutex = new Mutex(true, "MacDock_SingleInstance_Mutex", out bool createdNew);
        if (!createdNew)
        {
            Shutdown();
            return;
        }

        _settings = _store.LoadOrCreateDefault();
        SetupTrayIcon();
        SyncDockWindows();

        SystemEvents.DisplaySettingsChanged += OnDisplayOrPowerChanged;
        SystemEvents.PowerModeChanged += OnPowerModeChanged;
    }

    private void OnDisplayOrPowerChanged(object? sender, EventArgs e)
    {
        Dispatcher.Invoke(() =>
        {
            RebuildTrayMenu();
            SyncDockWindows();
        });
    }

    private void OnPowerModeChanged(object? sender, PowerModeChangedEventArgs e)
    {
        if (e.Mode == PowerModes.Resume)
        {
            OnDisplayOrPowerChanged(sender, e);
        }
    }

    public void OnSettingsMutatedByWindow(DockSettings updated)
    {
        _settings = updated;
        _store.Save(_settings);

        foreach (var win in _dockWindows)
        {
            win.ApplyExternalSettings(_settings);
        }
        RebuildTrayMenu();
    }

    private void SyncDockWindows()
    {
        foreach (var old in _dockWindows.ToList())
        {
            old.Close();
        }
        _dockWindows.Clear();

        var targets = _settings.ShowOnAllMonitors
            ? _monitorService.GetMonitors().ToList()
            : [_monitorService.ResolveTargetMonitor(_settings.MonitorDeviceName)];

        foreach (var monitor in targets)
        {
            var win = new MainWindow(_settings, monitor.DeviceName, _monitorService, OnSettingsMutatedByWindow);
            _dockWindows.Add(win);
            win.Show();
        }
    }

    private void SetupTrayIcon()
    {
        _trayIcon = new WinForms.NotifyIcon
        {
            Icon = Drawing.SystemIcons.Application,
            Text = "MacDock voor Windows 11",
            Visible = true
        };
        _trayIcon.DoubleClick += (_, _) =>
        {
            foreach (var win in _dockWindows) win.BringToFrontAndPosition();
        };
        RebuildTrayMenu();
    }

    private void RebuildTrayMenu()
    {
        if (_trayIcon is null) return;

        var menu = new WinForms.ContextMenuStrip();
        menu.Items.Add("MacDock tonen", null, (_, _) =>
        {
            foreach (var win in _dockWindows) win.BringToFrontAndPosition();
        });

        var monitorsMenu = new WinForms.ToolStripMenuItem("Beeldscherm (3+ monitoren)");
        var allItem = new WinForms.ToolStripMenuItem("Op alle beeldschermen tonen")
        {
            Checked = _settings.ShowOnAllMonitors
        };
        allItem.Click += (_, _) =>
        {
            _settings.ShowOnAllMonitors = !_settings.ShowOnAllMonitors;
            _store.Save(_settings);
            SyncDockWindows();
            RebuildTrayMenu();
        };
        monitorsMenu.DropDownItems.Add(allItem);
        monitorsMenu.DropDownItems.Add(new WinForms.ToolStripSeparator());

        foreach (var mon in _monitorService.GetMonitors())
        {
            var captured = mon;
            var item = new WinForms.ToolStripMenuItem(captured.DisplayLabel)
            {
                Checked = !_settings.ShowOnAllMonitors &&
                          _monitorService.ResolveTargetMonitor(_settings.MonitorDeviceName).DeviceName
                              .Equals(captured.DeviceName, StringComparison.OrdinalIgnoreCase)
            };
            item.Click += (_, _) =>
            {
                _settings.ShowOnAllMonitors = false;
                _settings.MonitorDeviceName = captured.DeviceName;
                _store.Save(_settings);
                SyncDockWindows();
                RebuildTrayMenu();
            };
            monitorsMenu.DropDownItems.Add(item);
        }
        menu.Items.Add(monitorsMenu);

        menu.Items.Add(new WinForms.ToolStripSeparator());
        menu.Items.Add("Plaatsing: Onderkant", null, (_, _) => UpdatePlacement(DockPlacement.Bottom));
        menu.Items.Add("Plaatsing: Bovenkant", null, (_, _) => UpdatePlacement(DockPlacement.Top));
        menu.Items.Add("Plaatsing: Links", null, (_, _) => UpdatePlacement(DockPlacement.Left));
        menu.Items.Add("Plaatsing: Rechts", null, (_, _) => UpdatePlacement(DockPlacement.Right));
        menu.Items.Add("Donker / Licht thema wisselen", null, (_, _) =>
        {
            _settings.DarkMode = !_settings.DarkMode;
            OnSettingsMutatedByWindow(_settings);
        });
        menu.Items.Add(new WinForms.ToolStripSeparator());
        menu.Items.Add("MacDock afsluiten", null, (_, _) => Shutdown());

        _trayIcon.ContextMenuStrip = menu;
    }

    private void UpdatePlacement(DockPlacement placement)
    {
        _settings.Placement = placement;
        OnSettingsMutatedByWindow(_settings);
    }

    protected override void OnExit(ExitEventArgs e)
    {
        SystemEvents.DisplaySettingsChanged -= OnDisplayOrPowerChanged;
        SystemEvents.PowerModeChanged -= OnPowerModeChanged;

        foreach (var win in _dockWindows.ToList())
        {
            win.Close();
        }
        _dockWindows.Clear();

        if (_trayIcon is not null)
        {
            _trayIcon.Visible = false;
            _trayIcon.Dispose();
        }
        _singleInstanceMutex?.ReleaseMutex();
        _singleInstanceMutex?.Dispose();
        base.OnExit(e);
    }
}
`,
    },
    {
      path: 'src/MacDock.App/MainWindow.xaml',
      language: 'xaml',
      summary: 'Zwevende transparante macOS-Dock voor Windows 11 met Drag & Drop',
      content: `<Window x:Class="MacDock.App.MainWindow"
        xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        Title="MacDock"
        WindowStyle="None"
        AllowsTransparency="True"
        Background="Transparent"
        Topmost="True"
        ShowInTaskbar="False"
        ResizeMode="NoResize"
        SizeToContent="WidthAndHeight"
        AllowDrop="True"
        DragOver="OnDockDragOver"
        Drop="OnDockDrop">

    <Grid Margin="14,22,14,14">
        <Border x:Name="DockSurface"
                CornerRadius="22"
                Padding="12,10"
                BorderThickness="1"
                MouseMove="OnDockMouseMove"
                MouseLeave="OnDockMouseLeave">
            <Border.Effect>
                <DropShadowEffect BlurRadius="28" ShadowDepth="8" Opacity="0.42" Color="#000000" />
            </Border.Effect>
            <StackPanel x:Name="DockItemsPanel"
                        Orientation="Horizontal"
                        VerticalAlignment="Center"
                        HorizontalAlignment="Center" />
        </Border>
    </Grid>
</Window>
`,
    },
    {
      path: 'src/MacDock.App/MainWindow.xaml.cs',
      language: 'csharp',
      summary: 'Volledige Dock-interactie met PerMonitorV2 plaatsing, Explorer drop en herschikken',
      content: `using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Threading;
using MacDock.Core.Models;
using MacDock.Core.Services;
using MacDock.Windows.Shell;
using MacDock.Windows.Windowing;

namespace MacDock.App;

public partial class MainWindow : Window
{
    private const string InternalDragFormat = "MacDock.InternalItemId";

    private readonly DockOrderService _orderService = new();
    private readonly ShortcutResolver _shortcutResolver = new();
    private readonly IconExtractor _iconExtractor = new();
    private readonly ShellLauncher _launcher = new();
    private readonly RunningApplicationService _runningService = new();
    private readonly MonitorService _monitorService;
    private readonly string _targetMonitorDeviceName;
    private readonly Action<DockSettings> _notifySettingsChanged;

    private DockSettings _settings;
    private HashSet<string> _runningPaths = new(StringComparer.OrdinalIgnoreCase);
    private readonly DispatcherTimer _runningPollTimer;

    private readonly List<FrameworkElement> _renderedButtons = [];
    private System.Windows.Point? _dragStartPoint;
    private Guid? _draggingItemId;

    public MainWindow(
        DockSettings settings,
        string targetMonitorDeviceName,
        MonitorService monitorService,
        Action<DockSettings> notifySettingsChanged)
    {
        InitializeComponent();
        _settings = settings;
        _targetMonitorDeviceName = targetMonitorDeviceName;
        _monitorService = monitorService;
        _notifySettingsChanged = notifySettingsChanged;

        _runningPollTimer = new DispatcherTimer
        {
            Interval = TimeSpan.FromSeconds(2.5)
        };
        _runningPollTimer.Tick += (_, _) => RefreshRunningIndicators();

        Loaded += (_, _) =>
        {
            ApplyThemeAndOrientation();
            RebuildDockItems();
            RefreshRunningIndicators();
            _runningPollTimer.Start();
            PositionOnScreen();
        };

        Closed += (_, _) => _runningPollTimer.Stop();
        SizeChanged += (_, _) => PositionOnScreen();
    }

    protected override void OnDpiChanged(DpiScale oldDpi, DpiScale newDpi)
    {
        base.OnDpiChanged(oldDpi, newDpi);
        Dispatcher.BeginInvoke(new Action(PositionOnScreen), DispatcherPriority.Render);
    }

    public void ApplyExternalSettings(DockSettings updated)
    {
        _settings = updated;
        ApplyThemeAndOrientation();
        RebuildDockItems();
        PositionOnScreen();
    }

    public void BringToFrontAndPosition()
    {
        Show();
        PositionOnScreen();
        Activate();
    }

    private void ApplyThemeAndOrientation()
    {
        DockItemsPanel.Orientation = (_settings.Placement == DockPlacement.Bottom || _settings.Placement == DockPlacement.Top)
            ? System.Windows.Controls.Orientation.Horizontal
            : System.Windows.Controls.Orientation.Vertical;

        byte alpha = (byte)Math.Clamp((int)(_settings.Opacity * 255), 110, 245);
        DockSurface.Background = _settings.DarkMode
            ? new SolidColorBrush(System.Windows.Media.Color.FromArgb(alpha, 15, 23, 42))
            : new SolidColorBrush(System.Windows.Media.Color.FromArgb(alpha, 248, 250, 252));

        DockSurface.BorderBrush = _settings.DarkMode
            ? new SolidColorBrush(System.Windows.Media.Color.FromArgb(55, 255, 255, 255))
            : new SolidColorBrush(System.Windows.Media.Color.FromArgb(90, 15, 23, 42));
    }

    private void PositionOnScreen()
    {
        var hwnd = new WindowInteropHelper(this).Handle;
        if (hwnd == IntPtr.Zero) return;

        var monitor = _monitorService.ResolveTargetMonitor(_targetMonitorDeviceName);
        _monitorService.PositionWindowOnMonitor(hwnd, monitor, _settings.Placement);
    }

    private void RefreshRunningIndicators()
    {
        if (!_settings.ShowRunningIndicators) return;
        var next = _runningService.GetRunningExecutablePaths();
        if (!next.SetEquals(_runningPaths))
        {
            _runningPaths = next;
            RebuildDockItems();
        }
    }

    private void RebuildDockItems()
    {
        DockItemsPanel.Children.Clear();
        _renderedButtons.Clear();

        for (int i = 0; i < _settings.PinnedItems.Count; i++)
        {
            var item = _settings.PinnedItems[i];
            int capturedIndex = i;
            var isRunning = _runningPaths.Contains(DockItemIdentity.NormalizePath(item.TargetPath));

            var container = new StackPanel
            {
                Orientation = System.Windows.Controls.Orientation.Vertical,
                Margin = new Thickness(4, 0, 4, 0),
                HorizontalAlignment = System.Windows.HorizontalAlignment.Center
            };

            var iconSource = _iconExtractor.GetIconForFile(item.TargetPath)
                             ?? (item.SourcePath is not null ? _iconExtractor.GetIconForFile(item.SourcePath) : null);

            UIElement iconVisual = iconSource is not null
                ? new System.Windows.Controls.Image
                {
                    Source = iconSource,
                    Width = _settings.IconSize,
                    Height = _settings.IconSize,
                    Stretch = Stretch.Uniform
                }
                : new Border
                {
                    Width = _settings.IconSize,
                    Height = _settings.IconSize,
                    CornerRadius = new CornerRadius(12),
                    Background = new SolidColorBrush(System.Windows.Media.Color.FromRgb(14, 165, 233)),
                    Child = new TextBlock
                    {
                        Text = item.DisplayName[..Math.Min(2, item.DisplayName.Length)].ToUpperInvariant(),
                        Foreground = System.Windows.Media.Brushes.White,
                        FontWeight = FontWeights.SemiBold,
                        HorizontalAlignment = System.Windows.HorizontalAlignment.Center,
                        VerticalAlignment = VerticalAlignment.Center
                    }
                };

            var btn = new System.Windows.Controls.Button
            {
                Content = iconVisual,
                Width = _settings.IconSize,
                Height = _settings.IconSize,
                Padding = new Thickness(0),
                Background = System.Windows.Media.Brushes.Transparent,
                BorderThickness = new Thickness(0),
                Cursor = System.Windows.Input.Cursors.Hand,
                ToolTip = item.DisplayName,
                Tag = item,
                RenderTransformOrigin = new System.Windows.Point(0.5, 0.85),
                RenderTransform = new ScaleTransform(1, 1),
                ContextMenu = BuildItemContextMenu(item, capturedIndex)
            };

            btn.PreviewMouseLeftButtonDown += (_, e) =>
            {
                _dragStartPoint = e.GetPosition(this);
                _draggingItemId = item.Id;
            };

            btn.PreviewMouseMove += (_, e) =>
            {
                if (e.LeftButton != MouseButtonState.Pressed || _dragStartPoint is null || _draggingItemId != item.Id)
                    return;

                var diff = e.GetPosition(this) - _dragStartPoint.Value;
                if (Math.Abs(diff.X) > 10 || Math.Abs(diff.Y) > 10)
                {
                    var data = new System.Windows.DataObject(InternalDragFormat, item.Id.ToString());
                    DragDrop.DoDragDrop(btn, data, System.Windows.DragDropEffects.Move);
                    _dragStartPoint = null;
                    _draggingItemId = null;
                }
            };

            btn.Click += (_, _) => ActivateOrLaunch(item);

            var dot = new System.Windows.Shapes.Ellipse
            {
                Width = 5,
                Height = 5,
                Margin = new Thickness(0, 4, 0, 0),
                HorizontalAlignment = System.Windows.HorizontalAlignment.Center,
                Fill = _settings.DarkMode ? System.Windows.Media.Brushes.White : System.Windows.Media.Brushes.Black,
                Opacity = (_settings.ShowRunningIndicators && isRunning) ? 0.9 : 0.0
            };

            container.Children.Add(btn);
            container.Children.Add(dot);
            DockItemsPanel.Children.Add(container);
            _renderedButtons.Add(btn);
        }
    }

    private ContextMenu BuildItemContextMenu(DockItem item, int index)
    {
        var menu = new ContextMenu();

        var openItem = new MenuItem { Header = "Openen" };
        openItem.Click += (_, _) => ActivateOrLaunch(item);
        menu.Items.Add(openItem);

        menu.Items.Add(new Separator());

        var movePrev = new MenuItem { Header = "Naar links verplaatsen", IsEnabled = index > 0 };
        movePrev.Click += (_, _) =>
        {
            _settings.PinnedItems = _orderService.Move(_settings.PinnedItems, index, index - 1);
            _notifySettingsChanged(_settings);
        };
        menu.Items.Add(movePrev);

        var moveNext = new MenuItem { Header = "Naar rechts verplaatsen", IsEnabled = index < _settings.PinnedItems.Count - 1 };
        moveNext.Click += (_, _) =>
        {
            _settings.PinnedItems = _orderService.Move(_settings.PinnedItems, index, index + 1);
            _notifySettingsChanged(_settings);
        };
        menu.Items.Add(moveNext);

        menu.Items.Add(new Separator());

        var removeItem = new MenuItem { Header = "Verwijderen uit Dock" };
        removeItem.Click += (_, _) =>
        {
            _settings.PinnedItems = _orderService.Remove(_settings.PinnedItems, item.Id);
            _notifySettingsChanged(_settings);
        };
        menu.Items.Add(removeItem);

        var exitItem = new MenuItem { Header = "MacDock afsluiten" };
        exitItem.Click += (_, _) => System.Windows.Application.Current.Shutdown();
        menu.Items.Add(exitItem);

        return menu;
    }

    private void ActivateOrLaunch(DockItem item)
    {
        if (_runningService.TryActivateRunningWindow(item.TargetPath))
            return;

        if (!_launcher.TryLaunch(item, out var error) && !string.IsNullOrEmpty(error))
        {
            System.Windows.MessageBox.Show(error, "MacDock", MessageBoxButton.OK, MessageBoxImage.Warning);
        }

        RefreshRunningIndicators();
    }

    private void OnDockMouseMove(object sender, System.Windows.Input.MouseEventArgs e)
    {
        if (!_settings.Magnification || _settings.MagnificationBoost <= 0) return;

        bool isVertical = (_settings.Placement == DockPlacement.Left || _settings.Placement == DockPlacement.Right);
        var pos = e.GetPosition(DockSurface);
        double cursorAxis = isVertical ? pos.Y : pos.X;
        double radius = _settings.IconSize * 2.6;

        foreach (var btn in _renderedButtons)
        {
            var pt = btn.TranslatePoint(new System.Windows.Point(btn.ActualWidth / 2, btn.ActualHeight / 2), DockSurface);
            double dist = Math.Abs(cursorAxis - (isVertical ? pt.Y : pt.X));
            double scale = 1.0;

            if (dist < radius)
            {
                double factor = 0.5 * (1.0 + Math.Cos(Math.PI * (dist / radius)));
                scale = 1.0 + _settings.MagnificationBoost * factor;
            }

            if (btn.RenderTransform is ScaleTransform st)
            {
                st.ScaleX = scale;
                st.ScaleY = scale;
            }
        }
    }

    private void OnDockMouseLeave(object sender, System.Windows.Input.MouseEventArgs e)
    {
        foreach (var btn in _renderedButtons)
        {
            if (btn.RenderTransform is ScaleTransform st)
            {
                st.ScaleX = 1.0;
                st.ScaleY = 1.0;
            }
        }
    }

    private void OnDockDragOver(object sender, System.Windows.DragEventArgs e)
    {
        if (e.Data.GetDataPresent(InternalDragFormat))
        {
            e.Effects = System.Windows.DragDropEffects.Move;
            e.Handled = true;
            return;
        }

        if (e.Data.GetDataPresent(System.Windows.DataFormats.FileDrop))
        {
            e.Effects = System.Windows.DragDropEffects.Copy;
            e.Handled = true;
            return;
        }

        e.Effects = System.Windows.DragDropEffects.None;
        e.Handled = true;
    }

    private void OnDockDrop(object sender, System.Windows.DragEventArgs e)
    {
        int dropIndex = ComputeDropIndex(e.GetPosition(DockSurface));

        if (e.Data.GetDataPresent(InternalDragFormat))
        {
            var idStr = e.Data.GetData(InternalDragFormat) as string;
            if (Guid.TryParse(idStr, out var draggedId))
            {
                int oldIndex = _settings.PinnedItems.FindIndex(i => i.Id == draggedId);
                if (oldIndex >= 0)
                {
                    int target = dropIndex > oldIndex ? dropIndex - 1 : dropIndex;
                    _settings.PinnedItems = _orderService.Move(_settings.PinnedItems, oldIndex, target);
                    _notifySettingsChanged(_settings);
                }
            }
            return;
        }

        if (!e.Data.GetDataPresent(System.Windows.DataFormats.FileDrop))
            return;

        var droppedFiles = e.Data.GetData(System.Windows.DataFormats.FileDrop) as string[];
        if (droppedFiles is null || droppedFiles.Length == 0)
            return;

        var existingKeys = _settings.PinnedItems
            .Select(i => DockItemIdentity.ComputeCanonicalKey(i.TargetPath, i.Arguments))
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        var added = new List<DockItem>();

        foreach (var filePath in droppedFiles)
        {
            if (Directory.Exists(filePath) || !DockItemIdentity.IsSupportedExtension(filePath))
                continue;

            string targetPath = filePath;
            string? args = null;
            string? workDir = System.IO.Path.GetDirectoryName(filePath);
            var kind = DockItemKind.Win32Exe;

            if (filePath.EndsWith(".lnk", StringComparison.OrdinalIgnoreCase))
            {
                kind = DockItemKind.Shortcut;
                var resolved = _shortcutResolver.Resolve(filePath);
                if (resolved is not null)
                {
                    targetPath = resolved.TargetPath;
                    args = resolved.Arguments;
                    workDir = resolved.WorkingDirectory ?? workDir;
                }
            }
            else if (filePath.EndsWith(".appref-ms", StringComparison.OrdinalIgnoreCase))
            {
                kind = DockItemKind.PackagedApp;
            }

            var key = DockItemIdentity.ComputeCanonicalKey(targetPath, args);
            if (!existingKeys.Add(key))
                continue;

            added.Add(new DockItem
            {
                Id = Guid.NewGuid(),
                DisplayName = System.IO.Path.GetFileNameWithoutExtension(filePath),
                TargetPath = targetPath,
                SourcePath = filePath,
                Arguments = args,
                WorkingDirectory = workDir,
                Kind = kind,
                Order = 0
            });
        }

        if (added.Count > 0)
        {
            int clamped = Math.Clamp(dropIndex, 0, _settings.PinnedItems.Count);
            _settings.PinnedItems.InsertRange(clamped, added);
            _settings.PinnedItems = _orderService.Normalize(_settings.PinnedItems);
            _notifySettingsChanged(_settings);
        }
    }

    private int ComputeDropIndex(System.Windows.Point dropPos)
    {
        bool isVertical = (_settings.Placement == DockPlacement.Left || _settings.Placement == DockPlacement.Right);
        double coord = isVertical ? dropPos.Y : dropPos.X;

        for (int i = 0; i < _renderedButtons.Count; i++)
        {
            var btn = _renderedButtons[i];
            var center = btn.TranslatePoint(new System.Windows.Point(btn.ActualWidth / 2, btn.ActualHeight / 2), DockSurface);
            if (coord < (isVertical ? center.Y : center.X))
                return i;
        }
        return _renderedButtons.Count;
    }
}
`,
    },
    {
      path: '.github/workflows/build-windows.yml',
      language: 'yaml',
      summary: 'GitHub Actions workflow die bij elke push automatisch MacDock.exe bouwt als Artifact en latest Release',
      content: `name: Build MacDock C# (Windows 11)

on:
  push:
    branches: [ main, master ]
    tags: [ 'v*' ]
  pull_request:
    branches: [ main, master ]
  workflow_dispatch:

permissions:
  contents: write

concurrency:
  group: macdock-csharp-\${{ github.ref }}
  cancel-in-progress: true

jobs:
  build-csharp:
    name: Build C# MacDock.exe (Windows 11)
    runs-on: windows-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4
        with:
          fetch-depth: 0

      - name: Compile MacDock.exe (.NET Framework 4.8 csc.exe)
        shell: pwsh
        run: |
          $fw = Join-Path $env:WINDIR "Microsoft.NET\\Framework64\\v4.0.30319"
          $csc = Join-Path $fw "csc.exe"
          New-Item -ItemType Directory -Force -Path dist/zip-stage | Out-Null

          & $csc \`
            /nologo \`
            /optimize+ \`
            /target:winexe \`
            /platform:x64 \`
            /codepage:65001 \`
            /win32manifest:"src\\MacDock.App\\app.manifest" \`
            /out:"dist\\MacDock.exe" \`
            /r:"$fw\\System.dll" \`
            /r:"$fw\\System.Core.dll" \`
            /r:"$fw\\System.Xml.dll" \`
            /r:"$fw\\System.Drawing.dll" \`
            /r:"$fw\\System.Windows.Forms.dll" \`
            /r:"$fw\\System.Xaml.dll" \`
            /r:"$fw\\System.Runtime.Serialization.dll" \`
            /r:"$fw\\WPF\\WindowsBase.dll" \`
            /r:"$fw\\WPF\\PresentationCore.dll" \`
            /r:"$fw\\WPF\\PresentationFramework.dll" \`
            "installer\\MacDockNative.cs"

          if ($LASTEXITCODE -ne 0) {
            throw "C# compilatie mislukt met exit code $LASTEXITCODE"
          }

          Copy-Item "dist\\MacDock.exe" "dist\\zip-stage\\MacDock.exe"
          Copy-Item "Herstel-Windows-Taakbalk.bat" "dist\\zip-stage\\Herstel-Windows-Taakbalk.bat"
          if (Test-Path "README.md") {
            Copy-Item "README.md" "dist\\zip-stage\\README.md"
          }
          Compress-Archive -Path "dist\\zip-stage\\*" -DestinationPath "dist\\MacDock-CSharp-Windows11.zip" -Force

      - name: Upload C# Windows .exe Artifact
        uses: actions/upload-artifact@v4
        with:
          name: MacDock-CSharp-Windows11
          path: |
            dist/MacDock.exe
            dist/MacDock-CSharp-Windows11.zip

      - name: Prepare release tag
        if: github.event_name != 'pull_request'
        id: meta
        shell: bash
        run: |
          SHORT_SHA="\${GITHUB_SHA::7}"
          if [[ "\${GITHUB_REF}" == refs/tags/v* ]]; then
            TAG="\${GITHUB_REF_NAME}"
            TITLE="MacDock voor Windows 11 (\${TAG})"
          else
            TAG="latest"
            TITLE="MacDock voor Windows 11 — Nieuwste build (\${SHORT_SHA})"
            git config user.name "github-actions[bot]"
            git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
            git tag -f latest "\${GITHUB_SHA}"
            git push -f origin refs/tags/latest
          fi
          echo "tag=\${TAG}" >> "\${GITHUB_OUTPUT}"
          echo "title=\${TITLE}" >> "\${GITHUB_OUTPUT}"

      - name: Publish GitHub Release (latest / tag)
        if: github.event_name != 'pull_request'
        uses: softprops/action-gh-release@v2
        with:
          tag_name: \${{ steps.meta.outputs.tag }}
          name: \${{ steps.meta.outputs.title }}
          make_latest: true
          files: |
            dist/MacDock.exe
            dist/MacDock-CSharp-Windows11.zip
`,
    },
    {
      path: 'default-settings.json',
      language: 'json',
      summary: 'Jouw huidige MacDock configuratie uit de voorvertoning',
      content: settingsJson,
    },
  ];
}
