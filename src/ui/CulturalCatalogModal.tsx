import React, { useMemo, useState } from 'react';
import {
  Alert,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useContacts, usePreferences } from '../context/AppContext';
import { PriorityTier } from '../types';
import {
  CULTURAL_EVENT_TEMPLATES,
  CulturalEventTemplate,
  getTemplateEventDate,
} from '../utils/culturalDates';
import { PressableScale } from './PressableScale';
import { SoftAura } from './SoftAura';
import { haptic } from './haptics';
import {
  fonts,
  getCardShadow,
  palette,
  radii,
  space,
  type,
} from './theme';
import { getTierOptions } from './labels';
import { MONTHS_EN, MONTHS_TR } from './ContactRow';

const TEMPLATE_LOCALES: Record<string, { titleEn: string; descEn: string; placeholderEn: string }> = {
  mothers_day: {
    titleEn: "Mother's Day",
    descEn: '2nd Sunday of May',
    placeholderEn: 'Mom',
  },
  fathers_day: {
    titleEn: "Father's Day",
    descEn: '3rd Sunday of June',
    placeholderEn: 'Dad',
  },
  valentines_day: {
    titleEn: "Valentine's Day",
    descEn: 'February 14',
    placeholderEn: 'Darling',
  },
  new_year: {
    titleEn: "New Year's Eve",
    descEn: 'December 31',
    placeholderEn: 'Friend',
  },
  teachers_day: {
    titleEn: "Teachers' Day",
    descEn: 'November 24',
    placeholderEn: 'Teacher',
  },
  friendship_day: {
    titleEn: 'Friendship Day',
    descEn: 'July 30',
    placeholderEn: 'Best Friend',
  },
};

interface Props {
  visible: boolean;
  onClose: () => void;
  onAdded?: () => void;
}

export const CulturalCatalogModal: React.FC<Props> = ({ visible, onClose, onAdded }) => {
  const { addContact } = useContacts();
  const { colors, themeMode, language } = usePreferences();
  const isDark = themeMode === 'dark';
  const cardShadow = useMemo(() => getCardShadow(colors, themeMode), [colors, themeMode]);

  const [selectedTemplate, setSelectedTemplate] = useState<CulturalEventTemplate | null>(null);
  const [recipientName, setRecipientName] = useState('');
  const [selectedTier, setSelectedTier] = useState<PriorityTier>(1);
  const [targetBudget, setTargetBudget] = useState('');
  const [buyGift, setBuyGift] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const tierOptions = useMemo(() => getTierOptions(language), [language]);
  const monthNames = language === 'en' ? MONTHS_EN : MONTHS_TR;

  const getTemplateInfo = (tmpl: CulturalEventTemplate) => {
    if (language === 'en' && TEMPLATE_LOCALES[tmpl.key]) {
      const loc = TEMPLATE_LOCALES[tmpl.key];
      return {
        title: loc.titleEn,
        desc: loc.descEn,
        placeholder: loc.placeholderEn,
      };
    }
    return {
      title: tmpl.title,
      desc: tmpl.description,
      placeholder: tmpl.defaultRecipientPlaceholder,
    };
  };

  const handleSelectTemplate = (tmpl: CulturalEventTemplate) => {
    haptic('selection');
    setSelectedTemplate(tmpl);
    const info = getTemplateInfo(tmpl);
    setRecipientName(info.placeholder);
    setSelectedTier(tmpl.category === 'family' || tmpl.category === 'romantic' ? 1 : 2);
    setTargetBudget('');
    setBuyGift(true);
  };

  const handleSave = async () => {
    if (!selectedTemplate) return;
    const info = getTemplateInfo(selectedTemplate);
    const finalName = recipientName.trim() || info.title;
    const eventDate = getTemplateEventDate(selectedTemplate);

    setIsSubmitting(true);
    try {
      const budgetNum = buyGift && targetBudget.trim() ? parseFloat(targetBudget.replace(',', '.')) : null;

      await addContact({
        name: finalName,
        birth_month: eventDate.month,
        birth_day: eventDate.day,
        birth_year: null,
        priority_tier: selectedTier,
        gift_status: 'not_started',
        event_type: 'special',
        target_budget: isNaN(budgetNum as number) ? null : budgetNum,
        spent_amount: 0,
        buy_gift: buyGift ? 1 : 0,
        notes: `${info.title} (${info.desc}).`,
      });

      haptic('success');
      setSelectedTemplate(null);
      onClose();
      if (onAdded) onAdded();

      Alert.alert(
        language === 'en' ? 'Event Added' : 'Özel Gün Eklendi',
        language === 'en'
          ? `"${finalName}" has been successfully added to your list.`
          : `"${finalName}" başarıyla listenize eklendi.`
      );
    } catch (err) {
      haptic('medium');
      Alert.alert(
        language === 'en' ? 'Could Not Add' : 'Eklenemedi',
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const activePillBg = isDark ? colors.blush : colors.ink;
  const activePillFg = isDark ? colors.onBlush : palette.frozenWater;
  const primaryBtnBg = isDark ? colors.mint : colors.accent;
  const primaryBtnFg = isDark ? colors.onMint : colors.onAccent;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={[styles.screen, { backgroundColor: colors.canvas }]}>
        <SoftAura variant="modal" />
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <View style={[styles.eyebrowPill, { backgroundColor: colors.surfaceBlush }]}>
              <Text style={[styles.eyebrowPillText, { color: colors.accent }]}>
                {language === 'en' ? 'Catalog' : 'Katalog'}
              </Text>
            </View>
            <Text style={[type.display, { marginTop: 8, color: colors.ink, fontSize: 28, lineHeight: 33 }]}>
              {language === 'en' ? 'Cultural Events' : 'Özel Günler'}
            </Text>
          </View>
          <PressableScale
            onPress={onClose}
            hitSlop={10}
            style={[styles.closeCircleBtn, { backgroundColor: colors.surfaceSoft }]}
            accessibilityLabel={language === 'en' ? 'Close' : 'Kapat'}
          >
            <Feather name="x" size={18} color={colors.ink} />
          </PressableScale>
        </View>

        {!selectedTemplate ? (
          /* 1. Şablon Listesi */
          <ScrollView contentContainerStyle={styles.catalogList} showsVerticalScrollIndicator={false}>
            <Text style={[type.meta, { color: colors.inkMuted, marginBottom: space.xs }]}>
              {language === 'en'
                ? 'Select a special day to track gifts and reminders:'
                : 'Hediye ve bildirim takibi yapmak istediğiniz özel günü seçin:'}
            </Text>

            {CULTURAL_EVENT_TEMPLATES.map((tmpl) => {
              const info = getTemplateInfo(tmpl);
              const eventDate = getTemplateEventDate(tmpl);
              const monthName = monthNames[eventDate.month - 1];
              const dateDisplay = `${eventDate.day} ${monthName} ${eventDate.year}`;
              const iconBg =
                tmpl.category === 'romantic'
                  ? colors.surfaceBlush
                  : tmpl.category === 'family'
                    ? colors.surfaceMint
                    : colors.surfaceSoft;

              return (
                <PressableScale
                  key={tmpl.key}
                  inScrollView
                  onPress={() => handleSelectTemplate(tmpl)}
                  style={[
                    styles.templateCard,
                    { backgroundColor: colors.surface, borderColor: colors.hairline },
                    cardShadow,
                  ]}
                >
                  <View style={[styles.templateIconCircle, { backgroundColor: iconBg }]}>
                    <Feather
                      name={tmpl.category === 'romantic' ? 'heart' : 'calendar'}
                      size={18}
                      color={tmpl.category === 'romantic' ? colors.accent : colors.ink}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <Text style={[styles.templateTitle, { color: colors.ink }]}>{info.title}</Text>
                      {tmpl.isDynamic && (
                        <View style={[styles.dynamicBadge, { backgroundColor: colors.surfaceMint }]}>
                          <Text style={[styles.dynamicBadgeText, { color: isDark ? colors.mint : colors.ink }]}>
                            {language === 'en' ? 'Dynamic Date' : 'Dinamik Tarih'}
                          </Text>
                        </View>
                      )}
                    </View>
                    <Text style={[type.meta, { fontSize: 12, color: colors.inkMuted, marginTop: 3 }]}>
                      {info.desc}  ·  <Text style={{ color: colors.ink, fontFamily: fonts.sansSemi }}>{dateDisplay}</Text>
                    </Text>
                  </View>
                  <View style={[styles.chevronCircle, { backgroundColor: colors.surfaceSoft }]}>
                    <Feather name="chevron-right" size={16} color={colors.inkMuted} />
                  </View>
                </PressableScale>
              );
            })}
          </ScrollView>
        ) : (
          /* 2. Seçilen Şablonu Özelleştirme & Ekleme Ekranı */
          (() => {
            const info = getTemplateInfo(selectedTemplate);
            return (
              <ScrollView contentContainerStyle={styles.formContent} showsVerticalScrollIndicator={false}>
                <PressableScale
                  inScrollView
                  onPress={() => setSelectedTemplate(null)}
                  style={[styles.backBtn, { backgroundColor: colors.surfaceSoft }]}
                  hitSlop={8}
                >
                  <Feather name="arrow-left" size={15} color={colors.ink} />
                  <Text style={[styles.backBtnText, { color: colors.ink }]}>
                    {language === 'en' ? 'All Events' : 'Tüm Özel Günler'}
                  </Text>
                </PressableScale>

                <View style={{ marginTop: space.md }}>
                  <Text style={[type.eyebrow, { color: colors.accent }]}>{info.desc}</Text>
                  <Text style={[type.display, { color: colors.ink, fontSize: 28, lineHeight: 34, marginTop: 4 }]}>
                    {info.title}
                  </Text>
                </View>

                {/* Tarih Özeti */}
                {(() => {
                  const dt = getTemplateEventDate(selectedTemplate);
                  const mName = monthNames[dt.month - 1];
                  return (
                    <View style={[styles.dateBadgeBox, { backgroundColor: colors.surfaceMint }]}>
                      <Feather name="calendar" size={15} color={isDark ? colors.mint : colors.ink} />
                      <Text style={[styles.dateBadgeText, { color: isDark ? colors.mint : colors.ink }]}>
                        {dt.day} {mName} {dt.year} {dt.isNextYear ? `(${language === 'en' ? 'Next Year' : 'Gelecek Yıl'})` : ''}
                      </Text>
                    </View>
                  );
                })()}

                {/* Kimin İçin? */}
                <View style={{ marginTop: space.lg }}>
                  <Text style={[type.eyebrow, { color: colors.inkMuted, marginBottom: space.xs + 2 }]}>
                    {language === 'en' ? 'For whom? (e.g. Mom, Dad, Darling)' : 'Kimin için? (örn. Annem, Babam, Sevgilim)'}
                  </Text>
                  <TextInput
                    value={recipientName}
                    onChangeText={setRecipientName}
                    placeholder={info.placeholder}
                    placeholderTextColor={colors.inkFaint}
                    selectionColor={colors.accent}
                    style={[
                      styles.filledInput,
                      {
                        backgroundColor: colors.surface,
                        color: colors.ink,
                        borderColor: colors.borderSoft,
                      },
                    ]}
                  />
                </View>

                {/* Öncelik Kademesi */}
                <Text style={[type.eyebrow, { marginTop: space.lg, marginBottom: space.sm, color: colors.inkMuted }]}>
                  {language === 'en' ? 'Relationship Tier' : 'Yakınlık'}
                </Text>
                <View style={styles.pillRow}>
                  {tierOptions.map((item) => {
                    const selected = selectedTier === item.value;
                    return (
                      <PressableScale
                        key={item.value}
                        inScrollView
                        hapticProfile="selection"
                        scaleTo={0.95}
                        onPress={() => setSelectedTier(item.value)}
                        style={[
                          styles.selectorPill,
                          {
                            backgroundColor: selected ? activePillBg : colors.surface,
                            borderColor: selected ? activePillBg : colors.hairline,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.selectorPillText,
                            {
                              color: selected ? activePillFg : colors.inkMuted,
                              fontFamily: selected ? fonts.sansSemi : fonts.sansMedium,
                            },
                          ]}
                        >
                          {item.label}
                        </Text>
                      </PressableScale>
                    );
                  })}
                </View>

                {/* Hediye Takibi Aç/Kapa */}
                <PressableScale
                  inScrollView
                  onPress={() => {
                    haptic('selection');
                    setBuyGift(!buyGift);
                  }}
                  style={[
                    styles.giftToggleBox,
                    {
                      backgroundColor: buyGift ? colors.surfaceMint : colors.surface,
                      borderColor: buyGift ? colors.mint : colors.hairline,
                    },
                  ]}
                >
                  <View style={{ flex: 1, paddingRight: space.md }}>
                    <Text style={[styles.giftToggleTitle, { color: colors.ink }]}>
                      {language === 'en' ? 'Track gift preparation?' : 'Hediye hazırlığı takip edilsin mi?'}
                    </Text>
                    <Text style={[type.meta, { fontSize: 12, color: colors.inkMuted, marginTop: 2 }]}>
                      {buyGift
                        ? (language === 'en' ? 'Gift status & reminders active.' : 'Hediye durumu ve hatırlatıcılar devrede.')
                        : (language === 'en' ? 'Only date reminder.' : 'Yalnızca gün hatırlatması.')}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.checkCircle,
                      {
                        backgroundColor: buyGift ? colors.mint : colors.surfaceSoft,
                      },
                    ]}
                  >
                    {buyGift && <Feather name="check" size={14} color={colors.onMint} />}
                  </View>
                </PressableScale>

                {/* Hedef Bütçe (Opsiyonel) */}
                {buyGift && (
                  <View style={{ marginTop: space.lg }}>
                    <Text style={[type.eyebrow, { color: colors.inkMuted, marginBottom: space.xs + 2 }]}>
                      {language === 'en' ? 'Target Budget (Optional)' : 'Hedef Bütçe (TL - İsteğe Bağlı)'}
                    </Text>
                    <TextInput
                      value={targetBudget}
                      onChangeText={setTargetBudget}
                      placeholder={language === 'en' ? 'e.g. 1000' : 'örn: 1000'}
                      placeholderTextColor={colors.inkFaint}
                      keyboardType="numeric"
                      selectionColor={colors.accent}
                      style={[
                        styles.filledInput,
                        {
                          backgroundColor: colors.surface,
                          color: colors.ink,
                          borderColor: colors.borderSoft,
                        },
                      ]}
                    />
                  </View>
                )}

                {/* Ekle Butonu */}
                <PressableScale
                  inScrollView
                  onPress={handleSave}
                  disabled={isSubmitting}
                  style={[
                    styles.saveBtn,
                    { backgroundColor: primaryBtnBg, marginTop: space.xl },
                    cardShadow,
                    isSubmitting && { opacity: 0.6 },
                  ]}
                >
                  <Text style={[styles.saveBtnText, { color: primaryBtnFg }]}>
                    {isSubmitting
                      ? (language === 'en' ? 'Adding…' : 'Ekleniyor…')
                      : language === 'en'
                        ? 'Add to My Special Days'
                        : 'Özel Günlerime Ekle'}
                  </Text>
                </PressableScale>
              </ScrollView>
            );
          })()
        )}
      </SafeAreaView>
    </Modal>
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
  closeCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catalogList: {
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    gap: 12,
    paddingBottom: space.xxl,
  },
  templateCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: space.md,
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  templateIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  templateTitle: {
    fontFamily: fonts.display,
    fontSize: 16,
  },
  dynamicBadge: {
    borderRadius: radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  dynamicBadgeText: {
    fontFamily: fonts.sansSemi,
    fontSize: 10,
  },
  chevronCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formContent: {
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    paddingBottom: space.xxl,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: radii.pill,
  },
  backBtnText: {
    fontFamily: fonts.sansSemi,
    fontSize: 13,
  },
  dateBadgeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radii.pill,
    alignSelf: 'flex-start',
    marginTop: space.md,
  },
  dateBadgeText: {
    fontFamily: fonts.sansSemi,
    fontSize: 13,
  },
  filledInput: {
    fontFamily: fonts.sansMedium,
    fontSize: 16,
    lineHeight: 22,
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  selectorPill: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  selectorPillText: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
  },
  giftToggleBox: {
    padding: space.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    marginTop: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  giftToggleTitle: { fontFamily: fonts.display, fontSize: 16 },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    borderRadius: radii.pill,
  },
  saveBtnText: {
    fontFamily: fonts.sansSemi,
    fontSize: 15,
  },
});
