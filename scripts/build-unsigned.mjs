#!/usr/bin/env node
/**
 * Builds an installable Sokuji for this machine with no code signing: no Apple Developer ID, no notarization, no
 * Windows certificate. For local and fork builds; signed releases still come from CI (.github/workflows/build.yml).
 *
 *   npm run dist:unsigned
 *
 * - macOS: electron-builder, zip + pkg for this machine's arch, with `mac.identity` null and notarization off. The
 *   afterPack hook (scripts/electron-builder-fuses.js) ad-hoc signs the bundle, which Apple Silicon needs to launch
 *   it at all. Gatekeeper still flags the download: open it with right-click > Open, or
 *   `xattr -dr com.apple.quarantine /Applications/Sokuji.app`.
 * - Linux: electron-builder, AppImage + deb for this machine's arch (nothing is signed on Linux).
 * - Windows: Electron Forge's Squirrel installer, the Windows path upstream ships; it has no certificate configured,
 *   so it is unsigned. SmartScreen warns on first run ("More info" > "Run anyway").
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

const isWindows = process.platform === 'win32';
const arch = process.arch === 'arm64' ? 'arm64' : 'x64';

function run(command, args) {
  console.log(`\n[build-unsigned] ${command} ${args.join(' ')}`);
  const result = spawnSync(command, args, { stdio: 'inherit', env, shell: isWindows });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const NO_SIGNING = ['--publish', 'never', '-c.mac.identity=null', '-c.mac.notarize=false', '-c.directories.output=out/unsigned'];

switch (process.platform) {
  case 'darwin':
    run('npm', ['run', 'build']);
    run('npx', ['electron-builder', '--mac', 'zip', 'pkg', `--${arch}`, ...NO_SIGNING]);
    break;
  case 'linux':
    run('npm', ['run', 'build']);
    run('npx', ['electron-builder', '--linux', 'AppImage', 'deb', `--${arch}`, ...NO_SIGNING]);
    break;
  case 'win32':
    // `make` runs the renderer build itself.
    run('npm', ['run', 'make', '--', `--arch=${arch}`]);
    break;
  default:
    console.error(`[build-unsigned] Unsupported platform: ${process.platform}`);
    process.exit(1);
}

console.log(`\n[build-unsigned] Done: ${isWindows ? 'out/make' : 'out/unsigned'}`);
