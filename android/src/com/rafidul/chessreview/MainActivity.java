package com.rafidul.chessreview;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.webkit.DownloadListener;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

public class MainActivity extends Activity {
    private static final String APP_ORIGIN = "https://app.local/";
    private static final String APP_INDEX_URL = "https://app.local/index.html";
    private static final String VERSION_MANIFEST_URL =
            "https://raw.githubusercontent.com/SyedRafidulcoder/chess-game-review/main/version.json";
    private static final String DEFAULT_APK_URL =
            "https://github.com/SyedRafidulcoder/chess-game-review/raw/main/ChessReview.apk";
    private static final String BUNDLE_FILE_NAME = "chess-review.html";
    private static final String BUNDLE_VERSION_FILE = "bundle-version.txt";
    private static final int MAX_BUNDLE_BYTES = 25 * 1024 * 1024;
    private static final int MAX_MANIFEST_BYTES = 256 * 1024;
    private static final long AUTO_CHECK_COOLDOWN_MS = 15L * 60L * 1000L;

    private WebView web;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean checking = new AtomicBoolean(false);

    private volatile long lastCheckMs = 0L;
    private volatile String bundledVersion = "1.1.0";
    private volatile int apkVersionCode = 2;
    private volatile String apkVersionName = "1.1";
    private volatile String latestStatusJson = "{}";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        loadApkInfo();
        bundledVersion = readBundledVersion();
        pruneStaleCachedBundle();

        latestStatusJson = buildStatusJson("idle", getActiveVersion(), null, null, null, null, -1, null, false);

        web = new WebView(this);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);

        web.addJavascriptInterface(new UpdaterBridge(), "AndroidUpdater");
        web.setWebChromeClient(new WebChromeClient());
        web.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent, String contentDisposition,
                                        String mimetype, long contentLength) {
                openExternalHttpsUrl(url);
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri != null && uri.toString().startsWith(APP_ORIGIN)) {
                    return serveAppHtml();
                }
                return null;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return false;
                String url = uri.toString();
                if (url.startsWith(APP_ORIGIN)) return false;
                if (url.startsWith("https://") || url.startsWith("http://")) {
                    openExternalHttpsUrl(url);
                    return true;
                }
                return false;
            }
        });

        setContentView(web);
        web.loadUrl(APP_INDEX_URL);

        // Kick off silent automatic update check shortly after launch
        mainHandler.postDelayed(new Runnable() {
            @Override
            public void run() {
                startUpdateCheck(false);
            }
        }, 1500L);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (lastCheckMs > 0L && (System.currentTimeMillis() - lastCheckMs) > AUTO_CHECK_COOLDOWN_MS) {
            startUpdateCheck(false);
        }
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) {
            web.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        mainHandler.removeCallbacksAndMessages(null);
        executor.shutdownNow();
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    private void loadApkInfo() {
        try {
            PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
            apkVersionCode = info.versionCode;
            if (info.versionName != null && !info.versionName.trim().isEmpty()) {
                apkVersionName = info.versionName.trim();
            }
        } catch (Exception ignored) {
            // keep defaults
        }
    }

    private File getCachedBundleFile() {
        return new File(getFilesDir(), BUNDLE_FILE_NAME);
    }

    private File getCachedVersionFile() {
        return new File(getFilesDir(), BUNDLE_VERSION_FILE);
    }

    private String readBundledVersion() {
        try (InputStream is = getAssets().open("version.json")) {
            byte[] data = readAllBytes(is, MAX_MANIFEST_BYTES);
            JSONObject obj = new JSONObject(new String(data, StandardCharsets.UTF_8));
            String v = obj.optString("version", "").trim();
            if (!v.isEmpty()) return v;
        } catch (Exception ignored) {
            // fallback below
        }
        return "1.1.0";
    }

    private String readCachedVersion() {
        File vf = getCachedVersionFile();
        if (!vf.exists() || !vf.isFile()) return null;
        try (FileInputStream fis = new FileInputStream(vf)) {
            byte[] data = readAllBytes(fis, 1024);
            String v = new String(data, StandardCharsets.UTF_8).trim();
            return v.isEmpty() ? null : v;
        } catch (Exception ignored) {
            return null;
        }
    }

    private void pruneStaleCachedBundle() {
        File bundle = getCachedBundleFile();
        String cachedVer = readCachedVersion();
        if (bundle.exists() && (cachedVer == null || compareVersions(cachedVer, bundledVersion) <= 0)) {
            // Bundled APK is at least as new as the cached OTA bundle
            //noinspection ResultOfMethodCallIgnored
            bundle.delete();
            //noinspection ResultOfMethodCallIgnored
            getCachedVersionFile().delete();
        }
    }

    private boolean isUsingCachedBundle() {
        File bundle = getCachedBundleFile();
        if (!bundle.exists() || bundle.length() < 1024L) return false;
        String cachedVer = readCachedVersion();
        return cachedVer != null && compareVersions(cachedVer, bundledVersion) > 0;
    }

    private String getActiveVersion() {
        if (isUsingCachedBundle()) {
            String v = readCachedVersion();
            if (v != null) return v;
        }
        return bundledVersion;
    }

    private WebResourceResponse serveAppHtml() {
        try {
            InputStream stream;
            if (isUsingCachedBundle()) {
                stream = new BufferedInputStream(new FileInputStream(getCachedBundleFile()));
            } else {
                stream = getAssets().open(BUNDLE_FILE_NAME);
            }
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
            headers.put("Pragma", "no-cache");
            headers.put("Expires", "0");
            return new WebResourceResponse("text/html", "UTF-8", 200, "OK", headers, stream);
        } catch (IOException e) {
            return null;
        }
    }

    private void openExternalHttpsUrl(String url) {
        if (url == null || !url.startsWith("https://")) return;
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        } catch (Exception ignored) {
            // no browser available
        }
    }

    private void startUpdateCheck(final boolean manual) {
        if (!checking.compareAndSet(false, true)) return;
        lastCheckMs = System.currentTimeMillis();

        if (manual) {
            emitStatus(buildStatusJson("checking", getActiveVersion(), null, null, null, null, -1, null, true));
        }

        executor.execute(new Runnable() {
            @Override
            public void run() {
                try {
                    performUpdateCheck(manual);
                } catch (Exception e) {
                    String msg = e.getMessage() != null ? e.getMessage() : "Update check failed";
                    emitStatus(buildStatusJson("error", getActiveVersion(), null, null, null, null, -1, msg, manual));
                } finally {
                    checking.set(false);
                }
            }
        });
    }

    private void performUpdateCheck(boolean manual) throws Exception {
        String activeVersion = getActiveVersion();
        String manifestUrl = VERSION_MANIFEST_URL + "?t=" + System.currentTimeMillis();
        JSONObject manifest = fetchJsonObject(manifestUrl);

        String remoteVersion = manifest.optString("version", "").trim();
        if (remoteVersion.isEmpty()) {
            throw new IOException("Invalid version manifest");
        }

        String remoteNotes = manifest.optString("notes", "");
        String remoteHtmlUrl = manifest.optString("htmlUrl", "").trim();
        String remoteSha256 = manifest.optString("htmlSha256", "").trim().toLowerCase(Locale.US);
        String remoteApkUrl = manifest.optString("apkUrl", DEFAULT_APK_URL).trim();
        String remoteApkVersion = manifest.optString("apkVersion", "").trim();
        int remoteApkVersionCode = manifest.optInt("apkVersionCode", apkVersionCode);

        if (!remoteApkUrl.startsWith("https://")) {
            remoteApkUrl = DEFAULT_APK_URL;
        }

        if (compareVersions(remoteVersion, activeVersion) > 0 && remoteHtmlUrl.startsWith("https://")) {
            downloadAndInstallBundle(
                    activeVersion,
                    remoteVersion,
                    remoteHtmlUrl,
                    remoteSha256,
                    remoteNotes,
                    remoteApkVersion,
                    remoteApkUrl,
                    manual
            );
            return;
        }

        if (remoteApkVersionCode > apkVersionCode) {
            emitStatus(buildStatusJson(
                    "apk-available",
                    activeVersion,
                    remoteVersion,
                    remoteApkVersion.isEmpty() ? remoteVersion : remoteApkVersion,
                    remoteNotes,
                    remoteApkUrl,
                    -1,
                    null,
                    manual
            ));
            return;
        }

        emitStatus(buildStatusJson(
                "up-to-date",
                activeVersion,
                remoteVersion,
                null,
                null,
                remoteApkUrl,
                -1,
                null,
                manual
        ));
    }

    private void downloadAndInstallBundle(
            String activeVersion,
            String remoteVersion,
            String htmlUrl,
            String expectedSha256,
            String notes,
            String apkVersion,
            String apkUrl,
            boolean manual
    ) throws Exception {
        emitStatus(buildStatusJson("downloading", activeVersion, remoteVersion, apkVersion, notes, apkUrl, 0, null, manual));

        String urlWithBust = htmlUrl + (htmlUrl.contains("?") ? "&" : "?") + "t=" + System.currentTimeMillis();
        HttpURLConnection conn = openHttpsConnection(urlWithBust, 15000, 30000);
        File tmpBundle = new File(getFilesDir(), BUNDLE_FILE_NAME + ".tmp");
        File tmpVersion = new File(getFilesDir(), BUNDLE_VERSION_FILE + ".tmp");

        try {
            int code = conn.getResponseCode();
            if (code < 200 || code >= 300) {
                throw new IOException("Download failed (HTTP " + code + ")");
            }

            long totalExpected = conn.getContentLengthLong();
            if (totalExpected > MAX_BUNDLE_BYTES) {
                throw new IOException("Update bundle exceeds size limit");
            }

            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] headerBuf = new byte[512];
            int headerFilled = 0;
            long totalRead = 0L;
            int lastPct = 0;

            try (InputStream in = new BufferedInputStream(conn.getInputStream());
                 FileOutputStream out = new FileOutputStream(tmpBundle)) {
                byte[] buffer = new byte[16 * 1024];
                int n;
                while ((n = in.read(buffer)) != -1) {
                    totalRead += n;
                    if (totalRead > MAX_BUNDLE_BYTES) {
                        throw new IOException("Update bundle exceeds size limit");
                    }
                    if (headerFilled < headerBuf.length) {
                        int copy = Math.min(n, headerBuf.length - headerFilled);
                        System.arraycopy(buffer, 0, headerBuf, headerFilled, copy);
                        headerFilled += copy;
                    }
                    digest.update(buffer, 0, n);
                    out.write(buffer, 0, n);

                    if (totalExpected > 0L) {
                        int pct = (int) Math.min(99L, (totalRead * 100L) / totalExpected);
                        if (pct >= lastPct + 10) {
                            lastPct = pct;
                            emitStatus(buildStatusJson(
                                    "downloading", activeVersion, remoteVersion, apkVersion, notes, apkUrl, pct, null, manual
                            ));
                        }
                    }
                }
                out.flush();
                out.getFD().sync();
            }

            if (totalRead < 1024L) {
                throw new IOException("Downloaded bundle is unexpectedly small");
            }

            String prefix = new String(headerBuf, 0, headerFilled, StandardCharsets.UTF_8)
                    .trim()
                    .toLowerCase(Locale.US);
            if (!prefix.startsWith("<!doctype html") && !prefix.startsWith("<html")) {
                throw new IOException("Downloaded update is not valid HTML");
            }

            if (expectedSha256.length() == 64) {
                String actualSha256 = toHex(digest.digest());
                if (!actualSha256.equals(expectedSha256)) {
                    throw new IOException("Update checksum verification failed");
                }
            }

            try (FileOutputStream vout = new FileOutputStream(tmpVersion)) {
                vout.write(remoteVersion.getBytes(StandardCharsets.UTF_8));
                vout.flush();
                vout.getFD().sync();
            }

            replaceFile(tmpBundle, getCachedBundleFile());
            replaceFile(tmpVersion, getCachedVersionFile());

            emitStatus(buildStatusJson("ready", activeVersion, remoteVersion, apkVersion, notes, apkUrl, 100, null, manual));
        } catch (Exception e) {
            //noinspection ResultOfMethodCallIgnored
            tmpBundle.delete();
            //noinspection ResultOfMethodCallIgnored
            tmpVersion.delete();
            throw e;
        } finally {
            conn.disconnect();
        }
    }

    private void replaceFile(File source, File target) throws IOException {
        if (source.renameTo(target)) return;
        if (target.exists() && !target.delete()) {
            throw new IOException("Could not replace existing file: " + target.getName());
        }
        if (!source.renameTo(target)) {
            throw new IOException("Could not finalize update file: " + target.getName());
        }
    }

    private JSONObject fetchJsonObject(String url) throws Exception {
        HttpURLConnection conn = openHttpsConnection(url, 15000, 15000);
        try {
            int code = conn.getResponseCode();
            if (code < 200 || code >= 300) {
                throw new IOException("HTTP " + code);
            }
            try (InputStream is = new BufferedInputStream(conn.getInputStream())) {
                byte[] bytes = readAllBytes(is, MAX_MANIFEST_BYTES);
                return new JSONObject(new String(bytes, StandardCharsets.UTF_8));
            }
        } finally {
            conn.disconnect();
        }
    }

    private HttpURLConnection openHttpsConnection(String urlStr, int connectMs, int readMs) throws IOException {
        String current = urlStr;
        for (int hops = 0; hops < 5; hops++) {
            if (!current.startsWith("https://")) {
                throw new IOException("Insecure update URL rejected");
            }
            URL url = new URL(current);
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(connectMs);
            conn.setReadTimeout(readMs);
            conn.setUseCaches(false);
            conn.setInstanceFollowRedirects(false);
            conn.setRequestProperty("Cache-Control", "no-cache");
            conn.setRequestProperty("User-Agent", "ChessReview-Android/" + apkVersionName);
            int code = conn.getResponseCode();
            if (code == HttpURLConnection.HTTP_MOVED_TEMP
                    || code == HttpURLConnection.HTTP_MOVED_PERM
                    || code == HttpURLConnection.HTTP_SEE_OTHER
                    || code == 307
                    || code == 308) {
                String location = conn.getHeaderField("Location");
                conn.disconnect();
                if (location == null || location.trim().isEmpty()) {
                    throw new IOException("Redirect without Location header");
                }
                current = new URL(url, location).toString();
                continue;
            }
            return conn;
        }
        throw new IOException("Too many redirects");
    }

    private byte[] readAllBytes(InputStream is, int maxBytes) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        int total = 0;
        int n;
        while ((n = is.read(buf)) != -1) {
            total += n;
            if (total > maxBytes) {
                throw new IOException("Response exceeds size limit");
            }
            out.write(buf, 0, n);
        }
        return out.toByteArray();
    }

    private String toHex(byte[] bytes) {
        char[] hexChars = "0123456789abcdef".toCharArray();
        char[] out = new char[bytes.length * 2];
        for (int i = 0; i < bytes.length; i++) {
            int v = bytes[i] & 0xFF;
            out[i * 2] = hexChars[v >>> 4];
            out[i * 2 + 1] = hexChars[v & 0x0F];
        }
        return new String(out);
    }

    private int compareVersions(String a, String b) {
        String[] pa = cleanVersion(a).split("\\.");
        String[] pb = cleanVersion(b).split("\\.");
        int len = Math.max(pa.length, pb.length);
        for (int i = 0; i < len; i++) {
            int na = i < pa.length ? parseIntSafe(pa[i]) : 0;
            int nb = i < pb.length ? parseIntSafe(pb[i]) : 0;
            if (na != nb) return na > nb ? 1 : -1;
        }
        return 0;
    }

    private String cleanVersion(String raw) {
        if (raw == null) return "0";
        String s = raw.trim();
        if (s.startsWith("v") || s.startsWith("V")) s = s.substring(1);
        int dash = s.indexOf('-');
        if (dash >= 0) s = s.substring(0, dash);
        return s;
    }

    private int parseIntSafe(String s) {
        try {
            return Integer.parseInt(s.trim());
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    private String buildStatusJson(
            String status,
            String currentVersion,
            String latestVersion,
            String apkVersion,
            String notes,
            String apkUrl,
            int progressPct,
            String errorMessage,
            boolean manualCheck
    ) {
        try {
            JSONObject obj = new JSONObject();
            obj.put("status", status);
            obj.put("currentVersion", currentVersion);
            if (latestVersion != null && !latestVersion.isEmpty()) obj.put("latestVersion", latestVersion);
            if (apkVersion != null && !apkVersion.isEmpty()) obj.put("apkVersion", apkVersion);
            if (notes != null && !notes.isEmpty()) obj.put("notes", notes);
            if (apkUrl != null && !apkUrl.isEmpty()) obj.put("apkUrl", apkUrl);
            if (progressPct >= 0) obj.put("progressPct", progressPct);
            if (errorMessage != null && !errorMessage.isEmpty()) obj.put("errorMessage", errorMessage);
            obj.put("checkedAt", System.currentTimeMillis());
            obj.put("manualCheck", manualCheck);
            return obj.toString();
        } catch (Exception e) {
            return "{\"status\":\"error\",\"errorMessage\":\"JSON error\"}";
        }
    }

    private void emitStatus(final String json) {
        latestStatusJson = json;
        mainHandler.post(new Runnable() {
            @Override
            public void run() {
                if (web == null) return;
                String js = "window.__onNativeUpdateEvent && window.__onNativeUpdateEvent("
                        + JSONObject.quote(json) + ");";
                web.evaluateJavascript(js, null);
            }
        });
    }

    private final class UpdaterBridge {
        @JavascriptInterface
        public String getStatus() {
            return latestStatusJson;
        }

        @JavascriptInterface
        public String getCurrentVersion() {
            return getActiveVersion();
        }

        @JavascriptInterface
        public int getApkVersionCode() {
            return apkVersionCode;
        }

        @JavascriptInterface
        public String getApkVersionName() {
            return apkVersionName;
        }

        @JavascriptInterface
        public void checkForUpdates(final boolean manual) {
            startUpdateCheck(manual);
        }

        @JavascriptInterface
        public void applyUpdate() {
            mainHandler.post(new Runnable() {
                @Override
                public void run() {
                    if (web == null) return;
                    latestStatusJson = buildStatusJson("idle", getActiveVersion(), null, null, null, null, -1, null, false);
                    web.clearCache(true);
                    web.loadUrl(APP_INDEX_URL);
                }
            });
        }

        @JavascriptInterface
        public void openExternalUrl(final String url) {
            mainHandler.post(new Runnable() {
                @Override
                public void run() {
                    openExternalHttpsUrl(url);
                }
            });
        }
    }
}
