package app.miloroute;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import java.util.UUID;

/** One replaceable, inexact local reminder. No boot receiver or remote push registration. */
public final class ReminderReceiver extends BroadcastReceiver {
    static final String ACTION = "app.miloroute.TRIP_REMINDER";
    static final String CHANNEL = "miloroute.trip-reminder";
    static final int ID = 1;
    static final String STORE = "miloroute.local-reminder", TOKEN = "active-generation";

    static void createChannel(Context context) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        manager.createNotificationChannel(new NotificationChannel(CHANNEL,
                context.getString(R.string.reminder_channel), NotificationManager.IMPORTANCE_DEFAULT));
    }

    static PendingIntent pending(Context context, String title, String body) {
        Intent intent = new Intent(context, ReminderReceiver.class).setAction(ACTION);
        String token = UUID.randomUUID().toString();
        if (!context.getSharedPreferences(STORE, Context.MODE_PRIVATE).edit().putString(TOKEN, token).commit())
            throw new IllegalStateException("Reminder generation could not be saved");
        intent.putExtra("title", title).putExtra("body", body).putExtra(TOKEN, token);
        return PendingIntent.getBroadcast(context, ID, intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void clear(Context context) {
        // Invalidate queued broadcasts before touching the fixed local alarm or notification.
        if (!context.getSharedPreferences(STORE, Context.MODE_PRIVATE).edit().remove(TOKEN).commit())
            throw new IllegalStateException("Reminder generation could not be cleared");
        Intent intent = new Intent(context, ReminderReceiver.class).setAction(ACTION);
        PendingIntent pending = PendingIntent.getBroadcast(context, ID, intent,
                PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
        if (pending != null) {
            context.getSystemService(AlarmManager.class).cancel(pending);
            pending.cancel();
        }
        context.getSystemService(NotificationManager.class).cancel(ID);
    }

    @Override public void onReceive(Context context, Intent intent) {
        if (intent == null || !ACTION.equals(intent.getAction())) return;
        String token = intent.getStringExtra(TOKEN);
        String active = context.getSharedPreferences(STORE, Context.MODE_PRIVATE).getString(TOKEN, null);
        if (token == null || !token.equals(active)) return;
        String title = intent.getStringExtra("title"), body = intent.getStringExtra("body");
        if (!validContent(title, body)) return;
        if (Build.VERSION.SDK_INT >= 33 && context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) return;
        createChannel(context);
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (!manager.areNotificationsEnabled()) return;
        Intent open = new Intent(context, MainActivity.class)
                .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent content = PendingIntent.getActivity(context, ID, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        manager.notify(ID, new Notification.Builder(context, CHANNEL)
                .setSmallIcon(R.drawable.ic_notification).setContentTitle(title).setContentText(body)
                .setStyle(new Notification.BigTextStyle().bigText(body)).setContentIntent(content)
                .setAutoCancel(true).setVisibility(Notification.VISIBILITY_PRIVATE).build());
    }

    static boolean validContent(String title, String body) {
        return title != null && !title.trim().isEmpty() && title.length() <= 120
                && body != null && !body.trim().isEmpty() && body.length() <= 500;
    }
}
