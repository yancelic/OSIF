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
import { SoftAura } from '../ui/SoftAura';
import { haptic } from '../ui/haptics';
import {
  fonts,
  getCardShadow,
  palette,
  radii,
  space,
  type,
} from '../ui/theme';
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
  const isDark = themeMode === 'dark';
  const cardShadow = useMemo(() => getCardShadow(colors, themeMode), [colors, themeMode]);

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
  const { monthDistribution, peakCount } = useMemo(() => {
    const counts = new Array(12).fill(0);
    contacts.forEach((c) => {
      if (c.birth_month >= 1 && c.birth_month <= 12) {
        counts[c.birth_month - 1] += 1;
      }
    });
    const peak = Math.max(...counts, 0);
    const max = Math.max(peak, 1);
    const monthLabels = language === 'en' ? MONTH_NAMES_EN : MONTH_NAMES_TR;
    return {
      peakCount: peak,
      monthDistribution: counts.map((count, index) => ({
        name: monthLabels[index],
        count,
        ratio: count / max,
      })),
    };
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

  const primaryBtnBg = isDark ? colors.mint : colors.accent;
  const primaryBtnFg = isDark ? colors.onMint : colors.onAccent;

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.canvas }]} edges={['top', 'left', 'right']}>
      <SoftAura />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: 112 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.eyebrowPill, { backgroundColor: colors.surfaceMint }]}>
          <Text style={[styles.eyebrowPillText, { color: isDark ? colors.mint : colors.ink }]}>
            {t('configurationEyebrow')}
          </Text>
        </View>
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
          <Text style={[type.eyebrow, { color: colors.ink }]}>{t('appearance')}</Text>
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
                  backgroundColor: '#F4FDFB',
                  borderColor: themeMode === 'light' ? colors.accent : 'rgba(74, 5, 28, 0.12)',
                },
                cardShadow,
              ]}
            >
              <View style={styles.swatchRow}>
                <View style={[styles.swatchDot, { backgroundColor: palette.frozenWater }]} />
                <View style={[styles.swatchDot, { backgroundColor: palette.blushPop }]} />
                <View style={[styles.swatchDot, { backgroundColor: palette.tropicalMint }]} />
                <View style={[styles.swatchDot, { backgroundColor: palette.darkRaspberry }]} />
              </View>
              <Text style={[styles.themeCardTitle, { color: '#4A051C' }]}>{t('themeWarmPaper')}</Text>
              <Text style={[styles.themeCardMeta, { color: '#7C4B60' }]}>{t('themeWarmPaperSub')}</Text>
              {themeMode === 'light' && (
                <View style={styles.activeCheckBadge}>
                  <Feather name="check" size={12} color={palette.nightBordeaux} />
                </View>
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
                  backgroundColor: '#26030F',
                  borderColor: themeMode === 'dark' ? colors.mint : 'rgba(250, 178, 234, 0.2)',
                },
                cardShadow,
              ]}
            >
              <View style={styles.swatchRow}>
                <View style={[styles.swatchDot, { backgroundColor: palette.nightBordeaux }]} />
                <View style={[styles.swatchDot, { backgroundColor: palette.darkRaspberry }]} />
                <View style={[styles.swatchDot, { backgroundColor: palette.blushPop }]} />
                <View style={[styles.swatchDot, { backgroundColor: palette.tropicalMint }]} />
              </View>
              <Text style={[styles.themeCardTitle, { color: '#F0FFFC' }]}>{t('themeMidnight')}</Text>
              <Text style={[styles.themeCardMeta, { color: '#E9B9DE' }]}>{t('themeMidnightSub')}</Text>
              {themeMode === 'dark' && (
                <View style={styles.activeCheckBadge}>
                  <Feather name="check" size={12} color={palette.nightBordeaux} />
                </View>
              )}
            </PressableScale>
          </View>
        </View>

        {/* 2. Dil Seçeneği */}
        <View style={styles.section}>
          <Text style={[type.eyebrow, { color: colors.ink }]}>{t('language')}</Text>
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
                  backgroundColor: colors.surface,
                  borderColor:
                    language === 'tr'
                      ? (isDark ? colors.mint : colors.accent)
                      : colors.hairline,
                },
                cardShadow,
              ]}
            >
              <Text style={[styles.themeCardTitle, { color: colors.ink }]}>{t('langTurkish')}</Text>
              <Text style={[styles.themeCardMeta, { color: colors.inkMuted }]}>{t('langTurkishSub')}</Text>
              {language === 'tr' && (
                <View style={styles.activeCheckBadge}>
                  <Feather name="check" size={12} color={palette.nightBordeaux} />
                </View>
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
                  backgroundColor: colors.surface,
                  borderColor:
                    language === 'en'
                      ? (isDark ? colors.mint : colors.accent)
                      : colors.hairline,
                },
                cardShadow,
              ]}
            >
              <Text style={[styles.themeCardTitle, { color: colors.ink }]}>{t('langEnglish')}</Text>
              <Text style={[styles.themeCardMeta, { color: colors.inkMuted }]}>{t('langEnglishSub')}</Text>
              {language === 'en' && (
                <View style={styles.activeCheckBadge}>
                  <Feather name="check" size={12} color={palette.nightBordeaux} />
                </View>
              )}
            </PressableScale>
          </View>
        </View>

        {/* 3. Bildirimler ve Alarm Güvenilirliği */}
        <View style={styles.section}>
          <View style={styles.notifHeaderRow}>
            <Text style={[type.eyebrow, { color: colors.ink, flex: 1, flexShrink: 1 }]}>
              {language === 'en' ? 'Notifications & Alarm Reliability' : 'Bildirimler ve Alarm Güvenilirliği'}
            </Text>
            <View style={[styles.enginePill, { backgroundColor: colors.surfaceBlush }]}>
              <Text style={[styles.enginePillText, { color: colors.accent }]}>
                {notificationDiagnostics.engineName === 'osif-native-alarm'
                  ? 'OSIF Native Alarm'
                  : notificationDiagnostics.engineName === 'expo-notifications'
                    ? 'Expo Notifications'
                    : (language === 'en' ? 'Simulation' : 'Simülasyon')}
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.groupCard,
              { backgroundColor: colors.surface, borderColor: colors.hairline },
              cardShadow,
            ]}
          >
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
              <View
                style={[
                  styles.diagBadgePill,
                  {
                    backgroundColor:
                      notificationDiagnostics.permissionStatus === 'granted'
                        ? colors.mint
                        : colors.surfaceBlush,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.diagBadgeText,
                    {
                      color:
                        notificationDiagnostics.permissionStatus === 'granted'
                          ? colors.onMint
                          : colors.accent,
                    },
                  ]}
                >
                  {notificationDiagnostics.permissionStatus === 'granted'
                    ? (language === 'en' ? 'OK' : 'Açık')
                    : (language === 'en' ? 'Fix' : 'Kapalı')}
                </Text>
              </View>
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
                  <View
                    style={[
                      styles.diagBadgePill,
                      {
                        backgroundColor: notificationDiagnostics.native.canScheduleExactAlarms
                          ? colors.mint
                          : colors.surfaceBlush,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.diagBadgeText,
                        {
                          color: notificationDiagnostics.native.canScheduleExactAlarms
                            ? colors.onMint
                            : colors.accent,
                        },
                      ]}
                    >
                      {notificationDiagnostics.native.canScheduleExactAlarms
                        ? (language === 'en' ? 'OK' : 'Açık')
                        : (language === 'en' ? 'Required' : 'Gerekli')}
                    </Text>
                  </View>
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
                  <View
                    style={[
                      styles.diagBadgePill,
                      {
                        backgroundColor: notificationDiagnostics.native.isIgnoringBatteryOptimizations
                          ? colors.mint
                          : colors.surfaceBlush,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.diagBadgeText,
                        {
                          color: notificationDiagnostics.native.isIgnoringBatteryOptimizations
                            ? colors.onMint
                            : colors.accent,
                        },
                      ]}
                    >
                      {notificationDiagnostics.native.isIgnoringBatteryOptimizations
                        ? (language === 'en' ? 'Free' : 'Serbest')
                        : (language === 'en' ? 'Restricted' : 'Kısıtlı')}
                    </Text>
                  </View>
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
              <View style={[styles.diagBadgePill, { backgroundColor: colors.surfaceSoft }]}>
                <Text style={[styles.diagBadgeText, { color: colors.ink }]}>
                  {notificationDiagnostics.native?.nativeAlarmCount ?? pendingNotifications.length}
                </Text>
              </View>
            </View>
          </View>

          {Platform.OS === 'android' &&
            (notificationDiagnostics.native?.isXiaomiFamily ||
              notificationDiagnostics.native?.isIgnoringBatteryOptimizations === false) && (
              <View
                style={[
                  styles.oemCard,
                  { backgroundColor: colors.surfaceBlush, borderColor: colors.blush },
                ]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Feather name="alert-triangle" size={16} color={colors.accent} />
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
                    style={[styles.oemBtn, { backgroundColor: colors.surface }]}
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
                      style={[styles.oemBtn, { backgroundColor: colors.surface }]}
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
            style={[
              styles.pillPrimaryBtn,
              { backgroundColor: primaryBtnBg, marginTop: space.md },
              cardShadow,
            ]}
          >
            <Feather name="bell" size={16} color={primaryBtnFg} />
            <Text style={[styles.pillPrimaryBtnText, { color: primaryBtnFg }]}>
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
              styles.resyncCard,
              { backgroundColor: colors.surface, borderColor: colors.hairline },
              cardShadow,
              pressed && { opacity: 0.65 },
            ]}
          >
            <View style={[styles.actionIconCircle, { backgroundColor: colors.surfaceMint }]}>
              <Feather name="refresh-cw" size={16} color={isDark ? colors.mint : colors.ink} />
            </View>
            <View style={{ flex: 1, paddingRight: space.sm }}>
              <Text style={[styles.actionTitle, { color: colors.ink }]}>
                {isSyncingAlarms
                  ? (language === 'en' ? 'Syncing alarms...' : 'Alarmlar senkronize ediliyor...')
                  : (language === 'en' ? 'Resync All Alarms' : 'Alarmları Yeniden Senkronize Et')}
              </Text>
              <Text style={[type.meta, { color: colors.inkMuted, fontSize: 12 }]}>
                {language === 'en'
                  ? 'Rebuilds all contact reminders on system AlarmManager'
                  : 'Tüm kişi hatırlatmalarını sistem AlarmManager üzerine yeniden yazar'}
              </Text>
            </View>
            <View style={[styles.chevronCircle, { backgroundColor: colors.surfaceSoft }]}>
              <Feather name="chevron-right" size={15} color={colors.inkMuted} />
            </View>
          </Pressable>

          {notificationDiagnostics.lastError ? (
            <Text style={[type.meta, { color: colors.accent, fontSize: 12, marginTop: space.sm }]}>
              {notificationDiagnostics.lastError}
            </Text>
          ) : null}
        </View>

        {/* 4. Veri Yedekleme & Geri Yükleme */}
        <View style={styles.section}>
          <Text style={[type.eyebrow, { color: colors.ink }]}>{t('dataManagement')}</Text>
          <Text style={[type.meta, { color: colors.inkMuted, marginTop: 4 }]}>
            {language === 'en'
              ? 'JSON backup and cross-device data transfer support.'
              : 'Cihazlar arası veri transferi ve güvenli yedekleme için JSON desteği.'}
          </Text>

          <View
            style={[
              styles.groupCard,
              { backgroundColor: colors.surface, borderColor: colors.hairline },
              cardShadow,
            ]}
          >
            <Pressable
              onPress={handleExport}
              unstable_pressDelay={50}
              style={({ pressed }) => [
                styles.actionRow,
                { borderBottomColor: colors.hairline },
                pressed && { opacity: 0.65 },
              ]}
            >
              <View style={[styles.actionIconCircle, { backgroundColor: colors.surfaceMint }]}>
                <Feather name="share" size={16} color={isDark ? colors.mint : colors.ink} />
              </View>
              <View style={{ flex: 1, paddingRight: space.sm }}>
                <Text style={[styles.actionTitle, { color: colors.ink }]}>{t('exportJson')}</Text>
                <Text style={[type.meta, { color: colors.inkMuted, fontSize: 12 }]}>
                  {language === 'en'
                    ? 'Share all contacts, tags and gift history'
                    : 'Tüm kişileri, etiketleri ve geçmişi paylaşın'}
                </Text>
              </View>
              <View style={[styles.chevronCircle, { backgroundColor: colors.surfaceSoft }]}>
                <Feather name="chevron-right" size={15} color={colors.inkMuted} />
              </View>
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
              <View style={[styles.actionIconCircle, { backgroundColor: colors.surfaceSoft }]}>
                <Feather name="download" size={16} color={colors.ink} />
              </View>
              <View style={{ flex: 1, paddingRight: space.sm }}>
                <Text style={[styles.actionTitle, { color: colors.ink }]}>{t('importJson')}</Text>
                <Text style={[type.meta, { color: colors.inkMuted, fontSize: 12 }]}>
                  {language === 'en'
                    ? 'Restore previously exported JSON backup'
                    : 'Daha önce alınan JSON yedeğini yükleyin'}
                </Text>
              </View>
              <View style={[styles.chevronCircle, { backgroundColor: colors.surfaceSoft }]}>
                <Feather name="chevron-right" size={15} color={colors.inkMuted} />
              </View>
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
              <View style={[styles.actionIconCircle, { backgroundColor: colors.surfaceMint }]}>
                <Feather name="calendar" size={16} color={isDark ? colors.mint : colors.ink} />
              </View>
              <View style={{ flex: 1, paddingRight: space.sm }}>
                <Text style={[styles.actionTitle, { color: colors.ink }]}>{t('importCalendar')}</Text>
                <Text style={[type.meta, { color: colors.inkMuted, fontSize: 12 }]}>
                  {t('importCalendarDesc')}
                </Text>
              </View>
              <View style={[styles.chevronCircle, { backgroundColor: colors.surfaceSoft }]}>
                <Feather name="chevron-right" size={15} color={colors.inkMuted} />
              </View>
            </Pressable>

            <Pressable
              onPress={() => {
                haptic('light');
                setCatalogModalVisible(true);
              }}
              unstable_pressDelay={50}
              style={({ pressed }) => [
                styles.actionRow,
                { borderBottomWidth: 0 },
                pressed && { opacity: 0.65 },
              ]}
            >
              <View style={[styles.actionIconCircle, { backgroundColor: colors.surfaceBlush }]}>
                <Feather name="gift" size={16} color={colors.accent} />
              </View>
              <View style={{ flex: 1, paddingRight: space.sm }}>
                <Text style={[styles.actionTitle, { color: colors.ink }]}>{t('culturalCatalog')}</Text>
                <Text style={[type.meta, { color: colors.inkMuted, fontSize: 12 }]}>
                  {t('culturalCatalogDesc')}
                </Text>
              </View>
              <View style={[styles.chevronCircle, { backgroundColor: colors.surfaceSoft }]}>
                <Feather name="chevron-right" size={15} color={colors.inkMuted} />
              </View>
            </Pressable>
          </View>
        </View>

        {/* 5. Yıllık Doğum Günü Dağılım Matrisi */}
        <View style={styles.section}>
          <Text style={[type.eyebrow, { color: colors.ink }]}>{t('distribution')}</Text>
          <Text style={[type.meta, { color: colors.inkMuted, marginTop: 4 }]}>
            {language === 'en' ? 'Density of registered contacts by month' : 'Aylara göre kayıtlı kişi yoğunluğu'}
          </Text>

          <View
            style={[
              styles.distCard,
              { backgroundColor: colors.surface, borderColor: colors.hairline },
              cardShadow,
            ]}
          >
            <View style={styles.histogram}>
              {monthDistribution.map((m) => {
                const isPeak = peakCount > 0 && m.count === peakCount;
                const barColor =
                  m.count === 0
                    ? 'transparent'
                    : isPeak
                      ? colors.mint
                      : colors.accent;

                return (
                  <View key={m.name} style={styles.histCol}>
                    <View style={[styles.histTrack, { backgroundColor: colors.surfaceSoft }]}>
                      <View
                        style={[
                          styles.histBar,
                          {
                            height: m.count > 0 ? `${Math.max(16, m.ratio * 100)}%` : '0%',
                            backgroundColor: barColor,
                          },
                        ]}
                      />
                    </View>
                    <Text style={[styles.histLabel, { color: colors.inkFaint }]}>{m.name}</Text>
                    <Text
                      style={[
                        styles.histCount,
                        {
                          color:
                            m.count === 0
                              ? colors.inkFaint
                              : isPeak
                                ? (isDark ? colors.mint : colors.ink)
                                : colors.accent,
                        },
                      ]}
                    >
                      {m.count}
                    </Text>
                  </View>
                );
              })}
            </View>

            {/* Burç Dağılımı */}
            {zodiacDistribution.length > 0 && (
              <View style={[styles.zodiacWrap, { borderTopColor: colors.hairline }]}>
                <Text style={[type.eyebrow, { color: colors.ink }]}>{t('zodiacDistribution')}</Text>
                <View style={styles.zodiacGrid}>
                  {zodiacDistribution.map((z) => (
                    <View key={z.name} style={[styles.zodiacItem, { backgroundColor: colors.surfaceSoft }]}>
                      <Text style={[styles.zodiacSymbol, { color: colors.accent }]}>{z.symbol}</Text>
                      <Text style={[styles.zodiacName, { color: colors.ink }]} numberOfLines={1}>
                        {getZodiacName(z.name, language)}
                      </Text>
                      <Text style={[styles.zodiacCount, { color: colors.inkMuted }]}>
                        {language === 'en' ? (z.count === 1 ? '1 person' : `${z.count} people`) : `${z.count} kişi`}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            )}
          </View>
        </View>

        {/* 6. Ana Ekran Widget Rehberi & Canlı Önizleme */}
        <View style={styles.section}>
          <Text style={[type.eyebrow, { color: colors.ink }]}>{t('widgetTitle')}</Text>

          {/* Mini Canlı Widget Önizleme Kartı */}
          <View
            style={[
              styles.widgetCard,
              {
                backgroundColor: isDark ? colors.surface : '#F4FDFB',
                borderColor: colors.hairline,
              },
              cardShadow,
            ]}
          >
            <View style={[styles.widgetHeader, { borderBottomColor: colors.hairline }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={[styles.widgetBrandPill, { backgroundColor: palette.darkRaspberry }]}>
                  <Text style={styles.widgetBrandPillText}>OSIF</Text>
                </View>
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
                const badgeBg =
                  days === 0 || isReady
                    ? colors.mint
                    : days <= 7
                      ? colors.surfaceBlush
                      : colors.surfaceMint;
                const badgeFg =
                  days === 0 || isReady
                    ? colors.onMint
                    : days <= 7
                      ? colors.accent
                      : (isDark ? colors.mint : colors.ink);

                return (
                  <View
                    key={c.id}
                    style={[
                      styles.widgetRow,
                      idx < upcomingForWidget.length - 1 && {
                        borderBottomWidth: 1,
                        borderBottomColor: colors.hairline,
                      },
                    ]}
                  >
                    <View style={{ flex: 1, paddingRight: space.sm }}>
                      <Text style={[styles.widgetContactName, { color: colors.ink }]} numberOfLines={1}>
                        {c.name}
                      </Text>
                      <Text style={[type.meta, { fontSize: 11, color: colors.inkMuted }]}>
                        {c.upcoming_age ? `${c.upcoming_age} ${language === 'en' ? 'yo' : 'yaş'}  ·  ` : ''}{statusLabel}
                      </Text>
                    </View>
                    <View style={[styles.widgetBadge, { backgroundColor: badgeBg }]}>
                      <Text style={[styles.widgetBadgeText, { color: badgeFg }]}>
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
            style={[
              styles.pillPrimaryBtn,
              { backgroundColor: primaryBtnBg, marginTop: space.md },
              cardShadow,
            ]}
          >
            <Feather name="plus-circle" size={16} color={primaryBtnFg} />
            <Text style={[styles.pillPrimaryBtnText, { color: primaryBtnFg }]}>
              {t('addWidgetBtn')}
            </Text>
          </PressableScale>

          {/* Açıklama & Durum Bilgilendirmesi */}
          <View
            style={[
              styles.widgetInfoBox,
              { backgroundColor: colors.surface, borderColor: colors.hairline },
              cardShadow,
            ]}
          >
            <View style={[styles.infoIconCircle, { backgroundColor: colors.surfaceBlush }]}>
              <Feather name="info" size={15} color={colors.accent} />
            </View>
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
            <View style={[styles.versionPill, { backgroundColor: colors.surfaceSoft }]}>
              <Text style={[styles.versionText, { color: colors.inkMuted }]}>
                OSIF v2.0.0{isDevMode ? '  ·  Dev Mode' : ''}
              </Text>
            </View>
          </PressableScale>
        </View>
      </ScrollView>

      {/* JSON İçe Aktarma Modalı */}
      {importModalVisible && (
        <Modal visible={importModalVisible} animationType="slide" onRequestClose={() => setImportModalVisible(false)}>
          <SafeAreaView style={[styles.screen, { backgroundColor: colors.canvas }]}>
            <SoftAura variant="modal" />
            <View style={[styles.content, { flex: 1 }]}>
              <View style={styles.modalHeaderRow}>
                <Text style={[type.eyebrow, { color: colors.accent }]}>
                  {language === 'en' ? 'Restore' : 'Geri Yükle'}
                </Text>
                <PressableScale
                  onPress={() => setImportModalVisible(false)}
                  hitSlop={10}
                  style={[styles.closeCircleBtn, { backgroundColor: colors.surfaceSoft }]}
                >
                  <Feather name="x" size={18} color={colors.ink} />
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
                    backgroundColor: colors.surface,
                    borderColor: colors.borderSoft,
                  },
                ]}
              />

              {importStatus && (
                <Text style={[type.body, { color: colors.accent, marginVertical: space.sm }]}>{importStatus}</Text>
              )}

              <PressableScale
                onPress={handleImport}
                style={[
                  styles.pillPrimaryBtn,
                  { backgroundColor: primaryBtnBg, marginTop: space.lg },
                  cardShadow,
                ]}
              >
                <Text style={[styles.pillPrimaryBtnText, { color: primaryBtnFg }]}>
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
  content: { paddingHorizontal: space.lg, paddingTop: space.md },
  eyebrowPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  eyebrowPillText: {
    fontFamily: fonts.sansSemi,
    fontSize: 12,
  },
  section: { marginTop: space.lg + 4 },
  themeRow: { flexDirection: 'row', gap: space.md },
  themeCard: {
    flex: 1,
    padding: space.md,
    borderRadius: radii.lg,
    borderWidth: 2,
    position: 'relative',
  },
  swatchRow: {
    flexDirection: 'row',
    gap: 5,
    marginBottom: 10,
  },
  swatchDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
  },
  themeCardTitle: { fontFamily: fonts.display, fontSize: 16 },
  themeCardMeta: { fontFamily: fonts.sansMedium, fontSize: 12, marginTop: 3 },
  activeCheckBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: palette.tropicalMint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupCard: {
    marginTop: space.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    paddingHorizontal: space.md,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  actionIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionTitle: { fontFamily: fonts.sansSemi, fontSize: 14 },
  chevronCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resyncCard: {
    marginTop: space.sm + 2,
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  distCard: {
    marginTop: space.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: space.md,
  },
  histogram: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    height: 124,
    paddingTop: space.sm,
  },
  histCol: { flex: 1, alignItems: 'center' },
  histTrack: {
    height: 72,
    width: 12,
    justifyContent: 'flex-end',
    borderRadius: radii.pill,
    overflow: 'hidden',
  },
  histBar: { width: '100%', borderRadius: radii.pill },
  histLabel: { fontFamily: fonts.sansMedium, fontSize: 10, marginTop: 6 },
  histCount: { fontFamily: fonts.sansBold, fontSize: 10, marginTop: 2 },
  zodiacWrap: {
    marginTop: space.lg,
    paddingTop: space.md,
    borderTopWidth: 1,
  },
  zodiacGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
    marginTop: space.sm + 2,
  },
  zodiacItem: {
    width: '31%',
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zodiacSymbol: { fontSize: 15 },
  zodiacName: { fontFamily: fonts.sansSemi, fontSize: 12, marginTop: 2 },
  zodiacCount: { fontFamily: fonts.sansMedium, fontSize: 11 },
  widgetCard: {
    marginTop: space.md,
    borderRadius: radii.xl,
    borderWidth: 1,
    padding: space.md,
  },
  widgetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: space.sm,
    paddingBottom: space.sm,
    borderBottomWidth: 1,
  },
  widgetBrandPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  widgetBrandPillText: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    color: '#FFFFFF',
  },
  widgetHeaderTitle: { fontFamily: fonts.display, fontSize: 14 },
  widgetRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
  },
  widgetContactName: { fontFamily: fonts.display, fontSize: 15 },
  widgetBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  widgetBadgeText: { fontFamily: fonts.sansBold, fontSize: 11 },
  pillPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: 15,
    borderRadius: radii.pill,
  },
  pillPrimaryBtnText: {
    fontFamily: fonts.sansSemi,
    fontSize: 14,
    flexShrink: 1,
    textAlign: 'center',
  },
  widgetInfoBox: {
    flexDirection: 'row',
    gap: 12,
    padding: space.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    marginTop: space.md,
  },
  infoIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  widgetInfoTitle: { fontFamily: fonts.sansSemi, fontSize: 13 },
  versionFooter: {
    marginTop: space.xl,
    alignItems: 'center',
    paddingVertical: space.sm,
  },
  versionPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  versionText: { fontFamily: fonts.sansMedium, fontSize: 12 },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  closeCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  jsonTextInput: {
    fontFamily: fonts.mono,
    fontSize: 12,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: space.md,
    height: 180,
    marginTop: space.md,
    textAlignVertical: 'top',
  },
  notifHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space.sm,
  },
  enginePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    flexShrink: 0,
  },
  enginePillText: {
    fontFamily: fonts.sansSemi,
    fontSize: 11,
  },
  diagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    borderBottomWidth: 1,
    gap: space.sm,
  },
  diagLabel: {
    fontFamily: fonts.sansSemi,
    fontSize: 14,
  },
  diagBadgePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  diagBadgeText: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
  },
  oemCard: {
    marginTop: space.md,
    padding: space.md,
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  oemTitle: {
    fontFamily: fonts.sansSemi,
    fontSize: 13,
  },
  oemBtnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
    marginTop: space.sm + 2,
  },
  oemBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.pill,
  },
  oemBtnText: {
    fontFamily: fonts.sansSemi,
    fontSize: 12,
  },
});
