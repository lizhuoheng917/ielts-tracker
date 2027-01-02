package me.zhuoheng.lexi.tracker;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;

@CapacitorPlugin(name = "AppLauncher")
public class AppLauncherPlugin extends Plugin {
    private static final Set<String> ALLOWED_PACKAGES = new HashSet<>(Collections.singletonList(
        "me.zhuoheng.lexi.words"
    ));

    @PluginMethod
    public void launchPackage(PluginCall call) {
        String packageName = call.getString("packageName");
        JSObject result = new JSObject();
        if (packageName == null || !ALLOWED_PACKAGES.contains(packageName.trim())) {
            result.put("launched", false);
            call.resolve(result);
            return;
        }

        String target = packageName.trim();
        try {
            Context context = getContext();
            PackageManager pm = context.getPackageManager();
            Intent launchIntent = pm.getLaunchIntentForPackage(target);
            if (launchIntent == null) {
                result.put("launched", false);
                call.resolve(result);
                return;
            }
            launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(launchIntent);
            result.put("launched", true);
            call.resolve(result);
        } catch (Exception ignored) {
            result.put("launched", false);
            call.resolve(result);
        }
    }
}
