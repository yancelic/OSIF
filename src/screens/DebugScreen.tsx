import React, { useMemo, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import {
  useContacts,
  useNavigationActions,
  useNotifications,
  usePreferences,
} from '../context/AppContext';
import { PressableScale } from '../ui/PressableScale';
import { SoftAura } from '../ui/SoftAura';
import { haptic } from '../ui/haptics';
import { formatDateInput, formatShortDateTime } from '../ui/labels';
import {
  ThemeColors,
  fonts,
  getCardShadow,
  radii,
  space,
  type,
} from '../ui/theme';
import {
  openBatteryOptimizationSettingsAsync,
  openExactAlarmSettingsAsync,
  openXiaomiAutostartSettingsAsync,
} from '../services/safeNotifications';

const INITIAL_QUEUE_CAP = 15;

export const DebugScreen: React.FC = React.memo(() => {
  const {
    currentSystemDate,
    isMockActive,
    setMockDate,
    resetMockDate,
    shiftDate,
    contacts,
    resetDatabase,
    seedDatabase,
    dbError,
  } = useContacts();
  const {
    triggerTestNotifications,
    pendingNotifications,
    refreshPendingNotifications,
    notificationDiagnostics,
    runRealAlarmTest,
    resyncAllNotifications,
    refreshNotificationDiagnostics,
    cancelNotification,
    clearAllNotifications,
    lastTriggeredAlert,
  } = useNotifications();
  const { colors, themeMode, language, toggleDevMode, t } = usePreferences();
  const { navigateTo } = useNavigationActions();
  const isDark = themeMode === 'dark';
  const cardShadow = useMemo(() => getCardShadow(colors, themeMode), [colors, themeMode]);

  const [dateInput, setDateInput] = useState(currentSystemDate);
  const [showPayloads, setShowPayloads] = useState(false);
  const [showAllNotifications, setShowAllNotifications] = useState(false);
  const [isTestingAlarm, setIsTestingAlarm] = useState(false);

  const visibleNotifications = useMemo(
    () =>
      showAllNotifications
        ? pendingNotifications
        : pendingNotifications.slice(0, INITIAL_QUEUE_CAP),
    [pendingNotifications, showAllNotifications]
  );

  const applyDate = () => {
    if (dateInput.trim()) setMockDate(dateInput.trim());
  };

  const handleHideDevMode = async () => {
    haptic('light');
    navigateTo('settings');
    await toggleDevMode();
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

  const primaryBtnBg = isDark ? colors.mint : colors.accent;
  const primaryBtnFg = isDark ? colors.onMint : colors.onAccent;

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.canvas }]} edges={['top', 'left', 'right']}>
      <SoftAura />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: 112 }]}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
      >
        <View style={styles.topRow}>
          <View style={[styles.eyebrowPill, { backgroundColor: colors.surfaceBlush }]}>
            <Text style={[styles.eyebrowPillText, { color: colors.accent }]}>
              {language === 'en' ? 'Developer' : 'Geliştirici'}
            </Text>
          </View>
          <PressableScale
            inScrollView
            onPress={handleHideDevMode}
            hapticProfile="none"
            style={[styles.hideDevPill, { backgroundColor: colors.surfaceSoft }]}
          >
            <Feather name="eye-off" size={13} color={colors.inkMuted} />
            <Text style={[styles.hideDevPillText, { color: colors.inkMuted }]}>
              {t('hideDevMode')}
            </Text>
          </PressableScale>
        </View>
        <Text style={[type.display, { marginTop: space.sm, color: colors.ink }]}>
          {language === 'en' ? 'Test\nCenter' : 'Test\nmerkezi'}
        </Text>
        {dbError ? <Text style={[type.meta, { color: colors.accent, marginTop: space.sm }]}>{dbError}</Text> : null}

        {/* 1. Zaman yolculuğu */}
        <Section
          title={language === 'en' ? 'Time Travel' : 'Zaman yolculuğu'}
          colors={colors}
          cardShadow={cardShadow}
        >
          <Text style={[styles.value, { color: colors.ink }]}>{currentSystemDate}</Text>
          <Text style={[type.meta, { color: colors.inkMuted }]}>
            {isMockActive
              ? (language === 'en' ? 'Simulated date active' : 'Simüle edilen tarih aktif')
              : (language === 'en' ? 'Real date' : 'Gerçek tarih')}
          </Text>

          <TextInput
            value={dateInput}
            onChangeText={(text) =>
              setDateInput(formatDateInput(text, { order: 'YMD', separator: '-', label: '', placeholder: '2026-11-15' }))
            }
            placeholder="2026-11-15"
            placeholderTextColor={colors.inkFaint}
            selectionColor={colors.accent}
            keyboardType="numeric"
            maxLength={10}
            style={[
              styles.input,
              {
                backgroundColor: colors.surfaceSoft,
                color: colors.ink,
                borderColor: colors.borderSoft,
              },
            ]}
          />
          <Action label={language === 'en' ? 'Apply date' : 'Bu tarihi uygula'} onPress={applyDate} colors={colors} />
          <Action
            label={language === 'en' ? 'Jump to 15 Nov 2026' : "15 Kasım 2026'ya git"}
            onPress={() => {
              setDateInput('2026-11-15');
              setMockDate('2026-11-15');
            }}
            colors={colors}
          />
          <View style={styles.chipRow}>
            <Inline label="+1 d" onPress={() => shiftDate(1)} colors={colors} />
            <Inline label="+7 d" onPress={() => shiftDate(7)} colors={colors} />
            <Inline label="+30 d" onPress={() => shiftDate(30)} colors={colors} />
          </View>
          <Action
            label={language === 'en' ? 'Return to real today' : 'Gerçek bugüne dön'}
            isLast
            onPress={() => {
              resetMockDate();
            }}
            colors={colors}
          />
        </Section>

        {/* 2. Bildirim testi & Teşhis */}
        <Section
          title={language === 'en' ? 'Notification Test & Diagnostics' : 'Bildirim testi ve teşhis'}
          colors={colors}
          cardShadow={cardShadow}
        >
          <View style={[styles.diagBox, { backgroundColor: colors.surfaceSoft }]}>
            <Text style={[type.meta, { color: colors.ink, fontSize: 12, fontFamily: fonts.sansSemi }]}>
              Engine: {notificationDiagnostics.engineName}
              {notificationDiagnostics.native
                ? ` · ${notificationDiagnostics.native.manufacturer} ${notificationDiagnostics.native.model} (API ${notificationDiagnostics.native.sdkInt})`
                : ''}
            </Text>
            <Text style={[type.meta, { color: colors.inkMuted, fontSize: 11, marginTop: 4 }]}>
              {language === 'en' ? 'Permission' : 'İzin'}: {notificationDiagnostics.permissionStatus}
              {notificationDiagnostics.native
                ? ` · ExactAlarm: ${notificationDiagnostics.native.canScheduleExactAlarms ? 'OK' : 'NO'} · BatteryFree: ${notificationDiagnostics.native.isIgnoringBatteryOptimizations ? 'OK' : 'NO'} · NativeAlarms: ${notificationDiagnostics.native.nativeAlarmCount}`
                : ''}
            </Text>
            {notificationDiagnostics.lastError ? (
              <Text style={[type.meta, { color: colors.accent, fontSize: 11, marginTop: 4 }]}>
                LastError: {notificationDiagnostics.lastError}
              </Text>
            ) : null}
          </View>

          <PressableScale
            inScrollView
            onPress={handleRealAlarmTest}
            disabled={isTestingAlarm}
            style={[
              styles.pillPrimaryBtn,
              { backgroundColor: primaryBtnBg, marginBottom: space.xs },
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
          <Action
            label={language === 'en' ? 'Resync all birthday alarms' : 'Tüm alarmları yeniden senkronize et'}
            onPress={() => {
              resyncAllNotifications();
            }}
            colors={colors}
          />
          {Platform.OS === 'android' && notificationDiagnostics.native && (
            <View style={styles.chipRow}>
              <Inline
                label={language === 'en' ? 'Battery' : 'Pil Ayarı'}
                onPress={() => {
                  openBatteryOptimizationSettingsAsync().then(() =>
                    setTimeout(() => refreshNotificationDiagnostics(), 600)
                  );
                }}
                colors={colors}
              />
              <Inline
                label={language === 'en' ? 'Exact Alarm' : 'Tam Alarm'}
                onPress={() => {
                  openExactAlarmSettingsAsync().then(() =>
                    setTimeout(() => refreshNotificationDiagnostics(), 600)
                  );
                }}
                colors={colors}
              />
              {notificationDiagnostics.native.isXiaomiFamily && (
                <Inline
                  label="MIUI Autostart"
                  onPress={() => {
                    openXiaomiAutostartSettingsAsync();
                  }}
                  colors={colors}
                />
              )}
            </View>
          )}
          <Action
            label={language === 'en' ? 'Schedule all in 5s' : 'Tümünü 5 saniye sonraya kur'}
            onPress={() => triggerTestNotifications(5)}
            colors={colors}
          />
          <Action
            label={language === 'en' ? 'Schedule all in 2s' : 'Tümünü 2 saniye sonraya kur'}
            isLast
            onPress={() => triggerTestNotifications(2)}
            colors={colors}
          />
          <Text style={[type.meta, { marginTop: space.md, color: colors.inkMuted }]}>
            {lastTriggeredAlert || (language === 'en' ? 'No test triggered yet.' : 'Henüz bir test tetiklenmedi.')}
          </Text>
        </Section>

        {/* 3. Veritabanı */}
        <Section
          title={language === 'en' ? 'Database (SQLite)' : 'Veritabanı (SQLite)'}
          colors={colors}
          cardShadow={cardShadow}
        >
          <Text style={[styles.value, { color: colors.ink }]}>{contacts.length}</Text>
          <Text style={[type.meta, { color: colors.inkMuted }]}>
            {language === 'en' ? 'contacts registered' : 'kayıtlı kişi'}
          </Text>
          <Action
            label={language === 'en' ? 'Load sample data' : 'Örnek veriyi yükle'}
            onPress={() => seedDatabase()}
            colors={colors}
          />
          <Action
            label={language === 'en' ? 'Delete all data' : 'Tüm verileri sil'}
            danger
            isLast
            onPress={() => resetDatabase()}
            colors={colors}
          />
        </Section>

        {/* 4. Kuyruk */}
        <Section
          title={language === 'en' ? 'Notification Queue' : 'Bildirim kuyruğu'}
          colors={colors}
          cardShadow={cardShadow}
        >
          <Text style={[styles.value, { color: colors.ink }]}>{pendingNotifications.length}</Text>
          <Text style={[type.meta, { color: colors.inkMuted }]}>
            {language === 'en' ? 'in queue' : 'kuyrukta'}
          </Text>
          <Action
            label={language === 'en' ? 'Refresh list' : 'Listeyi yenile'}
            onPress={() => refreshPendingNotifications()}
            colors={colors}
          />
          <Action
            label={language === 'en' ? 'Cancel all pending' : 'Bekleyenlerin hepsini iptal et'}
            danger
            isLast={pendingNotifications.length === 0}
            onPress={() => clearAllNotifications()}
            colors={colors}
          />

          {pendingNotifications.length > 0 && (
            <Action
              label={
                showPayloads
                  ? (language === 'en' ? 'Hide technical JSON' : 'Teknik JSON verilerini gizle')
                  : (language === 'en' ? 'Show technical JSON' : 'Teknik JSON verilerini göster')
              }
              isLast
              onPress={() => setShowPayloads(!showPayloads)}
              colors={colors}
            />
          )}

          {pendingNotifications.length === 0 ? (
            <Text style={[styles.empty, { color: colors.inkFaint }]}>
              {language === 'en' ? 'No scheduled notifications.' : 'Planlanmış bildirim yok.'}
            </Text>
          ) : (
            <>
              {visibleNotifications.map((item, idx) => {
                const isPending = item.status === 'pending';
                const timeDisplay = formatShortDateTime(item.scheduledTime, language, true);

                return (
                  <View
                    key={item.id}
                    style={[
                      styles.notif,
                      idx < visibleNotifications.length - 1 && {
                        borderBottomWidth: 1,
                        borderBottomColor: colors.hairline,
                      },
                    ]}
                  >
                    <Text style={[styles.notifTitle, { color: colors.ink }]}>{item.title}</Text>
                    <View style={styles.notifBadgeRow}>
                      <View
                        style={[
                          styles.badge,
                          { backgroundColor: isPending ? colors.surfaceSoft : colors.surfaceMint },
                        ]}
                      >
                        <Text
                          style={[
                            styles.badgeText,
                            {
                              color: isPending
                                ? colors.ink
                                : (isDark ? colors.mint : colors.ink),
                            },
                          ]}
                        >
                          {isPending
                            ? (language === 'en' ? 'Pending' : 'Bekliyor')
                            : (language === 'en' ? 'Triggered' : 'Tetiklendi')}
                        </Text>
                      </View>
                      <Text style={[type.meta, { fontSize: 11, color: colors.inkMuted }]}>{timeDisplay}</Text>
                    </View>
                    <Text style={[type.body, { fontSize: 13, color: colors.inkMuted, marginTop: 4 }]}>{item.body}</Text>
                    {showPayloads && item.payload ? (
                      <Text style={[styles.payloadText, { color: colors.inkFaint }]}>
                        {JSON.stringify(item.payload, null, 2)}
                      </Text>
                    ) : null}
                    {isPending && (
                      <Pressable
                        onPress={() => {
                          haptic('light');
                          cancelNotification(item.id);
                        }}
                        unstable_pressDelay={50}
                        hitSlop={8}
                        style={({ pressed }) => [
                          styles.cancelBtn,
                          { backgroundColor: colors.surfaceBlush },
                          pressed && { opacity: 0.65 },
                        ]}
                      >
                        <Feather name="trash-2" size={12} color={colors.accent} />
                        <Text style={[styles.cancelBtnText, { color: colors.accent }]}>
                          {language === 'en' ? 'Cancel' : 'İptal Et'}
                        </Text>
                      </Pressable>
                    )}
                  </View>
                );
              })}

              {pendingNotifications.length > INITIAL_QUEUE_CAP && (
                <Pressable
                  onPress={() => {
                    haptic('light');
                    setShowAllNotifications((prev) => !prev);
                  }}
                  unstable_pressDelay={50}
                  style={({ pressed }) => [
                    styles.expandBtn,
                    { backgroundColor: colors.surfaceSoft },
                    pressed && { opacity: 0.65 },
                  ]}
                >
                  <Text style={[styles.expandBtnText, { color: colors.ink }]}>
                    {showAllNotifications
                      ? (language === 'en' ? 'Show fewer' : 'Daha az göster')
                      : (language === 'en'
                          ? `Show all (${pendingNotifications.length})`
                          : `Tümünü göster (${pendingNotifications.length})`)}
                  </Text>
                </Pressable>
              )}
            </>
          )}
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
});

const Section: React.FC<{
  title: string;
  children: React.ReactNode;
  colors: ThemeColors;
  cardShadow: ReturnType<typeof getCardShadow>;
}> = ({ title, children, colors, cardShadow }) => (
  <View
    style={[
      styles.sectionCard,
      { backgroundColor: colors.surface, borderColor: colors.hairline },
      cardShadow,
    ]}
  >
    <Text style={[type.eyebrow, { color: colors.ink }]}>{title}</Text>
    <View style={{ marginTop: space.sm }}>{children}</View>
  </View>
);

const Action: React.FC<{
  label: string;
  onPress: () => void;
  danger?: boolean;
  isLast?: boolean;
  colors: ThemeColors;
}> = ({ label, onPress, danger, isLast, colors }) => (
  <Pressable
    onPress={() => {
      haptic('light');
      onPress();
    }}
    unstable_pressDelay={50}
    hitSlop={8}
    style={({ pressed }) => [
      styles.action,
      !isLast && { borderBottomWidth: 1, borderBottomColor: colors.hairline },
      pressed && { opacity: 0.65 },
    ]}
  >
    <Text style={[styles.actionLabel, { color: danger ? colors.accent : colors.ink }]}>{label}</Text>
    <Feather name="chevron-right" size={16} color={colors.inkFaint} />
  </Pressable>
);

const Inline: React.FC<{ label: string; onPress: () => void; colors: ThemeColors }> = ({
  label,
  onPress,
  colors,
}) => (
  <PressableScale
    inScrollView
    onPress={onPress}
    hitSlop={8}
    hapticProfile="light"
    style={[styles.inline, { backgroundColor: colors.surfaceBlush }]}
  >
    <Text style={[styles.inlineText, { color: colors.accent }]}>{label}</Text>
  </PressableScale>
);

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: space.lg, paddingTop: space.md },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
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
  hideDevPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  hideDevPillText: {
    fontFamily: fonts.sansSemi,
    fontSize: 12,
  },
  pillPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: 14,
    borderRadius: radii.pill,
  },
  pillPrimaryBtnText: {
    fontFamily: fonts.sansSemi,
    fontSize: 14,
    flexShrink: 1,
    textAlign: 'center',
  },
  sectionCard: {
    marginTop: space.md + 2,
    padding: 18,
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  value: { fontFamily: fonts.displayBold, fontSize: 30, lineHeight: 34, marginTop: space.xs },
  input: {
    fontFamily: fonts.display,
    fontSize: 18,
    lineHeight: 24,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: radii.md,
    borderWidth: 1,
    marginTop: space.md,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
  },
  actionLabel: { fontFamily: fonts.sansMedium, fontSize: 14, flex: 1, paddingRight: space.sm },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginVertical: space.sm },
  inline: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radii.pill },
  inlineText: { fontFamily: fonts.sansSemi, fontSize: 12 },
  notif: { paddingVertical: space.md },
  notifTitle: { fontFamily: fonts.display, fontSize: 16 },
  notifBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: 4 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radii.pill },
  badgeText: { fontFamily: fonts.sansSemi, fontSize: 11 },
  payloadText: { fontFamily: fonts.mono, fontSize: 11, marginTop: space.xs },
  cancelBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 8,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  cancelBtnText: { fontFamily: fonts.sansSemi, fontSize: 11 },
  expandBtn: {
    marginTop: space.md,
    paddingVertical: 12,
    paddingHorizontal: space.md,
    borderRadius: radii.pill,
    alignItems: 'center',
  },
  expandBtnText: { fontFamily: fonts.sansSemi, fontSize: 13 },
  empty: { ...type.meta, marginTop: space.sm },
  diagBox: {
    padding: space.sm + 4,
    borderRadius: radii.md,
    marginBottom: space.sm,
  },
});
