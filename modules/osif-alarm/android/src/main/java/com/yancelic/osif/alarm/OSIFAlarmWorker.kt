package com.yancelic.osif.alarm

import android.content.Context
import androidx.work.Worker
import androidx.work.WorkerParameters

class OSIFAlarmWorker(
  appContext: Context,
  workerParams: WorkerParameters
) : Worker(appContext, workerParams) {

  override fun doWork(): Result {
    val alarmId = inputData.getString(OSIFAlarmEngine.EXTRA_ALARM_ID) ?: return Result.success()
    val alarm = OSIFAlarmStore.getAlarm(applicationContext, alarmId) ?: return Result.success()
    if (System.currentTimeMillis() >= alarm.triggerAtMillis - 5000L) {
      OSIFAlarmEngine.fireAlarmNow(applicationContext, alarmId, "work_manager_backup")
    }
    return Result.success()
  }
}
