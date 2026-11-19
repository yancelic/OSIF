import {
  extractNameFromEventTitle,
  extractBirthYearFromEvent,
  isBirthdayTitleOrNotes,
  isDedicatedBirthdayCalendar,
  isHolidayCalendar,
  parseEventDate,
} from '../src/utils/calendarUtils';
import { CULTURAL_EVENT_TEMPLATES, getNthSundayOfMonth, getTemplateEventDate } from '../src/utils/culturalDates';

console.log('--- Running OSIF v2.0 Feature Verification Tests ---');

// 1. Test Event Title extraction
const tests = [
  { raw: "Ahmet Yılmaz'ın Doğum Günü", expected: "Ahmet Yılmaz" },
  { raw: "Ayşe'nin Doğum Günü", expected: "Ayşe" },
  { raw: "Can'ın Doğum Günü", expected: "Can" },
  { raw: "Zeynep Doğum Günü", expected: "Zeynep" },
  { raw: "Doğum Günü: Mehmet Can", expected: "Mehmet Can" },
  { raw: "Birthday of Jane Doe", expected: "Jane Doe" },
  { raw: "Alice's Birthday", expected: "Alice" },
  { raw: "Kerem Aksoy - Doğum Günü", expected: "Kerem Aksoy" },
  // Google Takvim varyasyonları
  { raw: "Ahmet Yılmaz'ın Doğumgünü", expected: "Ahmet Yılmaz" },
  { raw: "Ahmet'in 30. Doğum Günü", expected: "Ahmet" },
  { raw: "Ahmet'in 30. Yaş Günü", expected: "Ahmet" },
  { raw: "Can'ın Dogum Gunu", expected: "Can" },
  { raw: "Ayşe Doğumgünü", expected: "Ayşe" },
  { raw: "Kerem - Dogum Gunu", expected: "Kerem" },
  { raw: "John's 40th Birthday", expected: "John" },
  { raw: "Jane's Bday", expected: "Jane" },
  { raw: "Dogum Gunu: Ali Veli", expected: "Ali Veli" },
  { raw: "Ahmet (Doğum Günü)", expected: "Ahmet" },
  { raw: "Ahmet (30)", expected: "Ahmet" },
  { raw: "Ali Veli", expected: "Ali Veli" }, // Doğum günü takviminden doğrudan gelen kişi adı
];

for (const t of tests) {
  const result = extractNameFromEventTitle(t.raw);
  if (result === t.expected) {
    console.log(`PASS: "${t.raw}" -> "${result}"`);
  } else {
    console.error(`FAIL: "${t.raw}" -> expected "${t.expected}", got "${result}"`);
    process.exit(1);
  }
}

// 1.1 Test isBirthdayTitleOrNotes
const birthdayCheckTests = [
  { title: "Ahmet Doğum Günü", notes: null, expected: true },
  { title: "Ahmet Doğumgünü", notes: null, expected: true },
  { title: "Ahmet Dogum Gunu", notes: null, expected: true },
  { title: "Ahmet Dogumgunu", notes: null, expected: true },
  { title: "Ahmet'in Yaş Günü", notes: null, expected: true },
  { title: "Ahmet D.Günü", notes: null, expected: true },
  { title: "Ahmet DG", notes: null, expected: true },
  { title: "John's Bday", notes: null, expected: true },
  { title: "Ahmet Toplantı", notes: "Doğum günü kutlaması", expected: true },
  { title: "Haftalık Şirket Toplantısı", notes: null, expected: false },
  { title: "Diş Randevusu", notes: "Kanal tedavisi", expected: false },
];

for (const t of birthdayCheckTests) {
  const res = isBirthdayTitleOrNotes(t.title, t.notes);
  if (res === t.expected) {
    console.log(`PASS isBirthdayTitleOrNotes: "${t.title}" -> ${res}`);
  } else {
    console.error(`FAIL isBirthdayTitleOrNotes: "${t.title}" -> expected ${t.expected}, got ${res}`);
    process.exit(1);
  }
}

// 1.2 Test parseEventDate
const date1 = parseEventDate('2026-05-15T00:00:00.000Z', true);
if (date1 && date1.year === 2026 && date1.month === 5 && date1.day === 15) {
  console.log('PASS parseEventDate: ISO UTC parsed correctly');
} else {
  console.error('FAIL parseEventDate: ISO UTC parsed incorrectly', date1);
  process.exit(1);
}

// 1.3 Test extractBirthYearFromEvent
const yr1 = extractBirthYearFromEvent("Ahmet'in 30. Doğum Günü", null, new Date(2026, 4, 15));
if (yr1 === 1996) {
  console.log('PASS extractBirthYearFromEvent: 30. Doğum Günü in 2026 -> 1996');
} else {
  console.error('FAIL extractBirthYearFromEvent: expected 1996, got', yr1);
  process.exit(1);
}

const yr2 = extractBirthYearFromEvent("Zeynep", "Doğum yılı: 1992");
if (yr2 === 1992) {
  console.log('PASS extractBirthYearFromEvent: from notes -> 1992');
} else {
  console.error('FAIL extractBirthYearFromEvent: expected 1992, got', yr2);
  process.exit(1);
}

// 1.4 Test isDedicatedBirthdayCalendar & isHolidayCalendar
if (isDedicatedBirthdayCalendar({ title: 'Doğum Günleri' }) && isDedicatedBirthdayCalendar({ title: 'Birthdays' })) {
  console.log('PASS isDedicatedBirthdayCalendar: recognized dedicated birthday calendars');
} else {
  console.error('FAIL isDedicatedBirthdayCalendar');
  process.exit(1);
}

if (isHolidayCalendar({ title: 'Türkiye Tatilleri' }) && isHolidayCalendar({ title: 'Holidays in Turkey' })) {
  console.log('PASS isHolidayCalendar: recognized holiday calendars');
} else {
  console.error('FAIL isHolidayCalendar');
  process.exit(1);
}

// 2. Test Cultural Templates Count and Keys
if (CULTURAL_EVENT_TEMPLATES.length === 6) {
  console.log(`PASS: 6 cultural event templates registered`);
} else {
  console.error(`FAIL: expected 6 templates, got ${CULTURAL_EVENT_TEMPLATES.length}`);
  process.exit(1);
}

// 3. Test Dynamic vs Static Dates
const mothersDay = CULTURAL_EVENT_TEMPLATES.find(t => t.key === 'mothers_day')!;
const valentinesDay = CULTURAL_EVENT_TEMPLATES.find(t => t.key === 'valentines_day')!;

if (mothersDay.isDynamic === true && valentinesDay.isDynamic === false) {
  console.log('PASS: isDynamic flags are correct');
} else {
  console.error('FAIL: isDynamic flags unexpected');
  process.exit(1);
}

const vDate = valentinesDay.calculateDate(2026);
if (vDate.month === 2 && vDate.day === 14) {
  console.log('PASS: Valentine date is Feb 14');
} else {
  console.error('FAIL: Valentine date error', vDate);
  process.exit(1);
}

// 4. Test NotificationScheduler Bug Fixes (Same-day late time, 00:XX midnight parsing, custom days with buy_gift=0 / gift_status='ready')
async function runNotificationSchedulerTests() {
  console.log('--- Running NotificationScheduler Bug Fix Tests ---');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const Module = require('module');
  const originalRequire = Module.prototype.require;

  Module.prototype.require = function (id: string, ...args: any[]) {
    if (id === 'react-native') {
      return { Platform: { OS: 'android' } };
    }
    if (id === 'expo-localization') {
      return { getLocales: () => [{ languageCode: 'tr', regionCode: 'TR' }] };
    }
    if (id === 'expo-notifications') {
      throw new Error('Mocked unavailable native module in Node test');
    }
    return originalRequire.apply(this, [id, ...args]);
  };

  try {
    // Clear cached modules so they load under the mocked Node hooks cleanly
    for (const key of Object.keys(require.cache)) {
      if (
        key.includes('notificationScheduler') ||
        key.includes('safeNotifications') ||
        key.includes('labels')
      ) {
        delete require.cache[key];
      }
    }

    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const scheduler = require('../src/services/notificationScheduler');
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const labels = require('../src/ui/labels');

    const assertTest = (cond: boolean, msg: string) => {
      if (!cond) {
        console.error(`FAIL: ${msg}`);
        process.exit(1);
      }
      console.log(`PASS: ${msg}`);
    };

    // (a) Birthday today scheduled after 09:00 (20:10) with custom time 20:15 -> today 20:15 (not next year)
    const ref2010 = new Date(2026, 10, 15, 20, 10, 0); // 15 Nov 2026 20:10
    const resTodayLate = await scheduler.scheduleContactNotifications(
      {
        id: 'c_today_custom',
        name: 'Ayşe',
        birth_month: 11,
        birth_day: 15,
        birth_year: 1995,
        priority_tier: 2,
        gift_status: 'not_started',
        buy_gift: 1,
        custom_notification_days: '[7, 0]',
        custom_notification_time: '20:15',
      },
      { referenceDate: ref2010 }
    );
    const t0Late = resTodayLate.find((r: any) => r.type === 'T0');
    assertTest(
      !!t0Late &&
        t0Late.triggerDate.getFullYear() === 2026 &&
        t0Late.triggerDate.getMonth() === 10 &&
        t0Late.triggerDate.getDate() === 15 &&
        t0Late.triggerDate.getHours() === 20 &&
        t0Late.triggerDate.getMinutes() === 15,
      'Today birthday at 20:10 with custom_notification_time 20:15 schedules for TODAY 20:15 (not 2027)'
    );

    // Same-minute tolerance test (20:15:25 for 20:15 -> triggers shortly today instead of next year)
    const refSameMin = new Date(2026, 10, 15, 20, 15, 25);
    const resSameMin = await scheduler.scheduleContactNotifications(
      {
        id: 'c_same_min',
        name: 'Murat',
        birth_month: 11,
        birth_day: 15,
        priority_tier: 3,
        gift_status: 'not_started',
        buy_gift: 1,
        custom_notification_days: '[0]',
        custom_notification_time: '20:15',
      },
      { referenceDate: refSameMin }
    );
    assertTest(
      resSameMin.length === 1 &&
        resSameMin[0].triggerDate.getFullYear() === 2026 &&
        resSameMin[0].triggerDate.getDate() === 15 &&
        resSameMin[0].triggerDate.getTime() > refSameMin.getTime(),
      'Same-minute schedule (20:15:25 for 20:15) triggers today instead of skipping to next year'
    );

    // triggerImmediateIfTodayPassed test when birthday is today at 20:10 and T0 was 09:00
    const resImmediate = await scheduler.scheduleContactNotifications(
      {
        id: 'c_today_passed',
        name: 'Zeynep',
        birth_month: 11,
        birth_day: 15,
        priority_tier: 3,
        gift_status: 'not_started',
        buy_gift: 1,
      },
      { referenceDate: ref2010, triggerImmediateIfTodayPassed: true }
    );
    const t0Immediate = resImmediate.find((r: any) => r.type === 'T0_today');
    assertTest(
      !!t0Immediate &&
        t0Immediate.triggerDate.getFullYear() === 2026 &&
        t0Immediate.triggerDate.getDate() === 15,
      'triggerImmediateIfTodayPassed schedules T0_today immediately when default 09:00 already passed today'
    );

    // (b) Midnight custom time (00:30, 00:00) parses as hour 0, not fallback 9
    const p0030 = scheduler.parseCustomTime('00:30');
    const p0000 = scheduler.parseCustomTime('00:00');
    const p0005 = scheduler.parseCustomTime('00.05');
    assertTest(
      p0030?.hour === 0 && p0030?.minute === 30 && p0000?.hour === 0 && p0000?.minute === 0 && p0005?.hour === 0 && p0005?.minute === 5,
      'parseCustomTime handles midnight 00:XX without falling back to hour 9'
    );

    const refMidnight = new Date(2026, 10, 15, 0, 10, 0);
    const resMidnight = await scheduler.scheduleContactNotifications(
      {
        id: 'c_midnight',
        name: 'Kerem',
        birth_month: 11,
        birth_day: 15,
        priority_tier: 2,
        gift_status: 'not_started',
        buy_gift: 1,
        custom_notification_days: '[0]',
        custom_notification_time: '00:30',
      },
      { referenceDate: refMidnight }
    );
    assertTest(
      resMidnight.length === 1 &&
        resMidnight[0].triggerDate.getHours() === 0 &&
        resMidnight[0].triggerDate.getMinutes() === 30,
      'scheduleContactNotifications schedules 00:30 as 00:30 (not 09:30)'
    );

    assertTest(
      labels.formatTimeInput('2015') === '20:15' &&
        labels.normalizeTimeInput('0:30') === '00:30' &&
        labels.normalizeTimeInput('9:5') === '09:05',
      'formatTimeInput and normalizeTimeInput format and normalize HH:MM properly'
    );

    // (c) Custom reminder days are NOT skipped when buy_gift === 0 or gift_status === 'ready'
    const refNov1 = new Date(2026, 10, 1, 8, 0, 0);
    const resNoGift = await scheduler.scheduleContactNotifications(
      {
        id: 'c_custom_nogift',
        name: 'Can',
        birth_month: 11,
        birth_day: 20,
        priority_tier: 3,
        gift_status: 'not_started',
        buy_gift: 0,
        custom_notification_days: '[14, 7, 3, 1, 0]',
        custom_notification_time: '18:45',
      },
      { referenceDate: refNov1 }
    );
    assertTest(
      resNoGift.length === 5 &&
        resNoGift.every((r: any) => r.triggerDate.getHours() === 18 && r.triggerDate.getMinutes() === 45),
      'Custom reminder days [14,7,3,1,0] are all scheduled at 18:45 even when buy_gift === 0'
    );

    const resReadyGift = await scheduler.scheduleContactNotifications(
      {
        id: 'c_custom_ready',
        name: 'Elif',
        birth_month: 11,
        birth_day: 20,
        priority_tier: 1,
        gift_status: 'ready',
        buy_gift: 1,
        custom_notification_days: '[14, 7, 0]',
        custom_notification_time: '08:00',
      },
      { referenceDate: refNov1 }
    );
    assertTest(
      resReadyGift.length === 3,
      'Custom reminder days [14,7,0] are not skipped when gift_status === "ready"'
    );

    // Verify safeNotifications fallbackStore retains queued notifications and cleans up
    const pending = await scheduler.getAllPendingNotifications();
    assertTest(
      pending.some((p: any) => p.contactId === 'c_custom_ready'),
      'safeNotifications fallbackStore preserves scheduled notifications for inspection'
    );

    await scheduler.cancelAllNotifications();

    // (d) syncAllContactsNotifications sequential sync & MAX_OS_SCHEDULED_ALARMS (100) cap ordered by soonest date
    const refJan1 = new Date(2026, 0, 1, 8, 0, 0);
    const bulkContacts = Array.from({ length: 40 }, (_, i) => {
      const month = ((i * 11) % 12) + 1;
      const day = (i % 27) + 1;
      return {
        id: `bulk_${String(i).padStart(2, '0')}`,
        name: `Kisi ${i}`,
        birth_month: month,
        birth_day: day,
        priority_tier: 1,
        gift_status: 'not_started',
        buy_gift: 1,
        custom_notification_days: '[14, 7, 3, 1, 0]',
        custom_notification_time: '09:00',
      };
    });
    await scheduler.syncAllContactsNotifications(bulkContacts, refJan1);
    const bulkPending = await scheduler.getAllPendingNotifications();
    assertTest(
      bulkPending.length === scheduler.MAX_OS_SCHEDULED_ALARMS,
      `syncAllContactsNotifications enforces ${scheduler.MAX_OS_SCHEDULED_ALARMS}-alarm cap (got ${bulkPending.length})`
    );
    const isSortedChronologically = bulkPending.every((item: any, idx: number) => {
      if (idx === 0) return true;
      return item.triggerDate.getTime() >= bulkPending[idx - 1].triggerDate.getTime();
    });
    assertTest(
      isSortedChronologically,
      'syncAllContactsNotifications schedules soonest alarms first in chronological order'
    );

    // (e) scheduleRealAlarmTest schedules a real future DATE trigger
    const realTestResult = await scheduler.scheduleRealAlarmTest(15, 'tr');
    assertTest(
      realTestResult.ok === true &&
        typeof realTestResult.identifier === 'string' &&
        realTestResult.identifier.startsWith('osif_real_alarm_test_') &&
        realTestResult.triggerDate instanceof Date &&
        realTestResult.triggerDate.getTime() > Date.now() + 10_000,
      'scheduleRealAlarmTest schedules a real future DATE trigger'
    );

    await scheduler.cancelAllNotifications();

    // (f) Non-silent native error propagation via getLastNativeError
    Module.prototype.require = function (id: string, ...args: any[]) {
      if (id === 'react-native') {
        return { Platform: { OS: 'android' } };
      }
      if (id === 'expo-localization') {
        return { getLocales: () => [{ languageCode: 'tr', regionCode: 'TR' }] };
      }
      if (id === 'expo-notifications') {
        return {
          AndroidImportance: { HIGH: 6, MAX: 7 },
          AndroidNotificationPriority: { HIGH: 'high' },
          SchedulableTriggerInputTypes: { DATE: 'date', TIME_INTERVAL: 'timeInterval' },
          setNotificationHandler: () => {},
          getPermissionsAsync: async () => ({ status: 'granted', granted: true }),
          requestPermissionsAsync: async () => ({ status: 'granted', granted: true }),
          setNotificationChannelAsync: async () => null,
          scheduleNotificationAsync: async () => {
            throw new Error('Exact alarm permission denied');
          },
          getAllScheduledNotificationsAsync: async () => [],
          cancelScheduledNotificationAsync: async () => {},
          cancelAllScheduledNotificationsAsync: async () => {},
        };
      }
      return originalRequire.apply(this, [id, ...args]);
    };

    for (const key of Object.keys(require.cache)) {
      if (key.includes('safeNotifications')) {
        delete require.cache[key];
      }
    }
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const safeNotifWithNativeErr = require('../src/services/safeNotifications');
    let threwOnNativeError = false;
    try {
      await safeNotifWithNativeErr.scheduleNotificationAsync({
        identifier: 'err_test',
        content: { title: 'T', body: 'B' },
        trigger: { type: 'date', date: new Date(Date.now() + 60_000) },
      });
    } catch {
      threwOnNativeError = true;
    }
    const recordedErr = safeNotifWithNativeErr.getLastNativeError();
    assertTest(
      threwOnNativeError &&
        typeof recordedErr === 'string' &&
        recordedErr.includes('Exact alarm permission denied'),
      'safeNotifications surfaces native errors via exception and getLastNativeError instead of silent swallowing'
    );
  } finally {
    Module.prototype.require = originalRequire;
  }
}

runNotificationSchedulerTests()
  .then(() => {
    console.log('--- All OSIF v2.0 Feature Verification Tests Passed! ---');
  })
  .catch((err) => {
    console.error('FAIL in runNotificationSchedulerTests:', err);
    process.exit(1);
  });
