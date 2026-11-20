import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useContacts, usePreferences } from '../context/AppContext';
import { PriorityTier, ThemeMode } from '../types';
import {
  ImportedBirthdayCandidate,
  formatDiagnosticText,
  getConsolidatedBirthdayCandidates,
  getLastDiagnosticReport,
  requestImportPermissions,
} from '../services/calendarImportService';
import { PressableScale } from './PressableScale';
import { SoftAura } from './SoftAura';
import { haptic } from './haptics';
import {
  ThemeColors,
  fonts,
  getCardShadow,
  palette,
  radii,
  space,
  type,
} from './theme';
import { MONTHS_EN, MONTHS_TR } from './ContactRow';
import { getTierOptions } from './labels';
import { Language } from '../utils/i18n';

interface CandidateCardProps {
  item: ImportedBirthdayCandidate;
  colors: ThemeColors;
  themeMode: ThemeMode;
  cardShadow: ReturnType<typeof getCardShadow>;
  language: Language;
  monthNames: string[];
  tierOptions: { value: PriorityTier; label: string }[];
  onToggle: (id: string) => void;
  onSetTier: (id: string, tier: PriorityTier) => void;
}

const CandidateCard = React.memo<CandidateCardProps>(
  ({
    item,
    colors,
    themeMode,
    cardShadow,
    language,
    monthNames,
    tierOptions,
    onToggle,
    onSetTier,
  }) => {
    const isDark = themeMode === 'dark';
    const monthName = monthNames[item.birthMonth - 1] || `${item.birthMonth}. ay`;
    const dateDisplay = `${item.birthDay} ${monthName}${item.birthYear ? ` ${item.birthYear}` : ''}`;
    const sourceDisplay =
      item.source === 'both'
        ? (language === 'en' ? 'Calendar & Contacts' : 'Takvim & Rehber')
        : item.source === 'contacts'
          ? (language === 'en' ? 'Contacts' : 'Rehber')
          : (language === 'en' ? 'Calendar' : 'Takvim');

    const activePillBg = isDark ? colors.blush : colors.ink;
    const activePillFg = isDark ? colors.onBlush : palette.frozenWater;

    return (
      <View
        style={[
          styles.candidateCard,
          {
            backgroundColor: colors.surface,
            borderColor: item.selected ? colors.mint : colors.hairline,
          },
          cardShadow,
        ]}
      >
        <Pressable
          onPress={() => onToggle(item.id)}
          unstable_pressDelay={50}
          style={({ pressed }) => [styles.cardHeaderRow, pressed && { opacity: 0.7 }]}
        >
          <View
            style={[
              styles.checkCircle,
              {
                backgroundColor: item.selected ? colors.mint : colors.surfaceSoft,
              },
            ]}
          >
            {item.selected && <Feather name="check" size={14} color={colors.onMint} />}
          </View>
          <View style={{ flex: 1, marginLeft: space.sm + 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Text style={[styles.candidateName, { color: colors.ink }]}>{item.name}</Text>
              {item.isAlreadyInDb && (
                <View style={[styles.alreadyBadge, { backgroundColor: colors.surfaceSoft }]}>
                  <Text style={[styles.alreadyBadgeText, { color: colors.inkMuted }]}>
                    {language === 'en' ? 'In App' : 'Kayıtlı'}
                  </Text>
                </View>
              )}
            </View>
            <Text style={[type.meta, { fontSize: 12, color: colors.inkMuted, marginTop: 2 }]}>
              {dateDisplay}  ·  {sourceDisplay}
            </Text>
          </View>
        </Pressable>

        {/* Öncelik Kademesi Seçimi (Satır İçi) */}
        {item.selected && (
          <View style={[styles.tierRow, { borderTopColor: colors.hairline }]}>
            <Text style={[styles.tierRowLabel, { color: colors.inkMuted }]}>
              {language === 'en' ? 'Tier:' : 'Kademe:'}
            </Text>
            <View style={styles.tierPills}>
              {tierOptions.map((tierOpt) => {
                const isTierSelected = item.selectedPriorityTier === tierOpt.value;
                return (
                  <Pressable
                    key={tierOpt.value}
                    onPress={() => onSetTier(item.id, tierOpt.value)}
                    unstable_pressDelay={50}
                    style={({ pressed }) => [
                      styles.tierPill,
                      {
                        backgroundColor: isTierSelected ? activePillBg : colors.surfaceSoft,
                      },
                      pressed && { opacity: 0.7 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.tierPillText,
                        {
                          color: isTierSelected ? activePillFg : colors.inkMuted,
                          fontFamily: isTierSelected ? fonts.sansSemi : fonts.sansMedium,
                        },
                      ]}
                    >
                      {tierOpt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
      </View>
    );
  }
);

interface Props {
  visible: boolean;
  onClose: () => void;
  onImportSuccess?: (count: number) => void;
}

export const CalendarImportModal: React.FC<Props> = ({ visible, onClose, onImportSuccess }) => {
  const { contacts, importCalendarContacts } = useContacts();
  const { colors, themeMode, language } = usePreferences();
  const isDark = themeMode === 'dark';
  const cardShadow = useMemo(() => getCardShadow(colors, themeMode), [colors, themeMode]);

  const [loading, setLoading] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [candidates, setCandidates] = useState<ImportedBirthdayCandidate[]>([]);
  const [isImporting, setIsImporting] = useState(false);
  const [showDiagnostic, setShowDiagnostic] = useState(false);
  const [diagnosticText, setDiagnosticText] = useState('');

  const tierOptions = useMemo(() => getTierOptions(language), [language]);
  const monthNames = language === 'en' ? MONTHS_EN : MONTHS_TR;

  const handleOpenDiagnostic = () => {
    const report = getLastDiagnosticReport();
    const txt = formatDiagnosticText(report, language as 'tr' | 'en');
    setDiagnosticText(txt);
    setShowDiagnostic(true);
  };

  const handleShareDiagnostic = async () => {
    try {
      await Share.share({
        title: language === 'en' ? 'OSIF Diagnostic Report' : 'OSIF Teşhis Raporu',
        message: diagnosticText,
      });
    } catch (err) {
      console.warn('Share error:', err);
    }
  };

  const loadCandidates = async () => {
    setLoading(true);
    setPermissionDenied(false);

    try {
      const perms = await requestImportPermissions();
      if (!perms.calendarGranted && !perms.contactsGranted) {
        setPermissionDenied(true);
        setLoading(false);
        return;
      }

      const found = await getConsolidatedBirthdayCandidates(contacts);
      setCandidates(found);
    } catch (err) {
      console.warn('[CalendarImportModal] Adaylar yüklenirken hata:', err);
      Alert.alert(
        language === 'en' ? 'Scanning Error' : 'Tarama Hatası',
        language === 'en'
          ? 'An error occurred while scanning calendar or contacts.'
          : 'Takvim veya rehber taranırken bir sorun oluştu.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (visible) {
      loadCandidates();
    } else {
      setCandidates([]);
      setPermissionDenied(false);
    }
  }, [visible]);

  const selectedCount = candidates.filter((c) => c.selected).length;

  const toggleCandidate = useCallback((id: string) => {
    haptic('selection');
    setCandidates((prev) =>
      prev.map((c) => (c.id === id ? { ...c, selected: !c.selected } : c))
    );
  }, []);

  const setCandidateTier = useCallback((id: string, tier: PriorityTier) => {
    haptic('light');
    setCandidates((prev) =>
      prev.map((c) => (c.id === id ? { ...c, selectedPriorityTier: tier } : c))
    );
  }, []);

  const keyExtractor = useCallback((item: ImportedBirthdayCandidate) => item.id, []);

  const renderCandidate = useCallback(
    ({ item }: { item: ImportedBirthdayCandidate }) => (
      <CandidateCard
        item={item}
        colors={colors}
        themeMode={themeMode}
        cardShadow={cardShadow}
        language={language}
        monthNames={monthNames}
        tierOptions={tierOptions}
        onToggle={toggleCandidate}
        onSetTier={setCandidateTier}
      />
    ),
    [colors, themeMode, cardShadow, language, monthNames, tierOptions, toggleCandidate, setCandidateTier]
  );

  const toggleSelectAll = () => {
    haptic('selection');
    const allSelected = candidates.every((c) => c.selected);
    setCandidates((prev) => prev.map((c) => ({ ...c, selected: !allSelected })));
  };

  const handleImport = async () => {
    const toImport = candidates.filter((c) => c.selected);
    if (toImport.length === 0) {
      haptic('medium');
      Alert.alert(
        language === 'en' ? 'No Selection' : 'Seçim Yapılmadı',
        language === 'en'
          ? 'Please select at least one contact to import.'
          : 'Lütfen içe aktarmak için en az bir kişi seçin.'
      );
      return;
    }

    setIsImporting(true);
    try {
      const result = await importCalendarContacts(toImport);
      haptic('success');
      onClose();

      const totalEffect = result.insertedCount + result.updatedCount;
      if (onImportSuccess) {
        onImportSuccess(totalEffect);
      }

      Alert.alert(
        language === 'en' ? 'Import Successful' : 'İçe Aktarma Tamamlandı',
        language === 'en'
          ? `${result.insertedCount} new contacts added, ${result.updatedCount} existing contacts updated.`
          : `${result.insertedCount} yeni kişi eklendi, ${result.updatedCount} kayıtlı kişi güncellendi.`
      );
    } catch (e) {
      haptic('medium');
      Alert.alert(
        language === 'en' ? 'Import Failed' : 'İçe Aktarılamadı',
        e instanceof Error ? e.message : String(e)
      );
    } finally {
      setIsImporting(false);
    }
  };

  const primaryBtnBg = isDark ? colors.mint : colors.accent;
  const primaryBtnFg = isDark ? colors.onMint : colors.onAccent;

  return (
    <>
      <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
        <SafeAreaView style={[styles.screen, { backgroundColor: colors.canvas }]}>
          <SoftAura variant="modal" />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <View style={[styles.eyebrowPill, { backgroundColor: colors.surfaceMint }]}>
                <Text style={[styles.eyebrowPillText, { color: isDark ? colors.mint : colors.ink }]}>
                  {language === 'en' ? 'Calendar & Contacts' : 'Takvim & Rehber'}
                </Text>
              </View>
              <Text style={[type.display, { marginTop: 8, color: colors.ink, fontSize: 28, lineHeight: 33 }]}>
                {language === 'en' ? 'Import Birthdays' : 'Doğum Günlerini Aktar'}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <PressableScale
                onPress={handleOpenDiagnostic}
                hitSlop={8}
                style={[styles.iconCircleBtn, { backgroundColor: colors.surfaceSoft }]}
                accessibilityLabel={language === 'en' ? 'Diagnostic Report' : 'Teşhis Raporu'}
              >
                <Feather name="info" size={16} color={colors.inkMuted} />
              </PressableScale>
              <PressableScale
                onPress={loadCandidates}
                hitSlop={8}
                style={[styles.iconCircleBtn, { backgroundColor: colors.surfaceSoft }]}
                accessibilityLabel={language === 'en' ? 'Refresh' : 'Yenile'}
                disabled={loading}
              >
                <Feather name="refresh-cw" size={16} color={loading ? colors.inkFaint : colors.ink} />
              </PressableScale>
              <PressableScale
                onPress={onClose}
                hitSlop={8}
                style={[styles.iconCircleBtn, { backgroundColor: colors.surfaceSoft }]}
                accessibilityLabel="Kapat"
              >
                <Feather name="x" size={18} color={colors.ink} />
              </PressableScale>
            </View>
          </View>

          {loading ? (
            <View style={styles.centered}>
              <ActivityIndicator size="large" color={colors.accent} />
              <Text style={[styles.statusText, { color: colors.inkMuted, marginTop: space.md }]}>
                {language === 'en'
                  ? 'Scanning calendar and contacts…'
                  : 'Cihaz takvimi ve rehber taranıyor…'}
              </Text>
            </View>
          ) : permissionDenied ? (
            <View style={styles.centered}>
              <View
                style={[
                  styles.emptyStateCard,
                  { backgroundColor: colors.surface, borderColor: colors.hairline },
                  cardShadow,
                ]}
              >
                <View style={[styles.emptyIconCircle, { backgroundColor: colors.surfaceBlush }]}>
                  <Feather name="lock" size={24} color={colors.accent} />
                </View>
                <Text style={[type.title, { color: colors.ink, marginTop: space.md, textAlign: 'center' }]}>
                  {language === 'en' ? 'Permissions Required' : 'İzin Gerekli'}
                </Text>
                <Text style={[type.meta, { color: colors.inkMuted, textAlign: 'center', marginTop: space.xs }]}>
                  {language === 'en'
                    ? 'To import birthdays automatically, please grant calendar or contacts permission.'
                    : 'Doğum günlerini otomatik aktarmak için takvim veya rehber erişim izni vermelisiniz.'}
                </Text>
                <PressableScale
                  onPress={loadCandidates}
                  style={[styles.primaryBtn, { backgroundColor: primaryBtnBg, marginTop: space.lg }]}
                >
                  <Text style={[styles.primaryBtnText, { color: primaryBtnFg }]}>
                    {language === 'en' ? 'Grant Permission' : 'İzinleri Ver'}
                  </Text>
                </PressableScale>
              </View>
            </View>
          ) : candidates.length === 0 ? (
            <View style={styles.centered}>
              <View
                style={[
                  styles.emptyStateCard,
                  { backgroundColor: colors.surface, borderColor: colors.hairline },
                  cardShadow,
                ]}
              >
                <View style={[styles.emptyIconCircle, { backgroundColor: colors.surfaceMint }]}>
                  <Feather name="calendar" size={24} color={isDark ? colors.mint : colors.ink} />
                </View>
                <Text style={[type.title, { color: colors.ink, marginTop: space.md, textAlign: 'center' }]}>
                  {language === 'en' ? 'No Birthdays Found' : 'Doğum Günü Bulunamadı'}
                </Text>
                <Text style={[type.meta, { color: colors.inkMuted, textAlign: 'center', marginTop: space.xs, lineHeight: 19 }]}>
                  {language === 'en'
                    ? 'No birthdays were found in your device calendars or contacts. If you use Google Calendar, ensure the "Birthdays" calendar is enabled and synced on your device.'
                    : 'Cihazınızdaki takvimlerde veya rehberinizde kayıtlı doğum günü bulunamadı. Google Takvim kullanıyorsanız, Google Takvim uygulamasında "Doğum Günleri" takviminin açık ve eşitlenmiş olduğundan emin olun.'}
                </Text>
                <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.lg, flexWrap: 'wrap', justifyContent: 'center' }}>
                  <PressableScale
                    onPress={loadCandidates}
                    style={[styles.primaryBtn, { backgroundColor: primaryBtnBg }]}
                  >
                    <Text style={[styles.primaryBtnText, { color: primaryBtnFg }]}>
                      {language === 'en' ? 'Rescan' : 'Tekrar Tara'}
                    </Text>
                  </PressableScale>
                  <PressableScale
                    onPress={handleOpenDiagnostic}
                    style={[styles.secondaryBtn, { backgroundColor: colors.surfaceSoft }]}
                  >
                    <Feather name="file-text" size={14} color={colors.ink} />
                    <Text style={[styles.secondaryBtnText, { color: colors.ink }]}>
                      {language === 'en' ? 'Diagnostic Report' : 'Teşhis Raporu'}
                    </Text>
                  </PressableScale>
                </View>
              </View>
            </View>
          ) : (
            <View style={{ flex: 1 }}>
              {/* Ara Araç Çubuğu: Seçim durumu & Tümünü seç */}
              <View style={[styles.toolBar, { borderBottomColor: colors.hairline }]}>
                <Text style={[type.meta, { color: colors.inkMuted }]}>
                  {candidates.length} {language === 'en' ? 'found' : 'kişi bulundu'}  ·  {selectedCount}{' '}
                  {language === 'en' ? 'selected' : 'seçildi'}
                </Text>
                <PressableScale
                  onPress={toggleSelectAll}
                  hitSlop={8}
                  style={[styles.selectAllPill, { backgroundColor: colors.surfaceBlush }]}
                >
                  <Text style={[styles.selectAllText, { color: colors.accent }]}>
                    {candidates.every((c) => c.selected)
                      ? (language === 'en' ? 'Deselect All' : 'Seçimi Kaldır')
                      : (language === 'en' ? 'Select All' : 'Tümünü Seç')}
                  </Text>
                </PressableScale>
              </View>

              {/* Aday Listesi */}
              <FlatList
                data={candidates}
                keyExtractor={keyExtractor}
                renderItem={renderCandidate}
                contentContainerStyle={styles.listContent}
                showsVerticalScrollIndicator={false}
                initialNumToRender={12}
                maxToRenderPerBatch={10}
                windowSize={5}
                removeClippedSubviews={Platform.OS === 'android'}
              />

              {/* Alt İşlem Çubuğu */}
              <View
                style={[
                  styles.footer,
                  { borderTopColor: colors.hairline, backgroundColor: colors.surface },
                ]}
              >
                <PressableScale
                  onPress={handleImport}
                  disabled={isImporting || selectedCount === 0}
                  style={[
                    styles.importBtn,
                    { backgroundColor: primaryBtnBg },
                    cardShadow,
                    (isImporting || selectedCount === 0) && { opacity: 0.5 },
                  ]}
                >
                  <Feather name="download" size={16} color={primaryBtnFg} />
                  <Text style={[styles.importBtnText, { color: primaryBtnFg }]}>
                    {isImporting
                      ? (language === 'en' ? 'Importing…' : 'Aktarılıyor…')
                      : language === 'en'
                        ? `Import Selected (${selectedCount})`
                        : `Seçilenleri İçe Aktar (${selectedCount})`}
                  </Text>
                </PressableScale>
              </View>
            </View>
          )}
        </SafeAreaView>
      </Modal>

      {/* Teşhis Raporu Modal'ı */}
      <Modal
        visible={showDiagnostic}
        animationType="slide"
        onRequestClose={() => setShowDiagnostic(false)}
      >
        <SafeAreaView style={[styles.screen, { backgroundColor: colors.canvas }]}>
          <SoftAura variant="modal" />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <View style={[styles.eyebrowPill, { backgroundColor: colors.surfaceBlush }]}>
                <Text style={[styles.eyebrowPillText, { color: colors.accent }]}>
                  {language === 'en' ? 'Diagnostics' : 'Teşhis'}
                </Text>
              </View>
              <Text style={[type.display, { marginTop: 8, color: colors.ink, fontSize: 24, lineHeight: 30 }]}>
                {language === 'en' ? 'Scan Diagnostic Report' : 'Tarama Teşhis Raporu'}
              </Text>
            </View>
            <PressableScale
              onPress={() => setShowDiagnostic(false)}
              hitSlop={8}
              style={[styles.iconCircleBtn, { backgroundColor: colors.surfaceSoft }]}
              accessibilityLabel="Kapat"
            >
              <Feather name="x" size={18} color={colors.ink} />
            </PressableScale>
          </View>

          <View style={[styles.toolBar, { borderBottomColor: colors.hairline }]}>
            <Text style={[type.meta, { color: colors.inkMuted, flex: 1, fontSize: 12 }]}>
              {language === 'en'
                ? 'You can copy or share this report to identify why birthdays are not being detected.'
                : 'Doğum günlerinin neden algılanmadığını incelemek için bu raporu paylaşabilir veya kopyalayabilirsiniz.'}
            </Text>
          </View>

          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{ padding: space.lg }}
            showsVerticalScrollIndicator={true}
          >
            <View
              style={[
                styles.codeBox,
                { backgroundColor: colors.surface, borderColor: colors.hairline },
                cardShadow,
              ]}
            >
              <Text selectable style={[styles.codeText, { color: colors.ink }]}>
                {diagnosticText || (language === 'en' ? 'No scan run yet.' : 'Henüz tarama yapılmadı.')}
              </Text>
            </View>
          </ScrollView>

          <View
            style={[
              styles.footer,
              { borderTopColor: colors.hairline, backgroundColor: colors.surface },
            ]}
          >
            <PressableScale
              onPress={handleShareDiagnostic}
              style={[styles.importBtn, { backgroundColor: primaryBtnBg }, cardShadow]}
            >
              <Feather name="share-2" size={16} color={primaryBtnFg} />
              <Text style={[styles.importBtnText, { color: primaryBtnFg }]}>
                {language === 'en' ? 'Share / Copy Report' : 'Raporu Paylaş / Kopyala'}
              </Text>
            </PressableScale>
          </View>
        </SafeAreaView>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    paddingBottom: space.sm,
  },
  eyebrowPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  eyebrowPillText: {
    fontFamily: fonts.sansSemi,
    fontSize: 12,
  },
  iconCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: space.lg,
    paddingVertical: space.sm + 2,
    borderBottomWidth: 1,
  },
  selectAllPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  selectAllText: {
    fontFamily: fonts.sansSemi,
    fontSize: 12,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: space.lg,
  },
  emptyStateCard: {
    width: '100%',
    borderRadius: radii.xl,
    borderWidth: 1,
    padding: 26,
    alignItems: 'center',
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusText: {
    fontFamily: fonts.sansMedium,
    fontSize: 14,
  },
  listContent: {
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    gap: 10,
  },
  candidateCard: {
    borderRadius: radii.lg,
    borderWidth: 1.5,
    padding: space.md,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  candidateName: {
    fontFamily: fonts.display,
    fontSize: 16,
  },
  alreadyBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  alreadyBadgeText: {
    fontFamily: fonts.sansSemi,
    fontSize: 10,
  },
  tierRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: space.sm + 2,
    paddingTop: space.sm + 2,
    borderTopWidth: 1,
  },
  tierRowLabel: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
  },
  tierPills: {
    flexDirection: 'row',
    gap: 6,
  },
  tierPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  tierPillText: {
    fontFamily: fonts.sansMedium,
    fontSize: 11,
  },
  footer: {
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderTopWidth: 1,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  importBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    paddingVertical: 16,
    borderRadius: radii.pill,
  },
  importBtnText: {
    fontFamily: fonts.sansSemi,
    fontSize: 15,
  },
  primaryBtn: {
    paddingHorizontal: 22,
    paddingVertical: 13,
    borderRadius: radii.pill,
  },
  primaryBtnText: {
    fontFamily: fonts.sansSemi,
    fontSize: 14,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs + 2,
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderRadius: radii.pill,
  },
  secondaryBtnText: {
    fontFamily: fonts.sansSemi,
    fontSize: 14,
  },
  codeBox: {
    padding: space.md,
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  codeText: {
    fontFamily: fonts.mono,
    fontSize: 12,
    lineHeight: 18,
  },
});
