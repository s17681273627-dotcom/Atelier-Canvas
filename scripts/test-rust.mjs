import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const run = (command, argv, options = {}) => spawnSync(command, argv, { stdio: 'inherit', windowsHide: true, ...options });
if (process.platform !== 'win32') {
  process.exit(run('cargo', ['test', '--manifest-path', 'src-tauri/Cargo.toml', ...args]).status ?? 1);
}

// Tauri embeds Common Controls v6 in app.exe, but Cargo's test executables
// otherwise load v5 and cannot resolve the dialog plugin's TaskDialogIndirect.
const compiled = run('cargo', ['test', '--manifest-path', 'src-tauri/Cargo.toml', '--no-run', '--message-format=json', ...args], { stdio: ['inherit', 'pipe', 'inherit'], encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
if (compiled.status !== 0) process.exit(compiled.status ?? 1);
const artifacts = compiled.stdout.trim().split(/\r?\n/).map(line => JSON.parse(line));
const executables = artifacts.filter(row => row.reason === 'compiler-artifact' && row.profile?.test && row.executable).map(row => row.executable);
if (!executables.length) throw new Error('Cargo did not produce a test executable');
const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'atelier-rust-test-'));
const manifest = path.join(directory, 'test.manifest');
fs.writeFileSync(manifest, '<assembly xmlns="urn:schemas-microsoft-com:asm.v1" manifestVersion="1.0"><dependency><dependentAssembly><assemblyIdentity type="win32" name="Microsoft.Windows.Common-Controls" version="6.0.0.0" processorArchitecture="*" publicKeyToken="6595b64144ccf1df" language="*" /></dependentAssembly></dependency></assembly>');
let status = 0;
try {
  for (const rawExecutable of executables) {
    const executable = rawExecutable.startsWith('\\\\?\\') ? rawExecutable.slice(4) : rawExecutable;
    const embed = run('powershell.exe', ['-NoProfile', '-Command', '$ErrorActionPreference="Stop"; $mt = Get-ChildItem "${env:ProgramFiles(x86)}/Windows Kits/10/bin/*/x64/mt.exe" | Sort-Object FullName -Descending | Select-Object -First 1 -ExpandProperty FullName; if (!$mt) { throw "Windows SDK mt.exe is required" }; & $mt -nologo -manifest $env:ATELIER_TEST_MANIFEST "-outputresource:$($env:ATELIER_TEST_EXE);#1"; exit $LASTEXITCODE'], { env: { ...process.env, ATELIER_TEST_MANIFEST: manifest, ATELIER_TEST_EXE: executable } });
    if (embed.status !== 0) { status = embed.status ?? 1; break; }
  }
  if (status === 0) {
    // Run the manifest-patched executables directly; invoking `cargo test` again
    // can re-link over the patched binaries in newer Rust versions and drop ComCtl v6.
    const sep = args.indexOf('--');
    const binaryArgs = sep >= 0 ? args.slice(sep + 1) : [];
    for (const rawExecutable of executables) {
      const executable = rawExecutable.startsWith('\\\\?\\') ? rawExecutable.slice(4) : rawExecutable;
      const execResult = run(executable, binaryArgs);
      if (execResult.status !== 0) {
        status = execResult.status ?? 1;
        break;
      }
    }
  }
} finally {
  fs.unlinkSync(manifest);
  fs.rmdirSync(directory);
}
process.exit(status);
