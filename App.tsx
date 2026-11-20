import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Keyboard,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useFonts } from 'expo-font';
import {
  Quicksand_600SemiBold,
  Quicksand_700Bold,
} from '@expo-google-fonts/quicksand';
import {
  Nunito_400Regular,
  Nunito_500Medium,
  Nunito_500Medium_Italic,
  Nunito_600SemiBold,
  Nunito_700Bold,
} from '@expo-google-fonts/nunito';
import {
  AppProvider,
  usePreferences,
  useScreenNavigation,
} from './src/context/AppContext';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { ContactDetailScreen } from './src/screens/ContactDetailScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { DebugScreen } from './src/screens/DebugScreen';
import { ScreenType, ThemeMode } from './src/types';
import { OSIFSplash } from './src/ui/OSIFSplash';
import { PressableScale } from './src/ui/PressableScale';
import {
  ThemeColors,
  fonts,
  getCardShadow,
  lightColors,
  radii,
  space,
  springs,
} from './src/ui/theme';

type FeatherIconName = React.ComponentProps<typeof Feather>['name'];

const TabItem = React.memo<{
  label: string;
  iconName: FeatherIconName;
  active: boolean;
  onPress: () => void;
  colors: ThemeColors;
  themeMode: ThemeMode;
}>(({ label, iconName, active, onPress, colors, themeMode }) => {
  const indicator = useSharedValue(active ? 1 : 0);
  const mountedRef = useRef(false);

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      indicator.value = active ? 1 : 0;
      return;
    }
    indicator.value = withSpring(active ? 1 : 0, springs.press);
  }, [active, indicator]);

  const pillStyle = useAnimatedStyle(() => ({
    opacity: indicator.value,
    transform: [{ scale: 0.9 + 0.1 * indicator.value }],
  }));

  const activeTint = themeMode === 'dark' ? colors.mint : colors.accent;
  const activeBg = themeMode === 'dark' ? colors.surfaceMint : colors.surfaceBlush;
  const tint = active ? activeTint : colors.inkFaint;

  return (
    <PressableScale
      onPress={onPress}
      hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
      hapticProfile="light"
      scaleTo={0.94}
      style={styles.tab}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          styles.tabPillBg,
          { backgroundColor: activeBg },
          pillStyle,
        ]}
      />
      <Feather name={iconName} size={18} color={tint} />
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        style={[
          styles.tabText,
          {
            color: tint,
            fontFamily: active ? fonts.sansBold : fonts.sansMedium,
          },
        ]}
      >
        {label}
      </Text>
    </PressableScale>
  );
});

const TabPane = React.memo<{
  active: boolean;
  backgroundColor: string;
  initialVisible?: boolean;
  Component: React.ComponentType;
}>(({ active, backgroundColor, initialVisible = false, Component }) => {
  const opacity = useSharedValue(initialVisible ? 1 : 0);
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      if (!initialVisible && active) {
        opacity.value = 0;
        opacity.value = withTiming(1, {
          duration: 140,
          easing: Easing.out(Easing.quad),
        });
      } else {
        opacity.value = active ? 1 : 0;
      }
      return;
    }

    if (active) {
      opacity.value = 0;
      opacity.value = withTiming(1, {
        duration: 140,
        easing: Easing.out(Easing.quad),
      });
    } else {
      opacity.value = 0;
    }
  }, [active, initialVisible, opacity]);

  const enterStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <View
      pointerEvents={active ? 'auto' : 'none'}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
      style={[
        StyleSheet.absoluteFill,
        active ? styles.paneActive : styles.paneHidden,
      ]}
    >
      <Animated.View style={[styles.paneInner, { backgroundColor }, enterStyle]}>
        <Component />
      </Animated.View>
    </View>
  );
});

const MainNavigator: React.FC = () => {
  const { activeScreen, navigateTo, selectContact, selectedContactId } =
    useScreenNavigation();
  const { themeMode, colors, isDevMode, t } = usePreferences();

  const [visited, setVisited] = useState<Record<ScreenType, boolean>>({
    dashboard: true,
    contact_detail: false,
    settings: false,
    debug: false,
  });

  useEffect(() => {
    setVisited((prev) => (prev[activeScreen] ? prev : { ...prev, [activeScreen]: true }));
  }, [activeScreen]);

  useEffect(() => {
    Keyboard.dismiss();
  }, [activeScreen]);

  // Eğer geliştirici modu kapalıysa ve aktif ekran debug ise Dashboard'a yönlendir
  useEffect(() => {
    if (!isDevMode && activeScreen === 'debug') {
      navigateTo('dashboard');
    }
  }, [isDevMode, activeScreen, navigateTo]);

  // Android Donanım Geri Tuşu: İç menüdeysek (seçili kişi) dışa dön, değilse ve ana menüde değilsek Dashboard'a dön
  useEffect(() => {
    const onBackPress = () => {
      if (selectedContactId) {
        selectContact(null);
        return true;
      }
      if (activeScreen !== 'dashboard') {
        navigateTo('dashboard');
        return true;
      }
      return false;
    };

    const backSubscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => backSubscription.remove();
  }, [selectedContactId, activeScreen, selectContact, navigateTo]);

  const handleDashboardPress = useCallback(() => {
    navigateTo('dashboard');
  }, [navigateTo]);

  const handleContactsTabPress = useCallback(() => {
    if (activeScreen === 'contact_detail' && selectedContactId) {
      selectContact(null);
    } else {
      navigateTo('contact_detail');
    }
  }, [activeScreen, selectedContactId, selectContact, navigateTo]);

  const handleSettingsPress = useCallback(() => {
    navigateTo('settings');
  }, [navigateTo]);

  const handleDebugPress = useCallback(() => {
    navigateTo('debug');
  }, [navigateTo]);

  const mountDashboard = visited.dashboard || activeScreen === 'dashboard';
  const mountContacts = visited.contact_detail || activeScreen === 'contact_detail';
  const mountSettings = visited.settings || activeScreen === 'settings';
  const mountDebug = isDevMode && (visited.debug || activeScreen === 'debug');

  const dockShadow = getCardShadow(colors, themeMode);

  return (
    <View style={[styles.root, { backgroundColor: colors.canvas }]}>
      <StatusBar
        barStyle={themeMode === 'dark' ? 'light-content' : 'dark-content'}
        backgroundColor={colors.canvas}
      />

      <View style={styles.stage}>
        {mountDashboard && (
          <TabPane
            active={activeScreen === 'dashboard'}
            backgroundColor={colors.canvas}
            initialVisible
            Component={DashboardScreen}
          />
        )}
        {mountContacts && (
          <TabPane
            active={activeScreen === 'contact_detail'}
            backgroundColor={colors.canvas}
            Component={ContactDetailScreen}
          />
        )}
        {mountSettings && (
          <TabPane
            active={activeScreen === 'settings'}
            backgroundColor={colors.canvas}
            Component={SettingsScreen}
          />
        )}
        {mountDebug && (
          <TabPane
            active={activeScreen === 'debug'}
            backgroundColor={colors.canvas}
            Component={DebugScreen}
          />
        )}
      </View>

      <SafeAreaView
        style={styles.dockSafeArea}
        edges={['bottom', 'left', 'right']}
      >
        <View
          style={[
            styles.dockPill,
            {
              backgroundColor: colors.surface,
              borderColor: colors.hairline,
            },
            dockShadow,
          ]}
        >
          <TabItem
            label={t('tabUpcoming')}
            iconName="calendar"
            active={activeScreen === 'dashboard'}
            onPress={handleDashboardPress}
            colors={colors}
            themeMode={themeMode}
          />
          <TabItem
            label={t('tabContacts')}
            iconName="users"
            active={activeScreen === 'contact_detail'}
            onPress={handleContactsTabPress}
            colors={colors}
            themeMode={themeMode}
          />
          <TabItem
            label={t('tabSettings')}
            iconName="sliders"
            active={activeScreen === 'settings'}
            onPress={handleSettingsPress}
            colors={colors}
            themeMode={themeMode}
          />
          {isDevMode && (
            <TabItem
              label={t('tabDeveloper')}
              iconName="terminal"
              active={activeScreen === 'debug'}
              onPress={handleDebugPress}
              colors={colors}
              themeMode={themeMode}
            />
          )}
        </View>
      </SafeAreaView>
    </View>
  );
};

export default function App() {
  const [splashDone, setSplashDone] = useState(false);
  const [fontsLoaded, fontError] = useFonts({
    Quicksand_600SemiBold,
    Quicksand_700Bold,
    Nunito_400Regular,
    Nunito_500Medium,
    Nunito_500Medium_Italic,
    Nunito_600SemiBold,
    Nunito_700Bold,
  });

  if (!fontsLoaded && !fontError) {
    return <View style={[styles.root, { backgroundColor: lightColors.canvas }]} />;
  }

  return (
    <SafeAreaProvider>
      <AppProvider>
        <MainNavigator />
        {!splashDone && (
          <View style={styles.splashLayer} pointerEvents="auto">
            <OSIFSplash onAnimationComplete={() => setSplashDone(true)} />
          </View>
        )}
      </AppProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  stage: { flex: 1, position: 'relative', overflow: 'hidden' },
  paneActive: { zIndex: 2, opacity: 1 },
  paneHidden: { zIndex: 0, opacity: 0 },
  paneInner: { flex: 1 },
  splashLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 9999,
    elevation: 9999,
  },
  dockSafeArea: {
    backgroundColor: 'transparent',
    paddingHorizontal: space.md,
    paddingTop: 6,
    paddingBottom: 8,
  },
  dockPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radii.xl,
    borderWidth: 1,
    padding: 6,
    gap: 4,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 4,
    minHeight: 50,
    borderRadius: radii.lg,
    gap: 3,
    position: 'relative',
  },
  tabPillBg: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: radii.lg,
  },
  tabText: {
    fontFamily: fonts.sansMedium,
    fontSize: 11,
    letterSpacing: 0.1,
  },
});
