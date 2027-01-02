package me.zhuoheng.lexi.tracker;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Build;
import android.os.PowerManager;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import java.util.Calendar;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONObject;

public final class NotificationHelper {
    public static final String CHANNEL_DAILY_STUDY = "ch_daily_study_v2";
    public static final String CHANNEL_STREAK_GUARD = "ch_streak_guard_v2";
    public static final String CHANNEL_APP_UPDATE = "ch_app_update_v2";
    public static final String CHANNEL_ANNOUNCEMENTS = "ch_announcements_v2";
    public static final String CHANNEL_AI_PROGRESS = "ch_ai_progress_v1";
    public static final String CHANNEL_FOCUS_TIMER = "ch_focus_timer_v1";

    public static final String EXTRA_ROUTE = "lexi_tracker_notification_route";
    public static final String EXTRA_NOTIFICATION_ID = "lexi_tracker_notification_id";
    public static final String EXTRA_CHANNEL_ID = "lexi_tracker_notification_channel_id";
    public static final String EXTRA_TITLE = "lexi_tracker_notification_title";
    public static final String EXTRA_BODY = "lexi_tracker_notification_body";

    public static final String PREFS_NAME = "lexi_tracker_notifications";
    public static final String KEY_PREFS_JSON = "prefs_json";
    public static final String KEY_SCHEDULED_ITEMS_JSON = "scheduled_items_json";
    public static final String KEY_LAST_UPDATE_NOTIFIED_CODE = "last_update_notified_code";
    public static final String KEY_BG_SUPABASE_URL = "bg_supabase_url";
    public static final String KEY_BG_SUPABASE_KEY = "bg_supabase_key";
    public static final String KEY_BG_ACCESS_TOKEN = "bg_access_token";
    public static final String KEY_BG_PULL_TOKEN = "bg_pull_token";
    public static final String KEY_BG_DEVICE_ID = "bg_device_id";
    public static final String KEY_SEEN_CAMPAIGN_IDS = "seen_campaign_ids_json";
    private static final String WORK_NAME_PERIODIC_SYNC = "lexi_tracker_push_sync";
    private static final int MAX_SEEN_CAMPAIGNS = 100;

    private static final String ACTION_FIRE_ALARM = "me.zhuoheng.lexi.tracker.ACTION_FIRE_NOTIFICATION_ALARM";

    private NotificationHelper() {}

    public static void ensureChannels(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return;

        createChannel(
            manager,
            CHANNEL_DAILY_STUDY,
            "每日备考提醒",
            "按计划时间提醒今日学习任务与练习打卡"
        );
        createChannel(
            manager,
            CHANNEL_STREAK_GUARD,
            "断签保护提醒",
            "连续备考期间晚间未打卡时发送温和提醒"
        );
        createChannel(
            manager,
            CHANNEL_APP_UPDATE,
            "应用更新提醒",
            "检测到 Lexi Tracker 新版本时提醒下载更新"
        );
        createChannel(
            manager,
            CHANNEL_ANNOUNCEMENTS,
            "官方公告与功能上新",
            "功能更新、备考提示与重要维护通知"
        );
        NotificationChannel aiProgress = new NotificationChannel(
            CHANNEL_AI_PROGRESS,
            "AI 后台生成进度",
            NotificationManager.IMPORTANCE_LOW
        );
        aiProgress.setDescription("AI 深度写作分析进行时保持后台连接");
        aiProgress.enableVibration(false);
        aiProgress.enableLights(false);
        aiProgress.setShowBadge(false);
        manager.createNotificationChannel(aiProgress);

        NotificationChannel focusTimer = new NotificationChannel(
            CHANNEL_FOCUS_TIMER,
            "专注计时进度",
            NotificationManager.IMPORTANCE_LOW
        );
        focusTimer.setDescription("专注计时进行时在通知栏显示实时倒计时或正计时");
        focusTimer.enableVibration(false);
        focusTimer.enableLights(false);
        focusTimer.setShowBadge(false);
        manager.createNotificationChannel(focusTimer);
    }

    private static void createChannel(NotificationManager manager, String id, String name, String description) {
        NotificationChannel channel = new NotificationChannel(id, name, NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription(description);
        channel.enableVibration(true);
        channel.enableLights(true);
        channel.setShowBadge(true);
        manager.createNotificationChannel(channel);
    }

    public static java.util.List<String> getBlockedChannelIds(Context context) {
        java.util.List<String> blocked = new java.util.ArrayList<>();
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return blocked;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return blocked;
        String[] ids = new String[] {
            CHANNEL_DAILY_STUDY,
            CHANNEL_STREAK_GUARD,
            CHANNEL_APP_UPDATE,
            CHANNEL_ANNOUNCEMENTS,
        };
        for (String id : ids) {
            NotificationChannel ch = manager.getNotificationChannel(id);
            if (ch != null && ch.getImportance() == NotificationManager.IMPORTANCE_NONE) {
                blocked.add(id);
            }
        }
        return blocked;
    }

    public static boolean isChannelBlockedBySystem(Context context, String channelId) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return false;
        NotificationChannel ch = manager.getNotificationChannel(normalizeChannel(channelId));
        return ch != null && ch.getImportance() == NotificationManager.IMPORTANCE_NONE;
    }

    public static SharedPreferences prefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    public static void savePreferencesJson(Context context, String json) {
        prefs(context).edit().putString(KEY_PREFS_JSON, json != null ? json : "{}").apply();
    }

    public static void saveBackgroundSyncAuth(
        Context context,
        String supabaseUrl,
        String supabaseKey,
        String accessToken,
        String pullToken,
        String deviceId
    ) {
        prefs(context).edit()
            .putString(KEY_BG_SUPABASE_URL, supabaseUrl != null ? supabaseUrl.trim() : "")
            .putString(KEY_BG_SUPABASE_KEY, supabaseKey != null ? supabaseKey.trim() : "")
            .putString(KEY_BG_ACCESS_TOKEN, accessToken != null ? accessToken.trim() : "")
            .putString(KEY_BG_PULL_TOKEN, pullToken != null ? pullToken.trim() : "")
            .putString(KEY_BG_DEVICE_ID, deviceId != null && !deviceId.trim().isEmpty() ? deviceId.trim() : "android")
            .apply();
    }

    public static boolean isCampaignSeen(Context context, String campaignId) {
        if (campaignId == null || campaignId.trim().isEmpty()) return true;
        String raw = prefs(context).getString(KEY_SEEN_CAMPAIGN_IDS, "[]");
        try {
            JSONArray arr = new JSONArray(raw != null ? raw : "[]");
            for (int i = 0; i < arr.length(); i++) {
                if (campaignId.equals(arr.optString(i))) return true;
            }
        } catch (Exception ignored) {
            return false;
        }
        return false;
    }

    public static void markCampaignSeen(Context context, String campaignId) {
        if (campaignId == null || campaignId.trim().isEmpty()) return;
        String raw = prefs(context).getString(KEY_SEEN_CAMPAIGN_IDS, "[]");
        JSONArray next = new JSONArray();
        try {
            JSONArray existing = new JSONArray(raw != null ? raw : "[]");
            int start = Math.max(0, existing.length() - (MAX_SEEN_CAMPAIGNS - 1));
            for (int i = start; i < existing.length(); i++) {
                String id = existing.optString(i);
                if (!id.isEmpty() && !campaignId.equals(id)) {
                    next.put(id);
                }
            }
        } catch (Exception ignored) {
            // Reset malformed seen list.
        }
        next.put(campaignId);
        prefs(context).edit().putString(KEY_SEEN_CAMPAIGN_IDS, next.toString()).apply();
    }

    public static void schedulePeriodicSync(Context context) {
        try {
            Constraints constraints = new Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build();
            PeriodicWorkRequest request = new PeriodicWorkRequest.Builder(
                NotificationSyncWorker.class,
                15,
                TimeUnit.MINUTES
            )
                .setConstraints(constraints)
                .build();
            WorkManager.getInstance(context.getApplicationContext()).enqueueUniquePeriodicWork(
                WORK_NAME_PERIODIC_SYNC,
                ExistingPeriodicWorkPolicy.UPDATE,
                request
            );
        } catch (Exception ignored) {
            // Never crash startup if WorkManager cannot be scheduled on a restricted runtime.
        }
    }

    public static String channelForCategory(String category) {
        if ("app_update".equals(category)) return CHANNEL_APP_UPDATE;
        if ("study_reminder".equals(category)) return CHANNEL_DAILY_STUDY;
        return CHANNEL_ANNOUNCEMENTS;
    }

    public static JSONObject readPreferencesJson(Context context) {
        String raw = prefs(context).getString(KEY_PREFS_JSON, "{}");
        try {
            return new JSONObject(raw != null ? raw : "{}");
        } catch (Exception ignored) {
            return new JSONObject();
        }
    }

    public static boolean isChannelAllowedByPrefs(Context context, String channelId) {
        JSONObject p = readPreferencesJson(context);
        if (!p.optBoolean("masterEnabled", true)) return false;
        if (CHANNEL_DAILY_STUDY.equals(channelId)) return p.optBoolean("dailyStudyEnabled", true);
        if (CHANNEL_STREAK_GUARD.equals(channelId)) return p.optBoolean("streakGuardEnabled", true);
        if (CHANNEL_APP_UPDATE.equals(channelId)) return p.optBoolean("appUpdateEnabled", true);
        if (CHANNEL_ANNOUNCEMENTS.equals(channelId)) return p.optBoolean("announcementsEnabled", true);
        return true;
    }

    public static boolean hasNotificationPermission(Context context) {
        if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) {
            return false;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED;
        }
        return true;
    }

    public static boolean isIgnoringBatteryOptimizations(Context context) {
        if (context == null) return false;
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true;
        try {
            PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
            return pm != null && pm.isIgnoringBatteryOptimizations(context.getPackageName());
        } catch (Exception ignored) {
            return false;
        }
    }

    public static boolean canScheduleExactAlarms(Context context) {
        if (context == null) return false;
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true;
        try {
            AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            return am != null && am.canScheduleExactAlarms();
        } catch (Exception ignored) {
            return false;
        }
    }

    public static final class NetworkStatus {
        public final boolean connected;
        public final String type;
        public final boolean metered;

        public NetworkStatus(boolean connected, String type, boolean metered) {
            this.connected = connected;
            this.type = type;
            this.metered = metered;
        }
    }

    public static NetworkStatus getNetworkStatus(Context context) {
        if (context == null) return new NetworkStatus(true, "other", false);
        try {
            ConnectivityManager cm = (ConnectivityManager) context.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return new NetworkStatus(true, "other", false);
            Network network = cm.getActiveNetwork();
            if (network == null) return new NetworkStatus(false, "offline", false);
            NetworkCapabilities caps = cm.getNetworkCapabilities(network);
            if (caps == null) return new NetworkStatus(false, "offline", false);
            boolean connected = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
            if (!caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)) {
                return new NetworkStatus(false, "offline", false);
            }
            boolean metered = !caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED);
            String type = "other";
            if (caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) {
                type = "wifi";
            } else if (caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)) {
                type = "cellular";
            } else if (caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)) {
                type = "ethernet";
            }
            return new NetworkStatus(connected || caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET), type, metered);
        } catch (Exception ignored) {
            return new NetworkStatus(true, "other", false);
        }
    }

    public static boolean isWithinQuietHours(Context context) {
        JSONObject p = readPreferencesJson(context);
        if (!p.optBoolean("quietHoursEnabled", true)) return false;
        int start = parseTimeToMinutes(p.optString("quietStartTime", "22:30"));
        int end = parseTimeToMinutes(p.optString("quietEndTime", "08:00"));
        if (start < 0 || end < 0 || start == end) return false;
        Calendar cal = Calendar.getInstance();
        int now = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE);
        if (start < end) {
            return now >= start && now < end;
        }
        return now >= start || now < end;
    }

    private static int parseTimeToMinutes(String hhmm) {
        if (hhmm == null || !hhmm.matches("^([01][0-9]|2[0-3]):[0-5][0-9]$")) return -1;
        String[] parts = hhmm.split(":");
        return Integer.parseInt(parts[0]) * 60 + Integer.parseInt(parts[1]);
    }

    public static String normalizeChannel(String channelId) {
        if (CHANNEL_STREAK_GUARD.equals(channelId)) return CHANNEL_STREAK_GUARD;
        if (CHANNEL_APP_UPDATE.equals(channelId)) return CHANNEL_APP_UPDATE;
        if (CHANNEL_ANNOUNCEMENTS.equals(channelId)) return CHANNEL_ANNOUNCEMENTS;
        return CHANNEL_DAILY_STUDY;
    }

    public static String postNotification(
        Context context,
        int id,
        String channelId,
        String title,
        String body,
        String route,
        boolean ignoreQuietHours
    ) {
        ensureChannels(context);
        if (!hasNotificationPermission(context)) {
            return "permission-denied";
        }
        String safeChannel = normalizeChannel(channelId);
        if (isChannelBlockedBySystem(context, safeChannel)) {
            return "channel-blocked";
        }
        if (!ignoreQuietHours && isWithinQuietHours(context)) {
            return "quiet-hours";
        }

        String safeTitle = title != null && !title.trim().isEmpty() ? title.trim() : "Lexi Tracker";
        String safeBody = body != null ? body.trim() : "";
        String safeRoute = route != null && !route.trim().isEmpty() ? route.trim() : "home";

        Intent tapIntent = new Intent(context, MainActivity.class);
        tapIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        tapIntent.putExtra(EXTRA_ROUTE, safeRoute);
        tapIntent.putExtra(EXTRA_NOTIFICATION_ID, id);

        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent contentIntent = PendingIntent.getActivity(context, id, tapIntent, flags);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, safeChannel)
            .setSmallIcon(R.drawable.ic_stat_lexi)
            .setContentTitle(safeTitle)
            .setContentText(safeBody)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(safeBody))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setContentIntent(contentIntent);

        try {
            NotificationManagerCompat.from(context).notify(id, builder.build());
            return "posted";
        } catch (SecurityException ignored) {
            return "permission-denied";
        }
    }

    public static void scheduleAlarms(Context context, JSONArray items) {
        cancelScheduledAlarmsOnly(context);
        JSONArray safeItems = items != null ? items : new JSONArray();
        prefs(context).edit().putString(KEY_SCHEDULED_ITEMS_JSON, safeItems.toString()).apply();

        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) return;

        long now = System.currentTimeMillis();
        for (int i = 0; i < safeItems.length(); i++) {
            JSONObject item = safeItems.optJSONObject(i);
            if (item == null) continue;
            int id = item.optInt("id", 0);
            long triggerAtMs = item.optLong("triggerAtMs", 0L);
            if (id <= 0 || triggerAtMs <= now) continue;

            String channelId = normalizeChannel(item.optString("channelId", CHANNEL_DAILY_STUDY));
            String title = item.optString("title", "Lexi Tracker");
            String body = item.optString("body", "");
            String route = item.optString("route", "study");

            PendingIntent pi = buildAlarmPendingIntent(context, id, channelId, title, body, route);
            try {
                if (canScheduleExactAlarms(context)) {
                    try {
                        alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
                    } catch (SecurityException ignored) {
                        alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
                    }
                } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
                } else {
                    alarmManager.set(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
                }
            } catch (Exception ignored) {
                // Skip individual alarm failure without blocking remaining reminders.
            }
        }
    }

    public static void cancelAllAlarms(Context context) {
        cancelScheduledAlarmsOnly(context);
        prefs(context).edit().putString(KEY_SCHEDULED_ITEMS_JSON, "[]").apply();
    }

    public static void rescheduleStoredAlarms(Context context) {
        String raw = prefs(context).getString(KEY_SCHEDULED_ITEMS_JSON, "[]");
        try {
            JSONArray items = new JSONArray(raw != null ? raw : "[]");
            scheduleAlarms(context, items);
        } catch (Exception ignored) {
            // Ignore corrupted schedule payload.
        }
    }

    private static void cancelScheduledAlarmsOnly(Context context) {
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager == null) return;
        String raw = prefs(context).getString(KEY_SCHEDULED_ITEMS_JSON, "[]");
        try {
            JSONArray items = new JSONArray(raw != null ? raw : "[]");
            for (int i = 0; i < items.length(); i++) {
                JSONObject item = items.optJSONObject(i);
                if (item == null) continue;
                int id = item.optInt("id", 0);
                if (id <= 0) continue;
                PendingIntent pi = buildAlarmPendingIntent(context, id, "", "", "", "");
                alarmManager.cancel(pi);
                pi.cancel();
            }
        } catch (Exception ignored) {
            // Ignore malformed prior schedule.
        }
    }

    private static PendingIntent buildAlarmPendingIntent(
        Context context,
        int id,
        String channelId,
        String title,
        String body,
        String route
    ) {
        Intent intent = new Intent(context, NotificationAlarmReceiver.class);
        intent.setAction(ACTION_FIRE_ALARM + "." + id);
        intent.putExtra(EXTRA_NOTIFICATION_ID, id);
        intent.putExtra(EXTRA_CHANNEL_ID, channelId);
        intent.putExtra(EXTRA_TITLE, title);
        intent.putExtra(EXTRA_BODY, body);
        intent.putExtra(EXTRA_ROUTE, route);

        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getBroadcast(context, id, intent, flags);
    }
}
