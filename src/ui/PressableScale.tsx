import React from 'react';
import { Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { springs } from './theme';
import { haptic, HapticProfile } from './haptics';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface Props extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle>;
  /** Basılı durumdaki ölçek (varsayılan 0.96) */
  scaleTo?: number;
  /** onPress anında tetiklenen haptic profili (varsayılan light) */
  hapticProfile?: HapticProfile;
  /** ScrollView içinde kaydırma sırasında yanlışlıkla basılma gecikmesi ekler */
  inScrollView?: boolean;
}

/**
 * Mekanik düğme hissi: basıldığı anda UI thread'de ezilir,
 * bırakılınca yay ile geri tepip yerine oturur.
 */
export const PressableScale: React.FC<Props> = ({
  style,
  scaleTo = 0.96,
  hapticProfile = 'light',
  inScrollView = false,
  unstable_pressDelay,
  onPress,
  onPressIn,
  onPressOut,
  children,
  ...rest
}) => {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const pressDelay = unstable_pressDelay ?? (inScrollView ? 50 : undefined);

  return (
    <AnimatedPressable
      {...rest}
      unstable_pressDelay={pressDelay}
      style={[style, animatedStyle]}
      onPressIn={(e) => {
        scale.value = withTiming(scaleTo, {
          duration: 75,
          easing: Easing.out(Easing.quad),
        });
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.value = withSpring(1, springs.press);
        onPressOut?.(e);
      }}
      onPress={(e) => {
        haptic(hapticProfile);
        onPress?.(e);
      }}
    >
      {children}
    </AnimatedPressable>
  );
};
