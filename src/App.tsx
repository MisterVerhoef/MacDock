import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import type {
  DesktopWindowInstance,
  DesktopWindowKind,
  DockItem,
  DockSettings,
  DropCandidate,
  ExplorerEntry,
  ToastNotice,
} from './core/types';
import {
  applyExternalDropBatch,
  computeCanonicalIdentity,
  moveDockItemByStep,
  parseAndRecoverSettings,
  removeDockItem,
  reorderDockItems,
  serializeSettingsJson,
} from './core/dockEngine';
import { DEFAULT_SETTINGS, EXPLORER_ENTRIES, WALLPAPERS } from './data/seedData';
import { TopMenuBar } from './components/TopMenuBar';
import { EXPLORER_DRAG_MIME, FloatingDock } from './components/FloatingDock';
import { DockContextMenu, type ContextMenuState } from './components/DockContextMenu';
import { DesktopWindow } from './components/DesktopWindow';
import { ExplorerWindow } from './components/ExplorerWindow';
import { SettingsWindow } from './components/SettingsWindow';
import { WinUICodeWindow } from './components/WinUICodeWindow';
import {
  CalculatorAppView,
  GenericAppView,
  ItemPropertiesDialog,
  NotesAppView,
  TerminalAppView,
} from './components/MiniAppWindows';
import { WindowsTaskbar } from './components/WindowsTaskbar';
import { AppIcon } from './components/AppIcons';

const STORAGE_KEY = 'macdock.settings.v1';
const BACKUP_KEY = 'macdock.settings.backup.v1';

function loadInitialSettings(): { settings: DockSettings; recoveredWarnings: string[] } {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { settings: DEFAULT_SETTINGS, recoveredWarnings: [] };
    }
    const report = parseAndRecoverSettings(raw, DEFAULT_SETTINGS);
    return { settings: report.settings, recoveredWarnings: report.warnings };
  } catch {
    return { settings: DEFAULT_SETTINGS, recoveredWarnings: [] };
  }
}

function resolveWindowKind(item: { iconId: DockItem['iconId']; targetPath: string }): DesktopWindowKind {
  if (item.iconId === 'explorer') return 'explorer';
  if (item.iconId === 'settings') return 'settings';
  if (item.iconId === 'winui') return 'winui-code';
  if (item.iconId === 'terminal') return 'terminal';
  if (item.iconId === 'notes') return 'notes';
  if (item.iconId === 'calculator') return 'calculator';
  return 'app-generic';
}

function getDefaultWindowBounds(kind: DesktopWindowKind, offsetIndex: number) {
  const cascade = (offsetIndex % 5) * 28;
  if (kind === 'explorer') {
    return { x: 180 + cascade, y: 64 + cascade, width: 780, height: 470 };
  }
  if (kind === 'settings') {
    return { x: 180 + cascade, y: 50 + cascade, width: 920, height: 630 };
  }
  if (kind === 'winui-code') {
    return { x: 210 + cascade, y: 62 + cascade, width: 860, height: 530 };
  }
  if (kind === 'calculator') {
    return { x: 520 + cascade, y: 100 + cascade, width: 320, height: 420 };
  }
  if (kind === 'terminal') {
    return { x: 320 + cascade, y: 96 + cascade, width: 640, height: 390 };
  }
  if (kind === 'notes') {
    return { x: 410 + cascade, y: 88 + cascade, width: 520, height: 410 };
  }
  return { x: 360 + cascade, y: 110 + cascade, width: 520, height: 320 };
}

export default function App() {
  const initialLoad = useMemo(() => loadInitialSettings(), []);
  const [settings, setSettings] = useState<DockSettings>(initialLoad.settings);
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : true,
  );

  const [windows, setWindows] = useState<DesktopWindowInstance[]>(() => [
    {
      id: 'win-explorer',
      appIdentity: computeCanonicalIdentity('C:\\Windows\\explorer.exe'),
      dockItemId: 'pin-explorer',
      title: 'Windows Verkenner',
      iconId: 'explorer',
      kind: 'explorer',
      x: typeof window !== 'undefined' ? Math.max(148, Math.round((window.innerWidth - 800) / 2)) : 310,
      y: 78,
      width: 800,
      height: 480,
      minimized: false,
      zIndex: 10,
      targetPath: 'C:\\Windows\\explorer.exe',
    },
  ]);

  const zCounterRef = useRef(12);
  const [focusedWindowId, setFocusedWindowId] = useState<string | null>('win-explorer');
  const [bouncingItemId, setBouncingItemId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [propertiesItemId, setPropertiesItemId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const effectiveDark =
    settings.theme === 'system' ? systemDark : settings.theme === 'dark';

  // Sync Tailwind dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (effectiveDark) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [effectiveDark]);

  // Listen to OS theme preference
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Persist settings atomically with backup
  useEffect(() => {
    try {
      const prev = window.localStorage.getItem(STORAGE_KEY);
      if (prev) {
        window.localStorage.setItem(BACKUP_KEY, prev);
      }
      window.localStorage.setItem(STORAGE_KEY, serializeSettingsJson(settings));
    } catch {
      // Ignore storage quota errors in sandboxed iframes
    }
  }, [settings]);

  const pushToast = useCallback((notice: Omit<ToastNotice, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { ...notice, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5200);
  }, []);

  // Show startup recovery warning if needed
  useEffect(() => {
    if (initialLoad.recoveredWarnings.length > 0) {
      pushToast({
        tone: 'warning',
        title: 'Configuratie veilig hersteld',
        detail: initialLoad.recoveredWarnings[0],
      });
    }
  }, [initialLoad.recoveredWarnings, pushToast]);

  const updateSettings = useCallback((patch: Partial<DockSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const focusWindow = useCallback((id: string) => {
    zCounterRef.current += 1;
    const nextZ = zCounterRef.current;
    setWindows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, minimized: false, zIndex: nextZ } : w)),
    );
    setFocusedWindowId(id);
  }, []);

  const openOrToggleAppWindow = useCallback(
    (payload: {
      appIdentity: string;
      dockItemId?: string;
      title: string;
      iconId: DockItem['iconId'];
      kind: DesktopWindowKind;
      targetPath: string;
      forceFocus?: boolean;
    }) => {
      setWindows((prev) => {
        const existing = prev.find((w) => w.appIdentity === payload.appIdentity);
        if (existing) {
          if (!existing.minimized && focusedWindowId === existing.id && !payload.forceFocus) {
            return prev.map((w) => (w.id === existing.id ? { ...w, minimized: true } : w));
          }
          zCounterRef.current += 1;
          const nextZ = zCounterRef.current;
          setFocusedWindowId(existing.id);
          return prev.map((w) =>
            w.id === existing.id ? { ...w, minimized: false, zIndex: nextZ } : w,
          );
        }

        zCounterRef.current += 1;
        const nextZ = zCounterRef.current;
        const bounds = getDefaultWindowBounds(payload.kind, prev.length);
        const newWin: DesktopWindowInstance = {
          id: `win-${payload.kind}-${Date.now()}`,
          appIdentity: payload.appIdentity,
          dockItemId: payload.dockItemId,
          title: payload.title,
          iconId: payload.iconId,
          kind: payload.kind,
          targetPath: payload.targetPath,
          ...bounds,
          minimized: false,
          zIndex: nextZ,
        };
        setFocusedWindowId(newWin.id);
        return [...prev, newWin];
      });
    },
    [focusedWindowId],
  );

  const openExplorer = useCallback(() => {
    openOrToggleAppWindow({
      appIdentity: computeCanonicalIdentity('C:\\Windows\\explorer.exe'),
      dockItemId: 'pin-explorer',
      title: 'Windows Verkenner',
      iconId: 'explorer',
      kind: 'explorer',
      targetPath: 'C:\\Windows\\explorer.exe',
      forceFocus: true,
    });
  }, [openOrToggleAppWindow]);

  const openSettings = useCallback(() => {
    openOrToggleAppWindow({
      appIdentity: 'macdock::settings',
      title: 'MacDock-instellingen',
      iconId: 'settings',
      kind: 'settings',
      targetPath: 'C:\\Program Files\\MacDock\\MacDock.Settings.exe',
      forceFocus: true,
    });
  }, [openOrToggleAppWindow]);

  const openWinUI = useCallback(() => {
    openOrToggleAppWindow({
      appIdentity: computeCanonicalIdentity('C:\\Dev\\MacDock\\MacDock.sln'),
      dockItemId: 'pin-winui',
      title: 'Windows 11 Bouwpakket (C# · Rust · Blood)',
      iconId: 'winui',
      kind: 'winui-code',
      targetPath: 'C:\\Dev\\MacDock\\MacDock.sln',
      forceFocus: true,
    });
  }, [openOrToggleAppWindow]);

  const handleEmergencyRecovery = useCallback(() => {
    setSettings((prev) => ({
      ...prev,
      showWindowsTaskbar: true,
      autoHide: false,
      placement: 'Bottom',
    }));
    pushToast({
      tone: 'success',
      title: 'Veilig noodherstel uitgevoerd',
      detail: 'Windows-taakbalk is direct zichtbaar en MacDock staat weer onderaan.',
    });
  }, [pushToast]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        handleEmergencyRecovery();
      } else if (e.ctrlKey && e.key === ',') {
        e.preventDefault();
        openSettings();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleEmergencyRecovery, openSettings]);

  const handleActivatePinned = useCallback(
    (item: DockItem) => {
      if (item.broken) {
        setPropertiesItemId(item.id);
        pushToast({
          tone: 'warning',
          title: `${item.displayName}: doelbestand ontbreekt`,
          detail: 'Herstel het doelpad of verwijder de snelkoppeling uit de Dock.',
        });
        return;
      }

      if (!settings.reducedMotion) {
        setBouncingItemId(item.id);
        window.setTimeout(() => {
          setBouncingItemId((cur) => (cur === item.id ? null : cur));
        }, 650);
      }

      const kind = resolveWindowKind(item);
      openOrToggleAppWindow({
        appIdentity: computeCanonicalIdentity(item.targetPath, item.arguments),
        dockItemId: item.id,
        title: item.displayName,
        iconId: item.iconId,
        kind,
        targetPath: item.targetPath,
      });
    },
    [openOrToggleAppWindow, pushToast, settings.reducedMotion],
  );

  const handleLaunchExplorerEntry = useCallback(
    (entry: ExplorerEntry) => {
      const target = entry.resolvedTargetPath ?? entry.fullPath;
      const appIdentity = computeCanonicalIdentity(target, entry.arguments);
      openOrToggleAppWindow({
        appIdentity,
        title: entry.displayName ?? entry.name,
        iconId: entry.iconId,
        kind: resolveWindowKind({ iconId: entry.iconId, targetPath: target }),
        targetPath: target,
        forceFocus: true,
      });
    },
    [openOrToggleAppWindow],
  );

  const handleExternalDrop = useCallback(
    (candidates: DropCandidate[], insertIndex?: number) => {
      setSettings((prev) => {
        const result = applyExternalDropBatch(prev.pinnedItems, candidates, insertIndex);

        if (result.added.length > 0) {
          const names = result.added.map((a) => a.displayName).join(', ');
          const extra: string[] = [];
          if (result.duplicates.length > 0) {
            extra.push(`${result.duplicates.length} duplicaat overgeslagen`);
          }
          if (result.rejected.length > 0) {
            extra.push(`${result.rejected.length} geweigerd`);
          }
          pushToast({
            tone: 'success',
            title:
              result.added.length === 1
                ? `${names} vastgezet in MacDock`
                : `${result.added.length} apps vastgezet in MacDock`,
            detail:
              extra.length > 0
                ? extra.join(' · ')
                : 'Alleen vastgezet — niet automatisch gestart.',
          });
        } else if (result.duplicates.length > 0 && result.rejected.length === 0) {
          pushToast({
            tone: 'info',
            title: `${result.duplicates[0]} is al vastgezet`,
            detail: 'Duplicaat voorkomen op basis van genormaliseerd Windows-doelpad.',
          });
        } else if (result.rejected.length > 0) {
          pushToast({
            tone: 'error',
            title: `${result.rejected[0].fileName} niet toegevoegd`,
            detail: result.rejected[0].reason,
          });
        }

        return { ...prev, pinnedItems: result.nextItems };
      });
    },
    [pushToast],
  );

  const handleReorder = useCallback((oldIndex: number, newIndex: number) => {
    setSettings((prev) => ({
      ...prev,
      pinnedItems: reorderDockItems(prev.pinnedItems, oldIndex, newIndex),
    }));
  }, []);

  const handleRemovePinned = useCallback(
    (item: DockItem) => {
      const snapshot = settings.pinnedItems;
      setSettings((prev) => ({
        ...prev,
        pinnedItems: removeDockItem(prev.pinnedItems, item.id),
      }));
      pushToast({
        tone: 'info',
        title: `${item.displayName} losgemaakt uit Dock`,
        detail: 'Het originele bestand op schijf blijft ongewijzigd.',
        undoLabel: 'Ongedaan maken',
        onUndo: () => {
          setSettings((prev) => ({ ...prev, pinnedItems: snapshot }));
        },
      });
    },
    [pushToast, settings.pinnedItems],
  );

  const handleImportJson = useCallback(
    (rawJson: string) => {
      const report = parseAndRecoverSettings(rawJson, settings);
      setSettings(report.settings);
      if (report.recovered) {
        pushToast({
          tone: 'warning',
          title: 'Configuratie hersteld na fouten',
          detail: report.warnings[0] ?? 'Ongeldige invoer veilig overgeslagen.',
        });
      } else {
        pushToast({
          tone: 'success',
          title: 'Configuratie geladen',
          detail: `${report.settings.pinnedItems.length} vastgezette items toegepast.`,
        });
      }
    },
    [pushToast, settings],
  );

  const handleRepairBrokenPath = useCallback(
    (itemId: string, newPath: string) => {
      setSettings((prev) => ({
        ...prev,
        pinnedItems: prev.pinnedItems.map((item) =>
          item.id === itemId ? { ...item, targetPath: newPath, broken: false } : item,
        ),
      }));
      pushToast({
        tone: 'success',
        title: 'Doelpad bijgewerkt',
        detail: 'De snelkoppeling is weer klaar voor gebruik.',
      });
    },
    [pushToast],
  );

  const pinnedIdentities = useMemo(
    () =>
      new Set(
        settings.pinnedItems.map((item) =>
          computeCanonicalIdentity(item.targetPath, item.arguments),
        ),
      ),
    [settings.pinnedItems],
  );

  const runningIdentities = useMemo(
    () => new Set(windows.map((w) => w.appIdentity)),
    [windows],
  );

  const unpinnedRunningWindows = useMemo(
    () =>
      windows.filter(
        (w) =>
          w.kind !== 'settings' &&
          !pinnedIdentities.has(w.appIdentity),
      ),
    [windows, pinnedIdentities],
  );

  const activeWindow = windows.find((w) => w.id === focusedWindowId && !w.minimized);
  const wallpaper = WALLPAPERS[settings.wallpaper] ?? WALLPAPERS['sonoma-horizon'];
  const propertiesItem = propertiesItemId
    ? settings.pinnedItems.find((i) => i.id === propertiesItemId) ?? null
    : null;

  // Desktop quick-drag shortcuts on the left edge (authentic Windows 11 desktop feel)
  const desktopShortcuts = useMemo(
    () => EXPLORER_ENTRIES.filter((e) => ['exp-discord', 'exp-blender', 'exp-figma', 'exp-pdf'].includes(e.id)),
    [],
  );

  return (
    <div
      className="relative w-screen h-screen overflow-hidden"
      style={{
        background: effectiveDark ? wallpaper.darkGradient : wallpaper.lightGradient,
      }}
      onClick={() => setContextMenu(null)}
    >
      {/* Subtle organic light ribbons on wallpaper (pure SVG, zero external images) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        className="pointer-events-none fixed inset-0 w-full h-full opacity-90"
      >
        <defs>
          <radialGradient id="orbA" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={wallpaper.accentOrbA} />
            <stop offset="100%" stopColor="transparent" />
          </radialGradient>
          <radialGradient id="orbB" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={wallpaper.accentOrbB} />
            <stop offset="100%" stopColor="transparent" />
          </radialGradient>
        </defs>
        <ellipse cx="260" cy="240" rx="460" ry="320" fill="url(#orbA)" />
        <ellipse cx="1160" cy="640" rx="520" ry="340" fill="url(#orbB)" />
        <path
          d="M-80 680 C 260 470, 640 810, 1080 520 C 1260 410, 1390 430, 1520 340 L 1520 940 L -80 940 Z"
          fill={effectiveDark ? 'rgba(255,255,255,0.03)' : 'rgba(15,23,42,0.03)'}
        />
      </svg>

      {/* Top Menu Bar */}
      <TopMenuBar
        settings={settings}
        activeAppTitle={activeWindow?.title ?? 'Bureaublad'}
        effectiveDark={effectiveDark}
        onOpenExplorer={openExplorer}
        onOpenSettings={openSettings}
        onOpenWinUI={openWinUI}
        onToggleTheme={() =>
          updateSettings({ theme: effectiveDark ? 'light' : 'dark' })
        }
        onToggleMonitor={() => {
          if (settings.showOnAllMonitors) {
            updateSettings({ showOnAllMonitors: false, monitorId: 'monitor-1' });
          } else if (settings.monitorId === 'monitor-1') {
            updateSettings({ monitorId: 'monitor-2' });
          } else if (settings.monitorId === 'monitor-2') {
            updateSettings({ monitorId: 'monitor-3' });
          } else {
            updateSettings({ showOnAllMonitors: true });
          }
        }}
        onToggleTaskbar={() =>
          updateSettings({ showWindowsTaskbar: !settings.showWindowsTaskbar })
        }
        onEmergencyRecovery={handleEmergencyRecovery}
      />

      {/* Desktop Shortcuts (left column, draggable straight to Dock) */}
      <main
        aria-label="Windows 11 Bureaublad"
        className={`fixed inset-0 pt-12 pb-28 pointer-events-none transition-[padding] duration-200 ${
          settings.placement === 'Left' ? 'pl-28 pr-5' : 'px-5'
        }`}
      >
        <div className="w-24 flex flex-col gap-3 pointer-events-auto">
          {desktopShortcuts.map((entry) => (
            <button
              key={entry.id}
              type="button"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = 'copy';
                e.dataTransfer.setData(
                  EXPLORER_DRAG_MIME,
                  JSON.stringify([
                    {
                      fileName: entry.name,
                      sourcePath: entry.fullPath,
                      resolvedTargetPath: entry.resolvedTargetPath ?? entry.fullPath,
                      arguments: entry.arguments,
                      workingDirectory: entry.workingDirectory,
                      displayName: entry.displayName,
                      iconId: entry.iconId,
                      isDirectory: entry.isDirectory,
                    },
                  ]),
                );
              }}
              onDoubleClick={() => {
                if (entry.extension === '.pdf') {
                  handleExternalDrop([
                    {
                      fileName: entry.name,
                      sourcePath: entry.fullPath,
                      isDirectory: false,
                    },
                  ]);
                } else {
                  handleLaunchExplorerEntry(entry);
                }
              }}
              title="Sleep naar MacDock om vast te zetten, of dubbelklik om te openen"
              className="group w-24 p-2 rounded-xl flex flex-col items-center gap-1.5 hover:bg-white/12 dark:hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-sky-400 transition-colors cursor-grab active:cursor-grabbing"
            >
              <AppIcon iconId={entry.iconId} size={42} />
              <span
                className={`text-[11px] font-medium text-center leading-tight line-clamp-2 drop-shadow ${
                  effectiveDark ? 'text-slate-100' : 'text-slate-900'
                }`}
              >
                {entry.name}
              </span>
            </button>
          ))}
        </div>
      </main>

      {/* Open Desktop Windows */}
      {windows.map((win) => (
        <DesktopWindow
          key={win.id}
          win={win}
          isFocused={focusedWindowId === win.id}
          dockPlacement={settings.placement}
          reserveAppBarSpace={settings.appBarReserveSpace}
          showWindowsTaskbar={settings.showWindowsTaskbar}
          onFocus={() => focusWindow(win.id)}
          onClose={() =>
            setWindows((prev) => prev.filter((item) => item.id !== win.id))
          }
          onMinimize={() =>
            setWindows((prev) =>
              prev.map((item) => (item.id === win.id ? { ...item, minimized: true } : item)),
            )
          }
          onMove={(x, y) =>
            setWindows((prev) =>
              prev.map((item) => (item.id === win.id ? { ...item, x, y } : item)),
            )
          }
        >
          {win.kind === 'explorer' && (
            <ExplorerWindow
              entries={EXPLORER_ENTRIES}
              pinnedIdentities={pinnedIdentities}
              onPinCandidates={(candidates) => handleExternalDrop(candidates)}
              onLaunchEntry={handleLaunchExplorerEntry}
            />
          )}

          {win.kind === 'settings' && (
            <SettingsWindow
              settings={settings}
              effectiveDark={effectiveDark}
              onUpdateSettings={updateSettings}
              onImportJson={handleImportJson}
              onResetDefaults={() => {
                setSettings(DEFAULT_SETTINGS);
                pushToast({
                  tone: 'info',
                  title: 'Standaard MacDock hersteld',
                  detail: 'Alle vastgezette apps en voorkeuren staan terug op standaard.',
                });
              }}
              onEmergencyRecovery={handleEmergencyRecovery}
            />
          )}

          {win.kind === 'winui-code' && (
            <WinUICodeWindow
              settings={settings}
              onDownloadComplete={(fileName, fileCount) => {
                const detail = fileName.includes('Blood')
                  ? 'Pak de ZIP uit en draai blood test / blood build --release (experimenteel, of via aparte GitHub Actions workflow).'
                  : fileName.includes('Rust')
                    ? 'Pak de ZIP uit en draai cargo build --release op Windows 11 (of gebruik GitHub Actions).'
                    : 'Pak de ZIP uit op Windows 11 en dubbelklik op Installeer-MacDock.bat (geen SDK nodig).';
                pushToast({
                  tone: 'success',
                  title: `${fileName} gedownload (${fileCount} bestanden)`,
                  detail,
                });
              }}
            />
          )}

          {win.kind === 'terminal' && (
            <TerminalAppView
              pinnedCount={settings.pinnedItems.length}
              placement={settings.placement}
            />
          )}

          {win.kind === 'notes' && <NotesAppView />}

          {win.kind === 'calculator' && <CalculatorAppView />}

          {(win.kind === 'app-generic' || win.kind === 'browser' || win.kind === 'editor') && (
            <GenericAppView win={win} />
          )}
        </DesktopWindow>
      ))}

      {/* Toast Notifications (top-right below menu bar) */}
      <div
        aria-live="polite"
        data-testid="toast-region"
        className="fixed top-11 right-4 z-50 w-80 max-w-[calc(100vw-2rem)] flex flex-col gap-2 pointer-events-none"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className="pointer-events-auto rounded-xl border border-slate-200/80 dark:border-white/15 bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl shadow-xl px-3.5 py-3 text-xs text-slate-900 dark:text-slate-100 flex items-start justify-between gap-3"
          >
            <div className="min-w-0">
              <div
                className={`font-semibold ${
                  toast.tone === 'error'
                    ? 'text-rose-600 dark:text-rose-400'
                    : toast.tone === 'warning'
                      ? 'text-amber-600 dark:text-amber-400'
                      : toast.tone === 'success'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-900 dark:text-white'
                }`}
              >
                {toast.title}
              </div>
              {toast.detail && (
                <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 leading-snug">
                  {toast.detail}
                </div>
              )}
              {toast.undoLabel && toast.onUndo && (
                <button
                  type="button"
                  onClick={() => {
                    toast.onUndo?.();
                    setToasts((prev) => prev.filter((t) => t.id !== toast.id));
                  }}
                  className="mt-2 inline-flex items-center gap-1 font-medium text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{toast.undoLabel}</span>
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
              aria-label="Sluit melding"
              className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>

      {/* Floating macOS Dock */}
      <FloatingDock
        settings={settings}
        runningIdentities={runningIdentities}
        unpinnedRunningWindows={unpinnedRunningWindows}
        bouncingItemId={bouncingItemId}
        effectiveDark={effectiveDark}
        onActivatePinned={handleActivatePinned}
        onActivateRunningWindow={(win) => {
          if (!win.minimized && focusedWindowId === win.id) {
            setWindows((prev) =>
              prev.map((w) => (w.id === win.id ? { ...w, minimized: true } : w)),
            );
          } else {
            focusWindow(win.id);
          }
        }}
        onReorder={handleReorder}
        onExternalDrop={handleExternalDrop}
        onRemovePinned={handleRemovePinned}
        onOpenContextMenu={(e, target) => {
          e.preventDefault();
          e.stopPropagation();
          setContextMenu({ x: e.clientX, y: e.clientY, target });
        }}
        onOpenSettings={openSettings}
        onTrashClick={() =>
          pushToast({
            tone: 'info',
            title: 'Sleep een Dock-pictogram naar de Prullenbak',
            detail:
              'Hiermee maak je de app los uit MacDock. Het originele programma of bestand op Windows wordt nooit verwijderd.',
          })
        }
      />

      {/* Right-click Context Menu */}
      {contextMenu && (
        <DockContextMenu
          menu={contextMenu}
          totalPinned={settings.pinnedItems.length}
          placement={settings.placement}
          isRunning={
            contextMenu.target.type === 'running'
              ? true
              : runningIdentities.has(
                  computeCanonicalIdentity(
                    contextMenu.target.item.targetPath,
                    contextMenu.target.item.arguments,
                  ),
                )
          }
          onClose={() => setContextMenu(null)}
          onOpenApp={() => {
            if (contextMenu.target.type === 'pinned') {
              handleActivatePinned(contextMenu.target.item);
            } else {
              focusWindow(contextMenu.target.win.id);
            }
          }}
          onCloseApp={() => {
            const targetId =
              contextMenu.target.type === 'running'
                ? contextMenu.target.win.appIdentity
                : computeCanonicalIdentity(
                    contextMenu.target.item.targetPath,
                    contextMenu.target.item.arguments,
                  );
            setWindows((prev) => prev.filter((w) => w.appIdentity !== targetId));
          }}
          onMoveStep={(delta) => {
            if (contextMenu.target.type !== 'pinned') return;
            const id = contextMenu.target.item.id;
            setSettings((prev) => ({
              ...prev,
              pinnedItems: moveDockItemByStep(prev.pinnedItems, id, delta),
            }));
          }}
          onRemovePinned={() => {
            if (contextMenu.target.type !== 'pinned') return;
            handleRemovePinned(contextMenu.target.item);
          }}
          onPinRunning={() => {
            if (contextMenu.target.type !== 'running') return;
            const win = contextMenu.target.win;
            handleExternalDrop([
              {
                fileName: `${win.title}.exe`,
                displayName: win.title,
                sourcePath: win.targetPath,
                resolvedTargetPath: win.targetPath,
                iconId: win.iconId,
              },
            ]);
          }}
          onShowProperties={() => {
            if (contextMenu.target.type !== 'pinned') return;
            setPropertiesItemId(contextMenu.target.item.id);
          }}
          onRepairBroken={() => {
            if (contextMenu.target.type !== 'pinned') return;
            setPropertiesItemId(contextMenu.target.item.id);
          }}
        />
      )}

      {/* Properties / Repair Modal */}
      {propertiesItem && (
        <ItemPropertiesDialog
          item={propertiesItem}
          onClose={() => setPropertiesItemId(null)}
          onRepairPath={handleRepairBrokenPath}
        />
      )}

      {/* Optional Coexisting Windows 11 Taskbar */}
      {settings.showWindowsTaskbar && (
        <WindowsTaskbar onOpenExplorer={openExplorer} onOpenSettings={openSettings} />
      )}
    </div>
  );
}
