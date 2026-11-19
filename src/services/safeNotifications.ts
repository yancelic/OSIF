/**
 * Safe Notifications Adapter
 *
 * Sıralı motor önceliği:
 * 1. Android üzerinde yerel `OSIFAlarm` modülü (AlarmManager.setAlarmClock + WorkManager yedeği)
 *    — MIUI/HyperOS dahil tüm Android cihazlarda uygulama tamamen kapatılsa bile alarmları tetikler.
 * 2. iOS veya uyumlu diğer ortamlarda `expo-notifications`.
 * 3. Expo Go SDK 53+ veya Node test ortamında `fallbackStore` mock'u.
 */

import { Platform } from 'react-native';
import type { OSIFSystemDiagnostics } from '../../modules/osif-alarm';

export type { OSIFSystemDiagnostics };

export interface SafeNotificationTrigger {
  type?: string;
  seconds?: number;
  date?: Date;
  value?: number;
  channelId?: string;
  [key: string]: unknown;
}

export interface SafeNotificationContent {
  title?: string | null;
  body?: string | null;
  sound?: string | boolean;
  priority?: string;
  channelId?: string;
  data?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface SafeNotificationRequest {
  identifier: string;
  content: SafeNotificationContent;
  trigger: SafeNotificationTrigger;
}

export type NotificationRequest = SafeNotificationRequest;
export type DateTriggerInput = any;

export type NotificationEngineName =
  | 'osif-native-alarm'
  | 'expo-notifications'
  | 'fallback-mock';

let nativeModule: any = null;
let isNativeSupported = false;

try {
  // Expo Go üzerinde doğrudan 'import' patladığı için dinamik require ile güvenli deneme yapılır
  const required = require('expo-notifications');
  if (required && typeof required.getPermissionsAsync === 'function') {
    nativeModule = required;
    isNativeSupported = true;
  }
} catch {
  nativeModule = null;
  isNativeSupported = false;
}

let osifAlarmModule: typeof import('../../modules/osif-alarm') | null = null;
try {
  osifAlarmModule = require('../../modules/osif-alarm');
} catch {
  osifAlarmModule = null;
}

const isReliableAlarmActive = (): boolean =>
  Platform.OS === 'android' &&
  osifAlarmModule !== null &&
  osifAlarmModule.isOSIFAlarmNativeAvailable();

export const isNotificationsSupported = isNativeSupported || isReliableAlarmActive();

export const isReliableNativeAlarmSupported = (): boolean => isReliableAlarmActive();

export const getNotificationEngineName = (): NotificationEngineName => {
  if (isReliableAlarmActive()) return 'osif-native-alarm';
  if (isNativeSupported) return 'expo-notifications';
  return 'fallback-mock';
};

let lastNativeError: string | null = null;

function recordNativeError(context: string, err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  const formatted = `${context}: ${msg}`;
  lastNativeError = formatted;
  console.warn(`[SafeNotifications] ${formatted}`);
  return formatted;
}

export const getLastNativeError = (): string | null => lastNativeError;

export const clearLastNativeError = (): void => {
  lastNativeError = null;
};

export const AndroidImportance = nativeModule?.AndroidImportance ?? {
  MAX: 7,
  HIGH: 6,
  DEFAULT: 5,
  LOW: 4,
  MIN: 3,
  NONE: 2,
  UNKNOWN: 0,
  UNSPECIFIED: 1,
};

export const AndroidNotificationPriority = nativeModule?.AndroidNotificationPriority ?? {
  MAX: 'max',
  HIGH: 'high',
  DEFAULT: 'default',
  LOW: 'low',
  MIN: 'min',
};

export const SchedulableTriggerInputTypes = nativeModule?.SchedulableTriggerInputTypes ?? {
  TIME_INTERVAL: 'timeInterval',
  DATE: 'date',
  DAILY: 'daily',
  WEEKLY: 'weekly',
  MONTHLY: 'monthly',
  YEARLY: 'yearly',
  CALENDAR: 'calendar',
};

export const setNotificationHandler = (handler: any) => {
  if (isNativeSupported && nativeModule?.setNotificationHandler) {
    try {
      nativeModule.setNotificationHandler(handler);
    } catch (err) {
      recordNativeError('setNotificationHandler', err);
    }
  }
};

const fallbackStore = new Map<string, SafeNotificationRequest>();

export const getPermissionsAsync = async () => {
  if (isNativeSupported && nativeModule?.getPermissionsAsync) {
    try {
      return await nativeModule.getPermissionsAsync();
    } catch (err) {
      recordNativeError('getPermissionsAsync', err);
    }
  }
  if (isReliableAlarmActive()) {
    try {
      const diag = await osifAlarmModule!.getSystemDiagnosticsAsync();
      if (diag) {
        return {
          status: diag.notificationsEnabled ? 'granted' : 'denied',
          granted: diag.notificationsEnabled,
        };
      }
    } catch (err) {
      recordNativeError('getPermissionsAsync(osifAlarm)', err);
    }
  }
  if (!isNativeSupported && !isReliableAlarmActive()) {
    return { status: 'granted', granted: true };
  }
  return { status: 'denied', granted: false };
};

export const requestPermissionsAsync = async () => {
  if (isNativeSupported && nativeModule?.requestPermissionsAsync) {
    try {
      return await nativeModule.requestPermissionsAsync();
    } catch (err) {
      recordNativeError('requestPermissionsAsync', err);
    }
  }
  if (isReliableAlarmActive()) {
    return await getPermissionsAsync();
  }
  if (!isNativeSupported && !isReliableAlarmActive()) {
    return { status: 'granted', granted: true };
  }
  return { status: 'denied', granted: false };
};

export const setNotificationChannelAsync = async (channelId: string, channel: any) => {
  if (isNativeSupported && nativeModule?.setNotificationChannelAsync) {
    try {
      // 'default' stringi Android Audio/SoundResolver tarafından hata logu üretebildiği için temizlenir
      const cleanChannel = channel ? { ...channel } : {};
      if (cleanChannel.sound === 'default') {
        delete cleanChannel.sound;
      }
      return await nativeModule.setNotificationChannelAsync(channelId, cleanChannel);
    } catch (err) {
      recordNativeError('setNotificationChannelAsync', err);
    }
  }
  return null;
};

function resolveTriggerMillis(trigger: any): number {
  if (!trigger) {
    return Date.now() + 1000;
  }
  if (trigger.date instanceof Date) {
    return trigger.date.getTime();
  }
  if (typeof trigger.date === 'string' || typeof trigger.date === 'number') {
    const t = new Date(trigger.date).getTime();
    if (!isNaN(t)) return t;
  }
  if (typeof trigger.value === 'number' && !isNaN(trigger.value)) {
    return trigger.value;
  }
  if (typeof trigger.seconds === 'number' && !isNaN(trigger.seconds)) {
    return Date.now() + Math.max(1, trigger.seconds) * 1000;
  }
  return Date.now() + 1000;
}

export const scheduleNotificationAsync = async (request: {
  identifier?: string;
  content: SafeNotificationContent;
  trigger: any;
}): Promise<string> => {
  const id =
    request.identifier || `osif_notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  if (isReliableAlarmActive()) {
    const triggerAtMillis = resolveTriggerMillis(request.trigger);
    const data = (request.content?.data || {}) as Record<string, unknown>;
    const contactId = typeof data.contactId === 'string' ? data.contactId : '';
    const contactName =
      typeof data.contactName === 'string'
        ? data.contactName
        : typeof data.name === 'string'
        ? data.name
        : '';
    let payloadJson = '{}';
    try {
      payloadJson = JSON.stringify({
        ...data,
        channelId: request.trigger?.channelId || request.content?.channelId || 'osif-birthday-alerts',
        triggerDate: new Date(triggerAtMillis).toISOString(),
      });
    } catch {}

    try {
      await osifAlarmModule!.scheduleAlarmAsync(
        id,
        request.content?.title || 'OSIF',
        request.content?.body || '',
        triggerAtMillis,
        contactId,
        contactName,
        payloadJson
      );
      lastNativeError = null;
      return id;
    } catch (err) {
      recordNativeError(`scheduleAlarmAsync(${id})`, err);
      throw err;
    }
  }

  if (isNativeSupported && nativeModule?.scheduleNotificationAsync) {
    try {
      const nativeId = await nativeModule.scheduleNotificationAsync({
        ...request,
        identifier: id,
      });
      lastNativeError = null;
      return nativeId;
    } catch (err) {
      recordNativeError(`scheduleNotificationAsync(${id})`, err);
      throw err;
    }
  }

  const entry: SafeNotificationRequest = {
    identifier: id,
    content: request.content,
    trigger: request.trigger,
  };
  fallbackStore.set(id, entry);
  return id;
};

export const cancelScheduledNotificationAsync = async (identifier: string): Promise<void> => {
  if (isReliableAlarmActive()) {
    try {
      await osifAlarmModule!.cancelAlarmAsync(identifier);
    } catch (err) {
      recordNativeError(`cancelAlarmAsync(${identifier})`, err);
    }
    if (isNativeSupported && nativeModule?.cancelScheduledNotificationAsync) {
      try {
        await nativeModule.cancelScheduledNotificationAsync(identifier);
      } catch {}
    }
    return;
  }

  if (isNativeSupported && nativeModule?.cancelScheduledNotificationAsync) {
    try {
      await nativeModule.cancelScheduledNotificationAsync(identifier);
    } catch (err) {
      recordNativeError(`cancelScheduledNotificationAsync(${identifier})`, err);
    }
    return;
  }

  fallbackStore.delete(identifier);
};

export const cancelAllScheduledNotificationsAsync = async (): Promise<void> => {
  if (isReliableAlarmActive()) {
    try {
      await osifAlarmModule!.cancelAllAlarmsAsync();
    } catch (err) {
      recordNativeError('cancelAllAlarmsAsync', err);
    }
    if (isNativeSupported && nativeModule?.cancelAllScheduledNotificationsAsync) {
      try {
        await nativeModule.cancelAllScheduledNotificationsAsync();
      } catch {}
    }
    return;
  }

  if (isNativeSupported && nativeModule?.cancelAllScheduledNotificationsAsync) {
    try {
      await nativeModule.cancelAllScheduledNotificationsAsync();
    } catch (err) {
      recordNativeError('cancelAllScheduledNotificationsAsync', err);
    }
    return;
  }

  fallbackStore.clear();
};

export const getAllScheduledNotificationsAsync = async (): Promise<SafeNotificationRequest[]> => {
  if (isReliableAlarmActive()) {
    try {
      const alarms = await osifAlarmModule!.getAllScheduledAlarmsAsync();
      return alarms.map((alarm) => {
        let parsedPayload: Record<string, unknown> = {};
        if (alarm.payloadJson) {
          try {
            parsedPayload = JSON.parse(alarm.payloadJson);
          } catch {}
        }
        const triggerDate = new Date(alarm.triggerAtMillis);
        return {
          identifier: alarm.id,
          content: {
            title: alarm.title,
            body: alarm.body,
            data: {
              ...parsedPayload,
              contactId: alarm.contactId || parsedPayload.contactId || '',
              contactName: alarm.contactName || parsedPayload.contactName || '',
              triggerDate: triggerDate.toISOString(),
            },
          },
          trigger: {
            type: SchedulableTriggerInputTypes.DATE,
            date: triggerDate,
            value: alarm.triggerAtMillis,
            channelId:
              (parsedPayload.channelId as string) || 'osif-birthday-alerts',
          },
        };
      });
    } catch (err) {
      recordNativeError('getAllScheduledAlarmsAsync', err);
      return [];
    }
  }

  if (isNativeSupported && nativeModule?.getAllScheduledNotificationsAsync) {
    try {
      const list = await nativeModule.getAllScheduledNotificationsAsync();
      return Array.isArray(list) ? list : [];
    } catch (err) {
      recordNativeError('getAllScheduledNotificationsAsync', err);
      return [];
    }
  }

  return Array.from(fallbackStore.values());
};

export const getSystemDiagnosticsAsync = async (): Promise<OSIFSystemDiagnostics | null> => {
  if (isReliableAlarmActive()) {
    try {
      return await osifAlarmModule!.getSystemDiagnosticsAsync();
    } catch (err) {
      recordNativeError('getSystemDiagnosticsAsync', err);
      return null;
    }
  }
  return null;
};

export const openBatteryOptimizationSettingsAsync = async (): Promise<boolean> => {
  if (osifAlarmModule?.isOSIFAlarmNativeAvailable()) {
    try {
      return await osifAlarmModule.openBatteryOptimizationSettingsAsync();
    } catch (err) {
      recordNativeError('openBatteryOptimizationSettingsAsync', err);
    }
  }
  return false;
};

export const openXiaomiAutostartSettingsAsync = async (): Promise<boolean> => {
  if (osifAlarmModule?.isOSIFAlarmNativeAvailable()) {
    try {
      return await osifAlarmModule.openXiaomiAutostartSettingsAsync();
    } catch (err) {
      recordNativeError('openXiaomiAutostartSettingsAsync', err);
    }
  }
  return false;
};

export const openExactAlarmSettingsAsync = async (): Promise<boolean> => {
  if (osifAlarmModule?.isOSIFAlarmNativeAvailable()) {
    try {
      return await osifAlarmModule.openExactAlarmSettingsAsync();
    } catch (err) {
      recordNativeError('openExactAlarmSettingsAsync', err);
    }
  }
  return false;
};

export const openNotificationSettingsAsync = async (): Promise<boolean> => {
  if (osifAlarmModule?.isOSIFAlarmNativeAvailable()) {
    try {
      return await osifAlarmModule.openNotificationSettingsAsync();
    } catch (err) {
      recordNativeError('openNotificationSettingsAsync', err);
    }
  }
  return false;
};

export default {
  isSupported: isNotificationsSupported,
  isReliableNativeAlarmSupported,
  getNotificationEngineName,
  getLastNativeError,
  clearLastNativeError,
  getSystemDiagnosticsAsync,
  openBatteryOptimizationSettingsAsync,
  openXiaomiAutostartSettingsAsync,
  openExactAlarmSettingsAsync,
  openNotificationSettingsAsync,
  setNotificationHandler,
  getPermissionsAsync,
  requestPermissionsAsync,
  setNotificationChannelAsync,
  scheduleNotificationAsync,
  cancelScheduledNotificationAsync,
  cancelAllScheduledNotificationsAsync,
  getAllScheduledNotificationsAsync,
  AndroidImportance,
  AndroidNotificationPriority,
  SchedulableTriggerInputTypes,
};
