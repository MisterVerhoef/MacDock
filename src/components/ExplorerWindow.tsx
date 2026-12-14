import React, { useMemo, useState } from 'react';
import {
  CheckSquare,
  Download,
  Folder,
  GripVertical,
  HardDrive,
  Monitor,
  Pin,
  Play,
  Search,
  Sparkles,
  Square,
} from 'lucide-react';
import type { DropCandidate, ExplorerEntry } from '../core/types';
import { computeCanonicalIdentity } from '../core/dockEngine';
import { EXPLORER_DRAG_MIME } from './FloatingDock';
import { AppIcon } from './AppIcons';

interface ExplorerWindowProps {
  entries: ExplorerEntry[];
  pinnedIdentities: Set<string>;
  onPinCandidates: (candidates: DropCandidate[]) => void;
  onLaunchEntry: (entry: ExplorerEntry) => void;
}

type FolderFilter = ExplorerEntry['folder'] | 'All';

const FOLDERS: { id: FolderFilter; label: string; icon: React.ReactNode }[] = [
  { id: 'Desktop', label: 'Bureaublad', icon: <Monitor className="w-4 h-4" /> },
  { id: 'Programs', label: "Programma's", icon: <HardDrive className="w-4 h-4" /> },
  { id: 'Downloads', label: 'Downloads', icon: <Download className="w-4 h-4" /> },
  { id: 'StartMenu', label: 'Startmenu', icon: <Folder className="w-4 h-4" /> },
  { id: 'All', label: 'Alle locaties', icon: <Sparkles className="w-4 h-4" /> },
];

function entryToCandidate(entry: ExplorerEntry): DropCandidate {
  return {
    fileName: entry.name,
    sourcePath: entry.fullPath,
    resolvedTargetPath: entry.resolvedTargetPath ?? entry.fullPath,
    arguments: entry.arguments,
    workingDirectory: entry.workingDirectory,
    displayName: entry.displayName,
    iconId: entry.iconId,
    isDirectory: entry.isDirectory,
    broken: entry.broken,
  };
}

export const ExplorerWindow: React.FC<ExplorerWindowProps> = ({
  entries,
  pinnedIdentities,
  onPinCandidates,
  onLaunchEntry,
}) => {
  const [activeFolder, setActiveFolder] = useState<FolderFilter>('Desktop');
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  const visibleEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((item) => {
      const folderOk = activeFolder === 'All' || item.folder === activeFolder;
      if (!folderOk) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.displayName?.toLowerCase().includes(q) ?? false) ||
        item.extension.toLowerCase().includes(q)
      );
    });
  }, [entries, activeFolder, query]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedEntries = useMemo(
    () => entries.filter((e) => selectedIds.has(e.id)),
    [entries, selectedIds],
  );

  const handleRowDragStart = (e: React.DragEvent, entry: ExplorerEntry) => {
    const batch =
      selectedIds.has(entry.id) && selectedEntries.length > 1
        ? selectedEntries.map(entryToCandidate)
        : [entryToCandidate(entry)];

    e.dataTransfer.effectAllowed = 'copy';
    e.dataTransfer.setData(EXPLORER_DRAG_MIME, JSON.stringify(batch));
    e.dataTransfer.setData('text/plain', entry.fullPath);
  };

  const handlePinSelected = () => {
    if (selectedEntries.length === 0) return;
    onPinCandidates(selectedEntries.map(entryToCandidate));
    setSelectedIds(new Set());
  };

  const folderPathLabel =
    activeFolder === 'Desktop'
      ? 'C:\\Users\\Gebruiker\\Desktop'
      : activeFolder === 'Programs'
        ? 'C:\\Program Files'
        : activeFolder === 'Downloads'
          ? 'C:\\Users\\Gebruiker\\Downloads'
          : activeFolder === 'StartMenu'
            ? 'C:\\Users\\Gebruiker\\AppData\\Roaming\\...\\Start Menu'
            : 'Deze pc · Alle locaties';

  return (
    <div className="flex-1 min-h-0 flex flex-col sm:flex-row">
      {/* Sidebar */}
      <aside className="sm:w-48 shrink-0 border-b sm:border-b-0 sm:border-r border-slate-200/80 dark:border-white/10 p-3 bg-slate-50/50 dark:bg-slate-950/35 flex sm:flex-col gap-1 overflow-x-auto">
        {FOLDERS.map((folder) => {
          const active = activeFolder === folder.id;
          return (
            <button
              key={folder.id}
              type="button"
              onClick={() => setActiveFolder(folder.id)}
              className={`px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-2.5 transition-colors whitespace-nowrap shrink-0 text-left ${
                active
                  ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/8'
              }`}
            >
              {folder.icon}
              <span>{folder.label}</span>
            </button>
          );
        })}

        <div className="hidden sm:block mt-auto pt-4 border-t border-slate-200/70 dark:border-white/10 px-2 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
          Sleep een <span className="font-mono text-slate-700 dark:text-slate-200">.exe</span> of{' '}
          <span className="font-mono text-slate-700 dark:text-slate-200">.lnk</span> direct naar de
          MacDock om vast te zetten zonder te starten.
        </div>
      </aside>

      {/* Main pane */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Address & Search Toolbar */}
        <div className="px-4 py-3 border-b border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="font-mono text-xs text-slate-600 dark:text-slate-300 truncate max-w-[300px]">
            {folderPathLabel}
          </div>

          <div className="flex items-center gap-2">
            {selectedEntries.length > 0 && (
              <button
                type="button"
                onClick={handlePinSelected}
                className="h-8 px-3 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <Pin className="w-3.5 h-3.5" />
                <span>Selectie vastzetten ({selectedEntries.length})</span>
              </button>
            )}

            <label className="relative flex items-center">
              <span className="sr-only">Zoek bestanden in Verkenner</span>
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Zoeken..."
                className="h-8 pl-8 pr-3 w-40 sm:w-48 rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-slate-950/60 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/50"
              />
            </label>
          </div>
        </div>

        {/* File Table */}
        <div className="flex-1 overflow-y-auto mac-scroll px-2 py-2">
          {visibleEntries.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-500 dark:text-slate-400">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                Geen bestanden gevonden
              </p>
              <p className="text-xs mt-1">Pas je zoekterm aan of kies een andere map.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-white/6">
              {visibleEntries.map((entry) => {
                const isSelected = selectedIds.has(entry.id);
                const canonical = computeCanonicalIdentity(
                  entry.resolvedTargetPath ?? entry.fullPath,
                  entry.arguments,
                );
                const isPinned = !entry.isDirectory && pinnedIdentities.has(canonical);
                const isExecutable =
                  !entry.isDirectory &&
                  (entry.extension === '.exe' ||
                    entry.extension === '.lnk' ||
                    entry.extension === '.appref-ms');

                return (
                  <div
                    key={entry.id}
                    draggable
                    onDragStart={(e) => handleRowDragStart(e, entry)}
                    data-testid={`explorer-entry-${entry.id}`}
                    className={`px-2.5 py-2 rounded-lg flex items-center justify-between gap-3 transition-colors cursor-grab active:cursor-grabbing ${
                      isSelected
                        ? 'bg-sky-500/12 dark:bg-sky-500/15'
                        : 'hover:bg-slate-100/80 dark:hover:bg-white/6'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => toggleSelect(entry.id)}
                        aria-label={`Selecteer ${entry.name}`}
                        aria-pressed={isSelected}
                        className="text-slate-400 hover:text-sky-500 shrink-0 p-0.5 rounded focus-visible:outline-2 focus-visible:outline-sky-500"
                      >
                        {isSelected ? (
                          <CheckSquare className="w-4 h-4 text-sky-500" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>

                      <GripVertical
                        className="w-3.5 h-3.5 text-slate-400/70 shrink-0"
                        aria-hidden="true"
                      />

                      <AppIcon iconId={entry.iconId} size={28} />

                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                          {entry.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 truncate">
                          {entry.isDirectory ? (
                            <>
                              <span>Bestandsmap</span>
                              <span aria-hidden="true">·</span>
                              <span>{entry.modifiedLabel}</span>
                            </>
                          ) : (
                            <>
                              <span className="font-mono">{entry.extension}</span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{entry.sizeLabel}</span>
                            </>
                          )}
                          {isPinned && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-sky-600 dark:text-sky-400 font-medium">
                                Vastgezet
                              </span>
                            </>
                          )}
                          {entry.broken && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-amber-600 dark:text-amber-400 font-medium">
                                Doel ontbreekt
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isExecutable && !entry.broken && (
                        <button
                          type="button"
                          onClick={() => onLaunchEntry(entry)}
                          aria-label={`Start ${entry.displayName ?? entry.name}`}
                          title="App starten (verschijnt als actief in Dock)"
                          className="h-7 px-2 rounded-md text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-black/8 dark:hover:bg-white/10 flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          <Play className="w-3 h-3" />
                          <span className="hidden md:inline">Starten</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onPinCandidates([entryToCandidate(entry)])}
                        aria-label={`Zet ${entry.name} vast in Dock`}
                        className={`h-7 px-2.5 rounded-md text-[11px] font-medium flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
                          isPinned
                            ? 'text-slate-500 dark:text-slate-400 hover:bg-black/6 dark:hover:bg-white/10'
                            : 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 hover:bg-slate-700 dark:hover:bg-slate-200'
                        }`}
                      >
                        <Pin className="w-3 h-3" />
                        <span>{isPinned ? 'Opnieuw testen' : 'Vastzetten'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Quiet footer summary */}
        <div className="px-4 py-2 border-t border-slate-200/80 dark:border-white/10 text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
          <span className="tabular-nums">{visibleEntries.length} items</span>
          <span>Ondersteund: .exe · .lnk · .appref-ms (ook echte bestanden vanaf je pc)</span>
        </div>
      </div>
    </div>
  );
};
