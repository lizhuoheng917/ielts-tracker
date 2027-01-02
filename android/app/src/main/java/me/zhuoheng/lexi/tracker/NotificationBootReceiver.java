package me.zhuoheng.lexi.tracker;

import android.app.AlarmManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class NotificationBootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED.equals(action)) {
            NotificationHelper.ensureChannels(context);
            NotificationHelper.rescheduleStoredAlarms(context);
            return;
        }
        if (
            Intent.ACTION_BOOT_COMPLETED.equals(action)
                || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
        ) {
            NotificationHelper.ensureChannels(context);
            NotificationHelper.rescheduleStoredAlarms(context);
            NotificationHelper.schedulePeriodicSync(context);
        }
    }
}
