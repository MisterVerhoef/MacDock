import type { DockSettings } from '../core/types';
import { buildBloodCoreFiles } from './blood/coreFiles';
import { buildBloodWin32Files } from './blood/win32Files';

export interface BloodProjectFile {
  path: string;
  language: 'blood' | 'markdown' | 'yaml' | 'batch';
  summary: string;
  content: string;
}

export function buildBloodProjectFiles(settings: DockSettings): BloodProjectFile[] {
  return [
    ...buildBloodCoreFiles(settings),
    ...buildBloodWin32Files(),
    {
      path: '.github/workflows/build-blood.yml',
      language: 'yaml',
      summary:
        'Zelfstandige experimentele GitHub Actions workflow voor Blood toolchain-installatie, blood test en bron-ZIP artifact',
      content: `name: Build MacDock Blood (Experimental)

on:
  workflow_dispatch:
  push:
    branches: [ main, master ]

permissions:
  contents: read

jobs:
  verify-blood:
    name: Verify Pure Blood Package (Ubuntu + Blood Toolchain)
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Install clang and lld prerequisites
        run: |
          sudo apt-get update
          sudo apt-get install -y clang lld curl

      - name: Install official Blood toolchain (experimental)
        id: install_blood
        continue-on-error: true
        run: |
          curl -fsSLO https://github.com/anomalyco/blood/raw/HEAD/tools/install/install.sh
          sh install.sh
          echo "$HOME/.blood/bin" >> "$GITHUB_PATH"
          echo "$HOME/.local/bin" >> "$GITHUB_PATH"

      - name: Run Blood tests when compiler is available
        if: steps.install_blood.outcome == 'success'
        continue-on-error: true
        run: |
          if command -v blood >/dev/null 2>&1; then
            blood --version
            blood test
          else
            echo "Blood CLI niet in PATH gevonden na installatie; sla blood test over."
          fi

      - name: Package MacDock Blood Experimental ZIP
        run: |
          mkdir -p dist
          zip -r dist/MacDock-Blood-Windows11.zip \
            README-BLOOD.md \
            AGENTS.md \
            package.blood \
            Herstel-Windows-Taakbalk.bat \
            src/

      - name: Upload Blood Experimental Artifact
        uses: actions/upload-artifact@v4
        with:
          name: MacDock-Blood-Windows11
          path: dist/MacDock-Blood-Windows11.zip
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
