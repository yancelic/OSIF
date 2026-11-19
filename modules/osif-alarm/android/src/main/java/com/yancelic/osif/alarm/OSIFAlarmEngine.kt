package com.yancelic.osif.alarm

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.media.AudioAttributes
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import android.util.Log
import androidx.core.app.AlarmManagerCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.work.Data
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequest
import androidx.work.WorkManager
import java.util.concurrent.TimeUnit

object OSIFAlarmEngine {
  private const val TAG = "OSIFAlarmEngine"
  const val CHANNEL_ID = "osif-birthday-alerts"
  const val CHANNEL_NAME = "Doğum Günü Hatırlatmaları"
  const val CHANNEL_DESC = "Doğum günü, yıldönümü ve özel gün hatırlatıcı alarmları"
  const val EXTRA_ALARM_ID = "alarm_id"
  private const val WORK_TAG = "osif_alarm"
  private const val CATCHUP_WINDOW_MS = 24L * 60L * 60L * 1000L

  fun ensureChannel(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
    val existing = nm.getNotificationChannel(CHANNEL_ID)
    if (existing != null && existing.importance >= NotificationManager.IMPORTANCE_HIGH) {
      return
    }
    val channel = NotificationChannel(
      CHANNEL_ID,
      CHANNEL_NAME,
      NotificationManager.IMPORTANCE_HIGH
    ).apply {
      description = CHANNEL_DESC
      enableLights(true)
      lightColor = Color.parseColor("#D97706")
      enableVibration(true)
      vibrationPattern = longArrayOf(0L, 250L, 250L, 250L)
      setShowBadge(true)
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      val audioAttrs = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_NOTIFICATION)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build()
      setSound(Settings.System.DEFAULT_NOTIFICATION_URI, audioAttrs)
    }
    nm.createNotificationChannel(channel)
  }

  private fun buildAlarmPendingIntent(context: Context, id: String): PendingIntent {
    val intent = Intent(context.applicationContext, OSIFAlarmReceiver::class.java).apply {
      data = Uri.parse("osif://alarm/${Uri.encode(id)}")
      putExtra(EXTRA_ALARM_ID, id)
    }
    val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    } else {
      PendingIntent.FLAG_UPDATE_CURRENT
    }
    return PendingIntent.getBroadcast(context.applicationContext, id.hashCode(), intent, flags)
  }

  private fun buildShowAppPendingIntent(context: Context, id: String, contactId: String): PendingIntent {
    val appCtx = context.applicationContext
    val launchIntent = (appCtx.packageManager.getLaunchIntentForPackage(appCtx.packageName) ?: Intent(Intent.ACTION_MAIN).apply {
      addCategory(Intent.CATEGORY_LAUNCHER)
      setPackage(appCtx.packageName)
    }).apply {
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
      putExtra("osif_alarm_id", id)
      if (contactId.isNotEmpty()) {
        putExtra("osif_contact_id", contactId)
      }
    }
    val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    } else {
      PendingIntent.FLAG_UPDATE_CURRENT
    }
    return PendingIntent.getActivity(appCtx, ("open_$id").hashCode(), launchIntent, flags)
  }

  fun scheduleAlarm(context: Context, alarm: StoredAlarm): String {
    val appCtx = context.applicationContext
    ensureChannel(appCtx)
    OSIFAlarmStore.saveAlarm(appCtx, alarm)

    val now = System.currentTimeMillis()
    val triggerAt = maxOf(alarm.triggerAtMillis, now + 1000L)
    val delayMs = maxOf(0L, triggerAt - now)

    val alarmManager = appCtx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val operation = buildAlarmPendingIntent(appCtx, alarm.id)
    val showIntent = buildShowAppPendingIntent(appCtx, alarm.id, alarm.contactId)

    val canExact = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      alarmManager.canScheduleExactAlarms()
    } else {
      true
    }

    val mode: String = if (canExact) {
      try {
        val info = AlarmManager.AlarmClockInfo(triggerAt, showIntent)
        alarmManager.setAlarmClock(info, operation)
        "alarm_clock"
      } catch (e: SecurityException) {
        Log.w(TAG, "setAlarmClock SecurityException for ${alarm.id}, trying setExactAndAllowWhileIdle", e)
        AlarmManagerCompat.setExactAndAllowWhileIdle(
          alarmManager,
          AlarmManager.RTC_WAKEUP,
          triggerAt,
          operation
        )
        "exact_idle"
      } catch (e: Exception) {
        Log.w(TAG, "setAlarmClock failed for ${alarm.id}, falling back to setExactAndAllowWhileIdle", e)
        AlarmManagerCompat.setExactAndAllowWhileIdle(
          alarmManager,
          AlarmManager.RTC_WAKEUP,
          triggerAt,
          operation
        )
        "exact_idle"
      }
    } else {
      AlarmManagerCompat.setAndAllowWhileIdle(
        alarmManager,
        AlarmManager.RTC_WAKEUP,
        triggerAt,
        operation
      )
      "inexact_idle"
    }

    // WorkManager yedek görevini kur (AlarmManager OEM tarafından durdurulursa devreye girer)
    try {
      val inputData = Data.Builder()
        .putString(EXTRA_ALARM_ID, alarm.id)
        .build()
      val workRequest = OneTimeWorkRequest.Builder(OSIFAlarmWorker::class.java)
        .setInitialDelay(delayMs + 5000L, TimeUnit.MILLISECONDS)
        .setInputData(inputData)
        .addTag(WORK_TAG)
        .build()
      WorkManager.getInstance(appCtx).enqueueUniqueWork(
        "osif_alarm_${alarm.id}",
        ExistingWorkPolicy.REPLACE,
        workRequest
      )
    } catch (e: Exception) {
      Log.w(TAG, "WorkManager backup enqueue skipped for ${alarm.id}: ${e.message}")
    }

    Log.d(TAG, "Scheduled alarm ${alarm.id} at $triggerAt via $mode")
    return mode
  }

  fun cancelAlarm(context: Context, id: String) {
    val appCtx = context.applicationContext
    val alarmManager = appCtx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    try {
      alarmManager.cancel(buildAlarmPendingIntent(appCtx, id))
    } catch (_: Exception) {}
    try {
      WorkManager.getInstance(appCtx).cancelUniqueWork("osif_alarm_$id")
    } catch (_: Exception) {}
    OSIFAlarmStore.removeAlarm(appCtx, id)
  }

  fun cancelAllAlarms(context: Context) {
    val appCtx = context.applicationContext
    val alarmManager = appCtx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val existing = OSIFAlarmStore.getAllAlarms(appCtx)
    for (alarm in existing) {
      try {
        alarmManager.cancel(buildAlarmPendingIntent(appCtx, alarm.id))
      } catch (_: Exception) {}
      try {
        WorkManager.getInstance(appCtx).cancelUniqueWork("osif_alarm_${alarm.id}")
      } catch (_: Exception) {}
    }
    try {
      WorkManager.getInstance(appCtx).cancelAllWorkByTag(WORK_TAG)
    } catch (_: Exception) {}
    OSIFAlarmStore.clearAllAlarms(appCtx)
  }

  @SuppressLint("MissingPermission")
  fun fireAlarmNow(context: Context, id: String, source: String) {
    val appCtx = context.applicationContext
    val pm = appCtx.getSystemService(Context.POWER_SERVICE) as? PowerManager
    val wakeLock = pm?.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "OSIF:BirthdayAlarmWakeLock")
    try {
      wakeLock?.acquire(5000L)

      val alarm = OSIFAlarmStore.getAlarm(appCtx, id)
      if (alarm == null) {
        Log.d(TAG, "Alarm $id not found in store (source=$source)")
        return
      }

      if (!OSIFAlarmStore.markDeliveredIfFirst(appCtx, alarm.id, alarm.triggerAtMillis)) {
        Log.d(TAG, "Alarm $id already delivered (source=$source)")
        return
      }

      if (source == "alarm_receiver") {
        try {
          WorkManager.getInstance(appCtx).cancelUniqueWork("osif_alarm_${alarm.id}")
        } catch (_: Exception) {}
      }

      ensureChannel(appCtx)

      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        val granted = ContextCompat.checkSelfPermission(
          appCtx,
          Manifest.permission.POST_NOTIFICATIONS
        ) == PackageManager.PERMISSION_GRANTED
        if (!granted) {
          Log.w(TAG, "POST_NOTIFICATIONS permission not granted; cannot display notification ${alarm.id}")
          return
        }
      }

      val nmCompat = NotificationManagerCompat.from(appCtx)
      if (!nmCompat.areNotificationsEnabled()) {
        Log.w(TAG, "Notifications are disabled at OS level; skipping ${alarm.id}")
        return
      }

      val openPendingIntent = buildShowAppPendingIntent(appCtx, alarm.id, alarm.contactId)
      val smallIconRes = if (appCtx.applicationInfo.icon != 0) {
        appCtx.applicationInfo.icon
      } else {
        android.R.drawable.ic_popup_reminder
      }

      val notification = NotificationCompat.Builder(appCtx, CHANNEL_ID)
        .setSmallIcon(smallIconRes)
        .setContentTitle(alarm.title)
        .setContentText(alarm.body)
        .setStyle(NotificationCompat.BigTextStyle().bigText(alarm.body))
        .setPriority(NotificationCompat.PRIORITY_HIGH)
        .setCategory(NotificationCompat.CATEGORY_REMINDER)
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        .setAutoCancel(true)
        .setDefaults(NotificationCompat.DEFAULT_ALL)
        .setWhen(System.currentTimeMillis())
        .setShowWhen(true)
        .setContentIntent(openPendingIntent)
        .build()

      nmCompat.notify(alarm.id.hashCode(), notification)
      Log.d(TAG, "Notification posted synchronously for ${alarm.id} via $source")
    } catch (e: Exception) {
      Log.e(TAG, "Error firing alarm $id from $source", e)
    } finally {
      try {
        if (wakeLock?.isHeld == true) {
          wakeLock.release()
        }
      } catch (_: Exception) {}
    }
  }

  fun rescheduleAllOnSystemEvent(context: Context) {
    val appCtx = context.applicationContext
    val now = System.currentTimeMillis()
    val alarms = OSIFAlarmStore.getAllAlarms(appCtx)
    for (alarm in alarms) {
      try {
        if (alarm.triggerAtMillis <= now) {
          if (now - alarm.triggerAtMillis <= CATCHUP_WINDOW_MS) {
            fireAlarmNow(appCtx, alarm.id, "boot_catchup")
          } else {
            OSIFAlarmStore.removeAlarm(appCtx, alarm.id)
          }
        } else {
          scheduleAlarm(appCtx, alarm)
        }
      } catch (e: Exception) {
        Log.w(TAG, "Failed rescheduling alarm ${alarm.id}: ${e.message}")
      }
    }
  }
}
