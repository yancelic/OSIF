import React, { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Feather } from '@expo/vector-icons';
import { GiftStatus } from '../types/index';
import { fonts, palette, springs } from './theme';
import { haptic } from './haptics';
import { usePreferences } from '../context/AppContext';
import { getGiftStatusLabel } from './labels';

const ORDER: GiftStatus[] = ['not_started', 'searching', 'ready'];

export const GIFT_STATUS_LABEL: Record<GiftStatus, string> = {
  not_started: 'Başlanmadı',
  searching: 'Araştırılıyor',
  ready: 'Hazır',
};

const TRACK_W = 60;
const KNOB = 24;
const PAD = 3;
const STEP = (TRACK_W - PAD * 2 - KNOB) / 2; // 3 duraklı yumuşak anahtar

interface Props {
  status: GiftStatus;
  /** Durumu bir sonraki konuma döndürür (context.cycleGiftStatus) */
  onCycle: () => void;
}

/**
 * Üç duraklı yumuşak anahtar: başlanmadı -> araştırılıyor -> hazır.
 * Başlanmadı: soft tint, Araştırılıyor: Blush Pop, Hazır: Tropical Mint + Night Bordeaux düğme.
 */
export const GiftStatusSwitch: React.FC<Props> = React.memo(({ status, onCycle }) => {
  const { colors, themeMode, language } = usePreferences();
  const isDark = themeMode === 'dark';

  const displayStatusLabel = getGiftStatusLabel(status, language);

  const index = ORDER.indexOf(status);
  const progress = useSharedValue(index);
  const stamp = useSharedValue(1);
  const mounted = useRef(false);

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      progress.value = index;
      return;
    }
    progress.value = withSpring(index, springs.detent);
    if (status === 'ready') {
      stamp.value = withSequence(
        withTiming(1.14, { duration: 65 }),
        withSpring(1, springs.stamp)
      );
    }
  }, [index, status, progress, stamp]);

  const restingKnobColor = isDark ? palette.frozenWater : colors.surface;
  const readyLabelColor = isDark ? colors.mint : colors.ink;

  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      progress.value,
      [0, 1, 2],
      [colors.surfaceSoft, colors.blush, colors.mint]
    ),
  }), [colors]);

  const knobStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: progress.value * STEP }],
    backgroundColor: interpolateColor(
      progress.value,
      [0, 1, 2],
      [restingKnobColor, restingKnobColor, colors.onMint]
    ),
  }), [colors, restingKnobColor]);

  const checkStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [1.4, 2], [0, 1], 'clamp'),
    transform: [{ scale: interpolate(progress.value, [1.4, 2], [0.4, 1], 'clamp') }],
  }));

  const labelStyle = useAnimatedStyle(() => ({
    transform: [{ scale: stamp.value }],
    color: interpolateColor(
      progress.value,
      [0, 1.3, 2],
      [colors.inkFaint, colors.accent, readyLabelColor]
    ),
  }), [colors, readyLabelColor]);

  const handlePress = () => {
    const next = ORDER[(index + 1) % ORDER.length];
    haptic(next === 'ready' ? 'success' : next === 'searching' ? 'medium' : 'light');
    onCycle();
  };

  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={handlePress}
        hitSlop={12}
        style={({ pressed }) => (pressed ? { opacity: 0.85 } : undefined)}
        accessibilityRole="switch"
        accessibilityLabel={`${language === 'en' ? 'Gift status' : 'Hediye durumu'}: ${displayStatusLabel}`}
        accessibilityState={{ checked: status === 'ready' }}
      >
        <Animated.View style={[styles.track, trackStyle]}>
          <Animated.View style={[styles.knob, { shadowColor: colors.shadow }, knobStyle]}>
            <Animated.View style={checkStyle}>
              <Feather name="check" size={13} color={colors.mint} />
            </Animated.View>
          </Animated.View>
        </Animated.View>
      </Pressable>
      <Animated.Text style={[styles.label, labelStyle]}>{displayStatusLabel}</Animated.Text>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { alignItems: 'flex-end' },
  track: {
    width: TRACK_W,
    height: KNOB + PAD * 2,
    borderRadius: (KNOB + PAD * 2) / 2,
    padding: PAD,
    justifyContent: 'center',
  },
  knob: {
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.16,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1.5 },
    elevation: 2,
  },
  label: {
    marginTop: 5,
    fontFamily: fonts.sansSemi,
    fontSize: 11,
    letterSpacing: 0.1,
  },
});
