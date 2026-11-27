import React, { useCallback, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { GiftStatusSwitch } from './GiftStatusSwitch';
import { fonts, getCardShadow, radii, space } from './theme';
import { GiftStatus } from '../types/index';
import { usePreferences } from '../context/AppContext';
import { haptic } from './haptics';
import { Language } from '../utils/i18n';

export const MONTHS_TR = [
  'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
  'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
];

export const MONTHS_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const formatEventDate = (iso?: string | null, lang: Language = 'tr'): string => {
  if (!iso || typeof iso !== 'string') return '';
  const parts = iso.split('-').map(Number);
  if (parts.length < 3) return iso;
  const [, m, d] = parts;
  const list = lang === 'en' ? MONTHS_EN : MONTHS_TR;
  return `${d} ${list[(m || 1) - 1] || ''}`;
};

interface Props {
  id: string;
  name: string;
  eventDate: string;
  tier: string;
  daysRemaining: number;
  giftStatus: GiftStatus;
  buyGift?: boolean;
  cardShadow?: ViewStyle;
  onOpen: (id: string) => void;
  onCycleStatus: (id: string) => void;
}

/** Yumuşak bulut kart: renk kodlu geri sayım rozeti, Quicksand isim, sağda 3 duraklı anahtar veya hatırlatıcı rozeti. */
export const ContactRow: React.FC<Props> = React.memo(({
  id,
  name,
  eventDate,
  tier,
  daysRemaining,
  giftStatus,
  buyGift = true,
  cardShadow,
  onOpen,
  onCycleStatus,
}) => {
  const { colors, themeMode, language, t } = usePreferences();

  const imminent = daysRemaining > 0 && daysRemaining <= 7;
  const today = daysRemaining === 0;

  const resolvedShadow = useMemo(
    () => cardShadow ?? getCardShadow(colors, themeMode),
    [cardShadow, colors, themeMode]
  );

  const handleOpen = useCallback(() => {
    haptic('light');
    onOpen(id);
  }, [id, onOpen]);

  const handleCycle = useCallback(() => {
    onCycleStatus(id);
  }, [id, onCycleStatus]);

  const badgeBg = today
    ? colors.mint
    : imminent
      ? colors.surfaceBlush
      : colors.surfaceMint;

  const badgeNumColor = today
    ? colors.onMint
    : imminent
      ? colors.accent
      : colors.ink;

  const badgeUnitColor = today
    ? colors.onMint
    : imminent
      ? colors.accent
      : colors.inkMuted;

  const unitLabel = t('dayUnit').toLowerCase();

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.hairline,
        },
        resolvedShadow,
      ]}
    >
      <Pressable
        onPress={handleOpen}
        unstable_pressDelay={50}
        style={({ pressed }) => [styles.main, pressed && { opacity: 0.72 }]}
        accessibilityRole="button"
      >
        <View style={[styles.squircle, { backgroundColor: badgeBg }]}>
          {today ? (
            <Text style={[styles.todayText, { color: colors.onMint }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
              {t('today')}
            </Text>
          ) : (
            <>
              <Text style={[styles.countNum, { color: badgeNumColor }]}>{daysRemaining}</Text>
              <Text style={[styles.countUnit, { color: badgeUnitColor }]}>{unitLabel}</Text>
            </>
          )}
        </View>

        <View style={styles.body}>
          <Text style={[styles.name, { color: colors.ink }]} numberOfLines={1}>
            {name}
          </Text>
          <View style={styles.metaRow}>
            <Text style={[styles.dateText, { color: colors.inkMuted }]} numberOfLines={1}>
              {formatEventDate(eventDate, language)}
            </Text>
            <View style={[styles.tierChip, { backgroundColor: colors.surfaceSoft }]}>
              <Text style={[styles.tierText, { color: colors.inkMuted }]} numberOfLines={1}>
                {tier}
              </Text>
            </View>
          </View>
        </View>
      </Pressable>
      {buyGift ? (
        <GiftStatusSwitch status={giftStatus} onCycle={handleCycle} />
      ) : (
        <View style={[styles.reminderPill, { backgroundColor: colors.surfaceSoft }]}>
          <Feather name="bell" size={12} color={colors.inkMuted} />
          <Text style={[styles.reminderPillText, { color: colors.inkMuted }]}>
            {t('reminderOnlyBadge')}
          </Text>
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: 15,
    marginBottom: 12,
  },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: space.sm,
  },
  squircle: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  todayText: {
    fontFamily: fonts.displayBold,
    fontSize: 13,
    textAlign: 'center',
  },
  countNum: {
    fontFamily: fonts.displayBold,
    fontSize: 22,
    lineHeight: 24,
    letterSpacing: -0.4,
  },
  countUnit: {
    fontFamily: fonts.sansSemi,
    fontSize: 10,
    lineHeight: 12,
    marginTop: 1,
  },
  body: {
    flex: 1,
    marginLeft: 14,
  },
  name: {
    fontFamily: fonts.display,
    fontSize: 18,
    lineHeight: 23,
    letterSpacing: -0.2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  dateText: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
  },
  tierChip: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  tierText: {
    fontFamily: fonts.sansSemi,
    fontSize: 11,
  },
  reminderPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  reminderPillText: {
    fontFamily: fonts.sansSemi,
    fontSize: 11,
  },
});
