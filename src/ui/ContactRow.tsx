import React, { useCallback } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GiftStatusSwitch } from './GiftStatusSwitch';
import { fonts, hairlineWidth, space, type } from './theme';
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
  onOpen: (id: string) => void;
  onCycleStatus: (id: string) => void;
}

/** Kartsız satır: büyük serif sayaç, isim, hairline alt ayraç, sağda mekanik anahtar. */
export const ContactRow: React.FC<Props> = React.memo(({
  id,
  name,
  eventDate,
  tier,
  daysRemaining,
  giftStatus,
  onOpen,
  onCycleStatus,
}) => {
  const { colors, language, t } = usePreferences();

  const imminent = daysRemaining <= 7;
  const today = daysRemaining === 0;

  const handleOpen = useCallback(() => {
    haptic('light');
    onOpen(id);
  }, [id, onOpen]);

  const handleCycle = useCallback(() => {
    onCycleStatus(id);
  }, [id, onCycleStatus]);

  return (
    <View style={[styles.row, { borderBottomColor: colors.hairline }]}>
      <Pressable
        onPress={handleOpen}
        unstable_pressDelay={50}
        style={({ pressed }) => [styles.main, pressed && { opacity: 0.65 }]}
        accessibilityRole="button"
      >
        <View style={styles.counter}>
          {today ? (
            <Text style={[styles.today, { color: colors.accent }]}>{t('today')}</Text>
          ) : (
            <>
              <Text style={[type.numeral, { color: colors.ink }, imminent && { color: colors.accent }]}>{daysRemaining}</Text>
              <Text style={[styles.unit, { color: colors.inkFaint }]}>{t('dayUnit')}</Text>
            </>
          )}
        </View>
        <View style={styles.body}>
          <Text style={[type.title, { color: colors.ink }]} numberOfLines={1}>{name}</Text>
          <Text style={[type.meta, { marginTop: 2, color: colors.inkMuted }]} numberOfLines={1}>
            {formatEventDate(eventDate, language)}
            <Text style={{ color: colors.inkFaint }}>{'   ·   '}</Text>
            {tier}
          </Text>
        </View>
      </Pressable>
      <GiftStatusSwitch status={giftStatus} onCycle={handleCycle} />
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: space.lg,
    borderBottomWidth: hairlineWidth,
  },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingRight: space.md },
  counter: { width: 72, justifyContent: 'center' },
  unit: { fontFamily: fonts.sans, fontSize: 10, letterSpacing: 1.4, textTransform: 'uppercase', marginTop: 2 },
  today: { fontFamily: fonts.serif, fontSize: 20, fontStyle: 'italic' },
  body: { flex: 1 },
});
