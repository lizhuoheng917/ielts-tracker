package me.zhuoheng.lexi.tracker;

import android.content.Intent;
import android.content.res.Configuration;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.util.Locale;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        WebBundleUpdaterPlugin.prepareBundleBeforeBridgeStart(this);
        registerPlugin(AppUpdaterPlugin.class);
        registerPlugin(AppLauncherPlugin.class);
        registerPlugin(AppNotificationsPlugin.class);
        registerPlugin(AiKeepAlivePlugin.class);
        registerPlugin(FocusTimerPlugin.class);
        registerPlugin(WebBundleUpdaterPlugin.class);
        super.onCreate(savedInstanceState);

        NotificationHelper.ensureChannels(this);
        NotificationHelper.schedulePeriodicSync(this);
        dispatchNotificationIntent(getIntent());

        // Ensure content stays cleanly inside system bars on Android 15+ and
        // container runtimes (e.g. Huawei MatePad) where CSS env(safe-area-inset-*) may be 0.
        WindowCompat.setDecorFitsSystemWindows(getWindow(), true);
        applySystemBarAppearance();

        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            ViewCompat.setOnApplyWindowInsetsListener(contentView, (view, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(contentView);
        }

        // Lock WebView zoom & system font scaling so the app feels native instead of a zoomable webpage.
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        if (webView != null) {
            WebSettings settings = webView.getSettings();
            settings.setSupportZoom(false);
            settings.setBuiltInZoomControls(false);
            settings.setDisplayZoomControls(false);
            settings.setTextZoom(100);
            webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
            webView.setVerticalScrollBarEnabled(false);
            webView.setHorizontalScrollBarEnabled(false);

            String currentUa = settings.getUserAgentString();
            if (currentUa != null && !currentUa.contains("LexiApp/")) {
                String token = buildLexiAppUserAgentToken();
                settings.setUserAgentString(currentUa + " " + token);
            }
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        dispatchNotificationIntent(intent);
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        applySystemBarAppearance();
    }

    private void applySystemBarAppearance() {
        boolean isNight = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
            == Configuration.UI_MODE_NIGHT_YES;
        View decor = getWindow().getDecorView();
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), decor);
        if (controller != null) {
            controller.setAppearanceLightStatusBars(!isNight);
            controller.setAppearanceLightNavigationBars(!isNight);
        }
    }

    private void dispatchNotificationIntent(Intent intent) {
        if (intent == null) return;
        String route = intent.getStringExtra(NotificationHelper.EXTRA_ROUTE);
        if (route != null && !route.trim().isEmpty()) {
            AppNotificationsPlugin.dispatchTappedRoute(route);
            intent.removeExtra(NotificationHelper.EXTRA_ROUTE);
        }
    }

    private String buildLexiAppUserAgentToken() {
        String formFactor = getResources().getConfiguration().smallestScreenWidthDp >= 600
            ? "tablet"
            : "phone";
        String model = resolveDeviceDisplayName();
        if (model.isEmpty()) {
            return "LexiApp/1.0 (Android; " + formFactor + ")";
        }
        return "LexiApp/1.0 (Android; " + formFactor + "; " + model + ")";
    }

    private String resolveDeviceDisplayName() {
        String candidate = null;
        try {
            candidate = Settings.Global.getString(getContentResolver(), Settings.Global.DEVICE_NAME);
        } catch (Exception ignored) {
            // Fall back to Build manufacturer/model below.
        }
        String sanitized = sanitizeTokenPart(candidate);
        if (!isGenericDeviceName(sanitized)) {
            return sanitized;
        }

        String manufacturer = sanitizeTokenPart(Build.MANUFACTURER);
        String model = sanitizeTokenPart(Build.MODEL);
        if (model.isEmpty()) {
            return manufacturer;
        }
        if (manufacturer.isEmpty()) {
            return model;
        }
        if (model.toLowerCase(Locale.ROOT).startsWith(manufacturer.toLowerCase(Locale.ROOT))) {
            return model;
        }
        return sanitizeTokenPart(manufacturer + " " + model);
    }

    private static boolean isGenericDeviceName(String value) {
        if (value == null || value.isEmpty()) return true;
        String lower = value.toLowerCase(Locale.ROOT);
        return lower.equals("unknown") || lower.equals("localhost") || lower.equals("android");
    }

    private static String sanitizeTokenPart(String value) {
        if (value == null) return "";
        String cleaned = value
            .replaceAll("[\\r\\n;()]+", " ")
            .replaceAll("\\s+", " ")
            .trim();
        if (cleaned.length() > 60) {
            cleaned = cleaned.substring(0, 60).trim();
        }
        return cleaned;
    }
}
