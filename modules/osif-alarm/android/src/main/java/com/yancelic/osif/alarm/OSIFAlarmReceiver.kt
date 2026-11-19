package com.yancelic.osif.alarm

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class OSIFAlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    val alarmId = intent?.getStringExtra(OSIFAlarmEngine.EXTRA_ALARM_ID)
      ?: intent?.data?.lastPathSegment
      ?: return
    // Doğrudan ve senkron çalıştır: MIUI/HyperOS arka plan işlemini dondurmadan bildirim hemen düşsün
    OSIFAlarmEngine.fireAlarmNow(context.applicationContext, alarmId, "alarm_receiver")
  }
}
