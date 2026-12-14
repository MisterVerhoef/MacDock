import React, { useEffect } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Info,
  Pin,
  PinOff,
  Wrench,
  X,
} from 'lucide-react';
import type { DesktopWindowInstance, DockItem, DockPlacement } from '../core/types';

export interface ContextMenuState {
  x: number;
  y: number;
  target:
    | { type: 'pinned'; item: DockItem; index: number }
    | { type: 'running'; win: DesktopWindowInstance };
}

interface DockContextMenuProps {
  menu: ContextMenuState;
  totalPinned: number;
  placement: DockPlacement;
  isRunning: boolean;
  onClose: () => void;
  onOpenApp: () => void;
  onCloseApp: () => void;
  onMoveStep: (delta: -1 | 1) => void;
  onRemovePinned: () => void;
  onPinRunning: () => void;
  onShowProperties: () => void;
  onRepairBroken: () => void;
}

export const DockContextMenu: React.FC<DockContextMenuProps> = ({
  menu,
  totalPinned,
  placement,
  isRunning,
  onClose,
  onOpenApp,
  onCloseApp,
  onMoveStep,
  onRemovePinned,
  onPinRunning,
  onShowProperties,
  onRepairBroken,
}) => {
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const handleClick = () => onClose();
    window.addEventListener('keydown', handleKey);
    window.addEventListener('click', handleClick);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('click', handleClick);
    };
  }, [onClose]);

  const menuWidth = 232;
  const menuHeight = 240;
  const safeLeft = Math.max(12, Math.min(window.innerWidth - menuWidth - 12, menu.x));
  const safeTop = Math.max(40, Math.min(window.innerHeight - menuHeight - 12, menu.y - menuHeight + 32));

  const isVertical = placement === 'Left' || placement === 'Right';
  const prevLabel = isVertical ? 'Omhoog verplaatsen' : 'Naar links verplaatsen';
  const nextLabel = isVertical ? 'Omlaag verplaatsen' : 'Naar rechts verplaatsen';

  const title =
    menu.target.type === 'pinned' ? menu.target.item.displayName : menu.target.win.title;

  return (
    <div
      role="menu"
      aria-label={`Opties voor ${title}`}
      style={{ left: safeLeft, top: safeTop, width: menuWidth }}
      onClick={(e) => e.stopPropagation()}
      className="fixed z-50 rounded-xl border border-slate-200/80 dark:border-white/15 bg-white/95 dark:bg-slate-900/95 backdrop-blur-2xl shadow-2xl py-1.5 text-xs text-slate-800 dark:text-slate-100"
    >
      <div className="px-3 py-1.5 font-display font-semibold text-slate-900 dark:text-white border-b border-slate-200/70 dark:border-white/10 truncate">
        {title}
      </div>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onOpenApp();
          onClose();
        }}
        className="w-full px-3 py-2 text-left hover:bg-sky-500 hover:text-white flex items-center gap-2 transition-colors"
      >
        <ExternalLink className="w-3.5 h-3.5" />
        <span>{isRunning ? 'Venster activeren' : 'Openen'}</span>
      </button>

      {isRunning && (
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onCloseApp();
            onClose();
          }}
          className="w-full px-3 py-2 text-left hover:bg-sky-500 hover:text-white flex items-center gap-2 transition-colors"
        >
          <X className="w-3.5 h-3.5" />
          <span>Afsluiten</span>
        </button>
      )}

      {menu.target.type === 'pinned' && (
        <>
          <div className="my-1 border-t border-slate-200/70 dark:border-white/10" />
          <button
            type="button"
            role="menuitem"
            disabled={menu.target.index <= 0}
            onClick={() => {
              onMoveStep(-1);
              onClose();
            }}
            className="w-full px-3 py-2 text-left hover:bg-sky-500 hover:text-white disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-inherit flex items-center gap-2 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{prevLabel}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={menu.target.index >= totalPinned - 1}
            onClick={() => {
              onMoveStep(1);
              onClose();
            }}
            className="w-full px-3 py-2 text-left hover:bg-sky-500 hover:text-white disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-inherit flex items-center gap-2 transition-colors"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            <span>{nextLabel}</span>
          </button>

          {menu.target.item.broken && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onRepairBroken();
                onClose();
              }}
              className="w-full px-3 py-2 text-left text-amber-600 dark:text-amber-400 hover:bg-amber-500 hover:text-white flex items-center gap-2 transition-colors"
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>Doelpad herstellen</span>
            </button>
          )}

          <div className="my-1 border-t border-slate-200/70 dark:border-white/10" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onShowProperties();
              onClose();
            }}
            className="w-full px-3 py-2 text-left hover:bg-sky-500 hover:text-white flex items-center gap-2 transition-colors"
          >
            <Info className="w-3.5 h-3.5" />
            <span>Eigenschappen</span>
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onRemovePinned();
              onClose();
            }}
            className="w-full px-3 py-2 text-left text-rose-600 dark:text-rose-400 hover:bg-rose-600 hover:text-white flex items-center gap-2 transition-colors"
          >
            <PinOff className="w-3.5 h-3.5" />
            <span>Verwijderen uit Dock</span>
          </button>
        </>
      )}

      {menu.target.type === 'running' && (
        <>
          <div className="my-1 border-t border-slate-200/70 dark:border-white/10" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onPinRunning();
              onClose();
            }}
            className="w-full px-3 py-2 text-left hover:bg-sky-500 hover:text-white flex items-center gap-2 transition-colors"
          >
            <Pin className="w-3.5 h-3.5" />
            <span>Vastzetten in Dock</span>
          </button>
        </>
      )}
    </div>
  );
};
