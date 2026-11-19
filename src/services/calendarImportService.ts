import * as Calendar from 'expo-calendar/legacy';
import * as Contacts from 'expo-contacts/legacy';
import { PriorityTier } from '../types';
import {
  extractBirthYearFromEvent,
  extractNameFromEventTitle,
  isBirthdayEventCandidate,
  isBirthdayTitleOrNotes,
  isDedicatedBirthdayCalendar,
  isHolidayCalendar,
  isNonBirthdayTitle,
  parseEventDate,
} from '../utils/calendarUtils';

export {
  extractBirthYearFromEvent,
  extractNameFromEventTitle,
  isBirthdayEventCandidate,
  isBirthdayTitleOrNotes,
  isDedicatedBirthdayCalendar,
  isHolidayCalendar,
  isNonBirthdayTitle,
  parseEventDate,
};

export interface ImportedBirthdayCandidate {
  id: string;
  name: string;
  birthMonth: number; // 1 - 12
  birthDay: number;   // 1 - 31
  birthYear: number | null;
  source: 'calendar' | 'contacts' | 'both';
  isAlreadyInDb: boolean;
  existingContactId?: string;
  selectedPriorityTier: PriorityTier;
  selected: boolean;
}

export interface PermissionStatusResult {
  calendarGranted: boolean;
  contactsGranted: boolean;
}

export interface CalendarDiagnosticItem {
  id: string;
  title: string;
  name?: string | null;
  ownerAccount?: string | null;
  sourceType?: string | null;
  sourceName?: string | null;
  isPrimary?: boolean;
  isVisible?: boolean;
  isDedicated: boolean;
  eventCount: number;
  sampleEventTitles: string[];
  error?: string;
}

export interface ImportDiagnosticReport {
  timestamp: string;
  permissions: {
    calendar: boolean;
    contacts: boolean;
  };
  calendarsFound: CalendarDiagnosticItem[];
  contactsStats: {
    totalScanned: number;
    birthdaysFound: number;
    sampleContactNames: string[];
    error?: string;
  };
  totalCandidatesFound: number;
  candidateNames: string[];
  errors: string[];
}

export let lastDiagnosticReport: ImportDiagnosticReport | null = null;

export function getLastDiagnosticReport(): ImportDiagnosticReport | null {
  return lastDiagnosticReport;
}

/**
 * Teşhis raporunu panoya yapıştırılabilir okunabilir bir metne dönüştürür.
 */
export function formatDiagnosticText(report: ImportDiagnosticReport | null, lang: 'tr' | 'en' = 'tr'): string {
  if (!report) {
    return lang === 'en' ? 'No scan diagnostic available yet.' : 'Henüz bir tarama teşhisi bulunmuyor.';
  }

  const lines: string[] = [];
  lines.push(lang === 'en' ? '=== OSIF IMPORT DIAGNOSTIC REPORT ===' : '=== OSIF İÇE AKTARMA TEŞHİS RAPORU ===');
  lines.push(`Zaman: ${report.timestamp}`);
  lines.push(
    `İzinler: Takvim = ${report.permissions.calendar ? 'VERİLDİ' : 'YOK'}, Rehber = ${
      report.permissions.contacts ? 'VERİLDİ' : 'YOK'
    }`
  );
  lines.push('');

  lines.push(`--- Bulunan Takvimler (${report.calendarsFound.length} adet) ---`);
  if (report.calendarsFound.length === 0) {
    lines.push('Hiçbir takvim bulunamadı!');
  } else {
    report.calendarsFound.forEach((c, idx) => {
      const dedicatedTag = c.isDedicated ? ' [Özel Doğum Günü Takvimi]' : '';
      const errTag = c.error ? ` [HATA: ${c.error}]` : '';
      lines.push(`${idx + 1}. "${c.title}" (ID: ${c.id}, Hesap: ${c.ownerAccount || c.sourceName || '-'})`);
      lines.push(`   Etkinlik: ${c.eventCount} adet${dedicatedTag}${errTag}`);
      if (c.sampleEventTitles.length > 0) {
        lines.push(`   Örnekler: ${c.sampleEventTitles.slice(0, 5).join(', ')}`);
      }
    });
  }
  lines.push('');

  lines.push('--- Rehber (Google Kişiler) Taraması ---');
  if (report.contactsStats.error) {
    lines.push(`Hata: ${report.contactsStats.error}`);
  } else {
    lines.push(`Taranan Kişi Sayısı: ${report.contactsStats.totalScanned}`);
    lines.push(`Doğum Günü Bulunan: ${report.contactsStats.birthdaysFound}`);
    if (report.contactsStats.sampleContactNames.length > 0) {
      lines.push(`Örnek Kişiler: ${report.contactsStats.sampleContactNames.slice(0, 5).join(', ')}`);
    }
  }
  lines.push('');

  lines.push(`--- Toplam Doğum Günü Adayı: ${report.totalCandidatesFound} kişi ---`);
  if (report.candidateNames.length > 0) {
    lines.push(`Adaylar: ${report.candidateNames.slice(0, 10).join(', ')}`);
  }

  if (report.errors.length > 0) {
    lines.push('');
    lines.push('--- Karşılaşılan Hatalar ---');
    report.errors.forEach((e) => lines.push(`• ${e}`));
  }

  return lines.join('\n');
}

/**
 * Cihazın takvim ve rehber izinlerini sorgular ve gerekirse talep eder.
 */
export async function requestImportPermissions(): Promise<PermissionStatusResult> {
  let calendarGranted = false;
  let contactsGranted = false;

  try {
    let calStatus = await Calendar.getCalendarPermissionsAsync();
    if (calStatus.status !== 'granted') {
      calStatus = await Calendar.requestCalendarPermissionsAsync();
    }
    calendarGranted = calStatus.status === 'granted';
  } catch (err) {
    console.warn('[CalendarImport] Takvim izni alınamadı:', err);
  }

  try {
    let contactStatus = await Contacts.getPermissionsAsync();
    if (contactStatus.status !== 'granted') {
      contactStatus = await Contacts.requestPermissionsAsync();
    }
    contactsGranted = contactStatus.status === 'granted';
  } catch (err) {
    console.warn('[CalendarImport] Rehber izni alınamadı:', err);
  }

  return { calendarGranted, contactsGranted };
}

/**
 * Telefon rehberindeki (Google Kişiler ve yerel rehber) kayıtlı doğum günlerini tarar.
 */
export async function scanContactsBirthdays(
  diagReport?: ImportDiagnosticReport
): Promise<Omit<ImportedBirthdayCandidate, 'isAlreadyInDb' | 'selected' | 'selectedPriorityTier'>[]> {
  try {
    let { status } = await Contacts.getPermissionsAsync();
    if (status !== 'granted') {
      const req = await Contacts.requestPermissionsAsync();
      status = req.status;
      if (status !== 'granted') {
        if (diagReport) diagReport.contactsStats.error = 'Rehber izni verilmedi';
        return [];
      }
    }

    const { data } = await Contacts.getContactsAsync({
      fields: [Contacts.Fields.Name, Contacts.Fields.Birthday, Contacts.Fields.Dates],
    });

    if (!data || data.length === 0) {
      if (diagReport) diagReport.contactsStats.totalScanned = 0;
      return [];
    }

    if (diagReport) {
      diagReport.contactsStats.totalScanned = data.length;
    }

    const results: Omit<ImportedBirthdayCandidate, 'isAlreadyInDb' | 'selected' | 'selectedPriorityTier'>[] = [];

    for (const contact of data) {
      // İsim boşsa ad-soyad bileşenlerinden türet
      const resolvedName =
        (contact.name || '').trim() ||
        [contact.firstName, contact.middleName, contact.lastName].filter(Boolean).join(' ').trim() ||
        ((contact as any).nickname || '').trim();

      if (!resolvedName) continue;

      let bday: any = contact.birthday;

      // Eğer doğrudan birthday alanında yoksa, dates dizisinde "birthday" etiketi ara
      if (!bday && Array.isArray((contact as any).dates)) {
        const foundDate = (contact as any).dates.find((d: any) => {
          const lbl = (d.label || '').toLowerCase();
          return lbl.includes('birth') || lbl.includes('doğum') || lbl.includes('dogum');
        });
        if (foundDate) {
          bday = foundDate;
        }
      }

      if (!bday) continue;

      let month: number | null = null;
      let day: number | null = null;
      let year: number | null = null;

      if (bday && typeof bday.month === 'number' && typeof bday.day === 'number') {
        // expo-contacts standardında ay 0-indexlidir (0 = Ocak, 11 = Aralık).
        month = bday.month >= 0 && bday.month <= 11 ? bday.month + 1 : bday.month;
        day = bday.day;
        year = bday.year && bday.year > 1900 && bday.year <= new Date().getFullYear() ? bday.year : null;
      } else if (bday && typeof bday.date === 'string') {
        const parsed = parseEventDate(bday.date, true);
        if (parsed) {
          month = parsed.month;
          day = parsed.day;
          year = parsed.year > 1900 && parsed.year <= new Date().getFullYear() ? parsed.year : null;
        }
      }

      if (month && day && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        results.push({
          id: `contact_${contact.id || Math.random().toString(36).substring(2, 9)}`,
          name: resolvedName,
          birthMonth: month,
          birthDay: day,
          birthYear: year,
          source: 'contacts',
        });
        if (diagReport) {
          diagReport.contactsStats.sampleContactNames.push(resolvedName);
        }
      }
    }

    if (diagReport) {
      diagReport.contactsStats.birthdaysFound = results.length;
    }

    return results;
  } catch (err: any) {
    console.warn('[CalendarImport] Rehber taranırken hata:', err);
    if (diagReport) {
      diagReport.contactsStats.error = err?.message || String(err);
      diagReport.errors.push(`Rehber hatası: ${err?.message || String(err)}`);
    }
    return [];
  }
}

/**
 * Cihaz takvimindeki (Google Takvim, yerel takvim ve özel takvimler) doğum günü etkinliklerini tarar.
 */
export async function scanCalendarBirthdays(
  diagReport?: ImportDiagnosticReport
): Promise<Omit<ImportedBirthdayCandidate, 'isAlreadyInDb' | 'selected' | 'selectedPriorityTier'>[]> {
  try {
    let { status } = await Calendar.getCalendarPermissionsAsync();
    if (status !== 'granted') {
      const req = await Calendar.requestCalendarPermissionsAsync();
      status = req.status;
      if (status !== 'granted') {
        if (diagReport) diagReport.errors.push('Takvim izni verilmedi');
        return [];
      }
    }

    const calendars = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
    if (!calendars || calendars.length === 0) {
      if (diagReport) diagReport.errors.push('Cihazda hiç takvim bulunamadı');
      return [];
    }

    // Tatil ve haftalık numara takvimlerini hariç tut.
    // Kalan tüm takvimleri (Google takvimleri, cihaz takvimleri, özel doğum günü takvimleri) dahil et
    const targetCalendars = calendars.filter((c) => !isHolidayCalendar(c));
    const calsToQuery = targetCalendars.length > 0 ? targetCalendars : calendars;

    // Tarih aralığını geniş tutuyoruz: Önceki yılın sonundan sonraki yılın başına kadar
    // Böylece saat dilimi veya başlangıç yılı ne olursa olsun tüm tekrarlayan örnekler yakalanır
    const currentYear = new Date().getFullYear();
    const startDate = new Date(currentYear - 1, 11, 1, 0, 0, 0);
    const endDate = new Date(currentYear + 1, 1, 1, 23, 59, 59);

    const results: Omit<ImportedBirthdayCandidate, 'isAlreadyInDb' | 'selected' | 'selectedPriorityTier'>[] = [];

    // Her takvimi Promise.allSettled ile güvenli ve bağımsız şekilde tara
    const queryResults = await Promise.allSettled(
      calsToQuery.map(async (cal) => {
        const events = await Calendar.getEventsAsync([cal.id], startDate, endDate);
        return { cal, events: events || [] };
      })
    );

    for (let i = 0; i < queryResults.length; i++) {
      const res = queryResults[i];
      const cal = calsToQuery[i];
      const isDedicated = isDedicatedBirthdayCalendar(cal);

      const diagItem: CalendarDiagnosticItem = {
        id: cal.id,
        title: cal.title || 'İsimsiz Takvim',
        name: cal.name,
        ownerAccount: (cal as any).ownerAccount,
        sourceType: (cal.source as any)?.type,
        sourceName: cal.source?.name,
        isPrimary: (cal as any).isPrimary,
        isVisible: (cal as any).isVisible,
        isDedicated,
        eventCount: 0,
        sampleEventTitles: [],
      };

      if (res.status !== 'fulfilled') {
        const errMsg = res.reason?.message || String(res.reason);
        console.warn(`[CalendarImport] "${cal.title}" takvimi taranırken hata:`, res.reason);
        diagItem.error = errMsg;
        if (diagReport) {
          diagReport.calendarsFound.push(diagItem);
          diagReport.errors.push(`Takvim hatası (${cal.title}): ${errMsg}`);
        }
        continue;
      }

      const { events } = res.value;
      diagItem.eventCount = events.length;
      diagItem.sampleEventTitles = events.slice(0, 10).map((e) => (e.title || '').trim()).filter(Boolean);

      if (diagReport) {
        diagReport.calendarsFound.push(diagItem);
      }

      for (const evt of events) {
        const title = (evt.title || '').trim();
        if (!title) continue;

        // Doğum günü adayı kontrolü:
        // 1. Özel doğum günü takvimi
        // 2. Başlıkta/notta doğum günü anahtar kelimesi
        // 3. Google Takvim "Doğum Günü" kategorisi: Tüm gün süren ve yıllık tekrarlanan (FREQ=YEARLY) etkinlikler
        const isCandidate = isBirthdayEventCandidate(evt, cal);
        if (!isCandidate) continue;

        const parsed = parseEventDate(evt.startDate, evt.allDay);
        if (!parsed) continue;

        const extractedName = extractNameFromEventTitle(title);
        if (!extractedName) continue;

        const birthYear = extractBirthYearFromEvent(title, evt.notes);

        results.push({
          id: `cal_${evt.id || Math.random().toString(36).substring(2, 9)}`,
          name: extractedName,
          birthMonth: parsed.month,
          birthDay: parsed.day,
          birthYear,
          source: 'calendar',
        });
      }
    }

    return results;
  } catch (err: any) {
    console.warn('[CalendarImport] Takvim taranırken hata:', err);
    if (diagReport) {
      diagReport.errors.push(`Genel takvim hatası: ${err?.message || String(err)}`);
    }
    return [];
  }
}

/**
 * Hem takvim hem rehber kaynaklarını birleştirir, mükerrerleri tekilleştirir
 * ve mevcut kayıtlı kişilerle karşılaştırarak tam aday listesini döndürür.
 */
export async function getConsolidatedBirthdayCandidates(
  existingContacts: { id: string; name: string; birth_month: number; birth_day: number }[]
): Promise<ImportedBirthdayCandidate[]> {
  const diagReport: ImportDiagnosticReport = {
    timestamp: new Date().toISOString(),
    permissions: {
      calendar: false,
      contacts: false,
    },
    calendarsFound: [],
    contactsStats: {
      totalScanned: 0,
      birthdaysFound: 0,
      sampleContactNames: [],
    },
    totalCandidatesFound: 0,
    candidateNames: [],
    errors: [],
  };

  try {
    const calPerm = await Calendar.getCalendarPermissionsAsync();
    diagReport.permissions.calendar = calPerm.status === 'granted';
  } catch {}

  try {
    const contactPerm = await Contacts.getPermissionsAsync();
    diagReport.permissions.contacts = contactPerm.status === 'granted';
  } catch {}

  const [calItems, contactItems] = await Promise.all([
    scanCalendarBirthdays(diagReport),
    scanContactsBirthdays(diagReport),
  ]);

  const candidateMap = new Map<string, Omit<ImportedBirthdayCandidate, 'isAlreadyInDb' | 'selected' | 'selectedPriorityTier'>>();

  // 1. Önce rehber kişilerini ekle (Rehberde doğum yılı bilgisi daha güvenilirdir)
  for (const item of contactItems) {
    const key = `${item.name.toLowerCase().trim()}_${item.birthMonth}_${item.birthDay}`;
    candidateMap.set(key, { ...item });
  }

  // 2. Takvim etkinliklerini birleştir
  for (const item of calItems) {
    const key = `${item.name.toLowerCase().trim()}_${item.birthMonth}_${item.birthDay}`;
    const existing = candidateMap.get(key);
    if (existing) {
      existing.source = 'both';
      if (!existing.birthYear && item.birthYear) {
        existing.birthYear = item.birthYear;
      }
    } else {
      candidateMap.set(key, { ...item });
    }
  }

  // 3. Mevcut veritabanındaki kişilerle kıyasla
  const existingKeysMap = new Map<string, string>(); // key -> contactId
  for (const c of existingContacts) {
    const key = `${c.name.toLowerCase().trim()}_${c.birth_month}_${c.birth_day}`;
    existingKeysMap.set(key, c.id);
    existingKeysMap.set(c.name.toLowerCase().trim(), c.id);
  }

  const output: ImportedBirthdayCandidate[] = [];

  for (const item of candidateMap.values()) {
    const exactKey = `${item.name.toLowerCase().trim()}_${item.birthMonth}_${item.birthDay}`;
    const nameOnlyKey = item.name.toLowerCase().trim();

    const existingId = existingKeysMap.get(exactKey) || existingKeysMap.get(nameOnlyKey);
    const isAlreadyInDb = !!existingId;

    output.push({
      ...item,
      isAlreadyInDb,
      existingContactId: existingId,
      selectedPriorityTier: 2, // Varsayılan: Arkadaş
      selected: !isAlreadyInDb,
    });
  }

  // Alfabetik sırala
  output.sort((a, b) => a.name.localeCompare(b.name, 'tr', { sensitivity: 'base' }));

  diagReport.totalCandidatesFound = output.length;
  diagReport.candidateNames = output.map((o) => `${o.name} (${o.birthDay}/${o.birthMonth})`);
  lastDiagnosticReport = diagReport;

  return output;
}
