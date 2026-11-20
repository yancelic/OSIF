import React, { useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { PressableScale } from './PressableScale';
import { fonts, palette, radii, springs } from './theme';
import { usePreferences } from '../context/AppContext';

interface Props {
  label: string;
  count: number;
  active: boolean;
  onPress: () => void;
}

/** Yumuşak kapsül filtre sekmesi: seçili durumda koyu böğürtlen / gül vurgusu ve nane sayaç. */
export const FilterTab: React.FC<Props> = React.memo(({ label, count, active, onPress }) => {
  const { colors, themeMode } = usePreferences();
  const isDark = themeMode === 'dark';
  const focus = useSharedValue(active ? 1 : 0);
  const mountedRef = useRef(false);

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      focus.value = active ? 1 : 0;
      return;
    }
    focus.value = withSpring(active ? 1 : 0, springs.press);
  }, [active, focus]);

  const pillMotion = useAnimatedStyle(() => ({
    transform: [{ scale: 0.98 + 0.02 * focus.value }],
  }));

  const pillBg = active
    ? (isDark ? colors.blush : colors.ink)
    : colors.surface;
  const pillBorder = active
    ? (isDark ? colors.blush : colors.ink)
    : colors.hairline;
  const textColor = active
    ? (isDark ? colors.onBlush : palette.frozenWater)
    : colors.inkMuted;
  const badgeBg = active
    ? palette.tropicalMint
    : colors.surfaceSoft;
  const badgeText = active
    ? palette.nightBordeaux
    : colors.inkMuted;

  return (
    <Animated.View style={pillMotion}>
      <PressableScale
        onPress={onPress}
        inScrollView
        hapticProfile="light"
        scaleTo={0.95}
        style={[
          styles.tab,
          {
            backgroundColor: pillBg,
            borderColor: pillBorder,
          },
        ]}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
      >
        <Text
          style={[
            styles.text,
            {
              color: textColor,
              fontFamily: active ? fonts.sansSemi : fonts.sansMedium,
            },
          ]}
        >
          {label}
        </Text>
        <View style={[styles.countPill, { backgroundColor: badgeBg }]}>
          <Text style={[styles.countText, { color: badgeText }]}>{count}</Text>
        </View>
      </PressableScale>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginRight: 10,
    paddingHorizontal: 15,
    paddingVertical: 9,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  text: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
  },
  countPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radii.pill,
    minWidth: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    lineHeight: 14,
  },
});
