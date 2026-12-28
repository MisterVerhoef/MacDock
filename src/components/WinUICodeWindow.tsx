import React, { useMemo, useState } from 'react';
import { Check, Copy, Cpu, Download, FileCode2, Flame, FolderArchive, Terminal } from 'lucide-react';
import type { DockSettings } from '../core/types';
import { buildWinUIProjectFiles } from '../data/winuiTemplates';
import { buildRustProjectFiles } from '../data/rustTemplates';
import { buildBloodProjectFiles } from '../data/bloodTemplates';
import { buildZipArchive } from '../core/zipBuilder';

type ExportTarget = 'csharp' | 'rust' | 'blood';

interface WinUICodeWindowProps {
  settings: DockSettings;
  onDownloadComplete?: (fileName: string, fileCount: number) => void;
}

export const WinUICodeWindow: React.FC<WinUICodeWindowProps> = ({
  settings,
  onDownloadComplete,
}) => {
  const [target, setTarget] = useState<ExportTarget>('csharp');
  const csharpFiles = useMemo(() => buildWinUIProjectFiles(settings), [settings]);
  const rustFiles = useMemo(() => buildRustProjectFiles(settings), [settings]);
  const bloodFiles = useMemo(() => buildBloodProjectFiles(settings), [settings]);
  const files = target === 'rust' ? rustFiles : target === 'blood' ? bloodFiles : csharpFiles;

  const [activePathByTarget, setActivePathByTarget] = useState<Record<ExportTarget, string>>({
    csharp: csharpFiles[0].path,
    rust: rustFiles[0].path,
    blood: bloodFiles[0].path,
  });
  const [copied, setCopied] = useState(false);
  const [zipDownloaded, setZipDownloaded] = useState(false);

  const activePath = activePathByTarget[target];
  const activeFile = files.find((f) => f.path === activePath) ?? files[0];

  const handleSelectTarget = (nextTarget: ExportTarget) => {
    setTarget(nextTarget);
    setCopied(false);
    setZipDownloaded(false);
  };

  const handleSelectFile = (path: string) => {
    setActivePathByTarget((prev) => ({ ...prev, [target]: path }));
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback not needed
    }
  };

  const handleDownloadFile = () => {
    const fallbackName =
      target === 'rust' ? 'main.rs' : target === 'blood' ? 'main.blood' : 'MacDock.cs';
    const fileName = activeFile.path.split('/').pop() ?? fallbackName;
    const blob = new Blob([activeFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const zipName =
    target === 'rust'
      ? 'MacDock-Rust-Windows11.zip'
      : target === 'blood'
        ? 'MacDock-Blood-Windows11.zip'
        : 'MacDock-Windows11.zip';
  const rootFolder =
    target === 'rust'
      ? 'MacDock-Rust-Windows11'
      : target === 'blood'
        ? 'MacDock-Blood-Windows11'
        : 'MacDock-Windows11';

  const handleDownloadFullZip = () => {
    const zipBytes = buildZipArchive(
      files.map((f) => ({
        path: `${rootFolder}/${f.path}`,
        content: f.content,
      })),
    );
    const blob = new Blob([zipBytes], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = zipName;
    a.click();
    URL.revokeObjectURL(url);

    setZipDownloaded(true);
    onDownloadComplete?.(zipName, files.length);
    window.setTimeout(() => setZipDownloaded(false), 3000);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      {/* Edition Switcher Bar (C# vs Pure Rust vs Pure Blood Experimental) */}
      <div className="px-4 py-2.5 border-b border-slate-200/80 dark:border-white/10 bg-slate-100/70 dark:bg-slate-950/70 flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Kies Windows-editie"
          className="inline-flex flex-wrap items-center gap-0.5 p-0.5 rounded-lg bg-slate-200/80 dark:bg-white/10"
        >
          <button
            type="button"
            role="tab"
            aria-selected={target === 'csharp'}
            data-testid="export-tab-csharp"
            onClick={() => handleSelectTarget('csharp')}
            className={`px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              target === 'csharp'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            C# · Direct 1-klik (geen SDK)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={target === 'rust'}
            data-testid="export-tab-rust"
            onClick={() => handleSelectTarget('rust')}
            className={`px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              target === 'rust'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Puur Rust (Win32 + Direct2D)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={target === 'blood'}
            data-testid="export-tab-blood"
            onClick={() => handleSelectTarget('blood')}
            className={`px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              target === 'blood'
                ? 'bg-white dark:bg-slate-800 text-rose-700 dark:text-rose-300 shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Puur Blood (Win32 FFI · Experimenteel)
          </button>
        </div>

        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          {target === 'rust'
            ? 'Cargo + GitHub Actions (.exe + latest Release) · deelt settings.json'
            : target === 'blood'
              ? 'anomalyco/blood (0.x pre-alpha) · aparte GitHub Actions workflow · deelt settings.json'
              : 'Ingebouwde .NET 4.8 compiler · GitHub Actions (.exe + latest Release)'}
        </span>
      </div>

      {/* Primary Windows Package Action Banner */}
      <div className="px-4 py-3.5 border-b border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-slate-900/70 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="font-display text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            {target === 'rust' ? (
              <Cpu className="w-4 h-4 text-amber-500 shrink-0" />
            ) : target === 'blood' ? (
              <Flame className="w-4 h-4 text-rose-500 shrink-0" />
            ) : (
              <Terminal className="w-4 h-4 text-sky-500 shrink-0" />
            )}
            <span>
              {target === 'rust'
                ? 'MacDock in Puur Rust (Raw Win32 + Direct2D + DirectComposition)'
                : target === 'blood'
                  ? 'MacDock in Puur Blood (Directe Win32 FFI · Experimenteel)'
                  : 'Installeer MacDock.exe op Windows 11 (geen SDK nodig)'}
            </span>
          </div>
          {target === 'rust' ? (
            <div className="text-xs text-slate-600 dark:text-slate-300 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>1. Download Cargo-project</span>
              <span aria-hidden="true">·</span>
              <span>
                2. Draai <code className="font-mono text-amber-600 dark:text-amber-400">cargo build --release</code>
              </span>
              <span aria-hidden="true">·</span>
              <span>3. Of push naar GitHub voor automatische MacDock-Rust.exe + latest Release</span>
            </div>
          ) : target === 'blood' ? (
            <div className="text-xs text-slate-600 dark:text-slate-300 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>1. Download Blood-pakket</span>
              <span aria-hidden="true">·</span>
              <span>
                2. Draai <code className="font-mono text-rose-600 dark:text-rose-400">blood test</code> /{' '}
                <code className="font-mono text-rose-600 dark:text-rose-400">blood build --release</code>
              </span>
              <span aria-hidden="true">·</span>
              <span>3. Aparte GitHub Actions workflow (los van C#/Rust releases)</span>
            </div>
          ) : (
            <div className="text-xs text-slate-600 dark:text-slate-300 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>1. Download de ZIP</span>
              <span aria-hidden="true">·</span>
              <span>
                2. Dubbelklik <code className="font-mono text-sky-600 dark:text-sky-400">Installeer-MacDock.bat</code>
              </span>
              <span aria-hidden="true">·</span>
              <span>3. Of push naar GitHub voor automatische MacDock.exe + latest Release</span>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleDownloadFullZip}
          data-testid="download-windows-zip"
          className={`h-9 px-4 rounded-xl text-white text-xs font-semibold flex items-center gap-2 shadow-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${
            target === 'rust'
              ? 'bg-amber-600 hover:bg-amber-500 focus-visible:outline-amber-500'
              : target === 'blood'
                ? 'bg-rose-600 hover:bg-rose-500 focus-visible:outline-rose-500'
                : 'bg-sky-600 hover:bg-sky-500 focus-visible:outline-sky-500'
          }`}
        >
          {zipDownloaded ? (
            <Check className="w-4 h-4" />
          ) : (
            <FolderArchive className="w-4 h-4" />
          )}
          <span>
            {zipDownloaded ? 'ZIP gedownload!' : `Download ${zipName}`}
          </span>
        </button>
      </div>

      {/* Solution Explorer + Code Inspector */}
      <div className="flex-1 min-h-0 flex flex-col sm:flex-row">
        <aside className="sm:w-64 shrink-0 border-b sm:border-b-0 sm:border-r border-slate-200/80 dark:border-white/10 p-3 bg-slate-50/50 dark:bg-slate-950/40 overflow-y-auto mac-scroll">
          <div className="px-2 pb-2 text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>
              {target === 'rust'
                ? 'Rust Cargo-project'
                : target === 'blood'
                  ? 'Puur Blood-project'
                  : 'Windows 11 pakket'}
            </span>
            <span className="font-mono tabular-nums">{files.length} bestanden</span>
          </div>
          <div className="space-y-1">
            {files.map((file) => {
              const active = file.path === activeFile.path;
              const fileName = file.path.split('/').pop();
              const dir = file.path.includes('/')
                ? file.path.slice(0, file.path.lastIndexOf('/'))
                : 'Hoofdmap';
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => handleSelectFile(file.path)}
                  className={`w-full px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer flex items-start gap-2 ${
                    active
                      ? target === 'rust'
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : target === 'blood'
                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/8'
                  }`}
                >
                  <FileCode2 className="w-3.5 h-3.5 mt-0.5 shrink-0 opacity-80" />
                  <div className="min-w-0">
                    <div className="text-xs font-mono font-medium truncate">{fileName}</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      {dir}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Code Viewer */}
        <div className="flex-1 min-w-0 flex flex-col bg-slate-950 text-slate-100">
          <div className="px-4 py-2.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-3 bg-slate-900/70">
            <div className="min-w-0">
              <div className="font-mono text-xs text-slate-100 truncate">{activeFile.path}</div>
              <div className="text-[11px] text-slate-400 truncate">{activeFile.summary}</div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopy}
                className="h-7 px-2.5 rounded-md bg-white/10 hover:bg-white/15 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copied ? 'Gekopieerd' : 'Kopieer'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadFile}
                className="h-7 px-2.5 rounded-md bg-white/10 hover:bg-white/15 text-slate-100 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Los bestand</span>
              </button>
            </div>
          </div>
          <pre className="flex-1 p-4 overflow-auto mac-scroll font-mono text-[12px] leading-relaxed text-slate-200 select-text">
            <code>{activeFile.content}</code>
          </pre>
        </div>
      </div>
    </div>
  );
};
