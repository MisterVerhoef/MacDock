import React from 'react';
import { LayoutGrid, Search, ShieldCheck } from 'lucide-react';

interface WindowsTaskbarProps {
  onOpenExplorer: () => void;
  onOpenSettings: () => void;
}

export const WindowsTaskbar: React.FC<WindowsTaskbarProps> = ({
  onOpenExplorer,
  onOpenSettings,
}) => {
  return (
    <div
      data-testid="windows-taskbar"
      aria-label="Windows 11 taakbalk (coëxistentie)"
      className="fixed bottom-0 left-0 right-0 z-30 h-11 px-4 border-t border-black/10 dark:border-white/10 bg-slate-100/85 dark:bg-slate-950/85 backdrop-blur-2xl flex items-center justify-between text-xs text-slate-700 dark:text-slate-300"
    >
      <div className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
        <ShieldCheck className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
        <span className="truncate">
          Explorer-taakbalk actief · MacDock draait veilig naast Windows 11
        </span>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onOpenExplorer}
          aria-label="Windows Startmenu openen (Verkenner)"
          className="h-8 px-2.5 rounded-md hover:bg-black/8 dark:hover:bg-white/10 flex items-center gap-1.5 transition-colors"
        >
          <LayoutGrid className="w-4 h-4 text-sky-500" />
          <span className="hidden sm:inline font-medium">Start</span>
        </button>
        <button
          type="button"
          onClick={onOpenExplorer}
          aria-label="Zoeken in Windows Verkenner"
          className="h-8 px-3 rounded-md bg-black/5 dark:bg-white/8 hover:bg-black/10 dark:hover:bg-white/12 flex items-center gap-2 text-slate-600 dark:text-slate-300 transition-colors"
        >
          <Search className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Zoeken in Windows</span>
        </button>
      </div>

      <button
        type="button"
        onClick={onOpenSettings}
        className="text-[11px] font-medium text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap"
      >
        Taakbalk-opties
      </button>
    </div>
  );
};
