import type { DockSettings } from '../core/types';
import { buildRustCoreFiles } from './rust/coreFiles';
import { buildRustRenderCoreFiles } from './rust/renderCoreFiles';
import { buildRustRenderWindowsFiles } from './rust/renderWindowsFiles';
import { buildRustWin32Files } from './rust/win32Files';

export interface RustProjectFile {
  path: string;
  language: 'rust' | 'toml' | 'yaml' | 'xml' | 'batch' | 'markdown';
  summary: string;
  content: string;
}

export function buildRustProjectFiles(settings: DockSettings): RustProjectFile[] {
  return [
    ...buildRustCoreFiles(settings),
    ...buildRustWin32Files(),
    ...buildRustRenderCoreFiles(),
    ...buildRustRenderWindowsFiles(),
    {
      path: '.github/workflows/build-windows.yml',
      language: 'yaml',
      summary:
        'GitHub Actions workflow op windows-latest voor cargo test, release .exe Artifact en automatische latest Release bij elke push',
      content: `name: Build MacDock Rust (Windows 11)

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
  group: macdock-rust-\${{ github.ref }}
  cancel-in-progress: true

jobs:
  build-windows:
    name: Build Rust MacDock-Rust.exe (Windows 11)
    runs-on: windows-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4
        with:
          fetch-depth: 0

      - name: Install Rust MSVC toolchain
        uses: dtolnay/rust-toolchain@stable
        with:
          targets: x86_64-pc-windows-msvc

      - name: Cache Cargo dependencies
        uses: Swatinem/rust-cache@v2

      - name: Run unit tests
        run: cargo test

      - name: Build Windows 11 release executable
        run: cargo build --release --target x86_64-pc-windows-msvc

      - name: Package MacDock-Rust.exe & ZIP
        shell: pwsh
        run: |
          New-Item -ItemType Directory -Force -Path dist/zip-stage | Out-Null
          Copy-Item "target/x86_64-pc-windows-msvc/release/macdock.exe" "dist/MacDock-Rust.exe"
          Copy-Item "dist/MacDock-Rust.exe" "dist/zip-stage/MacDock-Rust.exe"
          Copy-Item "Herstel-Windows-Taakbalk.bat" "dist/zip-stage/Herstel-Windows-Taakbalk.bat"
          Copy-Item "README-RUST.md" "dist/zip-stage/README-RUST.md"
          Compress-Archive -Path "dist/zip-stage/*" -DestinationPath "dist/MacDock-Rust-Windows11.zip" -Force

      - name: Upload Rust Windows .exe Artifact
        uses: actions/upload-artifact@v4
        with:
          name: MacDock-Rust-Windows11
          path: |
            dist/MacDock-Rust.exe
            dist/MacDock-Rust-Windows11.zip

      - name: Prepare release tag
        if: github.event_name != 'pull_request'
        id: meta
        shell: bash
        run: |
          SHORT_SHA="\${GITHUB_SHA::7}"
          if [[ "\${GITHUB_REF}" == refs/tags/v* ]]; then
            TAG="\${GITHUB_REF_NAME}"
            TITLE="MacDock Rust voor Windows 11 (\${TAG})"
          else
            TAG="latest"
            TITLE="MacDock Rust voor Windows 11 — Nieuwste build (\${SHORT_SHA})"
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
            dist/MacDock-Rust.exe
            dist/MacDock-Rust-Windows11.zip
`,
    },
    {
      path: 'Herstel-Windows-Taakbalk.bat',
      language: 'batch',
      summary: 'Zelfstandig noodherstel-script dat alle Windows 11-taakbalken direct weer zichtbaar maakt',
      content: `@echo off
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -Command "Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public class TbRestore { [DllImport(\\"user32.dll\\", CharSet=CharSet.Auto)] public static extern IntPtr FindWindow(string cls, string title); [DllImport(\\"user32.dll\\", CharSet=CharSet.Auto)] public static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string cls, string title); [DllImport(\\"user32.dll\\")] public static extern bool ShowWindow(IntPtr h, int cmd); }'; $p = [TbRestore]::FindWindow('Shell_TrayWnd', $null); if ($p -ne [IntPtr]::Zero) { [void][TbRestore]::ShowWindow($p, 5) }; $s = [IntPtr]::Zero; while ($true) { $s = [TbRestore]::FindWindowEx([IntPtr]::Zero, $s, 'Shell_SecondaryTrayWnd', $null); if ($s -eq [IntPtr]::Zero) { break }; [void][TbRestore]::ShowWindow($s, 5) }"
echo Windows 11-taakbalk hersteld.
pause
`,
    },
  ];
}
