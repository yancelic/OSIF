import { Platform, StyleSheet, ViewStyle } from 'react-native';
import { ThemeMode } from '../types';

/**
 * OSIF "Sorbet & Velvet" tasarım sistemi.
 * Ana palet: Frozen Water (#D0FEF5), Blush Pop (#FAB2EA),
 * Night Bordeaux (#4A051C), Tropical Mint (#52FFB8), Dark Raspberry (#830A48).
 */
export const palette = {
  frozenWater: '#D0FEF5',
  blushPop: '#FAB2EA',
  nightBordeaux: '#4A051C',
  tropicalMint: '#52FFB8',
  darkRaspberry: '#830A48',
} as const;

export const lightColors = {
  canvas: '#F4FDFB',       // ferah Frozen Water sisi
  canvasAlt: '#FDF4FB',    // yumuşak Blush Pop sisi
  surface: '#FFFFFF',      // bulut beyazı kart yüzeyi
  surfaceSoft: '#E5FCF6',  // soft nane kapsül / input yüzeyi
  surfaceBlush: '#FCE7F7', // sıcak gül vurgu yüzeyi
  surfaceMint: '#D0FEF5',  // Frozen Water vurgu yüzeyi
  surfaceAccent: '#830A48',// Dark Raspberry kadife hero yüzeyi
  ink: '#4A051C',          // Night Bordeaux ana metin
  inkMuted: '#7C4B60',     // ikincil mürdüm-gül metin
  inkFaint: '#9E7386',     // üçüncül metin / placeholder
  hairline: 'rgba(74, 5, 28, 0.08)',
  borderSoft: 'rgba(131, 10, 72, 0.14)',
  accent: '#830A48',       // Dark Raspberry birincil vurgu
  accentSoft: 'rgba(131, 10, 72, 0.10)',
  blush: '#FAB2EA',        // Blush Pop
  mint: '#52FFB8',         // Tropical Mint
  onAccent: '#FFFFFF',
  onMint: '#4A051C',
  onBlush: '#4A051C',
  shadow: '#4A051C',
  // Geriye dönük uyumlu alias'lar
  bone: '#E5FCF6',
  stone: '#F6D6EE',
  accentMuted: 'rgba(131, 10, 72, 0.10)',
} as const;

export const darkColors = {
  canvas: '#26030F',       // derin kadife Night Bordeaux zemin
  canvasAlt: '#350516',
  surface: '#4A051C',      // Night Bordeaux kart yüzeyi
  surfaceSoft: '#5C0A28',  // gömülü input / kapsül / track
  surfaceBlush: 'rgba(250, 178, 234, 0.16)',
  surfaceMint: 'rgba(82, 255, 184, 0.16)',
  surfaceAccent: '#830A48',// Dark Raspberry kadife hero yüzeyi
  ink: '#F0FFFC',          // aydınlık Frozen Water beyazı
  inkMuted: '#E9B9DE',     // yumuşak Blush Pop gülü
  inkFaint: '#B6809D',     // soluk orkide
  hairline: 'rgba(208, 254, 245, 0.12)',
  borderSoft: 'rgba(250, 178, 234, 0.22)',
  accent: '#FAB2EA',       // aydınlık Blush Pop birincil vurgu
  accentSoft: 'rgba(250, 178, 234, 0.18)',
  blush: '#FAB2EA',        // Blush Pop
  mint: '#52FFB8',         // Tropical Mint parıltısı
  onAccent: '#4A051C',
  onMint: '#4A051C',
  onBlush: '#4A051C',
  shadow: '#120007',
  // Geriye dönük uyumlu alias'lar
  bone: '#5C0A28',
  stone: '#6F0E37',
  accentMuted: 'rgba(250, 178, 234, 0.18)',
} as const;

export type ThemeColors = {
  readonly [K in keyof typeof lightColors]: string;
};

export const colors = lightColors;

export function getThemeColors(mode: ThemeMode = 'light'): ThemeColors {
  return mode === 'dark' ? darkColors : lightColors;
}

/**
 * Android RN statik Google fontlarında fontWeight ile birlikte kullanım sistem fontuna düşürebilir;
 * bu yüzden her ağırlık için doğrudan ilgili font token'ı kullanılmalıdır.
 */
export const fonts = {
  display: 'Quicksand_600SemiBold',
  displayBold: 'Quicksand_700Bold',
  displayItalic: 'Nunito_500Medium_Italic',
  serif: 'Quicksand_600SemiBold',
  sans: 'Nunito_400Regular',
  sansMedium: 'Nunito_500Medium',
  sansSemi: 'Nunito_600SemiBold',
  sansBold: 'Nunito_700Bold',
  mono: Platform.select({ ios: 'Menlo', default: 'monospace' }) as string,
};

export const radii = {
  xs: 10,
  sm: 14,
  md: 18,
  lg: 22,
  xl: 28,
  pill: 999,
} as const;

export const space = { xs: 4, sm: 8, md: 16, lg: 22, xl: 30, xxl: 48 } as const;

export function getCardShadow(themeColors: ThemeColors, mode: ThemeMode = 'light'): ViewStyle {
  return {
    shadowColor: themeColors.shadow,
    shadowOpacity: mode === 'dark' ? 0.32 : 0.07,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: mode === 'dark' ? 4 : 3,
  };
}

export function getAvatarTone(
  name: string,
  themeColors: ThemeColors,
  mode: ThemeMode = 'light'
): { bg: string; fg: string } {
  const input = (name || '').trim();
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  const bucket = hash % 3;
  if (bucket === 0) {
    return {
      bg: themeColors.surfaceMint,
      fg: mode === 'dark' ? palette.frozenWater : palette.nightBordeaux,
    };
  }
  if (bucket === 1) {
    return {
      bg: themeColors.surfaceBlush,
      fg: mode === 'dark' ? palette.blushPop : palette.darkRaspberry,
    };
  }
  return {
    bg: mode === 'dark' ? 'rgba(82, 255, 184, 0.22)' : '#D7FEEE',
    fg: mode === 'dark' ? palette.tropicalMint : palette.nightBordeaux,
  };
}

export const type = StyleSheet.create({
  display: {
    fontFamily: fonts.displayBold,
    fontSize: 36,
    lineHeight: 42,
    letterSpacing: -0.6,
    color: colors.ink,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 20,
    lineHeight: 26,
    letterSpacing: -0.2,
    color: colors.ink,
  },
  numeral: {
    fontFamily: fonts.displayBold,
    fontSize: 28,
    lineHeight: 32,
    letterSpacing: -0.5,
    color: colors.ink,
  },
  body: {
    fontFamily: fonts.sans,
    fontSize: 15,
    lineHeight: 23,
    color: colors.ink,
  },
  meta: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    lineHeight: 19,
    color: colors.inkMuted,
  },
  eyebrow: {
    fontFamily: fonts.sansSemi,
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0.1,
    color: colors.inkMuted,
  },
});

/** Yumuşak, yastıksı his veren yay profilleri */
export const springs = {
  /** Basılma / bırakılma: yumuşak, akışkan tepki */
  press: { damping: 16, stiffness: 420, mass: 0.55 },
  /** Mekanik anahtar: nazik yerine oturma */
  detent: { damping: 13, stiffness: 280, mass: 0.7 },
  /** Damga / vurgu geri tepmesi */
  stamp: { damping: 10, stiffness: 320, mass: 0.6 },
  /** Geniş yüzey geçişleri */
  soft: { damping: 18, stiffness: 220, mass: 0.8 },
} as const;

export const hairlineWidth = 1;
