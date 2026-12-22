import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Loader2,
  RefreshCw,
  Smartphone,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';
import {
  APK_DOWNLOAD_URL,
  AUTO_RELOAD_SECONDS,
  HTML_DOWNLOAD_URL,
  openDownloadUrl,
  type UpdateState,
} from '../utils/updater';

interface UpdateBannerProps {
  state: UpdateState;
  dismissed: boolean;
  onDismiss: () => void;
  onApplyUpdate: () => void;
  onRetryCheck: () => void;
}

export const UpdateBanner: React.FC<UpdateBannerProps> = ({
  state,
  dismissed,
  onDismiss,
  onApplyUpdate,
  onRetryCheck,
}) => {
  const readyKey = state.status === 'ready' ? (state.latestVersion ?? 'ready') : null;
  const [cancelledKey, setCancelledKey] = useState<string | null>(null);
  const [remainingByKey, setRemainingByKey] = useState<{ key: string; seconds: number } | null>(null);

  const autoCancelled = readyKey !== null && cancelledKey === readyKey;
  const countdown =
    readyKey !== null && !dismissed && !autoCancelled
      ? remainingByKey?.key === readyKey
        ? remainingByKey.seconds
        : AUTO_RELOAD_SECONDS
      : null;

  // Tick automatic reload countdown via timeout callback (avoids synchronous setState in effect)
  useEffect(() => {
    if (readyKey === null || dismissed || autoCancelled || countdown === null) return;
    const delay = countdown <= 0 ? 0 : 1000;
    const timer = window.setTimeout(() => {
      if (countdown <= 0) {
        onApplyUpdate();
      } else {
        setRemainingByKey({ key: readyKey, seconds: countdown - 1 });
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [readyKey, dismissed, autoCancelled, countdown, onApplyUpdate]);

  if (dismissed) return null;

  // Background silent checks shouldn't flash banners unless user clicked manually
  if (state.status === 'idle') return null;
  if ((state.status === 'checking' || state.status === 'up-to-date' || state.status === 'error') && !state.manualCheck) {
    return null;
  }

  const handleCancelAndDismiss = () => {
    if (readyKey !== null) setCancelledKey(readyKey);
    onDismiss();
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed right-4 bottom-4 z-50 w-[min(360px,calc(100vw-2rem))] rounded-xl border border-white/12 bg-[#262421]/95 p-3.5 text-[#eae8e3] shadow-2xl backdrop-blur animate-coach-slide"
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 shrink-0">
          {state.status === 'checking' && (
            <Loader2 className="h-5 w-5 animate-spin text-[#81b64c]" />
          )}
          {state.status === 'downloading' && (
            <Download className="h-5 w-5 animate-bounce text-[#81b64c]" />
          )}
          {state.status === 'ready' && (
            <Sparkles className="h-5 w-5 text-[#81b64c]" />
          )}
          {state.status === 'available' && (
            <Download className="h-5 w-5 text-[#f7c631]" />
          )}
          {state.status === 'apk-available' && (
            <Smartphone className="h-5 w-5 text-[#1baca6]" />
          )}
          {state.status === 'up-to-date' && (
            <CheckCircle2 className="h-5 w-5 text-[#81b64c]" />
          )}
          {state.status === 'error' && (
            <WifiOff className="h-5 w-5 text-[#e06c75]" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-bold text-white">
              {state.status === 'checking' && 'Checking for updates…'}
              {state.status === 'downloading' &&
                `Downloading update${state.latestVersion ? ` v${state.latestVersion}` : ''}…`}
              {state.status === 'ready' &&
                `Update v${state.latestVersion ?? ''} installed`}
              {state.status === 'available' &&
                `New version v${state.latestVersion ?? ''} available`}
              {state.status === 'apk-available' &&
                `App update v${state.apkVersion ?? state.latestVersion ?? ''} available`}
              {state.status === 'up-to-date' &&
                `You're up to date (v${state.currentVersion})`}
              {state.status === 'error' && 'Could not check for updates'}
            </p>
            <button
              onClick={handleCancelAndDismiss}
              className="rounded p-0.5 text-[#76726c] transition hover:bg-white/8 hover:text-white cursor-pointer"
              aria-label="Dismiss update notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {state.status === 'downloading' && (
            <div className="mt-2">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1a1917]">
                <div
                  className="h-full rounded-full bg-[#81b64c] transition-all duration-200"
                  style={{ width: `${Math.max(8, state.progressPct ?? 25)}%` }}
                />
              </div>
              <p className="mt-1 text-[11px] text-[#9a968f]">
                {typeof state.progressPct === 'number'
                  ? `${state.progressPct}% complete · verifying integrity`
                  : 'Applying automatically in the background'}
              </p>
            </div>
          )}

          {state.status === 'ready' && (
            <>
              <p className="mt-1 text-[11px] text-[#b5b1a8]">
                {autoCancelled
                  ? 'Changes will apply automatically the next time you open the app.'
                  : countdown !== null && countdown > 0
                    ? `Reloading automatically in ${countdown}s…`
                    : 'Reloading…'}
              </p>
              {state.notes && (
                <p className="mt-1 line-clamp-2 text-[11px] text-[#9a968f]">{state.notes}</p>
              )}
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  onClick={onApplyUpdate}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#81b64c] px-2.5 py-1.5 text-[11px] font-bold text-[#141d0b] transition hover:bg-[#93c95c] cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" />
                  Reload now
                </button>
                <button
                  onClick={handleCancelAndDismiss}
                  className="rounded-lg bg-[#302e2b] px-2.5 py-1.5 text-[11px] font-semibold text-[#d4d1ca] transition hover:bg-[#3d3a35] cursor-pointer"
                >
                  Later
                </button>
              </div>
            </>
          )}

          {state.status === 'available' && (
            <>
              <p className="mt-1 text-[11px] text-[#b5b1a8]">
                Current v{state.currentVersion} → v{state.latestVersion}.
                {state.source === 'standalone'
                  ? ' Download the updated standalone HTML file.'
                  : ' Download the latest version from GitHub.'}
              </p>
              {state.notes && (
                <p className="mt-1 line-clamp-2 text-[11px] text-[#9a968f]">{state.notes}</p>
              )}
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <button
                  onClick={() => openDownloadUrl(state.htmlUrl || HTML_DOWNLOAD_URL)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#81b64c] px-2.5 py-1.5 text-[11px] font-bold text-[#141d0b] transition hover:bg-[#93c95c] cursor-pointer"
                >
                  <Download className="h-3 w-3" />
                  Download HTML
                </button>
                <button
                  onClick={() => openDownloadUrl(state.apkUrl || APK_DOWNLOAD_URL)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#302e2b] px-2.5 py-1.5 text-[11px] font-semibold text-[#d4d1ca] transition hover:bg-[#3d3a35] cursor-pointer"
                >
                  <Smartphone className="h-3 w-3" />
                  Get APK
                </button>
              </div>
            </>
          )}

          {state.status === 'apk-available' && (
            <>
              <p className="mt-1 text-[11px] text-[#b5b1a8]">
                A newer Android APK wrapper is available with native improvements.
              </p>
              {state.notes && (
                <p className="mt-1 line-clamp-2 text-[11px] text-[#9a968f]">{state.notes}</p>
              )}
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  onClick={() => openDownloadUrl(state.apkUrl || APK_DOWNLOAD_URL)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1baca6] px-2.5 py-1.5 text-[11px] font-bold text-[#0c1f1e] transition hover:bg-[#22c4bd] cursor-pointer"
                >
                  <Download className="h-3 w-3" />
                  Download APK
                </button>
                <button
                  onClick={onDismiss}
                  className="rounded-lg bg-[#302e2b] px-2.5 py-1.5 text-[11px] font-semibold text-[#d4d1ca] transition hover:bg-[#3d3a35] cursor-pointer"
                >
                  Later
                </button>
              </div>
            </>
          )}

          {state.status === 'error' && (
            <>
              <p className="mt-1 text-[11px] text-[#9a968f]">
                {state.errorMessage || 'Check your internet connection and try again.'}
              </p>
              <button
                onClick={onRetryCheck}
                className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[#302e2b] px-2.5 py-1 text-[11px] font-semibold text-[#d4d1ca] transition hover:bg-[#3d3a35] cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" />
                Retry
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
