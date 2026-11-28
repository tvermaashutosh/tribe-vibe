import fs from 'node:fs';
import path from 'node:path';
import { MpvDaemonSupervisor } from '../playback/mpvDaemonSupervisor.js';
import { spawnAndCollect } from '../core/spawnAndCollect.js';
import { MPV_BINARY, YTDLP_BINARY } from '../core/constants.js';

// Runs a fixed set of read-only checks and returns plain results — no
// commands are ever executed on the user's behalf. Each check reports a
// copy-pasteable fix instead, since deciding to run brew/pipx/etc. is a call
// only the user should make.

// Scans PATH directly rather than relying on `which -a` (not present on
// Windows, and this stays consistent across all three platforms).
export function findAllOnPath(binaryName, platform) {
  const pathDirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  const executableName = `${binaryName}${platform.getExecutableExtension()}`;
  const found = [];
  const realPaths = new Set();
  for (const dir of pathDirs) {
    const candidate = path.join(dir, executableName);
    if (!fs.existsSync(candidate)) continue;
    const realPath = fs.realpathSync(candidate);
    if (realPaths.has(realPath)) continue;
    realPaths.add(realPath);
    found.push(candidate);
  }
  return found;
}

// yt-dlp's own -U output — parsed even when it exits non-zero (a
// pip/brew-managed install refuses to self-update but still prints both
// version lines first, which is exactly what's useful here).
export function parseUpdateOutput(output) {
  const currentMatch = output.match(/Current version:\s*(?:stable@)?(\S+)/i);
  const latestMatch = output.match(/Latest version:\s*(?:stable@)?(\S+)/i);
  const blockedBySelfUpdateGuard = /installed .* with pip|wheel from PyPi/i.test(output);
  return {
    current: currentMatch ? currentMatch[1] : null,
    latest: latestMatch ? latestMatch[1] : null,
    blockedBySelfUpdateGuard,
  };
}

export function checkWritableDir(name, dir) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.accessSync(dir, fs.constants.W_OK);
    return { name, status: 'success', message: `Writable: ${dir}` };
  } catch (err) {
    return { name, status: 'error', message: `Not writable: ${dir} (${err.message})`, fix: `Check permissions on ${dir}` };
  }
}

export async function checkMpv(platform) {
  const versionResult = await spawnAndCollect(MPV_BINARY, ['--version']);
  if (versionResult.code === null) {
    return {
      name: MPV_BINARY,
      status: 'error',
      message: 'mpv is not installed, or not on PATH.',
      fix: platform.getInstallInstructions(),
      missing: true,
    };
  }
  const firstLine = versionResult.stdout.split('\n')[0] || 'unknown version';
  return { name: MPV_BINARY, status: 'success', message: `Found: ${firstLine}` };
}

// Distinct from mpv/yt-dlp: the app fully works without a hotkey daemon
// (tv -pause still runs fine typed by hand), so this is a warning, not an
// error — you just lose the ability to bind it to a physical key. Best-effort
// on Windows: AutoHotkey's own installer doesn't reliably add it to PATH the
// way scoop's shim convention does for everything else here, so a false
// "not found" is possible there even on a real install.
export async function checkHotkeyTool(platform) {
  const toolName = platform.getHotkeyToolName();
  const installs = findAllOnPath(toolName, platform);
  if (installs.length === 0) {
    return {
      name: toolName,
      status: 'warning',
      message: `${toolName} is not installed, or not on PATH — hotkeys (tv -pause and friends) won't be bindable to a key without it.`,
      fix: platform.getInstallInstructions(),
      missing: true,
    };
  }
  return { name: toolName, status: 'success', message: `Found: ${installs[0]}` };
}

async function checkMpvDaemon(platform) {
  const alive = await new MpvDaemonSupervisor(platform).isRunning();
  return alive
    ? { name: 'mpv daemon', status: 'success', message: 'Reachable — already running in the background.' }
    : { name: 'mpv daemon', status: 'success', message: 'Not running yet — starts automatically the first time you play something.' };
}

export async function checkYtDlp(platform) {
  const installs = findAllOnPath(YTDLP_BINARY, platform);
  if (installs.length === 0) {
    return {
      name: YTDLP_BINARY,
      status: 'error',
      message: 'yt-dlp is not installed, or not on PATH.',
      fix: platform.getInstallInstructions(),
      missing: true,
    };
  }

  const versionResult = await spawnAndCollect(YTDLP_BINARY, ['--version']);
  const currentVersion = versionResult.stdout.trim() || 'unknown';

  if (installs.length > 1) {
    const versions = await Promise.all(
      installs.map(async (install) => {
        const result = await spawnAndCollect(install, ['--version']);
        return { install, version: result.stdout.trim() || 'unknown' };
      }),
    );
    const otherVersions = versions.slice(1).map(({ install, version }) => `${install} (${version})`).join(', ');
    return {
      name: YTDLP_BINARY,
      status: 'warning',
      message: `Found ${installs.length} copies on PATH (using: ${installs[0]} — ${currentVersion}); other copies: ${otherVersions}.`,
      fix: `PATH order selects the first copy. Remove or reorder older installations if needed.`,
    };
  }

  const updateResult = await spawnAndCollect(YTDLP_BINARY, ['-U']);
  const { latest, blockedBySelfUpdateGuard } = parseUpdateOutput(`${updateResult.stdout}\n${updateResult.stderr}`);

  if (latest && latest !== currentVersion) {
    return {
      name: YTDLP_BINARY,
      status: 'warning',
      message: `Current version ${currentVersion} — a newer version (${latest}) is available.`,
      fix: blockedBySelfUpdateGuard
        ? `Installed via a package manager that blocks self-update — try: pipx install yt-dlp --force (or ${platform.getYtDlpUpgradeInstructions()})`
        : 'Run: yt-dlp -U',
    };
  }

  return { name: YTDLP_BINARY, status: 'success', message: `Current version ${currentVersion} — up to date.` };
}

export async function runDiagnostics(platform) {
  return Promise.all([
    checkMpv(platform),
    checkYtDlp(platform),
    checkHotkeyTool(platform),
    checkMpvDaemon(platform),
    checkWritableDir('Config directory', platform.getConfigDir()),
    checkWritableDir('Audio cache directory', platform.getCacheDir()),
    checkWritableDir('Downloads directory', platform.getDownloadsDir()),
  ]);
}
