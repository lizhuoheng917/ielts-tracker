package me.zhuoheng.lexi.tracker;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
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

@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {
    private static final String UPDATES_DIR_NAME = "updates";
    private static final String APK_FILE_NAME = "lexi-tracker-update.apk";
    private static final String PART_FILE_NAME = "lexi-tracker-update.apk.part";
    private static final String APK_MIME_TYPE = "application/vnd.android.package-archive";
    private static final long STALE_TTL_MS = 24L * 60L * 60L * 1000L;
    private static final int MAX_REDIRECTS = 5;
    private static final int CONNECT_TIMEOUT_MS = 15_000;
    private static final int READ_TIMEOUT_MS = 30_000;
    private static final int BUFFER_SIZE = 16 * 1024;
    private static final long PROGRESS_THROTTLE_MS = 150L;

    private static final Set<String> ALLOWED_HOSTS = new HashSet<>(Arrays.asList(
        "tracker.zhuoheng.me",
        "lexi-tracker-downloads.pages.dev"
    ));

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean downloading = new AtomicBoolean(false);

    @Override
    public void load() {
        super.load();
        cleanupStaleFiles();
    }

    @Override
    protected void handleOnDestroy() {
        executor.shutdownNow();
        super.handleOnDestroy();
    }

    @PluginMethod
    public void getAppVersion(PluginCall call) {
        try {
            Context context = getContext();
            PackageManager pm = context.getPackageManager();
            PackageInfo info = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                ? pm.getPackageInfo(context.getPackageName(), PackageManager.PackageInfoFlags.of(0))
                : pm.getPackageInfo(context.getPackageName(), 0);
            int versionCode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? (int) info.getLongVersionCode()
                : info.versionCode;
            String versionName = info.versionName != null ? info.versionName : "0.1.0";
            JSObject ret = new JSObject();
            ret.put("versionCode", versionCode);
            ret.put("versionName", versionName);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("无法读取当前应用版本", e);
        }
    }

    @PluginMethod
    public void canInstallPackages(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("allowed", canRequestPackageInstalls());
        call.resolve(ret);
    }

    @PluginMethod
    public void openInstallPermissionSettings(PluginCall call) {
        try {
            Context context = getContext();
            Intent intent = new Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + context.getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("无法打开安装权限设置页", e);
        }
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        String rawUrl = call.getString("url");
        String expectedSha256 = normalizeSha256(call.getString("sha256"));
        if (!isAllowedHttpsUrl(rawUrl)) {
            call.reject("更新包下载地址不受信任");
            return;
        }
        if (!downloading.compareAndSet(false, true)) {
            call.reject("正在下载更新包，请稍候");
            return;
        }

        executor.execute(() -> {
            File partFile = null;
            HttpURLConnection conn = null;
            try {
                File dir = getUpdatesDir();
                if (!dir.exists() && !dir.mkdirs()) {
                    throw new IOException("无法创建更新缓存目录");
                }
                partFile = new File(dir, PART_FILE_NAME);
                File apkFile = new File(dir, APK_FILE_NAME);
                if (partFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                }

                conn = openAllowedConnection(rawUrl);
                long totalBytes = conn.getContentLengthLong();
                MessageDigest digest = MessageDigest.getInstance("SHA-256");

                long downloadedBytes = 0L;
                int lastReportedProgress = -1;
                long lastEmitAt = 0L;

                try (InputStream in = new BufferedInputStream(conn.getInputStream());
                     FileOutputStream out = new FileOutputStream(partFile)) {
                    byte[] buffer = new byte[BUFFER_SIZE];
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        out.write(buffer, 0, read);
                        digest.update(buffer, 0, read);
                        downloadedBytes += read;

                        int progress = totalBytes > 0
                            ? (int) Math.min(100L, (downloadedBytes * 100L) / totalBytes)
                            : 0;
                        long now = System.currentTimeMillis();
                        boolean shouldEmit = now - lastEmitAt >= PROGRESS_THROTTLE_MS
                            || (totalBytes > 0 && progress >= lastReportedProgress + 2)
                            || (totalBytes > 0 && downloadedBytes == totalBytes);
                        if (shouldEmit) {
                            lastEmitAt = now;
                            lastReportedProgress = progress;
                            emitDownloadProgress(progress, downloadedBytes, totalBytes);
                        }
                    }
                    out.flush();
                }

                String actualSha256 = toHex(digest.digest());
                if (!expectedSha256.isEmpty() && !expectedSha256.equals(actualSha256)) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                    call.reject("安装包完整性校验失败，请重试");
                    return;
                }

                if (apkFile.exists() && !apkFile.delete()) {
                    throw new IOException("无法清理旧的安装包缓存");
                }
                if (!partFile.renameTo(apkFile)) {
                    throw new IOException("无法保存下载完成的安装包");
                }

                emitDownloadProgress(100, downloadedBytes, totalBytes > 0 ? totalBytes : downloadedBytes);

                JSObject ret = new JSObject();
                if (!canRequestPackageInstalls()) {
                    ret.put("status", "permission-required");
                    call.resolve(ret);
                    return;
                }

                launchInstaller(apkFile);
                ret.put("status", "installer-opened");
                call.resolve(ret);
            } catch (SecurityException e) {
                if (partFile != null && partFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                }
                call.reject(e.getMessage() != null ? e.getMessage() : "更新包下载地址不受信任", e);
            } catch (Exception e) {
                if (partFile != null && partFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                }
                call.reject("下载更新包失败：" + (e.getMessage() != null ? e.getMessage() : "网络异常"), e);
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
                downloading.set(false);
            }
        });
    }

    @PluginMethod
    public void installCachedApk(PluginCall call) {
        String expectedSha256 = normalizeSha256(call.getString("sha256"));
        File apkFile = new File(getUpdatesDir(), APK_FILE_NAME);
        if (!apkFile.exists() || apkFile.length() == 0L) {
            call.reject("未找到已下载的安装包，请重新下载");
            return;
        }
        if (!expectedSha256.isEmpty()) {
            try {
                String actualSha256 = computeFileSha256(apkFile);
                if (!expectedSha256.equals(actualSha256)) {
                    //noinspection ResultOfMethodCallIgnored
                    apkFile.delete();
                    call.reject("安装包完整性校验失败，请重新下载");
                    return;
                }
            } catch (Exception e) {
                call.reject("校验安装包失败，请重新下载", e);
                return;
            }
        }

        JSObject ret = new JSObject();
        if (!canRequestPackageInstalls()) {
            ret.put("status", "permission-required");
            call.resolve(ret);
            return;
        }
        try {
            launchInstaller(apkFile);
            ret.put("status", "installer-opened");
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("无法唤起系统安装器", e);
        }
    }

    private void emitDownloadProgress(int progress, long downloadedBytes, long totalBytes) {
        JSObject payload = new JSObject();
        payload.put("progress", progress);
        payload.put("downloadedBytes", downloadedBytes);
        payload.put("totalBytes", totalBytes);
        notifyListeners("downloadProgress", payload);
    }

    private void launchInstaller(File apkFile) {
        Context context = getContext();
        Uri contentUri = FileProvider.getUriForFile(
            context,
            context.getPackageName() + ".fileprovider",
            apkFile
        );
        Intent intent = new Intent(Intent.ACTION_VIEW);
        intent.setDataAndType(contentUri, APK_MIME_TYPE);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        context.startActivity(intent);
    }

    private boolean canRequestPackageInstalls() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            return getContext().getPackageManager().canRequestPackageInstalls();
        }
        return true;
    }

    private File getUpdatesDir() {
        return new File(getContext().getCacheDir(), UPDATES_DIR_NAME);
    }

    private void cleanupStaleFiles() {
        File dir = getUpdatesDir();
        if (!dir.exists() || !dir.isDirectory()) return;
        File[] files = dir.listFiles();
        if (files == null) return;
        long cutoff = System.currentTimeMillis() - STALE_TTL_MS;
        for (File file : files) {
            if (file.isFile() && file.lastModified() < cutoff) {
                //noinspection ResultOfMethodCallIgnored
                file.delete();
            }
        }
    }

    private HttpURLConnection openAllowedConnection(String initialUrl) throws IOException {
        String currentUrl = initialUrl;
        for (int hop = 0; hop <= MAX_REDIRECTS; hop++) {
            if (!isAllowedHttpsUrl(currentUrl)) {
                throw new SecurityException("跳转后的更新地址不受信任");
            }
            HttpURLConnection conn = (HttpURLConnection) new URL(currentUrl).openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
            conn.setReadTimeout(READ_TIMEOUT_MS);
            conn.setRequestMethod("GET");
            conn.setRequestProperty("Accept", APK_MIME_TYPE + ",application/octet-stream,*/*");
            conn.connect();

            int code = conn.getResponseCode();
            if (code == HttpURLConnection.HTTP_MOVED_PERM
                || code == HttpURLConnection.HTTP_MOVED_TEMP
                || code == HttpURLConnection.HTTP_SEE_OTHER
                || code == 307
                || code == 308) {
                String location = conn.getHeaderField("Location");
                conn.disconnect();
                if (location == null || location.trim().isEmpty()) {
                    throw new IOException("更新服务器返回了无效的重定向");
                }
                URL nextUrl = new URL(new URL(currentUrl), location.trim());
                currentUrl = nextUrl.toString();
                continue;
            }
            if (code < 200 || code >= 300) {
                conn.disconnect();
                throw new IOException("服务器返回状态码 " + code);
            }
            return conn;
        }
        throw new IOException("更新地址重定向次数过多");
    }

    private static boolean isAllowedHttpsUrl(String rawUrl) {
        if (rawUrl == null || rawUrl.trim().isEmpty()) return false;
        try {
            URL url = new URL(rawUrl.trim());
            if (!"https".equalsIgnoreCase(url.getProtocol())) return false;
            String host = url.getHost();
            return host != null && ALLOWED_HOSTS.contains(host.toLowerCase(Locale.ROOT));
        } catch (Exception e) {
            return false;
        }
    }

    private static String normalizeSha256(String raw) {
        if (raw == null) return "";
        return raw.trim().toLowerCase(Locale.ROOT);
    }

    private static String computeFileSha256(File file) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new BufferedInputStream(new FileInputStream(file))) {
            byte[] buffer = new byte[BUFFER_SIZE];
            int read;
            while ((read = in.read(buffer)) != -1) {
                digest.update(buffer, 0, read);
            }
        }
        return toHex(digest.digest());
    }

    private static String toHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(Character.forDigit((b >> 4) & 0xF, 16));
            sb.append(Character.forDigit(b & 0xF, 16));
        }
        return sb.toString();
    }
}
