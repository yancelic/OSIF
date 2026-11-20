import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useContacts, usePreferences } from '../context/AppContext';
import { ContactWithDetails, EventType, PriorityTier } from '../types/index';
import { PressableScale } from './PressableScale';
import { SoftAura } from './SoftAura';
import { haptic } from './haptics';
import {
  formatDateInput,
  formatTimeInput,
  getDeviceDateConfig,
  getReminderDayOptions,
  getTierOptions,
  normalizeTimeInput,
  parseDateInput,
  toggleReminderDay,
} from './labels';
import {
  fonts,
  getCardShadow,
  palette,
  radii,
  space,
  type,
} from './theme';

interface Props {
  visible: boolean;
  contact: ContactWithDetails | null;
  onClose: () => void;
  onUpdated?: () => void;
}

export const EditContactModal: React.FC<Props> = ({ visible, contact, onClose, onUpdated }) => {
  const { updateContactFull } = useContacts();
  const { colors, themeMode, language, t } = usePreferences();
  const isDark = themeMode === 'dark';
  const cardShadow = useMemo(() => getCardShadow(colors, themeMode), [colors, themeMode]);

  const [formName, setFormName] = useState('');
  const [formDate, setFormDate] = useState('');
  const [formEventType, setFormEventType] = useState<EventType>('birthday');
  const [formTier, setFormTier] = useState<PriorityTier>(2);
  const [formBuyGift, setFormBuyGift] = useState(true);
  const [formClothing, setFormClothing] = useState('');
  const [formShoes, setFormShoes] = useState('');
  const [formTargetBudget, setFormTargetBudget] = useState('');
  const [formSpentAmount, setFormSpentAmount] = useState('');
  const [customDays, setCustomDays] = useState<number[]>([]);
  const [customTime, setCustomTime] = useState('09:00');
  const [useCustomReminders, setUseCustomReminders] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const dateConfig = useMemo(() => getDeviceDateConfig(language), [language]);

  const eventTypeOptions = useMemo(
    () => [
      { key: 'birthday' as EventType, label: t('eventTypeBirthday') },
      { key: 'anniversary' as EventType, label: t('eventTypeAnniversary') },
      { key: 'special' as EventType, label: t('eventTypeSpecial') },
    ],
    [t]
  );

  const tierOptions = useMemo(() => getTierOptions(language), [language]);
  const reminderDayOptions = useMemo(() => getReminderDayOptions(language), [language]);

  useEffect(() => {
    if (contact) {
      setFormName(contact.name || '');
      const y = contact.birth_year ? String(contact.birth_year) : '';
      const m = String(contact.birth_month).padStart(2, '0');
      const d = String(contact.birth_day).padStart(2, '0');
      let dateStr = '';
      if (dateConfig.order === 'DMY') {
        dateStr = y ? `${d}.${m}.${y}` : `${d}.${m}`;
      } else if (dateConfig.order === 'MDY') {
        dateStr = y ? `${m}/${d}/${y}` : `${m}/${d}`;
      } else {
        dateStr = y ? `${y}-${m}-${d}` : `${m}-${d}`;
      }
      setFormDate(dateStr);

      setFormEventType(contact.event_type || 'birthday');
      setFormTier(contact.priority_tier || 2);
      setFormBuyGift(contact.buy_gift !== 0);
      setFormClothing(contact.clothing_size || '');
      setFormShoes(contact.shoe_size || '');
      setFormTargetBudget(contact.target_budget != null ? String(contact.target_budget) : '');
      setFormSpentAmount(contact.spent_amount != null ? String(contact.spent_amount) : '');

      if (contact.custom_notification_days) {
        try {
          const parsed = JSON.parse(contact.custom_notification_days);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setCustomDays(parsed);
            setUseCustomReminders(true);
          } else {
            setCustomDays([7, 0]);
            setUseCustomReminders(false);
          }
        } catch {
          setCustomDays([7, 0]);
          setUseCustomReminders(false);
        }
      } else {
        setCustomDays([7, 0]);
        setUseCustomReminders(false);
      }
      setCustomTime(contact.custom_notification_time || '09:00');
    }
  }, [contact, dateConfig.order]);

  const toggleDayOption = (days: number) => {
    haptic('selection');
    setCustomDays((prev) => toggleReminderDay(prev, days));
  };

  const handleSave = async () => {
    if (!contact || isSubmitting) return;
    Keyboard.dismiss();

    const date = parseDateInput(formDate, dateConfig.order);
    if (!formName.trim() || !date) {
      haptic('medium');
      Alert.alert(
        language === 'en' ? 'Missing info' : 'Eksik bilgi',
        language === 'en'
          ? `Name and valid date (${dateConfig.placeholder}) required.`
          : `İsim ve geçerli bir tarih (${dateConfig.placeholder}) gerekli.`
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const budgetNum = formBuyGift && formTargetBudget.trim() ? parseFloat(formTargetBudget.replace(',', '.')) : null;
      const spentNum = formBuyGift && formSpentAmount.trim() ? parseFloat(formSpentAmount.replace(',', '.')) : null;

      const effectiveCustomDays = useCustomReminders
        ? (customDays.length > 0 ? customDays : [0])
        : null;
      const effectiveCustomTime = useCustomReminders
        ? normalizeTimeInput(customTime, '09:00')
        : null;

      await updateContactFull(contact.id, {
        name: formName.trim(),
        birth_year: date.year,
        birth_month: date.month,
        birth_day: date.day,
        priority_tier: formTier,
        event_type: formEventType,
        clothing_size: formBuyGift ? (formClothing.trim() || null) : null,
        shoe_size: formBuyGift ? (formShoes.trim() || null) : null,
        target_budget: isNaN(budgetNum as number) ? null : budgetNum,
        spent_amount: isNaN(spentNum as number) ? null : spentNum,
        custom_notification_days: effectiveCustomDays ? JSON.stringify(effectiveCustomDays) : null,
        custom_notification_time: effectiveCustomTime,
        buy_gift: formBuyGift ? 1 : 0,
      });

      haptic('success');
      onClose();
      if (onUpdated) onUpdated();
    } catch (e) {
      haptic('medium');
      Alert.alert(language === 'en' ? 'Could not update' : 'Güncellenemedi', e instanceof Error ? e.message : String(e));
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
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView
            contentContainerStyle={[styles.content, { paddingBottom: space.xxl * 2 }]}
            keyboardShouldPersistTaps="always"
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            showsVerticalScrollIndicator={false}
          >
            {/* Üst Bar */}
            <View style={styles.modalTop}>
              <View style={[styles.eyebrowPill, { backgroundColor: colors.surfaceBlush }]}>
                <Text style={[styles.eyebrowPillText, { color: colors.accent }]}>
                  {t('editContactModalTitle')}
                </Text>
              </View>
              <PressableScale
                onPress={onClose}
                hitSlop={10}
                style={[styles.closeCircleBtn, { backgroundColor: colors.surfaceSoft }]}
                accessibilityLabel={t('close')}
              >
                <Feather name="x" size={18} color={colors.ink} />
              </PressableScale>
            </View>

            <Text style={[type.display, { marginTop: space.md, marginBottom: space.md, color: colors.ink }]}>
              {language === 'en' ? 'Update\ndetails' : 'Bilgileri\ngüncelle'}
            </Text>

            {/* İsim */}
            <View style={styles.fieldBlock}>
              <Text style={[type.eyebrow, { color: colors.inkMuted, marginBottom: space.xs + 2 }]}>
                {t('name')}
              </Text>
              <TextInput
                value={formName}
                onChangeText={setFormName}
                placeholder={t('namePlaceholder')}
                placeholderTextColor={colors.inkFaint}
                selectionColor={colors.accent}
                style={[
                  styles.filledInput,
                  styles.nameInput,
                  {
                    backgroundColor: colors.surface,
                    color: colors.ink,
                    borderColor: colors.borderSoft,
                  },
                ]}
              />
            </View>

            {/* Tarih */}
            <View style={styles.fieldBlock}>
              <Text style={[type.eyebrow, { color: colors.inkMuted, marginBottom: space.xs + 2 }]}>
                {dateConfig.label}
              </Text>
              <TextInput
                value={formDate}
                onChangeText={(text) => setFormDate(formatDateInput(text, dateConfig))}
                placeholder={dateConfig.placeholder}
                placeholderTextColor={colors.inkFaint}
                selectionColor={colors.accent}
                keyboardType="numeric"
                maxLength={10}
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

            {/* Etkinlik Türü */}
            <View style={styles.fieldBlock}>
              <Text style={[type.eyebrow, { color: colors.inkMuted, marginBottom: space.sm }]}>
                {t('eventType')}
              </Text>
              <View style={styles.pillRow}>
                {eventTypeOptions.map((opt) => {
                  const selected = formEventType === opt.key;
                  return (
                    <PressableScale
                      key={opt.key}
                      inScrollView
                      hapticProfile="selection"
                      scaleTo={0.95}
                      onPress={() => setFormEventType(opt.key)}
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
                        {opt.label}
                      </Text>
                    </PressableScale>
                  );
                })}
              </View>
            </View>

            {/* Yakınlık Derecesi */}
            <View style={styles.fieldBlock}>
              <Text style={[type.eyebrow, { color: colors.inkMuted, marginBottom: space.sm }]}>
                {t('relationshipTier')}
              </Text>
              <View style={styles.pillRow}>
                {tierOptions.map((item) => {
                  const selected = formTier === item.value;
                  return (
                    <PressableScale
                      key={item.value}
                      inScrollView
                      hapticProfile="selection"
                      scaleTo={0.95}
                      onPress={() => setFormTier(item.value)}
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
            </View>

            {/* Hediye Alınacak mı? Seçeneği */}
            <PressableScale
              inScrollView
              onPress={() => {
                haptic('selection');
                setFormBuyGift(!formBuyGift);
              }}
              style={[
                styles.giftToggleBox,
                {
                  backgroundColor: formBuyGift ? colors.surfaceMint : colors.surface,
                  borderColor: formBuyGift ? colors.mint : colors.hairline,
                },
              ]}
            >
              <View style={{ flex: 1, paddingRight: space.md }}>
                <Text style={[styles.giftToggleTitle, { color: colors.ink }]}>
                  {t('buyGiftQuestion')}
                </Text>
                <Text style={[type.meta, { fontSize: 12, color: colors.inkMuted, marginTop: 2 }]}>
                  {formBuyGift ? t('giftTrackingNoticeEnabled') : t('giftTrackingNoticeDisabled')}
                </Text>
              </View>
              <View
                style={[
                  styles.checkCircle,
                  {
                    backgroundColor: formBuyGift ? colors.mint : colors.surfaceSoft,
                  },
                ]}
              >
                {formBuyGift && <Feather name="check" size={14} color={colors.onMint} />}
              </View>
            </PressableScale>

            {/* Bütçe & Harcama (Yalnızca hediye takibi açıksa) */}
            {formBuyGift && (
              <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.lg }}>
                <View style={{ flex: 1 }}>
                  <Text style={[type.eyebrow, { color: colors.inkMuted, marginBottom: space.xs + 2 }]}>
                    {t('targetBudget')}
                  </Text>
                  <TextInput
                    value={formTargetBudget}
                    onChangeText={setFormTargetBudget}
                    placeholder={language === 'en' ? 'e.g. 1500' : 'örn: 1500'}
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
                <View style={{ flex: 1 }}>
                  <Text style={[type.eyebrow, { color: colors.inkMuted, marginBottom: space.xs + 2 }]}>
                    {t('spentBudget')}
                  </Text>
                  <TextInput
                    value={formSpentAmount}
                    onChangeText={setFormSpentAmount}
                    placeholder={language === 'en' ? 'e.g. 1200' : 'örn: 1200'}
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
              </View>
            )}

            {/* Özel Hatırlatma Ayarları */}
            <View
              style={[
                styles.reminderCard,
                { backgroundColor: colors.surface, borderColor: colors.hairline },
                cardShadow,
              ]}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={[type.eyebrow, { color: colors.ink }]}>
                  {t('customReminderDays')}
                </Text>
                <PressableScale
                  inScrollView
                  onPress={() => {
                    haptic('selection');
                    setUseCustomReminders(!useCustomReminders);
                  }}
                  style={[
                    styles.togglePill,
                    { backgroundColor: useCustomReminders ? colors.surfaceBlush : colors.surfaceSoft },
                  ]}
                >
                  <Text
                    style={[
                      styles.toggleText,
                      { color: useCustomReminders ? colors.accent : colors.inkMuted },
                    ]}
                  >
                    {useCustomReminders ? t('customActive') : t('defaultRules')}
                  </Text>
                </PressableScale>
              </View>

              {useCustomReminders && (
                <View style={{ marginTop: space.md }}>
                  <Text style={[type.meta, { color: colors.inkMuted, marginBottom: space.sm, fontSize: 12 }]}>
                    {t('selectNotificationDays')}
                  </Text>
                  <View style={styles.chipRow}>
                    {reminderDayOptions.map((item) => {
                      const selected = customDays.includes(item.days);
                      return (
                        <PressableScale
                          key={item.days}
                          inScrollView
                          onPress={() => toggleDayOption(item.days)}
                          style={[
                            styles.chip,
                            {
                              borderColor: selected ? colors.accent : colors.hairline,
                              backgroundColor: selected ? colors.surfaceBlush : colors.surface,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              {
                                color: selected ? colors.accent : colors.inkMuted,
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

                  <View style={{ marginTop: space.md, flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                    <Text style={[type.meta, { color: colors.ink }]}>
                      {language === 'en' ? 'Reminder Time:' : 'Hatırlatma Saati:'}
                    </Text>
                    <TextInput
                      value={customTime}
                      onChangeText={(text) => setCustomTime(formatTimeInput(text))}
                      onBlur={() => setCustomTime((prev) => normalizeTimeInput(prev, '09:00'))}
                      placeholder="09:00"
                      placeholderTextColor={colors.inkFaint}
                      keyboardType="numbers-and-punctuation"
                      maxLength={5}
                      style={[
                        styles.timeInput,
                        {
                          backgroundColor: colors.surfaceSoft,
                          color: colors.ink,
                          borderColor: colors.borderSoft,
                        },
                      ]}
                    />
                  </View>
                </View>
              )}
            </View>

            {/* Beden & Ayakkabı (Yalnızca hediye takibi açıksa) */}
            {formBuyGift && (
              <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.lg }}>
                <View style={{ flex: 1 }}>
                  <Text style={[type.eyebrow, { color: colors.inkMuted, marginBottom: space.xs + 2 }]}>
                    {t('clothingSize')}
                  </Text>
                  <TextInput
                    value={formClothing}
                    onChangeText={setFormClothing}
                    placeholder="M"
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
                <View style={{ flex: 1 }}>
                  <Text style={[type.eyebrow, { color: colors.inkMuted, marginBottom: space.xs + 2 }]}>
                    {t('shoeSize')}
                  </Text>
                  <TextInput
                    value={formShoes}
                    onChangeText={setFormShoes}
                    placeholder="42"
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
              </View>
            )}

            {/* Kaydet Butonu */}
            <PressableScale
              inScrollView
              onPress={handleSave}
              disabled={isSubmitting}
              hapticProfile="medium"
              style={[
                styles.saveBtn,
                { backgroundColor: primaryBtnBg, marginTop: space.xl },
                cardShadow,
                isSubmitting && { opacity: 0.6 },
              ]}
            >
              <Text style={[styles.saveBtnText, { color: primaryBtnFg }]}>
                {isSubmitting
                  ? t('saving')
                  : (language === 'en' ? 'Save Changes' : 'Değişiklikleri Kaydet')}
              </Text>
            </PressableScale>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: space.lg, paddingTop: space.md },
  modalTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  eyebrowPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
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
  fieldBlock: {
    marginTop: space.lg,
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
  nameInput: {
    fontFamily: fonts.display,
    fontSize: 20,
    lineHeight: 26,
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
  reminderCard: {
    marginTop: space.lg,
    padding: space.md,
    borderRadius: radii.lg,
    borderWidth: 1,
  },
  togglePill: {
    paddingVertical: 5,
    paddingHorizontal: 11,
    borderRadius: radii.pill,
  },
  toggleText: { fontFamily: fonts.sansSemi, fontSize: 12 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderWidth: 1,
    borderRadius: radii.pill,
  },
  chipText: { fontFamily: fonts.sansMedium, fontSize: 12 },
  timeInput: {
    fontFamily: fonts.display,
    fontSize: 16,
    width: 82,
    textAlign: 'center',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: radii.sm,
    borderWidth: 1,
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
