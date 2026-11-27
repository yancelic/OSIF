import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useContacts, usePreferences } from '../context/AppContext';
import { SoftAura } from '../ui/SoftAura';
import { MONTHS_EN, MONTHS_TR } from '../ui/ContactRow';
import { getZodiacName } from '../utils/astrology';
import { getDashboardGiftSummary } from '../utils/giftHelpers';
import {
  fonts,
  getCardShadow,
  radii,
  space,
  type,
} from '../ui/theme';

const MONTH_SHORT_TR = [
  'Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz',
  'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara',
];

const MONTH_SHORT_EN = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export const StatsScreen: React.FC = React.memo(() => {
  const { contacts } = useContacts();
  const { colors, themeMode, language, t } = usePreferences();
  const isDark = themeMode === 'dark';
  const cardShadow = useMemo(() => getCardShadow(colors, themeMode), [colors, themeMode]);

  const summary = useMemo(() => getDashboardGiftSummary(contacts), [contacts]);

  // 12 aylık doğum günü / özel gün dağılımı
  const { monthDistribution, peakCount, busiestMonthLabel } = useMemo(() => {
    const counts = new Array(12).fill(0);
    contacts.forEach((c) => {
      if (c.birth_month >= 1 && c.birth_month <= 12) {
        counts[c.birth_month - 1] += 1;
      }
    });
    const peak = Math.max(...counts, 0);
    const max = Math.max(peak, 1);
    const shortLabels = language === 'en' ? MONTH_SHORT_EN : MONTH_SHORT_TR;
    const fullLabels = language === 'en' ? MONTHS_EN : MONTHS_TR;
    const peakIndex = peak > 0 ? counts.indexOf(peak) : -1;

    return {
      peakCount: peak,
      busiestMonthLabel: peakIndex >= 0 ? fullLabels[peakIndex] : null,
      monthDistribution: counts.map((count, index) => ({
        name: shortLabels[index],
        count,
        ratio: count / max,
      })),
    };
  }, [contacts, language]);

  // Yalnızca doğum günü kayıtlarına göre burç dağılımı
  const zodiacDistribution = useMemo(() => {
    const map = new Map<string, { symbol: string; count: number }>();
    contacts.forEach((c) => {
      const isBirthday = !c.event_type || c.event_type === 'birthday';
      if (!isBirthday || !c.zodiac_sign) return;
      const existing = map.get(c.zodiac_sign.name);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(c.zodiac_sign.name, { symbol: c.zodiac_sign.symbol, count: 1 });
      }
    });
    return Array.from(map.entries())
      .map(([name, data]) => ({ name, ...data }))
      .sort((a, b) => b.count - a.count);
  }, [contacts]);

  const topZodiac = zodiacDistribution[0] ?? null;

  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: colors.canvas }]}
      edges={['top', 'left', 'right']}
    >
      <SoftAura />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: 112 }]}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled
      >
        <View style={[styles.eyebrowPill, { backgroundColor: colors.surfaceMint }]}>
          <Text style={[styles.eyebrowPillText, { color: isDark ? colors.mint : colors.ink }]}>
            {t('statsEyebrow')}
          </Text>
        </View>
        <Text style={[type.display, { marginTop: space.sm, color: colors.ink }]}>
          {t('statsTitle')}
        </Text>

        {/* Özet Karoları */}
        <View style={styles.summaryRow}>
          <View style={[styles.summaryTile, { backgroundColor: colors.surfaceMint }]}>
            <Text style={[styles.summaryNum, { color: isDark ? colors.mint : colors.ink }]}>
              {summary.totalContacts}
            </Text>
            <Text
              style={[styles.summaryLabel, { color: colors.inkMuted }]}
              numberOfLines={1}
            >
              {t('statsTotalContacts')}
            </Text>
          </View>

          <View style={[styles.summaryTile, { backgroundColor: colors.surfaceBlush }]}>
            <Text style={[styles.summaryNum, { color: colors.accent }]}>
              {summary.giftTotal}
            </Text>
            <Text style={[styles.summaryLabel, { color: colors.inkMuted }]} numberOfLines={1}>
              {t('statsGiftTracked')}
            </Text>
          </View>

          <View style={[styles.summaryTile, { backgroundColor: colors.surfaceSoft }]}>
            <Text style={[styles.summaryNum, { color: colors.ink }]}>
              {summary.reminderOnlyCount}
            </Text>
            <Text style={[styles.summaryLabel, { color: colors.inkMuted }]} numberOfLines={1}>
              {t('statsReminderOnly')}
            </Text>
          </View>
        </View>

        {/* 1. Hediye Hazırlık Durumu */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <View style={{ flex: 1, paddingRight: space.sm }}>
              <Text style={[type.eyebrow, { color: colors.ink }]}>{t('statsGiftBreakdown')}</Text>
              <Text style={[type.meta, { color: colors.inkMuted, marginTop: 3 }]}>
                {t('statsGiftBreakdownSub')}
              </Text>
            </View>
            {summary.giftTotal > 0 && (
              <View style={[styles.highlightPill, { backgroundColor: colors.surfaceMint }]}>
                <Text style={[styles.highlightPillText, { color: isDark ? colors.mint : colors.ink }]}>
                  {summary.readyPct}%
                </Text>
              </View>
            )}
          </View>

          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.hairline },
              cardShadow,
            ]}
          >
            {summary.giftTotal === 0 ? (
              <Text style={[type.meta, { color: colors.inkMuted }]}>
                {t('statsNoGiftTracked')}
              </Text>
            ) : (
              <>
                <View style={[styles.segmentedTrack, { backgroundColor: colors.surfaceSoft }]}>
                  {summary.readyCount > 0 && (
                    <View
                      style={[
                        styles.segmentPart,
                        { flex: summary.readyCount, backgroundColor: colors.mint },
                      ]}
                    />
                  )}
                  {summary.searchingCount > 0 && (
                    <View
                      style={[
                        styles.segmentPart,
                        { flex: summary.searchingCount, backgroundColor: colors.blush },
                      ]}
                    />
                  )}
                  {summary.notStartedCount > 0 && (
                    <View
                      style={[
                        styles.segmentPart,
                        { flex: summary.notStartedCount, backgroundColor: colors.surfaceSoft },
                      ]}
                    />
                  )}
                </View>

                <View style={styles.legendRow}>
                  <View style={[styles.legendChip, { backgroundColor: colors.surfaceMint }]}>
                    <View style={[styles.legendDot, { backgroundColor: colors.mint }]} />
                    <Text style={[styles.legendText, { color: isDark ? colors.mint : colors.ink }]}>
                      {t('filterReady')}: {summary.readyCount}
                    </Text>
                  </View>
                  <View style={[styles.legendChip, { backgroundColor: colors.surfaceBlush }]}>
                    <View style={[styles.legendDot, { backgroundColor: colors.blush }]} />
                    <Text style={[styles.legendText, { color: colors.accent }]}>
                      {t('filterSearching')}: {summary.searchingCount}
                    </Text>
                  </View>
                  <View style={[styles.legendChip, { backgroundColor: colors.surfaceSoft }]}>
                    <View
                      style={[
                        styles.legendDot,
                        { backgroundColor: colors.inkFaint },
                      ]}
                    />
                    <Text style={[styles.legendText, { color: colors.inkMuted }]}>
                      {t('filterNotStarted')}: {summary.notStartedCount}
                    </Text>
                  </View>
                </View>
              </>
            )}
          </View>
        </View>

        {/* 2. Aylık Dağılım */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <View style={{ flex: 1, paddingRight: space.sm }}>
              <Text style={[type.eyebrow, { color: colors.ink }]}>{t('distribution')}</Text>
              <Text style={[type.meta, { color: colors.inkMuted, marginTop: 3 }]}>
                {t('statsMonthlySub')}
              </Text>
            </View>
            {busiestMonthLabel && (
              <View style={[styles.highlightPill, { backgroundColor: colors.surfaceMint }]}>
                <Text style={[styles.highlightPillText, { color: isDark ? colors.mint : colors.ink }]}>
                  {t('statsBusiestMonth', { month: busiestMonthLabel })}
                </Text>
              </View>
            )}
          </View>

          <View
            style={[
              styles.card,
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
          </View>
        </View>

        {/* 3. Doğum Günlerine Göre Burç Dağılımı */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <View style={{ flex: 1, paddingRight: space.sm }}>
              <Text style={[type.eyebrow, { color: colors.ink }]}>{t('zodiacDistribution')}</Text>
              <Text style={[type.meta, { color: colors.inkMuted, marginTop: 3 }]}>
                {t('statsZodiacSub')}
              </Text>
            </View>
            {topZodiac && (
              <View style={[styles.highlightPill, { backgroundColor: colors.surfaceBlush }]}>
                <Text style={[styles.highlightPillText, { color: colors.accent }]}>
                  {t('statsTopZodiac', {
                    sign: `${topZodiac.symbol} ${getZodiacName(topZodiac.name, language)}`,
                  })}
                </Text>
              </View>
            )}
          </View>

          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.hairline },
              cardShadow,
            ]}
          >
            {zodiacDistribution.length === 0 ? (
              <Text style={[type.meta, { color: colors.inkMuted }]}>
                {t('statsNoBirthdays')}
              </Text>
            ) : (
              <View style={styles.zodiacGrid}>
                {zodiacDistribution.map((z) => (
                  <View key={z.name} style={[styles.zodiacItem, { backgroundColor: colors.surfaceSoft }]}>
                    <Text style={[styles.zodiacSymbol, { color: colors.accent }]}>{z.symbol}</Text>
                    <Text style={[styles.zodiacName, { color: colors.ink }]} numberOfLines={1}>
                      {getZodiacName(z.name, language)}
                    </Text>
                    <Text style={[styles.zodiacCount, { color: colors.inkMuted }]}>
                      {language === 'en'
                        ? (z.count === 1 ? '1 person' : `${z.count} people`)
                        : `${z.count} kişi`}
                    </Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        </View>
      </ScrollView>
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
  summaryRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: space.lg,
  },
  summaryTile: {
    flex: 1,
    borderRadius: radii.lg,
    paddingVertical: 14,
    paddingHorizontal: 12,
  },
  summaryNum: {
    fontFamily: fonts.displayBold,
    fontSize: 28,
    lineHeight: 32,
    letterSpacing: -0.6,
  },
  summaryLabel: {
    fontFamily: fonts.sansSemi,
    fontSize: 11,
    marginTop: 4,
  },
  section: { marginTop: space.lg + 4 },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  highlightPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    flexShrink: 0,
  },
  highlightPillText: {
    fontFamily: fonts.sansSemi,
    fontSize: 11,
  },
  card: {
    marginTop: space.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: space.md,
  },
  segmentedTrack: {
    height: 12,
    borderRadius: radii.pill,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  segmentPart: {
    height: '100%',
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: space.md,
  },
  legendChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontFamily: fonts.sansSemi,
    fontSize: 12,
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
  zodiacGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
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
});
