import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  FadeInDown,
  FadeOutLeft,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Feather } from '@expo/vector-icons';
import {
  useContacts,
  useNavigationActions,
  usePreferences,
  useSelectedContactId,
} from '../context/AppContext';
import { ContactWithDetails, GiftTag, GiftTagType } from '../types/index';
import { GiftStatusSwitch } from '../ui/GiftStatusSwitch';
import { PressableScale } from '../ui/PressableScale';
import { formatEventDate } from '../ui/ContactRow';
import { haptic } from '../ui/haptics';
import { formatContactReminderSummary, getComposerPlaceholder, getTierLabel } from '../ui/labels';
import { getZodiacName } from '../utils/astrology';
import { Language } from '../utils/i18n';
import { AddContactModal } from '../ui/AddContactModal';
import { EditContactModal } from '../ui/EditContactModal';
import { CalendarImportModal } from '../ui/CalendarImportModal';
import { CulturalCatalogModal } from '../ui/CulturalCatalogModal';
import { ThemeColors, fonts, hairlineWidth, space, type } from '../ui/theme';

const DirectoryRow = React.memo<{
  item: ContactWithDetails;
  colors: ThemeColors;
  language: Language;
  anniversaryLabel: string;
  specialLabel: string;
  onSelect: (id: string) => void;
}>(({ item, colors, language, anniversaryLabel, specialLabel, onSelect }) => {
  const handlePress = useCallback(() => {
    haptic('light');
    onSelect(item.id);
  }, [item.id, onSelect]);

  return (
    <Pressable
      onPress={handlePress}
      unstable_pressDelay={50}
      style={({ pressed }) => [
        styles.directoryRow,
        { borderBottomColor: colors.hairline },
        pressed && { opacity: 0.65 },
      ]}
    >
      <View style={{ flex: 1, paddingRight: space.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <Text style={[type.title, { color: colors.ink, flexShrink: 1 }]} numberOfLines={1}>
            {item.name}
          </Text>
          {item.event_type && item.event_type !== 'birthday' && (
            <Text style={[styles.eventBadge, { color: colors.accent, borderColor: colors.accent }]}>
              {item.event_type === 'anniversary' ? anniversaryLabel : specialLabel}
            </Text>
          )}
        </View>
        <Text style={[type.meta, { marginTop: 3, color: colors.inkMuted }]} numberOfLines={1}>
          {formatEventDate(item.next_birthday_date, language)}
          <Text style={{ color: colors.inkFaint }}>{'   ·   '}</Text>
          {getTierLabel(item.priority_tier, language)}
          {item.zodiac_sign && (
            <>
              <Text style={{ color: colors.inkFaint }}>{'   ·   '}</Text>
              {item.zodiac_sign.symbol} {getZodiacName(item.zodiac_sign.name, language)}
            </>
          )}
        </Text>
      </View>
      <Feather name="chevron-right" size={18} color={colors.inkFaint} />
    </Pressable>
  );
});

const ContactsDirectory: React.FC<{ hidden: boolean }> = React.memo(({ hidden }) => {
  const { contacts } = useContacts();
  const { selectContact } = useNavigationActions();
  const { colors, language, t } = usePreferences();

  const [searchQuery, setSearchQuery] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isCalendarImportOpen, setIsCalendarImportOpen] = useState(false);
  const [isCulturalCatalogOpen, setIsCulturalCatalogOpen] = useState(false);

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter((c) => c.name.toLowerCase().includes(q));
  }, [contacts, searchQuery]);

  const anniversaryLabel = t('anniversaryBadge');
  const specialLabel = t('specialBadge');

  const keyExtractor = useCallback((item: ContactWithDetails) => item.id, []);

  const renderItem = useCallback(
    ({ item }: { item: ContactWithDetails }) => (
      <DirectoryRow
        item={item}
        colors={colors}
        language={language}
        anniversaryLabel={anniversaryLabel}
        specialLabel={specialLabel}
        onSelect={selectContact}
      />
    ),
    [colors, language, anniversaryLabel, specialLabel, selectContact]
  );

  const emptyElement = useMemo(
    () => (
      <Text style={[styles.empty, { marginTop: space.xl, color: colors.inkFaint }]}>
        {searchQuery ? t('noMatchingContact') : t('noContactsYet')}
      </Text>
    ),
    [colors.inkFaint, searchQuery, t]
  );

  return (
    <View
      pointerEvents={hidden ? 'none' : 'auto'}
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      style={[styles.screen, hidden && styles.hiddenLayer]}
    >
      <SafeAreaView style={[styles.screen, { backgroundColor: colors.canvas }]} edges={['top', 'left', 'right']}>
        <View style={[styles.content, { flex: 1, paddingBottom: 0 }]}>
          <Text style={[type.eyebrow, { color: colors.inkMuted }]}>
            {t('contactsEyebrow', { count: contacts.length })}
          </Text>
          <Text style={[type.display, { marginTop: space.xs, color: colors.ink }]}>
            {t('contactsTitle')}
          </Text>

          {/* Arama Kutusu */}
          <View style={[styles.searchWrap, { backgroundColor: colors.bone }]}>
            <Feather name="search" size={16} color={colors.inkFaint} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={t('searchNamePlaceholder')}
              placeholderTextColor={colors.inkFaint}
              selectionColor={colors.accent}
              clearButtonMode="while-editing"
              style={[styles.searchInput, { color: colors.ink }]}
            />
            {searchQuery ? (
              <PressableScale onPress={() => setSearchQuery('')} hitSlop={8}>
                <Feather name="x" size={16} color={colors.inkFaint} />
              </PressableScale>
            ) : null}
          </View>

          {/* Hızlı İşlemler: Takvimden Aktar & Özel Günler */}
          <View style={styles.quickActionsBar}>
            <PressableScale
              onPress={() => {
                haptic('light');
                setIsCalendarImportOpen(true);
              }}
              style={[styles.quickActionPill, { backgroundColor: colors.bone, borderColor: colors.hairline }]}
            >
              <Feather name="download-cloud" size={13} color={colors.accent} />
              <Text style={[styles.quickActionText, { color: colors.ink }]}>
                {t('importFromCalendar')}
              </Text>
            </PressableScale>

            <PressableScale
              onPress={() => {
                haptic('light');
                setIsCulturalCatalogOpen(true);
              }}
              style={[styles.quickActionPill, { backgroundColor: colors.bone, borderColor: colors.hairline }]}
            >
              <Feather name="gift" size={13} color={colors.accent} />
              <Text style={[styles.quickActionText, { color: colors.ink }]}>
                {t('specialDays')}
              </Text>
            </PressableScale>
          </View>

          <FlatList
            data={filteredContacts}
            keyExtractor={keyExtractor}
            renderItem={renderItem}
            ListEmptyComponent={emptyElement}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 110, paddingTop: space.sm }}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={12}
            maxToRenderPerBatch={10}
            windowSize={5}
            removeClippedSubviews={Platform.OS === 'android'}
          />

          {/* FAB: Yeni kişi ekle */}
          <View style={styles.fabWrap} pointerEvents="box-none">
            <PressableScale
              onPress={() => setIsAddModalOpen(true)}
              hapticProfile="medium"
              style={[styles.fab, { backgroundColor: colors.ink }]}
              accessibilityRole="button"
              accessibilityLabel={t('newContact')}
            >
              <Feather name="plus" size={18} color={colors.canvas} />
              <Text style={[styles.fabText, { color: colors.canvas }]}>{t('newContact')}</Text>
            </PressableScale>
          </View>
        </View>

        {isAddModalOpen && (
          <AddContactModal
            visible={isAddModalOpen}
            onClose={() => setIsAddModalOpen(false)}
          />
        )}
        {isCalendarImportOpen && (
          <CalendarImportModal
            visible={isCalendarImportOpen}
            onClose={() => setIsCalendarImportOpen(false)}
          />
        )}
        {isCulturalCatalogOpen && (
          <CulturalCatalogModal
            visible={isCulturalCatalogOpen}
            onClose={() => setIsCulturalCatalogOpen(false)}
          />
        )}
      </SafeAreaView>
    </View>
  );
});

const ContactDetailView: React.FC<{ contact: ContactWithDetails }> = React.memo(({ contact: c }) => {
  const {
    updateContactSizes,
    addTag,
    removeTag,
    cycleGiftStatus,
    deleteContact,
    addGiftHistoryItem,
    deleteGiftHistoryItem,
  } = useContacts();
  const { selectContact } = useNavigationActions();
  const { colors, language, t } = usePreferences();
  const insets = useSafeAreaInsets();

  const [editingSizes, setEditingSizes] = useState(false);
  const [clothingInput, setClothingInput] = useState(c.clothing_size ?? '');
  const [shoesInput, setShoesInput] = useState(c.shoe_size ?? '');
  const [draft, setDraft] = useState('');
  const [draftUrl, setDraftUrl] = useState('');
  const [showUrlInput, setShowUrlInput] = useState(false);
  const [draftType, setDraftType] = useState<GiftTagType>(
    (c.buy_gift ?? 1) === 1 ? 'wishlist_item' : 'like'
  );
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  // Geçmiş hediye ekleme paneli
  const [showAddHistory, setShowAddHistory] = useState(false);
  const [histYear, setHistYear] = useState(String(new Date().getFullYear() - 1));
  const [histTitle, setHistTitle] = useState('');
  const [histPrice, setHistPrice] = useState('');

  const enterOpacity = useSharedValue(0);
  useEffect(() => {
    enterOpacity.value = withTiming(1, {
      duration: 120,
      easing: Easing.out(Easing.quad),
    });
  }, [enterOpacity]);

  const detailEnterStyle = useAnimatedStyle(() => ({
    opacity: enterOpacity.value,
  }));

  const composerTypes: { key: GiftTagType; label: string }[] = useMemo(
    () => [
      { key: 'wishlist_item', label: t('giftIdeaTab') },
      { key: 'like', label: t('likeTab') },
      { key: 'dislike', label: t('dislikeTab') },
    ],
    [t]
  );

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => setIsKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setIsKeyboardVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    setClothingInput(c.clothing_size ?? '');
    setShoesInput(c.shoe_size ?? '');
  }, [c.id, c.clothing_size, c.shoe_size]);

  const isGiftActive = (c.buy_gift ?? 1) === 1;

  const availableComposerTypes = useMemo(() => {
    if (!isGiftActive) {
      return composerTypes.filter((ct) => ct.key !== 'wishlist_item');
    }
    return composerTypes;
  }, [isGiftActive, composerTypes]);

  useEffect(() => {
    if (!isGiftActive && draftType === 'wishlist_item') {
      setDraftType('like');
    }
  }, [isGiftActive, draftType]);

  const tagsOf = (tagType: GiftTagType) => (c.gift_tags || []).filter((g) => g.type === tagType);
  const days = c.days_until_next_birthday ?? 0;
  const imminent = days <= 7;

  const eventLabel =
    c.event_type === 'anniversary'
      ? (language === 'en' ? 'anniversary' : 'yıldönümü')
      : c.event_type === 'special'
      ? (language === 'en' ? 'special day' : 'özel gün')
      : (language === 'en' ? 'birthday' : 'doğum günü');

  const saveSizes = async () => {
    try {
      await updateContactSizes(c.id, clothingInput, shoesInput);
      haptic('success');
      setEditingSizes(false);
    } catch (e) {
      haptic('medium');
      Alert.alert(language === 'en' ? 'Could not save' : 'Kaydedilemedi', e instanceof Error ? e.message : String(e));
    }
  };

  const submitDraft = async () => {
    if (!draft.trim()) {
      haptic('medium');
      return;
    }
    try {
      await addTag(c.id, draftType, draft, draftUrl.trim() || null);
      haptic('light');
      setDraft('');
      setDraftUrl('');
      setShowUrlInput(false);
    } catch (e) {
      haptic('medium');
      Alert.alert(language === 'en' ? 'Could not add' : 'Eklenemedi', e instanceof Error ? e.message : String(e));
    }
  };

  const handleAddHistory = async () => {
    if (!histTitle.trim()) {
      haptic('medium');
      Alert.alert(
        language === 'en' ? 'Missing info' : 'Eksik bilgi',
        language === 'en' ? 'Gift name is required.' : 'Hediye başlığı gerekli.'
      );
      return;
    }
    try {
      const yr = parseInt(histYear, 10) || new Date().getFullYear();
      const pr = histPrice.trim() ? parseFloat(histPrice.replace(',', '.')) : null;
      await addGiftHistoryItem(c.id, yr, histTitle.trim(), isNaN(pr as number) ? null : pr);
      haptic('success');
      setHistTitle('');
      setHistPrice('');
      setShowAddHistory(false);
    } catch (e) {
      haptic('medium');
      Alert.alert(language === 'en' ? 'Error' : 'Hata', e instanceof Error ? e.message : String(e));
    }
  };

  const confirmDelete = () => {
    haptic('medium');
    Alert.alert(
      t('deleteConfirmTitle', { name: c.name }),
      t('deleteConfirmMsg'),
      [
        { text: t('cancel'), style: 'cancel' },
        {
          text: t('delete'),
          style: 'destructive',
          onPress: async () => {
            await deleteContact(c.id);
            selectContact(null);
          },
        },
      ]
    );
  };

  const openUrl = async (url: string | null) => {
    if (!url) return;
    try {
      const validUrl = url.startsWith('http://') || url.startsWith('https://') ? url : `https://${url}`;
      await Linking.openURL(validUrl);
    } catch {
      Alert.alert(language === 'en' ? 'Could not open' : 'Açılamadı', (language === 'en' ? 'Cannot open link: ' : 'Bağlantı açılamıyor: ') + url);
    }
  };

  const composerBottomPadding = isKeyboardVisible
    ? space.xs
    : (insets.bottom > 0 ? insets.bottom : space.sm);

  // Bütçe hesabı
  const hasBudget = c.target_budget != null && !isNaN(Number(c.target_budget)) && Number(c.target_budget) > 0;
  const spent = Number(c.spent_amount) || 0;
  const targetBudgetNum = Number(c.target_budget) || 1;
  const budgetRatio = hasBudget ? Math.min(1, Math.max(0, spent / targetBudgetNum)) : 0;

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.canvas, zIndex: 10 }, detailEnterStyle]}>
      <SafeAreaView style={[styles.screen, { backgroundColor: colors.canvas }]} edges={['top', 'left', 'right']}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView
            contentContainerStyle={[styles.content, { paddingBottom: isKeyboardVisible ? space.xxl : space.xl }]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            showsVerticalScrollIndicator={false}
          >
            {/* Üst Navigasyon & Düzenle Butonu */}
            <View style={styles.topNavRow}>
              <BackLink onPress={() => selectContact(null)} label={t('backToContacts')} color={colors.ink} />
              <PressableScale
                onPress={() => setIsEditModalOpen(true)}
                hitSlop={12}
                style={[styles.editBtn, { borderColor: colors.hairline }]}
              >
                <Feather name="edit-2" size={14} color={colors.ink} />
                <Text style={[styles.editBtnText, { color: colors.ink }]}>{t('edit')}</Text>
              </PressableScale>
            </View>

            {/* Kimlik & Burç */}
            <View style={{ marginTop: space.xl }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.sm }}>
                <Text style={[type.eyebrow, { color: colors.inkMuted }]}>
                  {getTierLabel(c.priority_tier, language)}  ·  {formatEventDate(c.next_birthday_date, language)}
                </Text>
                {c.zodiac_sign?.symbol && c.zodiac_sign?.name ? (
                  <Text style={[type.eyebrow, { color: colors.accent }]}>
                    ·  {c.zodiac_sign.symbol} {getZodiacName(c.zodiac_sign.name, language)}
                  </Text>
                ) : null}
              </View>
              <Text style={[type.display, { marginTop: space.sm, color: colors.ink }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>
                {c.name}
              </Text>
            </View>

            {/* Gün sayısı ve yaş */}
            <View style={styles.figures}>
              <View style={styles.figure}>
                {days === 0 ? (
                  <Text style={[styles.bigNumber, { color: colors.accent, fontStyle: 'italic', fontSize: 40 }]}>{t('today')}</Text>
                ) : (
                  <Text style={[styles.bigNumber, { color: colors.ink }, imminent && { color: colors.accent }]}>{days}</Text>
                )}
                <Text style={[styles.figureLabel, { color: colors.inkMuted }]}>{days === 0 ? eventLabel : t('daysLeft')}</Text>
              </View>
              <View style={[styles.vRule, { backgroundColor: colors.hairline }]} />
              <View style={styles.figure}>
                <Text style={[styles.bigNumber, { color: colors.ink }]}>{c.upcoming_age ?? '—'}</Text>
                <Text style={[styles.figureLabel, { color: colors.inkMuted }]}>
                  {c.upcoming_age != null
                    ? c.event_type === 'anniversary'
                      ? t('upcomingAnniversary', { age: c.upcoming_age })
                      : t('upcomingAgeTurns', { age: c.upcoming_age })
                    : t('ageUnknown')}
                </Text>
              </View>
            </View>

            {/* Bütçe Kartı */}
            {isGiftActive && hasBudget && (
              <View style={[styles.budgetCard, { backgroundColor: colors.bone, borderColor: colors.hairline }]}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={[type.eyebrow, { color: colors.inkMuted }]}>{t('giftBudget')}</Text>
                  <Text style={[styles.budgetNumbers, { color: colors.ink }]}>
                    {spent.toLocaleString(language === 'en' ? 'en-US' : 'tr-TR')} {language === 'en' ? '' : 'TL'} / <Text style={{ color: colors.inkMuted }}>{targetBudgetNum.toLocaleString(language === 'en' ? 'en-US' : 'tr-TR')} {language === 'en' ? '' : 'TL'}</Text>
                  </Text>
                </View>
                <View style={[styles.budgetTrack, { backgroundColor: colors.stone }]}>
                  <View style={[styles.budgetFill, { width: `${budgetRatio * 100}%`, backgroundColor: budgetRatio >= 1 ? colors.accent : colors.ink }]} />
                </View>
              </View>
            )}

            {c.notes ? <Text style={[styles.notes, { color: colors.inkMuted }]}>{c.notes}</Text> : null}

            {/* Hediye durumu */}
            {isGiftActive && (
              <View style={[styles.sectionRow, { borderTopColor: colors.hairline, borderBottomColor: colors.hairline }]}>
                <View>
                  <Text style={[type.eyebrow, { color: colors.inkMuted }]}>{t('giftStatus')}</Text>
                  <Text style={[type.meta, { marginTop: 4, color: colors.inkMuted }]}>{t('tapToCycle')}</Text>
                </View>
                <GiftStatusSwitch status={c.gift_status} onCycle={() => cycleGiftStatus(c.id)} />
              </View>
            )}

            {/* Hatırlatma Planı */}
            <PressableScale
              inScrollView
              onPress={() => {
                haptic('light');
                setIsEditModalOpen(true);
              }}
              style={[
                styles.sectionRow,
                {
                  borderTopWidth: isGiftActive ? 0 : hairlineWidth,
                  borderTopColor: colors.hairline,
                  borderBottomColor: colors.hairline,
                },
              ]}
            >
              <View style={{ flex: 1, paddingRight: space.md }}>
                <Text style={[type.eyebrow, { color: colors.inkMuted }]}>
                  {language === 'en' ? 'Reminder Schedule' : 'Hatırlatma Planı'}
                </Text>
                <Text style={[type.meta, { marginTop: 4, color: colors.ink }]}>
                  {formatContactReminderSummary(c, language)}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Feather name="bell" size={14} color={colors.accent} />
                <Feather name="chevron-right" size={16} color={colors.inkFaint} />
              </View>
            </PressableScale>

            {/* Bedenler */}
            {isGiftActive && (
              <>
                <View style={[styles.sectionHead, { borderBottomColor: colors.hairline }]}>
                  <Text style={[type.eyebrow, { color: colors.inkMuted }]}>{t('sizes')}</Text>
                  <PressableScale
                    onPress={() => (editingSizes ? saveSizes() : setEditingSizes(true))}
                    hapticProfile={editingSizes ? 'none' : 'light'}
                    hitSlop={12}
                  >
                    <Text style={[styles.action, { color: colors.accent }]}>{editingSizes ? t('save') : t('edit')}</Text>
                  </PressableScale>
                </View>
                {editingSizes ? (
                  <View style={styles.sizeEdit}>
                    <SizeInput label={t('topSize')} value={clothingInput} onChangeText={setClothingInput} placeholder="L" colors={colors} />
                    <SizeInput label={t('shoeSize')} value={shoesInput} onChangeText={setShoesInput} placeholder="43" colors={colors} />
                  </View>
                ) : (
                  <Text style={[styles.sizes, { color: colors.ink }]}>
                    <Text style={[styles.sizeKey, { color: colors.inkMuted }]}>{t('topSize').toUpperCase()} </Text>
                    {c.clothing_size || '—'}
                    <Text style={[styles.sizeSep, { color: colors.inkFaint }]}>{'   •   '}</Text>
                    <Text style={[styles.sizeKey, { color: colors.inkMuted }]}>{t('shoes').toUpperCase()} </Text>
                    {c.shoe_size || '—'}
                  </Text>
                )}
              </>
            )}

            {/* Hediye Fikirleri (Bağlantı Açılabilir) */}
            {isGiftActive && (
              <TagSection
                title={t('giftIdeas')}
                tags={tagsOf('wishlist_item')}
                empty={t('noGiftIdeas')}
                onRemove={removeTag}
                onOpenUrl={openUrl}
                colors={colors}
                t={t}
              />
            )}
            <TagSection
              title={t('likes')}
              tags={tagsOf('like')}
              empty={t('noLikes')}
              onRemove={removeTag}
              colors={colors}
              t={t}
            />
            <TagSection
              title={t('dislikes')}
              tags={tagsOf('dislike')}
              empty={t('noDislikes')}
              onRemove={removeTag}
              colors={colors}
              t={t}
            />

            {/* Geçmiş Yıllar Hediyeleri */}
            {isGiftActive && (
              <View style={{ marginTop: space.xl }}>
                <View style={[styles.sectionHead, { borderBottomColor: colors.hairline }]}>
                  <Text style={[type.eyebrow, { color: colors.inkMuted }]}>{t('pastGifts')}</Text>
                  <PressableScale
                    onPress={() => setShowAddHistory(!showAddHistory)}
                    hitSlop={10}
                  >
                    <Text style={[styles.action, { color: colors.accent }]}>
                      {showAddHistory ? t('close') : t('addPastGift')}
                    </Text>
                  </PressableScale>
                </View>

                {showAddHistory && (
                  <View style={[styles.addHistoryPanel, { backgroundColor: colors.bone, borderColor: colors.hairline }]}>
                    <View style={{ flexDirection: 'row', gap: space.md }}>
                      <TextInput
                        value={histYear}
                        onChangeText={setHistYear}
                        placeholder="2025"
                        placeholderTextColor={colors.inkFaint}
                        keyboardType="numeric"
                        style={[styles.histYearInput, { color: colors.ink, borderBottomColor: colors.ink }]}
                      />
                      <TextInput
                        value={histTitle}
                        onChangeText={setHistTitle}
                        placeholder={t('pastGiftNamePlaceholder')}
                        placeholderTextColor={colors.inkFaint}
                        style={[styles.histTitleInput, { color: colors.ink, borderBottomColor: colors.ink }]}
                      />
                    </View>
                    <View style={{ flexDirection: 'row', gap: space.md, marginTop: space.sm, alignItems: 'center' }}>
                      <TextInput
                        value={histPrice}
                        onChangeText={setHistPrice}
                        placeholder={t('amountPlaceholder')}
                        placeholderTextColor={colors.inkFaint}
                        keyboardType="numeric"
                        style={[styles.histPriceInput, { color: colors.ink, borderBottomColor: colors.ink }]}
                      />
                      <PressableScale
                        onPress={handleAddHistory}
                        style={[styles.histSaveBtn, { backgroundColor: colors.ink }]}
                      >
                        <Text style={[styles.histSaveBtnText, { color: colors.canvas }]}>{t('save')}</Text>
                      </PressableScale>
                    </View>
                  </View>
                )}

                {c.gift_history && c.gift_history.length > 0 ? (
                  c.gift_history.map((hist) => (
                    <View key={hist.id} style={[styles.historyRow, { borderBottomColor: colors.hairline }]}>
                      <Text style={[styles.historyYear, { color: colors.accent }]}>{hist.year}</Text>
                      <View style={{ flex: 1, paddingHorizontal: space.sm }}>
                        <Text style={[styles.historyTitle, { color: colors.ink }]}>{hist.title}</Text>
                        {hist.price != null && !isNaN(Number(hist.price)) && (
                          <Text style={[type.meta, { color: colors.inkMuted, fontSize: 12 }]}>
                            {Number(hist.price).toLocaleString(language === 'en' ? 'en-US' : 'tr-TR')} {language === 'en' ? '' : 'TL'}
                          </Text>
                        )}
                      </View>
                      <PressableScale onPress={() => deleteGiftHistoryItem(hist.id)} hitSlop={10}>
                        <Feather name="trash-2" size={14} color={colors.inkFaint} />
                      </PressableScale>
                    </View>
                  ))
                ) : (
                  <Text style={[styles.empty, { color: colors.inkFaint }]}>{t('noPastGifts')}</Text>
                )}
              </View>
            )}

            {/* Kişiyi Sil */}
            <PressableScale onPress={confirmDelete} hapticProfile="none" style={styles.danger} hitSlop={8}>
              <Text style={[styles.dangerText, { color: colors.accent }]}>{t('deleteContact')}</Text>
            </PressableScale>
            <View style={{ height: space.xl }} />
          </ScrollView>

          {/* Hızlı ekleme Barı */}
          <View style={[styles.composer, { backgroundColor: colors.canvas, borderTopColor: colors.hairline, paddingBottom: composerBottomPadding }]}>
            <View style={styles.composerTypes}>
              {availableComposerTypes.map((item) => (
                <PressableScale key={item.key} onPress={() => setDraftType(item.key)} hapticProfile="selection" scaleTo={0.94} style={styles.composerType}>
                  <Text style={[styles.composerTypeText, { color: colors.inkFaint }, draftType === item.key && { color: colors.ink }]}>
                    {item.label}
                  </Text>
                  <View style={[styles.tierLine, draftType === item.key && { backgroundColor: colors.accent }]} />
                </PressableScale>
              ))}
            </View>

            {draftType === 'wishlist_item' && showUrlInput && (
              <TextInput
                value={draftUrl}
                onChangeText={setDraftUrl}
                placeholder={t('webLinkPlaceholder')}
                placeholderTextColor={colors.inkFaint}
                selectionColor={colors.accent}
                autoCapitalize="none"
                keyboardType="url"
                style={[styles.urlInput, { color: colors.ink, borderBottomColor: colors.hairline }]}
              />
            )}

            <View style={styles.composerRow}>
              {draftType === 'wishlist_item' && (
                <PressableScale
                  onPress={() => setShowUrlInput(!showUrlInput)}
                  hitSlop={8}
                  style={[styles.linkToggle, { backgroundColor: showUrlInput ? colors.bone : 'transparent' }]}
                >
                  <Feather name="link" size={16} color={showUrlInput ? colors.accent : colors.inkFaint} />
                </PressableScale>
              )}
              <TextInput
                value={draft}
                onChangeText={setDraft}
                onSubmitEditing={submitDraft}
                returnKeyType="done"
                placeholder={getComposerPlaceholder(draftType, c.name, language)}
                placeholderTextColor={colors.inkFaint}
                selectionColor={colors.accent}
                style={[styles.composerInput, { color: colors.ink, borderBottomColor: colors.ink }]}
              />
              <PressableScale onPress={submitDraft} hapticProfile="none" hitSlop={10} style={[styles.send, { backgroundColor: colors.ink }]} accessibilityLabel={t('addTagBtn')}>
                <Feather name="arrow-up" size={18} color={colors.canvas} />
              </PressableScale>
            </View>
          </View>
        </KeyboardAvoidingView>

        {isEditModalOpen && (
          <EditContactModal
            visible={isEditModalOpen}
            contact={c}
            onClose={() => setIsEditModalOpen(false)}
          />
        )}
      </SafeAreaView>
    </Animated.View>
  );
});

export const ContactDetailScreen: React.FC = React.memo(() => {
  const { contacts } = useContacts();
  const { colors } = usePreferences();
  const selectedContactId = useSelectedContactId();

  useEffect(() => {
    Keyboard.dismiss();
  }, [selectedContactId]);

  const selectedContact = useMemo(
    () => contacts.find((c) => c.id === selectedContactId) || null,
    [contacts, selectedContactId]
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.canvas }]}>
      <ContactsDirectory hidden={Boolean(selectedContact)} />
      {selectedContact && (
        <ContactDetailView key={selectedContact.id} contact={selectedContact} />
      )}
    </View>
  );
});

const BackLink: React.FC<{ onPress: () => void; label?: string; color: string }> = ({ onPress, label = 'Contacts', color }) => (
  <PressableScale onPress={onPress} hitSlop={12} scaleTo={0.94} style={styles.back} accessibilityRole="button" accessibilityLabel={label}>
    <Feather name="arrow-left" size={18} color={color} />
    <Text style={[styles.backText, { color }]}>{label}</Text>
  </PressableScale>
);

const SizeInput: React.FC<{ label: string; value: string; onChangeText: (t: string) => void; placeholder: string; colors: any }> = ({
  label,
  value,
  onChangeText,
  placeholder,
  colors,
}) => (
  <View style={{ flex: 1 }}>
    <Text style={[styles.sizeKey, { color: colors.inkMuted }]}>{label.toUpperCase()}</Text>
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={colors.inkFaint}
      selectionColor={colors.accent}
      style={[styles.sizeInput, { color: colors.ink, borderBottomColor: colors.ink }]}
    />
  </View>
);

const TagRowItem: React.FC<{
  tag: GiftTag;
  index: number;
  onRemove: (id: string) => void;
  onOpenUrl?: (url: string | null) => void;
  colors: any;
  t: (key: any, params?: any) => string;
}> = ({ tag, index, onRemove, onOpenUrl, colors, t }) => {
  const [expanded, setExpanded] = useState(false);
  const [isExpandable, setIsExpandable] = useState(
    () => tag.title.length > 55 || tag.title.includes('\n')
  );

  useEffect(() => {
    setIsExpandable(tag.title.length > 55 || tag.title.includes('\n'));
  }, [tag.title]);

  const toggleExpand = () => {
    haptic('light');
    setExpanded((prev) => !prev);
  };

  return (
    <Animated.View
      entering={FadeInDown.duration(220)}
      exiting={FadeOutLeft.duration(180)}
      layout={LinearTransition.springify().damping(18)}
      style={[styles.tagRow, { borderBottomColor: colors.hairline }]}
    >
      <Text style={[styles.tagIndex, { color: colors.inkFaint }]}>{String(index + 1).padStart(2, '0')}</Text>
      <View style={{ flex: 1, marginRight: space.md, position: 'relative' }}>
        {/* Hidden measurement text to detect if content exceeds 2 lines on any display */}
        <Text
          style={[
            styles.tagTitle,
            {
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              opacity: 0,
              zIndex: -1,
            },
          ]}
          pointerEvents="none"
          aria-hidden={true}
          onTextLayout={(e) => {
            const lines = e.nativeEvent.lines.length;
            setIsExpandable(lines > 2);
          }}
        >
          {tag.title}
        </Text>

        {/* Visible text - tapping toggles expansion if expandable */}
        <Pressable
          onPress={isExpandable ? toggleExpand : undefined}
          disabled={!isExpandable}
          accessibilityRole={isExpandable ? 'button' : undefined}
          accessibilityLabel={tag.title}
          accessibilityHint={isExpandable ? (expanded ? t('readLess') : t('readMore')) : undefined}
        >
          <Text style={[styles.tagTitle, { color: colors.ink }]} numberOfLines={expanded ? undefined : 2}>
            {tag.title}
          </Text>
        </Pressable>

        {/* WhatsApp-style "Devamını oku" / "Daha az" button */}
        {isExpandable && (
          <PressableScale
            onPress={toggleExpand}
            hapticProfile="light"
            hitSlop={8}
            scaleTo={0.96}
            style={styles.readMoreBtn}
            accessibilityRole="button"
            accessibilityLabel={expanded ? t('readLess') : t('readMore')}
          >
            <Text style={[styles.readMoreText, { color: colors.accent }]}>
              {expanded ? t('readLess') : t('readMore')}
            </Text>
            <Feather
              name={expanded ? 'chevron-up' : 'chevron-down'}
              size={12}
              color={colors.accent}
              style={{ marginTop: 1 }}
            />
          </PressableScale>
        )}

        {typeof tag.url === 'string' && tag.url.trim().length > 0 && (
          <PressableScale onPress={() => onOpenUrl && onOpenUrl(tag.url)} style={styles.tagLinkRow}>
            <Feather name="external-link" size={12} color={colors.accent} />
            <Text style={[styles.tagLinkText, { color: colors.accent }]} numberOfLines={1}>
              {tag.url.replace(/^https?:\/\//, '')}
            </Text>
          </PressableScale>
        )}
      </View>
      <PressableScale
        onPress={() => onRemove(tag.id)}
        hapticProfile="light"
        hitSlop={14}
        scaleTo={0.8}
        style={styles.tagDeleteBtn}
        accessibilityRole="button"
        accessibilityLabel={`${tag.title}`}
      >
        <Feather name="x" size={16} color={colors.inkFaint} />
      </PressableScale>
    </Animated.View>
  );
};

const TagSection: React.FC<{
  title: string;
  tags?: GiftTag[];
  empty: string;
  onRemove: (id: string) => void;
  onOpenUrl?: (url: string | null) => void;
  colors: any;
  t: (key: any, params?: any) => string;
}> = ({ title, tags = [], empty, onRemove, onOpenUrl, colors, t }) => {
  const safeTags = tags || [];
  return (
    <View>
      <View style={[styles.sectionHead, { borderBottomColor: colors.hairline }]}>
        <Text style={[type.eyebrow, { color: colors.inkMuted }]}>{title}</Text>
        <Text style={[styles.count, { color: colors.inkFaint }]}>{safeTags.length}</Text>
      </View>
      {safeTags.length === 0 ? (
        <Text style={[styles.empty, { color: colors.inkFaint }]}>{empty}</Text>
      ) : (
        safeTags.map((tag, i) => (
          <TagRowItem
            key={tag.id}
            tag={tag}
            index={i}
            onRemove={onRemove}
            onOpenUrl={onOpenUrl}
            colors={colors}
            t={t}
          />
        ))
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1 },
  hiddenLayer: { opacity: 0 },
  content: { paddingHorizontal: space.lg, paddingTop: space.lg },
  topNavRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  back: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  backText: { fontFamily: fonts.sans, fontSize: 13, letterSpacing: 0.4 },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderRadius: 4,
  },
  editBtnText: { fontFamily: fonts.sans, fontSize: 12, letterSpacing: 0.4 },
  figures: { flexDirection: 'row', alignItems: 'stretch', marginTop: space.xl },
  figure: { flex: 1 },
  vRule: { width: hairlineWidth, marginHorizontal: space.lg },
  bigNumber: { fontFamily: fonts.serif, fontSize: 72, lineHeight: 78, letterSpacing: -2 },
  figureLabel: { ...type.eyebrow, marginTop: 4 },
  notes: { ...type.body, fontFamily: fonts.serif, fontStyle: 'italic', marginTop: space.xl },
  budgetCard: {
    marginTop: space.lg,
    padding: space.md,
    borderRadius: 6,
    borderWidth: hairlineWidth,
  },
  budgetNumbers: { fontFamily: fonts.serif, fontSize: 15 },
  budgetTrack: { height: 4, borderRadius: 2, marginTop: space.sm, overflow: 'hidden' },
  budgetFill: { height: 4, borderRadius: 2 },
  sectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: space.xl,
    paddingVertical: space.lg,
    borderTopWidth: hairlineWidth,
    borderBottomWidth: hairlineWidth,
  },
  sectionHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: space.xl,
    paddingBottom: space.xs,
    borderBottomWidth: hairlineWidth,
  },
  count: { fontFamily: fonts.sans, fontSize: 12 },
  action: { fontFamily: fonts.sans, fontSize: 12, letterSpacing: 0.3 },
  sizeEdit: { flexDirection: 'row', gap: space.lg, marginTop: space.md },
  sizeInput: { fontFamily: fonts.serif, fontSize: 18, borderBottomWidth: 1, paddingVertical: 4 },
  sizes: { fontFamily: fonts.serif, fontSize: 16, marginTop: space.md },
  sizeKey: { fontFamily: fonts.sans, fontSize: 10, letterSpacing: 1.2 },
  sizeSep: { fontSize: 10 },
  tagRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 14,
    borderBottomWidth: hairlineWidth,
  },
  tagIndex: { width: 32, fontFamily: fonts.sans, fontSize: 11, letterSpacing: 1, marginTop: 4 },
  tagTitle: { fontFamily: fonts.serif, fontSize: 17, lineHeight: 22 },
  readMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    marginTop: 6,
    paddingVertical: 2,
  },
  readMoreText: {
    fontFamily: fonts.sans,
    fontSize: 12,
    letterSpacing: 0.3,
    fontWeight: '600',
  },
  tagLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
  },
  tagLinkText: {
    fontFamily: fonts.sans,
    fontSize: 12,
    textDecorationLine: 'underline',
  },
  tagDeleteBtn: {
    marginTop: 3,
  },
  empty: { ...type.meta, marginTop: space.md },
  danger: { marginTop: space.xxl, alignSelf: 'flex-start', paddingVertical: space.sm },
  dangerText: { fontFamily: fonts.sans, fontSize: 13, letterSpacing: 0.4 },
  composer: {
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    borderTopWidth: hairlineWidth,
  },
  composerTypes: { flexDirection: 'row' },
  composerType: { marginRight: space.lg, paddingVertical: space.xs },
  composerTypeText: { fontFamily: fonts.sans, fontSize: 12, letterSpacing: 0.4 },
  tierLine: { height: 2, marginTop: 4, backgroundColor: 'transparent' },
  composerRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.xs },
  linkToggle: {
    padding: 8,
    borderRadius: 4,
  },
  urlInput: {
    fontFamily: fonts.sans,
    fontSize: 13,
    paddingVertical: 6,
    borderBottomWidth: hairlineWidth,
    marginBottom: 4,
  },
  composerInput: { flex: 1, fontFamily: fonts.serif, fontSize: 17, borderBottomWidth: 1, paddingVertical: space.xs },
  send: { width: 34, height: 34, borderRadius: 17, justifyContent: 'center', alignItems: 'center' },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: Platform.OS === 'ios' ? 10 : 6,
    borderRadius: 8,
    marginTop: space.md,
  },
  searchInput: {
    flex: 1,
    fontFamily: fonts.sans,
    fontSize: 14,
    padding: 0,
  },
  quickActionsBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
    marginTop: space.sm,
  },
  quickActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: hairlineWidth,
  },
  quickActionText: {
    fontFamily: fonts.sans,
    fontSize: 12,
    fontWeight: '500',
  },
  directoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    borderBottomWidth: hairlineWidth,
  },
  eventBadge: {
    fontFamily: fonts.sans,
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    borderWidth: 1,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 3,
  },
  fabWrap: {
    position: 'absolute',
    bottom: space.lg,
    right: space.lg,
  },
  fab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: 14,
    borderRadius: 4,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  fabText: { fontFamily: fonts.sans, fontSize: 13, letterSpacing: 0.6 },
  addHistoryPanel: {
    padding: space.md,
    borderRadius: 6,
    borderWidth: hairlineWidth,
    marginTop: space.sm,
    marginBottom: space.sm,
  },
  histYearInput: {
    width: 60,
    fontFamily: fonts.sans,
    fontSize: 14,
    borderBottomWidth: 1,
    paddingVertical: 4,
  },
  histTitleInput: {
    flex: 1,
    fontFamily: fonts.serif,
    fontSize: 15,
    borderBottomWidth: 1,
    paddingVertical: 4,
  },
  histPriceInput: {
    flex: 1,
    fontFamily: fonts.sans,
    fontSize: 14,
    borderBottomWidth: 1,
    paddingVertical: 4,
  },
  histSaveBtn: {
    paddingHorizontal: space.md,
    paddingVertical: 8,
    borderRadius: 4,
  },
  histSaveBtnText: {
    fontFamily: fonts.sans,
    fontSize: 12,
    letterSpacing: 0.4,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: space.sm,
    borderBottomWidth: hairlineWidth,
  },
  historyYear: {
    fontFamily: fonts.sans,
    fontSize: 13,
    fontWeight: '600',
    width: 44,
  },
  historyTitle: {
    fontFamily: fonts.serif,
    fontSize: 14,
  },
});
