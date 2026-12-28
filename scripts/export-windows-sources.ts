import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_SETTINGS } from '../src/data/seedData';
import { buildWinUIProjectFiles } from '../src/data/winuiTemplates';
import { buildRustProjectFiles } from '../src/data/rustTemplates';
import { buildBloodProjectFiles } from '../src/data/bloodTemplates';

type ExportTarget = 'csharp' | 'rust' | 'blood' | 'all';

interface ExportFile {
  path: string;
  content: string;
}

function parseArgs(argv: string[]): { target: ExportTarget; outDir: string } {
  let target: ExportTarget = 'all';
  let outDir = '.ci-export';

  for (const arg of argv) {
    if (arg.startsWith('--target=')) {
      const value = arg.slice('--target='.length).toLowerCase();
      if (value === 'csharp' || value === 'rust' || value === 'blood' || value === 'all') {
        target = value;
      } else {
        throw new Error(
          `Unsupported --target value: ${value}. Expected csharp, rust, blood, or all.`,
        );
      }
    } else if (arg.startsWith('--out=')) {
      const value = arg.slice('--out='.length).trim();
      if (value) {
        outDir = value;
      }
    }
  }

  return { target, outDir };
}

function writeFiles(baseDir: string, files: ExportFile[]): number {
  fs.rmSync(baseDir, { recursive: true, force: true });
  fs.mkdirSync(baseDir, { recursive: true });

  for (const file of files) {
    const normalized = file.path.replace(/\\/g, '/').replace(/^\/+/, '');
    if (normalized.split('/').includes('..')) {
      throw new Error(`Unsafe export path rejected: ${file.path}`);
    }
    const destination = path.join(baseDir, normalized);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, file.content, 'utf8');
  }

  return files.length;
}

function main() {
  const { target, outDir } = parseArgs(process.argv.slice(2));
  const resolvedOut = path.resolve(process.cwd(), outDir);

  if (target === 'csharp' || target === 'all') {
    const csharpFiles = buildWinUIProjectFiles(DEFAULT_SETTINGS);
    const count = writeFiles(path.join(resolvedOut, 'csharp'), csharpFiles);
    console.log(`Exported ${count} C# Windows files to ${path.join(outDir, 'csharp')}`);
  }

  if (target === 'rust' || target === 'all') {
    const rustFiles = buildRustProjectFiles(DEFAULT_SETTINGS);
    const count = writeFiles(path.join(resolvedOut, 'rust'), rustFiles);
    console.log(`Exported ${count} Rust Windows files to ${path.join(outDir, 'rust')}`);
  }

  if (target === 'blood' || target === 'all') {
    const bloodFiles = buildBloodProjectFiles(DEFAULT_SETTINGS);
    const count = writeFiles(path.join(resolvedOut, 'blood'), bloodFiles);
    console.log(`Exported ${count} Blood Windows files to ${path.join(outDir, 'blood')}`);
  }
}

main();
