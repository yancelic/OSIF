import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { usePreferences } from '../context/AppContext';
import { SoftAura } from './SoftAura';
import { fonts, palette, springs } from './theme';

const FONT_SIZE = 42;

const COLLAPSE_DELAY = 800;
const COLLAPSE_DURATION = 700;
const EXIT_DELAY = 1800;
const EXIT_DURATION = 400;

interface Props {
  onAnimationComplete: () => void;
}

/** Baş harf: vurgulu, kalın, display (Quicksand Bold) */
const Initial: React.FC<{ ch: string; color: string }> = ({ ch, color }) => (
  <Text style={[styles.initial, { color }]}>{ch}</Text>
);

/**
 * Daralan ara segment. Metin ölçülür (absolute, genişliği wrapper'ı etkilemez),
 * sonra wrapper genişliği ölçülen değerden 0'a çöker.
 */
const Collapsing: React.FC<{
  text: string;
  progress: SharedValue<number>; // 0 = açık, 1 = kapalı
  color: string;
}> = ({ text, progress, color }) => {
  const width = useSharedValue(text.length * FONT_SIZE * 0.5);
  const style = useAnimatedStyle(() => ({
    width: width.value * (1 - progress.value),
    opacity: Math.max(0, 1 - progress.value * 1.4),
  }));

  return (
    <Animated.View style={[styles.segment, style]}>
      <Text
        numberOfLines={1}
        style={[styles.rest, { color }]}
        onTextLayout={(e) => {
          const w = e.nativeEvent.lines[0]?.width;
          if (w) width.value = Math.ceil(w) + 1;
        }}
      >
        {text}
      </Text>
    </Animated.View>
  );
};

/** Kelime boşluğu: ara harflerle birlikte sıfıra çöker */
const Gap: React.FC<{ progress: SharedValue<number> }> = ({ progress }) => {
  const style = useAnimatedStyle(() => ({ width: FONT_SIZE * 0.28 * (1 - progress.value) }));
  return <Animated.View style={style} />;
};

export const OSIFSplash: React.FC<Props> = ({ onAnimationComplete }) => {
  const { colors } = usePreferences();
  const progress = useSharedValue(0);
  const scale = useSharedValue(1);
  const fade = useSharedValue(1);
  const dotPop = useSharedValue(0);

  const lock = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  };

  useEffect(() => {
    progress.value = withDelay(
      COLLAPSE_DELAY,
      withTiming(
        1,
        { duration: COLLAPSE_DURATION, easing: Easing.bezier(0.65, 0, 0.35, 1) },
        (finished) => {
          if (finished) {
            runOnJS(lock)();
            scale.value = withSpring(1.04, springs.stamp);
          }
        }
      )
    );
    dotPop.value = withDelay(
      COLLAPSE_DELAY + COLLAPSE_DURATION - 60,
      withSpring(1, springs.stamp)
    );
    scale.value = withDelay(
      EXIT_DELAY,
      withTiming(0.98, { duration: EXIT_DURATION, easing: Easing.out(Easing.quad) })
    );
    fade.value = withDelay(
      EXIT_DELAY,
      withTiming(
        0,
        { duration: EXIT_DURATION, easing: Easing.inOut(Easing.quad) },
        (finished) => {
          if (finished) runOnJS(onAnimationComplete)();
        }
      )
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const containerStyle = useAnimatedStyle(() => ({ opacity: fade.value }));
  const wordStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const dotStyle = useAnimatedStyle(() => ({
    opacity: dotPop.value,
    transform: [{ scale: dotPop.value }],
  }));

  return (
    <Animated.View
      style={[styles.container, { backgroundColor: colors.canvas }, containerStyle]}
      pointerEvents="auto"
    >
      <SoftAura />
      <Animated.View style={[styles.row, wordStyle]}>
        <Initial ch="O" color={colors.accent} />
        <Collapsing text="h" progress={progress} color={colors.ink} />
        <Gap progress={progress} />
        <Initial ch="S" color={colors.accent} />
        <Collapsing text="hit" progress={progress} color={colors.ink} />
        <Gap progress={progress} />
        <Initial ch="I" color={colors.accent} />
        <Gap progress={progress} />
        <Initial ch="F" color={colors.accent} />
        <Collapsing text="orgot" progress={progress} color={colors.ink} />
        <Animated.View style={[styles.mintDot, dotStyle]} />
      </Animated.View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center' },
  segment: { overflow: 'hidden', height: FONT_SIZE * 1.3 },
  initial: {
    fontFamily: fonts.displayBold,
    fontSize: FONT_SIZE,
    lineHeight: FONT_SIZE * 1.3,
    letterSpacing: -0.5,
  },
  rest: {
    fontFamily: fonts.display,
    fontSize: FONT_SIZE,
    letterSpacing: -0.5,
    position: 'absolute',
    left: 0,
    top: 0,
    width: 400,
    lineHeight: FONT_SIZE * 1.3,
  },
  mintDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: palette.tropicalMint,
    marginLeft: 6,
    marginTop: 14,
  },
});
