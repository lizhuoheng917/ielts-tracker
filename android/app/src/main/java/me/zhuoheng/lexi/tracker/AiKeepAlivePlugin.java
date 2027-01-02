package me.zhuoheng.lexi.tracker;

import android.content.Context;
import android.content.Intent;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "AiKeepAlive")
public class AiKeepAlivePlugin extends Plugin {
    private static final int COMPLETED_NOTIFICATION_ID = 2902;

    @PluginMethod
    public void start(PluginCall call) {
        JSObject result = new JSObject();
        try {
            Context context = getContext();
            if (context == null) {
                result.put("started", false);
                call.resolve(result);
                return;
            }
            String label = call.getString("label", "AI 分析");
            Intent intent = new Intent(context, AiKeepAliveService.class);
            intent.setAction(AiKeepAliveService.ACTION_START);
            intent.putExtra(AiKeepAliveService.EXTRA_LABEL, label);
            ContextCompat.startForegroundService(context, intent);
            result.put("started", true);
        } catch (Exception ignored) {
            result.put("started", false);
        }
        call.resolve(result);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        JSObject result = new JSObject();
        try {
            Context context = getContext();
            if (context != null) {
                Intent intent = new Intent(context, AiKeepAliveService.class);
                intent.setAction(AiKeepAliveService.ACTION_STOP);
                context.stopService(intent);
            }
            result.put("stopped", true);
        } catch (Exception ignored) {
            result.put("stopped", false);
        }
        call.resolve(result);
    }

    @PluginMethod
    public void notifyCompleted(PluginCall call) {
        JSObject result = new JSObject();
        try {
            Context context = getContext();
            if (context == null) {
                result.put("posted", false);
                result.put("reason", "no-context");
                call.resolve(result);
                return;
            }
            String label = call.getString("label", "AI 分析");
            String route = call.getString("route", "home");
            String safeLabel = (label != null && !label.trim().isEmpty()) ? label.trim() : "AI 分析";
            String status = NotificationHelper.postNotification(
                context,
                COMPLETED_NOTIFICATION_ID,
                NotificationHelper.CHANNEL_ANNOUNCEMENTS,
                "Lexi AI 生成完成",
                "「" + safeLabel + "」已生成，点击返回查看结果。",
                route,
                true
            );
            result.put("posted", "posted".equals(status));
            result.put("reason", status);
        } catch (Exception ignored) {
            result.put("posted", false);
            result.put("reason", "error");
        }
        call.resolve(result);
    }
}
