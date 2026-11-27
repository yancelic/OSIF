import { Contact, ContactWithDetails, GiftStatus } from '../types/index';

export type DashboardFilter = 'all' | GiftStatus;

/**
 * Kişi için hediye takibinin aktif olup olmadığını döner.
 * Varsayılan (undefined/1) hediye takibi açık kabul edilir; yalnızca 0 kapalıdır.
 */
export function isGiftTracked(contact: Pick<Contact, 'buy_gift'>): boolean {
  return (contact.buy_gift ?? 1) === 1;
}

export interface DashboardGiftSummary {
  totalContacts: number;
  giftContacts: ContactWithDetails[];
  giftTotal: number;
  reminderOnlyCount: number;
  readyCount: number;
  searchingCount: number;
  notStartedCount: number;
  readyPct: number;
  nextUpGiftContact: ContactWithDetails | null;
  counts: Record<DashboardFilter, number>;
}

/**
 * Yaklaşanlar ekranı özet metriklerini hesaplar:
 * - Hediye sayaçları, yüzde ve "En yakın" özel gün yalnızca hediye alınacak (buy_gift !== 0) kişilerden üretilir.
 * - "Tümü" filtresi tüm kişileri (hatırlatıcılar dahil) sayar.
 */
export function getDashboardGiftSummary(
  sortedContacts: ContactWithDetails[]
): DashboardGiftSummary {
  const giftContacts = sortedContacts.filter(isGiftTracked);
  const giftTotal = giftContacts.length;
  const totalContacts = sortedContacts.length;
  const reminderOnlyCount = totalContacts - giftTotal;

  let readyCount = 0;
  let searchingCount = 0;
  let notStartedCount = 0;

  for (const contact of giftContacts) {
    if (contact.gift_status === 'ready') {
      readyCount += 1;
    } else if (contact.gift_status === 'searching') {
      searchingCount += 1;
    } else {
      notStartedCount += 1;
    }
  }

  const readyPct = giftTotal > 0 ? Math.round((readyCount / giftTotal) * 100) : 0;
  const nextUpGiftContact = giftContacts[0] ?? null;

  return {
    totalContacts,
    giftContacts,
    giftTotal,
    reminderOnlyCount,
    readyCount,
    searchingCount,
    notStartedCount,
    readyPct,
    nextUpGiftContact,
    counts: {
      all: totalContacts,
      not_started: notStartedCount,
      searching: searchingCount,
      ready: readyCount,
    },
  };
}

/**
 * Yaklaşanlar listesini seçili filtreye göre süzer.
 * Yalnızca hatırlatıcı (buy_gift === 0) kişiler sadece 'all' filtresinde görünür.
 */
export function filterDashboardContacts(
  sortedContacts: ContactWithDetails[],
  filter: DashboardFilter
): ContactWithDetails[] {
  if (filter === 'all') {
    return sortedContacts;
  }
  return sortedContacts.filter((c) => isGiftTracked(c) && c.gift_status === filter);
}
