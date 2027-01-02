package me.zhuoheng.lexi.tracker;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import org.json.JSONArray;

@CapacitorPlugin(
    name = "AppNotifications",
    permissions = {
        @Permission(
            alias = "notifications",
            strings = { Manifest.permission.POST_NOTIFICATIONS }
        )
    }
)
public class AppNotificationsPlugin extends Plugin {
    private static AppNotificationsPlugin activeInstance;
    private static String pendingTappedRoute;

    @Override
    public void load() {
        super.load();
        activeInstance = this;
        NotificationHelper.ensureChannels(getContext());
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        NotificationHelper.ensureChannels(getContext());
        if (hasListeners("permissionChanged")) {
            notifyListeners("permissionChanged", buildPermissionStatus());
        }
    }

    @Override
    protected void handleOnDestroy() {
        if (activeInstance == this) {
            activeInstance = null;
        }
        super.handleOnDestroy();
    }

    public static void dispatchTappedRoute(String route) {
        if (route == null || route.trim().isEmpty()) return;
        String safeRoute = route.trim();
        AppNotificationsPlugin instance = activeInstance;
        if (instance != null && instance.hasListeners("notificationTapped")) {
            JSObject payload = new JSObject();
            payload.put("route", safeRoute);
            instance.notifyListeners("notificationTapped", payload);
            pendingTappedRoute = null;
        } else {
            pendingTappedRoute = safeRoute;
        }
    }

    private JSObject buildPermissionStatus() {
        Context context = getContext();
        NotificationHelper.ensureChannels(context);
        boolean systemEnabled = NotificationManagerCompat.from(context).areNotificationsEnabled();
        boolean runtimeGranted = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU
            || ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED;
        java.util.List<String> blockedList = NotificationHelper.getBlockedChannelIds(context);
        boolean channelsBlocked = blockedList.contains(NotificationHelper.CHANNEL_DAILY_STUDY);
        JSArray blockedChannels = new JSArray();
        for (String id : blockedList) {
            blockedChannels.put(id);
        }
        boolean granted = systemEnabled && runtimeGranted && !channelsBlocked;
        boolean canRequest = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !runtimeGranted;
        boolean ignoringBatteryOptimizations = NotificationHelper.isIgnoringBatteryOptimizations(context);
        boolean canScheduleExactAlarms = NotificationHelper.canScheduleExactAlarms(context);
        NotificationHelper.NetworkStatus network = NotificationHelper.getNetworkStatus(context);

        JSObject ret = new JSObject();
        ret.put("granted", granted);
        ret.put("canRequest", canRequest);
        ret.put("systemEnabled", systemEnabled);
        ret.put("channelsBlocked", channelsBlocked);
        ret.put("blockedChannels", blockedChannels);
        ret.put("sdkInt", Build.VERSION.SDK_INT);
        ret.put("ignoringBatteryOptimizations", ignoringBatteryOptimizations);
        ret.put("canScheduleExactAlarms", canScheduleExactAlarms);
        ret.put("networkConnected", network.connected);
        ret.put("networkType", network.type);
        ret.put("networkMetered", network.metered);
        return ret;
    }

    @PluginMethod
    public void getPermissionStatus(PluginCall call) {
        call.resolve(buildPermissionStatus());
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            call.resolve(buildPermissionStatus());
            return;
        }
        if (getPermissionState("notifications") == PermissionState.GRANTED) {
            call.resolve(buildPermissionStatus());
            return;
        }
        requestPermissionForAlias("notifications", call, "notificationsPermissionCallback");
    }

    @PermissionCallback
    private void notificationsPermissionCallback(PluginCall call) {
        call.resolve(buildPermissionStatus());
    }

    @PluginMethod
    public void openSystemSettings(PluginCall call) {
        try {
            Context context = getContext();
            Intent intent;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                intent.putExtra(Settings.EXTRA_APP_PACKAGE, context.getPackageName());
            } else {
                intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                intent.setData(Uri.fromParts("package", context.getPackageName(), null));
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception e) {
            JSObject ret = new JSObject();
            ret.put("opened", false);
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void syncPreferences(PluginCall call) {
        String prefsJson = call.getString("prefs", "{}");
        NotificationHelper.savePreferencesJson(getContext(), prefsJson);
        JSObject ret = new JSObject();
        ret.put("synced", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void scheduleLocalNotifications(PluginCall call) {
        JSArray items = call.getArray("items");
        JSONArray nativeItems = items != null ? items : new JSONArray();
        NotificationHelper.scheduleAlarms(getContext(), nativeItems);
        JSObject ret = new JSObject();
        ret.put("scheduled", nativeItems.length());
        call.resolve(ret);
    }

    @PluginMethod
    public void cancelAllLocalNotifications(PluginCall call) {
        NotificationHelper.cancelAllAlarms(getContext());
        JSObject ret = new JSObject();
        ret.put("cancelled", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void postUpdateNotification(PluginCall call) {
        int versionCode = call.getInt("versionCode", 0);
        String versionName = call.getString("versionName", "");
        String summary = call.getString("body", "点击打开应用内更新，体验最新优化。");
        JSObject ret = new JSObject();

        if (versionCode <= 0) {
            ret.put("posted", false);
            ret.put("reason", "invalid-version");
            call.resolve(ret);
            return;
        }

        SharedPreferences prefs = NotificationHelper.prefs(getContext());
        int lastNotified = prefs.getInt(NotificationHelper.KEY_LAST_UPDATE_NOTIFIED_CODE, 0);
        if (versionCode <= lastNotified) {
            ret.put("posted", false);
            ret.put("reason", "already-notified");
            call.resolve(ret);
            return;
        }

        if (!NotificationHelper.isChannelAllowedByPrefs(getContext(), NotificationHelper.CHANNEL_APP_UPDATE)) {
            ret.put("posted", false);
            ret.put("reason", "channel-disabled");
            call.resolve(ret);
            return;
        }

        String title = versionName != null && !versionName.trim().isEmpty()
            ? "Lexi Tracker v" + versionName.trim() + " 已发布"
            : "Lexi Tracker 发现新版本";
        String result = NotificationHelper.postNotification(
            getContext(),
            8800 + (versionCode % 100),
            NotificationHelper.CHANNEL_APP_UPDATE,
            title,
            summary,
            "update",
            false
        );
        boolean posted = "posted".equals(result);
        if (posted) {
            prefs.edit().putInt(NotificationHelper.KEY_LAST_UPDATE_NOTIFIED_CODE, versionCode).apply();
        }
        ret.put("posted", posted);
        ret.put("reason", result);
        call.resolve(ret);
    }

    @PluginMethod
    public void consumePendingRoute(PluginCall call) {
        String route = pendingTappedRoute;
        pendingTappedRoute = null;
        JSObject ret = new JSObject();
        ret.put("route", route != null ? route : "");
        call.resolve(ret);
    }

    @PluginMethod
    public void syncBackgroundAuth(PluginCall call) {
        String url = call.getString("supabaseUrl", "");
        String key = call.getString("supabaseKey", "");
        String token = call.getString("accessToken", "");
        String pullToken = call.getString("pullToken", "");
        String deviceId = call.getString("deviceId", "android");
        NotificationHelper.saveBackgroundSyncAuth(getContext(), url, key, token, pullToken, deviceId);
        NotificationHelper.schedulePeriodicSync(getContext());
        JSObject ret = new JSObject();
        ret.put("synced", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void postRemoteNotification(PluginCall call) {
        String campaignId = call.getString("id", "");
        String category = call.getString("category", "system_notice");
        String title = call.getString("title", "Lexi Tracker");
        String body = call.getString("body", "");
        String route = call.getString("actionRoute", "inbox");
        boolean isTest = Boolean.TRUE.equals(call.getBoolean("isTest", false));
        boolean bypassQuietHours = Boolean.TRUE.equals(call.getBoolean("bypassQuietHours", false));
        JSObject ret = new JSObject();

        if (campaignId == null || campaignId.trim().isEmpty()) {
            ret.put("posted", false);
            ret.put("reason", "invalid-id");
            call.resolve(ret);
            return;
        }
        if (NotificationHelper.isCampaignSeen(getContext(), campaignId)) {
            ret.put("posted", false);
            ret.put("reason", "already-seen");
            call.resolve(ret);
            return;
        }
        String channelId = NotificationHelper.channelForCategory(category);
        if (!isTest && !bypassQuietHours && !NotificationHelper.isChannelAllowedByPrefs(getContext(), channelId)) {
            ret.put("posted", false);
            ret.put("reason", "channel-disabled");
            call.resolve(ret);
            return;
        }
        int notifId = 7000 + Math.abs(campaignId.hashCode() % 1000);
        String result = NotificationHelper.postNotification(
            getContext(),
            notifId,
            channelId,
            title,
            body,
            route,
            isTest || bypassQuietHours
        );
        boolean posted = "posted".equals(result);
        if (posted) {
            NotificationHelper.markCampaignSeen(getContext(), campaignId);
        }
        ret.put("posted", posted);
        ret.put("reason", result);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestIgnoreBatteryOptimizations(PluginCall call) {
        Context context = getContext();
        String pkg = context.getPackageName();
        boolean opened = false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !NotificationHelper.isIgnoringBatteryOptimizations(context)) {
            Intent[] candidates = new Intent[] {
                new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + pkg)),
                new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS),
                new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", pkg, null)),
            };
            for (Intent intent : candidates) {
                try {
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    context.startActivity(intent);
                    opened = true;
                    break;
                } catch (Exception ignored) {
                    // Fall through to broader system settings page.
                }
            }
        } else {
            try {
                Intent intent = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(intent);
                opened = true;
            } catch (Exception ignored) {
                try {
                    Intent fallback = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", pkg, null));
                    fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    context.startActivity(fallback);
                    opened = true;
                } catch (Exception ignoredAgain) {
                    opened = false;
                }
            }
        }
        JSObject ret = new JSObject();
        ret.put("opened", opened);
        ret.put("ignoringBatteryOptimizations", NotificationHelper.isIgnoringBatteryOptimizations(context));
        call.resolve(ret);
    }

    @PluginMethod
    public void openExactAlarmSettings(PluginCall call) {
        Context context = getContext();
        String pkg = context.getPackageName();
        boolean opened = false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            try {
                Intent intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + pkg));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(intent);
                opened = true;
            } catch (Exception ignored) {
                opened = false;
            }
        }
        if (!opened) {
            try {
                Intent fallback = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", pkg, null));
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(fallback);
                opened = true;
            } catch (Exception ignored) {
                opened = false;
            }
        }
        JSObject ret = new JSObject();
        ret.put("opened", opened);
        ret.put("canScheduleExactAlarms", NotificationHelper.canScheduleExactAlarms(context));
        call.resolve(ret);
    }

    @PluginMethod
    public void triggerHaptic(PluginCall call) {
        String style = call.getString("style", "light");
        boolean played = false;
        try {
            Context context = getContext();
            Vibrator vibrator = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager manager = (VibratorManager) context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                if (manager != null) {
                    vibrator = manager.getDefaultVibrator();
                }
            } else {
                vibrator = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
            }
            if (vibrator != null && vibrator.hasVibrator()) {
                VibrationEffect effect;
                if ("medium".equals(style)) {
                    effect = VibrationEffect.createOneShot(28L, 160);
                } else if ("success".equals(style)) {
                    effect = VibrationEffect.createWaveform(new long[] { 0, 24, 55, 36 }, new int[] { 0, 140, 0, 200 }, -1);
                } else if ("warning".equals(style)) {
                    effect = VibrationEffect.createOneShot(42L, 180);
                } else if ("error".equals(style)) {
                    effect = VibrationEffect.createWaveform(new long[] { 0, 36, 45, 36 }, new int[] { 0, 200, 0, 200 }, -1);
                } else {
                    effect = VibrationEffect.createOneShot(16L, 110);
                }
                vibrator.vibrate(effect);
                played = true;
            }
        } catch (Exception ignored) {
            played = false;
        }
        JSObject ret = new JSObject();
        ret.put("played", played);
        call.resolve(ret);
    }
}
