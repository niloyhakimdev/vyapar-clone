import 'react-native-gesture-handler'; // Must be at the very top
import React, { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import './src/i18n'; 
import AuthNavigator from './src/navigation/AuthNavigator';
import AppNavigator from './src/navigation/AppNavigator';
import { useAuthStore } from './src/store/useAuthStore';
import { resolveThemeMode, useSettingsStore } from './src/store/useSettingsStore';
import { useAppBootstrap } from './src/hooks/useAppBootstrap';
import PremiumLaunchScreen from './src/components/PremiumLaunchScreen';

export default function App() {
  useAppBootstrap();
  const isLoggedIn = useAuthStore((state) => state.isLoggedIn);
  const theme = useSettingsStore((state) => state.settings.theme);
  const [launchVisible, setLaunchVisible] = useState(true);
  const effectiveMode = resolveThemeMode(theme.mode);
  const finishLaunch = useCallback(() => setLaunchVisible(false), []);

  const navTheme = useMemo(() => {
    const base = effectiveMode === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: theme.primaryColor || '#0A83D8',
        background: effectiveMode === 'dark' ? '#111827' : '#FFFFFF',
        card: effectiveMode === 'dark' ? '#1F2937' : '#FFFFFF',
        text: effectiveMode === 'dark' ? '#F9FAFB' : '#111827',
      },
    };
  }, [effectiveMode, theme.primaryColor]);

  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: effectiveMode === 'dark' ? '#111827' : '#FFFFFF' }}>
        <NavigationContainer theme={navTheme}>
          {isLoggedIn ? <AppNavigator /> : <AuthNavigator />}
        </NavigationContainer>
        {launchVisible ? <PremiumLaunchScreen onDone={finishLaunch} /> : null}
      </View>
      <StatusBar style={effectiveMode === 'dark' ? 'light' : 'dark'} />
    </SafeAreaProvider>
  );
}
