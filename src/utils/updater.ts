export const APP_REPO_URL = 'https://github.com/SyedRafidulcoder/chess-game-review';
export const VERSION_MANIFEST_URL =
  'https://raw.githubusercontent.com/SyedRafidulcoder/chess-game-review/main/version.json';
export const HTML_DOWNLOAD_URL =
  'https://github.com/SyedRafidulcoder/chess-game-review/raw/main/chess-review.html';
export const APK_DOWNLOAD_URL =
  'https://github.com/SyedRafidulcoder/chess-game-review/raw/main/ChessReview.apk';

export const CURRENT_VERSION: string =
  typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.1.0';

export const AUTO_RELOAD_SECONDS = 4;

export interface VersionManifest {
  version: string;
  apkVersion?: string;
  apkVersionCode?: number;
  buildTime?: string;
  htmlUrl?: string;
  htmlDownloadUrl?: string;
  htmlSha256?: string;
  htmlSize?: number;
  apkUrl?: string;
  notes?: string;
}

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'downloading'
  | 'ready'
  | 'available'
  | 'apk-available'
  | 'error';

export type UpdateSource = 'native' | 'web' | 'standalone';

export interface UpdateState {
  status: UpdateStatus;
  source: UpdateSource;
  currentVersion: string;
  latestVersion?: string;
  apkVersion?: string;
  notes?: string;
  htmlUrl?: string;
  apkUrl?: string;
  progressPct?: number;
  errorMessage?: string;
  checkedAt?: number;
  manualCheck?: boolean;
}

export interface AndroidUpdaterBridge {
  getStatus: () => string;
  getCurrentVersion: () => string;
  getApkVersionCode: () => number;
  getApkVersionName: () => string;
  checkForUpdates: (manual: boolean) => void;
  applyUpdate: () => void;
  openExternalUrl: (url: string) => void;
}

declare global {
  interface Window {
    AndroidUpdater?: AndroidUpdaterBridge;
    __onNativeUpdateEvent?: (payloadJson: string) => void;
  }
}

export function getNativeBridge(): AndroidUpdaterBridge | null {
  if (typeof window === 'undefined') return null;
  return window.AndroidUpdater ?? null;
}

export function detectUpdateSource(): UpdateSource {
  if (getNativeBridge()) return 'native';
  if (typeof window !== 'undefined' && (window.location.protocol === 'http:' || window.location.protocol === 'https:')) {
    return 'web';
  }
  return 'standalone';
}

export function getInstalledVersion(): string {
  const bridge = getNativeBridge();
  if (bridge) {
    try {
      const v = bridge.getCurrentVersion();
      if (v) return v;
    } catch {
      // fall through to build-time constant
    }
  }
  return CURRENT_VERSION;
}

/**
 * Compares two dotted version strings (e.g. "1.2.0" vs "1.10").
 * Returns > 0 if a > b, < 0 if a < b, 0 if equal.
 */
export function compareVersions(a: string, b: string): number {
  const cleanA = a.trim().replace(/^v/i, '').split('-')[0];
  const cleanB = b.trim().replace(/^v/i, '').split('-')[0];
  const partsA = cleanA.split('.').map((p) => Number.parseInt(p, 10) || 0);
  const partsB = cleanB.split('.').map((p) => Number.parseInt(p, 10) || 0);
  const len = Math.max(partsA.length, partsB.length);
  for (let i = 0; i < len; i++) {
    const numA = partsA[i] ?? 0;
    const numB = partsB[i] ?? 0;
    if (numA !== numB) return numA > numB ? 1 : -1;
  }
  return 0;
}

function isLocalhostHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

export function isValidHttpsUrl(url: string | undefined): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function openDownloadUrl(url: string): void {
  if (!isValidHttpsUrl(url)) return;
  const bridge = getNativeBridge();
  if (bridge) {
    try {
      bridge.openExternalUrl(url);
      return;
    } catch {
      // fall back to window.open
    }
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function applyNativeUpdateAndReload(): void {
  const bridge = getNativeBridge();
  if (bridge) {
    try {
      bridge.applyUpdate();
      return;
    } catch {
      // fall through
    }
  }
  window.location.reload();
}

async function fetchManifest(url: string, timeoutMs = 10000): Promise<VersionManifest> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const sep = url.includes('?') ? '&' : '?';
    const res = await fetch(`${url}${sep}t=${Date.now()}`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = (await res.json()) as Partial<VersionManifest>;
    if (!data || typeof data.version !== 'string' || !data.version.trim()) {
      throw new Error('Invalid version manifest');
    }
    return data as VersionManifest;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function checkWebOrStandaloneUpdate(manual: boolean): Promise<UpdateState> {
  const source = detectUpdateSource();
  const currentVersion = getInstalledVersion();

  try {
    // When running on a hosted web origin (not localhost/app.local), check same-origin first
    // so auto-reload only fires if the server itself actually serves the newer build.
    if (source === 'web' && !isLocalhostHost()) {
      try {
        const localManifest = await fetchManifest('./version.json', 6000);
        if (compareVersions(localManifest.version, currentVersion) > 0) {
          const reloadKey = `chess-review-reloaded-${localManifest.version}`;
          if (!window.sessionStorage.getItem(reloadKey)) {
            return {
              status: 'ready',
              source: 'web',
              currentVersion,
              latestVersion: localManifest.version,
              notes: localManifest.notes,
              htmlUrl: isValidHttpsUrl(localManifest.htmlDownloadUrl)
                ? localManifest.htmlDownloadUrl
                : HTML_DOWNLOAD_URL,
              apkUrl: isValidHttpsUrl(localManifest.apkUrl) ? localManifest.apkUrl : APK_DOWNLOAD_URL,
              checkedAt: Date.now(),
              manualCheck: manual,
            };
          }
        }
      } catch {
        // Same-origin version.json not present; fall back to GitHub manifest check
      }
    }

    const remote = await fetchManifest(VERSION_MANIFEST_URL, 10000);
    if (compareVersions(remote.version, currentVersion) > 0) {
      return {
        status: 'available',
        source,
        currentVersion,
        latestVersion: remote.version,
        apkVersion: remote.apkVersion,
        notes: remote.notes,
        htmlUrl: isValidHttpsUrl(remote.htmlDownloadUrl)
          ? remote.htmlDownloadUrl
          : isValidHttpsUrl(remote.htmlUrl)
            ? remote.htmlUrl
            : HTML_DOWNLOAD_URL,
        apkUrl: isValidHttpsUrl(remote.apkUrl) ? remote.apkUrl : APK_DOWNLOAD_URL,
        checkedAt: Date.now(),
        manualCheck: manual,
      };
    }

    return {
      status: 'up-to-date',
      source,
      currentVersion,
      latestVersion: remote.version,
      checkedAt: Date.now(),
      manualCheck: manual,
    };
  } catch (err) {
    return {
      status: 'error',
      source,
      currentVersion,
      errorMessage:
        err instanceof Error
          ? err.name === 'AbortError'
            ? 'Update check timed out'
            : err.message
          : 'Could not check for updates',
      checkedAt: Date.now(),
      manualCheck: manual,
    };
  }
}

export function markWebVersionReloadAttempted(version: string): void {
  try {
    window.sessionStorage.setItem(`chess-review-reloaded-${version}`, '1');
  } catch {
    // ignore storage errors
  }
}

export function parseNativeUpdatePayload(
  payloadJson: string,
  fallbackVersion: string
): UpdateState | null {
  try {
    const raw = JSON.parse(payloadJson) as Partial<UpdateState> & {
      apkVersionCode?: number;
    };
    const status: UpdateStatus = raw.status ?? 'idle';
    return {
      status,
      source: 'native',
      currentVersion: raw.currentVersion || fallbackVersion,
      latestVersion: raw.latestVersion,
      apkVersion: raw.apkVersion,
      notes: raw.notes,
      htmlUrl: isValidHttpsUrl(raw.htmlUrl) ? raw.htmlUrl : HTML_DOWNLOAD_URL,
      apkUrl: isValidHttpsUrl(raw.apkUrl) ? raw.apkUrl : APK_DOWNLOAD_URL,
      progressPct: typeof raw.progressPct === 'number' ? raw.progressPct : undefined,
      errorMessage: raw.errorMessage,
      checkedAt: typeof raw.checkedAt === 'number' ? raw.checkedAt : Date.now(),
      manualCheck: Boolean(raw.manualCheck),
    };
  } catch {
    return null;
  }
}
