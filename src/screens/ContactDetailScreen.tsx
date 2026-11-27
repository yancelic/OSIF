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
import { ContactWithDetails, GiftTag, GiftTagType, ThemeMode } from '../types/index';
import { GiftStatusSwitch } from '../ui/GiftStatusSwitch';
import { PressableScale } from '../ui/PressableScale';
import { SoftAura } from '../ui/SoftAura';
import { formatEventDate } from '../ui/ContactRow';
import { haptic } from '../ui/haptics';
import { formatContactReminderSummary, getComposerPlaceholder, getTierLabel } from '../ui/labels';
import { getZodiacName } from '../utils/astrology';
import { Language } from '../utils/i18n';
import { AddContactModal } from '../ui/AddContactModal';
import { EditContactModal } from '../ui/EditContactModal';
import { CalendarImportModal } from '../ui/CalendarImportModal';
import { CulturalCatalogModal } from '../ui/CulturalCatalogModal';
import {
  ThemeColors,
  fonts,
  getAvatarTone,
  getCardShadow,
  palette,
  radii,
  space,
  type,
} from '../ui/theme';

function getInitials(name: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return `${parts[0].slice(0, 1)}${parts[parts.length - 1].slice(0, 1)}`.toUpperCase();
}

const DirectoryRow = React.memo<{
  item: ContactWithDetails;
  colors: ThemeColors;
  themeMode: ThemeMode;
  cardShadow: ReturnType<typeof getCardShadow>;
  language: Language;
  anniversaryLabel: string;
  specialLabel: string;
  onSelect: (id: string) => void;
}>(({ item, colors, themeMode, cardShadow, language, anniversaryLabel, specialLabel, onSelect }) => {
  const handlePress = useCallback(() => {
    haptic('light');
    onSelect(item.id);
  }, [item.id, onSelect]);

  const avatar = useMemo(
    () => getAvatarTone(item.name, colors, themeMode),
    [item.name, colors, themeMode]
  );

  return (
    <Pressable
      onPress={handlePress}
      unstable_pressDelay={50}
      style={({ pressed }) => [
        styles.directoryCard,
        {
          backgroundColor: colors.surface,
          borderColor: colors.hairline,
        },
        cardShadow,
        pressed && { opacity: 0.72 },
      ]}
    >
      <View style={[styles.rowAvatar, { backgroundColor: avatar.bg }]}>
        <Text style={[styles.rowAvatarText, { color: avatar.fg }]}>{getInitials(item.name)}</Text>
      </View>

      <View style={styles.rowBody}>
        <View style={styles.rowTitleWrap}>
          <Text style={[styles.directoryName, { color: colors.ink }]} numberOfLines={1}>
            {item.name}
          </Text>
          {item.event_type && item.event_type !== 'birthday' && (
            <View style={[styles.eventBadge, { backgroundColor: colors.surfaceBlush }]}>
              <Text style={[styles.eventBadgeText, { color: colors.accent }]}>
                {item.event_type === 'anniversary' ? anniversaryLabel : specialLabel}
              </Text>
            </View>
          )}
        </View>
        <Text style={[styles.directoryMeta, { color: colors.inkMuted }]} numberOfLines={1}>
          {formatEventDate(item.next_birthday_date, language)}
          <Text style={{ color: colors.inkFaint }}>{'  ·  '}</Text>
          {getTierLabel(item.priority_tier, language)}
          {item.zodiac_sign && (
            <>
              <Text style={{ color: colors.inkFaint }}>{'  ·  '}</Text>
              {item.zodiac_sign.symbol} {getZodiacName(item.zodiac_sign.name, language)}
            </>
          )}
        </Text>
      </View>

      <View style={[styles.chevronCircle, { backgroundColor: colors.surfaceSoft }]}>
        <Feather name="chevron-right" size={16} color={colors.inkMuted} />
      </View>
    </Pressable>
  );
});

const ContactsDirectory: React.FC<{ hidden: boolean }> = React.memo(({ hidden }) => {
  const { contacts } = useContacts();
  const { selectContact } = useNavigationActions();
  const { colors, themeMode, language, t } = usePreferences();
  const isDark = themeMode === 'dark';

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

  const cardShadow = useMemo(() => getCardShadow(colors, themeMode), [colors, themeMode]);

  const renderItem = useCallback(
    ({ item }: { item: ContactWithDetails }) => (
      <DirectoryRow
        item={item}
        colors={colors}
        themeMode={themeMode}
        cardShadow={cardShadow}
        language={language}
        anniversaryLabel={anniversaryLabel}
        specialLabel={specialLabel}
        onSelect={selectContact}
      />
    ),
    [colors, themeMode, cardShadow, language, anniversaryLabel, specialLabel, selectContact]
  );

  const emptyElement = useMemo(
    () => (
      <View
        style={[
          styles.emptyDirectoryCard,
          { backgroundColor: colors.surface, borderColor: colors.hairline },
          cardShadow,
        ]}
      >
        <View style={[styles.emptyIconCircle, { backgroundColor: colors.surfaceMint }]}>
          <Feather name="users" size={22} color={isDark ? colors.mint : colors.ink} />
        </View>
        <Text style={[type.meta, { color: colors.inkMuted, textAlign: 'center', marginTop: space.sm }]}>
          {searchQuery ? t('noMatchingContact') : t('noContactsYet')}
        </Text>
      </View>
    ),
    [colors, cardShadow, isDark, searchQuery, t]
  );

  const fabBg = isDark ? colors.mint : colors.accent;
  const fabFg = isDark ? colors.onMint : colors.onAccent;

  return (
    <View
      pointerEvents={hidden ? 'none' : 'auto'}
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      style={[styles.screen, hidden && styles.hiddenLayer]}
    >
      <SafeAreaView style={[styles.screen, { backgroundColor: colors.canvas }]} edges={['top', 'left', 'right']}>
        <SoftAura />
        <View style={[styles.directoryContent, { flex: 1, paddingBottom: 0 }]}>
          <View style={styles.directoryTitleRow}>
            <Text style={[type.display, { color: colors.ink }]}>
              {t('contactsTitle')}
            </Text>
            <View style={[styles.countHeaderPill, { backgroundColor: colors.surfaceMint }]}>
              <Text style={[styles.countHeaderText, { color: isDark ? colors.mint : colors.ink }]}>
                {contacts.length}
              </Text>
            </View>
          </View>

          {/* Yastıksı Arama Kutusu */}
          <View
            style={[
              styles.searchWrap,
              {
                backgroundColor: colors.surface,
                borderColor: colors.borderSoft,
              },
              cardShadow,
            ]}
          >
            <Feather name="search" size={17} color={colors.accent} />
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
              style={[
                styles.quickActionPill,
                { backgroundColor: colors.surfaceMint },
              ]}
            >
              <Feather
                name="download-cloud"
                size={14}
                color={isDark ? colors.mint : colors.ink}
              />
              <Text
                style={[
                  styles.quickActionText,
                  { color: isDark ? colors.mint : colors.ink },
                ]}
              >
                {t('importFromCalendar')}
              </Text>
            </PressableScale>

            <PressableScale
              onPress={() => {
                haptic('light');
                setIsCulturalCatalogOpen(true);
              }}
              style={[
                styles.quickActionPill,
                { backgroundColor: colors.surfaceBlush },
              ]}
            >
              <Feather name="gift" size={14} color={colors.accent} />
              <Text style={[styles.quickActionText, { color: colors.accent }]}>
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
            contentContainerStyle={{ paddingBottom: 100, paddingTop: space.md }}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={12}
            maxToRenderPerBatch={10}
            windowSize={5}
          />

          {/* FAB: Yeni kişi ekle */}
          <View style={styles.fabWrap} pointerEvents="box-none">
            <PressableScale
              onPress={() => setIsAddModalOpen(true)}
              hapticProfile="medium"
              style={[
                styles.fab,
                { backgroundColor: fabBg },
                cardShadow,
              ]}
              accessibilityRole="button"
              accessibilityLabel={t('newContact')}
            >
              <Feather name="plus" size={18} color={fabFg} />
              <Text style={[styles.fabText, { color: fabFg }]}>{t('newContact')}</Text>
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
  const { colors, themeMode, language, t } = usePreferences();
  const isDark = themeMode === 'dark';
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
      duration: 140,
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
  const today = days === 0;
  const imminent = days > 0 && days <= 7;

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
    : (insets.bottom > 0 ? Math.min(insets.bottom, space.sm) : space.sm);

  // Bütçe hesabı
  const hasBudget = c.target_budget != null && !isNaN(Number(c.target_budget)) && Number(c.target_budget) > 0;
  const spent = Number(c.spent_amount) || 0;
  const targetBudgetNum = Number(c.target_budget) || 1;
  const budgetRatio = hasBudget ? Math.min(1, Math.max(0, spent / targetBudgetNum)) : 0;

  const cardShadow = useMemo(() => getCardShadow(colors, themeMode), [colors, themeMode]);
  const avatar = useMemo(
    () => getAvatarTone(c.name, colors, themeMode),
    [c.name, colors, themeMode]
  );

  const countdownTileBg = today
    ? colors.mint
    : imminent
      ? colors.surfaceBlush
      : colors.surfaceMint;

  const countdownNumColor = today
    ? colors.onMint
    : imminent
      ? colors.accent
      : (isDark ? palette.frozenWater : colors.ink);

  const countdownLabelColor = today
    ? colors.onMint
    : imminent
      ? colors.accent
      : colors.inkMuted;

  const sendBg = isDark ? colors.mint : colors.accent;
  const sendFg = isDark ? colors.onMint : colors.onAccent;

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.canvas, zIndex: 10 }, detailEnterStyle]}>
      <SafeAreaView style={[styles.screen, { backgroundColor: colors.canvas }]} edges={['top', 'left', 'right']}>
        <SoftAura />
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView
            contentContainerStyle={[styles.content, { paddingBottom: isKeyboardVisible ? space.xxl : space.xl }]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            showsVerticalScrollIndicator={false}
          >
            {/* Üst Navigasyon & Düzenle Butonu */}
            <View style={styles.topNavRow}>
              <PressableScale
                onPress={() => selectContact(null)}
                hitSlop={10}
                scaleTo={0.95}
                style={[
                  styles.navPillBtn,
                  { backgroundColor: colors.surface, borderColor: colors.hairline },
                  cardShadow,
                ]}
                accessibilityRole="button"
                accessibilityLabel={t('backToContacts')}
              >
                <Feather name="arrow-left" size={16} color={colors.ink} />
                <Text style={[styles.navPillText, { color: colors.ink }]}>{t('backToContacts')}</Text>
              </PressableScale>

              <PressableScale
                onPress={() => setIsEditModalOpen(true)}
                hitSlop={10}
                scaleTo={0.95}
                style={[
                  styles.editPillBtn,
                  { backgroundColor: colors.surfaceBlush },
                ]}
              >
                <Feather name="edit-2" size={14} color={colors.accent} />
                <Text style={[styles.editPillText, { color: colors.accent }]}>{t('edit')}</Text>
              </PressableScale>
            </View>

            {/* Profil Hero Kartı */}
            <View
              style={[
                styles.heroProfileCard,
                { backgroundColor: colors.surface, borderColor: colors.hairline },
                cardShadow,
              ]}
            >
              <View style={styles.heroProfileTop}>
                <View style={[styles.heroAvatar, { backgroundColor: avatar.bg }]}>
                  <Text style={[styles.heroAvatarText, { color: avatar.fg }]}>
                    {getInitials(c.name)}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[styles.heroName, { color: colors.ink }]}
                    numberOfLines={2}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                  >
                    {c.name}
                  </Text>
                  <View style={styles.metaPillsRow}>
                    <View style={[styles.metaPill, { backgroundColor: colors.surfaceSoft }]}>
                      <Text style={[styles.metaPillText, { color: colors.inkMuted }]}>
                        {getTierLabel(c.priority_tier, language)}
                      </Text>
                    </View>
                    <View style={[styles.metaPill, { backgroundColor: colors.surfaceMint }]}>
                      <Text style={[styles.metaPillText, { color: isDark ? colors.mint : colors.ink }]}>
                        {formatEventDate(c.next_birthday_date, language)}
                      </Text>
                    </View>
                    {c.zodiac_sign?.symbol && c.zodiac_sign?.name ? (
                      <View style={[styles.metaPill, { backgroundColor: colors.surfaceBlush }]}>
                        <Text style={[styles.metaPillText, { color: colors.accent }]}>
                          {c.zodiac_sign.symbol} {getZodiacName(c.zodiac_sign.name, language)}
                        </Text>
                      </View>
                    ) : null}
                    {!isGiftActive && (
                      <View style={[styles.metaPill, styles.reminderMetaPill, { backgroundColor: colors.surfaceSoft }]}>
                        <Feather name="bell" size={11} color={colors.inkMuted} />
                        <Text style={[styles.metaPillText, { color: colors.inkMuted }]}>
                          {t('reminderOnlyBadge')}
                        </Text>
                      </View>
                    )}
                  </View>
                </View>
              </View>

              {/* Yumuşak İstatistik Karoları */}
              <View style={styles.statTilesRow}>
                <View style={[styles.statTile, { backgroundColor: countdownTileBg }]}>
                  {today ? (
                    <Text style={[styles.statBigToday, { color: countdownNumColor }]}>{t('today')}</Text>
                  ) : (
                    <Text style={[styles.statBigNum, { color: countdownNumColor }]}>{days}</Text>
                  )}
                  <Text style={[styles.statLabel, { color: countdownLabelColor }]}>
                    {today ? eventLabel : t('daysLeft')}
                  </Text>
                </View>

                <View style={[styles.statTile, { backgroundColor: colors.surfaceSoft }]}>
                  <Text style={[styles.statBigNum, { color: colors.ink }]}>{c.upcoming_age ?? '—'}</Text>
                  <Text style={[styles.statLabel, { color: colors.inkMuted }]}>
                    {c.upcoming_age != null
                      ? c.event_type === 'anniversary'
                        ? t('upcomingAnniversary', { age: c.upcoming_age })
                        : t('upcomingAgeTurns', { age: c.upcoming_age })
                      : t('ageUnknown')}
                  </Text>
                </View>
              </View>
            </View>

            {/* Notlar */}
            {c.notes ? (
              <View
                style={[
                  styles.notesCard,
                  {
                    backgroundColor: colors.surfaceBlush,
                    borderLeftColor: colors.blush,
                  },
                ]}
              >
                <Text style={[styles.notesText, { color: colors.ink }]}>{c.notes}</Text>
              </View>
            ) : null}

            {/* Hediye Durumu & Bütçe Kartı */}
            {isGiftActive && (
              <View
                style={[
                  styles.sectionCard,
                  { backgroundColor: colors.surface, borderColor: colors.hairline },
                  cardShadow,
                ]}
              >
                <View style={styles.giftStatusRow}>
                  <View style={{ flex: 1, paddingRight: space.md }}>
                    <Text style={[type.eyebrow, { color: colors.ink }]}>{t('giftStatus')}</Text>
                    <Text style={[type.meta, { marginTop: 3, color: colors.inkMuted }]}>{t('tapToCycle')}</Text>
                  </View>
                  <GiftStatusSwitch status={c.gift_status} onCycle={() => cycleGiftStatus(c.id)} />
                </View>

                {hasBudget && (
                  <View style={[styles.budgetSubSection, { borderTopColor: colors.hairline }]}>
                    <View style={styles.budgetHeaderRow}>
                      <Text style={[type.eyebrow, { color: colors.inkMuted }]}>{t('giftBudget')}</Text>
                      <Text style={[styles.budgetNumbers, { color: colors.ink }]}>
                        {spent.toLocaleString(language === 'en' ? 'en-US' : 'tr-TR')} {language === 'en' ? '' : 'TL'} /{' '}
                        <Text style={{ color: colors.inkMuted }}>
                          {targetBudgetNum.toLocaleString(language === 'en' ? 'en-US' : 'tr-TR')} {language === 'en' ? '' : 'TL'}
                        </Text>
                      </Text>
                    </View>
                    <View style={[styles.budgetTrack, { backgroundColor: colors.surfaceSoft }]}>
                      <View
                        style={[
                          styles.budgetFill,
                          {
                            width: `${budgetRatio * 100}%`,
                            backgroundColor: budgetRatio >= 1 ? colors.accent : colors.mint,
                          },
                        ]}
                      />
                    </View>
                  </View>
                )}
              </View>
            )}

            {/* Hatırlatma Planı Kartı */}
            <PressableScale
              inScrollView
              onPress={() => {
                haptic('light');
                setIsEditModalOpen(true);
              }}
              style={[
                styles.reminderCard,
                { backgroundColor: colors.surface, borderColor: colors.hairline },
                cardShadow,
              ]}
            >
              <View style={[styles.reminderIconCircle, { backgroundColor: colors.surfaceBlush }]}>
                <Feather name="bell" size={17} color={colors.accent} />
              </View>
              <View style={{ flex: 1, paddingRight: space.sm }}>
                <Text style={[type.eyebrow, { color: colors.ink }]}>
                  {language === 'en' ? 'Reminder Schedule' : 'Hatırlatma Planı'}
                </Text>
                <Text style={[type.meta, { marginTop: 2, color: colors.inkMuted }]}>
                  {formatContactReminderSummary(c, language)}
                </Text>
              </View>
              <View style={[styles.chevronCircle, { backgroundColor: colors.surfaceSoft }]}>
                <Feather name="chevron-right" size={16} color={colors.inkMuted} />
              </View>
            </PressableScale>

            {/* Bedenler Kartı */}
            {isGiftActive && (
              <View
                style={[
                  styles.sectionCard,
                  { backgroundColor: colors.surface, borderColor: colors.hairline },
                  cardShadow,
                ]}
              >
                <View style={styles.cardHeaderRow}>
                  <Text style={[type.eyebrow, { color: colors.ink }]}>{t('sizes')}</Text>
                  <PressableScale
                    inScrollView
                    onPress={() => (editingSizes ? saveSizes() : setEditingSizes(true))}
                    hapticProfile={editingSizes ? 'none' : 'light'}
                    hitSlop={10}
                    style={[
                      styles.smallActionPill,
                      {
                        backgroundColor: editingSizes
                          ? (isDark ? colors.mint : colors.accent)
                          : colors.surfaceSoft,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.smallActionText,
                        {
                          color: editingSizes
                            ? (isDark ? colors.onMint : colors.onAccent)
                            : colors.accent,
                        },
                      ]}
                    >
                      {editingSizes ? t('save') : t('edit')}
                    </Text>
                  </PressableScale>
                </View>

                {editingSizes ? (
                  <View style={styles.sizeEditRow}>
                    <SizeInput
                      label={t('topSize')}
                      value={clothingInput}
                      onChangeText={setClothingInput}
                      placeholder="L"
                      colors={colors}
                    />
                    <SizeInput
                      label={t('shoes')}
                      value={shoesInput}
                      onChangeText={setShoesInput}
                      placeholder="43"
                      colors={colors}
                    />
                  </View>
                ) : (
                  <View style={styles.sizeChipsRow}>
                    <View style={[styles.sizeChip, { backgroundColor: colors.surfaceSoft }]}>
                      <Text style={[styles.sizeChipLabel, { color: colors.inkMuted }]}>{t('topSize')}</Text>
                      <Text style={[styles.sizeChipValue, { color: colors.ink }]}>
                        {c.clothing_size || '—'}
                      </Text>
                    </View>
                    <View style={[styles.sizeChip, { backgroundColor: colors.surfaceSoft }]}>
                      <Text style={[styles.sizeChipLabel, { color: colors.inkMuted }]}>{t('shoes')}</Text>
                      <Text style={[styles.sizeChipValue, { color: colors.ink }]}>
                        {c.shoe_size || '—'}
                      </Text>
                    </View>
                  </View>
                )}
              </View>
            )}

            {/* Hediye Fikirleri (Bağlantı Açılabilir) */}
            {isGiftActive && (
              <TagSection
                title={t('giftIdeas')}
                dotColor={palette.tropicalMint}
                tags={tagsOf('wishlist_item')}
                empty={t('noGiftIdeas')}
                onRemove={removeTag}
                onOpenUrl={openUrl}
                colors={colors}
                cardShadow={cardShadow}
                t={t}
              />
            )}
            <TagSection
              title={t('likes')}
              dotColor={palette.blushPop}
              tags={tagsOf('like')}
              empty={t('noLikes')}
              onRemove={removeTag}
              colors={colors}
              cardShadow={cardShadow}
              t={t}
            />
            <TagSection
              title={t('dislikes')}
              dotColor={colors.accent}
              tags={tagsOf('dislike')}
              empty={t('noDislikes')}
              onRemove={removeTag}
              colors={colors}
              cardShadow={cardShadow}
              t={t}
            />

            {/* Geçmiş Yıllar Hediyeleri Kartı */}
            {isGiftActive && (
              <View
                style={[
                  styles.sectionCard,
                  { backgroundColor: colors.surface, borderColor: colors.hairline },
                  cardShadow,
                ]}
              >
                <View style={styles.cardHeaderRow}>
                  <Text style={[type.eyebrow, { color: colors.ink }]}>{t('pastGifts')}</Text>
                  <PressableScale
                    inScrollView
                    onPress={() => setShowAddHistory(!showAddHistory)}
                    hitSlop={10}
                    style={[styles.smallActionPill, { backgroundColor: colors.surfaceBlush }]}
                  >
                    <Text style={[styles.smallActionText, { color: colors.accent }]}>
                      {showAddHistory ? t('close') : t('addPastGift')}
                    </Text>
                  </PressableScale>
                </View>

                {showAddHistory && (
                  <View style={[styles.addHistoryPanel, { backgroundColor: colors.surfaceSoft }]}>
                    <View style={{ flexDirection: 'row', gap: space.sm }}>
                      <TextInput
                        value={histYear}
                        onChangeText={setHistYear}
                        placeholder="2025"
                        placeholderTextColor={colors.inkFaint}
                        keyboardType="numeric"
                        style={[
                          styles.histFilledInput,
                          styles.histYearInput,
                          { backgroundColor: colors.surface, color: colors.ink, borderColor: colors.borderSoft },
                        ]}
                      />
                      <TextInput
                        value={histTitle}
                        onChangeText={setHistTitle}
                        placeholder={t('pastGiftNamePlaceholder')}
                        placeholderTextColor={colors.inkFaint}
                        style={[
                          styles.histFilledInput,
                          { flex: 1, backgroundColor: colors.surface, color: colors.ink, borderColor: colors.borderSoft },
                        ]}
                      />
                    </View>
                    <View style={{ flexDirection: 'row', gap: space.sm, marginTop: space.sm, alignItems: 'center' }}>
                      <TextInput
                        value={histPrice}
                        onChangeText={setHistPrice}
                        placeholder={t('amountPlaceholder')}
                        placeholderTextColor={colors.inkFaint}
                        keyboardType="numeric"
                        style={[
                          styles.histFilledInput,
                          { flex: 1, backgroundColor: colors.surface, color: colors.ink, borderColor: colors.borderSoft },
                        ]}
                      />
                      <PressableScale
                        inScrollView
                        onPress={handleAddHistory}
                        style={[
                          styles.histSaveBtn,
                          { backgroundColor: isDark ? colors.mint : colors.accent },
                        ]}
                      >
                        <Text
                          style={[
                            styles.histSaveBtnText,
                            { color: isDark ? colors.onMint : colors.onAccent },
                          ]}
                        >
                          {t('save')}
                        </Text>
                      </PressableScale>
                    </View>
                  </View>
                )}

                {c.gift_history && c.gift_history.length > 0 ? (
                  <View style={{ marginTop: space.sm }}>
                    {c.gift_history.map((hist, idx) => (
                      <View
                        key={hist.id}
                        style={[
                          styles.historyRow,
                          idx < (c.gift_history?.length ?? 0) - 1 && {
                            borderBottomWidth: 1,
                            borderBottomColor: colors.hairline,
                          },
                        ]}
                      >
                        <View style={[styles.historyYearBadge, { backgroundColor: colors.surfaceBlush }]}>
                          <Text style={[styles.historyYearText, { color: colors.accent }]}>{hist.year}</Text>
                        </View>
                        <View style={{ flex: 1, paddingHorizontal: space.sm }}>
                          <Text style={[styles.historyTitle, { color: colors.ink }]}>{hist.title}</Text>
                          {hist.price != null && !isNaN(Number(hist.price)) && (
                            <Text style={[type.meta, { color: colors.inkMuted, fontSize: 12 }]}>
                              {Number(hist.price).toLocaleString(language === 'en' ? 'en-US' : 'tr-TR')} {language === 'en' ? '' : 'TL'}
                            </Text>
                          )}
                        </View>
                        <PressableScale inScrollView onPress={() => deleteGiftHistoryItem(hist.id)} hitSlop={10}>
                          <Feather name="trash-2" size={15} color={colors.inkFaint} />
                        </PressableScale>
                      </View>
                    ))}
                  </View>
                ) : (
                  <Text style={[styles.emptyInCard, { color: colors.inkFaint }]}>{t('noPastGifts')}</Text>
                )}
              </View>
            )}

            {/* Kişiyi Sil */}
            <PressableScale
              inScrollView
              onPress={confirmDelete}
              hapticProfile="none"
              style={[styles.dangerPill, { backgroundColor: colors.accentSoft }]}
              hitSlop={8}
            >
              <Feather name="trash-2" size={14} color={colors.accent} />
              <Text style={[styles.dangerText, { color: colors.accent }]}>{t('deleteContact')}</Text>
            </PressableScale>
            <View style={{ height: space.lg }} />
          </ScrollView>

          {/* Yüzen Yumuşak Hızlı Ekleme Barı */}
          <View
            style={[
              styles.composer,
              {
                backgroundColor: colors.surface,
                borderTopColor: colors.hairline,
                shadowColor: colors.shadow,
                paddingBottom: composerBottomPadding,
              },
              isDark ? styles.composerShadowDark : styles.composerShadowLight,
            ]}
          >
            <View style={styles.composerTypes}>
              {availableComposerTypes.map((item) => {
                const active = draftType === item.key;
                return (
                  <PressableScale
                    key={item.key}
                    onPress={() => setDraftType(item.key)}
                    hapticProfile="selection"
                    scaleTo={0.95}
                    style={[
                      styles.composerTypePill,
                      {
                        backgroundColor: active ? colors.surfaceBlush : colors.surfaceSoft,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.composerTypeText,
                        {
                          color: active ? colors.accent : colors.inkMuted,
                          fontFamily: active ? fonts.sansSemi : fonts.sansMedium,
                        },
                      ]}
                    >
                      {item.label}
                    </Text>
                  </PressableScale>
                );
              })}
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
                style={[
                  styles.urlInput,
                  {
                    backgroundColor: colors.surfaceSoft,
                    color: colors.ink,
                    borderColor: colors.borderSoft,
                  },
                ]}
              />
            )}

            <View style={styles.composerRow}>
              {draftType === 'wishlist_item' && (
                <PressableScale
                  onPress={() => setShowUrlInput(!showUrlInput)}
                  hitSlop={8}
                  style={[
                    styles.linkToggle,
                    { backgroundColor: showUrlInput ? colors.surfaceBlush : colors.surfaceSoft },
                  ]}
                >
                  <Feather name="link" size={16} color={showUrlInput ? colors.accent : colors.inkMuted} />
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
                style={[
                  styles.composerInput,
                  {
                    backgroundColor: colors.surfaceSoft,
                    color: colors.ink,
                  },
                ]}
              />
              <PressableScale
                onPress={submitDraft}
                hapticProfile="none"
                hitSlop={10}
                style={[styles.send, { backgroundColor: sendBg }]}
                accessibilityLabel={t('addTagBtn')}
              >
                <Feather name="arrow-up" size={18} color={sendFg} />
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

const SizeInput: React.FC<{
  label: string;
  value: string;
  onChangeText: (t: string) => void;
  placeholder: string;
  colors: ThemeColors;
}> = ({ label, value, onChangeText, placeholder, colors }) => (
  <View style={{ flex: 1 }}>
    <Text style={[styles.sizeInputLabel, { color: colors.inkMuted }]}>{label}</Text>
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={colors.inkFaint}
      selectionColor={colors.accent}
      style={[
        styles.sizeInput,
        {
          backgroundColor: colors.surfaceSoft,
          color: colors.ink,
          borderColor: colors.borderSoft,
        },
      ]}
    />
  </View>
);

const TagRowItem: React.FC<{
  tag: GiftTag;
  dotColor: string;
  isLast: boolean;
  onRemove: (id: string) => void;
  onOpenUrl?: (url: string | null) => void;
  colors: ThemeColors;
  t: (key: any, params?: any) => string;
}> = ({ tag, dotColor, isLast, onRemove, onOpenUrl, colors, t }) => {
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
      style={[
        styles.tagRow,
        !isLast && { borderBottomWidth: 1, borderBottomColor: colors.hairline },
      ]}
    >
      <View style={[styles.tagDot, { backgroundColor: dotColor }]} />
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

        {isExpandable && (
          <PressableScale
            inScrollView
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
          <PressableScale
            inScrollView
            onPress={() => onOpenUrl && onOpenUrl(tag.url)}
            style={[styles.tagLinkChip, { backgroundColor: colors.surfaceSoft }]}
          >
            <Feather name="external-link" size={12} color={colors.accent} />
            <Text style={[styles.tagLinkText, { color: colors.accent }]} numberOfLines={1}>
              {tag.url.replace(/^https?:\/\//, '')}
            </Text>
          </PressableScale>
        )}
      </View>
      <PressableScale
        inScrollView
        onPress={() => onRemove(tag.id)}
        hapticProfile="light"
        hitSlop={12}
        scaleTo={0.85}
        style={[styles.tagDeleteBtn, { backgroundColor: colors.surfaceSoft }]}
        accessibilityRole="button"
        accessibilityLabel={`${tag.title}`}
      >
        <Feather name="x" size={13} color={colors.inkMuted} />
      </PressableScale>
    </Animated.View>
  );
};

const TagSection: React.FC<{
  title: string;
  dotColor: string;
  tags?: GiftTag[];
  empty: string;
  onRemove: (id: string) => void;
  onOpenUrl?: (url: string | null) => void;
  colors: ThemeColors;
  cardShadow: ReturnType<typeof getCardShadow>;
  t: (key: any, params?: any) => string;
}> = ({ title, dotColor, tags = [], empty, onRemove, onOpenUrl, colors, cardShadow, t }) => {
  const safeTags = tags || [];
  return (
    <View
      style={[
        styles.sectionCard,
        { backgroundColor: colors.surface, borderColor: colors.hairline },
        cardShadow,
      ]}
    >
      <View style={styles.cardHeaderRow}>
        <View style={styles.tagHeaderLeft}>
          <View style={[styles.sectionHeaderDot, { backgroundColor: dotColor }]} />
          <Text style={[type.eyebrow, { color: colors.ink }]}>{title}</Text>
        </View>
        <View style={[styles.countPill, { backgroundColor: colors.surfaceSoft }]}>
          <Text style={[styles.countText, { color: colors.inkMuted }]}>{safeTags.length}</Text>
        </View>
      </View>
      {safeTags.length === 0 ? (
        <Text style={[styles.emptyInCard, { color: colors.inkFaint }]}>{empty}</Text>
      ) : (
        <View style={{ marginTop: space.xs }}>
          {safeTags.map((tag, i) => (
            <TagRowItem
              key={tag.id}
              tag={tag}
              dotColor={dotColor}
              isLast={i === safeTags.length - 1}
              onRemove={onRemove}
              onOpenUrl={onOpenUrl}
              colors={colors}
              t={t}
            />
          ))}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  screen: { flex: 1 },
  hiddenLayer: { opacity: 0 },
  directoryContent: { paddingHorizontal: space.lg, paddingTop: space.md },
  directoryTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  countHeaderPill: {
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  countHeaderText: {
    fontFamily: fonts.sansBold,
    fontSize: 13,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: 16,
    height: 48,
    borderRadius: radii.lg,
    borderWidth: 1,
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
    marginTop: space.sm + 2,
  },
  quickActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radii.pill,
  },
  quickActionText: {
    fontFamily: fonts.sansSemi,
    fontSize: 12,
  },
  directoryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: radii.lg,
    borderWidth: 1,
    marginBottom: 10,
  },
  rowAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowAvatarText: {
    fontFamily: fonts.displayBold,
    fontSize: 16,
  },
  rowBody: {
    flex: 1,
    marginLeft: 13,
    paddingRight: space.sm,
  },
  rowTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  directoryName: {
    fontFamily: fonts.display,
    fontSize: 17,
    lineHeight: 22,
    flexShrink: 1,
  },
  directoryMeta: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    marginTop: 2,
  },
  eventBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  eventBadgeText: {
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
  emptyDirectoryCard: {
    marginTop: space.xl,
    borderRadius: radii.xl,
    borderWidth: 1,
    padding: 26,
    alignItems: 'center',
  },
  emptyIconCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabWrap: {
    position: 'absolute',
    bottom: 18,
    right: space.lg,
  },
  fab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: radii.pill,
  },
  fabText: {
    fontFamily: fonts.sansSemi,
    fontSize: 14,
  },
  content: { paddingHorizontal: space.lg, paddingTop: space.md },
  topNavRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  navPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  navPillText: {
    fontFamily: fonts.sansSemi,
    fontSize: 13,
  },
  editPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
  },
  editPillText: {
    fontFamily: fonts.sansSemi,
    fontSize: 13,
  },
  heroProfileCard: {
    marginTop: space.md,
    borderRadius: radii.xl,
    borderWidth: 1,
    padding: 20,
  },
  heroProfileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  heroAvatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroAvatarText: {
    fontFamily: fonts.displayBold,
    fontSize: 22,
  },
  heroName: {
    fontFamily: fonts.displayBold,
    fontSize: 28,
    lineHeight: 33,
    letterSpacing: -0.4,
  },
  metaPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  metaPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  reminderMetaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaPillText: {
    fontFamily: fonts.sansSemi,
    fontSize: 11,
  },
  statTilesRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 18,
  },
  statTile: {
    flex: 1,
    borderRadius: radii.lg,
    padding: 16,
    justifyContent: 'center',
  },
  statBigNum: {
    fontFamily: fonts.displayBold,
    fontSize: 38,
    lineHeight: 42,
    letterSpacing: -1,
  },
  statBigToday: {
    fontFamily: fonts.displayBold,
    fontSize: 28,
    lineHeight: 34,
  },
  statLabel: {
    fontFamily: fonts.sansSemi,
    fontSize: 12,
    marginTop: 4,
  },
  notesCard: {
    marginTop: 14,
    borderRadius: radii.lg,
    borderLeftWidth: 4,
    padding: 16,
  },
  notesText: {
    fontFamily: fonts.displayItalic,
    fontSize: 15,
    lineHeight: 22,
  },
  sectionCard: {
    marginTop: 14,
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: 18,
  },
  giftStatusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  budgetSubSection: {
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
  },
  budgetHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  budgetNumbers: {
    fontFamily: fonts.display,
    fontSize: 15,
  },
  budgetTrack: {
    height: 8,
    borderRadius: radii.pill,
    marginTop: space.sm,
    overflow: 'hidden',
  },
  budgetFill: {
    height: 8,
    borderRadius: radii.pill,
  },
  reminderCard: {
    marginTop: 14,
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  reminderIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  smallActionPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  smallActionText: {
    fontFamily: fonts.sansSemi,
    fontSize: 12,
  },
  sizeEditRow: {
    flexDirection: 'row',
    gap: space.md,
    marginTop: space.md,
  },
  sizeInputLabel: {
    fontFamily: fonts.sansSemi,
    fontSize: 11,
    marginBottom: 6,
  },
  sizeInput: {
    fontFamily: fonts.display,
    fontSize: 17,
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  sizeChipsRow: {
    flexDirection: 'row',
    gap: space.sm + 2,
    marginTop: space.md,
  },
  sizeChip: {
    flex: 1,
    borderRadius: radii.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sizeChipLabel: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
  },
  sizeChipValue: {
    fontFamily: fonts.displayBold,
    fontSize: 17,
  },
  tagHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionHeaderDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  countPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  countText: {
    fontFamily: fonts.sansSemi,
    fontSize: 12,
  },
  tagRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 12,
  },
  tagDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 7,
    marginRight: 12,
  },
  tagTitle: {
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    lineHeight: 22,
  },
  readMoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    marginTop: 6,
    paddingVertical: 2,
  },
  readMoreText: {
    fontFamily: fonts.sansSemi,
    fontSize: 12,
  },
  tagLinkChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    marginTop: 7,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  tagLinkText: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    maxWidth: 210,
  },
  tagDeleteBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  emptyInCard: {
    fontFamily: fonts.sans,
    fontSize: 13,
    marginTop: space.sm + 2,
  },
  addHistoryPanel: {
    padding: space.md,
    borderRadius: radii.md,
    marginTop: space.md,
    marginBottom: space.xs,
  },
  histFilledInput: {
    fontFamily: fonts.sans,
    fontSize: 14,
    borderWidth: 1,
    borderRadius: radii.sm,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  histYearInput: {
    width: 72,
    textAlign: 'center',
  },
  histSaveBtn: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: radii.pill,
  },
  histSaveBtnText: {
    fontFamily: fonts.sansSemi,
    fontSize: 13,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  historyYearBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  historyYearText: {
    fontFamily: fonts.sansBold,
    fontSize: 12,
  },
  historyTitle: {
    fontFamily: fonts.sansMedium,
    fontSize: 14,
  },
  dangerPill: {
    marginTop: space.xl,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: radii.pill,
  },
  dangerText: {
    fontFamily: fonts.sansSemi,
    fontSize: 13,
  },
  composer: {
    paddingHorizontal: space.lg,
    paddingTop: space.sm + 2,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
  },
  composerShadowLight: {
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: -4 },
    elevation: 6,
  },
  composerShadowDark: {
    shadowOpacity: 0.32,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: -4 },
    elevation: 8,
  },
  composerTypes: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: space.sm,
  },
  composerTypePill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  composerTypeText: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
  },
  urlInput: {
    fontFamily: fonts.sans,
    fontSize: 13,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.md,
    borderWidth: 1,
    marginBottom: space.xs + 2,
  },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.xs,
  },
  linkToggle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  composerInput: {
    flex: 1,
    fontFamily: fonts.sans,
    fontSize: 15,
    borderRadius: radii.lg,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 10 : 8,
  },
  send: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
