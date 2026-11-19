package com.yancelic.osif.alarm

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.NotificationManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class OSIFAlarmModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("OSIFAlarm")

    AsyncFunction("scheduleAlarmAsync") {
      id: String,
      title: String,
      body: String,
      triggerAtMillis: Double,
      contactId: String,
      contactName: String,
      payloadJson: String ->
      val alarm = StoredAlarm(
        id = id,
        title = title,
        body = body,
        triggerAtMillis = triggerAtMillis.toLong(),
        contactId = contactId,
        contactName = contactName,
        payloadJson = payloadJson
      )
      OSIFAlarmEngine.scheduleAlarm(context.applicationContext, alarm)
    }

    AsyncFunction("cancelAlarmAsync") { id: String ->
      OSIFAlarmEngine.cancelAlarm(context.applicationContext, id)
    }

    AsyncFunction("cancelAllAlarmsAsync") {
      OSIFAlarmEngine.cancelAllAlarms(context.applicationContext)
    }

    AsyncFunction("getAllScheduledAlarmsAsync") {
      OSIFAlarmStore.getAllAlarms(context.applicationContext).map { alarm ->
        mapOf(
          "id" to alarm.id,
          "title" to alarm.title,
          "body" to alarm.body,
          "triggerAtMillis" to alarm.triggerAtMillis.toDouble(),
          "contactId" to alarm.contactId,
          "contactName" to alarm.contactName,
          "payloadJson" to alarm.payloadJson
        )
      }
    }

    AsyncFunction("getSystemDiagnosticsAsync") {
      buildSystemDiagnostics(context.applicationContext)
    }

    AsyncFunction("openBatteryOptimizationSettingsAsync") {
      val appCtx = context.applicationContext
      val candidates = mutableListOf<Intent>()
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
        candidates.add(
          Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
            data = Uri.parse("package:${appCtx.packageName}")
          }
        )
        candidates.add(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
      }
      candidates.add(buildAppDetailsIntent(appCtx))
      launchFirstAvailableIntent(candidates)
    }

    AsyncFunction("openXiaomiAutostartSettingsAsync") {
      val appCtx = context.applicationContext
      val appLabel = try {
        appCtx.applicationInfo.loadLabel(appCtx.packageManager).toString()
      } catch (_: Exception) {
        "OSIF"
      }
      val candidates = listOf(
        Intent().apply {
          component = ComponentName(
            "com.miui.securitycenter",
            "com.miui.permcenter.autostart.AutoStartManagementActivity"
          )
        },
        Intent("miui.intent.action.APP_PERM_EDITOR").apply {
          component = ComponentName(
            "com.miui.securitycenter",
            "com.miui.permcenter.permissions.PermissionsEditorActivity"
          )
          putExtra("extra_pkgname", appCtx.packageName)
        },
        Intent().apply {
          component = ComponentName(
            "com.miui.powerkeeper",
            "com.miui.powerkeeper.ui.HiddenAppsConfigActivity"
          )
          putExtra("package_name", appCtx.packageName)
          putExtra("package_label", appLabel)
        },
        Intent().apply {
          component = ComponentName(
            "com.miui.securitycenter",
            "com.miui.powercenter.PowerSettings"
          )
        },
        buildAppDetailsIntent(appCtx)
      )
      launchFirstAvailableIntent(candidates)
    }

    AsyncFunction("openExactAlarmSettingsAsync") {
      val appCtx = context.applicationContext
      val candidates = mutableListOf<Intent>()
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        candidates.add(
          Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM).apply {
            data = Uri.parse("package:${appCtx.packageName}")
          }
        )
      }
      candidates.add(buildAppDetailsIntent(appCtx))
      launchFirstAvailableIntent(candidates)
    }

    AsyncFunction("openNotificationSettingsAsync") {
      val appCtx = context.applicationContext
      val candidates = mutableListOf<Intent>()
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        candidates.add(
          Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
            putExtra(Settings.EXTRA_APP_PACKAGE, appCtx.packageName)
          }
        )
      }
      candidates.add(buildAppDetailsIntent(appCtx))
      launchFirstAvailableIntent(candidates)
    }
  }

  private fun buildSystemDiagnostics(appCtx: Context): Map<String, Any?> {
    OSIFAlarmEngine.ensureChannel(appCtx)
    val manufacturer = Build.MANUFACTURER ?: ""
    val brand = Build.BRAND ?: ""
    val model = Build.MODEL ?: ""
    val isXiaomiFamily = listOf(manufacturer, brand).any { value ->
      value.contains("xiaomi", ignoreCase = true) ||
        value.contains("redmi", ignoreCase = true) ||
        value.contains("poco", ignoreCase = true)
    }

    val areEnabled = NotificationManagerCompat.from(appCtx).areNotificationsEnabled()
    val postGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      ContextCompat.checkSelfPermission(
        appCtx,
        Manifest.permission.POST_NOTIFICATIONS
      ) == PackageManager.PERMISSION_GRANTED
    } else {
      true
    }
    val notificationsEnabled = areEnabled && postGranted

    val canScheduleExactAlarms = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      val am = appCtx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
      am.canScheduleExactAlarms()
    } else {
      true
    }

    val isIgnoringBatteryOptimizations = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      val pm = appCtx.getSystemService(Context.POWER_SERVICE) as PowerManager
      pm.isIgnoringBatteryOptimizations(appCtx.packageName)
    } else {
      true
    }

    val channelImportance = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val nm = appCtx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      nm.getNotificationChannel(OSIFAlarmEngine.CHANNEL_ID)?.importance ?: -1
    } else {
      4
    }

    return mapOf(
      "manufacturer" to manufacturer,
      "brand" to brand,
      "model" to model,
      "sdkInt" to Build.VERSION.SDK_INT,
      "isXiaomiFamily" to isXiaomiFamily,
      "notificationsEnabled" to notificationsEnabled,
      "canScheduleExactAlarms" to canScheduleExactAlarms,
      "isIgnoringBatteryOptimizations" to isIgnoringBatteryOptimizations,
      "channelId" to OSIFAlarmEngine.CHANNEL_ID,
      "channelImportance" to channelImportance,
      "nativeAlarmCount" to OSIFAlarmStore.getAllAlarms(appCtx).size
    )
  }

  private fun buildAppDetailsIntent(appCtx: Context): Intent {
    return Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
      data = Uri.parse("package:${appCtx.packageName}")
    }
  }

  @SuppressLint("BatteryLife")
  private fun launchFirstAvailableIntent(candidates: List<Intent>): Boolean {
    val hostContext = appContext.currentActivity ?: context.applicationContext
    val pm = hostContext.packageManager
    for (intent in candidates) {
      try {
        if (appContext.currentActivity == null) {
          intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        val resolved = pm.resolveActivity(intent, 0)
        if (resolved != null) {
          hostContext.startActivity(intent)
          return true
        }
      } catch (_: Exception) {
        // Bir sonraki alternatifi dene
      }
    }
    return false
  }
}
