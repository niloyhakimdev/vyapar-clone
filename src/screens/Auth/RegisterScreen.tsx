import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../../store/useAuthStore';
import { COLORS } from '../../constants/theme';
import { GoogleSignInModal, GoogleGIcon } from '../../components/GoogleSignInModal';
import { useGoogleAuth } from '../../services/GoogleAuthService';

const logoSource = require('../../../assets/hisabi-icon.png');

export default function RegisterScreen({ navigation }: any) {
  const { t } = useTranslation();
  const register = useAuthStore((state) => state.register);
  const isLoading = useAuthStore((state) => state.isLoading);
  const error = useAuthStore((state) => state.error);
  const { promptAsync, isAuthenticating } = useGoogleAuth();

  const [businessName, setBusinessName] = useState('');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [showConfirmPin, setShowConfirmPin] = useState(false);
  const [googleModalVisible, setGoogleModalVisible] = useState(false);

  const handleGoogleLogin = async () => {
    try {
      const result = await promptAsync();
      if (!result || result.type === 'cancel' || result.type === 'dismiss') {
        return;
      }
    } catch {
      setGoogleModalVisible(true);
    }
  };

  const handleRegister = async () => {
    if (!businessName.trim() || !phone.trim() || !pin.trim()) {
      Alert.alert('Missing details', 'Enter business name, phone number, and PIN.');
      return;
    }
    if (pin.length !== 6) {
      Alert.alert('PIN required', 'Use a 6-digit PIN.');
      return;
    }
    if (pin !== confirmPin) {
      Alert.alert('PIN mismatch', 'Confirm PIN must match your PIN.');
      return;
    }
    await register(businessName, phone, pin);
  };

  const sanitizePin = (value: string) => value.replace(/\D/g, '').slice(0, 6);

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.keyboard}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.topGlow} />
          <View style={styles.circleOne} />
          <View style={styles.circleTwo} />

          <TouchableOpacity style={styles.backButton} activeOpacity={0.78} onPress={() => navigation.navigate('Login')}>
            <Ionicons name="arrow-back" size={20} color={COLORS.white} />
            <Text style={styles.backText} allowFontScaling={false}>{t('auth.login')}</Text>
          </TouchableOpacity>

          <View style={styles.brandBlock}>
            <View style={styles.logoHalo}>
              <Image source={logoSource} style={styles.logo} resizeMode="cover" />
            </View>
            <Text style={styles.brandName} allowFontScaling={false}>Hisabi</Text>
            <Text style={styles.brandSub} allowFontScaling={false}>Create your offline business workspace</Text>
          </View>

          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <View>
                <Text style={styles.cardTitle} allowFontScaling={false}>Setup owner account</Text>
                <Text style={styles.cardSub} allowFontScaling={false}>This phone and 6-digit PIN will be the first Owner login.</Text>
              </View>
              <View style={styles.ownerBadge}>
                <Ionicons name="shield-checkmark-outline" size={17} color="#087EA3" />
              </View>
            </View>

            <TouchableOpacity
              style={styles.googleButton}
              activeOpacity={0.82}
              onPress={handleGoogleLogin}
              disabled={isLoading || isAuthenticating}
            >
              {isAuthenticating ? (
                <ActivityIndicator color="#087EA3" size="small" />
              ) : (
                <>
                  <GoogleGIcon size={21} />
                  <Text style={styles.googleButtonText} allowFontScaling={false}>
                    {t('auth.continue_with_google')}
                  </Text>
                </>
              )}
            </TouchableOpacity>

            <View style={styles.dividerWrap}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText} allowFontScaling={false}>{t('auth.or_divider')}</Text>
              <View style={styles.dividerLine} />
            </View>

            <AuthInput
              icon="business-outline"
              placeholder={t('auth.business_name')}
              value={businessName}
              onChangeText={setBusinessName}
            />
            <AuthInput
              icon="call-outline"
              placeholder={t('auth.phone_number')}
              keyboardType="phone-pad"
              value={phone}
              onChangeText={setPhone}
            />
            <AuthInput
              icon="lock-closed-outline"
              placeholder="Create 6-digit PIN"
              keyboardType="number-pad"
              secureTextEntry
              visible={showPin}
              maxLength={6}
              value={pin}
              onChangeText={(value) => setPin(sanitizePin(value))}
              onToggleVisible={() => setShowPin((current) => !current)}
            />
            <AuthInput
              icon="key-outline"
              placeholder="Confirm 6-digit PIN"
              keyboardType="number-pad"
              secureTextEntry
              visible={showConfirmPin}
              maxLength={6}
              value={confirmPin}
              onChangeText={(value) => setConfirmPin(sanitizePin(value))}
              onToggleVisible={() => setShowConfirmPin((current) => !current)}
            />

            {error ? (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle-outline" size={17} color="#D72752" />
                <Text style={styles.errorText} allowFontScaling={false}>{error}</Text>
              </View>
            ) : null}

            <TouchableOpacity style={[styles.primaryButton, isLoading && styles.disabledButton]} activeOpacity={0.82} onPress={handleRegister} disabled={isLoading}>
              <Text style={styles.primaryText} allowFontScaling={false}>{isLoading ? 'Registering...' : t('auth.register_business')}</Text>
              <Ionicons name="arrow-forward" size={19} color={COLORS.white} />
            </TouchableOpacity>
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText} allowFontScaling={false}>Already registered?</Text>
            <TouchableOpacity activeOpacity={0.78} onPress={() => navigation.navigate('Login')}>
              <Text style={styles.footerLink} allowFontScaling={false}>{t('auth.login')}</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <GoogleSignInModal
        visible={googleModalVisible}
        onClose={() => setGoogleModalVisible(false)}
      />
    </SafeAreaView>
  );
}

function AuthInput({
  icon,
  placeholder,
  value,
  onChangeText,
  keyboardType,
  secureTextEntry,
  visible,
  maxLength,
  onToggleVisible,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  placeholder: string;
  value: string;
  onChangeText: (value: string) => void;
  keyboardType?: 'default' | 'phone-pad' | 'number-pad';
  secureTextEntry?: boolean;
  visible?: boolean;
  maxLength?: number;
  onToggleVisible?: () => void;
}) {
  return (
    <View style={styles.inputWrap}>
      <Ionicons name={icon} size={20} color="#087EA3" />
      <TextInput
        style={styles.input}
        placeholder={placeholder}
        placeholderTextColor="#9AA7B4"
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboardType}
        secureTextEntry={secureTextEntry && !visible}
        maxLength={maxLength}
        autoCorrect={false}
        autoCapitalize="none"
        textContentType="none"
        selectionColor="#087EA3"
        allowFontScaling={false}
      />
      {secureTextEntry && onToggleVisible ? (
        <TouchableOpacity style={styles.eyeButton} activeOpacity={0.78} onPress={onToggleVisible}>
          <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={21} color="#687080" />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#EAF6FF' },
  keyboard: { flex: 1 },
  content: { flexGrow: 1, padding: 20, paddingBottom: 28, justifyContent: 'center' },
  topGlow: { position: 'absolute', top: 0, left: 0, right: 0, height: 330, backgroundColor: '#087EA3', borderBottomLeftRadius: 34, borderBottomRightRadius: 34 },
  circleOne: { position: 'absolute', top: 94, right: -54, width: 164, height: 164, borderRadius: 82, backgroundColor: 'rgba(255,255,255,0.10)' },
  circleTwo: { position: 'absolute', top: 256, left: -46, width: 134, height: 134, borderRadius: 67, backgroundColor: 'rgba(255,255,255,0.09)' },
  backButton: { position: 'absolute', top: 18, left: 20, zIndex: 2, height: 38, borderRadius: 19, paddingHorizontal: 14, backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)', flexDirection: 'row', alignItems: 'center', gap: 7 },
  backText: { color: COLORS.white, fontSize: 12, fontWeight: '900' },
  brandBlock: { alignItems: 'center', marginTop: 54, marginBottom: 22 },
  logoHalo: { width: 88, height: 88, borderRadius: 27, backgroundColor: COLORS.white, padding: 7, elevation: 10, shadowColor: '#034B69', shadowOpacity: 0.25, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } },
  logo: { width: '100%', height: '100%', borderRadius: 21 },
  brandName: { color: COLORS.white, fontSize: 34, fontWeight: '900', marginTop: 13 },
  brandSub: { color: 'rgba(255,255,255,0.86)', fontSize: 13, fontWeight: '800', marginTop: 5 },
  card: { backgroundColor: COLORS.white, borderRadius: 24, padding: 20, elevation: 8, shadowColor: '#40758B', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 10 } },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 18 },
  cardTitle: { color: '#172B3A', fontSize: 23, fontWeight: '900' },
  cardSub: { color: '#71808D', fontSize: 12, fontWeight: '700', marginTop: 6, maxWidth: 240 },
  ownerBadge: { width: 38, height: 38, borderRadius: 14, backgroundColor: '#EAF6FF', alignItems: 'center', justifyContent: 'center' },
  inputWrap: { minHeight: 56, borderRadius: 14, borderWidth: 1, borderColor: '#D9E6EE', backgroundColor: '#F8FCFF', paddingHorizontal: 14, marginBottom: 12, flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: { flex: 1, color: '#172B3A', fontSize: 15, fontWeight: '800', paddingVertical: 0 },
  eyeButton: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  errorBox: { minHeight: 42, borderRadius: 12, backgroundColor: '#FFF1F3', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, marginBottom: 12 },
  errorText: { flex: 1, color: '#D72752', fontSize: 12, fontWeight: '800' },
  primaryButton: { height: 54, borderRadius: 16, backgroundColor: '#D72752', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 4 },
  disabledButton: { opacity: 0.65 },
  primaryText: { color: COLORS.white, fontSize: 15, fontWeight: '900' },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 20 },
  footerText: { color: '#5F7080', fontSize: 13, fontWeight: '800' },
  footerLink: { color: '#087EA3', fontSize: 13, fontWeight: '900' },
  googleButton: {
    height: 52,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginBottom: 16,
    elevation: 2,
    shadowColor: '#64748B',
    shadowOpacity: 0.1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  googleButtonText: {
    color: '#1E293B',
    fontSize: 15,
    fontWeight: '800',
  },
  dividerWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#E2E8F0',
  },
  dividerText: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '800',
    marginHorizontal: 12,
  },
});
