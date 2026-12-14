import React, { useState } from 'react';
import { AlertTriangle, Check, Terminal as TerminalIcon, X } from 'lucide-react';
import type { DesktopWindowInstance, DockItem } from '../core/types';
import { computeCanonicalIdentity } from '../core/dockEngine';
import { AppIcon } from './AppIcons';

export const TerminalAppView: React.FC<{ pinnedCount: number; placement: string }> = ({
  pinnedCount,
  placement,
}) => {
  const [history, setHistory] = useState<string[]>([
    'Windows PowerShell 7.5 — MacDock Shell Integratie',
    'Typ "help", "macdock status" of "clear".',
  ]);
  const [input, setInput] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cmd = input.trim();
    if (!cmd) return;
    const lower = cmd.toLowerCase();

    if (lower === 'clear' || lower === 'cls') {
      setHistory([]);
      setInput('');
      return;
    }

    let reply = `Opdracht "${cmd}" uitgevoerd (simulatie). Typ "help" voor opties.`;
    if (lower === 'help') {
      reply = 'Beschikbaar: macdock status, explorer check, clear';
    } else if (lower.startsWith('macdock')) {
      reply = `MacDock actief · ${pinnedCount} vastgezette apps · Plaatsing: ${placement} · Explorer.exe intact`;
    } else if (lower.startsWith('explorer')) {
      reply = 'explorer.exe draait normaal (PID 4812). Geen shell-injectie aanwezig.';
    }

    setHistory((prev) => [...prev, `PS C:\\Users\\Gebruiker> ${cmd}`, reply]);
    setInput('');
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-slate-950 text-slate-100 font-mono text-xs p-4">
      <div className="flex-1 overflow-y-auto mac-scroll space-y-1.5 select-text">
        {history.map((line, idx) => (
          <div
            key={idx}
            className={
              line.startsWith('PS ') ? 'text-sky-400' : 'text-slate-300 leading-relaxed'
            }
          >
            {line}
          </div>
        ))}
      </div>
      <form onSubmit={handleSubmit} className="mt-3 pt-2 border-t border-white/10 flex items-center gap-2">
        <TerminalIcon className="w-3.5 h-3.5 text-sky-400 shrink-0" />
        <span className="text-sky-400 shrink-0">PS&gt;</span>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          aria-label="PowerShell opdracht invoeren"
          placeholder="Typ macdock status..."
          className="flex-1 bg-transparent text-slate-100 focus:outline-none placeholder:text-slate-600"
        />
      </form>
    </div>
  );
};

export const NotesAppView: React.FC = () => {
  const [text, setText] = useState<string>(() => {
    try {
      return (
        window.localStorage.getItem('macdock-notes-draft') ||
        'MacDock voor Windows 11 — Checklist\n\n• Sleep .exe en .lnk uit Verkenner naar de Dock\n• Versleep pictogrammen in de Dock om volgorde aan te passen\n• Rechtermuisklik op elk pictogram voor eigenschappen en losmaken\n• Gebruik Ctrl+Shift+R als noodherstel voor de Windows-taakbalk'
      );
    } catch {
      return '';
    }
  });

  const handleChange = (next: string) => {
    setText(next);
    try {
      window.localStorage.setItem('macdock-notes-draft', next);
    } catch {
      // ignore storage failure
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col p-4 bg-amber-50/50 dark:bg-slate-900">
      <textarea
        value={text}
        onChange={(e) => handleChange(e.target.value)}
        aria-label="Notities bewerken"
        className="flex-1 w-full resize-none bg-transparent text-sm leading-relaxed text-slate-800 dark:text-slate-100 focus:outline-none select-text"
      />
    </div>
  );
};

export const CalculatorAppView: React.FC = () => {
  const [display, setDisplay] = useState('0');
  const [stored, setStored] = useState<number | null>(null);
  const [op, setOp] = useState<string | null>(null);
  const [resetNext, setResetNext] = useState(false);

  const pressDigit = (d: string) => {
    if (resetNext || display === '0') {
      setDisplay(d);
      setResetNext(false);
    } else {
      setDisplay(display + d);
    }
  };

  const compute = (a: number, b: number, operator: string): number => {
    if (operator === '+') return a + b;
    if (operator === '-') return a - b;
    if (operator === '×') return a * b;
    if (operator === '÷') return b === 0 ? 0 : a / b;
    return b;
  };

  const pressOp = (nextOp: string) => {
    const current = Number(display);
    if (stored !== null && op && !resetNext) {
      const res = compute(stored, current, op);
      setDisplay(String(Number(res.toFixed(6))));
      setStored(res);
    } else {
      setStored(current);
    }
    setOp(nextOp);
    setResetNext(true);
  };

  const pressEquals = () => {
    if (stored === null || !op) return;
    const res = compute(stored, Number(display), op);
    setDisplay(String(Number(res.toFixed(6))));
    setStored(null);
    setOp(null);
    setResetNext(true);
  };

  const clear = () => {
    setDisplay('0');
    setStored(null);
    setOp(null);
    setResetNext(false);
  };

  const keys = [
    ['C', '÷'],
    ['7', '8', '9', '×'],
    ['4', '5', '6', '-'],
    ['1', '2', '3', '+'],
    ['0', '.', '='],
  ];

  return (
    <div className="flex-1 p-4 flex flex-col justify-between bg-slate-950 text-white">
      <div
        data-testid="calculator-display"
        className="px-3 py-4 rounded-xl bg-slate-900 text-right font-mono text-3xl font-semibold tabular-nums truncate"
      >
        {display}
      </div>
      <div className="grid grid-cols-4 gap-2 mt-3">
        {keys.flat().map((key) => {
          const isWide = key === '0' || key === 'C';
          const isOp = ['÷', '×', '-', '+', '='].includes(key);
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                if (key === 'C') clear();
                else if (key === '=') pressEquals();
                else if (isOp) pressOp(key);
                else if (key === '.') {
                  if (!display.includes('.')) setDisplay(`${display}.`);
                } else pressDigit(key);
              }}
              className={`h-11 rounded-xl font-mono text-sm font-semibold transition-colors cursor-pointer ${
                isWide ? 'col-span-2' : ''
              } ${
                isOp
                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                  : key === 'C'
                    ? 'bg-slate-700 hover:bg-slate-600 text-white'
                    : 'bg-slate-800 hover:bg-slate-700 text-white'
              }`}
            >
              {key}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export const GenericAppView: React.FC<{ win: DesktopWindowInstance }> = ({ win }) => (
  <div className="flex-1 p-6 flex flex-col justify-between">
    <div className="flex items-start gap-4">
      <AppIcon iconId={win.iconId} size={52} />
      <div className="min-w-0">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
          {win.title}
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Actief Windows 11-venster gekoppeld aan de MacDock-indicator.
        </p>
        <div className="mt-4 pt-3 border-t border-slate-200/80 dark:border-white/10 space-y-1.5 text-xs">
          <div className="text-slate-500 dark:text-slate-400">Uitvoerbaar doelpad</div>
          <div className="font-mono text-[11px] text-slate-800 dark:text-slate-200 break-all">
            {win.targetPath}
          </div>
        </div>
      </div>
    </div>
    <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-4 border-t border-slate-200/70 dark:border-white/10">
      Klik nogmaals op het pictogram in de Dock om dit venster te minimaliseren of terug te halen.
    </div>
  </div>
);

interface ItemPropertiesDialogProps {
  item: DockItem;
  onClose: () => void;
  onRepairPath: (itemId: string, newPath: string) => void;
}

export const ItemPropertiesDialog: React.FC<ItemPropertiesDialogProps> = ({
  item,
  onClose,
  onRepairPath,
}) => {
  const [targetDraft, setTargetDraft] = useState(item.targetPath);
  const canonical = computeCanonicalIdentity(item.targetPath, item.arguments);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Eigenschappen van ${item.displayName}`}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100"
      >
        <div className="px-5 py-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <AppIcon iconId={item.iconId} size={34} />
            <div>
              <h3 className="font-display text-sm font-semibold">{item.displayName}</h3>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {item.kind} · Positie #{item.order + 1}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Sluit eigenschappen"
            className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {item.broken && (
            <div className="p-3 rounded-xl bg-amber-500/12 border border-amber-500/30 text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                Het oorspronkelijke doelbestand ontbreekt. Pas het doelpad hieronder aan om deze
                snelkoppeling te herstellen.
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="prop-target-path"
              className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1"
            >
              Doelpad (TargetPath)
            </label>
            <input
              id="prop-target-path"
              type="text"
              value={targetDraft}
              onChange={(e) => setTargetDraft(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-slate-950 font-mono text-[11px] text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          {item.arguments && (
            <div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                Opstartargumenten
              </div>
              <div className="font-mono text-[11px] text-slate-800 dark:text-slate-200 break-all">
                {item.arguments}
              </div>
            </div>
          )}

          <div>
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
              Canonieke identiteit (duplicaatcontrole)
            </div>
            <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300 break-all">
              {canonical}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            Sluiten
          </button>
          <button
            type="button"
            onClick={() => {
              onRepairPath(item.id, targetDraft.trim() || item.targetPath);
              onClose();
            }}
            className="h-8 px-3.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Pad opslaan</span>
          </button>
        </div>
      </div>
    </div>
  );
};
