import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Path } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../store/useAuthStore';
import { COLORS } from '../constants/theme';

const BLUE = '#087EA3';
const STORAGE_KEY = '@hisabi_google_account';

export function GoogleGIcon({ size = 22 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <Path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <Path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <Path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </Svg>
  );
}

interface Props {
  visible: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function GoogleSignInModal({ visible, onClose, onSuccess }: Props) {
  const { t } = useTranslation();
  const loginGoogle = useAuthStore((state) => state.loginGoogle);
  const isLoading = useAuthStore((state) => state.isLoading);

  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [lastAccount, setLastAccount] = useState<{ email: string; name: string } | null>(null);
  const [validationError, setValidationError] = useState('');

  useEffect(() => {
    if (visible) {
      setValidationError('');
      void AsyncStorage.getItem(STORAGE_KEY).then((data) => {
        if (data) {
          try {
            const parsed = JSON.parse(data);
            if (parsed.email) {
              setLastAccount(parsed);
              setEmail(parsed.email);
              setName(parsed.name || '');
            }
          } catch {}
        }
      });
    }
  }, [visible]);

  const handleSignIn = async (targetEmail: string, targetName?: string) => {
    const cleanEmail = targetEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setValidationError('Please enter a valid Google email address.');
      return;
    }
    setValidationError('');
    try {
      const displayName = targetName?.trim() || cleanEmail.split('@')[0];
      await AsyncStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ email: cleanEmail, name: displayName }),
      );
      await loginGoogle({
        email: cleanEmail,
        name: displayName,
      });
      onClose();
      onSuccess?.();
    } catch (err: any) {
      setValidationError(err?.message || 'Google sign-in failed.');
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.modalCard}>
          <View style={styles.header}>
            <View style={styles.logoWrap}>
              <GoogleGIcon size={26} />
            </View>
            <View style={styles.headerTextWrap}>
              <Text style={styles.title} allowFontScaling={false}>Sign in with Google</Text>
              <Text style={styles.sub} allowFontScaling={false}>Choose your account to continue to Hisabi</Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} activeOpacity={0.7} onPress={onClose}>
              <Ionicons name="close" size={22} color="#64748B" />
            </TouchableOpacity>
          </View>

          {lastAccount ? (
            <TouchableOpacity
              style={styles.accountCard}
              activeOpacity={0.8}
              onPress={() => handleSignIn(lastAccount.email, lastAccount.name)}
              disabled={isLoading}
            >
              <View style={styles.avatar}>
                <Text style={styles.avatarText} allowFontScaling={false}>
                  {(lastAccount.name || lastAccount.email)[0].toUpperCase()}
                </Text>
              </View>
              <View style={styles.accountInfo}>
                <Text style={styles.accountName} numberOfLines={1} allowFontScaling={false}>
                  {lastAccount.name || 'Google User'}
                </Text>
                <Text style={styles.accountEmail} numberOfLines={1} allowFontScaling={false}>
                  {lastAccount.email}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color="#087EA3" />
            </TouchableOpacity>
          ) : null}

          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText} allowFontScaling={false}>
              {lastAccount ? 'OR USE ANOTHER ACCOUNT' : 'ENTER GOOGLE ACCOUNT'}
            </Text>
            <View style={styles.dividerLine} />
          </View>

          <View style={styles.inputWrap}>
            <Ionicons name="mail-outline" size={19} color="#087EA3" />
            <TextInput
              style={styles.input}
              placeholder="example@gmail.com"
              placeholderTextColor="#94A3B8"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              value={email}
              onChangeText={setEmail}
              selectionColor="#087EA3"
              allowFontScaling={false}
            />
          </View>

          <View style={styles.inputWrap}>
            <Ionicons name="person-outline" size={19} color="#087EA3" />
            <TextInput
              style={styles.input}
              placeholder="Your Name (e.g. Niloy Hakim)"
              placeholderTextColor="#94A3B8"
              value={name}
              onChangeText={setName}
              selectionColor="#087EA3"
              allowFontScaling={false}
            />
          </View>

          {validationError ? (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle-outline" size={16} color="#DC2626" />
              <Text style={styles.errorText} allowFontScaling={false}>{validationError}</Text>
            </View>
          ) : null}

          <TouchableOpacity
            style={[styles.submitBtn, isLoading && styles.submitBtnDisabled]}
            activeOpacity={0.8}
            onPress={() => handleSignIn(email, name)}
            disabled={isLoading}
          >
            {isLoading ? (
              <ActivityIndicator color={COLORS.white} size="small" />
            ) : (
              <>
                <GoogleGIcon size={20} />
                <Text style={styles.submitBtnText} allowFontScaling={false}>Continue with Google</Text>
              </>
            )}
          </TouchableOpacity>

          <View style={styles.hintWrap}>
            <Ionicons name="shield-checkmark" size={15} color="#059669" />
            <Text style={styles.hintText} allowFontScaling={false}>
              Fast 1-tap onboarding. You can complete your business name and profile anytime from the menu.
            </Text>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: 22,
    paddingBottom: Platform.OS === 'ios' ? 40 : 26,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: -4 },
    elevation: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  logoWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  headerTextWrap: {
    flex: 1,
  },
  title: {
    color: '#0F172A',
    fontSize: 18,
    fontWeight: '900',
  },
  sub: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#F0F9FF',
    borderWidth: 1,
    borderColor: '#BAE6FD',
    marginBottom: 14,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#0284C7',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarText: {
    color: COLORS.white,
    fontSize: 16,
    fontWeight: '900',
  },
  accountInfo: {
    flex: 1,
  },
  accountName: {
    color: '#0369A1',
    fontSize: 14,
    fontWeight: '900',
  },
  accountEmail: {
    color: '#0284C7',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 12,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E2E8F0',
  },
  dividerText: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '800',
    marginHorizontal: 10,
    letterSpacing: 0.5,
  },
  inputWrap: {
    minHeight: 50,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  input: {
    flex: 1,
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '700',
    paddingVertical: 0,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
    marginBottom: 12,
  },
  errorText: {
    flex: 1,
    color: '#DC2626',
    fontSize: 12,
    fontWeight: '700',
  },
  submitBtn: {
    minHeight: 50,
    borderRadius: 14,
    backgroundColor: '#0F172A',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginTop: 4,
    elevation: 3,
    shadowColor: '#0F172A',
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  submitBtnDisabled: {
    opacity: 0.7,
  },
  submitBtnText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '900',
  },
  hintWrap: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 14,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  hintText: {
    flex: 1,
    color: '#166534',
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 16,
  },
});
