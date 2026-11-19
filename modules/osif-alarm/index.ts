export interface OSIFScheduledAlarm {
  id: string;
  title: string;
  body: string;
  triggerAtMillis: number;
  contactId: string;
  contactName: string;
  payloadJson: string;
}

export interface OSIFSystemDiagnostics {
  manufacturer: string;
  brand: string;
  model: string;
  sdkInt: number;
  isXiaomiFamily: boolean;
  notificationsEnabled: boolean;
  canScheduleExactAlarms: boolean;
  isIgnoringBatteryOptimizations: boolean;
  channelId: string;
  channelImportance: number;
  nativeAlarmCount: number;
}

interface OSIFAlarmNativeModule {
  scheduleAlarmAsync(
    id: string,
    title: string,
    body: string,
    triggerAtMillis: number,
    contactId: string,
    contactName: string,
    payloadJson: string
  ): Promise<string>;
  cancelAlarmAsync(id: string): Promise<void>;
  cancelAllAlarmsAsync(): Promise<void>;
  getAllScheduledAlarmsAsync(): Promise<OSIFScheduledAlarm[]>;
  getSystemDiagnosticsAsync(): Promise<OSIFSystemDiagnostics>;
  openBatteryOptimizationSettingsAsync(): Promise<boolean>;
  openXiaomiAutostartSettingsAsync(): Promise<boolean>;
  openExactAlarmSettingsAsync(): Promise<boolean>;
  openNotificationSettingsAsync(): Promise<boolean>;
}

let nativeModule: OSIFAlarmNativeModule | null = null;

try {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const core = require('expo-modules-core');
  if (core && typeof core.requireOptionalNativeModule === 'function') {
    nativeModule = (core.requireOptionalNativeModule('OSIFAlarm') as OSIFAlarmNativeModule | null) ?? null;
  }
} catch {
  nativeModule = null;
}

export function isOSIFAlarmNativeAvailable(): boolean {
  return nativeModule !== null && typeof nativeModule.scheduleAlarmAsync === 'function';
}

export async function scheduleAlarmAsync(
  id: string,
  title: string,
  body: string,
  triggerAtMillis: number,
  contactId: string = '',
  contactName: string = '',
  payloadJson: string = '{}'
): Promise<string> {
  if (!nativeModule) {
    throw new Error('OSIFAlarm native module is not available');
  }
  return await nativeModule.scheduleAlarmAsync(
    id,
    title,
    body,
    triggerAtMillis,
    contactId,
    contactName,
    payloadJson
  );
}

export async function cancelAlarmAsync(id: string): Promise<void> {
  if (!nativeModule) return;
  await nativeModule.cancelAlarmAsync(id);
}

export async function cancelAllAlarmsAsync(): Promise<void> {
  if (!nativeModule) return;
  await nativeModule.cancelAllAlarmsAsync();
}

export async function getAllScheduledAlarmsAsync(): Promise<OSIFScheduledAlarm[]> {
  if (!nativeModule) return [];
  return await nativeModule.getAllScheduledAlarmsAsync();
}

export async function getSystemDiagnosticsAsync(): Promise<OSIFSystemDiagnostics | null> {
  if (!nativeModule || typeof nativeModule.getSystemDiagnosticsAsync !== 'function') {
    return null;
  }
  return await nativeModule.getSystemDiagnosticsAsync();
}

export async function openBatteryOptimizationSettingsAsync(): Promise<boolean> {
  if (!nativeModule || typeof nativeModule.openBatteryOptimizationSettingsAsync !== 'function') {
    return false;
  }
  return await nativeModule.openBatteryOptimizationSettingsAsync();
}

export async function openXiaomiAutostartSettingsAsync(): Promise<boolean> {
  if (!nativeModule || typeof nativeModule.openXiaomiAutostartSettingsAsync !== 'function') {
    return false;
  }
  return await nativeModule.openXiaomiAutostartSettingsAsync();
}

export async function openExactAlarmSettingsAsync(): Promise<boolean> {
  if (!nativeModule || typeof nativeModule.openExactAlarmSettingsAsync !== 'function') {
    return false;
  }
  return await nativeModule.openExactAlarmSettingsAsync();
}

export async function openNotificationSettingsAsync(): Promise<boolean> {
  if (!nativeModule || typeof nativeModule.openNotificationSettingsAsync !== 'function') {
    return false;
  }
  return await nativeModule.openNotificationSettingsAsync();
}
