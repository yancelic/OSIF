import React from 'react';
import { StyleSheet, View } from 'react-native';
import { usePreferences } from '../context/AppContext';
import { palette } from './theme';

interface Props {
  variant?: 'default' | 'modal';
}

/**
 * Ekranların üst kısmında yumuşak bir mood-app atmosferi oluşturan
 * etkileşimsiz pastel aura katmanı.
 */
export const SoftAura: React.FC<Props> = React.memo(({ variant = 'default' }) => {
  const { themeMode } = usePreferences();
  const isDark = themeMode === 'dark';
  const compact = variant === 'modal';

  return (
    <View
      pointerEvents="none"
      renderToHardwareTextureAndroid
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.container, compact && styles.containerCompact]}
    >
      <View
        style={[
          styles.orbTopLeft,
          compact && styles.orbTopLeftCompact,
          {
            backgroundColor: isDark ? palette.darkRaspberry : palette.frozenWater,
            opacity: isDark ? 0.34 : 0.78,
          },
        ]}
      />
      <View
        style={[
          styles.orbTopRight,
          compact && styles.orbTopRightCompact,
          {
            backgroundColor: palette.blushPop,
            opacity: isDark ? 0.16 : 0.36,
          },
        ]}
      />
      <View
        style={[
          styles.orbCenterGlow,
          compact && styles.orbCenterGlowCompact,
          {
            backgroundColor: palette.tropicalMint,
            opacity: isDark ? 0.08 : 0.18,
          },
        ]}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 340,
    overflow: 'hidden',
  },
  containerCompact: {
    height: 220,
  },
  orbTopLeft: {
    position: 'absolute',
    width: 300,
    height: 300,
    borderRadius: 999,
    top: -110,
    left: -80,
  },
  orbTopLeftCompact: {
    width: 220,
    height: 220,
    top: -90,
    left: -60,
  },
  orbTopRight: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 999,
    top: -70,
    right: -75,
  },
  orbTopRightCompact: {
    width: 200,
    height: 200,
    top: -65,
    right: -60,
  },
  orbCenterGlow: {
    position: 'absolute',
    width: 210,
    height: 210,
    borderRadius: 999,
    top: 40,
    left: '26%',
  },
  orbCenterGlowCompact: {
    width: 150,
    height: 150,
    top: 16,
  },
});
