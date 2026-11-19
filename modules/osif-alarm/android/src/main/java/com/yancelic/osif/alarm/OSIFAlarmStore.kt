package com.yancelic.osif.alarm

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONObject

data class StoredAlarm(
  val id: String,
  val title: String,
  val body: String,
  val triggerAtMillis: Long,
  val contactId: String,
  val contactName: String,
  val payloadJson: String
)

object OSIFAlarmStore {
  private const val PREFS_NAME = "osif_reliable_alarms_v1"
  private const val ALARM_PREFIX = "alarm_"
  private const val DELIVERED_PREFIX = "delivered_"
  private const val DELIVERED_RETENTION_MS = 7L * 24L * 60L * 60L * 1000L

  private fun prefs(context: Context): SharedPreferences =
    context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  private fun alarmKey(id: String) = "$ALARM_PREFIX$id"
  private fun deliveredKey(id: String, triggerAtMillis: Long) = "$DELIVERED_PREFIX${id}_$triggerAtMillis"

  @Synchronized
  fun saveAlarm(context: Context, alarm: StoredAlarm) {
    val json = JSONObject().apply {
      put("id", alarm.id)
      put("title", alarm.title)
      put("body", alarm.body)
      put("triggerAtMillis", alarm.triggerAtMillis)
      put("contactId", alarm.contactId)
      put("contactName", alarm.contactName)
      put("payloadJson", alarm.payloadJson)
    }
    prefs(context).edit()
      .putString(alarmKey(alarm.id), json.toString())
      .remove(deliveredKey(alarm.id, alarm.triggerAtMillis))
      .commit()
  }

  @Synchronized
  fun getAlarm(context: Context, id: String): StoredAlarm? {
    val raw = prefs(context).getString(alarmKey(id), null) ?: return null
    return parseAlarm(raw)
  }

  @Synchronized
  fun getAllAlarms(context: Context): List<StoredAlarm> {
    val allEntries = prefs(context).all
    val result = mutableListOf<StoredAlarm>()
    for ((key, value) in allEntries) {
      if (key.startsWith(ALARM_PREFIX) && value is String) {
        parseAlarm(value)?.let { result.add(it) }
      }
    }
    return result.sortedBy { it.triggerAtMillis }
  }

  @Synchronized
  fun removeAlarm(context: Context, id: String) {
    prefs(context).edit().remove(alarmKey(id)).commit()
  }

  @Synchronized
  fun clearAllAlarms(context: Context) {
    val p = prefs(context)
    val editor = p.edit()
    for (key in p.all.keys) {
      if (key.startsWith(ALARM_PREFIX)) {
        editor.remove(key)
      }
    }
    editor.commit()
  }

  @Synchronized
  fun markDeliveredIfFirst(context: Context, id: String, triggerAtMillis: Long): Boolean {
    val p = prefs(context)
    val dKey = deliveredKey(id, triggerAtMillis)
    if (p.contains(dKey)) {
      p.edit().remove(alarmKey(id)).commit()
      return false
    }

    val now = System.currentTimeMillis()
    val cutoff = now - DELIVERED_RETENTION_MS
    val editor = p.edit()
    for ((key, value) in p.all) {
      if (key.startsWith(DELIVERED_PREFIX) && value is Long && value < cutoff) {
        editor.remove(key)
      }
    }
    editor.putLong(dKey, now)
    editor.remove(alarmKey(id))
    editor.commit()
    return true
  }

  private fun parseAlarm(raw: String): StoredAlarm? {
    return try {
      val obj = JSONObject(raw)
      val id = obj.optString("id", "")
      if (id.isEmpty()) return null
      StoredAlarm(
        id = id,
        title = obj.optString("title", "OSIF"),
        body = obj.optString("body", ""),
        triggerAtMillis = obj.optLong("triggerAtMillis", 0L),
        contactId = obj.optString("contactId", ""),
        contactName = obj.optString("contactName", ""),
        payloadJson = obj.optString("payloadJson", "{}")
      )
    } catch (_: Exception) {
      null
    }
  }
}
