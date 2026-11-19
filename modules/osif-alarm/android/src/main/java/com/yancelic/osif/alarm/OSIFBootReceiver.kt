package com.yancelic.osif.alarm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.PowerManager
import kotlin.concurrent.thread

class OSIFBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    val pendingResult = goAsync()
    val appCtx = context.applicationContext
    val pm = appCtx.getSystemService(Context.POWER_SERVICE) as? PowerManager
    val wakeLock = pm?.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "OSIF:BootRescheduleWakeLock")
    thread {
      try {
        wakeLock?.acquire(10000L)
        OSIFAlarmEngine.rescheduleAllOnSystemEvent(appCtx)
      } finally {
        try {
          if (wakeLock?.isHeld == true) {
            wakeLock.release()
          }
        } catch (_: Exception) {}
        pendingResult.finish()
      }
    }
  }
}
