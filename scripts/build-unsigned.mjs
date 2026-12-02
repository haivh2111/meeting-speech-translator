#!/usr/bin/env node
/**
 * Builds installable, unsigned Sokuji packages: no Apple Developer ID, no notarization, no Windows certificate. For
 * local and fork builds; signed releases still come from CI (.github/workflows/build.yml).
 *
 *   npm run dist:unsigned                 # this machine's platform
 *   npm run dist:unsigned -- linux win    # other platforms too (x64), through Docker
 *
 * Output: out/unsigned/ (macOS), out/unsigned-linux/, out/unsigned-win/.
 *
 * - macOS (on a Mac only): zip + pkg for this machine's arch, `mac.identity` null and notarization off. The capture
 *   helper (sokuji-audio-host, `npm run build:audio-host`, needs Xcode's swiftc) is built first: without it, choosing
 *   one application as the source of "Translation I hear" fails to start. The afterPack hook
 *   (scripts/electron-builder-fuses.js) ad-hoc signs the bundle, which Apple Silicon needs to launch it at all. The
 *   pkg also installs the SokujiVirtualAudio driver.
 * - Linux: AppImage + deb (x64). Nothing is signed on Linux. On a non-Linux host it runs in Docker
 *   (electronuserland/builder), since the AppImage tools are x86_64 Linux binaries.
 * - Windows: a portable .exe and a zip (x64), unsigned. On a non-Windows host it runs in Docker
 *   (electronuserland/builder:wine). No NSIS installer here: building one runs it under Wine, which crashes under the
 *   x86 emulation an Apple Silicon Mac gives Docker. Releases build Windows with Forge on a Windows runner. Its
 *   capture helper needs MSVC, so a Windows package built elsewhere has none: there, "Translation I hear" works with
 *   "All system audio" as its source, not with one application.
 *
 * Every signing variable is removed from the environment first, so a certificate or Apple credential set in the
 * shell cannot half-enable signing (electron-builder refuses a partial APPLE_API_* set, and an empty CSC_LINK breaks
 * the pkg target).
 */
import { spawnSync } from 'node:child_process';

const SIGNING_ENV = [
  'CSC_LINK', 'CSC_KEY_PASSWORD', 'CSC_NAME', 'CSC_KEYCHAIN',
  'CSC_INSTALLER_LINK', 'CSC_INSTALLER_KEY_PASSWORD',
  'WIN_CSC_LINK', 'WIN_CSC_KEY_PASSWORD',
  'APPLE_ID', 'APPLE_APP_SPECIFIC_PASSWORD', 'APPLE_TEAM_ID',
  'APPLE_API_KEY', 'APPLE_API_KEY_ID', 'APPLE_API_ISSUER',
  'APPLE_KEYCHAIN', 'APPLE_KEYCHAIN_PROFILE',
];

const env = { ...process.env, CSC_IDENTITY_AUTO_DISCOVERY: 'false' };
for (const key of SIGNING_ENV) delete env[key];

const host = process.platform === 'darwin' ? 'mac' : process.platform === 'win32' ? 'win' : 'linux';
const hostArch = process.arch === 'arm64' ? 'arm64' : 'x64';
const requested = process.argv.slice(2).filter((a) => ['mac', 'linux', 'win'].includes(a));
const targets = requested.length > 0 ? [...new Set(requested)] : [host];

if (targets.includes('mac') && host !== 'mac') {
  console.error('[build-unsigned] macOS packages can only be built on a Mac.');
  process.exit(1);
}

function run(command, args) {
  console.log(`\n[build-unsigned] ${command} ${args.join(' ')}`);
  const result = spawnSync(command, args, { stdio: 'inherit', env, shell: process.platform === 'win32' });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

/** electron-builder for `platformArgs`, here or (cross-platform) in the electron-builder Docker image. */
function electronBuilder(platformArgs, image) {
  const args = ['--publish', 'never', '-c.mac.identity=null', '-c.mac.notarize=false', ...platformArgs];
  if (!image) {
    run('npx', ['electron-builder', ...args]);
    return;
  }
  const quoted = args.map((a) => `'${a.replace(/'/g, `'\\''`)}'`).join(' ');
  run('docker', [
    'run', '--rm', '--platform', 'linux/amd64',
    '-v', `${process.cwd()}:/project`, '-v', 'sokuji-eb-cache:/root/.cache', '-w', '/project',
    '-e', 'CSC_IDENTITY_AUTO_DISCOVERY=false',
    image, 'bash', '-c', `npx electron-builder ${quoted}`,
  ]);
}

run('npm', ['run', 'build']);

for (const target of targets) {
  if (target === 'mac') {
    run('npm', ['run', 'build:audio-host']);
    electronBuilder(['--mac', 'zip', 'pkg', `--${hostArch}`, '-c.directories.output=out/unsigned']);
  } else if (target === 'linux') {
    electronBuilder(['--linux', 'AppImage', 'deb', '--x64', '-c.directories.output=out/unsigned-linux'],
      host === 'linux' ? null : 'electronuserland/builder:20');
  } else {
    if (host !== 'win') {
      console.warn('\n[build-unsigned] Windows built off Windows: no capture helper (it needs MSVC). "Translation I hear" '
        + 'works there with "All system audio" as its source, not with one application.');
    }
    electronBuilder([
      '--win', 'portable', 'zip', '--x64', '-c.directories.output=out/unsigned-win', '-c.win.icon=assets/icon.ico',
      '-c.portable.artifactName=${productName}-${version}-${arch}-portable.${ext}',
      '-c.win.artifactName=${productName}-${version}-${arch}-win.${ext}',
    ], host === 'win' ? null : 'electronuserland/builder:wine');
  }
}

console.log(`\n[build-unsigned] Done: ${targets.map((t) => (t === 'mac' ? 'out/unsigned' : `out/unsigned-${t}`)).join(', ')}`);
