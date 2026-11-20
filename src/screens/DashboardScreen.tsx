import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, ScrollView, SectionList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { Feather } from '@expo/vector-icons';
import {
  useContacts,
  useNavigationActions,
  usePreferences,
} from '../context/AppContext';
import { ContactWithDetails, GiftStatus } from '../types/index';
import { ContactRow, formatEventDate } from '../ui/ContactRow';
import { FilterTab } from '../ui/FilterTab';
import { PressableScale } from '../ui/PressableScale';
import { SoftAura } from '../ui/SoftAura';
import { getTierLabel } from '../ui/labels';
import {
  fonts,
  getCardShadow,
  palette,
  radii,
  space,
  springs,
  type,
} from '../ui/theme';

type Filter = 'all' | GiftStatus;
type BucketKey = 'thisWeek' | 'thisMonth' | 'later';

const LIST_FOOTER = <View style={{ height: 112 }} />;

export const DashboardScreen: React.FC = React.memo(() => {
  const {
    sortedContacts,
    cycleGiftStatus,
    currentSystemDate,
    isMockActive,
    dbError,
    retryLoad,
  } = useContacts();
  const { colors, themeMode, language, t } = usePreferences();
  const { navigateTo } = useNavigationActions();
  const isDark = themeMode === 'dark';

  const [filter, setFilter] = useState<Filter>('all');

  const readyCount = useMemo(
    () => sortedContacts.filter((c) => c.gift_status === 'ready').length,
    [sortedContacts]
  );
  const total = sortedContacts.length;
  const readyPct = total > 0 ? Math.round((readyCount / total) * 100) : 0;
  const nextUpContact = sortedContacts[0] ?? null;

  const selectFilterAll = useCallback(() => setFilter('all'), []);
  const selectFilterNotStarted = useCallback(() => setFilter('not_started'), []);
  const selectFilterSearching = useCallback(() => setFilter('searching'), []);
  const selectFilterReady = useCallback(() => setFilter('ready'), []);

  const filters: { key: Filter; label: string; onPress: () => void }[] = useMemo(
    () => [
      { key: 'all', label: t('filterAll'), onPress: selectFilterAll },
      { key: 'not_started', label: t('filterNotStarted'), onPress: selectFilterNotStarted },
      { key: 'searching', label: t('filterSearching'), onPress: selectFilterSearching },
      { key: 'ready', label: t('filterReady'), onPress: selectFilterReady },
    ],
    [t, selectFilterAll, selectFilterNotStarted, selectFilterSearching, selectFilterReady]
  );

  const counts = useMemo(() => {
    const base: Record<Filter, number> = { all: total, not_started: 0, searching: 0, ready: 0 };
    sortedContacts.forEach((c) => {
      base[c.gift_status] += 1;
    });
    return base;
  }, [sortedContacts, total]);

  const bucketOf = (days: number): BucketKey =>
    days <= 7 ? 'thisWeek' : days <= 30 ? 'thisMonth' : 'later';

  const sections = useMemo(() => {
    const visible = sortedContacts.filter((c) => filter === 'all' || c.gift_status === filter);
    const map = new Map<BucketKey, ContactWithDetails[]>();
    visible.forEach((c) => {
      const k = bucketOf(c.days_until_next_birthday);
      const arr = map.get(k);
      if (arr) {
        arr.push(c);
      } else {
        map.set(k, [c]);
      }
    });
    const order: BucketKey[] = ['thisWeek', 'thisMonth', 'later'];
    const titles: Record<BucketKey, string> = {
      thisWeek: t('thisWeek'),
      thisMonth: t('thisMonth'),
      later: t('later'),
    };
    return order
      .filter((k) => map.has(k))
      .map((k) => ({ key: k, title: titles[k], data: map.get(k)! }));
  }, [sortedContacts, filter, t]);

  const progress = useSharedValue(total ? readyCount / total : 0);
  const progressMountedRef = useRef(false);
  useEffect(() => {
    const target = total ? readyCount / total : 0;
    if (!progressMountedRef.current) {
      progressMountedRef.current = true;
      progress.value = target;
      return;
    }
    progress.value = withSpring(target, springs.detent);
  }, [total, readyCount, progress]);

  const progressStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: Math.max(0, Math.min(1, progress.value)) }],
  }));

  const handleRetry = useCallback(() => {
    retryLoad();
  }, [retryLoad]);

  const handleGoToContacts = useCallback(() => {
    navigateTo('contact_detail');
  }, [navigateTo]);

  const handleOpenContact = useCallback(
    (id: string) => {
      navigateTo('contact_detail', id);
    },
    [navigateTo]
  );

  const handleCycleStatus = useCallback(
    (id: string) => {
      cycleGiftStatus(id);
    },
    [cycleGiftStatus]
  );

  const keyExtractor = useCallback((item: ContactWithDetails) => item.id, []);

  const renderSectionHeader = useCallback(
    ({ section }: { section: { key: BucketKey; title: string; data: ContactWithDetails[] } }) => {
      const dotColor =
        section.key === 'thisWeek'
          ? palette.tropicalMint
          : section.key === 'thisMonth'
            ? palette.blushPop
            : colors.inkFaint;

      return (
        <View style={styles.sectionHeaderRow}>
          <View style={[styles.sectionDot, { backgroundColor: dotColor }]} />
          <Text style={[styles.sectionLabel, { color: colors.ink }]}>{section.title}</Text>
          <View style={[styles.sectionCountPill, { backgroundColor: colors.surfaceSoft }]}>
            <Text style={[styles.sectionCountText, { color: colors.inkMuted }]}>
              {section.data.length}
            </Text>
          </View>
        </View>
      );
    },
    [colors]
  );

  const renderItem = useCallback(
    ({ item }: { item: ContactWithDetails }) => (
      <ContactRow
        id={item.id}
        name={item.name}
        eventDate={item.next_birthday_date}
        tier={getTierLabel(item.priority_tier, language)}
        daysRemaining={item.days_until_next_birthday}
        giftStatus={item.gift_status}
        onOpen={handleOpenContact}
        onCycleStatus={handleCycleStatus}
      />
    ),
    [language, handleOpenContact, handleCycleStatus]
  );

  const cardShadow = useMemo(() => getCardShadow(colors, themeMode), [colors, themeMode]);

  const headerElement = useMemo(() => {
    const nextUpDays = nextUpContact?.days_until_next_birthday ?? 0;
    const nextUpDaysLabel =
      nextUpDays === 0
        ? t('today')
        : `${nextUpDays} ${t('dayUnit').toLowerCase()}`;

    return (
      <View>
        {/* Tarih & Simülasyon Kapsülü */}
        <View style={styles.dateRow}>
          <View style={[styles.datePill, { backgroundColor: colors.surfaceBlush }]}>
            <Feather name="sun" size={13} color={colors.accent} />
            <Text style={[styles.datePillText, { color: colors.ink }]}>
              {formatEventDate(currentSystemDate, language)} {currentSystemDate.slice(0, 4)}
            </Text>
          </View>
          {isMockActive && (
            <View style={[styles.simPill, { backgroundColor: colors.mint }]}>
              <Text style={[styles.simPillText, { color: colors.onMint }]}>
                {t('simulated')}
              </Text>
            </View>
          )}
        </View>

        <Text style={[type.display, { marginTop: space.md, color: colors.ink }]}>
          {t('upcomingBirthdays')}
        </Text>

        {dbError ? (
          <View
            style={[
              styles.errorBanner,
              {
                backgroundColor: colors.surfaceBlush,
                borderColor: colors.borderSoft,
              },
            ]}
          >
            <Feather name="alert-circle" size={16} color={colors.accent} />
            <Text style={[type.meta, { color: colors.ink, flex: 1 }]}>{dbError}</Text>
            {total > 0 && (
              <PressableScale
                inScrollView
                onPress={handleRetry}
                style={[styles.retryInlineBtn, { backgroundColor: colors.surface }]}
                hapticProfile="light"
              >
                <Feather name="refresh-cw" size={13} color={colors.accent} />
                <Text style={[styles.retryInlineText, { color: colors.accent }]}>{t('retry')}</Text>
              </PressableScale>
            )}
          </View>
        ) : null}

        {/* İmza Kadife Hero Spotlight Kartı */}
        <View
          style={[
            styles.heroCard,
            { backgroundColor: colors.surfaceAccent },
            cardShadow,
          ]}
        >
          <View pointerEvents="none" style={styles.heroOrbTopRight} />
          <View pointerEvents="none" style={styles.heroOrbBottomLeft} />

          <View style={styles.heroTopRow}>
            <View style={{ flex: 1, paddingRight: space.sm }}>
              <View style={styles.heroNumbersRow}>
                <Text style={styles.heroBigNum}>{readyCount}</Text>
                <Text style={styles.heroTotalText}>
                  / {total} {t('giftsReady')}
                </Text>
              </View>
              {total > 0 && readyCount === total && (
                <Text style={styles.heroCelebration}>{t('allReadyCelebration')}</Text>
              )}
            </View>

            <View style={styles.heroPctBadge}>
              {total > 0 && readyCount === total && (
                <Feather name="check" size={13} color={palette.nightBordeaux} />
              )}
              <Text style={styles.heroPctText}>{readyPct}%</Text>
            </View>
          </View>

          <View style={styles.progressTrack}>
            <Animated.View style={[styles.progressFill, progressStyle]} />
          </View>

          {nextUpContact && (
            <PressableScale
              inScrollView
              onPress={() => handleOpenContact(nextUpContact.id)}
              hapticProfile="light"
              scaleTo={0.98}
              style={styles.nextUpStrip}
            >
              <View style={styles.nextUpLeft}>
                <Text style={styles.nextUpLabel}>{t('nextUp')}</Text>
                <Text style={styles.nextUpName} numberOfLines={1}>
                  {nextUpContact.name}
                </Text>
              </View>
              <View style={styles.nextUpRight}>
                <View
                  style={[
                    styles.nextUpDaysPill,
                    {
                      backgroundColor:
                        nextUpDays === 0 ? palette.tropicalMint : palette.blushPop,
                    },
                  ]}
                >
                  <Text style={styles.nextUpDaysText}>{nextUpDaysLabel}</Text>
                </View>
                <Feather name="chevron-right" size={16} color={palette.frozenWater} />
              </View>
            </PressableScale>
          )}
        </View>

        {/* Yumuşak Kapsül Filtreler */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filters}
          contentContainerStyle={{ paddingRight: space.lg, paddingVertical: 2 }}
        >
          {filters.map((f) => (
            <FilterTab
              key={f.key}
              label={f.label}
              count={counts[f.key]}
              active={filter === f.key}
              onPress={f.onPress}
            />
          ))}
        </ScrollView>
      </View>
    );
  }, [
    colors,
    cardShadow,
    currentSystemDate,
    language,
    isMockActive,
    t,
    dbError,
    total,
    handleRetry,
    readyCount,
    readyPct,
    progressStyle,
    nextUpContact,
    handleOpenContact,
    filters,
    counts,
    filter,
  ]);

  const emptyBtnBg = isDark ? colors.mint : colors.accent;
  const emptyBtnFg = isDark ? colors.onMint : colors.onAccent;

  const emptyElement = useMemo(
    () => (
      <View
        style={[
          styles.emptyCard,
          {
            backgroundColor: colors.surface,
            borderColor: colors.hairline,
          },
          cardShadow,
        ]}
      >
        <View style={[styles.emptyIconCircle, { backgroundColor: colors.surfaceBlush }]}>
          <Feather name="gift" size={24} color={colors.accent} />
        </View>
        <Text style={[type.title, { color: colors.ink, textAlign: 'center', marginTop: space.md }]}>
          {dbError && total === 0
            ? t('dbLoadFailedTitle')
            : total === 0
              ? t('noOneYet')
              : t('noOneInFilter')}
        </Text>
        <Text
          style={[
            type.meta,
            { marginTop: space.xs, color: colors.inkMuted, textAlign: 'center' },
          ]}
        >
          {dbError && total === 0
            ? t('dbLoadFailedDesc')
            : total === 0
              ? t('addFromContactsDesc')
              : t('selectAnotherFilter')}
        </Text>
        {dbError && total === 0 ? (
          <PressableScale
            inScrollView
            onPress={handleRetry}
            style={[styles.emptyBtn, { backgroundColor: emptyBtnBg, marginTop: space.lg }]}
            hapticProfile="light"
          >
            <Feather name="refresh-cw" size={16} color={emptyBtnFg} />
            <Text style={[styles.emptyBtnText, { color: emptyBtnFg }]}>
              {t('retry')}
            </Text>
          </PressableScale>
        ) : (
          total === 0 && (
            <PressableScale
              inScrollView
              onPress={handleGoToContacts}
              style={[styles.emptyBtn, { backgroundColor: emptyBtnBg, marginTop: space.lg }]}
              hapticProfile="light"
            >
              <Feather name="arrow-right" size={16} color={emptyBtnFg} />
              <Text style={[styles.emptyBtnText, { color: emptyBtnFg }]}>
                {t('goToContacts')}
              </Text>
            </PressableScale>
          )
        )}
      </View>
    ),
    [colors, cardShadow, dbError, total, t, handleRetry, handleGoToContacts, emptyBtnBg, emptyBtnFg]
  );

  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: colors.canvas }]}
      edges={['top', 'left', 'right']}
    >
      <SoftAura />
      <SectionList
        sections={sections}
        keyExtractor={keyExtractor}
        contentContainerStyle={styles.content}
        ListHeaderComponent={headerElement}
        stickySectionHeadersEnabled={false}
        showsVerticalScrollIndicator={false}
        initialNumToRender={10}
        maxToRenderPerBatch={8}
        windowSize={5}
        removeClippedSubviews={Platform.OS === 'android'}
        renderSectionHeader={renderSectionHeader}
        renderItem={renderItem}
        ListEmptyComponent={emptyElement}
        ListFooterComponent={LIST_FOOTER}
      />
    </SafeAreaView>
  );
});

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: space.lg, paddingTop: space.md },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  datePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  datePillText: {
    fontFamily: fonts.sansSemi,
    fontSize: 12,
  },
  simPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  simPillText: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
  },
  errorBanner: {
    marginTop: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: 12,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  retryInlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  retryInlineText: { fontFamily: fonts.sansSemi, fontSize: 12 },
  heroCard: {
    marginTop: space.lg,
    borderRadius: radii.xl,
    padding: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(250, 178, 234, 0.25)',
    position: 'relative',
  },
  heroOrbTopRight: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 999,
    backgroundColor: palette.blushPop,
    opacity: 0.18,
    top: -55,
    right: -35,
  },
  heroOrbBottomLeft: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 999,
    backgroundColor: palette.frozenWater,
    opacity: 0.1,
    bottom: -45,
    left: -30,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroNumbersRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: 6,
  },
  heroBigNum: {
    fontFamily: fonts.displayBold,
    fontSize: 34,
    lineHeight: 38,
    color: '#FFFFFF',
    letterSpacing: -0.6,
  },
  heroTotalText: {
    fontFamily: fonts.sansMedium,
    fontSize: 14,
    color: '#F9DDF2',
  },
  heroCelebration: {
    fontFamily: fonts.sansSemi,
    fontSize: 12,
    color: palette.frozenWater,
    marginTop: 4,
  },
  heroPctBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: palette.tropicalMint,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  heroPctText: {
    fontFamily: fonts.sansBold,
    fontSize: 13,
    color: palette.nightBordeaux,
  },
  progressTrack: {
    height: 10,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    marginTop: space.md,
    overflow: 'hidden',
  },
  progressFill: {
    height: 10,
    width: '100%',
    borderRadius: radii.pill,
    backgroundColor: palette.tropicalMint,
    transformOrigin: 'left',
  },
  nextUpStrip: {
    marginTop: space.md,
    backgroundColor: 'rgba(255, 255, 255, 0.13)',
    borderRadius: radii.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  nextUpLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  nextUpLabel: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    color: palette.blushPop,
  },
  nextUpName: {
    fontFamily: fonts.display,
    fontSize: 15,
    color: '#FFFFFF',
    flexShrink: 1,
  },
  nextUpRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  nextUpDaysPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  nextUpDaysText: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    color: palette.nightBordeaux,
  },
  filters: {
    marginTop: space.lg,
    marginBottom: 6,
    flexGrow: 0,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: space.lg,
    marginBottom: space.sm + 2,
  },
  sectionDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  sectionLabel: {
    fontFamily: fonts.sansSemi,
    fontSize: 14,
  },
  sectionCountPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  sectionCountText: {
    fontFamily: fonts.sansSemi,
    fontSize: 11,
  },
  emptyCard: {
    marginTop: space.xl,
    borderRadius: radii.xl,
    borderWidth: 1,
    padding: 28,
    alignItems: 'center',
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: 22,
    paddingVertical: 13,
    borderRadius: radii.pill,
  },
  emptyBtnText: {
    fontFamily: fonts.sansSemi,
    fontSize: 14,
  },
});
