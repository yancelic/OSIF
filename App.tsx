import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  Keyboard,
  StatusBar,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  SharedValue,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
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
import { StatsScreen } from './src/screens/StatsScreen';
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
} from './src/ui/theme';

type FeatherIconName = React.ComponentProps<typeof Feather>['name'];

const TabItem = React.memo<{
  label: string;
  iconName: FeatherIconName;
  index: number;
  scrollX: SharedValue<number>;
  pageWidth: number;
  active: boolean;
  compact?: boolean;
  onPress: () => void;
  colors: ThemeColors;
  themeMode: ThemeMode;
}>(({ label, iconName, index, scrollX, pageWidth, active, compact = false, onPress, colors, themeMode }) => {
  const pillStyle = useAnimatedStyle(() => {
    const progress = pageWidth > 0 ? scrollX.value / pageWidth : 0;
    const strength = Math.max(0, 1 - Math.abs(progress - index));
    return {
      opacity: strength,
      transform: [{ scale: 0.9 + 0.1 * strength }],
    };
  }, [pageWidth, index]);

  const activeTint = themeMode === 'dark' ? colors.mint : colors.accent;
  const activeBg = themeMode === 'dark' ? colors.surfaceMint : colors.surfaceBlush;
  const tint = active ? activeTint : colors.inkFaint;

  return (
    <PressableScale
      onPress={onPress}
      hitSlop={{ top: 6, bottom: 6, left: 2, right: 2 }}
      hapticProfile="light"
      scaleTo={0.94}
      style={[styles.tab, compact && styles.tabCompact]}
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
        minimumFontScale={compact ? 0.68 : 0.8}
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

const MainNavigator: React.FC = () => {
  const { activeScreen, navigateTo, selectContact, selectedContactId } =
    useScreenNavigation();
  const { themeMode, colors, isDevMode, t } = usePreferences();
  const { width } = useWindowDimensions();

  const [secondaryMounted, setSecondaryMounted] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSecondaryMounted(true);
    }, 180);
    return () => clearTimeout(timer);
  }, []);

  const screens = useMemo<ScreenType[]>(
    () => (isDevMode
      ? ['dashboard', 'contact_detail', 'stats', 'settings', 'debug']
      : ['dashboard', 'contact_detail', 'stats', 'settings']),
    [isDevMode]
  );

  const scrollRef = useRef<Animated.ScrollView>(null);
  const scrollX = useSharedValue(0);

  const activeScreenRef = useRef(activeScreen);
  activeScreenRef.current = activeScreen;
  const screensRef = useRef(screens);
  screensRef.current = screens;
  const widthRef = useRef(width);
  widthRef.current = width;

  const currentPageRef = useRef(0);
  const programmaticTargetRef = useRef<number | null>(null);
  const dragSettleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const programmaticResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevWidthRef = useRef(width);

  useEffect(() => {
    return () => {
      if (dragSettleTimerRef.current) clearTimeout(dragSettleTimerRef.current);
      if (programmaticResetTimerRef.current) clearTimeout(programmaticResetTimerRef.current);
    };
  }, []);

  useEffect(() => {
    Keyboard.dismiss();
  }, [activeScreen]);

  // Eğer geliştirici modu kapalıysa ve aktif ekran debug ise Dashboard'a yönlendir
  useEffect(() => {
    if (!isDevMode && activeScreen === 'debug') {
      navigateTo('dashboard');
    }
  }, [isDevMode, activeScreen, navigateTo]);

  const settlePage = useCallback(
    (offsetX: number) => {
      const pageWidth = widthRef.current;
      if (pageWidth <= 0) return;

      const list = screensRef.current;
      const rawIndex = Math.round(offsetX / pageWidth);
      const clampedIndex = Math.max(0, Math.min(list.length - 1, rawIndex));

      if (programmaticTargetRef.current !== null && clampedIndex !== programmaticTargetRef.current) {
        return;
      }

      programmaticTargetRef.current = null;
      if (programmaticResetTimerRef.current) {
        clearTimeout(programmaticResetTimerRef.current);
        programmaticResetTimerRef.current = null;
      }

      currentPageRef.current = clampedIndex;
      const targetScreen = list[clampedIndex];
      if (targetScreen && targetScreen !== activeScreenRef.current) {
        navigateTo(targetScreen);
      }
    },
    [navigateTo]
  );

  const handleBeginDrag = useCallback(() => {
    if (dragSettleTimerRef.current) {
      clearTimeout(dragSettleTimerRef.current);
      dragSettleTimerRef.current = null;
    }
    programmaticTargetRef.current = null;
    if (programmaticResetTimerRef.current) {
      clearTimeout(programmaticResetTimerRef.current);
      programmaticResetTimerRef.current = null;
    }
  }, []);

  const handleEndDrag = useCallback(
    (offsetX: number) => {
      if (dragSettleTimerRef.current) {
        clearTimeout(dragSettleTimerRef.current);
      }
      dragSettleTimerRef.current = setTimeout(() => {
        dragSettleTimerRef.current = null;
        settlePage(offsetX);
      }, 120);
    },
    [settlePage]
  );

  const handleMomentumBegin = useCallback(() => {
    if (dragSettleTimerRef.current) {
      clearTimeout(dragSettleTimerRef.current);
      dragSettleTimerRef.current = null;
    }
  }, []);

  const handleMomentumEnd = useCallback(
    (offsetX: number) => {
      if (dragSettleTimerRef.current) {
        clearTimeout(dragSettleTimerRef.current);
        dragSettleTimerRef.current = null;
      }
      settlePage(offsetX);
    },
    [settlePage]
  );

  const scrollHandler = useAnimatedScrollHandler(
    {
      onScroll: (event) => {
        scrollX.value = event.contentOffset.x;
      },
      onBeginDrag: () => {
        scheduleOnRN(handleBeginDrag);
      },
      onEndDrag: (event) => {
        scheduleOnRN(handleEndDrag, event.contentOffset.x);
      },
      onMomentumBegin: () => {
        scheduleOnRN(handleMomentumBegin);
      },
      onMomentumEnd: (event) => {
        scheduleOnRN(handleMomentumEnd, event.contentOffset.x);
      },
    },
    [handleBeginDrag, handleEndDrag, handleMomentumBegin, handleMomentumEnd, scrollX]
  );

  // Sekme tıklaması, kişi açılışı veya ekran genişliği değişiminde sayfayı senkronize et
  useEffect(() => {
    const targetIndex = screens.indexOf(activeScreen);
    if (targetIndex < 0 || width <= 0) return;

    const widthChanged = prevWidthRef.current !== width;
    prevWidthRef.current = width;

    if (targetIndex === currentPageRef.current && !widthChanged) {
      return;
    }

    const animateScroll = !widthChanged && !selectedContactId;
    currentPageRef.current = targetIndex;

    if (dragSettleTimerRef.current) {
      clearTimeout(dragSettleTimerRef.current);
      dragSettleTimerRef.current = null;
    }
    if (programmaticResetTimerRef.current) {
      clearTimeout(programmaticResetTimerRef.current);
      programmaticResetTimerRef.current = null;
    }

    if (animateScroll) {
      programmaticTargetRef.current = targetIndex;
      programmaticResetTimerRef.current = setTimeout(() => {
        programmaticTargetRef.current = null;
        programmaticResetTimerRef.current = null;
      }, 450);
    } else {
      programmaticTargetRef.current = null;
      scrollX.value = targetIndex * width;
    }

    scrollRef.current?.scrollTo({
      x: targetIndex * width,
      y: 0,
      animated: animateScroll,
    });
  }, [activeScreen, width, screens, selectedContactId, scrollX]);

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

  const handleStatsPress = useCallback(() => {
    navigateTo('stats');
  }, [navigateTo]);

  const handleSettingsPress = useCallback(() => {
    navigateTo('settings');
  }, [navigateTo]);

  const handleDebugPress = useCallback(() => {
    navigateTo('debug');
  }, [navigateTo]);

  const dockShadow = useMemo(() => getCardShadow(colors, themeMode), [colors, themeMode]);

  return (
    <View style={[styles.root, { backgroundColor: colors.canvas }]}>
      <StatusBar
        barStyle={themeMode === 'dark' ? 'light-content' : 'dark-content'}
        backgroundColor={colors.canvas}
      />

      <Animated.ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        directionalLockEnabled
        nestedScrollEnabled
        showsHorizontalScrollIndicator={false}
        bounces={false}
        overScrollMode="never"
        decelerationRate="fast"
        keyboardDismissMode="on-drag"
        scrollEnabled={!selectedContactId}
        scrollEventThrottle={16}
        onScroll={scrollHandler}
        style={styles.stage}
        contentContainerStyle={{ width: width * screens.length }}
      >
        <View style={{ width, flex: 1 }}>
          <DashboardScreen />
        </View>
        <View style={{ width, flex: 1 }}>
          {(secondaryMounted || activeScreen === 'contact_detail') ? <ContactDetailScreen /> : null}
        </View>
        <View style={{ width, flex: 1 }}>
          {(secondaryMounted || activeScreen === 'stats') ? <StatsScreen /> : null}
        </View>
        <View style={{ width, flex: 1 }}>
          {(secondaryMounted || activeScreen === 'settings') ? <SettingsScreen /> : null}
        </View>
        {isDevMode && (
          <View style={{ width, flex: 1 }}>
            <DebugScreen />
          </View>
        )}
      </Animated.ScrollView>

      <SafeAreaView
        style={styles.dockSafeArea}
        edges={['bottom', 'left', 'right']}
      >
        <View
          style={[
            styles.dockPill,
            isDevMode && styles.dockPillCompact,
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
            index={0}
            scrollX={scrollX}
            pageWidth={width}
            active={activeScreen === 'dashboard'}
            compact={isDevMode}
            onPress={handleDashboardPress}
            colors={colors}
            themeMode={themeMode}
          />
          <TabItem
            label={t('tabContacts')}
            iconName="users"
            index={1}
            scrollX={scrollX}
            pageWidth={width}
            active={activeScreen === 'contact_detail'}
            compact={isDevMode}
            onPress={handleContactsTabPress}
            colors={colors}
            themeMode={themeMode}
          />
          <TabItem
            label={t('tabStats')}
            iconName="bar-chart-2"
            index={2}
            scrollX={scrollX}
            pageWidth={width}
            active={activeScreen === 'stats'}
            compact={isDevMode}
            onPress={handleStatsPress}
            colors={colors}
            themeMode={themeMode}
          />
          <TabItem
            label={t('tabSettings')}
            iconName="sliders"
            index={3}
            scrollX={scrollX}
            pageWidth={width}
            active={activeScreen === 'settings'}
            compact={isDevMode}
            onPress={handleSettingsPress}
            colors={colors}
            themeMode={themeMode}
          />
          {isDevMode && (
            <TabItem
              label={t('tabDeveloper')}
              iconName="terminal"
              index={4}
              scrollX={scrollX}
              pageWidth={width}
              active={activeScreen === 'debug'}
              compact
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
  stage: { flex: 1 },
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
  dockPillCompact: {
    padding: 5,
    gap: 2,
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
  tabCompact: {
    paddingHorizontal: 2,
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
