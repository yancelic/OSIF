import * as Notifications from './safeNotifications';
import { Platform } from 'react-native';
import { Contact, PriorityTier, GiftStatus } from '../types';
import { isLeapYear } from '../utils/birthday';
import { getTurkishPossessive } from '../ui/labels';

// ---------------------------------------------------------------------------
// Tipler & Arayüzler (Types & Interfaces)
// ---------------------------------------------------------------------------

export type { Contact, PriorityTier, GiftStatus };

export type ContactTier =
  | PriorityTier
  | 1
  | 2
  | 3
  | 'tier1'
  | 'tier2'
  | 'tier3'
  | 'Tier 1'
  | 'Tier 2'
  | 'Tier 3'
  | '1'
  | '2'
  | '3';

export type ReminderType = 'T14' | 'T10' | 'T7' | 'T3' | 'T1' | 'T0' | (string & {});

export interface ScheduleContactOptions {
  referenceDate?: Date;
  triggerImmediateIfTodayPassed?: boolean;
}

export interface NotificationTriggerEvent {
  identifier: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  triggerDate: Date;
}

type NotificationTriggerCallback = (event: NotificationTriggerEvent) => void;
let onNotificationTriggeredListener: NotificationTriggerCallback | null = null;

export function setOnNotificationTriggeredListener(
  cb: NotificationTriggerCallback | null
): void {
  onNotificationTriggeredListener = cb;
}

const activeScheduledTimers = new Map<string, ReturnType<typeof setTimeout>>();

function clearScheduledTimer(identifier: string): void {
  const existing = activeScheduledTimers.get(identifier);
  if (existing) {
    clearTimeout(existing);
    activeScheduledTimers.delete(identifier);
  }
}

function clearContactTimers(contactId: string): void {
  const prefix = `${contactId}_`;
  for (const key of Array.from(activeScheduledTimers.keys())) {
    if (key.startsWith(prefix)) {
      clearScheduledTimer(key);
    }
  }
}

function clearAllScheduledTimers(): void {
  for (const key of Array.from(activeScheduledTimers.keys())) {
    clearScheduledTimer(key);
  }
}

export interface NotificationRule {
  type: ReminderType;
  daysBefore: number;
  hour: number;
  minute: number;
  title: string;
  getBody: (name: string) => string;
  isGiftReminder: boolean;
}

export interface ScheduledNotificationResult {
  identifier: string;
  triggerDate: Date;
  daysBefore: number;
  type: ReminderType;
  title: string;
  body: string;
}

export interface PendingNotificationSummary {
  identifier: string;
  title?: string | null;
  body?: string | null;
  triggerDate?: Date | null;
  triggerDateFormatted?: string | null;
  contactId?: string;
  type?: ReminderType | string;
  priority_tier?: PriorityTier;
  tier?: PriorityTier | number | string;
  data?: Record<string, unknown>;
  raw: Notifications.NotificationRequest;
}

// ---------------------------------------------------------------------------
// Yapılandırma & Bildirim Matrisi (Rules Matrix)
// ---------------------------------------------------------------------------

export const NOTIFICATION_CHANNEL_ID = 'osif-birthday-alerts';
export const MAX_OS_SCHEDULED_ALARMS = 100;

let schedulerOpQueue: Promise<unknown> = Promise.resolve();

function enqueueSchedulerOp<T>(fn: () => Promise<T>): Promise<T> {
  const run = schedulerOpQueue.then(fn, fn);
  schedulerOpQueue = run.catch(() => {});
  return run;
}

// Uygulama ön plandayken (foreground) bildirimlerin nasıl davranacağını belirler
try {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
} catch (e) {
  // Expo Go (SDK 53+) üzerinde bildirim işleyicisi kısıtlı olabilir
}

/**
 * 1. Bildirim Matrisi:
 * - Tier 1 (En Yakınlar):
 *   * T-10 gün sabah 10:00: "Hediye düşünmeye başladın mı? [İsim]'in zevklerine göz at."
 *   * T-3 gün sabah 10:00: "Hediye hazır mı? [İsim]'in doğum gününe 3 gün kaldı."
 *   * T-0 gün sabah 09:00: "Bugün [İsim]'in doğum günü! Kutlamayı unutma."
 * - Tier 2 (Arkadaşlar):
 *   * T-7 gün sabah 10:00: "Gelecek hafta [İsim]'in doğum günü. Bir plan veya hediye düşünüyor musun?"
 *   * T-0 gün sabah 09:00: "Bugün [İsim]'in doğum günü."
 * - Tier 3 (Tanıdıklar):
 *   * Sadece T-0 gün sabah 09:00: "Bugün [İsim]'in doğum günü."
 */
export const NOTIFICATION_MATRIX: Record<PriorityTier, NotificationRule[]> = {
  // Tier 1: En Yakınlar
  1: [
    {
      type: 'T10',
      daysBefore: 10,
      hour: 10,
      minute: 0,
      title: 'Hediye Hatırlatması',
      getBody: (name: string) =>
        `Hediye düşünmeye başladın mı? ${getTurkishPossessive(name)} zevklerine göz at.`,
      isGiftReminder: true,
    },
    {
      type: 'T3',
      daysBefore: 3,
      hour: 10,
      minute: 0,
      title: 'Hediye Hazır mı?',
      getBody: (name: string) =>
        `Hediye hazır mı? ${getTurkishPossessive(name)} doğum gününe 3 gün kaldı.`,
      isGiftReminder: true,
    },
    {
      type: 'T0',
      daysBefore: 0,
      hour: 9,
      minute: 0,
      title: 'Doğum Günü Kutlaması!',
      getBody: (name: string) =>
        `Bugün ${getTurkishPossessive(name)} doğum günü! Kutlamayı unutma.`,
      isGiftReminder: false,
    },
  ],

  // Tier 2: Arkadaşlar
  2: [
    {
      type: 'T7',
      daysBefore: 7,
      hour: 10,
      minute: 0,
      title: 'Doğum Günü Yaklaşıyor',
      getBody: (name: string) =>
        `Gelecek hafta ${getTurkishPossessive(name)} doğum günü. Bir plan veya hediye düşünüyor musun?`,
      isGiftReminder: true,
    },
    {
      type: 'T0',
      daysBefore: 0,
      hour: 9,
      minute: 0,
      title: 'Doğum Günü',
      getBody: (name: string) => `Bugün ${getTurkishPossessive(name)} doğum günü.`,
      isGiftReminder: false,
    },
  ],

  // Tier 3: Tanıdıklar
  3: [
    {
      type: 'T0',
      daysBefore: 0,
      hour: 9,
      minute: 0,
      title: 'Doğum Günü',
      getBody: (name: string) => `Bugün ${getTurkishPossessive(name)} doğum günü.`,
      isGiftReminder: false,
    },
  ],
};

// ---------------------------------------------------------------------------
// Tarih ve Yardımcı Fonksiyonlar (Date Helpers)
// ---------------------------------------------------------------------------

/**
 * Tier değerini standart 1 | 2 | 3 formatına normalleştirir.
 */
export function normalizeTier(tier?: ContactTier | number | string | null): PriorityTier {
  if (tier === 1 || tier === 'tier1' || tier === 'Tier 1' || tier === '1') return 1;
  if (tier === 2 || tier === 'tier2' || tier === 'Tier 2' || tier === '2') return 2;
  return 3;
}

/**
 * Doğum tarihi girdisinden Ay (1-12) ve Gün (1-31) bilgilerini saat dilimi (timezone)
 * sapmalarından etkilenmeden güvenle ayrıştırır. (Legacy desteği)
 */
export function parseBirthday(
  birthDate: string | Date
): { month: number; day: number } {
  if (birthDate instanceof Date) {
    if (isNaN(birthDate.getTime())) {
      throw new Error(`[NotificationScheduler] Geçersiz Date nesnesi: ${birthDate}`);
    }
    return { month: birthDate.getMonth() + 1, day: birthDate.getDate() };
  }

  if (typeof birthDate === 'string') {
    // "YYYY-MM-DD" veya "YYYY/MM/DD"
    const isoMatch = birthDate.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (isoMatch) {
      return {
        month: parseInt(isoMatch[2], 10),
        day: parseInt(isoMatch[3], 10),
      };
    }

    // "DD.MM.YYYY" veya "DD/MM/YYYY"
    const euroMatch = birthDate.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
    if (euroMatch) {
      return {
        month: parseInt(euroMatch[2], 10),
        day: parseInt(euroMatch[1], 10),
      };
    }

    // "MM-DD" veya "MM/DD"
    const monthDayMatch = birthDate.match(/^(\d{1,2})[-/](\d{1,2})$/);
    if (monthDayMatch) {
      return {
        month: parseInt(monthDayMatch[1], 10),
        day: parseInt(monthDayMatch[2], 10),
      };
    }

    // Standart Date parse alternatifi
    const parsed = new Date(birthDate);
    if (!isNaN(parsed.getTime())) {
      return { month: parsed.getMonth() + 1, day: parsed.getDate() };
    }
  }

  throw new Error(`[NotificationScheduler] Desteklenmeyen doğum tarihi biçimi: ${birthDate}`);
}

/**
 * Doğum ayı (1-12) ve gününe (1-31) göre bir sonraki doğum gününün tarihini hesaplar.
 * Eğer bu yılki doğum günü (ve sabah 09:00 bildirim saati) geçmişse,
 * sonraki yılın doğum gününü döndürür.
 * 29 Şubat artık yıl doğum günlerini artık olmayan yıllarda 28 Şubat olarak yönetir.
 *
 * Contact nesnesi ve legacy string/Date formatları için aşırı yüklemeler (overloads) içerir.
 */
export function getNextBirthday(
  birthMonth: number,
  birthDay: number,
  referenceDate?: Date
): Date;
export function getNextBirthday(
  contact: Contact,
  referenceDate?: Date
): Date;
export function getNextBirthday(
  birthDate: string | Date,
  referenceDate?: Date
): Date;
export function getNextBirthday(
  arg1: number | Contact | string | Date,
  arg2?: number | Date,
  arg3?: Date
): Date {
  let birthMonth: number;
  let birthDay: number;
  let referenceDate: Date;

  if (typeof arg1 === 'number') {
    birthMonth = arg1;
    birthDay = arg2 as number;
    referenceDate = arg3 instanceof Date ? arg3 : new Date();
  } else if (typeof arg1 === 'object' && arg1 !== null && !(arg1 instanceof Date) && 'birth_month' in arg1) {
    const contact = arg1 as Contact;
    birthMonth = contact.birth_month;
    birthDay = contact.birth_day;
    referenceDate = arg2 instanceof Date ? arg2 : new Date();
  } else {
    // string | Date desteği (legacy / geriye dönük uyumluluk)
    const parsed = parseBirthday(arg1 as string | Date);
    birthMonth = parsed.month;
    birthDay = parsed.day;
    referenceDate = arg2 instanceof Date ? arg2 : new Date();
  }

  const getSafeDay = (year: number, m: number, d: number) => {
    if (m === 2 && d === 29) {
      return isLeapYear(year) ? 29 : 28;
    }
    return d;
  };

  const currentYear = referenceDate.getFullYear();
  const safeDayThisYear = getSafeDay(currentYear, birthMonth, birthDay);

  // Bu yılki doğum gününün T-0 saati (sabah 09:00)
  // JS Date'de ay indeksi 0-tabanlıdır: birthMonth - 1
  const birthdayThisYearAt09 = new Date(
    currentYear,
    birthMonth - 1,
    safeDayThisYear,
    9,
    0,
    0,
    0
  );

  // Eğer bugünün referans saati, bu yılın T-0 saatinden ilerideyse sonraki yıla geçilir
  const targetYear =
    referenceDate.getTime() > birthdayThisYearAt09.getTime()
      ? currentYear + 1
      : currentYear;

  const safeDayTargetYear = getSafeDay(targetYear, birthMonth, birthDay);
  return new Date(targetYear, birthMonth - 1, safeDayTargetYear, 0, 0, 0, 0);
}

/**
 * Özel bildirim saatini ayrıştırır ("HH:MM", "HH.MM", "HHMM").
 * Gece yarısı (00:XX) saatlerini de doğru şekilde 0 olarak döner.
 */
export function parseCustomTime(
  timeStr?: string | null
): { hour: number; minute: number } | null {
  if (!timeStr) return null;
  const trimmed = timeStr.trim();
  if (!trimmed) return null;

  let hourNum = NaN;
  let minuteNum = NaN;

  if (trimmed.includes(':') || trimmed.includes('.')) {
    const parts = trimmed.split(/[:.]/);
    if (parts.length >= 2) {
      const hPart = parts[0].trim();
      const mPart = parts[1].trim();
      if (/^\d{1,2}$/.test(hPart) && /^\d{1,2}$/.test(mPart)) {
        hourNum = Number(hPart);
        minuteNum = Number(mPart);
      }
    }
  } else if (/^\d{3,4}$/.test(trimmed)) {
    const padded = trimmed.padStart(4, '0');
    hourNum = Number(padded.slice(0, 2));
    minuteNum = Number(padded.slice(2, 4));
  }

  if (
    !Number.isInteger(hourNum) ||
    !Number.isInteger(minuteNum) ||
    hourNum < 0 ||
    hourNum > 23 ||
    minuteNum < 0 ||
    minuteNum > 59
  ) {
    return null;
  }

  return { hour: hourNum, minute: minuteNum };
}

function resolveBirthdayForYear(
  birthMonth: number,
  birthDay: number,
  year: number
): Date {
  const safeDay =
    birthMonth === 2 && birthDay === 29 && !isLeapYear(year) ? 28 : birthDay;
  return new Date(year, birthMonth - 1, safeDay, 0, 0, 0, 0);
}

/**
 * Doğum gününden `daysBefore` gün önce, belirtilen `hour` ve `minute` için
 * tetikleme Date nesnesini üretir.
 */
export function calculateTriggerDate(
  nextBirthday: Date,
  daysBefore: number,
  hour: number,
  minute: number
): Date {
  const trigger = new Date(nextBirthday.getTime());
  trigger.setDate(trigger.getDate() - daysBefore);
  trigger.setHours(hour, minute, 0, 0);
  return trigger;
}

// ---------------------------------------------------------------------------
// Ana Bildirim Yönetim Fonksiyonları (Core Functions)
// ---------------------------------------------------------------------------

/**
 * Bildirim izinlerinin durumunu denetler; verilmemişse kullanıcıdan talep eder.
 * Android için yüksek öncelikli bildirim kanalını (notification channel) yapılandırır.
 *
 * @returns {Promise<boolean>} İzin verilip verilmediği (granted)
 */
export async function requestNotificationPermissions(): Promise<boolean> {
  try {
    const { status: existingStatus } =
      await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      console.warn('[NotificationScheduler] Bildirim izni kullanıcı tarafından reddedildi.');
      return false;
    }

    // Android için özel bildirim kanalı tanımlama
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(NOTIFICATION_CHANNEL_ID, {
        name: 'Doğum Günü ve Hediye Hatırlatıcıları',
        description: 'Yakınlarınızın doğum günleri ve hediye hazırlık alarmları',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#FAB2EA',
        enableVibrate: true,
        showBadge: true,
      });
    }

    return true;
  } catch (error) {
    console.error('[NotificationScheduler] İzin alınırken hata oluştu:', error);
    return false;
  }
}

interface CandidateNotification {
  identifier: string;
  triggerDate: Date;
  daysBefore: number;
  type: ReminderType;
  title: string;
  body: string;
  data: Record<string, unknown>;
}

async function dispatchCandidateNotification(
  candidate: CandidateNotification,
  now: Date
): Promise<ScheduledNotificationResult> {
  const { identifier, triggerDate, daysBefore, type, title, body, data } = candidate;

  await Notifications.scheduleNotificationAsync({
    identifier,
    content: {
      title,
      body,
      sound: true,
      priority: Notifications.AndroidNotificationPriority.HIGH,
      ...(Platform.OS === 'android'
        ? { channelId: NOTIFICATION_CHANNEL_ID }
        : {}),
      data,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: triggerDate,
      ...(Platform.OS === 'android'
        ? { channelId: NOTIFICATION_CHANNEL_ID }
        : {}),
    } as unknown as Notifications.DateTriggerInput,
  });

  // Yalnızca kısa ön-plan beklemeleri (<= 60 sn) için JS içi timer kur
  const delayMs = triggerDate.getTime() - now.getTime();
  if (delayMs > 0 && delayMs <= 60_000) {
    clearScheduledTimer(identifier);
    const timer = setTimeout(() => {
      activeScheduledTimers.delete(identifier);
      onNotificationTriggeredListener?.({
        identifier,
        title,
        body,
        data,
        triggerDate,
      });
    }, delayMs);
    if (timer && typeof (timer as any).unref === 'function') {
      (timer as any).unref();
    }
    activeScheduledTimers.set(identifier, timer);
  }

  return {
    identifier,
    triggerDate,
    daysBefore,
    type,
    title,
    body,
  };
}

function buildContactCandidateNotifications(
  contact: Contact,
  now: Date,
  options?: ScheduleContactOptions
): CandidateNotification[] {
  if (
    !contact ||
    !contact.id ||
    contact.birth_month == null ||
    contact.birth_day == null ||
    contact.birth_month < 1 ||
    contact.birth_month > 12 ||
    contact.birth_day < 1 ||
    contact.birth_day > 31
  ) {
    return [];
  }

  const tier: PriorityTier = normalizeTier(contact.priority_tier);
  const eventType = contact.event_type || 'birthday';
  const eventLabel =
    eventType === 'anniversary' ? 'yıldönümü' : eventType === 'special' ? 'özel günü' : 'doğum günü';
  const eventTitle =
    eventType === 'anniversary' ? 'Yıldönümü' : eventType === 'special' ? 'Özel Gün' : 'Doğum Günü';

  const parsedCustomTime = parseCustomTime(contact.custom_notification_time);
  const hasCustomTime = parsedCustomTime !== null;
  const customHour = parsedCustomTime ? parsedCustomTime.hour : 9;
  const customMinute = parsedCustomTime ? parsedCustomTime.minute : 0;

  let customDays: number[] | null = null;
  if (contact.custom_notification_days) {
    try {
      const parsed = JSON.parse(contact.custom_notification_days);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const valid = Array.from(
          new Set(
            parsed.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n >= 0)
          )
        ).sort((a, b) => b - a);
        if (valid.length > 0) {
          customDays = valid;
        }
      }
    } catch {
      // Hatalı JSON ise varsayılan matrise dön
    }
  }
  const hasCustomDays = customDays !== null && customDays.length > 0;

  const isGiftReady =
    contact.gift_status === 'ready' || (contact as any).giftStatus === 'ready';
  const skipGiftCopy = contact.buy_gift === 0 || isGiftReady;

  let rules: NotificationRule[];
  if (hasCustomDays && customDays) {
    rules = customDays.map((days) => ({
      type: `T${days}` as ReminderType,
      daysBefore: days,
      hour: customHour,
      minute: customMinute,
      title: days === 0 ? eventTitle : `${eventTitle} Hatırlatıcısı`,
      getBody: (name: string) => {
        if (days === 0) {
          return `Bugün ${getTurkishPossessive(name)} ${eventLabel}! Kutlamayı unutma.`;
        }
        return skipGiftCopy
          ? `${getTurkishPossessive(name)} ${eventLabel}ne ${days} gün kaldı.`
          : `${getTurkishPossessive(name)} ${eventLabel}ne ${days} gün kaldı. Hazırlık yapmayı unutma.`;
      },
      isGiftReminder: false,
    }));
  } else {
    const baseRules = NOTIFICATION_MATRIX[tier] || NOTIFICATION_MATRIX[3];
    rules = baseRules.map((r) => ({
      ...r,
      hour: hasCustomTime ? customHour : r.hour,
      minute: hasCustomTime ? customMinute : r.minute,
      ...(eventType !== 'birthday'
        ? {
            title: r.daysBefore === 0 ? eventTitle : `${eventTitle} Hatırlatıcısı`,
            getBody: (name: string) =>
              r.daysBefore === 0
                ? `Bugün ${getTurkishPossessive(name)} ${eventLabel}!`
                : `${getTurkishPossessive(name)} ${eventLabel}ne ${r.daysBefore} gün kaldı.`,
          }
        : {}),
    }));
  }

  const candidates: CandidateNotification[] = [];
  const currentYear = now.getFullYear();

  for (const rule of rules) {
    if (contact.buy_gift === 0 && rule.isGiftReminder) {
      continue;
    }
    if (isGiftReady && rule.isGiftReminder) {
      continue;
    }

    const birthdayThisYear = resolveBirthdayForYear(
      contact.birth_month,
      contact.birth_day,
      currentYear
    );
    const triggerThisYear = calculateTriggerDate(
      birthdayThisYear,
      rule.daysBefore,
      rule.hour,
      rule.minute
    );

    const isTodayBirthday =
      now.getMonth() === birthdayThisYear.getMonth() &&
      now.getDate() === birthdayThisYear.getDate();
    const elapsedMs = now.getTime() - triggerThisYear.getTime();

    let targetBirthday = birthdayThisYear;
    let triggerDate = triggerThisYear;
    let scheduledForToday = false;

    if (triggerThisYear.getTime() > now.getTime()) {
      triggerDate = triggerThisYear;
      targetBirthday = birthdayThisYear;
      scheduledForToday = isTodayBirthday && rule.daysBefore === 0;
    } else if (elapsedMs >= 0 && elapsedMs < 60_000) {
      triggerDate = new Date(now.getTime() + 2000);
      targetBirthday = birthdayThisYear;
      scheduledForToday = isTodayBirthday && rule.daysBefore === 0;
    } else {
      let nextYear = currentYear + 1;
      let birthdayNextYear = resolveBirthdayForYear(
        contact.birth_month,
        contact.birth_day,
        nextYear
      );
      let triggerNextYear = calculateTriggerDate(
        birthdayNextYear,
        rule.daysBefore,
        rule.hour,
        rule.minute
      );
      if (triggerNextYear.getTime() <= now.getTime()) {
        nextYear += 1;
        birthdayNextYear = resolveBirthdayForYear(
          contact.birth_month,
          contact.birth_day,
          nextYear
        );
        triggerNextYear = calculateTriggerDate(
          birthdayNextYear,
          rule.daysBefore,
          rule.hour,
          rule.minute
        );
      }
      targetBirthday = birthdayNextYear;
      triggerDate = triggerNextYear;
    }

    const identifier = `${contact.id}_${rule.type}`;
    const title = rule.title;
    const body = rule.getBody(contact.name);

    candidates.push({
      identifier,
      triggerDate,
      daysBefore: rule.daysBefore,
      type: rule.type,
      title,
      body,
      data: {
        contactId: contact.id,
        contactName: contact.name,
        name: contact.name,
        priority_tier: tier,
        tier,
        type: rule.type,
        daysBefore: rule.daysBefore,
        triggerDate: triggerDate.toISOString(),
        targetBirthday: targetBirthday.toISOString(),
        isGiftReminder: rule.isGiftReminder,
        gift_status: contact.gift_status,
      },
    });

    if (
      options?.triggerImmediateIfTodayPassed &&
      rule.daysBefore === 0 &&
      isTodayBirthday &&
      !scheduledForToday
    ) {
      const immediateTriggerDate = new Date(now.getTime() + 3000);
      candidates.push({
        identifier: `${contact.id}_T0_today`,
        triggerDate: immediateTriggerDate,
        daysBefore: 0,
        type: 'T0_today',
        title,
        body,
        data: {
          contactId: contact.id,
          contactName: contact.name,
          name: contact.name,
          priority_tier: tier,
          tier,
          type: 'T0_today',
          daysBefore: 0,
          triggerDate: immediateTriggerDate.toISOString(),
          targetBirthday: birthdayThisYear.toISOString(),
          isGiftReminder: false,
          gift_status: contact.gift_status,
        },
      });
    }
  }

  return candidates;
}

async function cancelContactNotificationsInternal(contactId: string): Promise<void> {
  if (!contactId) return;

  clearContactTimers(contactId);

  const standardIdentifiers: ReminderType[] = [
    'T14',
    'T10',
    'T7',
    'T3',
    'T1',
    'T0',
    'T0_today',
  ];
  await Promise.all(
    standardIdentifiers.map((type) =>
      Notifications.cancelScheduledNotificationAsync(`${contactId}_${type}`).catch(
        () => {}
      )
    )
  );

  const allPending = await Notifications.getAllScheduledNotificationsAsync();
  const matchingNotifications = allPending.filter((n: any) => {
    const matchPrefix = n.identifier?.startsWith(`${contactId}_`);
    const matchData =
      n.content &&
      n.content.data &&
      (n.content.data as Record<string, unknown>).contactId === contactId;
    return matchPrefix || matchData;
  });

  await Promise.all(
    matchingNotifications.map((n: any) =>
      Notifications.cancelScheduledNotificationAsync(n.identifier).catch(() => {})
    )
  );
}

async function scheduleContactNotificationsInternal(
  contact: Contact,
  options?: ScheduleContactOptions
): Promise<ScheduledNotificationResult[]> {
  if (
    !contact ||
    !contact.id ||
    contact.birth_month == null ||
    contact.birth_day == null ||
    contact.birth_month < 1 ||
    contact.birth_month > 12 ||
    contact.birth_day < 1 ||
    contact.birth_day > 31
  ) {
    console.warn('[NotificationScheduler] Geçersiz kişi nesnesi:', contact);
    return [];
  }

  await cancelContactNotificationsInternal(contact.id);

  const hasPermission = await requestNotificationPermissions();
  if (!hasPermission) {
    console.warn(
      `[NotificationScheduler] ${contact.name} için bildirim kurulamadı: İzin yok.`
    );
    return [];
  }

  const now = options?.referenceDate instanceof Date ? options.referenceDate : new Date();
  const candidates = buildContactCandidateNotifications(contact, now, options);
  const scheduledResults: ScheduledNotificationResult[] = [];

  for (const candidate of candidates) {
    const res = await dispatchCandidateNotification(candidate, now);
    scheduledResults.push(res);
  }

  return scheduledResults;
}

/**
 * Kişinin priority_tier'ına, özel hatırlatma gün/saat ayarlarına ve doğum gününe göre yerel bildirimleri kurar.
 */
export async function scheduleContactNotifications(
  contact: Contact,
  options?: ScheduleContactOptions
): Promise<ScheduledNotificationResult[]> {
  return enqueueSchedulerOp(async () => {
    try {
      return await scheduleContactNotificationsInternal(contact, options);
    } catch (error) {
      console.error(
        `[NotificationScheduler] ${contact?.name} bildirimleri planlanırken hata:`,
        error
      );
      throw error;
    }
  });
}

/**
 * Kişiye ait planlanmış tüm alarmları siler.
 */
export async function cancelContactNotifications(
  contactId: string
): Promise<void> {
  return enqueueSchedulerOp(async () => {
    try {
      await cancelContactNotificationsInternal(contactId);
    } catch (error) {
      console.error(
        `[NotificationScheduler] ${contactId} bildirimleri silinirken hata:`,
        error
      );
      throw error;
    }
  });
}

async function onGiftStatusChangedInternal(
  contactId: string,
  status: GiftStatus,
  contact?: Contact
): Promise<void> {
  if (!contactId) return;

  if (status === 'ready') {
    let hasCustomDays = false;
    if (contact?.custom_notification_days) {
      try {
        const parsed = JSON.parse(contact.custom_notification_days);
        hasCustomDays = Array.isArray(parsed) && parsed.length > 0;
      } catch {}
    }

    if (hasCustomDays && contact) {
      await scheduleContactNotificationsInternal(contact);
      return;
    }

    const intermediateIdentifiers = [
      `${contactId}_T10`,
      `${contactId}_T7`,
      `${contactId}_T3`,
    ];

    await Promise.all(
      intermediateIdentifiers.map((id) => {
        clearScheduledTimer(id);
        return Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
      })
    );

    const allPending = await Notifications.getAllScheduledNotificationsAsync();
    const toCancel = allPending.filter((item: any) => {
      const belongsToContact =
        item.identifier?.startsWith(`${contactId}_`) ||
        item.content?.data?.contactId === contactId;

      const isT0 =
        item.identifier?.endsWith('_T0') ||
        item.identifier?.endsWith('_T0_today') ||
        item.content?.data?.type === 'T0' ||
        item.content?.data?.type === 'T0_today';

      const isExplicitNonGift = item.content?.data?.isGiftReminder === false;

      return belongsToContact && !isT0 && !isExplicitNonGift;
    });

    await Promise.all(
      toCancel.map((item: any) => {
        clearScheduledTimer(item.identifier);
        return Notifications.cancelScheduledNotificationAsync(item.identifier).catch(
          () => {}
        );
      })
    );

    console.log(
      `[NotificationScheduler] Kişi (${contactId}) hediyesi hazırlandı. Ara bildirimler iptal edildi, T-0 korundu.`
    );
  } else if (contact) {
    await scheduleContactNotificationsInternal(contact);
  }
}

/**
 * Hediye durumu güncellendiğinde tetiklenir.
 */
export async function onGiftStatusChanged(
  contactId: string,
  status: GiftStatus,
  contact?: Contact
): Promise<void> {
  return enqueueSchedulerOp(async () => {
    try {
      await onGiftStatusChangedInternal(contactId, status, contact);
    } catch (error) {
      console.error(
        `[NotificationScheduler] onGiftStatusChanged (${contactId}) hatası:`,
        error
      );
      throw error;
    }
  });
}

/**
 * Cihazda kurulu bekleyen bildirimlerin dökümünü verir (Debug ve Denetim için).
 * Hem geliştirici konsoluna anlaşılır bir tablo yazar hem de yapılandırılmış döküm nesnelerini döner.
 *
 * @returns {Promise<PendingNotificationSummary[]>} Bekleyen bildirimlerin özeti
 */
export async function getAllPendingNotifications(): Promise<
  PendingNotificationSummary[]
> {
  try {
    const rawList = await Notifications.getAllScheduledNotificationsAsync();

    const summaries: PendingNotificationSummary[] = rawList.map((item: any) => {
      let triggerDate: Date | null = null;
      const trigger = item.trigger as any;
      const data = (item.content?.data || {}) as Record<string, unknown>;

      if (trigger) {
        if (trigger.date) {
          triggerDate = new Date(trigger.date);
        } else if (typeof trigger.value === 'number') {
          triggerDate = new Date(trigger.value);
        } else if (trigger instanceof Date) {
          triggerDate = trigger;
        } else if (typeof trigger === 'number') {
          triggerDate = new Date(trigger);
        }
      }
      if (!triggerDate && typeof data.triggerDate === 'string') {
        const parsed = new Date(data.triggerDate);
        if (!isNaN(parsed.getTime())) {
          triggerDate = parsed;
        }
      }

      // Identifier'dan fallback çıkarım
      let contactId = data.contactId as string | undefined;
      let reminderType = data.type as ReminderType | undefined;

      if (!contactId && item.identifier?.includes('_T')) {
        const parts = item.identifier.split('_T');
        contactId = parts[0];
        reminderType = `T${parts[1]}` as ReminderType;
      }

      const rawTier = data.priority_tier ?? data.tier;
      const priorityTier = rawTier != null ? normalizeTier(rawTier as any) : undefined;

      return {
        identifier: item.identifier,
        title: item.content?.title ?? null,
        body: item.content?.body ?? null,
        triggerDate,
        triggerDateFormatted: triggerDate
          ? triggerDate.toLocaleString('tr-TR')
          : 'Belirsiz',
        contactId,
        type: reminderType,
        priority_tier: priorityTier,
        tier: priorityTier,
        data,
        raw: item,
      };
    });

    // Debug amaçlı konsol dökümü
    console.log(
      `\n================ [NotificationScheduler DEBUG] ================`
    );
    console.log(`Cihazda Bekleyen Bildirim Sayısı: ${summaries.length}`);

    if (summaries.length > 0 && typeof console.table === 'function') {
      console.table(
        summaries.map((s) => ({
          Identifier: s.identifier,
          'Kişi ID': s.contactId || 'N/A',
          Tip: s.type || 'N/A',
          'Öncelik Kademesi': s.priority_tier ?? s.tier ?? 'N/A',
          'Tetiklenme Zamanı': s.triggerDateFormatted,
          Başlık: s.title,
          Mesaj: s.body,
        }))
      );
    } else if (summaries.length === 0) {
      console.log('Şu an bekleyen herhangi bir bildirim bulunmuyor.');
    }
    console.log(
      `=================================================================\n`
    );

    return summaries;
  } catch (error) {
    console.error(
      '[NotificationScheduler] Bekleyen bildirimler alınırken hata:',
      error
    );
    throw error;
  }
}

/**
 * Toplu senkronizasyon: Birden fazla kişiyi tek seferde planlar.
 * Uygulama açılışında veya arka plan görevinde (Background Fetch) çalıştırılmak için uygundur.
 */
export async function syncAllContactsNotifications(
  contacts: Contact[],
  referenceDate?: Date
): Promise<Record<string, ScheduledNotificationResult[]>> {
  return enqueueSchedulerOp(async () => {
    const results: Record<string, ScheduledNotificationResult[]> = {};

    const hasPermission = await requestNotificationPermissions();
    if (!hasPermission) {
      console.warn('[NotificationScheduler] Toplu senkronizasyon atlandı: Bildirim izni yok.');
      return results;
    }

    // Yalnızca test olmayan kişi bildirimlerini temizle (aktif gerçek alarm testlerini koru)
    const existingPending = await Notifications.getAllScheduledNotificationsAsync();
    const nonTestPending = existingPending.filter(
      (n) => !n.identifier?.startsWith('osif_real_alarm_test_') && !n.identifier?.startsWith('notif_test_')
    );
    if (existingPending.length > 0 && nonTestPending.length === existingPending.length) {
      clearAllScheduledTimers();
      await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
    } else {
      await Promise.all(
        nonTestPending.map((n) => {
          clearScheduledTimer(n.identifier);
          return Notifications.cancelScheduledNotificationAsync(n.identifier).catch(() => {});
        })
      );
    }

    const now = referenceDate instanceof Date ? referenceDate : new Date();
    const allCandidates: { contactId: string; candidate: CandidateNotification }[] = [];

    for (const contact of contacts) {
      results[contact.id] = [];
      const candidates = buildContactCandidateNotifications(contact, now);
      for (const candidate of candidates) {
        allCandidates.push({ contactId: contact.id, candidate });
      }
    }

    // Kronolojik sıraya göre en yakın MAX_OS_SCHEDULED_ALARMS (100) alarmı OS'a kur
    allCandidates.sort(
      (a, b) => a.candidate.triggerDate.getTime() - b.candidate.triggerDate.getTime()
    );
    const cappedCandidates = allCandidates.slice(0, MAX_OS_SCHEDULED_ALARMS);

    for (const { contactId, candidate } of cappedCandidates) {
      try {
        const scheduled = await dispatchCandidateNotification(candidate, now);
        results[contactId].push(scheduled);
      } catch (err) {
        console.error(
          `[NotificationScheduler] Toplu senkronizasyonda ${candidate.identifier} için hata:`,
          err
        );
      }
    }

    return results;
  });
}

export interface RealAlarmTestResult {
  ok: boolean;
  identifier: string | null;
  triggerDate: Date | null;
  error: string | null;
}

/**
 * Gerçek işletim sistemi alarmı (AlarmManager.setAlarmClock + WorkManager) kurarak
 * uygulama kill edildikten sonra da bildirim gelip gelmediğini test eder.
 */
export async function scheduleRealAlarmTest(
  delaySeconds: number = 15,
  language: 'tr' | 'en' = 'tr'
): Promise<RealAlarmTestResult> {
  return enqueueSchedulerOp(async () => {
    try {
      const hasPermission = await requestNotificationPermissions();
      if (!hasPermission) {
        return {
          ok: false,
          identifier: null,
          triggerDate: null,
          error:
            language === 'en'
              ? 'Notification permission is denied.'
              : 'Bildirim izni verilmedi.',
        };
      }

      const now = new Date();
      const clampedDelay = Math.max(5, delaySeconds);
      const triggerDate = new Date(now.getTime() + clampedDelay * 1000);
      const identifier = `osif_real_alarm_test_${Date.now()}`;
      const timeLabel = triggerDate.toLocaleTimeString(
        language === 'en' ? 'en-US' : 'tr-TR',
        { hour: '2-digit', minute: '2-digit', second: '2-digit' }
      );

      const title =
        language === 'en'
          ? 'OSIF Real Alarm Test'
          : 'OSIF Gerçek Alarm Testi';
      const body =
        language === 'en'
          ? `Triggered successfully at ${timeLabel}! Even if the app was swiped away, native alarms work.`
          : `${timeLabel} alarmı başarıyla tetiklendi! Uygulama kapalı olsa bile doğum günü alarmları çalışıyor.`;

      await dispatchCandidateNotification(
        {
          identifier,
          triggerDate,
          daysBefore: 0,
          type: 'TEST_ALARM',
          title,
          body,
          data: {
            contactId: 'osif_test',
            contactName: 'OSIF Test',
            name: 'OSIF Test',
            type: 'TEST_ALARM',
            triggerDate: triggerDate.toISOString(),
            testRun: true,
          },
        },
        now
      );

      return {
        ok: true,
        identifier,
        triggerDate,
        error: null,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        ok: false,
        identifier: null,
        triggerDate: null,
        error: msg,
      };
    }
  });
}

/**
 * Cihazdaki tüm planlanmış bildirimleri sıfırlar (Debug ve testler için yararlıdır).
 */
export async function cancelAllNotifications(): Promise<void> {
  return enqueueSchedulerOp(async () => {
    clearAllScheduledTimers();
    await Notifications.cancelAllScheduledNotificationsAsync();
    console.log('[NotificationScheduler] Cihazdaki tüm bekleyen bildirimler temizlendi.');
  });
}
