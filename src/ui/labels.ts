import * as Localization from 'expo-localization';
import { EventType, GiftStatus, GiftTagType, PriorityTier } from '../types/index';
import { Language } from '../utils/i18n';

export const GIFT_STATUS_LABEL: Record<GiftStatus, string> = {
  not_started: 'Başlanmadı',
  searching: 'Araştırılıyor',
  ready: 'Hazır',
};

export const getGiftStatusLabel = (status: GiftStatus, lang: Language = 'tr'): string => {
  if (lang === 'en') {
    switch (status) {
      case 'not_started': return 'Not Started';
      case 'searching': return 'Searching';
      case 'ready': return 'Ready';
      default: return status;
    }
  }
  return GIFT_STATUS_LABEL[status] || status;
};

export const TIER_LABEL: Record<PriorityTier, string> = {
  1: 'En yakın',
  2: 'Arkadaş',
  3: 'Tanıdık',
};

export const getTierLabel = (tier: PriorityTier, lang: Language = 'tr'): string => {
  if (lang === 'en') {
    switch (tier) {
      case 1: return 'Closest';
      case 2: return 'Friend';
      case 3: return 'Acquaintance';
      default: return 'Friend';
    }
  }
  return TIER_LABEL[tier] || 'Arkadaş';
};

export const TIER_OPTIONS: { value: PriorityTier; label: string }[] = [
  { value: 1, label: TIER_LABEL[1] },
  { value: 2, label: TIER_LABEL[2] },
  { value: 3, label: TIER_LABEL[3] },
];

export const getTierOptions = (lang: Language = 'tr'): { value: PriorityTier; label: string }[] => [
  { value: 1, label: getTierLabel(1, lang) },
  { value: 2, label: getTierLabel(2, lang) },
  { value: 3, label: getTierLabel(3, lang) },
];

export type DateFormatOrder = 'DMY' | 'MDY' | 'YMD';

export interface DateLocaleConfig {
  order: DateFormatOrder;
  separator: string;
  label: string;
  placeholder: string;
}

/**
 * Cihazın yerel ayarlarına (dil/bölge) göre uygun tarih formatı yapılandırmasını döner.
 * Örneğin:
 * - Türkçe (tr): GG.AA.YYYY (order: 'DMY', separator: '.')
 * - ABD (en-US): MM/DD/YYYY (order: 'MDY', separator: '/')
 * - ISO / Doğu Asya: YYYY-MM-DD (order: 'YMD', separator: '-')
 */
export const getDeviceDateConfig = (appLang?: Language): DateLocaleConfig => {
  let lang: string = appLang || 'tr';
  let region: string = appLang === 'en' ? 'US' : 'TR';

  if (!appLang) {
    try {
      const locales = Localization.getLocales();
      if (locales && locales.length > 0) {
        if (locales[0].languageCode) lang = locales[0].languageCode.toLowerCase();
        if (locales[0].regionCode) region = locales[0].regionCode.toUpperCase();
      }
    } catch {
      try {
        const resolved = Intl.DateTimeFormat().resolvedOptions().locale;
        if (resolved) {
          const parts = resolved.split('-');
          lang = parts[0].toLowerCase();
          if (parts[1]) region = parts[1].toUpperCase();
        }
      } catch {}
    }
  }

  // 1. Türkçe veya Türkiye bölgesi -> GG.AA veya GG.AA.YYYY
  if (lang === 'tr' || (!appLang && region === 'TR')) {
    return {
      order: 'DMY',
      separator: '.',
      label: 'Doğum tarihi (GG.AA veya GG.AA.YYYY)',
      placeholder: '25.11 veya 25.11.1994',
    };
  }

  // 2. ABD (en-US / region === 'US') -> MM/DD or MM/DD/YYYY
  if (region === 'US') {
    return {
      order: 'MDY',
      separator: '/',
      label: 'Date of birth (MM/DD or MM/DD/YYYY)',
      placeholder: '11/25 or 11/25/1994',
    };
  }

  // 3. YMD kullanan diller/ülkeler -> MM-DD or YYYY-MM-DD
  if (['ja', 'zh', 'ko'].includes(lang) || ['JP', 'CN', 'KR'].includes(region)) {
    return {
      order: 'YMD',
      separator: '-',
      label: 'Date of birth (MM-DD or YYYY-MM-DD)',
      placeholder: '11-25 or 1994-11-25',
    };
  }

  // 4. Varsayılan Avrupa / DMY -> DD.MM or DD.MM.YYYY
  return {
    order: 'DMY',
    separator: '.',
    label: lang === 'tr' ? 'Doğum tarihi (GG.AA veya GG.AA.YYYY)' : 'Date of birth (DD.MM or DD.MM.YYYY)',
    placeholder: '25.11 or 25.11.1994',
  };
};

/**
 * Verilen ay ve yıl için maksimum gün sayısını hesaplar.
 * Artık yıllarda Şubat 29, normalde 28 çeker.
 */
export const getDaysInMonth = (month: number, year?: number | null): number => {
  if (month < 1 || month > 12) return 31;
  if (month === 2) {
    if (year != null && year >= 1900) {
      const isLeap = (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);
      return isLeap ? 29 : 28;
    }
    return 29;
  }
  if ([4, 6, 9, 11].includes(month)) return 30;
  return 31;
};

/**
 * Referans tarihi (bugün veya simüle edilen gün) yıl, ay, gün olarak ayrıştırır.
 */
const getTodayRef = (refStr?: string): { year: number; month: number; day: number; date: Date } => {
  if (refStr) {
    const p = refStr.split('-').map(Number);
    if (p.length === 3 && !isNaN(p[0]) && !isNaN(p[1]) && !isNaN(p[2])) {
      return {
        year: p[0],
        month: p[1],
        day: p[2],
        date: new Date(p[0], p[1] - 1, p[2], 23, 59, 59),
      };
    }
  }
  const now = new Date();
  return {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
    date: now,
  };
};

/**
 * Kullanıcının girdiği metinden harf ve geçersiz karakterleri temizler,
 * cihazın dil formatına göre otomatik maskeler ve sınır aşımlarını otomatik düzeltir (clamping).
 * - Ay > 12 ise otomatik 12 olur.
 * - Gün o ayın maksimum gününü aşarsa (örn. 32.01 -> 31.01) o ayın max günü olur.
 * - Yıl veya girilen doğum tarihi gelecekteyse ya da tüm değerler sınırı aşmışsa (örn: 78.24.3000), otomatik bugünün tarihi yazılır.
 */
export const formatDateInput = (text: string, config?: DateLocaleConfig, referenceDateStr?: string): string => {
  const currentConfig = config ?? getDeviceDateConfig();
  const { order, separator } = currentConfig;
  const clean = text.replace(/\D/g, '').slice(0, 8);
  const endsWithSep = /[.\-/ ]$/.test(text);

  const today = getTodayRef(referenceDateStr);
  const pad2 = (n: number) => String(n).padStart(2, '0');

  const getTodayFormatted = (ord: DateFormatOrder): string => {
    if (ord === 'DMY') return `${pad2(today.day)}${separator}${pad2(today.month)}${separator}${today.year}`;
    if (ord === 'MDY') return `${pad2(today.month)}${separator}${pad2(today.day)}${separator}${today.year}`;
    return `${today.year}${separator}${pad2(today.month)}${separator}${pad2(today.day)}`;
  };

  if (order === 'DMY') {
    // 1. Her değer maks değeri aşan şeyler girilirse (örn: 78.24.3000)
    if (clean.length >= 8) {
      const rawD = Number(clean.slice(0, 2));
      const rawM = Number(clean.slice(2, 4));
      const rawY = Number(clean.slice(4, 8));
      if (rawD > 31 && rawM > 12 && rawY > today.year) {
        return getTodayFormatted('DMY');
      }
    }

    let dayPart = clean.slice(0, 2);
    let monthPart = clean.slice(2, 4);
    let yearPart = clean.slice(4, 8);

    // Ay kontrolü (maks 12)
    let monthNum: number | null = null;
    if (monthPart.length === 2) {
      let m = Number(monthPart);
      if (m > 12) m = 12;
      if (m === 0) m = 1;
      monthNum = m;
      monthPart = pad2(m);
    }

    // Yıl kontrolü (doğum tarihi gelecekte olamaz, maks today.year)
    let yearNum: number | null = null;
    if (yearPart.length === 4) {
      let y = Number(yearPart);
      if (y > today.year) y = today.year;
      yearNum = y;
      yearPart = String(y);
    }

    // Gün kontrolü (ayın gün sayısını aşamaz)
    if (dayPart.length === 2) {
      let d = Number(dayPart);
      const limit = monthNum ? getDaysInMonth(monthNum, yearNum) : 31;
      if (d > limit) d = limit;
      if (d === 0) d = 1;
      dayPart = pad2(d);
    }

    // Eğer tarih tamamlandıysa ve gelecekteyse bugünün tarihi olsun
    if (dayPart.length === 2 && monthPart.length === 2 && yearPart.length === 4) {
      const enteredDate = new Date(Number(yearPart), Number(monthPart) - 1, Number(dayPart));
      if (enteredDate.getTime() > today.date.getTime()) {
        return getTodayFormatted('DMY');
      }
    }

    if (clean.length <= 2) {
      if (clean.length === 2 && endsWithSep) return dayPart + separator;
      return dayPart;
    }
    if (clean.length <= 4) {
      if (clean.length === 4 && endsWithSep) return dayPart + separator + monthPart + separator;
      return dayPart + separator + monthPart;
    }
    return dayPart + separator + monthPart + separator + yearPart;
  }

  if (order === 'MDY') {
    // 1. Her değer maks değeri aşıyorsa
    if (clean.length >= 8) {
      const rawM = Number(clean.slice(0, 2));
      const rawD = Number(clean.slice(2, 4));
      const rawY = Number(clean.slice(4, 8));
      if (rawD > 31 && rawM > 12 && rawY > today.year) {
        return getTodayFormatted('MDY');
      }
    }

    let monthPart = clean.slice(0, 2);
    let dayPart = clean.slice(2, 4);
    let yearPart = clean.slice(4, 8);

    let monthNum: number | null = null;
    if (monthPart.length === 2) {
      let m = Number(monthPart);
      if (m > 12) m = 12;
      if (m === 0) m = 1;
      monthNum = m;
      monthPart = pad2(m);
    }

    let yearNum: number | null = null;
    if (yearPart.length === 4) {
      let y = Number(yearPart);
      if (y > today.year) y = today.year;
      yearNum = y;
      yearPart = String(y);
    }

    if (dayPart.length === 2) {
      let d = Number(dayPart);
      const limit = monthNum ? getDaysInMonth(monthNum, yearNum) : 31;
      if (d > limit) d = limit;
      if (d === 0) d = 1;
      dayPart = pad2(d);
    }

    if (dayPart.length === 2 && monthPart.length === 2 && yearPart.length === 4) {
      const enteredDate = new Date(Number(yearPart), Number(monthPart) - 1, Number(dayPart));
      if (enteredDate.getTime() > today.date.getTime()) {
        return getTodayFormatted('MDY');
      }
    }

    if (clean.length <= 2) {
      if (clean.length === 2 && endsWithSep) return monthPart + separator;
      return monthPart;
    }
    if (clean.length <= 4) {
      if (clean.length === 4 && endsWithSep) return monthPart + separator + dayPart + separator;
      return monthPart + separator + dayPart;
    }
    return monthPart + separator + dayPart + separator + yearPart;
  }

  // YMD
  if (clean.length >= 8) {
    const rawY = Number(clean.slice(0, 4));
    const rawM = Number(clean.slice(4, 6));
    const rawD = Number(clean.slice(6, 8));
    if (rawD > 31 && rawM > 12 && rawY > today.year) {
      return getTodayFormatted('YMD');
    }
  }

  // YMD formatında sadece ay ve gün giriliyorsa (örn. 11-25)
  const isMonthDayOnly = /^\d{1,2}[.\-/ ]/.test(text) || (clean.length <= 4 && (text.includes('-') || text.includes('.') || text.includes('/')));
  if (isMonthDayOnly) {
    let monthPart = clean.slice(0, 2);
    let dayPart = clean.slice(2, 4);

    let monthNum: number | null = null;
    if (monthPart.length === 2) {
      let m = Number(monthPart);
      if (m > 12) m = 12;
      if (m === 0) m = 1;
      monthNum = m;
      monthPart = pad2(m);
    }

    if (dayPart.length === 2) {
      let d = Number(dayPart);
      const limit = monthNum ? getDaysInMonth(monthNum, null) : 31;
      if (d > limit) d = limit;
      if (d === 0) d = 1;
      dayPart = pad2(d);
    }

    if (clean.length <= 2) {
      if (clean.length === 2 && endsWithSep) return monthPart + separator;
      return monthPart;
    }
    return monthPart + separator + dayPart;
  }

  let yearPart = clean.slice(0, 4);
  let monthPart = clean.slice(4, 6);
  let dayPart = clean.slice(6, 8);

  let yearNum: number | null = null;
  if (yearPart.length === 4) {
    let y = Number(yearPart);
    if (y > today.year) y = today.year;
    yearNum = y;
    yearPart = String(y);
  }

  let monthNum: number | null = null;
  if (monthPart.length === 2) {
    let m = Number(monthPart);
    if (m > 12) m = 12;
    if (m === 0) m = 1;
    monthNum = m;
    monthPart = pad2(m);
  }

  if (dayPart.length === 2) {
    let d = Number(dayPart);
    const limit = monthNum ? getDaysInMonth(monthNum, yearNum) : 31;
    if (d > limit) d = limit;
    if (d === 0) d = 1;
    dayPart = pad2(d);
  }

  if (dayPart.length === 2 && monthPart.length === 2 && yearPart.length === 4) {
    const enteredDate = new Date(Number(yearPart), Number(monthPart) - 1, Number(dayPart));
    if (enteredDate.getTime() > today.date.getTime()) {
      return getTodayFormatted('YMD');
    }
  }

  if (clean.length <= 4) {
    if (clean.length === 4 && endsWithSep) return yearPart + separator;
    return yearPart;
  }
  if (clean.length <= 6) {
    if (clean.length === 6 && endsWithSep) return yearPart + separator + monthPart + separator;
    return yearPart + separator + monthPart;
  }
  return yearPart + separator + monthPart + separator + dayPart;
};

/**
 * Kullanıcı girdisini cihaz diline veya standart ISO formatına göre doğrular ve { year, month, day } nesnesine ayırır.
 * Yıl girilmesi isteğe bağlıdır; yıl girilmediğinde year değeri null döner.
 * Geçersiz veya takvim dışı tarihlerde null döner.
 */
export const parseDateInput = (
  value: string,
  order?: DateFormatOrder
): { year: number | null; month: number; day: number } | null => {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const defaultOrder = order ?? getDeviceDateConfig().order;

  // Ayırıcıları (., -, /, boşluk) tek tip yapalım
  const parts = trimmed.split(/[.\-/ ]+/).filter(Boolean);

  let year: number | null = null;
  let month: number;
  let day: number;

  if (parts.length === 2) {
    // Sadece gün ve ay girilmiş (Yıl girilmemiş)
    year = null;
    if (defaultOrder === 'MDY' || defaultOrder === 'YMD') {
      month = Number(parts[0]);
      day = Number(parts[1]);
    } else {
      // DMY (Türkçe ve genel)
      day = Number(parts[0]);
      month = Number(parts[1]);
    }
  } else if (parts.length === 3) {
    // Yıl ile birlikte girilmiş
    if (parts[0].length === 4) {
      // YYYY-MM-DD
      year = Number(parts[0]);
      month = Number(parts[1]);
      day = Number(parts[2]);
    } else if (parts[2].length === 4 || parts[2].length === 2) {
      // DD.MM.YYYY veya MM/DD/YYYY (2 veya 4 haneli yıl)
      let y = Number(parts[2]);
      if (parts[2].length === 2) {
        const currentYear = new Date().getFullYear();
        const currentCentury = Math.floor(currentYear / 100) * 100;
        const current2Digit = currentYear % 100;
        y = y > current2Digit ? currentCentury - 100 + y : currentCentury + y;
      }
      year = y;
      if (defaultOrder === 'MDY') {
        month = Number(parts[0]);
        day = Number(parts[1]);
      } else {
        // DMY (Türkçe ve genel)
        day = Number(parts[0]);
        month = Number(parts[1]);
      }
    } else {
      return null;
    }
  } else if (parts.length === 1 && /^\d{4}$/.test(trimmed)) {
    // Ayırıcısız 4 hane (örn. 2511)
    year = null;
    if (defaultOrder === 'MDY' || defaultOrder === 'YMD') {
      month = Number(trimmed.slice(0, 2));
      day = Number(trimmed.slice(2, 4));
    } else {
      day = Number(trimmed.slice(0, 2));
      month = Number(trimmed.slice(2, 4));
    }
  } else if (parts.length === 1 && /^\d{8}$/.test(trimmed)) {
    // Ayırıcısız 8 hane (örn. 25111994 veya 19941125)
    if (defaultOrder === 'YMD') {
      year = Number(trimmed.slice(0, 4));
      month = Number(trimmed.slice(4, 6));
      day = Number(trimmed.slice(6, 8));
    } else if (defaultOrder === 'MDY') {
      month = Number(trimmed.slice(0, 2));
      day = Number(trimmed.slice(2, 4));
      year = Number(trimmed.slice(4, 8));
    } else {
      day = Number(trimmed.slice(0, 2));
      month = Number(trimmed.slice(2, 4));
      year = Number(trimmed.slice(4, 8));
    }
  } else {
    return null;
  }

  // Mantıksal aralık kontrolü
  if (isNaN(month) || isNaN(day)) return null;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  if (year !== null) {
    if (isNaN(year) || year < 1900 || year > 2100) return null;
    const maxDay = getDaysInMonth(month, year);
    if (day > maxDay) return null;

    const dateObj = new Date(year, month - 1, day);
    if (dateObj.getFullYear() !== year || dateObj.getMonth() !== month - 1 || dateObj.getDate() !== day) {
      return null;
    }
  } else {
    // Yıl girilmemişse ayın maksimum gün sayısı denetlenir (artık yıl olasılığı için Şubat 29'a izin verilir)
    const maxDay = getDaysInMonth(month, null);
    if (day > maxDay) return null;
  }

  return { year, month, day };
};

/**
 * Türkçe dil kurallarına uygun ilgi/iyelik (genitive) eki ekler:
 * 'Ahmet' -> "Ahmet'in"
 * 'Ayşe' -> "Ayşe'nin"
 * 'Can' -> "Can'ın"
 * 'Banu' -> "Banu'nun"
 * 'Yusuf' -> "Yusuf'un"
 * 'Özgür' -> "Özgür'ün"
 */
export const getTurkishPossessive = (name: string): string => {
  const trimmed = name.trim();
  if (!trimmed) return '';

  const vowels = ['a', 'e', 'ı', 'i', 'o', 'ö', 'u', 'ü'];
  const charArray = Array.from(trimmed);
  const lastChar = charArray[charArray.length - 1].toLowerCase();
  const isLastCharVowel = vowels.includes(lastChar);

  // Sondan başa doğru ilk sesli harfi bul
  let lastVowel = '';
  for (let i = charArray.length - 1; i >= 0; i--) {
    const ch = charArray[i].toLowerCase();
    if (vowels.includes(ch)) {
      lastVowel = ch;
      break;
    }
  }

  // Eğer isimde hiç sesli harf yoksa genel 'in eki
  if (!lastVowel) {
    return `${trimmed}'in`;
  }

  let suffix = '';
  if (lastVowel === 'a' || lastVowel === 'ı') {
    suffix = isLastCharVowel ? 'nın' : 'ın';
  } else if (lastVowel === 'e' || lastVowel === 'i') {
    suffix = isLastCharVowel ? 'nin' : 'in';
  } else if (lastVowel === 'o' || lastVowel === 'u') {
    suffix = isLastCharVowel ? 'nun' : 'un';
  } else if (lastVowel === 'ö' || lastVowel === 'ü') {
    suffix = isLastCharVowel ? 'nün' : 'ün';
  } else {
    suffix = isLastCharVowel ? 'nin' : 'in';
  }

  return `${trimmed}'${suffix}`;
};

/**
 * Kişi detay ekranındaki hediye fikri / zevk / hoşlanmaz türlerine göre
 * kullanıcı dostu ve dinamik placeholder metnini döner.
 */
export const getComposerPlaceholder = (type: GiftTagType, name?: string, lang: Language = 'tr'): string => {
  if (lang === 'en') {
    switch (type) {
      case 'wishlist_item':
        return 'A new gift idea…';
      case 'like':
        return name && name.trim()
          ? `One of ${name}'s tastes…`
          : 'One of their tastes…';
      case 'dislike':
        return 'Things they dislike…';
      default:
        return 'A new note…';
    }
  }
  switch (type) {
    case 'wishlist_item':
      return 'Yeni bir hediye fikri…';
    case 'like':
      return name && name.trim()
        ? `${getTurkishPossessive(name)} zevklerinden biri…`
        : 'Zevklerinden biri…';
    case 'dislike':
      return 'Hoşlanmadıkları…';
    default:
      return 'Yeni bir not…';
  }
};

export interface NotificationContentOptions {
  name: string;
  giftStatus: GiftStatus;
  daysUntilNextBirthday?: number | null;
  clothingSize?: string | null;
  shoeSize?: string | null;
  likes?: string[];
  wishlist?: string[];
  eventType?: EventType;
  buyGift?: number; // 1 = Hediye takibi açık, 0 = Yalnızca doğum günü hatırlatması
}

/**
 * Bildirim başlık ve gövde metinlerini insan diline uygun, şık ve Türkçe olarak üretir.
 * Emojisiz, sade ve profesyoneldir.
 * Eğer hediye takibi kapalıysa (buyGift === 0), hediye ve beden bilgisi tamamen gizlenir.
 */
export function buildNotificationContent(options: NotificationContentOptions): { title: string; body: string } {
  const {
    name,
    giftStatus,
    daysUntilNextBirthday,
    clothingSize,
    shoeSize,
    likes = [],
    wishlist = [],
    eventType = 'birthday',
    buyGift = 1,
  } = options;

  const possName = getTurkishPossessive(name);
  const eventLabel =
    eventType === 'anniversary' ? 'yıldönümü' : eventType === 'special' ? 'özel günü' : 'doğum günü';

  // HEDİYE ALINMAYACAKSA (buyGift === 0): Sadece doğum günü hatırlatması, hediye ve beden yok
  if (buyGift === 0) {
    const title = daysUntilNextBirthday === 0
      ? `Bugün ${possName} Doğum Günü`
      : `${name} — Doğum Günü Hatırlatması`;

    const body = daysUntilNextBirthday === 0
      ? `Bugün ${possName} ${eventLabel}! Kutlamayı ve tebrik etmeyi unutma.`
      : daysUntilNextBirthday != null && daysUntilNextBirthday > 0
        ? `${possName} ${eventLabel}ne ${daysUntilNextBirthday} gün kaldı.`
        : `${possName} ${eventLabel} yaklaşıyor.`;

    return { title, body };
  }

  // HEDİYE ALINACAKSA (buyGift === 1):
  // Yalnızca girilmiş bedenler eklenir
  const sizes: string[] = [];
  if (clothingSize && clothingSize.trim()) sizes.push(`Kıyafet: ${clothingSize.trim()}`);
  if (shoeSize && shoeSize.trim()) sizes.push(`Ayakkabı: ${shoeSize.trim()}`);
  const sizeText = sizes.length > 0 ? ` (${sizes.join(', ')})` : '';

  let title = '';
  let body = '';

  if (giftStatus === 'ready') {
    title = `${name} — Hediye Hazır!`;
    if (daysUntilNextBirthday === 0) {
      body = `Bugün ${possName} ${eventLabel}! Hediyesi hazır, kutlamayı unutma.`;
    } else if (daysUntilNextBirthday != null && daysUntilNextBirthday > 0) {
      body = `${possName} ${eventLabel}ne ${daysUntilNextBirthday} gün kaldı ve hediyesi şimdiden hazır.`;
    } else {
      body = `${possName} hediyesi hazır durumda. Tebrik etmeyi unutma.`;
    }
  } else if (giftStatus === 'searching') {
    title = `${name} İçin Hediye Aranıyor`;
    if (wishlist.length > 0) {
      body = `İstek listesindeki fikirler: ${wishlist.slice(0, 2).join(', ')}.${sizeText}`;
    } else if (likes.length > 0) {
      body = `Zevklerinden ilham alabilirsin: ${likes.slice(0, 2).join(', ')}.${sizeText}`;
    } else if (daysUntilNextBirthday != null && daysUntilNextBirthday > 0) {
      body = `${possName} ${eventLabel}ne ${daysUntilNextBirthday} gün kaldı. Hediye fikirlerine göz atmak ister misin?${sizeText}`;
    } else {
      body = `${possName} ${eventLabel} yaklaşıyor. Hediye fikirlerine göz atmak ister misin?${sizeText}`;
    }
  } else {
    // not_started
    title = `${name} — Hediye Hatırlatması`;
    if (daysUntilNextBirthday === 0) {
      body = `Bugün ${possName} ${eventLabel}! Henüz hediye planlanmadı, kutlamayı unutma.`;
    } else if (wishlist.length > 0) {
      body = `Henüz hediye hazırlığına başlanmadı. İstek listesi: ${wishlist.slice(0, 2).join(', ')}.${sizeText}`;
    } else if (likes.length > 0) {
      body = `Henüz bir plan yapılmadı. Sevdiği şeyler: ${likes.slice(0, 2).join(', ')}.${sizeText}`;
    } else if (daysUntilNextBirthday != null && daysUntilNextBirthday > 0) {
      body = `${possName} ${eventLabel}ne ${daysUntilNextBirthday} gün kaldı. Bir hediye planlamak ister misin?${sizeText}`;
    } else {
      body = `${possName} için henüz hediye hazırlığına başlanmadı. Zevklerine göz atmak iyi bir fikir olabilir.${sizeText}`;
    }
  }

  return { title, body };
}

/**
 * Saat girişini yazarken otomatik HH:MM biçimine getirir.
 */
export const formatTimeInput = (text: string): string => {
  const normalized = text.replace(/\./g, ':');
  if (normalized.includes(':')) {
    const [hRaw = '', mRaw = ''] = normalized.split(':');
    const h = hRaw.replace(/\D/g, '').slice(0, 2);
    const m = mRaw.replace(/\D/g, '').slice(0, 2);
    return `${h}:${m}`;
  }
  const digits = normalized.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}:${digits.slice(2, 4)}`;
};

/**
 * Saat metnini doğrular ve 00:00 - 23:59 aralığında sıfır dolgulu "HH:MM" string'e dönüştürür.
 */
export const normalizeTimeInput = (text: string, fallback: string = '09:00'): string => {
  const cleaned = text.trim().replace(/\./g, ':');
  if (!cleaned) return fallback;

  let h = NaN;
  let m = NaN;

  if (cleaned.includes(':')) {
    const [hStr = '', mStr = ''] = cleaned.split(':');
    if (/^\d+$/.test(hStr)) {
      h = parseInt(hStr, 10);
      m = mStr === '' ? 0 : /^\d+$/.test(mStr) ? parseInt(mStr, 10) : NaN;
    }
  } else if (/^\d{1,4}$/.test(cleaned)) {
    if (cleaned.length <= 2) {
      h = parseInt(cleaned, 10);
      m = 0;
    } else {
      const padded = cleaned.padStart(4, '0');
      h = parseInt(padded.slice(0, 2), 10);
      m = parseInt(padded.slice(2, 4), 10);
    }
  }

  if (Number.isNaN(h) || Number.isNaN(m)) return fallback;
  const clampedH = Math.max(0, Math.min(23, h));
  const clampedM = Math.max(0, Math.min(59, m));
  return `${String(clampedH).padStart(2, '0')}:${String(clampedM).padStart(2, '0')}`;
};

export interface ReminderDayOption {
  days: number;
  label: string;
}

export const getReminderDayOptions = (language: Language = 'tr'): ReminderDayOption[] => [
  { days: 14, label: language === 'en' ? '14 days before' : '14 gün önce' },
  { days: 7, label: language === 'en' ? '7 days before' : '7 gün önce' },
  { days: 3, label: language === 'en' ? '3 days before' : '3 gün önce' },
  { days: 1, label: language === 'en' ? '1 day before' : '1 gün önce' },
  { days: 0, label: language === 'en' ? 'On the day' : 'Günün kendisi' },
];

export const toggleReminderDay = (prev: number[], days: number): number[] => {
  if (prev.includes(days)) {
    return prev.filter((d) => d !== days);
  }
  return [...prev, days].sort((a, b) => b - a);
};

export const formatContactReminderSummary = (
  contact: {
    priority_tier?: PriorityTier | number;
    custom_notification_days?: string | null;
    custom_notification_time?: string | null;
    buy_gift?: number;
    gift_status?: string;
  },
  language: Language = 'tr'
): string => {
  const customTime = contact.custom_notification_time
    ? normalizeTimeInput(contact.custom_notification_time, '09:00')
    : null;

  if (contact.custom_notification_days) {
    try {
      const parsed = JSON.parse(contact.custom_notification_days);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const sorted = Array.from(
          new Set(parsed.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n >= 0))
        ).sort((a, b) => b - a);
        if (sorted.length > 0) {
          const dayLabels = sorted.map((d) =>
            d === 0
              ? (language === 'en' ? 'On day' : 'Günü')
              : (language === 'en' ? `${d}d before` : `${d}g önce`)
          );
          const prefix = language === 'en' ? 'Custom' : 'Özel';
          return `${prefix}: ${dayLabels.join(', ')} · ${customTime || '09:00'}`;
        }
      }
    } catch {}
  }

  const tier = contact.priority_tier === 1 ? 1 : contact.priority_tier === 2 ? 2 : 3;
  const skipGiftReminders = contact.buy_gift === 0 || contact.gift_status === 'ready';
  const day0Time = customTime || '09:00';
  const preTime = customTime || '10:00';

  const daysList: string[] = [];
  if (!skipGiftReminders) {
    if (tier === 1) {
      daysList.push(
        language === 'en' ? `10d, 3d (${preTime})` : `10g, 3g önce (${preTime})`
      );
    } else if (tier === 2) {
      daysList.push(language === 'en' ? `7d (${preTime})` : `7g önce (${preTime})`);
    }
  }
  daysList.push(language === 'en' ? `On day (${day0Time})` : `Günü (${day0Time})`);

  const defaultPrefix = language === 'en' ? 'Default' : 'Varsayılan';
  return `${defaultPrefix} (${getTierLabel(tier as PriorityTier, language)}): ${daysList.join(' · ')}`;
};

const SHORT_MONTHS_TR = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const SHORT_MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Formats a Date or ISO timestamp into a compact localized string (e.g. "24 Kas 09:00")
 * without invoking Hermes Intl / toLocaleString in list renders.
 */
export const formatShortDateTime = (
  input: string | Date,
  language: Language = 'tr',
  includeSeconds: boolean = false
): string => {
  const dateObj = input instanceof Date ? input : new Date(input);
  if (isNaN(dateObj.getTime())) {
    return typeof input === 'string' ? input : '';
  }
  const months = language === 'en' ? SHORT_MONTHS_EN : SHORT_MONTHS_TR;
  const day = String(dateObj.getDate()).padStart(2, '0');
  const month = months[dateObj.getMonth()] || '';
  const hh = String(dateObj.getHours()).padStart(2, '0');
  const mm = String(dateObj.getMinutes()).padStart(2, '0');
  if (includeSeconds) {
    const ss = String(dateObj.getSeconds()).padStart(2, '0');
    return `${day} ${month} ${hh}:${mm}:${ss}`;
  }
  return `${day} ${month} ${hh}:${mm}`;
};


