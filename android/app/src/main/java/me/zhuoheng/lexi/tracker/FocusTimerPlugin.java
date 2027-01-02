package me.zhuoheng.lexi.tracker;

import android.content.Context;
import android.content.Intent;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "FocusTimer")
public class FocusTimerPlugin extends Plugin {
    @PluginMethod
    public void start(PluginCall call) {
        String mode = call.getString("mode", "countdown");
        String subjectLabel = call.getString("subjectLabel", "专注练习");
        Double rawBaseWall = call.getDouble("baseWallMs", (double) System.currentTimeMillis());
        long baseWallMs = rawBaseWall != null ? rawBaseWall.longValue() : System.currentTimeMillis();

        Context context = getContext();
        boolean started = false;
        try {
            Intent intent = new Intent(context, FocusTimerService.class);
            intent.setAction(FocusTimerService.ACTION_START);
            intent.putExtra(FocusTimerService.EXTRA_MODE, mode);
            intent.putExtra(FocusTimerService.EXTRA_SUBJECT_LABEL, subjectLabel);
            intent.putExtra(FocusTimerService.EXTRA_BASE_WALL_MS, baseWallMs);
            ContextCompat.startForegroundService(context, intent);
            started = true;
        } catch (Exception ignored) {
            started = false;
        }
        JSObject ret = new JSObject();
        ret.put("started", started);
        call.resolve(ret);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Context context = getContext();
        try {
            Intent intent = new Intent(context, FocusTimerService.class);
            intent.setAction(FocusTimerService.ACTION_STOP);
            context.stopService(intent);
        } catch (Exception ignored) {
            // Safe no-op if service is already stopped.
        }
        JSObject ret = new JSObject();
        ret.put("stopped", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void notifyFinished(PluginCall call) {
        String subjectLabel = call.getString("subjectLabel", "专注练习");
        int durationMinutes = call.getInt("durationMinutes", 0);
        String body = durationMinutes > 0
            ? "已完成「" + subjectLabel + "」" + durationMinutes + " 分钟专注，点击返回保存记录。"
            : "「" + subjectLabel + "」倒计时已结束，点击返回保存记录。";
        String reason = NotificationHelper.postNotification(
            getContext(),
            2903,
            NotificationHelper.CHANNEL_DAILY_STUDY,
            "专注计时已完成",
            body,
            "timer",
            true
        );
        JSObject ret = new JSObject();
        ret.put("posted", "posted".equals(reason));
        ret.put("reason", reason);
        call.resolve(ret);
    }
}
