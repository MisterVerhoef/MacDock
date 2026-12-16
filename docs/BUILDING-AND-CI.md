# Building, Testing & GitHub Actions CI

This guide covers developing the web configurator, running tests, compiling the C# and Rust Windows executables locally, and how the automated GitHub Actions release pipeline works.

---

## 1. Web Configurator & Unit Tests

Install dependencies and run the development server:

```bash
npm install
npm run dev
```

Run the TypeScript unit test suite (covers dock math, drop validation, multi-monitor placement, ZIP CRC-32/integrity, strict C# 5.0 validation, Rust file checks, and CI workflow verification):

```bash
npx --yes tsx --test src/core/dockEngine.test.ts src/core/zipBuilder.test.ts
```

Typecheck and build the production web bundle:

```bash
npm run lint
npm run build
```

---

## 2. Exporting Native Windows Sources Locally

Use the export script to materialize the generated C# and Rust source trees on disk:

```bash
# Export both C# and Rust projects
npx --yes tsx scripts/export-windows-sources.ts --target=all --out=.ci-export

# Or export a single target
npx --yes tsx scripts/export-windows-sources.ts --target=csharp --out=.ci-export
npx --yes tsx scripts/export-windows-sources.ts --target=rust --out=.ci-export
```

---

## 3. Compiling the C# Executable Locally (Windows 11, Zero SDK)

The C# build intentionally targets **C# 5.0 / `.NET Framework 4.8`** so any Windows 11 PC can compile `MacDock.exe` with the built-in compiler (`%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe`).

### Via Installer Script
Extract the exported C# ZIP (or run from `.ci-export/csharp`) and double-click `Installeer-MacDock.bat`.

### Via PowerShell
```powershell
$fw = Join-Path $env:WINDIR "Microsoft.NET\Framework64\v4.0.30319"
& "$fw\csc.exe" `
  /nologo /optimize+ /target:winexe /platform:x64 /codepage:65001 `
  /win32manifest:".ci-export\csharp\src\MacDock.App\app.manifest" `
  /out:"MacDock.exe" `
  /r:"$fw\System.dll" `
  /r:"$fw\System.Core.dll" `
  /r:"$fw\System.Drawing.dll" `
  /r:"$fw\System.Windows.Forms.dll" `
  /r:"$fw\System.Xaml.dll" `
  /r:"$fw\System.Runtime.Serialization.dll" `
  /r:"$fw\WPF\WindowsBase.dll" `
  /r:"$fw\WPF\PresentationCore.dll" `
  /r:"$fw\WPF\PresentationFramework.dll" `
  ".ci-export\csharp\installer\MacDockNative.cs"
```

### Strict C# 5.0 Rules for Contributors
When editing `src/data/winuiTemplates.ts` (`installer/MacDockNative.cs`), avoid C# 6+ / .NET Core-only syntax—the test suite in `src/core/zipBuilder.test.ts` rejects:
- Nullable reference types (`string?`), interpolated strings (`$"..."`), null-conditional operators (`?.`), expression-bodied members / lambdas (`=>`)
- Inline `out var` or `out Type name` call-site declarations, `is null` / `is not null`, `using var`
- `.NET Core`-only APIs (`Math.Clamp`, `System.Text.Json`, 3-arg `File.Move(..., true)`)

---

## 4. Compiling & Testing the Rust Executable Locally (Windows 11)

Install Rust via [https://rustup.rs](https://rustup.rs) (with Visual Studio C++ Build Tools), then from `.ci-export/rust`:

```powershell
# Run Rust unit tests
cargo test

# Build optimized x64 Windows release binary
cargo build --release --target x86_64-pc-windows-msvc
```

The resulting executable is written to:
```text
target\x86_64-pc-windows-msvc\release\macdock.exe
```

---

## 5. Automated GitHub Actions Pipeline

The workflow at `.github/workflows/build-windows-exe.yml` runs automatically on:
- Every push to `main` or `master`
- Every version tag matching `v*` (e.g., `v1.2.0`)
- Pull requests targeting `main` or `master` (builds and uploads artifacts without publishing a release)
- Manual runs via **Actions → Run workflow** (`workflow_dispatch`)

### Pipeline Jobs
1. **`build-csharp`** (`windows-latest`):
   - Exports C# sources via `scripts/export-windows-sources.ts --target=csharp`
   - Compiles `MacDock.exe` with `.NET Framework 4.8` `csc.exe`
   - Packages `MacDock-CSharp-Windows11.zip` (executable + `Herstel-Windows-Taakbalk.bat` + README)
   - Uploads the `MacDock-CSharp-Windows11` Actions Artifact
2. **`build-rust`** (`windows-latest`):
   - Exports Rust sources via `scripts/export-windows-sources.ts --target=rust`
   - Runs `cargo test` and `cargo build --release --target x86_64-pc-windows-msvc`
   - Packages `MacDock-Rust.exe` and `MacDock-Rust-Windows11.zip`
   - Uploads the `MacDock-Rust-Windows11` Actions Artifact
3. **`publish-release`** (`ubuntu-latest`, skipped on PRs):
   - Downloads both artifacts and generates `SHA256SUMS.txt`
   - On `main`/`master` pushes, force-updates the rolling **`latest`** tag and GitHub Release
   - On `v*` tag pushes, creates a versioned GitHub Release for that tag

### Downloading Build Outputs
- **GitHub Releases**: Always contains `MacDock.exe`, `MacDock-CSharp-Windows11.zip`, `MacDock-Rust.exe`, `MacDock-Rust-Windows11.zip`, and `SHA256SUMS.txt`.
- **GitHub Actions Artifacts**: Available on every workflow run (including pull requests) under the run's **Artifacts** section.
