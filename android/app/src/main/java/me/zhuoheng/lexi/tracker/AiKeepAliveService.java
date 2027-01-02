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

public class AiKeepAliveService extends Service {
    public static final String ACTION_START = "me.zhuoheng.lexi.tracker.ACTION_AI_KEEP_ALIVE_START";
    public static final String ACTION_STOP = "me.zhuoheng.lexi.tracker.ACTION_AI_KEEP_ALIVE_STOP";
    public static final String EXTRA_LABEL = "label";
    private static final int NOTIFICATION_ID = 2901;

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
        String label = intent != null ? intent.getStringExtra(EXTRA_LABEL) : null;
        String safeLabel = (label != null && !label.trim().isEmpty()) ? label.trim() : "AI 分析";

        Intent tapIntent = new Intent(this, MainActivity.class);
        tapIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            piFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent contentIntent = PendingIntent.getActivity(this, NOTIFICATION_ID, tapIntent, piFlags);

        Notification notification = new NotificationCompat.Builder(this, NotificationHelper.CHANNEL_AI_PROGRESS)
            .setSmallIcon(R.drawable.ic_stat_lexi)
            .setContentTitle("Lexi AI 正在后台生成")
            .setContentText("正在处理「" + safeLabel + "」，完成后将提示你。")
            .setOngoing(true)
            .setSilent(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_PROGRESS)
            .setContentIntent(contentIntent)
            .build();

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                startForeground(
                    NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_SHORT_SERVICE
                );
            } else {
                startForeground(NOTIFICATION_ID, notification);
            }
        } catch (Exception ignored) {
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    @Override
    public void onTimeout(int startId, int fgsType) {
        stopGracefully();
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
