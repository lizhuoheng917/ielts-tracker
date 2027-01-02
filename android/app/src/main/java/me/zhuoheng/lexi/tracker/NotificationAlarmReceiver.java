package me.zhuoheng.lexi.tracker;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class NotificationAlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        int id = intent.getIntExtra(NotificationHelper.EXTRA_NOTIFICATION_ID, 2001);
        String channelId = NotificationHelper.normalizeChannel(
            intent.getStringExtra(NotificationHelper.EXTRA_CHANNEL_ID)
        );
        String title = intent.getStringExtra(NotificationHelper.EXTRA_TITLE);
        String body = intent.getStringExtra(NotificationHelper.EXTRA_BODY);
        String route = intent.getStringExtra(NotificationHelper.EXTRA_ROUTE);

        if (!NotificationHelper.isChannelAllowedByPrefs(context, channelId)) {
            return;
        }

        NotificationHelper.postNotification(
            context,
            id,
            channelId,
            title,
            body,
            route,
            false
        );
    }
}
