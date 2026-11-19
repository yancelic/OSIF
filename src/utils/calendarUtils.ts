/**
 * Takvim ve etkinlik işleme yardımcı fonksiyonları
 */

/**
 * Doğum günü kalıpları (Türkçe & İngilizce, bitişik/ayrık ve Türkçe karaktersiz versiyonlar)
 */
const BIRTHDAY_REGEX = /(?:doğum\s*günü|doğumgünü|dogum\s*gunu|dogumgunu|yaş\s*günü|yas\s*gunu|birthday|bday|d\.g[uü]n[uü]|d\.g[uü]n|\bdg\b)/i;

/**
 * Fatura, toplantı, kira, vergi gibi doğum günü olmayan rutin etkinlikleri filtrelemek için kara liste
 */
const NON_BIRTHDAY_REGEX = /\b(?:fatura|kira|vergi|aidat|kasko|sigorta|muayene|toplantı|toplanti|meeting|call|standup|review|sync|bayram|tatil|hafta|haftalık|aylık|yıllık\s*bakım)\b/i;

/**
 * Başlık veya notların bir doğum günü etkinliğine ait olup olmadığını kontrol eder.
 */
export function isBirthdayTitleOrNotes(rawTitle: string, rawNotes?: string | null): boolean {
  const title = (rawTitle || '').toLowerCase();
  const notes = (rawNotes || '').toLowerCase();
  const text = `${title} ${notes}`;
  return BIRTHDAY_REGEX.test(text);
}

/**
 * Başlığın kesinlikle doğum günü olmayan bir rutin etkinlik (fatura, toplantı vb.) olup olmadığını kontrol eder.
 */
export function isNonBirthdayTitle(rawTitle: string): boolean {
  const title = (rawTitle || '').toLowerCase().trim();
  return NON_BIRTHDAY_REGEX.test(title);
}

/**
 * Takvimin özel bir doğum günü takvimi (Google Doğum Günleri, Contacts Birthdays vb.) olup olmadığını anlar.
 */
export function isDedicatedBirthdayCalendar(cal: {
  title?: string | null;
  name?: string | null;
  type?: string | null;
}): boolean {
  const type = (cal.type || '').toLowerCase();
  if (type === 'birthdays') return true;

  const title = (cal.title || '').toLowerCase();
  const name = (cal.name || '').toLowerCase();

  return (
    title.includes('birthday') ||
    title.includes('doğum') ||
    title.includes('dogum') ||
    name.includes('birthday') ||
    name.includes('doğum') ||
    name.includes('dogum')
  );
}

/**
 * Resmi tatil veya haftalık numara gibi kişisel olmayan takvimleri tespit eder.
 */
export function isHolidayCalendar(cal: {
  title?: string | null;
  name?: string | null;
}): boolean {
  const title = (cal.title || '').toLowerCase();
  const name = (cal.name || '').toLowerCase();

  return (
    title.includes('holiday') ||
    title.includes('tatil') ||
    title.includes('bayram') ||
    name.includes('holiday') ||
    name.includes('tatil') ||
    title.includes('hafta numara') ||
    title.includes('week number')
  );
}

/**
 * Başlığın bir kişi adı olma olasılığını basitçe değerlendirir.
 */
export function isLikelyPersonName(rawTitle: string): boolean {
  const clean = rawTitle.trim();
  if (!clean || clean.length < 2 || clean.length > 50) return false;
  if (/[:;{}<>\/\\@#$%^&*=+~`_]/.test(clean)) return false;
  const words = clean.split(/\s+/);
  return words.length >= 1 && words.length <= 4;
}

/**
 * Bir takvim etkinliğinin doğum günü adayı olup olmadığını belirler.
 * Desteklenen senaryolar:
 * 1. Özel doğum günü takvimi (Google "Doğum Günleri", Contacts Birthdays vb.) içindeki tüm etkinlikler
 * 2. Başlığında veya notlarında doğum günü ifadesi ("Doğum günü", "Dogum gunu", "Birthday", "Bday", "DG" vb.) geçen etkinlikler
 * 3. Google Takvim'in "Doğum Günü" kategorisi: Yıllık tekrarlanan (FREQ=YEARLY) ve tüm gün süren etkinlikler (Kişi adı içerenler)
 */
export function isBirthdayEventCandidate(
  evt: {
    title?: string | null;
    notes?: string | null;
    allDay?: boolean;
    recurrenceRule?: { frequency?: string } | null;
    startDate?: any;
    endDate?: any;
    eventType?: string | null;
  },
  cal: {
    title?: string | null;
    name?: string | null;
    type?: string | null;
  }
): boolean {
  const title = (evt.title || '').trim();
  if (!title) return false;

  // Fatura, toplantı, kira, vergi vb. rutin etkinlikleri hariç tut
  if (isNonBirthdayTitle(title)) return false;

  // Google Calendar API özel eventType: "birthday"
  if ((evt as any).eventType === 'birthday' || (evt as any).type === 'birthday') {
    return true;
  }

  // 1. Özel Doğum Günü Takvimi içindeki her etkinlik bir doğum günüdür
  if (isDedicatedBirthdayCalendar(cal)) {
    return true;
  }

  // 2. Başlık veya notlarda doğum günü anahtar kelimesi geçiyor mu?
  if (isBirthdayTitleOrNotes(title, evt.notes)) {
    return true;
  }

  // 3. Google Takvim "Doğum Günü" kategorisi:
  // Google Takvim'de doğum günü kategorisi seçildiğinde etkinlik başlığı sadece kişi adı olur (Örn: "Ahmet Yılmaz"),
  // ancak etkinlik ALL-DAY (tüm gün) ve FREQ=YEARLY (yıllık tekrarlı) olarak kaydedilir.
  const freq = evt.recurrenceRule?.frequency
    ? String(evt.recurrenceRule.frequency).toLowerCase()
    : null;

  const isYearly = freq === 'yearly';
  const isAllDayOrFullDay = evt.allDay === true || !evt.endDate || evt.endDate === evt.startDate;

  if (isYearly && isAllDayOrFullDay) {
    return true;
  }

  // Yıllık tekrarlanan ve kişi adı benzeri başlığa sahip etkinlikler
  if (isYearly && isLikelyPersonName(title)) {
    return true;
  }

  return false;
}

/**
 * Etkinlik başlığından kişi ismini temizleyerek ayıklar.
 * Örn:
 * - "Ahmet Yılmaz'ın Doğum Günü" -> "Ahmet Yılmaz"
 * - "Ahmet'in 30. Doğum Günü" -> "Ahmet"
 * - "Birthday of John Doe" -> "John Doe"
 * - "Can Demir - Doğum Günü" -> "Can Demir"
 * - "Zeynep Doğum Günü" -> "Zeynep"
 * - "Kerem'in Doğumgünü" -> "Kerem"
 * - "Ali (30)" -> "Ali"
 * - "Deniz" -> "Deniz"
 */
export function extractNameFromEventTitle(rawTitle: string): string {
  if (!rawTitle) return '';
  let clean = rawTitle.trim();

  // 0. Google Takvim'in otomatik eklediği kalıplar:
  // TR: "Ahmet Yılmaz adlı kişinin doğum günü" -> "Ahmet Yılmaz"
  clean = clean.replace(/\s+adl[ıi]\s+ki[sş]i(?:nin|'?n[ıi]n)?\b.*$/i, '');
  // EN: "Ahmet Yılmaz's birthday" / "John Doe’s 30th birthday" -> "John Doe"
  clean = clean.replace(/['’]s?\s+(?:\d+(?:st|nd|rd|th)\s+)?(?:birthday|bday)\b.*$/i, '');

  // 1. Parantez içindeki doğum günü, yaş veya not kalıplarını temizle:
  // Örn: "Ahmet (Doğum Günü)", "Ahmet (30)", "Ahmet (30. Yaş Günü)"
  clean = clean.replace(
    /\s*\((?:doğum\s*günü|doğumgünü|dogum\s*gunu|dogumgunu|yaş\s*günü|yas\s*gunu|birthday|bday|\d{1,3}(?:\.\s*(?:yaş|doğum))?|\d{1,3}(?:st|nd|rd|th)?\s*birthday)\)/gi,
    ''
  );

  // 2. Başlangıçtaki etiketleri temizle: "Doğum Günü: Ahmet", "Birthday: John", "DG - Can"
  clean = clean.replace(
    /^(?:doğum\s*günü|doğumgünü|dogum\s*gunu|dogumgunu|yaş\s*günü|yas\s*gunu|birthday|bday|d\.g[uü]n[uü]|dg)\s*(?:of)?\s*[:-]?\s*/gi,
    ''
  );

  // 3. Türkçe iyelik + yaş/sıra + doğum günü kalıpları:
  // Örn: "Ahmet'in 30. Doğum Günü", "Ahmet Yılmaz'ın Doğum Günü", "Ayşe'nin Doğumgünü", "Can'ın Dogum Gunu"
  clean = clean.replace(
    /['’](?:in|ın|ün|un|nin|nın|nün|nun)\s*(?:\d+\.\s*)?(?:doğum\s*günü|doğumgünü|dogum\s*gunu|dogumgunu|yaş\s*günü|yas\s*gunu)/gi,
    ''
  );

  // 4. İngilizce 's Birthday / 's 30th Birthday / 's Bday
  clean = clean.replace(/['’]s\s*(?:\d+(?:st|nd|rd|th)\s*)?(?:birthday|bday)/gi, '');

  // 5. Baştaki "Birthday of ..."
  clean = clean.replace(/^birthday\s+(?:of\s+)?/gi, '');

  // 6. Sondaki doğrudan ekler: "Ahmet Doğum Günü", "Ahmet Doğumgünü", "Ahmet Dogum Gunu", "Ahmet Birthday"
  clean = clean.replace(
    /\s+(?:\d+\.\s*)?(?:doğum\s*günü|doğumgünü|dogum\s*gunu|dogumgunu|yaş\s*günü|yas\s*gunu|birthday|bday)/gi,
    ''
  );

  // 7. Tire veya parantez sonlarını temizle: "Ahmet - Doğum Günü", "Ahmet - 30 Yaş"
  clean = clean.replace(/\s*[-–]\s*.*$/, '');

  // 8. Kalan parantezleri temizle: "Ahmet (arkadaş)"
  clean = clean.replace(/\s*\(.*\)$/, '');

  return clean.trim() || rawTitle.trim();
}

/**
 * Etkinlik başlığından veya notlarından doğum yılı veya yaş bilgisini yakalar.
 */
export function extractBirthYearFromEvent(
  rawTitle: string,
  rawNotes?: string | null,
  eventDate?: Date | null
): number | null {
  const currentYear = new Date().getFullYear();

  // 1. Notlarda veya başlıkta açıkça 4 basamaklı geçerli doğum yılı var mı?
  const textToScan = `${rawTitle || ''} ${rawNotes || ''}`;
  const directYearMatch = textToScan.match(/(?:doğum\s*yılı|born|birth\s*year|doğumlu)\s*[:=]?\s*(19\d{2}|20\d{2})/i);
  if (directYearMatch) {
    const yr = parseInt(directYearMatch[1], 10);
    if (yr >= 1900 && yr <= currentYear) return yr;
  }

  // 2. Başlıkta yaş bilgisi var mı? Örn: "30. Yaş Günü", "30th Birthday", "(30)"
  const ageMatch =
    rawTitle.match(/(\d{1,3})\.\s*(?:yaş|doğum)/i) ||
    rawTitle.match(/(\d{1,3})(?:st|nd|rd|th)\s*birthday/i) ||
    rawTitle.match(/\((\d{1,3})\)/);

  if (ageMatch) {
    const age = parseInt(ageMatch[1], 10);
    if (age > 0 && age < 120) {
      const baseYear = eventDate ? eventDate.getFullYear() : currentYear;
      const calculatedYear = baseYear - age;
      if (calculatedYear >= 1900 && calculatedYear <= currentYear) {
        return calculatedYear;
      }
    }
  }

  return null;
}

/**
 * Tarih nesnesini veya ISO tarih metnini saat dilimi kaymalarından etkilenmeden ayrıştırır.
 */
export function parseEventDate(
  rawDate: string | Date | number,
  allDay?: boolean
): { year: number; month: number; day: number } | null {
  if (!rawDate) return null;

  if (typeof rawDate === 'string') {
    // Doğrudan "YYYY-MM-DD" başlangıcını yakala (saat dilimi kaymalarını önler)
    const match = rawDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
      const year = parseInt(match[1], 10);
      const month = parseInt(match[2], 10);
      const day = parseInt(match[3], 10);
      if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        return { year, month, day };
      }
    }
  }

  const d = new Date(rawDate);
  if (isNaN(d.getTime())) return null;

  // Tüm gün etkinliklerinde UTC saatini kullanmak yerel saat dilimi geri kaymalarını engeller
  if (allDay) {
    return {
      year: d.getUTCFullYear(),
      month: d.getUTCMonth() + 1,
      day: d.getUTCDate(),
    };
  }

  return {
    year: d.getFullYear(),
    month: d.getMonth() + 1,
    day: d.getDate(),
  };
}
