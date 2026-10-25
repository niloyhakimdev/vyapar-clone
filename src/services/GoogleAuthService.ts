import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';
import { useEffect, useState } from 'react';
import { Alert, Platform } from 'react-native';
import { useAuthStore } from '../store/useAuthStore';

// Ensure browser session redirect is handled
WebBrowser.maybeCompleteAuthSession();

const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '';

// Configure Google Play Services native Sign-In
if (Platform.OS === 'android' || Platform.OS === 'ios') {
  try {
    GoogleSignin.configure({
      webClientId: webClientId || undefined,
      scopes: ['profile', 'email'],
    });
  } catch (err) {
    console.warn('Failed to configure GoogleSignin:', err);
  }
}

export interface GoogleUserProfile {
  id: string;
  email: string;
  name: string;
  given_name?: string;
  family_name?: string;
  picture?: string;
  verified_email?: boolean;
}

export function useGoogleAuth() {
  const loginGoogle = useAuthStore((state) => state.loginGoogle);
  const [isAuthenticating, setIsAuthenticating] = useState(false);

  const androidClientId = process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || '';
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || '';

  const [request, response, expoPromptAsync] = Google.useAuthRequest({
    androidClientId: androidClientId || undefined,
    iosClientId: iosClientId || undefined,
    webClientId: webClientId || undefined,
    scopes: ['openid', 'profile', 'email'],
  });

  useEffect(() => {
    if (response?.type === 'success') {
      const accessToken = response.authentication?.accessToken;
      if (accessToken) {
        void fetchGoogleUserInfo(accessToken);
      }
    } else if (response?.type === 'error') {
      setIsAuthenticating(false);
      Alert.alert(
        'Google Sign-In Error',
        response.error?.message || 'Authentication was cancelled or failed.',
      );
    } else if (response?.type === 'dismiss') {
      setIsAuthenticating(false);
    }
  }, [response]);

  const fetchGoogleUserInfo = async (token: string) => {
    try {
      setIsAuthenticating(true);
      const res = await fetch('https://www.googleapis.com/userinfo/v2/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        throw new Error('Failed to fetch user profile from Google.');
      }
      const data: GoogleUserProfile = await res.json();
      await loginGoogle({
        email: data.email,
        name: data.name,
        photoUrl: data.picture,
      });
    } catch (error: any) {
      Alert.alert('Google Sign-In Failed', error?.message || 'Could not complete login.');
    } finally {
      setIsAuthenticating(false);
    }
  };

  const signInWithGoogle = async () => {
    setIsAuthenticating(true);
    try {
      // 1. Try Native Google Sign-In Popup (Bottom sheet) on Android / iOS
      if (Platform.OS === 'android' || Platform.OS === 'ios') {
        try {
          await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
          const signinResult = await GoogleSignin.signIn();
          if (signinResult.type === 'success' && signinResult.data?.user) {
            const user = signinResult.data.user;
            await loginGoogle({
              email: user.email,
              name: user.name || user.givenName || 'Google User',
              photoUrl: user.photo || undefined,
            });
            setIsAuthenticating(false);
            return { type: 'success', user };
          } else if (signinResult.type === 'cancelled') {
            setIsAuthenticating(false);
            return { type: 'cancel' };
          }
        } catch (nativeError: any) {
          if (nativeError.code === statusCodes.SIGN_IN_CANCELLED) {
            setIsAuthenticating(false);
            return { type: 'cancel' };
          }
          if (nativeError.code === statusCodes.IN_PROGRESS) {
            return { type: 'in_progress' };
          }
          console.warn('Native Google Sign-In failed or not available, falling back:', nativeError);
        }
      }

      // 2. Fallback to Web Browser Auth Request
      const result = await expoPromptAsync();
      return result;
    } catch (error: any) {
      setIsAuthenticating(false);
      Alert.alert('Google Sign-In', error?.message || 'Failed to open Google login sheet.');
      return { type: 'error', error };
    } finally {
      setIsAuthenticating(false);
    }
  };

  return {
    request,
    response,
    promptAsync: signInWithGoogle,
    signInWithGoogle,
    isAuthenticating,
    hasConfiguredClientId: Boolean(webClientId || androidClientId),
  };
}
