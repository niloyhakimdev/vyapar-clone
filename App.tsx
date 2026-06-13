import 'react-native-gesture-handler'; // Must be at the very top
import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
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
  const language = useSettingsStore((state) => state.settings.language);
  const theme = useSettingsStore((state) => state.settings.theme);
  const [launchVisible, setLaunchVisible] = useState(true);
  const effectiveMode = resolveThemeMode(theme.mode);
  const finishLaunch = useCallback(() => setLaunchVisible(false), []);

  return (
    <SafeAreaProvider>
      <View style={{ flex: 1, backgroundColor: effectiveMode === 'dark' ? '#111827' : '#FFFFFF', direction: language === 'ar' ? 'rtl' : 'ltr' }}>
        <NavigationContainer key={`${language}-${effectiveMode}-${theme.primaryColor}-${theme.accentColor}`}>
          {isLoggedIn ? <AppNavigator /> : <AuthNavigator />}
        </NavigationContainer>
        {launchVisible ? <PremiumLaunchScreen onDone={finishLaunch} /> : null}
      </View>
      <StatusBar style={effectiveMode === 'dark' ? 'light' : 'dark'} />
    </SafeAreaProvider>
  );
}
