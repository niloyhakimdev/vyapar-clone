import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, ViewStyle } from 'react-native';
import { COLORS } from '../constants/theme';
import { BusinessProfile, getBusinessInitials } from '../services/BusinessProfileService';

type BusinessLogoProps = {
  profile: BusinessProfile | null;
  size?: number;
  style?: ViewStyle;
  onPress?: () => void;
};

export function BusinessLogo({ profile, size = 42, style, onPress }: BusinessLogoProps) {
  const initials = getBusinessInitials(profile);
  const logo = profile?.logo?.trim();
  const canRenderLogo = logo ? /^(file|content|asset|https?|data):/i.test(logo) : false;
  const radius = Math.max(10, Math.round(size * 0.28));
  const content = canRenderLogo ? (
    <Image source={{ uri: logo }} style={[styles.image, { width: size, height: size, borderRadius: radius }]} resizeMode="cover" />
  ) : (
    <Text style={[styles.initials, { fontSize: Math.max(13, Math.round(size * 0.4)) }]} allowFontScaling={false}>
      {initials}
    </Text>
  );

  return (
    <TouchableOpacity
      style={[styles.logo, { width: size, height: size, borderRadius: radius }, style]}
      activeOpacity={onPress ? 0.75 : 1}
      onPress={onPress}
      disabled={!onPress}
    >
      {content}
    </TouchableOpacity>
  );
}

export function businessDisplayName(profile: BusinessProfile | null, fallback = 'My Business') {
  return profile?.businessName?.trim() || fallback;
}

export function businessMeta(profile: BusinessProfile | null) {
  return profile?.email?.trim() || '';
}

const styles = StyleSheet.create({
  logo: {
    backgroundColor: '#EAF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  image: {
    backgroundColor: '#F1F5F9',
  },
  initials: {
    color: COLORS.primary,
    fontWeight: '900',
  },
});
