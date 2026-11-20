import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import {
  useContacts,
  useNotifications,
  usePreferences,
} from '../context/AppContext';
import { PressableScale } from '../ui/PressableScale';
import { haptic } from '../ui/haptics';
import { fonts, hairlineWidth, space, type } from '../ui/theme';
import { formatShortDateTime, getGiftStatusLabel } from '../ui/labels';
import { getZodiacName } from '../utils/astrology';
import { pinOSIFWidget } from '../widgets/widgetTaskHandler';
import { CalendarImportModal } from '../ui/CalendarImportModal';
import { CulturalCatalogModal } from '../ui/CulturalCatalogModal';
import {
  openBatteryOptimizationSettingsAsync,
  openExactAlarmSettingsAsync,
  openNotificationSettingsAsync,
  openXiaomiAutostartSettingsAsync,
} from '../services/safeNotifications';

const MONTH_NAMES_TR = [
  'Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz',
  'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara',
];

const MONTH_NAMES_EN = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export const SettingsScreen: React.FC = React.memo(() => {
  const {
    contacts,
    exportDataJSON,
    importDataJSON,
  } = useContacts();
  const {
    themeMode,
    colors,
    setThemeMode,
    language,
    setLanguage,
    isDevMode,
    toggleDevMode,
    t,
  } = usePreferences();
  const {
    pendingNotifications,
    notificationDiagnostics,
    requestNotificationPermission,
    runRealAlarmTest,
    resyncAllNotifications,
    refreshNotificationDiagnostics,
  } = useNotifications();

  const [importModalVisible, setImportModalVisible] = useState(false);
  const [calendarModalVisible, setCalendarModalVisible] = useState(false);
  const [catalogModalVisible, setCatalogModalVisible] = useState(false);
  const [importJsonText, setImportJsonText] = useState('');
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [isAddingWidget, setIsAddingWidget] = useState(false);
  const [isTestingAlarm, setIsTestingAlarm] = useState(false);
  const [isSyncingAlarms, setIsSyncingAlarms] = useState(false);

  const nextAlarmLabel = useMemo(() => {
    const nowMs = Date.now();
    const upcoming = pendingNotifications
      .map((item) => ({ item, ms: new Date(item.scheduledTime).getTime() }))
      .filter((entry) => !isNaN(entry.ms) && entry.ms > nowMs)
      .sort((a, b) => a.ms - b.ms)[0];
    if (!upcoming) return null;
    const formatted = formatShortDateTime(new Date(upcoming.ms), language, false);
    return `${upcoming.item.contactName} · ${formatted}`;
  }, [pendingNotifications, language]);

  const handleNotificationPermissionPress = async () => {
    haptic('light');
    const granted = await requestNotificationPermission();
    if (!granted) {
      await openNotificationSettingsAsync();
      setTimeout(() => refreshNotificationDiagnostics(), 600);
    }
  };

  const handleRealAlarmTest = async () => {
    if (isTestingAlarm) return;
    setIsTestingAlarm(true);
    haptic('medium');
    try {
      const res = await runRealAlarmTest(15);
      if (res.ok && res.triggerDate) {
        const timeStr = res.triggerDate.toLocaleTimeString(
          language === 'en' ? 'en-US' : 'tr-TR',
          { hour: '2-digit', minute: '2-digit', second: '2-digit' }
        );
        Alert.alert(
          language === 'en' ? 'Real Alarm Test Set (15s)' : 'Gerçek Alarm Testi Kuruldu (15 sn)',
          language === 'en'
            ? `Alarm set for ${timeStr}. You can swipe the app away from Recents now and wait 15 seconds.`
            : `Alarm ${timeStr} için kuruldu. Şimdi uygulamayı son uygulamalardan tamamen kaydırıp kapatarak 15 saniye bekleyebilirsiniz.`
        );
      } else {
        Alert.alert(
          language === 'en' ? 'Alarm Test Failed' : 'Alarm Kurulamadı',
          res.error || (language === 'en' ? 'Unknown error' : 'Bilinmeyen hata')
        );
      }
    } finally {
      setIsTestingAlarm(false);
    }
  };

  const handleResyncAlarms = async () => {
    if (isSyncingAlarms) return;
    setIsSyncingAlarms(true);
    haptic('light');
    try {
      await resyncAllNotifications();
      haptic('success');
      Alert.alert(
        language === 'en' ? 'Alarms Synced' : 'Alarmlar Senkronize Edildi',
        language === 'en'
          ? 'All birthday and custom reminders have been rescheduled on the device.'
          : 'Tüm doğum günü ve özel hatırlatma alarmları cihaz takvimine yeniden kuruldu.'
      );
    } finally {
      setIsSyncingAlarms(false);
    }
  };

  const tapCountRef = React.useRef(0);
  const lastTapTimeRef = React.useRef(0);

  const handleDevTrigger = async () => {
    const now = Date.now();
    if (now - lastTapTimeRef.current > 2500) {
      tapCountRef.current = 0;
    }
    lastTapTimeRef.current = now;
    tapCountRef.current += 1;

    if (tapCountRef.current >= 5) {
      tapCountRef.current = 0;
      const next = await toggleDevMode();
      haptic('success');
      Alert.alert(
        next
          ? (language === 'en' ? 'Developer Mode Enabled' : 'Geliştirici Modu Açıldı')
          : (language === 'en' ? 'Developer Mode Disabled' : 'Geliştirici Modu Gizlendi'),
        next
          ? (language === 'en'
              ? 'The "Developer" tab is now visible in the navigation bar.'
              : 'Geliştirici sekmesi alt menüde görünür hale getirildi.')
          : (language === 'en'
              ? 'The "Developer" tab is now hidden.'
              : 'Geliştirici sekmesi alt menüden gizlendi.')
      );
    } else if (tapCountRef.current >= 2) {
      haptic('selection');
    }
  };

  const handleAddWidget = async () => {
    if (isAddingWidget) return;
    setIsAddingWidget(true);
    haptic('medium');
    try {
      const pinned = await pinOSIFWidget();
      if (pinned) {
        Alert.alert(
          language === 'en' ? 'Widget Request Sent' : 'Widget İsteği Gönderildi',
          language === 'en'
            ? 'The system prompt to add the widget has been triggered on your home screen.'
            : 'Ana ekrana widget ekleme sistemi açıldı. Onaylayarak widget’ı yerleştirebilirsiniz.'
        );
      } else {
        Alert.alert(
          language === 'en' ? 'Widget Support' : 'Widget Desteği',
          language === 'en'
            ? 'Your launcher does not support direct widget pinning. You can add the OSIF widget directly by long-pressing your device home screen and selecting Widgets.'
            : 'Başlatıcınız doğrudan butonla eklemeyi desteklemiyor olabilir. Telefon ana ekranına basılı tutup Widget menüsünden OSIF widget’ını seçerek de ekleyebilirsiniz.'
        );
      }
    } catch {
      Alert.alert(
        language === 'en' ? 'Widget' : 'Widget Bilgisi',
        language === 'en'
          ? 'Widget can be added via the home screen widget menu on your Android device.'
          : 'Telefon ana ekranına basılı tutup Widget menüsünden OSIF Hızlı Bakış widget’ını ekleyebilirsiniz.'
      );
    } finally {
      setIsAddingWidget(false);
    }
  };

  // 12 aylık dağılım
  const monthDistribution = useMemo(() => {
    const counts = new Array(12).fill(0);
    contacts.forEach((c) => {
      if (c.birth_month >= 1 && c.birth_month <= 12) {
        counts[c.birth_month - 1] += 1;
      }
    });
    const max = Math.max(...counts, 1);
    const monthLabels = language === 'en' ? MONTH_NAMES_EN : MONTH_NAMES_TR;
    return counts.map((count, index) => ({
      name: monthLabels[index],
      count,
      ratio: count / max,
    }));
  }, [contacts, language]);

  // Burç dağılımı
  const zodiacDistribution = useMemo(() => {
    const map = new Map<string, { symbol: string; count: number }>();
    contacts.forEach((c) => {
      if (c.zodiac_sign) {
        const existing = map.get(c.zodiac_sign.name);
        if (existing) {
          existing.count += 1;
        } else {
          map.set(c.zodiac_sign.name, { symbol: c.zodiac_sign.symbol, count: 1 });
        }
      }
    });
    return Array.from(map.entries())
      .map(([name, data]) => ({ name, ...data }))
      .sort((a, b) => b.count - a.count);
  }, [contacts]);

  // Hızlı Bakış Widget Önizlemesi için en yakın 2 kişi
  const upcomingForWidget = useMemo(() => {
    return contacts
      .slice()
      .sort((a, b) => (a.days_until_next_birthday ?? 999) - (b.days_until_next_birthday ?? 999))
      .slice(0, 2);
  }, [contacts]);

  // JSON Dışa Aktarma (Paylaşım)
  const handleExport = async () => {
    try {
      haptic('light');
      const jsonStr = await exportDataJSON();
      await Share.share({
        title: language === 'en' ? 'OSIF Data Backup (JSON)' : 'OSIF Veri Yedeği (JSON)',
        message: jsonStr,
      });
    } catch (e) {
      haptic('medium');
      Alert.alert(language === 'en' ? 'Export Failed' : 'Dışa aktarılamadı', e instanceof Error ? e.message : String(e));
    }
  };

  // JSON İçe Aktarma
  const handleImport = async () => {
    if (!importJsonText.trim()) {
      haptic('medium');
      Alert.alert(
        language === 'en' ? 'Missing Data' : 'Eksik Veri',
        language === 'en' ? 'Please paste valid JSON backup text.' : 'Lütfen geçerli bir JSON yedek metni yapıştırın.'
      );
      return;
    }
    try {
      haptic('selection');
      const result = await importDataJSON(importJsonText.trim());
      haptic('success');
      setImportStatus(
        language === 'en'
          ? `${result.contactsCount} contacts successfully imported/merged.`
          : `${result.contactsCount} kişi başarıyla içe aktarıldı/güncellendi.`
      );
      setImportJsonText('');
      setTimeout(() => {
        setImportModalVisible(false);
        setImportStatus(null);
      }, 1500);
    } catch (e) {
      haptic('medium');
      Alert.alert(
        language === 'en' ? 'Import Error' : 'İçe Aktarma Hatası',
        e instanceof Error ? e.message : (language === 'en' ? 'Invalid JSON format.' : 'Geçersiz JSON formatı.')
      );
    }
  };

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.canvas }]} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={[type.eyebrow, { color: colors.inkMuted }]}>{t('configurationEyebrow')}</Text>
        <PressableScale
          inScrollView
          onLongPress={async () => {
            const next = await toggleDevMode();
            haptic('success');
            Alert.alert(
              next
                ? (language === 'en' ? 'Developer Mode Enabled' : 'Geliştirici Modu Açıldı')
                : (language === 'en' ? 'Developer Mode Disabled' : 'Geliştirici Modu Gizlendi'),
              next
                ? (language === 'en'
                    ? 'The "Developer" tab is now visible in the navigation bar.'
                    : 'Geliştirici sekmesi alt menüde görünür hale getirildi.')
                : (language === 'en'
                    ? 'The "Developer" tab is now hidden.'
                    : 'Geliştirici sekmesi alt menüden gizlendi.')
            );
          }}
          delayLongPress={800}
          hapticProfile="light"
        >
          <Text style={[type.display, { marginTop: space.sm, color: colors.ink }]}>{t('settings')}</Text>
        </PressableScale>

        {/* 1. Tema & Görünüm */}
        <View style={styles.section}>
          <Text style={[type.eyebrow, { color: colors.inkMuted }]}>{t('appearance')}</Text>
          <View style={[styles.themeRow, { marginTop: space.md }]}>
            <PressableScale
              inScrollView
              onPress={() => {
                haptic('selection');
                setThemeMode('light');
              }}
              style={[
                styles.themeCard,
                {
                  backgroundColor: '#F2ECE1',
                  borderColor: themeMode === 'light' ? colors.accent : colors.hairline,
                },
              ]}
            >
              <Text style={[styles.themeCardTitle, { color: '#1E1B17' }]}>{t('themeWarmPaper')}</Text>
              <Text style={[styles.themeCardMeta, { color: '#6E655A' }]}>{t('themeWarmPaperSub')}</Text>
              {themeMode === 'light' && (
                <View style={[styles.activeDot, { backgroundColor: colors.accent }]} />
              )}
            </PressableScale>

            <PressableScale
              inScrollView
              onPress={() => {
                haptic('selection');
                setThemeMode('dark');
              }}
              style={[
                styles.themeCard,
                {
                  backgroundColor: '#161412',
                  borderColor: themeMode === 'dark' ? colors.accent : colors.hairline,
                },
              ]}
            >
              <Text style={[styles.themeCardTitle, { color: '#EDE7DC' }]}>{t('themeMidnight')}</Text>
              <Text style={[styles.themeCardMeta, { color: '#A09789' }]}>{t('themeMidnightSub')}</Text>
              {themeMode === 'dark' && (
                <View style={[styles.activeDot, { backgroundColor: colors.accent }]} />
              )}
            </PressableScale>
          </View>
        </View>

        {/* 2. Dil Seçeneği */}
        <View style={[styles.section, { borderTopWidth: hairlineWidth, borderTopColor: colors.hairline }]}>
          <Text style={[type.eyebrow, { color: colors.inkMuted }]}>
            {t('language')}
          </Text>
          <View style={[styles.themeRow, { marginTop: space.md }]}>
            <PressableScale
              inScrollView
              onPress={() => {
                haptic('selection');
                setLanguage('tr');
              }}
              style={[
                styles.themeCard,
                {
                  backgroundColor: colors.bone,
                  borderColor: language === 'tr' ? colors.accent : colors.hairline,
                },
              ]}
            >
              <Text style={[styles.themeCardTitle, { color: colors.ink }]}>{t('langTurkish')}</Text>
              <Text style={[styles.themeCardMeta, { color: colors.inkMuted }]}>{t('langTurkishSub')}</Text>
              {language === 'tr' && (
                <View style={[styles.activeDot, { backgroundColor: colors.accent }]} />
              )}
            </PressableScale>

            <PressableScale
              inScrollView
              onPress={() => {
                haptic('selection');
                setLanguage('en');
              }}
              style={[
                styles.themeCard,
                {
                  backgroundColor: colors.bone,
                  borderColor: language === 'en' ? colors.accent : colors.hairline,
                },
              ]}
            >
              <Text style={[styles.themeCardTitle, { color: colors.ink }]}>{t('langEnglish')}</Text>
              <Text style={[styles.themeCardMeta, { color: colors.inkMuted }]}>{t('langEnglishSub')}</Text>
              {language === 'en' && (
                <View style={[styles.activeDot, { backgroundColor: colors.accent }]} />
              )}
            </PressableScale>
          </View>
        </View>

        {/* 3. Bildirimler ve Alarm Güvenilirliği */}
        <View style={[styles.section, { borderTopWidth: hairlineWidth, borderTopColor: colors.hairline }]}>
          <View style={styles.notifHeaderRow}>
            <Text style={[type.eyebrow, { color: colors.inkMuted, flex: 1, flexShrink: 1 }]}>
              {language === 'en' ? 'Notifications & Alarm Reliability' : 'Bildirimler ve Alarm Güvenilirliği'}
            </Text>
            <View style={[styles.enginePill, { backgroundColor: colors.bone, borderColor: colors.hairline }]}>
              <Text style={[styles.enginePillText, { color: colors.accent }]}>
                {notificationDiagnostics.engineName === 'osif-native-alarm'
                  ? 'OSIF Native Alarm'
                  : notificationDiagnostics.engineName === 'expo-notifications'
                  ? 'Expo Notifications'
                  : (language === 'en' ? 'Simulation' : 'Simülasyon')}
              </Text>
            </View>
          </View>

          <View style={[styles.diagCard, { backgroundColor: colors.bone, borderColor: colors.hairline }]}>
            <Pressable
              onPress={handleNotificationPermissionPress}
              unstable_pressDelay={50}
              style={({ pressed }) => [
                styles.diagRow,
                { borderBottomColor: colors.hairline },
                pressed && { opacity: 0.65 },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.diagLabel, { color: colors.ink }]}>
                  {language === 'en' ? 'Notification Permission' : 'Bildirim İzni'}
                </Text>
                <Text style={[type.meta, { color: colors.inkMuted, fontSize: 12 }]}>
                  {notificationDiagnostics.permissionStatus === 'granted'
                    ? (language === 'en' ? 'Allowed — tap to open OS settings' : 'Açık — sistem ayarları için dokun')
                    : (language === 'en' ? 'Disabled — tap to enable' : 'Kapalı — izin vermek için dokun')}
                </Text>
              </View>
              <Text
                style={[
                  styles.diagBadge,
                  {
                    color:
                      notificationDiagnostics.permissionStatus === 'granted'
                        ? '#15803D'
                        : colors.accent,
                  },
                ]}
              >
                {notificationDiagnostics.permissionStatus === 'granted'
                  ? (language === 'en' ? 'OK' : 'Açık')
                  : (language === 'en' ? 'Fix' : 'Kapalı')}
              </Text>
            </Pressable>

            {Platform.OS === 'android' && notificationDiagnostics.native && (
              <>
                <Pressable
                  onPress={async () => {
                    haptic('light');
                    await openExactAlarmSettingsAsync();
                    setTimeout(() => refreshNotificationDiagnostics(), 600);
                  }}
                  unstable_pressDelay={50}
                  style={({ pressed }) => [
                    styles.diagRow,
                    { borderBottomColor: colors.hairline },
                    pressed && { opacity: 0.65 },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.diagLabel, { color: colors.ink }]}>
                      {language === 'en' ? 'Exact Alarm Permission' : 'Tam Zamanlı Alarm'}
                    </Text>
                    <Text style={[type.meta, { color: colors.inkMuted, fontSize: 12 }]}>
                      {notificationDiagnostics.native.canScheduleExactAlarms
                        ? (language === 'en' ? 'AlarmClock mode active' : 'AlarmClock modu aktif (Doze dışı)')
                        : (language === 'en' ? 'Required for exact firing — tap to allow' : 'Tam saatinde çalması için gerekli — dokun')}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.diagBadge,
                      {
                        color: notificationDiagnostics.native.canScheduleExactAlarms
                          ? '#15803D'
                          : colors.accent,
                      },
                    ]}
                  >
                    {notificationDiagnostics.native.canScheduleExactAlarms
                      ? (language === 'en' ? 'OK' : 'Açık')
                      : (language === 'en' ? 'Required' : 'Gerekli')}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={async () => {
                    haptic('light');
                    await openBatteryOptimizationSettingsAsync();
                    setTimeout(() => refreshNotificationDiagnostics(), 600);
                  }}
                  unstable_pressDelay={50}
                  style={({ pressed }) => [
                    styles.diagRow,
                    { borderBottomColor: colors.hairline },
                    pressed && { opacity: 0.65 },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.diagLabel, { color: colors.ink }]}>
                      {language === 'en' ? 'Battery Optimization' : 'Pil Optimizasyonu'}
                    </Text>
                    <Text style={[type.meta, { color: colors.inkMuted, fontSize: 12 }]}>
                      {notificationDiagnostics.native.isIgnoringBatteryOptimizations
                        ? (language === 'en' ? 'Unrestricted in background' : 'Kısıtlama yok (arka planda serbest)')
                        : (language === 'en' ? 'Restricted — tap to set Unrestricted' : 'Kısıtlı — "Kısıtlama yok" seçmek için dokun')}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.diagBadge,
                      {
                        color: notificationDiagnostics.native.isIgnoringBatteryOptimizations
                          ? '#15803D'
                          : colors.accent,
                      },
                    ]}
                  >
                    {notificationDiagnostics.native.isIgnoringBatteryOptimizations
                      ? (language === 'en' ? 'Free' : 'Serbest')
                      : (language === 'en' ? 'Restricted' : 'Kısıtlı')}
                  </Text>
                </Pressable>
              </>
            )}

            <View style={[styles.diagRow, { borderBottomWidth: 0 }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.diagLabel, { color: colors.ink }]}>
                  {language === 'en' ? 'Scheduled Native Alarms' : 'Planlı Sistem Alarmları'}
                </Text>
                <Text style={[type.meta, { color: colors.inkMuted, fontSize: 12 }]}>
                  {nextAlarmLabel
                    ? (language === 'en' ? `Next: ${nextAlarmLabel}` : `En yakın: ${nextAlarmLabel}`)
                    : (language === 'en' ? 'No upcoming alarms queued yet' : 'Henüz bekleyen alarm yok')}
                </Text>
              </View>
              <Text style={[styles.diagBadge, { color: colors.ink }]}>
                {notificationDiagnostics.native?.nativeAlarmCount ?? pendingNotifications.length}
              </Text>
            </View>
          </View>

          {Platform.OS === 'android' &&
            (notificationDiagnostics.native?.isXiaomiFamily ||
              notificationDiagnostics.native?.isIgnoringBatteryOptimizations === false) && (
              <View style={[styles.oemCard, { backgroundColor: colors.canvas, borderColor: colors.accent }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Feather name="alert-triangle" size={15} color={colors.accent} />
                  <Text style={[styles.oemTitle, { color: colors.ink, flex: 1 }]}>
                    {notificationDiagnostics.native?.isXiaomiFamily
                      ? (language === 'en'
                          ? 'Xiaomi / Redmi / POCO (MIUI & HyperOS)'
                          : 'Xiaomi / Redmi / POCO Arka Plan Ayarı')
                      : (language === 'en'
                          ? 'Background Battery Restriction Detected'
                          : 'Arka Plan Pil Kısıtlaması')}
                  </Text>
                </View>
                <Text style={[type.meta, { color: colors.inkMuted, fontSize: 12, lineHeight: 18, marginTop: 6 }]}>
                  {notificationDiagnostics.native?.isXiaomiFamily
                    ? (language === 'en'
                        ? 'MIUI/HyperOS freezes alarms after swiping the app away unless both "Battery: No restrictions" AND "Autostart" are enabled.'
                        : 'MIUI/HyperOS cihazlarda uygulamayı son uygulamalardan kapattıktan sonra alarmın çalması için hem "Pil -> Kısıtlama yok" hem de "Otomatik başlatma (Autostart)" açık olmalıdır.')
                    : (language === 'en'
                        ? 'Allow unrestricted battery usage so scheduled birthday alarms fire even when the app is closed.'
                        : 'Uygulama kapalıyken doğum günü alarmlarının gecikmemesi için pil kısıtlamasını "Kısıtlama yok" yapın.')}
                </Text>
                <View style={styles.oemBtnRow}>
                  <PressableScale
                    inScrollView
                    onPress={async () => {
                      haptic('light');
                      await openBatteryOptimizationSettingsAsync();
                      setTimeout(() => refreshNotificationDiagnostics(), 600);
                    }}
                    style={[styles.oemBtn, { backgroundColor: colors.bone, borderColor: colors.hairline }]}
                  >
                    <Text style={[styles.oemBtnText, { color: colors.ink }]}>
                      {language === 'en' ? 'Battery: Unrestricted' : 'Pil Kısıtlamasını Kaldır'}
                    </Text>
                  </PressableScale>
                  {notificationDiagnostics.native?.isXiaomiFamily && (
                    <PressableScale
                      inScrollView
                      onPress={async () => {
                        haptic('light');
                        await openXiaomiAutostartSettingsAsync();
                      }}
                      style={[styles.oemBtn, { backgroundColor: colors.bone, borderColor: colors.hairline }]}
                    >
                      <Text style={[styles.oemBtnText, { color: colors.accent }]}>
                        {language === 'en' ? 'Open Autostart' : 'Otomatik Başlatmayı Aç'}
                      </Text>
                    </PressableScale>
                  )}
                </View>
              </View>
            )}

          <PressableScale
            inScrollView
            onPress={handleRealAlarmTest}
            disabled={isTestingAlarm}
            style={[styles.addWidgetBtn, { backgroundColor: colors.ink, marginTop: space.md }]}
          >
            <Feather name="bell" size={16} color={colors.canvas} />
            <Text style={[styles.addWidgetBtnText, { color: colors.canvas }]}>
              {isTestingAlarm
                ? (language === 'en' ? 'Scheduling...' : 'Kuruluyor...')
                : (language === 'en'
                    ? '15s Real Alarm Test (Kill Test)'
                    : '15 Saniye Gerçek Alarm Testi (Kill Testi)')}
            </Text>
          </PressableScale>

          <Pressable
            onPress={handleResyncAlarms}
            disabled={isSyncingAlarms}
            unstable_pressDelay={50}
            style={({ pressed }) => [
              styles.actionRow,
              { borderBottomColor: colors.hairline, marginTop: space.sm },
              pressed && { opacity: 0.65 },
            ]}
          >
            <View style={{ flex: 1, paddingRight: space.md }}>
              <Text style={[styles.actionTitle, { color: colors.ink }]}>
                {isSyncingAlarms
                  ? (language === 'en' ? 'Syncing alarms...' : 'Alarmlar senkronize ediliyor...')
                  : (language === 'en' ? 'Resync All Alarms' : 'Alarmları Yeniden Senkronize Et')}
              </Text>
              <Text style={[type.meta, { color: colors.inkFaint, fontSize: 12 }]}>
                {language === 'en'
                  ? 'Rebuilds all contact reminders on system AlarmManager'
                  : 'Tüm kişi hatırlatmalarını sistem AlarmManager üzerine yeniden yazar'}
              </Text>
            </View>
            <Feather name="refresh-cw" size={16} color={colors.ink} />
          </Pressable>

          {notificationDiagnostics.lastError ? (
            <Text style={[type.meta, { color: colors.accent, fontSize: 12, marginTop: space.sm }]}>
              {notificationDiagnostics.lastError}
            </Text>
          ) : null}
        </View>

        {/* 4. Veri Yedekleme & Geri Yükleme */}
        <View style={[styles.section, { borderTopWidth: hairlineWidth, borderTopColor: colors.hairline }]}>
          <Text style={[type.eyebrow, { color: colors.inkMuted }]}>{t('dataManagement')}</Text>
          <Text style={[type.meta, { color: colors.inkMuted, marginTop: space.xs }]}>
            {language === 'en'
              ? 'JSON backup and cross-device data transfer support.'
              : 'Cihazlar arası veri transferi ve güvenli yedekleme için JSON desteği.'}
          </Text>

          <Pressable
            onPress={handleExport}
            unstable_pressDelay={50}
            style={({ pressed }) => [
              styles.actionRow,
              { borderBottomColor: colors.hairline },
              pressed && { opacity: 0.65 },
            ]}
          >
            <View style={{ flex: 1, paddingRight: space.md }}>
              <Text style={[styles.actionTitle, { color: colors.ink }]}>{t('exportJson')}</Text>
              <Text style={[type.meta, { color: colors.inkFaint, fontSize: 12 }]}>
                {language === 'en'
                  ? 'Share all contacts, tags and gift history'
                  : 'Tüm kişileri, etiketleri ve geçmişi paylaşın'}
              </Text>
            </View>
            <Feather name="share" size={18} color={colors.ink} />
          </Pressable>

          <Pressable
            onPress={() => {
              haptic('light');
              setImportModalVisible(true);
            }}
            unstable_pressDelay={50}
            style={({ pressed }) => [
              styles.actionRow,
              { borderBottomColor: colors.hairline },
              pressed && { opacity: 0.65 },
            ]}
          >
            <View style={{ flex: 1, paddingRight: space.md }}>
              <Text style={[styles.actionTitle, { color: colors.ink }]}>{t('importJson')}</Text>
              <Text style={[type.meta, { color: colors.inkFaint, fontSize: 12 }]}>
                {language === 'en'
                  ? 'Restore previously exported JSON backup'
                  : 'Daha önce alınan JSON yedeğini yükleyin'}
              </Text>
            </View>
            <Feather name="download" size={18} color={colors.ink} />
          </Pressable>

          <Pressable
            onPress={() => {
              haptic('light');
              setCalendarModalVisible(true);
            }}
            unstable_pressDelay={50}
            style={({ pressed }) => [
              styles.actionRow,
              { borderBottomColor: colors.hairline },
              pressed && { opacity: 0.65 },
            ]}
          >
            <View style={{ flex: 1, paddingRight: space.md }}>
              <Text style={[styles.actionTitle, { color: colors.ink }]}>{t('importCalendar')}</Text>
              <Text style={[type.meta, { color: colors.inkFaint, fontSize: 12 }]}>
                {t('importCalendarDesc')}
              </Text>
            </View>
            <Feather name="calendar" size={18} color={colors.accent} />
          </Pressable>

          <Pressable
            onPress={() => {
              haptic('light');
              setCatalogModalVisible(true);
            }}
            unstable_pressDelay={50}
            style={({ pressed }) => [
              styles.actionRow,
              { borderBottomColor: colors.hairline },
              pressed && { opacity: 0.65 },
            ]}
          >
            <View style={{ flex: 1, paddingRight: space.md }}>
              <Text style={[styles.actionTitle, { color: colors.ink }]}>{t('culturalCatalog')}</Text>
              <Text style={[type.meta, { color: colors.inkFaint, fontSize: 12 }]}>
                {t('culturalCatalogDesc')}
              </Text>
            </View>
            <Feather name="gift" size={18} color={colors.accent} />
          </Pressable>
        </View>

        {/* 3. Yıllık Doğum Günü Dağılım Matrisi */}
        <View style={[styles.section, { borderTopWidth: hairlineWidth, borderTopColor: colors.hairline }]}>
          <Text style={[type.eyebrow, { color: colors.inkMuted }]}>{t('distribution')}</Text>
          <Text style={[type.meta, { color: colors.inkMuted, marginTop: space.xs, marginBottom: space.md }]}>
            {language === 'en' ? 'Density of registered contacts by month' : 'Aylara göre kayıtlı kişi yoğunluğu'}
          </Text>

          <View style={styles.histogram}>
            {monthDistribution.map((m) => (
              <View key={m.name} style={styles.histCol}>
                <View style={styles.histTrack}>
                  <View
                    style={[
                      styles.histBar,
                      {
                        height: `${Math.max(12, m.ratio * 100)}%`,
                        backgroundColor: m.count > 0 ? colors.ink : colors.hairline,
                      },
                    ]}
                  />
                </View>
                <Text style={[styles.histLabel, { color: colors.inkFaint }]}>{m.name}</Text>
                <Text style={[styles.histCount, { color: m.count > 0 ? colors.accent : colors.inkFaint }]}>
                  {m.count}
                </Text>
              </View>
            ))}
          </View>

          {/* Burç Dağılımı */}
          {zodiacDistribution.length > 0 && (
            <View style={{ marginTop: space.xl }}>
              <Text style={[type.eyebrow, { color: colors.inkMuted }]}>{t('zodiacDistribution')}</Text>
              <View style={styles.zodiacGrid}>
                {zodiacDistribution.map((z) => (
                  <View key={z.name} style={[styles.zodiacItem, { backgroundColor: colors.bone }]}>
                    <Text style={[styles.zodiacSymbol, { color: colors.accent }]}>{z.symbol}</Text>
                    <Text style={[styles.zodiacName, { color: colors.ink }]}>{getZodiacName(z.name, language)}</Text>
                    <Text style={[styles.zodiacCount, { color: colors.inkMuted }]}>
                      {language === 'en' ? (z.count === 1 ? '1 person' : `${z.count} people`) : `${z.count} kişi`}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}
        </View>

        {/* 4. Ana Ekran Widget Rehberi & Canlı Önizleme */}
        <View style={[styles.section, { borderTopWidth: hairlineWidth, borderTopColor: colors.hairline }]}>
          <Text style={[type.eyebrow, { color: colors.inkMuted }]}>{t('widgetTitle')}</Text>

          {/* Mini Canlı Widget Önizleme Kartı */}
          <View style={[styles.widgetCard, { backgroundColor: colors.bone, borderColor: colors.hairline }]}>
            <View style={styles.widgetHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Feather name="calendar" size={14} color={colors.accent} />
                <Text style={[styles.widgetHeaderTitle, { color: colors.ink }]}>{t('widgetPreview')}</Text>
              </View>
              <Text style={[type.meta, { fontSize: 11, color: colors.inkMuted }]}>{t('widgetPreviewLabel')}</Text>
            </View>

            {upcomingForWidget.length === 0 ? (
              <View style={{ paddingVertical: space.md, alignItems: 'center' }}>
                <Text style={[type.meta, { color: colors.inkMuted }]}>
                  {language === 'en' ? 'No upcoming special days yet.' : 'Henüz yaklaşan bir özel gün yok.'}
                </Text>
              </View>
            ) : (
              upcomingForWidget.map((c, idx) => {
                const days = c.days_until_next_birthday ?? 0;
                const daysText = days === 0
                  ? (language === 'en' ? 'Today!' : 'Bugün!')
                  : `${days} ${language === 'en' ? (days === 1 ? 'day' : 'days') : 'gün'}`;
                const statusLabel = getGiftStatusLabel(c.gift_status, language);
                const isReady = c.gift_status === 'ready';

                return (
                  <View
                    key={c.id}
                    style={[
                      styles.widgetRow,
                      idx < upcomingForWidget.length - 1 && { borderBottomWidth: hairlineWidth, borderBottomColor: colors.hairline },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.widgetContactName, { color: colors.ink }]} numberOfLines={1}>
                        {c.name}
                      </Text>
                      <Text style={[type.meta, { fontSize: 11, color: colors.inkMuted }]}>
                        {c.upcoming_age ? `${c.upcoming_age} ${language === 'en' ? 'yo' : 'yaş'}  ·  ` : ''}{statusLabel}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.widgetBadge,
                        { backgroundColor: days === 0 ? colors.accent : isReady ? '#E0F2FE' : colors.canvas },
                      ]}
                    >
                      <Text
                        style={[
                          styles.widgetBadgeText,
                          { color: days === 0 ? '#FFF' : isReady ? '#0369A1' : colors.ink },
                        ]}
                      >
                        {daysText}
                      </Text>
                    </View>
                  </View>
                );
              })
            )}
          </View>

          {/* Widget Ekle Butonu */}
          <PressableScale
            inScrollView
            onPress={handleAddWidget}
            hapticProfile="medium"
            scaleTo={0.97}
            style={[styles.addWidgetBtn, { backgroundColor: colors.ink }]}
          >
            <Feather name="plus-circle" size={16} color={colors.canvas} />
            <Text style={[styles.addWidgetBtnText, { color: colors.canvas }]}>
              {t('addWidgetBtn')}
            </Text>
          </PressableScale>

          {/* Açıklama & Durum Bilgilendirmesi */}
          <View style={[styles.widgetInfoBox, { backgroundColor: colors.canvas, borderColor: colors.hairline }]}>
            <Feather name="info" size={16} color={colors.accent} style={{ marginTop: 2 }} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.widgetInfoTitle, { color: colors.ink }]}>
                {t('widgetGuideTitle')}
              </Text>
              <Text style={[type.meta, { color: colors.inkMuted, fontSize: 12, lineHeight: 18, marginTop: 4 }]}>
                {language === 'en'
                  ? 'Tap the button above to add the widget directly to your home screen. You can also press and hold on an empty area of your phone screen and add "OSIF" from the Widgets menu.'
                  : 'Yukarıdaki butona basarak widget\'ı doğrudan ana ekranınıza ekleyebilirsiniz. Ayrıca telefonunuzun ana ekranında boş bir alana basılı tutup "Widget\'lar" menüsünden "OSIF Hızlı Bakış"ı seçerek de ekleyebilirsiniz.'}
              </Text>
            </View>
          </View>
        </View>

        {/* Sürüm & 5-Dokunuş Geliştirici Kısayolu */}
        <View style={styles.versionFooter}>
          <PressableScale inScrollView onPress={handleDevTrigger} hitSlop={12} hapticProfile="none">
            <Text style={[styles.versionText, { color: colors.inkFaint }]}>
              OSIF v2.0.0{isDevMode ? '  ·  Dev Mode' : ''}
            </Text>
          </PressableScale>
        </View>

        <View style={{ height: space.xxl }} />
      </ScrollView>

      {/* JSON İçe Aktarma Modalı */}
      {importModalVisible && (
        <Modal visible={importModalVisible} animationType="slide" onRequestClose={() => setImportModalVisible(false)}>
          <SafeAreaView style={[styles.screen, { backgroundColor: colors.canvas }]}>
            <View style={[styles.content, { flex: 1 }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={[type.eyebrow, { color: colors.inkMuted }]}>
                  {language === 'en' ? 'Restore' : 'Geri Yükle'}
                </Text>
                <PressableScale onPress={() => setImportModalVisible(false)} hitSlop={12}>
                  <Feather name="x" size={22} color={colors.ink} />
                </PressableScale>
              </View>

              <Text style={[type.display, { marginVertical: space.md, color: colors.ink }]}>
                {language === 'en' ? 'JSON Backup' : 'JSON Yedeği'}
              </Text>
              <Text style={[type.meta, { color: colors.inkMuted }]}>
                {language === 'en'
                  ? 'Paste previously exported JSON text here to restore contacts.'
                  : 'Daha önce dışa aktardığınız JSON metnini buraya yapıştırarak kişileri geri yükleyebilirsiniz.'}
              </Text>

              <TextInput
                value={importJsonText}
                onChangeText={setImportJsonText}
                placeholder='{"version": "1.1.0", "contacts": [...] }'
                placeholderTextColor={colors.inkFaint}
                multiline
                autoCapitalize="none"
                style={[
                  styles.jsonTextInput,
                  {
                    color: colors.ink,
                    backgroundColor: colors.bone,
                    borderColor: colors.hairline,
                  },
                ]}
              />

              {importStatus && (
                <Text style={[type.body, { color: colors.accent, marginVertical: space.sm }]}>{importStatus}</Text>
              )}

              <PressableScale
                onPress={handleImport}
                style={[styles.importBtn, { backgroundColor: colors.ink }]}
              >
                <Text style={[styles.importBtnText, { color: colors.canvas }]}>
                  {language === 'en' ? 'Import & Merge' : 'İçe Aktar ve Birleştir'}
                </Text>
              </PressableScale>
            </View>
          </SafeAreaView>
        </Modal>
      )}

      {calendarModalVisible && (
        <CalendarImportModal
          visible={calendarModalVisible}
          onClose={() => setCalendarModalVisible(false)}
        />
      )}

      {catalogModalVisible && (
        <CulturalCatalogModal
          visible={catalogModalVisible}
          onClose={() => setCatalogModalVisible(false)}
        />
      )}
    </SafeAreaView>
  );
});

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: space.lg, paddingTop: space.xl },
  section: { marginTop: space.xl, paddingTop: space.lg },
  themeRow: { flexDirection: 'row', gap: space.md },
  themeCard: {
    flex: 1,
    padding: space.md,
    borderRadius: 8,
    borderWidth: 2,
    position: 'relative',
  },
  themeCardTitle: { fontFamily: fonts.serif, fontSize: 16, fontWeight: '600' },
  themeCardMeta: { fontFamily: fonts.sans, fontSize: 12, marginTop: 4 },
  activeDot: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: 16,
    borderBottomWidth: hairlineWidth,
  },
  actionTitle: { fontFamily: fonts.sans, fontSize: 15, fontWeight: '500' },
  histogram: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    height: 120,
    paddingTop: space.md,
  },
  histCol: { flex: 1, alignItems: 'center' },
  histTrack: { height: 70, width: 8, justifyContent: 'flex-end', borderRadius: 4, overflow: 'hidden' },
  histBar: { width: '100%', borderRadius: 4 },
  histLabel: { fontFamily: fonts.sans, fontSize: 10, marginTop: 6 },
  histCount: { fontFamily: fonts.sans, fontSize: 10, fontWeight: '600', marginTop: 2 },
  widgetCard: {
    marginTop: space.md,
    borderRadius: 8,
    borderWidth: hairlineWidth,
    padding: space.md,
  },
  widgetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: space.sm,
    paddingBottom: space.xs,
    borderBottomWidth: hairlineWidth,
    borderBottomColor: 'rgba(0,0,0,0.06)',
  },
  widgetHeaderTitle: { fontFamily: fonts.serif, fontSize: 14, fontWeight: '600' },
  widgetRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
  },
  widgetContactName: { fontFamily: fonts.serif, fontSize: 15, fontWeight: '600' },
  widgetBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  widgetBadgeText: { fontFamily: fonts.sans, fontSize: 11, fontWeight: '600' },
  addWidgetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: 14,
    borderRadius: 6,
    marginTop: space.md,
  },
  addWidgetBtnText: {
    fontFamily: fonts.sans,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.4,
    flexShrink: 1,
    textAlign: 'center',
  },
  widgetInfoBox: {
    flexDirection: 'row',
    gap: space.sm,
    padding: space.md,
    borderRadius: 6,
    borderWidth: hairlineWidth,
    marginTop: space.md,
  },
  widgetInfoTitle: { fontFamily: fonts.sans, fontSize: 13, fontWeight: '600' },
  versionFooter: {
    marginTop: space.xxl,
    alignItems: 'center',
    paddingVertical: space.md,
  },
  versionText: { fontFamily: fonts.sans, fontSize: 12, letterSpacing: 0.8 },
  jsonTextInput: {
    fontFamily: fonts.mono,
    fontSize: 12,
    borderWidth: hairlineWidth,
    borderRadius: 6,
    padding: space.md,
    height: 180,
    marginTop: space.md,
    textAlignVertical: 'top',
  },
  importBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 6,
    marginTop: space.lg,
  },
  importBtnText: { fontFamily: fonts.sans, fontSize: 13, fontWeight: '600', letterSpacing: 0.4 },
  zodiacGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
    marginTop: space.sm,
  },
  zodiacItem: {
    width: '31%',
    padding: space.sm,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zodiacSymbol: { fontSize: 14 },
  zodiacName: { fontFamily: fonts.sans, fontSize: 12 },
  zodiacCount: { fontFamily: fonts.sans, fontSize: 11 },
  notifHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space.sm,
  },
  enginePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
    borderWidth: hairlineWidth,
    flexShrink: 0,
  },
  enginePillText: {
    fontFamily: fonts.sans,
    fontSize: 11,
    fontWeight: '600',
  },
  diagCard: {
    marginTop: space.md,
    borderRadius: 8,
    borderWidth: hairlineWidth,
    paddingHorizontal: space.md,
  },
  diagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: hairlineWidth,
    gap: space.sm,
  },
  diagLabel: {
    fontFamily: fonts.sans,
    fontSize: 14,
    fontWeight: '500',
  },
  diagBadge: {
    fontFamily: fonts.sans,
    fontSize: 12,
    fontWeight: '700',
  },
  oemCard: {
    marginTop: space.md,
    padding: space.md,
    borderRadius: 8,
    borderWidth: 1,
  },
  oemTitle: {
    fontFamily: fonts.sans,
    fontSize: 13,
    fontWeight: '600',
  },
  oemBtnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
    marginTop: space.sm,
  },
  oemBtn: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: hairlineWidth,
  },
  oemBtnText: {
    fontFamily: fonts.sans,
    fontSize: 12,
    fontWeight: '600',
  },
});
