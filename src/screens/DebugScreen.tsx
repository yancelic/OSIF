import React, { useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { PressableScale } from '../ui/PressableScale';
import { formatDateInput } from '../ui/labels';
import { fonts, getThemeColors, hairlineWidth, space, type } from '../ui/theme';
import {
  openBatteryOptimizationSettingsAsync,
  openExactAlarmSettingsAsync,
  openXiaomiAutostartSettingsAsync,
} from '../services/safeNotifications';

export const DebugScreen: React.FC = () => {
  const {
    currentSystemDate,
    isMockActive,
    setMockDate,
    resetMockDate,
    shiftDate,
    contacts,
    resetDatabase,
    seedDatabase,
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
    dbError,
    themeMode,
    language,
  } = useApp();

  const colors = getThemeColors(themeMode);
  const [dateInput, setDateInput] = useState(currentSystemDate);
  const [showPayloads, setShowPayloads] = useState(false);

  const applyDate = () => {
    if (dateInput.trim()) setMockDate(dateInput.trim());
  };

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.canvas }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={[type.eyebrow, { color: colors.inkMuted }]}>
          {language === 'en' ? 'Developer' : 'Geliştirici'}
        </Text>
        <Text style={[type.display, { marginTop: space.sm, color: colors.ink }]}>
          {language === 'en' ? 'Test\nCenter' : 'Test\nmerkezi'}
        </Text>
        {dbError ? <Text style={[type.meta, { color: colors.accent, marginTop: space.sm }]}>{dbError}</Text> : null}

        {/* 1. Zaman yolculuğu */}
        <Section title={language === 'en' ? 'Time Travel' : 'Zaman yolculuğu'} colors={colors}>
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
            style={[styles.input, { color: colors.ink, borderBottomColor: colors.ink }]}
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
            onPress={() => {
              resetMockDate();
            }}
            colors={colors}
          />
        </Section>

        {/* 2. Bildirim testi & Teşhis */}
        <Section title={language === 'en' ? 'Notification Test & Diagnostics' : 'Bildirim testi ve teşhis'} colors={colors}>
          <View style={[styles.diagBox, { backgroundColor: colors.bone, borderColor: colors.hairline }]}>
            <Text style={[type.meta, { color: colors.ink, fontSize: 12, fontWeight: '600' }]}>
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

          <Action
            label={language === 'en' ? 'Schedule 15s REAL OS alarm (Kill Test)' : '15 sn Gerçek Alarm Testi (Kill Testi)'}
            onPress={() => {
              runRealAlarmTest(15);
            }}
            colors={colors}
          />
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
            onPress={() => triggerTestNotifications(2)}
            colors={colors}
          />
          <Text style={[type.meta, { marginTop: space.md, color: colors.inkMuted }]}>
            {lastTriggeredAlert || (language === 'en' ? 'No test triggered yet.' : 'Henüz bir test tetiklenmedi.')}
          </Text>
        </Section>

        {/* 3. Veritabanı */}
        <Section title={language === 'en' ? 'Database (SQLite)' : 'Veritabanı (SQLite)'} colors={colors}>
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
            onPress={() => resetDatabase()}
            colors={colors}
          />
        </Section>

        {/* 4. Kuyruk */}
        <Section title={language === 'en' ? 'Notification Queue' : 'Bildirim kuyruğu'} colors={colors}>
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
              onPress={() => setShowPayloads(!showPayloads)}
              colors={colors}
            />
          )}

          {pendingNotifications.length === 0 ? (
            <Text style={[styles.empty, { color: colors.inkFaint }]}>
              {language === 'en' ? 'No scheduled notifications.' : 'Planlanmış bildirim yok.'}
            </Text>
          ) : (
            pendingNotifications.map((item) => {
              const isPending = item.status === 'pending';
              const dateObj = new Date(item.scheduledTime);
              const timeDisplay = isNaN(dateObj.getTime())
                ? item.scheduledTime
                : dateObj.toLocaleString(language === 'en' ? 'en-US' : 'tr-TR', {
                    day: '2-digit',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  });

              return (
                <View key={item.id} style={[styles.notif, { borderBottomColor: colors.hairline }]}>
                  <Text style={[styles.notifTitle, { color: colors.ink }]}>{item.title}</Text>
                  <View style={styles.notifBadgeRow}>
                    <View
                      style={[
                        styles.badge,
                        { backgroundColor: isPending ? colors.bone : '#E0E7FF' },
                      ]}
                    >
                      <Text style={[type.meta, { fontSize: 11, color: colors.ink }]}>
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
                    <PressableScale
                      onPress={() => cancelNotification(item.id)}
                      style={styles.cancelBtn}
                      hitSlop={8}
                    >
                      <Feather name="trash-2" size={12} color={colors.accent} />
                      <Text style={[styles.cancelBtnText, { color: colors.accent }]}>
                        {language === 'en' ? 'Cancel' : 'İptal Et'}
                      </Text>
                    </PressableScale>
                  )}
                </View>
              );
            })
          )}
        </Section>
        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
};

const Section: React.FC<{ title: string; children: React.ReactNode; colors: any }> = ({ title, children, colors }) => (
  <View style={[styles.section, { borderTopColor: colors.hairline }]}>
    <Text style={[type.eyebrow, { color: colors.inkMuted }]}>{title}</Text>
    <View style={{ marginTop: space.sm }}>{children}</View>
  </View>
);

const Action: React.FC<{ label: string; onPress: () => void; danger?: boolean; colors: any }> = ({
  label,
  onPress,
  danger,
  colors,
}) => (
  <PressableScale
    onPress={onPress}
    hitSlop={8}
    hapticProfile="light"
    style={[styles.action, { borderBottomColor: colors.hairline }]}
  >
    <Text style={[styles.actionLabel, { color: danger ? colors.accent : colors.ink }]}>{label}</Text>
    <Feather name="chevron-right" size={16} color={colors.inkFaint} />
  </PressableScale>
);

const Inline: React.FC<{ label: string; onPress: () => void; colors: any }> = ({ label, onPress, colors }) => (
  <PressableScale
    onPress={onPress}
    hitSlop={8}
    hapticProfile="light"
    style={[styles.inline, { backgroundColor: colors.bone }]}
  >
    <Text style={[styles.inlineText, { color: colors.ink }]}>{label}</Text>
  </PressableScale>
);

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: space.lg, paddingTop: space.xl },
  section: { marginTop: space.xl, paddingTop: space.lg, borderTopWidth: hairlineWidth },
  value: { fontFamily: fonts.serif, fontSize: 32, lineHeight: 36, marginTop: space.xs },
  input: {
    fontFamily: fonts.serif,
    fontSize: 20,
    lineHeight: 28,
    paddingVertical: space.sm,
    borderBottomWidth: 1,
    marginTop: space.md,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    borderBottomWidth: hairlineWidth,
  },
  actionLabel: { fontFamily: fonts.sans, fontSize: 14 },
  chipRow: { flexDirection: 'row', gap: space.sm, marginVertical: space.sm },
  inline: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 4 },
  inlineText: { fontFamily: fonts.sans, fontSize: 12, letterSpacing: 0.3 },
  notif: { paddingVertical: space.md, borderBottomWidth: hairlineWidth },
  notifTitle: { fontFamily: fonts.serif, fontSize: 16, fontWeight: '600' },
  notifBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: 4 },
  badge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 3 },
  payloadText: { fontFamily: fonts.mono, fontSize: 11, marginTop: space.xs },
  cancelBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6, alignSelf: 'flex-start' },
  cancelBtnText: { fontFamily: fonts.sans, fontSize: 11, fontWeight: '600' },
  empty: { ...type.meta, marginTop: space.sm },
  diagBox: {
    padding: space.sm,
    borderRadius: 6,
    borderWidth: hairlineWidth,
    marginBottom: space.sm,
  },
});
