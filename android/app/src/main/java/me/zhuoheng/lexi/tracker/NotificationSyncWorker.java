package me.zhuoheng.lexi.tracker;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import org.json.JSONArray;
import org.json.JSONObject;

public class NotificationSyncWorker extends Worker {
    private static final String MANIFEST_URL = "https://tracker.zhuoheng.me/downloads/android-latest.json";
    private static final int TIMEOUT_MS = 8_000;

    public NotificationSyncWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        Context context = getApplicationContext();
        try {
            if (!NotificationHelper.hasNotificationPermission(context)) {
                return Result.success();
            }
            JSONObject prefJson = NotificationHelper.readPreferencesJson(context);
            if (!prefJson.optBoolean("masterEnabled", true)) {
                return Result.success();
            }
            if (prefJson.optBoolean("appUpdateEnabled", true)) {
                checkRemoteAppUpdate(context);
            }
            if (prefJson.optBoolean("announcementsEnabled", true)) {
                checkRemotePushCampaigns(context);
            }
        } catch (Exception ignored) {
            // Return success to avoid aggressive WorkManager backoff loops on offline devices.
        }
        return Result.success();
    }

    private int installedVersionCode(Context context) {
        try {
            PackageManager pm = context.getPackageManager();
            PackageInfo info = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                ? pm.getPackageInfo(context.getPackageName(), PackageManager.PackageInfoFlags.of(0))
                : pm.getPackageInfo(context.getPackageName(), 0);
            return Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                ? (int) info.getLongVersionCode()
                : info.versionCode;
        } catch (Exception ignored) {
            return 0;
        }
    }

    private void checkRemoteAppUpdate(Context context) {
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(MANIFEST_URL).openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(TIMEOUT_MS);
            conn.setReadTimeout(TIMEOUT_MS);
            conn.setRequestProperty("Accept", "application/json");
            if (conn.getResponseCode() != 200) return;

            String contentType = conn.getContentType();
            if (contentType != null && !contentType.toLowerCase().contains("json")) return;

            String body = readStream(conn);
            JSONObject manifest = new JSONObject(body);
            int remoteCode = manifest.optInt("versionCode", 0);
            String remoteName = manifest.optString("versionName", "").trim();
            int currentCode = installedVersionCode(context);
            SharedPreferences prefs = NotificationHelper.prefs(context);
            int lastNotified = prefs.getInt(NotificationHelper.KEY_LAST_UPDATE_NOTIFIED_CODE, 0);

            if (remoteCode > currentCode && remoteCode > lastNotified) {
                JSONArray notes = manifest.optJSONArray("releaseNotes");
                String note = notes != null && notes.length() > 0
                    ? notes.optString(0, "点击打开应用内更新，体验最新优化。")
                    : "点击打开应用内更新，体验最新优化。";
                String title = !remoteName.isEmpty()
                    ? "Lexi Tracker v" + remoteName + " 已发布"
                    : "Lexi Tracker 发现新版本";
                String posted = NotificationHelper.postNotification(
                    context,
                    8800 + (remoteCode % 100),
                    NotificationHelper.CHANNEL_APP_UPDATE,
                    title,
                    note,
                    "update",
                    false
                );
                if ("posted".equals(posted)) {
                    prefs.edit().putInt(NotificationHelper.KEY_LAST_UPDATE_NOTIFIED_CODE, remoteCode).apply();
                }
            }
        } catch (Exception ignored) {
            // Skip update notification when offline or endpoint unreachable.
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private void checkRemotePushCampaigns(Context context) {
        SharedPreferences prefs = NotificationHelper.prefs(context);
        String supabaseUrl = prefs.getString(NotificationHelper.KEY_BG_SUPABASE_URL, "");
        String supabaseKey = prefs.getString(NotificationHelper.KEY_BG_SUPABASE_KEY, "");
        String pullToken = prefs.getString(NotificationHelper.KEY_BG_PULL_TOKEN, "");
        String accessToken = prefs.getString(NotificationHelper.KEY_BG_ACCESS_TOKEN, "");
        String deviceId = prefs.getString(NotificationHelper.KEY_BG_DEVICE_ID, "android");

        boolean hasPullToken = pullToken != null && !pullToken.isEmpty();
        boolean hasAccessToken = accessToken != null && !accessToken.isEmpty();
        if (supabaseUrl == null || supabaseUrl.isEmpty()
            || supabaseKey == null || supabaseKey.isEmpty()
            || (!hasPullToken && !hasAccessToken)) {
            return;
        }

        HttpURLConnection conn = null;
        try {
            String baseUrl = supabaseUrl.replaceAll("/+$", "");
            String endpoint = hasPullToken
                ? baseUrl + "/rest/v1/rpc/fetch_app_notifications_by_pull_token"
                : baseUrl + "/rest/v1/rpc/fetch_app_notifications";
            conn = (HttpURLConnection) new URL(endpoint).openConnection();
            conn.setRequestMethod("POST");
            conn.setDoOutput(true);
            conn.setConnectTimeout(TIMEOUT_MS);
            conn.setReadTimeout(TIMEOUT_MS);
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setRequestProperty("apikey", supabaseKey);
            conn.setRequestProperty("Authorization", "Bearer " + (hasPullToken ? supabaseKey : accessToken));

            JSONObject payload = new JSONObject();
            if (hasPullToken) {
                payload.put("p_pull_token", pullToken);
            }
            payload.put("p_product", "tracker");
            payload.put("p_device_id", deviceId);
            payload.put("p_platform", "android");
            payload.put("p_version_code", installedVersionCode(context));
            payload.put("p_include_history", false);

            byte[] bytes = payload.toString().getBytes(StandardCharsets.UTF_8);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(bytes);
            }

            if (conn.getResponseCode() != 200) return;
            JSONObject response = new JSONObject(readStream(conn));
            JSONArray notifications = response.optJSONArray("notifications");
            if (notifications == null) return;

            for (int i = 0; i < notifications.length(); i++) {
                JSONObject item = notifications.optJSONObject(i);
                if (item == null) continue;
                String id = item.optString("id", "");
                if (id.isEmpty() || NotificationHelper.isCampaignSeen(context, id)) continue;

                String category = item.optString("category", "system_notice");
                String channelId = NotificationHelper.channelForCategory(category);
                boolean isTest = item.optBoolean("isTest", false);
                boolean bypassQuietHours = item.optBoolean("bypassQuietHours", false);
                if (!isTest && !bypassQuietHours && !NotificationHelper.isChannelAllowedByPrefs(context, channelId)) {
                    continue;
                }

                String title = item.optString("title", "Lexi Tracker");
                String body = item.optString("body", "");
                String route = item.optString("actionRoute", "inbox");
                int notifId = 7000 + Math.abs(id.hashCode() % 1000);
                String result = NotificationHelper.postNotification(
                    context,
                    notifId,
                    channelId,
                    title,
                    body,
                    route,
                    isTest || bypassQuietHours
                );
                if ("posted".equals(result)) {
                    NotificationHelper.markCampaignSeen(context, id);
                }
            }
        } catch (Exception ignored) {
            // Skip remote sync failures quietly in background worker.
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private String readStream(HttpURLConnection conn) throws Exception {
        StringBuilder sb = new StringBuilder();
        try (BufferedReader reader = new BufferedReader(
            new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8)
        )) {
            String line;
            while ((line = reader.readLine()) != null) {
                sb.append(line);
            }
        }
        return sb.toString();
    }
}
