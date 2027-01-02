package me.zhuoheng.lexi.tracker;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

public class FocusTimerService extends Service {
    public static final String ACTION_START = "me.zhuoheng.lexi.tracker.ACTION_FOCUS_TIMER_START";
    public static final String ACTION_STOP = "me.zhuoheng.lexi.tracker.ACTION_FOCUS_TIMER_STOP";
    public static final String EXTRA_MODE = "mode";
    public static final String EXTRA_SUBJECT_LABEL = "subjectLabel";
    public static final String EXTRA_BASE_WALL_MS = "baseWallMs";
    private static final int NOTIFICATION_ID = 2902;

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : null;
        if (ACTION_STOP.equals(action)) {
            stopGracefully();
            return START_NOT_STICKY;
        }

        NotificationHelper.ensureChannels(this);
        String mode = intent != null ? intent.getStringExtra(EXTRA_MODE) : "countdown";
        boolean isCountdown = !"stopwatch".equals(mode);
        String subject = intent != null ? intent.getStringExtra(EXTRA_SUBJECT_LABEL) : null;
        String safeSubject = (subject != null && !subject.trim().isEmpty()) ? subject.trim() : "专注练习";
        long nowMs = System.currentTimeMillis();
        long baseWallMs = intent != null ? intent.getLongExtra(EXTRA_BASE_WALL_MS, nowMs) : nowMs;

        Intent tapIntent = new Intent(this, MainActivity.class);
        tapIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        tapIntent.putExtra(NotificationHelper.EXTRA_ROUTE, "timer");
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent contentIntent = PendingIntent.getActivity(this, NOTIFICATION_ID, tapIntent, piFlags);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, NotificationHelper.CHANNEL_FOCUS_TIMER)
            .setSmallIcon(R.drawable.ic_stat_lexi)
            .setContentTitle(isCountdown ? "正在倒计时 · " + safeSubject : "正在专注计时 · " + safeSubject)
            .setContentText("点击返回 Lexi Tracker 查看当前进度")
            .setOngoing(true)
            .setSilent(true)
            .setOnlyAlertOnce(true)
            .setShowWhen(true)
            .setWhen(baseWallMs)
            .setUsesChronometer(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
            .setContentIntent(contentIntent);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            builder.setChronometerCountDown(isCountdown);
        }

        Notification notification = builder.build();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                startForeground(
                    NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
                );
            } else {
                startForeground(NOTIFICATION_ID, notification);
            }
        } catch (Exception ignored) {
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    private void stopGracefully() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE);
            } else {
                stopForeground(true);
            }
        } catch (Exception ignored) {
            // Ensure service exits cleanly even if foreground was never promoted.
        }
        stopSelf();
    }
}
