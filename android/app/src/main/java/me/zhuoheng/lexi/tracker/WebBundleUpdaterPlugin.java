package me.zhuoheng.lexi.tracker;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.plugin.WebView;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

@CapacitorPlugin(name = "WebBundleUpdater")
public class WebBundleUpdaterPlugin extends Plugin {
    private static final String PREFS_NAME = "lexi_web_ota_prefs";
    private static final String KEY_LAST_NATIVE_VERSION_CODE = "last_native_version_code";
    private static final String KEY_ACTIVE_BUNDLE_ID = "active_bundle_id";
    private static final String KEY_ACTIVE_BUNDLE_PATH = "active_bundle_path";
    private static final String KEY_PREVIOUS_BUNDLE_ID = "previous_bundle_id";
    private static final String KEY_PREVIOUS_BUNDLE_PATH = "previous_bundle_path";
    private static final String KEY_PENDING_BUNDLE_ID = "pending_bundle_id";
    private static final String KEY_PENDING_BUNDLE_PATH = "pending_bundle_path";
    private static final String KEY_BOOT_UNCONFIRMED_BUNDLE_ID = "boot_unconfirmed_bundle_id";
    private static final String KEY_FAILED_BUNDLE_IDS = "failed_bundle_ids";

    private static final String BUNDLES_DIR_NAME = "ota_bundles";
    private static final String TEMP_ZIP_NAME = "_tmp.zip.part";
    private static final long WATCHDOG_TIMEOUT_MS = 10_000L;
    private static final int MAX_REDIRECTS = 5;
    private static final int CONNECT_TIMEOUT_MS = 15_000;
    private static final int READ_TIMEOUT_MS = 30_000;
    private static final int BUFFER_SIZE = 16 * 1024;
    private static final long MAX_ZIP_BYTES = 40L * 1024L * 1024L;
    private static final long MAX_EXTRACTED_BYTES = 80L * 1024L * 1024L;
    private static final int MAX_ZIP_ENTRIES = 2000;

    private static final Pattern BUNDLE_ID_PATTERN = Pattern.compile("^[A-Za-z0-9._-]{1,64}$");
    private static final Pattern SHA256_PATTERN = Pattern.compile("^[a-f0-9]{64}$");

    private static final Set<String> ALLOWED_HOSTS = new HashSet<>(Arrays.asList(
        "tracker.zhuoheng.me",
        "lexi-tracker-downloads.pages.dev"
    ));

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean downloading = new AtomicBoolean(false);
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private Runnable watchdogRunnable = null;

    /**
     * Must run inside MainActivity.onCreate() BEFORE super.onCreate(savedInstanceState)
     * so Capacitor Bridge reads the prepared serverBasePath during initial WebView boot.
     */
    public static void prepareBundleBeforeBridgeStart(Context context) {
        if (context == null) return;
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Activity.MODE_PRIVATE);
        SharedPreferences capPrefs = context.getSharedPreferences(WebView.WEBVIEW_PREFS_NAME, Activity.MODE_PRIVATE);
        File bundlesRoot = new File(context.getFilesDir(), BUNDLES_DIR_NAME);

        int currentNativeCode = readVersionCode(context);
        int lastNativeCode = prefs.getInt(KEY_LAST_NATIVE_VERSION_CODE, -1);

        if (currentNativeCode > 0 && lastNativeCode != currentNativeCode) {
            // Native APK was freshly installed or upgraded: discard all old OTA bundles so built-in assets win.
            prefs.edit().clear().putInt(KEY_LAST_NATIVE_VERSION_CODE, currentNativeCode).commit();
            capPrefs.edit().putString(WebView.CAP_SERVER_PATH, "").commit();
            deleteRecursively(bundlesRoot);
            return;
        }

        String unconfirmedId = prefs.getString(KEY_BOOT_UNCONFIRMED_BUNDLE_ID, "");
        if (unconfirmedId != null && !unconfirmedId.isEmpty()) {
            rollbackUnconfirmedBundle(prefs, capPrefs, bundlesRoot, unconfirmedId);
            return;
        }

        String pendingId = prefs.getString(KEY_PENDING_BUNDLE_ID, "");
        String pendingPath = prefs.getString(KEY_PENDING_BUNDLE_PATH, "");
        if (pendingId != null && !pendingId.isEmpty() && hasValidIndex(pendingPath)) {
            String prevActiveId = prefs.getString(KEY_ACTIVE_BUNDLE_ID, "");
            String prevActivePath = prefs.getString(KEY_ACTIVE_BUNDLE_PATH, "");
            SharedPreferences.Editor editor = prefs.edit();
            if (prevActiveId != null && !prevActiveId.isEmpty() && hasValidIndex(prevActivePath)) {
                editor.putString(KEY_PREVIOUS_BUNDLE_ID, prevActiveId);
                editor.putString(KEY_PREVIOUS_BUNDLE_PATH, prevActivePath);
            }
            editor.putString(KEY_ACTIVE_BUNDLE_ID, pendingId);
            editor.putString(KEY_ACTIVE_BUNDLE_PATH, pendingPath);
            editor.putString(KEY_BOOT_UNCONFIRMED_BUNDLE_ID, pendingId);
            editor.remove(KEY_PENDING_BUNDLE_ID);
            editor.remove(KEY_PENDING_BUNDLE_PATH);
            editor.commit();
            capPrefs.edit().putString(WebView.CAP_SERVER_PATH, pendingPath).commit();
            return;
        }

        String currentServerPath = capPrefs.getString(WebView.CAP_SERVER_PATH, "");
        if (currentServerPath != null && !currentServerPath.isEmpty() && !hasValidIndex(currentServerPath)) {
            capPrefs.edit().putString(WebView.CAP_SERVER_PATH, "").commit();
            prefs.edit()
                .remove(KEY_ACTIVE_BUNDLE_ID)
                .remove(KEY_ACTIVE_BUNDLE_PATH)
                .remove(KEY_BOOT_UNCONFIRMED_BUNDLE_ID)
                .commit();
        }
    }

    @Override
    public void load() {
        super.load();
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Activity.MODE_PRIVATE);
        String unconfirmedId = prefs.getString(KEY_BOOT_UNCONFIRMED_BUNDLE_ID, "");
        if (unconfirmedId != null && !unconfirmedId.isEmpty()) {
            scheduleWatchdog(unconfirmedId);
        }
    }

    @Override
    protected void handleOnDestroy() {
        cancelWatchdog();
        executor.shutdownNow();
        super.handleOnDestroy();
    }

    @PluginMethod
    public void getState(PluginCall call) {
        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Activity.MODE_PRIVATE);
        Set<String> failed = getFailedBundleIds(prefs);
        JSArray failedArray = new JSArray();
        for (String id : failed) {
            failedArray.put(id);
        }
        NotificationHelper.NetworkStatus network = NotificationHelper.getNetworkStatus(context);
        JSObject ret = new JSObject();
        ret.put("activeBundleId", prefs.getString(KEY_ACTIVE_BUNDLE_ID, ""));
        ret.put("pendingBundleId", prefs.getString(KEY_PENDING_BUNDLE_ID, ""));
        ret.put("nativeVersionCode", readVersionCode(context));
        ret.put("nativeVersionName", readVersionName(context));
        ret.put("failedBundleIds", failedArray);
        ret.put("networkConnected", network.connected);
        ret.put("networkType", network.type);
        ret.put("networkMetered", network.metered);
        call.resolve(ret);
    }

    @PluginMethod
    public void notifyAppReady(PluginCall call) {
        cancelWatchdog();
        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Activity.MODE_PRIVATE);
        prefs.edit().remove(KEY_BOOT_UNCONFIRMED_BUNDLE_ID).apply();
        executor.execute(() -> pruneOldBundles(context, prefs));
        JSObject ret = new JSObject();
        ret.put("confirmed", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void downloadAndStage(PluginCall call) {
        String bundleId = call.getString("bundleId", "").trim();
        String rawUrl = call.getString("url", "").trim();
        String expectedSha256 = normalizeSha256(call.getString("sha256", ""));

        if (!BUNDLE_ID_PATTERN.matcher(bundleId).matches()) {
            call.reject("Invalid bundleId");
            return;
        }
        if (!isAllowedHttpsUrl(rawUrl)) {
            call.reject("Disallowed OTA bundle URL");
            return;
        }
        if (expectedSha256 == null) {
            call.reject("Missing or invalid SHA-256");
            return;
        }

        Context context = getContext();
        NotificationHelper.NetworkStatus network = NotificationHelper.getNetworkStatus(context);
        if (!network.connected) {
            JSObject ret = new JSObject();
            ret.put("staged", false);
            ret.put("reason", "offline");
            ret.put("bundleId", bundleId);
            call.resolve(ret);
            return;
        }
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Activity.MODE_PRIVATE);
        if (getFailedBundleIds(prefs).contains(bundleId)) {
            JSObject ret = new JSObject();
            ret.put("staged", false);
            ret.put("reason", "failed-previously");
            ret.put("bundleId", bundleId);
            call.resolve(ret);
            return;
        }
        String activeId = prefs.getString(KEY_ACTIVE_BUNDLE_ID, "");
        String pendingId = prefs.getString(KEY_PENDING_BUNDLE_ID, "");
        if (bundleId.equals(activeId) || bundleId.equals(pendingId)) {
            JSObject ret = new JSObject();
            ret.put("staged", false);
            ret.put("reason", "already-present");
            ret.put("bundleId", bundleId);
            call.resolve(ret);
            return;
        }

        if (!downloading.compareAndSet(false, true)) {
            call.reject("OTA download already in progress");
            return;
        }

        executor.execute(() -> {
            File bundlesRoot = new File(context.getFilesDir(), BUNDLES_DIR_NAME);
            File tmpZip = new File(bundlesRoot, TEMP_ZIP_NAME);
            File targetDir = new File(bundlesRoot, bundleId);
            try {
                if (!bundlesRoot.exists() && !bundlesRoot.mkdirs()) {
                    throw new IOException("Failed to create OTA directory");
                }
                if (tmpZip.exists()) {
                    tmpZip.delete();
                }

                String actualSha = downloadWithVerifiedRedirects(rawUrl, tmpZip);
                if (!expectedSha256.equals(actualSha)) {
                    throw new IOException("SHA-256 mismatch");
                }

                deleteRecursively(targetDir);
                if (!targetDir.mkdirs()) {
                    throw new IOException("Failed to create target bundle directory");
                }
                extractZipSafely(tmpZip, targetDir);
                if (!hasValidIndex(targetDir.getAbsolutePath())) {
                    throw new IOException("Extracted bundle missing index.html");
                }

                prefs.edit()
                    .putString(KEY_PENDING_BUNDLE_ID, bundleId)
                    .putString(KEY_PENDING_BUNDLE_PATH, targetDir.getAbsolutePath())
                    .apply();

                JSObject ret = new JSObject();
                ret.put("staged", true);
                ret.put("bundleId", bundleId);
                call.resolve(ret);
            } catch (Exception e) {
                deleteRecursively(targetDir);
                call.reject("OTA download failed: " + e.getMessage(), e);
            } finally {
                if (tmpZip.exists()) {
                    tmpZip.delete();
                }
                downloading.set(false);
            }
        });
    }

    @PluginMethod
    public void applyPendingNow(PluginCall call) {
        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Activity.MODE_PRIVATE);
        SharedPreferences capPrefs = context.getSharedPreferences(WebView.WEBVIEW_PREFS_NAME, Activity.MODE_PRIVATE);

        String pendingId = prefs.getString(KEY_PENDING_BUNDLE_ID, "");
        String pendingPath = prefs.getString(KEY_PENDING_BUNDLE_PATH, "");
        if (pendingId == null || pendingId.isEmpty() || !hasValidIndex(pendingPath)) {
            call.reject("No valid pending OTA bundle");
            return;
        }

        String prevActiveId = prefs.getString(KEY_ACTIVE_BUNDLE_ID, "");
        String prevActivePath = prefs.getString(KEY_ACTIVE_BUNDLE_PATH, "");
        SharedPreferences.Editor editor = prefs.edit();
        if (prevActiveId != null && !prevActiveId.isEmpty() && hasValidIndex(prevActivePath)) {
            editor.putString(KEY_PREVIOUS_BUNDLE_ID, prevActiveId);
            editor.putString(KEY_PREVIOUS_BUNDLE_PATH, prevActivePath);
        }
        editor.putString(KEY_ACTIVE_BUNDLE_ID, pendingId);
        editor.putString(KEY_ACTIVE_BUNDLE_PATH, pendingPath);
        editor.putString(KEY_BOOT_UNCONFIRMED_BUNDLE_ID, pendingId);
        editor.remove(KEY_PENDING_BUNDLE_ID);
        editor.remove(KEY_PENDING_BUNDLE_PATH);
        editor.commit();
        capPrefs.edit().putString(WebView.CAP_SERVER_PATH, pendingPath).commit();

        scheduleWatchdog(pendingId);
        mainHandler.post(() -> {
            if (getBridge() != null) {
                getBridge().setServerBasePath(pendingPath);
            }
        });

        JSObject ret = new JSObject();
        ret.put("applied", true);
        ret.put("bundleId", pendingId);
        call.resolve(ret);
    }

    private void scheduleWatchdog(String bundleId) {
        cancelWatchdog();
        watchdogRunnable = () -> {
            Context context = getContext();
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Activity.MODE_PRIVATE);
            String stillUnconfirmed = prefs.getString(KEY_BOOT_UNCONFIRMED_BUNDLE_ID, "");
            if (!bundleId.equals(stillUnconfirmed)) {
                return;
            }
            SharedPreferences capPrefs = context.getSharedPreferences(WebView.WEBVIEW_PREFS_NAME, Activity.MODE_PRIVATE);
            File bundlesRoot = new File(context.getFilesDir(), BUNDLES_DIR_NAME);
            String fallbackPath = rollbackUnconfirmedBundle(prefs, capPrefs, bundlesRoot, bundleId);
            if (getBridge() != null) {
                if (fallbackPath != null && !fallbackPath.isEmpty()) {
                    getBridge().setServerBasePath(fallbackPath);
                } else {
                    getBridge().setServerAssetPath("public");
                }
            }
        };
        mainHandler.postDelayed(watchdogRunnable, WATCHDOG_TIMEOUT_MS);
    }

    private void cancelWatchdog() {
        if (watchdogRunnable != null) {
            mainHandler.removeCallbacks(watchdogRunnable);
            watchdogRunnable = null;
        }
    }

    private static String rollbackUnconfirmedBundle(
        SharedPreferences prefs,
        SharedPreferences capPrefs,
        File bundlesRoot,
        String failedBundleId
    ) {
        Set<String> failed = new HashSet<>(getFailedBundleIds(prefs));
        failed.add(failedBundleId);

        String prevId = prefs.getString(KEY_PREVIOUS_BUNDLE_ID, "");
        String prevPath = prefs.getString(KEY_PREVIOUS_BUNDLE_PATH, "");
        boolean hasPrev = prevId != null && !prevId.isEmpty() && hasValidIndex(prevPath);

        SharedPreferences.Editor editor = prefs.edit();
        editor.putStringSet(KEY_FAILED_BUNDLE_IDS, failed);
        editor.remove(KEY_BOOT_UNCONFIRMED_BUNDLE_ID);
        if (hasPrev) {
            editor.putString(KEY_ACTIVE_BUNDLE_ID, prevId);
            editor.putString(KEY_ACTIVE_BUNDLE_PATH, prevPath);
            editor.remove(KEY_PREVIOUS_BUNDLE_ID);
            editor.remove(KEY_PREVIOUS_BUNDLE_PATH);
        } else {
            editor.remove(KEY_ACTIVE_BUNDLE_ID);
            editor.remove(KEY_ACTIVE_BUNDLE_PATH);
        }
        editor.commit();

        String fallbackPath = hasPrev ? prevPath : "";
        capPrefs.edit().putString(WebView.CAP_SERVER_PATH, fallbackPath).commit();

        if (BUNDLE_ID_PATTERN.matcher(failedBundleId).matches()) {
            deleteRecursively(new File(bundlesRoot, failedBundleId));
        }
        return fallbackPath;
    }

    private static String downloadWithVerifiedRedirects(String initialUrl, File outFile) throws Exception {
        String currentUrl = initialUrl;
        for (int redirect = 0; redirect <= MAX_REDIRECTS; redirect++) {
            if (!isAllowedHttpsUrl(currentUrl)) {
                throw new IOException("Disallowed redirect URL");
            }
            HttpURLConnection conn = (HttpURLConnection) new URL(currentUrl).openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
            conn.setReadTimeout(READ_TIMEOUT_MS);
            conn.setRequestMethod("GET");
            conn.setRequestProperty("Accept", "application/zip, application/octet-stream");
            try {
                int code = conn.getResponseCode();
                if (code == HttpURLConnection.HTTP_MOVED_PERM
                    || code == HttpURLConnection.HTTP_MOVED_TEMP
                    || code == HttpURLConnection.HTTP_SEE_OTHER
                    || code == 307
                    || code == 308) {
                    String location = conn.getHeaderField("Location");
                    if (location == null || location.trim().isEmpty()) {
                        throw new IOException("Redirect without Location header");
                    }
                    currentUrl = new URL(new URL(currentUrl), location.trim()).toString();
                    continue;
                }
                if (code != HttpURLConnection.HTTP_OK) {
                    throw new IOException("HTTP " + code);
                }
                long contentLength = conn.getContentLengthLong();
                if (contentLength > MAX_ZIP_BYTES) {
                    throw new IOException("OTA zip exceeds max size");
                }
                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                long total = 0L;
                try (InputStream in = new BufferedInputStream(conn.getInputStream());
                     FileOutputStream out = new FileOutputStream(outFile)) {
                    byte[] buffer = new byte[BUFFER_SIZE];
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        total += read;
                        if (total > MAX_ZIP_BYTES) {
                            throw new IOException("OTA zip exceeds max size");
                        }
                        digest.update(buffer, 0, read);
                        out.write(buffer, 0, read);
                    }
                    out.flush();
                }
                return bytesToHex(digest.digest());
            } finally {
                conn.disconnect();
            }
        }
        throw new IOException("Too many redirects");
    }

    private static void extractZipSafely(File zipFile, File targetDir) throws IOException {
        String canonicalTarget = targetDir.getCanonicalPath() + File.separator;
        long totalExtracted = 0L;
        int entryCount = 0;
        byte[] buffer = new byte[BUFFER_SIZE];

        try (ZipInputStream zis = new ZipInputStream(new BufferedInputStream(java.nio.file.Files.newInputStream(zipFile.toPath())))) {
            ZipEntry entry;
            while ((entry = zis.getNextEntry()) != null) {
                entryCount++;
                if (entryCount > MAX_ZIP_ENTRIES) {
                    throw new IOException("Too many zip entries");
                }
                // Normalize Windows-generated zip separators (PowerShell Compress-Archive uses '\').
                String rawName = entry.getName().replace('\\', '/');
                while (rawName.startsWith("./")) {
                    rawName = rawName.substring(2);
                }
                if (rawName.isEmpty() || rawName.startsWith("/")) {
                    zis.closeEntry();
                    continue;
                }
                File outFile = new File(targetDir, rawName);
                String canonicalOut = outFile.getCanonicalPath();
                if (!canonicalOut.startsWith(canonicalTarget)) {
                    throw new IOException("Blocked zip-slip entry: " + rawName);
                }
                if (entry.isDirectory()) {
                    if (!outFile.exists() && !outFile.mkdirs()) {
                        throw new IOException("Failed to create directory: " + rawName);
                    }
                } else {
                    File parent = outFile.getParentFile();
                    if (parent != null && !parent.exists() && !parent.mkdirs()) {
                        throw new IOException("Failed to create parent directory: " + rawName);
                    }
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        int read;
                        while ((read = zis.read(buffer)) != -1) {
                            totalExtracted += read;
                            if (totalExtracted > MAX_EXTRACTED_BYTES) {
                                throw new IOException("Extracted bundle exceeds max size");
                            }
                            fos.write(buffer, 0, read);
                        }
                        fos.flush();
                    }
                }
                zis.closeEntry();
            }
        }
    }

    private static void pruneOldBundles(Context context, SharedPreferences prefs) {
        File bundlesRoot = new File(context.getFilesDir(), BUNDLES_DIR_NAME);
        File[] children = bundlesRoot.listFiles();
        if (children == null) return;
        String activeId = prefs.getString(KEY_ACTIVE_BUNDLE_ID, "");
        String prevId = prefs.getString(KEY_PREVIOUS_BUNDLE_ID, "");
        String pendingId = prefs.getString(KEY_PENDING_BUNDLE_ID, "");
        for (File child : children) {
            String name = child.getName();
            if (TEMP_ZIP_NAME.equals(name)) continue;
            if (name.equals(activeId) || name.equals(prevId) || name.equals(pendingId)) continue;
            deleteRecursively(child);
        }
    }

    private static boolean hasValidIndex(String dirPath) {
        if (dirPath == null || dirPath.isEmpty()) return false;
        File dir = new File(dirPath);
        File indexFile = new File(dir, "index.html");
        return dir.isDirectory() && indexFile.isFile() && indexFile.length() > 0;
    }

    private static Set<String> getFailedBundleIds(SharedPreferences prefs) {
        Set<String> stored = prefs.getStringSet(KEY_FAILED_BUNDLE_IDS, null);
        return stored == null ? new HashSet<>() : new HashSet<>(stored);
    }

    private static void deleteRecursively(File file) {
        if (file == null || !file.exists()) return;
        if (file.isDirectory()) {
            File[] children = file.listFiles();
            if (children != null) {
                for (File child : children) {
                    deleteRecursively(child);
                }
            }
        }
        file.delete();
    }

    private static boolean isAllowedHttpsUrl(String raw) {
        if (raw == null || raw.isEmpty()) return false;
        try {
            URL url = new URL(raw);
            if (!"https".equalsIgnoreCase(url.getProtocol())) return false;
            String host = url.getHost();
            return host != null && ALLOWED_HOSTS.contains(host.toLowerCase(Locale.ROOT));
        } catch (Exception e) {
            return false;
        }
    }

    private static String normalizeSha256(String raw) {
        if (raw == null) return null;
        String lower = raw.trim().toLowerCase(Locale.ROOT);
        return SHA256_PATTERN.matcher(lower).matches() ? lower : null;
    }

    private static String bytesToHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format(Locale.ROOT, "%02x", b));
        }
        return sb.toString();
    }

    private static int readVersionCode(Context context) {
        try {
            PackageManager pm = context.getPackageManager();
            PackageInfo info = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                ? pm.getPackageInfo(context.getPackageName(), PackageManager.PackageInfoFlags.of(0))
                : pm.getPackageInfo(context.getPackageName(), 0);
            return Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? (int) info.getLongVersionCode()
                : info.versionCode;
        } catch (Exception e) {
            return -1;
        }
    }

    private static String readVersionName(Context context) {
        try {
            PackageManager pm = context.getPackageManager();
            PackageInfo info = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                ? pm.getPackageInfo(context.getPackageName(), PackageManager.PackageInfoFlags.of(0))
                : pm.getPackageInfo(context.getPackageName(), 0);
            return info.versionName != null ? info.versionName : "";
        } catch (Exception e) {
            return "";
        }
    }
}
