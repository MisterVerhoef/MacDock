import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import type {
  DesktopWindowInstance,
  DockItem,
  DockSettings,
  DropCandidate,
} from '../core/types';
import {
  calculateMagnificationScale,
  computeCanonicalIdentity,
  resolveAutoHideTransition,
  resolveDockSurfaceRgba,
  resolveIndicatorHex,
} from '../core/dockEngine';
import { AppIcon } from './AppIcons';

export const INTERNAL_DRAG_MIME = 'application/x-macdock-internal';
export const EXPLORER_DRAG_MIME = 'application/x-macdock-explorer';

interface FloatingDockProps {
  settings: DockSettings;
  runningIdentities: Set<string>;
  unpinnedRunningWindows: DesktopWindowInstance[];
  bouncingItemId: string | null;
  effectiveDark: boolean;
  onActivatePinned: (item: DockItem) => void;
  onActivateRunningWindow: (win: DesktopWindowInstance) => void;
  onReorder: (oldIndex: number, newIndex: number) => void;
  onExternalDrop: (candidates: DropCandidate[], insertIndex?: number) => void;
  onRemovePinned: (item: DockItem) => void;
  onOpenContextMenu: (
    e: React.MouseEvent,
    payload: { type: 'pinned'; item: DockItem; index: number } | { type: 'running'; win: DesktopWindowInstance },
  ) => void;
  onOpenSettings: () => void;
  onTrashClick: () => void;
}

export const FloatingDock: React.FC<FloatingDockProps> = ({
  settings,
  runningIdentities,
  unpinnedRunningWindows,
  bouncingItemId,
  effectiveDark,
  onActivatePinned,
  onActivateRunningWindow,
  onReorder,
  onExternalDrop,
  onRemovePinned,
  onOpenContextMenu,
  onOpenSettings,
  onTrashClick,
}) => {
  const isVertical = settings.placement === 'Left' || settings.placement === 'Right';
  const dockRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  const [pointerAxisPos, setPointerAxisPos] = useState<number | null>(null);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  // Auto-hide reveal state
  const [revealed, setRevealed] = useState(true);
  const hideTimerRef = useRef<number | null>(null);

  // Drag state
  const [draggingPinnedIndex, setDraggingPinnedIndex] = useState<number | null>(null);
  const [insertIndex, setInsertIndex] = useState<number | null>(null);
  const [isExternalDragOver, setIsExternalDragOver] = useState(false);
  const [isTrashHover, setIsTrashHover] = useState(false);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    if (!settings.autoHide) {
      setRevealed(true);
      if (hideTimerRef.current) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
      return;
    }
    setRevealed(false);
  }, [settings.autoHide]);

  const scheduleHide = () => {
    if (!settings.autoHide) return;
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      setRevealed(false);
      setPointerAxisPos(null);
      setHoveredKey(null);
    }, Math.max(120, settings.autoHideDelayMs));
  };

  const revealDock = () => {
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    setRevealed(true);
  };

  const handleDockMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!settings.magnification || settings.reducedMotion) {
      setPointerAxisPos(null);
      return;
    }
    setPointerAxisPos(isVertical ? e.clientY : e.clientX);
  };

  const handleDockMouseLeave = () => {
    setPointerAxisPos(null);
    setHoveredKey(null);
    scheduleHide();
  };

  const getScaleForKey = (key: string): number => {
    if (
      pointerAxisPos === null ||
      !settings.magnification ||
      settings.reducedMotion ||
      draggingPinnedIndex !== null
    ) {
      return 1;
    }
    const el = itemRefs.current.get(key);
    if (!el) return 1;
    const rect = el.getBoundingClientRect();
    const center = isVertical ? rect.top + rect.height / 2 : rect.left + rect.width / 2;
    return calculateMagnificationScale(
      pointerAxisPos - center,
      settings.magnificationBoost,
      settings.iconSize * 2.7,
      true,
    );
  };

  const computeDropSlotIndex = (clientX: number, clientY: number): number => {
    const items = settings.pinnedItems;
    if (items.length === 0) return 0;

    for (let i = 0; i < items.length; i += 1) {
      const el = itemRefs.current.get(items[i].id);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      const midpoint = isVertical ? rect.top + rect.height / 2 : rect.left + rect.width / 2;
      const coord = isVertical ? clientY : clientX;
      if (coord < midpoint) {
        return i;
      }
    }
    return items.length;
  };

  const handleInternalDragStart = (e: React.DragEvent, index: number, item: DockItem) => {
    setDraggingPinnedIndex(index);
    setPointerAxisPos(null);
    suppressClickRef.current = true;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData(INTERNAL_DRAG_MIME, JSON.stringify({ index, id: item.id }));
    e.dataTransfer.setData('text/plain', item.displayName);
  };

  const handleInternalDragEnd = () => {
    setDraggingPinnedIndex(null);
    setInsertIndex(null);
    setIsTrashHover(false);
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 120);
  };

  const handleDockDragOver = (e: React.DragEvent) => {
    const types = Array.from(e.dataTransfer.types);
    const isInternal = types.includes(INTERNAL_DRAG_MIME) || draggingPinnedIndex !== null;
    const isExplorer = types.includes(EXPLORER_DRAG_MIME);
    const isNativeFiles = types.includes('Files');

    if (!isInternal && !isExplorer && !isNativeFiles) {
      return;
    }

    e.preventDefault();
    revealDock();

    if (isInternal) {
      e.dataTransfer.dropEffect = 'move';
      setIsExternalDragOver(false);
    } else {
      e.dataTransfer.dropEffect = 'copy';
      setIsExternalDragOver(true);
    }

    const slot = computeDropSlotIndex(e.clientX, e.clientY);
    setInsertIndex(slot);
  };

  const handleDockDragLeave = (e: React.DragEvent) => {
    if (dockRef.current && dockRef.current.contains(e.relatedTarget as Node | null)) {
      return;
    }
    setIsExternalDragOver(false);
    setInsertIndex(null);
  };

  const handleDockDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const targetSlot = insertIndex ?? settings.pinnedItems.length;
    setIsExternalDragOver(false);
    setInsertIndex(null);

    // 1. Internal reorder commit
    const internalRaw = e.dataTransfer.getData(INTERNAL_DRAG_MIME);
    if (internalRaw || draggingPinnedIndex !== null) {
      let oldIndex = draggingPinnedIndex;
      if (internalRaw) {
        try {
          const parsed = JSON.parse(internalRaw) as { index: number };
          oldIndex = parsed.index;
        } catch {
          // fallback to draggingPinnedIndex
        }
      }
      setDraggingPinnedIndex(null);
      if (typeof oldIndex === 'number' && oldIndex >= 0) {
        const adjustedTarget = targetSlot > oldIndex ? targetSlot - 1 : targetSlot;
        onReorder(oldIndex, adjustedTarget);
      }
      return;
    }

    // 2. Simulated Windows Explorer drop (single or batch)
    const explorerRaw = e.dataTransfer.getData(EXPLORER_DRAG_MIME);
    if (explorerRaw) {
      try {
        const candidates = JSON.parse(explorerRaw) as DropCandidate[];
        if (Array.isArray(candidates) && candidates.length > 0) {
          onExternalDrop(candidates, targetSlot);
          return;
        }
      } catch {
        // ignore invalid payload
      }
    }

    // 3. Real OS file drop
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const files = Array.from(e.dataTransfer.files);
      const candidates: DropCandidate[] = files.map((file) => ({
        fileName: file.name,
        sourcePath: `C:\\Users\\Gebruiker\\Downloads\\${file.name}`,
        resolvedTargetPath: `C:\\Users\\Gebruiker\\Downloads\\${file.name}`,
        isDirectory: file.type === '' && !file.name.includes('.'),
      }));
      onExternalDrop(candidates, targetSlot);
    }
  };

  const handleTrashDragOver = (e: React.DragEvent) => {
    if (draggingPinnedIndex === null && !e.dataTransfer.types.includes(INTERNAL_DRAG_MIME)) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    setIsTrashHover(true);
    setInsertIndex(null);
  };

  const handleTrashDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsTrashHover(false);
    setInsertIndex(null);

    const internalRaw = e.dataTransfer.getData(INTERNAL_DRAG_MIME);
    let idx = draggingPinnedIndex;
    if (internalRaw) {
      try {
        const parsed = JSON.parse(internalRaw) as { index: number };
        idx = parsed.index;
      } catch {
        // ignore
      }
    }
    setDraggingPinnedIndex(null);
    if (typeof idx === 'number' && settings.pinnedItems[idx]) {
      onRemovePinned(settings.pinnedItems[idx]);
    }
  };

  // Positioning classes & dynamic macOS floating edgeOffset
  const isHorizontal = settings.placement === 'Bottom' || settings.placement === 'Top';
  const containerPositionClass = isHorizontal
    ? 'left-1/2 -translate-x-1/2'
    : '-translate-y-1/2';

  const topSafeInsetPx = 28;
  const bottomSafeInsetPx = settings.showWindowsTaskbar ? 52 : 0;
  const verticalCenterOffsetPx = Math.round((topSafeInsetPx - bottomSafeInsetPx) / 2);

  const containerEdgeStyle: React.CSSProperties =
    settings.placement === 'Bottom'
      ? { bottom: `${bottomSafeInsetPx + settings.edgeOffset}px` }
      : settings.placement === 'Top'
        ? { top: `${topSafeInsetPx + settings.edgeOffset}px` }
        : settings.placement === 'Left'
          ? {
              left: `${settings.edgeOffset}px`,
              top: `calc(50% + ${verticalCenterOffsetPx}px)`,
            }
          : {
              right: `${settings.edgeOffset}px`,
              top: `calc(50% + ${verticalCenterOffsetPx}px)`,
            };

  const autoHideTransition = resolveAutoHideTransition(
    settings.autoHideDurationMs,
    settings.reducedMotion,
  );

  const autoHideTransformClass = !revealed
    ? settings.placement === 'Bottom'
      ? 'translate-y-[120%] scale-[0.96] opacity-0 pointer-events-none'
      : settings.placement === 'Top'
        ? '-translate-y-[140%] scale-[0.96] opacity-0 pointer-events-none'
        : settings.placement === 'Left'
          ? '-translate-x-[120%] scale-[0.96] opacity-0 pointer-events-none'
          : 'translate-x-[120%] scale-[0.96] opacity-0 pointer-events-none'
    : 'scale-100 opacity-100';

  const isLiquidGlass = settings.glassMaterial === 'liquid-glass';
  const isSolidMaterial = settings.glassMaterial === 'solid';

  const dockBgRgba = isLiquidGlass
    ? resolveDockSurfaceRgba(
        settings.dockTint,
        settings.customTintHex,
        Math.min(0.28, settings.opacity * 0.42),
        effectiveDark,
      )
    : resolveDockSurfaceRgba(
        settings.dockTint,
        settings.customTintHex,
        settings.opacity,
        effectiveDark,
      );

  const borderStyleClass = isExternalDragOver
    ? 'border-sky-400 ring-2 ring-sky-400/50'
    : isLiquidGlass
      ? settings.borderStyle === 'none'
        ? 'border-transparent'
        : settings.borderStyle === 'accent'
          ? 'border-sky-300/85'
          : 'border-white/70'
      : settings.borderStyle === 'none'
        ? 'border-transparent'
        : settings.borderStyle === 'crisp'
          ? 'border-slate-900/25 dark:border-white/35'
          : settings.borderStyle === 'accent'
            ? 'border-sky-500/75 dark:border-sky-400/65'
            : 'border-white/45 dark:border-white/15';

  const shadowClass = isLiquidGlass
    ? ''
    : settings.shadowIntensity === 'none'
      ? 'shadow-none'
      : settings.shadowIntensity === 'deep'
        ? 'shadow-[0_24px_60px_rgba(0,0,0,0.58)]'
        : 'shadow-[0_14px_34px_rgba(0,0,0,0.34)]';

  const liquidGlassBoxShadow =
    settings.shadowIntensity === 'none'
      ? 'inset 0 1.5px 1.5px rgba(255,255,255,0.88), inset 2px 0 6px rgba(186,230,253,0.45), inset -2.5px -1px 7px rgba(232,121,249,0.34), inset 0 -2px 7px rgba(56,189,248,0.44)'
      : settings.shadowIntensity === 'deep'
        ? '0 24px 56px rgba(2,12,34,0.48), 0 4px 16px rgba(56,189,248,0.16), inset 0 1.5px 1.5px rgba(255,255,255,0.9), inset 2px 0 7px rgba(186,230,253,0.5), inset -3px -1px 8px rgba(232,121,249,0.38), inset 0 -2px 8px rgba(56,189,248,0.48)'
        : '0 14px 36px rgba(2,12,34,0.34), 0 2px 10px rgba(56,189,248,0.12), inset 0 1.5px 1.5px rgba(255,255,255,0.88), inset 2px 0 6px rgba(186,230,253,0.45), inset -2.5px -1px 7px rgba(232,121,249,0.34), inset 0 -2px 7px rgba(56,189,248,0.44)';

  const dockPaddingStyle: React.CSSProperties = isVertical
    ? {
        paddingTop: `${settings.dockPadding + 2}px`,
        paddingBottom: `${settings.dockPadding + 2}px`,
        paddingLeft: `${settings.dockPadding}px`,
        paddingRight: `${settings.dockPadding}px`,
      }
    : {
        paddingLeft: `${settings.dockPadding + 2}px`,
        paddingRight: `${settings.dockPadding + 2}px`,
        paddingTop: `${settings.dockPadding}px`,
        paddingBottom: `${Math.max(4, settings.dockPadding - 4)}px`,
      };

  const dockSurfaceStyle: React.CSSProperties = {
    backgroundColor: dockBgRgba,
    borderRadius: `${settings.cornerRadius}px`,
    gap: `${settings.iconSpacing}px`,
    ...dockPaddingStyle,
    ...(isLiquidGlass
      ? {
          backgroundImage:
            'linear-gradient(155deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.03) 34%, rgba(125,211,252,0.07) 74%, rgba(232,121,249,0.11) 100%)',
          backdropFilter: settings.blurEnabled
            ? 'blur(6px) saturate(205%) contrast(1.07) brightness(1.09)'
            : 'saturate(180%) contrast(1.05) brightness(1.06)',
          WebkitBackdropFilter: settings.blurEnabled
            ? 'blur(6px) saturate(205%) contrast(1.07) brightness(1.09)'
            : 'saturate(180%) contrast(1.05) brightness(1.06)',
          boxShadow: liquidGlassBoxShadow,
        }
      : {}),
  };

  const transitionClass = settings.reducedMotion
    ? 'transition-none'
    : 'transition-[transform,opacity,box-shadow,border-radius,padding] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]';

  const indicatorHex = resolveIndicatorHex(settings.indicatorColor, effectiveDark);

  const renderRunningIndicator = (testId?: string) => {
    const indicatorSizeClass =
      settings.indicatorStyle === 'pill'
        ? isVertical
          ? 'w-1 h-3.5 rounded-full'
          : 'w-3.5 h-1 rounded-full'
        : settings.indicatorStyle === 'glow'
          ? isVertical
            ? 'w-1.5 h-2.5 rounded-full'
            : 'w-2.5 h-1.5 rounded-full'
          : 'w-1.5 h-1.5 rounded-full';

    return (
      <span
        data-testid={testId}
        style={{
          backgroundColor: indicatorHex,
          boxShadow:
            settings.indicatorStyle === 'glow' ? `0 0 8px ${indicatorHex}` : undefined,
        }}
        className={indicatorSizeClass}
      />
    );
  };

  const iconBgClass = settings.showIconBackgrounds
    ? effectiveDark
      ? 'bg-white/10 border border-white/15 p-1'
      : 'bg-white/60 border border-slate-900/10 p-1'
    : '';

  const innerIconSize = settings.showIconBackgrounds
    ? Math.max(28, settings.iconSize - 8)
    : settings.iconSize;

  return (
    <>
      {/* Edge sensor for Auto-Hide */}
      {settings.autoHide && !revealed && (
        <div
          onMouseEnter={revealDock}
          onDragEnter={revealDock}
          data-testid="dock-edge-trigger"
          aria-hidden="true"
          className={
            settings.placement === 'Bottom'
              ? `fixed left-1/4 right-1/4 ${settings.showWindowsTaskbar ? 'bottom-11' : 'bottom-0'} h-3 z-40`
              : settings.placement === 'Top'
                ? 'fixed left-1/4 right-1/4 top-7 h-3 z-40'
                : settings.placement === 'Left'
                  ? 'fixed top-1/4 bottom-1/4 left-0 w-3 z-40'
                  : 'fixed top-1/4 bottom-1/4 right-0 w-3 z-40'
          }
        />
      )}

      <nav
        aria-label="MacDock programma-balk"
        data-testid="floating-dock-wrapper"
        data-placement={settings.placement}
        data-auto-hide={settings.autoHide ? 'true' : 'false'}
        data-auto-hide-revealed={revealed ? 'true' : 'false'}
        data-auto-hide-duration-ms={autoHideTransition.durationMs}
        style={{
          ...containerEdgeStyle,
          transition: autoHideTransition.cssTransition,
        }}
        className={`fixed z-40 ${containerPositionClass} ${
          settings.autoHide && !settings.reducedMotion ? 'will-change-transform' : ''
        } ${autoHideTransformClass}`}
      >
        <div
          ref={dockRef}
          data-testid="floating-dock"
          data-glass-material={settings.glassMaterial}
          data-corner-radius={settings.cornerRadius}
          data-edge-offset={settings.edgeOffset}
          data-icon-spacing={settings.iconSpacing}
          data-dock-tint={settings.dockTint}
          data-border-style={settings.borderStyle}
          data-shadow-intensity={settings.shadowIntensity}
          data-indicator-style={settings.indicatorStyle}
          data-icon-backgrounds={settings.showIconBackgrounds ? 'true' : 'false'}
          onMouseEnter={revealDock}
          onMouseMove={handleDockMouseMove}
          onMouseLeave={handleDockMouseLeave}
          onDragOver={handleDockDragOver}
          onDragLeave={handleDockDragLeave}
          onDrop={handleDockDrop}
          style={dockSurfaceStyle}
          className={`relative flex items-center ${
            isVertical ? 'flex-col' : 'flex-row'
          } border ${shadowClass} ${
            !isLiquidGlass && !isSolidMaterial && settings.blurEnabled ? 'backdrop-blur-2xl' : ''
          } ${borderStyleClass} ${transitionClass}`}
        >
          {/* Optical Liquid Glass Specular & Prismatic Rim Layer */}
          {isLiquidGlass && (
            <div
              aria-hidden="true"
              data-testid="liquid-glass-sheen"
              style={{
                borderRadius: `${Math.max(0, settings.cornerRadius - 1)}px`,
                background:
                  'linear-gradient(180deg, rgba(255,255,255,0.32) 0%, rgba(255,255,255,0.05) 16%, rgba(255,255,255,0) 54%, rgba(125,211,252,0.10) 88%, rgba(232,121,249,0.15) 100%)',
                boxShadow:
                  'inset 0 1px 0 rgba(255,255,255,0.82), inset 1.5px 0 3px rgba(255,255,255,0.40), inset -2px 0 5px rgba(103,232,249,0.48)',
              }}
              className="pointer-events-none absolute inset-0 z-0"
            />
          )}

          {/* Drop hint banner when dragging from Explorer */}
          {isExternalDragOver && (
            <div
              className={`pointer-events-none absolute z-20 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium bg-sky-600 text-white shadow-lg ${
                isVertical
                  ? settings.placement === 'Left'
                    ? 'left-full ml-3 top-1/2 -translate-y-1/2'
                    : 'right-full mr-3 top-1/2 -translate-y-1/2'
                  : settings.placement === 'Top'
                    ? '-bottom-10 left-1/2 -translate-x-1/2'
                    : '-top-10 left-1/2 -translate-x-1/2'
              }`}
            >
              Laat los om vast te zetten in MacDock
            </div>
          )}

          {/* Pinned items */}
          <div
            data-testid="dock-pinned-list"
            style={{ gap: `${settings.iconSpacing}px` }}
            className={`relative z-10 flex items-center ${isVertical ? 'flex-col' : 'flex-row'}`}
          >
            {settings.pinnedItems.map((item, idx) => {
              const identity = computeCanonicalIdentity(item.targetPath, item.arguments);
              const isRunning = runningIdentities.has(identity);
              const scale = getScaleForKey(item.id);
              const liftOffset =
                scale > 1 && !settings.reducedMotion ? (scale - 1) * settings.iconSize * 0.42 : 0;
              const isBouncing = bouncingItemId === item.id && !settings.reducedMotion;
              const isBeingDragged = draggingPinnedIndex === idx;
              const showMarkerBefore = insertIndex === idx;

              const transformValue = isVertical
                ? settings.placement === 'Left'
                  ? `translateX(${liftOffset.toFixed(1)}px) scale(${scale})`
                  : `translateX(${(-liftOffset).toFixed(1)}px) scale(${scale})`
                : settings.placement === 'Top'
                  ? `translateY(${liftOffset.toFixed(1)}px) scale(${scale})`
                  : `translateY(${(-liftOffset).toFixed(1)}px) scale(${scale})`;

              return (
                <React.Fragment key={item.id}>
                  {showMarkerBefore && (
                    <div
                      data-testid="dock-insertion-marker"
                      aria-hidden="true"
                      className={`rounded-full bg-sky-400 shadow-[0_0_10px_rgba(56,189,248,0.85)] shrink-0 ${
                        isVertical ? 'w-10 h-1 my-0.5' : 'w-1 h-10 mx-0.5'
                      }`}
                    />
                  )}
                  <div className="relative flex flex-col items-center justify-center">
                    {/* Tooltip */}
                    {(hoveredKey === item.id || settings.alwaysShowLabels) && !isBeingDragged && (
                      <div
                        role="tooltip"
                        className={`pointer-events-none absolute z-50 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-medium shadow-lg border border-black/10 dark:border-white/15 bg-slate-900/95 dark:bg-slate-900/95 text-white ${
                          isVertical
                            ? settings.placement === 'Left'
                              ? 'left-full ml-3 top-1/2 -translate-y-1/2'
                              : 'right-full mr-3 top-1/2 -translate-y-1/2'
                            : settings.placement === 'Top'
                              ? '-bottom-9 left-1/2 -translate-x-1/2'
                              : '-top-9 left-1/2 -translate-x-1/2'
                        }`}
                      >
                        {item.displayName}
                        {item.broken ? ' (doel ontbreekt)' : ''}
                      </div>
                    )}

                    <button
                      ref={(node) => {
                        if (node) itemRefs.current.set(item.id, node);
                        else itemRefs.current.delete(item.id);
                      }}
                      type="button"
                      draggable
                      data-testid={`dock-item-${item.id}`}
                      aria-label={`${item.displayName}${isRunning ? ' (actief)' : ''}${
                        item.broken ? ' (verbroken snelkoppeling)' : ''
                      }`}
                      onDragStart={(e) => handleInternalDragStart(e, idx, item)}
                      onDragEnd={handleInternalDragEnd}
                      onMouseEnter={() => setHoveredKey(item.id)}
                      onMouseLeave={() => setHoveredKey((cur) => (cur === item.id ? null : cur))}
                      onClick={() => {
                        if (suppressClickRef.current) return;
                        onActivatePinned(item);
                      }}
                      onContextMenu={(e) => onOpenContextMenu(e, { type: 'pinned', item, index: idx })}
                      style={{
                        width: settings.iconSize,
                        height: settings.iconSize,
                        transform: transformValue,
                      }}
                      className={`relative rounded-xl flex items-center justify-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 cursor-pointer ${iconBgClass} ${
                        isBeingDragged ? 'opacity-35' : 'opacity-100'
                      } ${isBouncing ? 'animate-dock-bounce' : ''} ${
                        settings.reducedMotion
                          ? ''
                          : 'transition-transform duration-100 ease-out will-change-transform'
                      }`}
                    >
                      <AppIcon
                        iconId={item.iconId}
                        size={innerIconSize}
                        className={item.broken ? 'opacity-55 grayscale' : ''}
                      />
                      {item.broken && (
                        <span
                          className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center shadow"
                          aria-hidden="true"
                        >
                          <AlertTriangle className="w-2.5 h-2.5" />
                        </span>
                      )}
                    </button>

                    {/* Running indicator */}
                    <div
                      className={`flex items-center justify-center ${
                        isVertical
                          ? settings.placement === 'Right'
                            ? 'absolute -right-1.5 top-1/2 -translate-y-1/2'
                            : 'absolute -left-1.5 top-1/2 -translate-y-1/2'
                          : 'mt-1 h-1.5'
                      }`}
                      aria-hidden="true"
                    >
                      {settings.showRunningIndicators &&
                        isRunning &&
                        renderRunningIndicator(`running-dot-${item.id}`)}
                    </div>
                  </div>
                </React.Fragment>
              );
            })}

            {insertIndex === settings.pinnedItems.length && (
              <div
                data-testid="dock-insertion-marker"
                aria-hidden="true"
                className={`rounded-full bg-sky-400 shadow-[0_0_10px_rgba(56,189,248,0.85)] shrink-0 ${
                  isVertical ? 'w-10 h-1 my-0.5' : 'w-1 h-10 mx-0.5'
                }`}
              />
            )}
          </div>

          {/* Separate running unpinned apps section */}
          {settings.separateRunningSection && unpinnedRunningWindows.length > 0 && (
            <>
              <div
                aria-hidden="true"
                className={`shrink-0 bg-slate-900/20 dark:bg-white/20 ${
                  isVertical ? 'h-px w-8 my-1' : 'w-px h-9 mx-1 -mt-2'
                }`}
              />
              <div
                data-testid="dock-running-section"
                style={{ gap: `${settings.iconSpacing}px` }}
                className={`flex items-center ${isVertical ? 'flex-col' : 'flex-row'}`}
              >
                {unpinnedRunningWindows.map((win) => {
                  const key = `run-${win.id}`;
                  const scale = getScaleForKey(key);
                  const liftOffset =
                    scale > 1 && !settings.reducedMotion
                      ? (scale - 1) * settings.iconSize * 0.42
                      : 0;
                  const transformValue = isVertical
                    ? settings.placement === 'Left'
                      ? `translateX(${liftOffset.toFixed(1)}px) scale(${scale})`
                      : `translateX(${(-liftOffset).toFixed(1)}px) scale(${scale})`
                    : settings.placement === 'Top'
                  ? `translateY(${liftOffset.toFixed(1)}px) scale(${scale})`
                  : `translateY(${(-liftOffset).toFixed(1)}px) scale(${scale})`;

                  return (
                    <div key={win.id} className="relative flex flex-col items-center justify-center">
                      {(hoveredKey === key || settings.alwaysShowLabels) && (
                        <div
                          role="tooltip"
                          className={`pointer-events-none absolute z-50 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-medium shadow-lg bg-slate-900/95 text-white ${
                            isVertical
                              ? settings.placement === 'Left'
                                ? 'left-full ml-3 top-1/2 -translate-y-1/2'
                                : 'right-full mr-3 top-1/2 -translate-y-1/2'
                              : settings.placement === 'Top'
                              ? '-bottom-9 left-1/2 -translate-x-1/2'
                              : '-top-9 left-1/2 -translate-x-1/2'
                          }`}
                        >
                          {win.title} (niet vastgezet)
                        </div>
                      )}
                      <button
                        ref={(node) => {
                          if (node) itemRefs.current.set(key, node);
                          else itemRefs.current.delete(key);
                        }}
                        type="button"
                        aria-label={`${win.title} (actief, niet vastgezet)`}
                        onMouseEnter={() => setHoveredKey(key)}
                        onMouseLeave={() => setHoveredKey((cur) => (cur === key ? null : cur))}
                        onClick={() => onActivateRunningWindow(win)}
                        onContextMenu={(e) => onOpenContextMenu(e, { type: 'running', win })}
                        style={{
                          width: settings.iconSize,
                          height: settings.iconSize,
                          transform: transformValue,
                        }}
                        className={`rounded-xl flex items-center justify-center focus-visible:outline-2 focus-visible:outline-sky-400 cursor-pointer ${iconBgClass} ${
                          settings.reducedMotion
                            ? ''
                            : 'transition-transform duration-100 ease-out will-change-transform'
                        }`}
                      >
                        <AppIcon iconId={win.iconId} size={innerIconSize} />
                      </button>
                      <div
                        className={`flex items-center justify-center ${
                          isVertical
                            ? settings.placement === 'Right'
                              ? 'absolute -right-1.5 top-1/2 -translate-y-1/2'
                              : 'absolute -left-1.5 top-1/2 -translate-y-1/2'
                            : 'mt-1 h-1.5'
                        }`}
                        aria-hidden="true"
                      >
                        {settings.showRunningIndicators && renderRunningIndicator()}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* Utility anchor: Settings + Unpin/Trash drop zone */}
          <div
            aria-hidden="true"
            className={`relative z-10 shrink-0 bg-slate-900/20 dark:bg-white/25 ${
              isVertical ? 'h-px w-8 my-1' : 'w-px h-9 mx-1 -mt-2'
            }`}
          />

          <div
            style={{ gap: `${settings.iconSpacing}px` }}
            className={`relative z-10 flex items-center ${isVertical ? 'flex-col' : 'flex-row'}`}
          >
            {/* MacDock Settings icon */}
            <div className="relative flex flex-col items-center justify-center">
              {(hoveredKey === 'util-settings' || settings.alwaysShowLabels) && (
                <div
                  role="tooltip"
                  className={`pointer-events-none absolute z-50 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-medium shadow-lg bg-slate-900/95 text-white ${
                    isVertical
                      ? settings.placement === 'Left'
                        ? 'left-full ml-3 top-1/2 -translate-y-1/2'
                        : 'right-full mr-3 top-1/2 -translate-y-1/2'
                      : settings.placement === 'Top'
                              ? '-bottom-9 left-1/2 -translate-x-1/2'
                              : '-top-9 left-1/2 -translate-x-1/2'
                  }`}
                >
                  MacDock-instellingen
                </div>
              )}
              <button
                ref={(node) => {
                  if (node) itemRefs.current.set('util-settings', node);
                  else itemRefs.current.delete('util-settings');
                }}
                type="button"
                aria-label="MacDock-instellingen openen"
                onMouseEnter={() => setHoveredKey('util-settings')}
                onMouseLeave={() => setHoveredKey((cur) => (cur === 'util-settings' ? null : cur))}
                onClick={onOpenSettings}
                style={{
                  width: settings.iconSize,
                  height: settings.iconSize,
                  transform: `scale(${getScaleForKey('util-settings')})`,
                }}
                className={`rounded-xl flex items-center justify-center focus-visible:outline-2 focus-visible:outline-sky-400 cursor-pointer transition-transform duration-100 ease-out ${iconBgClass}`}
              >
                <AppIcon iconId="settings" size={innerIconSize} />
              </button>
              <div className={isVertical ? '' : 'mt-1 h-1.5'} aria-hidden="true" />
            </div>

            {/* Trash / Unpin target */}
            <div className="relative flex flex-col items-center justify-center">
              {(hoveredKey === 'util-trash' || isTrashHover || settings.alwaysShowLabels) && (
                <div
                  role="tooltip"
                  className={`pointer-events-none absolute z-50 whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-medium shadow-lg ${
                    isTrashHover ? 'bg-rose-600 text-white' : 'bg-slate-900/95 text-white'
                  } ${
                    isVertical
                      ? settings.placement === 'Left'
                        ? 'left-full ml-3 top-1/2 -translate-y-1/2'
                        : 'right-full mr-3 top-1/2 -translate-y-1/2'
                      : settings.placement === 'Top'
                              ? '-bottom-9 left-1/2 -translate-x-1/2'
                              : '-top-9 left-1/2 -translate-x-1/2'
                  }`}
                >
                  {isTrashHover ? 'Laat los om los te maken (bestand blijft behouden)' : 'Losmaken uit Dock'}
                </div>
              )}
              <button
                ref={(node) => {
                  if (node) itemRefs.current.set('util-trash', node);
                  else itemRefs.current.delete('util-trash');
                }}
                type="button"
                aria-label="Prullenbak — sleep Dock-pictogram hierheen om los te maken"
                onMouseEnter={() => setHoveredKey('util-trash')}
                onMouseLeave={() => setHoveredKey((cur) => (cur === 'util-trash' ? null : cur))}
                onDragOver={handleTrashDragOver}
                onDragLeave={() => setIsTrashHover(false)}
                onDrop={handleTrashDrop}
                onClick={onTrashClick}
                style={{
                  width: settings.iconSize,
                  height: settings.iconSize,
                  transform: `scale(${isTrashHover ? 1.18 : getScaleForKey('util-trash')})`,
                }}
                className={`rounded-xl flex items-center justify-center focus-visible:outline-2 focus-visible:outline-sky-400 cursor-pointer transition-transform duration-100 ease-out ${iconBgClass} ${
                  isTrashHover ? 'ring-2 ring-rose-500' : ''
                }`}
              >
                <AppIcon iconId="trash" size={innerIconSize} />
              </button>
              <div className={isVertical ? '' : 'mt-1 h-1.5'} aria-hidden="true" />
            </div>
          </div>
        </div>
      </nav>
    </>
  );
};
