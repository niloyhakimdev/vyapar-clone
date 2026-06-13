import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';
import { COLORS } from '../constants/theme';

type PremiumLaunchScreenProps = {
  onDone: () => void;
};

export default function PremiumLaunchScreen({ onDone }: PremiumLaunchScreenProps) {
  const fade = useRef(new Animated.Value(0)).current;
  const cardScale = useRef(new Animated.Value(0.86)).current;
  const nameSlide = useRef(new Animated.Value(18)).current;
  const lineScale = useRef(new Animated.Value(0)).current;
  const exitFade = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const animation = Animated.sequence([
      Animated.parallel([
        Animated.timing(fade, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.spring(cardScale, {
          toValue: 1,
          tension: 55,
          friction: 8,
          useNativeDriver: true,
        }),
      ]),
      Animated.parallel([
        Animated.timing(nameSlide, {
          toValue: 0,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(lineScale, {
          toValue: 1,
          duration: 520,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.delay(620),
      Animated.timing(exitFade, {
        toValue: 0,
        duration: 260,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);

    animation.start(({ finished }) => {
      if (finished) onDone();
    });

    return () => animation.stop();
  }, [cardScale, exitFade, fade, lineScale, nameSlide, onDone]);

  return (
    <Animated.View pointerEvents="none" style={[styles.overlay, { opacity: exitFade }]}>
      <View style={styles.glowTop} />
      <View style={styles.glowBottom} />
      <Animated.View style={[styles.logoCard, { opacity: fade, transform: [{ scale: cardScale }] }]}>
        <View style={styles.logoHalo}>
          <Image source={require('../../assets/hisabi-icon.png')} style={styles.logo} resizeMode="contain" />
        </View>
      </Animated.View>
      <Animated.View style={[styles.brandWrap, { opacity: fade, transform: [{ translateY: nameSlide }] }]}>
        <Text style={styles.brandName} allowFontScaling={false}>Hisabi</Text>
        <Text style={styles.tagline} allowFontScaling={false}>Offline Business Ledger</Text>
        <Animated.View style={[styles.brandLine, { transform: [{ scaleX: lineScale }] }]} />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#071725',
  },
  glowTop: {
    position: 'absolute',
    top: -90,
    left: -70,
    width: 230,
    height: 230,
    borderRadius: 115,
    backgroundColor: 'rgba(8,126,163,0.42)',
  },
  glowBottom: {
    position: 'absolute',
    right: -90,
    bottom: -90,
    width: 250,
    height: 250,
    borderRadius: 125,
    backgroundColor: 'rgba(215,39,82,0.32)',
  },
  logoCard: {
    width: 128,
    height: 128,
    borderRadius: 36,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    shadowColor: COLORS.primary,
    shadowOpacity: 0.28,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 14 },
    elevation: 12,
  },
  logoHalo: {
    width: 96,
    height: 96,
    borderRadius: 28,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logo: {
    width: 96,
    height: 96,
  },
  brandWrap: {
    alignItems: 'center',
    marginTop: 26,
  },
  brandName: {
    color: COLORS.white,
    fontSize: 40,
    fontWeight: '900',
  },
  tagline: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 13,
    fontWeight: '800',
    marginTop: 6,
    textTransform: 'uppercase',
  },
  brandLine: {
    width: 118,
    height: 4,
    borderRadius: 4,
    backgroundColor: '#D72752',
    marginTop: 18,
  },
});
