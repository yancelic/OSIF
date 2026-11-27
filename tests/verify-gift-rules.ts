import {
  filterDashboardContacts,
  getDashboardGiftSummary,
  isGiftTracked,
} from '../src/utils/giftHelpers';
import { ContactWithDetails, GiftStatus } from '../src/types';

function assert(cond: boolean, message: string): void {
  if (!cond) {
    console.error(`FAIL: ${message}`);
    process.exit(1);
  }
  console.log(`PASS: ${message}`);
}

const makeContact = (
  id: string,
  name: string,
  daysUntil: number,
  giftStatus: GiftStatus,
  buyGift?: number
): ContactWithDetails => ({
  id,
  name,
  birth_month: 11,
  birth_day: 20,
  birth_year: 1995,
  priority_tier: 2,
  gift_status: giftStatus,
  clothing_size: null,
  shoe_size: null,
  notes: null,
  event_type: 'birthday',
  buy_gift: buyGift,
  gift_tags: [],
  gift_history: [],
  days_until_next_birthday: daysUntil,
  upcoming_age: 31,
  next_birthday_date: '2026-11-20',
});

console.log('--- Running Gift Rules & Reminder-Only Verification Tests ---');

// 1. isGiftTracked
assert(isGiftTracked({ buy_gift: 1 }) === true, 'isGiftTracked returns true for buy_gift = 1');
assert(isGiftTracked({ buy_gift: undefined }) === true, 'isGiftTracked defaults undefined to true');
assert(isGiftTracked({ buy_gift: 0 }) === false, 'isGiftTracked returns false for buy_gift = 0');

// 2. Mixed contacts: reminder-only contact is soonest (days = 1), has stale gift_status='ready'
const reminderSoonestReady = makeContact('c1', 'Sadece Hatırlat', 1, 'ready', 0);
const reminderSecondNotStarted = makeContact('c2', 'İkinci Hatırlat', 2, 'not_started', 0);
const giftThirdSearching = makeContact('c3', 'Hediye Adayı', 5, 'searching', 1);
const giftFourthReady = makeContact('c4', 'Hazır Kişi', 12, 'ready', undefined);
const giftFifthNotStarted = makeContact('c5', 'Başlanmayan Kişi', 20, 'not_started', 1);

const mixedSorted = [
  reminderSoonestReady,
  reminderSecondNotStarted,
  giftThirdSearching,
  giftFourthReady,
  giftFifthNotStarted,
];

const summary = getDashboardGiftSummary(mixedSorted);
assert(summary.totalContacts === 5, `totalContacts should be 5 (got ${summary.totalContacts})`);
assert(summary.giftTotal === 3, `giftTotal should exclude reminder-only contacts -> 3 (got ${summary.giftTotal})`);
assert(summary.reminderOnlyCount === 2, `reminderOnlyCount should be 2 (got ${summary.reminderOnlyCount})`);
assert(summary.readyCount === 1, `readyCount should ignore buy_gift=0 with ready status -> 1 (got ${summary.readyCount})`);
assert(summary.searchingCount === 1, `searchingCount should be 1 (got ${summary.searchingCount})`);
assert(summary.notStartedCount === 1, `notStartedCount should ignore buy_gift=0 with not_started status -> 1 (got ${summary.notStartedCount})`);
assert(summary.readyPct === 33, `readyPct should be round(1/3 * 100) = 33 (got ${summary.readyPct})`);
assert(
  summary.nextUpGiftContact?.id === 'c3',
  `nextUpGiftContact should skip reminder-only contacts and pick c3 (got ${summary.nextUpGiftContact?.id})`
);

// Filter counts
assert(summary.counts.all === 5, `counts.all includes all contacts -> 5 (got ${summary.counts.all})`);
assert(summary.counts.not_started === 1, `counts.not_started excludes buy_gift=0 -> 1 (got ${summary.counts.not_started})`);
assert(summary.counts.searching === 1, `counts.searching -> 1 (got ${summary.counts.searching})`);
assert(summary.counts.ready === 1, `counts.ready excludes buy_gift=0 -> 1 (got ${summary.counts.ready})`);

// filterDashboardContacts
const allFiltered = filterDashboardContacts(mixedSorted, 'all');
assert(allFiltered.length === 5, `filter 'all' keeps all 5 contacts including reminder-only`);

const readyFiltered = filterDashboardContacts(mixedSorted, 'ready');
assert(
  readyFiltered.length === 1 && readyFiltered[0].id === 'c4',
  `filter 'ready' returns only c4 and excludes reminderSoonestReady`
);

const notStartedFiltered = filterDashboardContacts(mixedSorted, 'not_started');
assert(
  notStartedFiltered.length === 1 && notStartedFiltered[0].id === 'c5',
  `filter 'not_started' returns only c5 and excludes reminderSecondNotStarted`
);

const searchingFiltered = filterDashboardContacts(mixedSorted, 'searching');
assert(
  searchingFiltered.length === 1 && searchingFiltered[0].id === 'c3',
  `filter 'searching' returns only c3`
);

// 3. All contacts reminder-only
const allRemindersOnly = [reminderSoonestReady, reminderSecondNotStarted];
const reminderSummary = getDashboardGiftSummary(allRemindersOnly);
assert(reminderSummary.totalContacts === 2, 'all-reminder totalContacts is 2');
assert(reminderSummary.giftTotal === 0, 'all-reminder giftTotal is 0');
assert(reminderSummary.readyCount === 0, 'all-reminder readyCount is 0');
assert(reminderSummary.readyPct === 0, 'all-reminder readyPct is 0');
assert(reminderSummary.nextUpGiftContact === null, 'all-reminder nextUpGiftContact is null');
assert(
  filterDashboardContacts(allRemindersOnly, 'all').length === 2,
  'all-reminder list still shows in filter all'
);
assert(
  filterDashboardContacts(allRemindersOnly, 'not_started').length === 0 &&
    filterDashboardContacts(allRemindersOnly, 'searching').length === 0 &&
    filterDashboardContacts(allRemindersOnly, 'ready').length === 0,
  'all-reminder list returns empty for gift status filters'
);

console.log('--- All Gift Rules & Reminder-Only Verification Tests Passed! ---');
