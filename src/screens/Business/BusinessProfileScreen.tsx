import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Modal, PanResponder, Platform, ScrollView, Share, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';
import QRCode from 'qrcode';
import { COLORS } from '../../constants/theme';
import { BusinessLogo } from '../../components/BusinessIdentity';
import { BusinessProfile, BusinessProfileDraft } from '../../services/BusinessProfileService';
import {
  captureBusinessCard,
  exportBusinessCardPdf,
  pickAndCacheBusinessLogo,
  pickAndCacheSignature,
  saveBusinessCardToGallery,
  shareBusinessCardImage,
} from '../../services/businessProfileMedia';
import { useBusinessProfileStore } from '../../store/useBusinessProfileStore';

const BLUE = '#087EA3';
const RED = '#D72752';
const SCREEN_BLUE = '#EAF6FF';
const DRAW_SIGNATURE_PREFIX = 'hisabi-draw:';
const AUTO_SIGNATURE_PREFIX = 'hisabi-auto:';
const SIGNATURE_VIEWBOX_WIDTH = 320;
const SIGNATURE_VIEWBOX_HEIGHT = 120;

export default function BusinessProfileScreen({ navigation }: any) {
  const profile = useBusinessProfileStore((state) => state.profile);
  const saving = useBusinessProfileStore((state) => state.saving);
  const saveProfile = useBusinessProfileStore((state) => state.saveProfile);
  const removeLogo = useBusinessProfileStore((state) => state.removeLogo);
  const [draft, setDraft] = useState<BusinessProfileDraft>(() => toDraft(profile));
  const [message, setMessage] = useState('');
  const cardRef = useRef<View>(null);
  const activeSignaturePath = useRef('');
  const [signaturePadVisible, setSignaturePadVisible] = useState(false);
  const [drawPaths, setDrawPaths] = useState<string[]>([]);
  const [signaturePadSize, setSignaturePadSize] = useState({ width: 1, height: 1 });

  useEffect(() => {
    setDraft(toDraft(profile));
  }, [profile]);

  const completion = useMemo(() => {
    const fields = [
      draft.businessName,
      draft.ownerName,
      draft.email,
      draft.phone1,
      draft.logo,
      draft.address,
      draft.description,
      draft.businessType,
      draft.businessCategory,
      draft.signature,
    ];
    return Math.round((fields.filter((value) => String(value || '').trim()).length / fields.length) * 100);
  }, [draft]);

  const update = (key: keyof BusinessProfileDraft, value: string) => {
    setDraft((current) => ({ ...current, [key]: value }));
    setMessage('');
  };

  const signaturePanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (event) => {
          const point = signaturePointFromEvent(event.nativeEvent.locationX, event.nativeEvent.locationY, signaturePadSize);
          const nextPath = `M ${point}`;
          activeSignaturePath.current = nextPath;
          setDrawPaths((current) => [...current, nextPath]);
        },
        onPanResponderMove: (event) => {
          if (!activeSignaturePath.current) return;
          const point = signaturePointFromEvent(event.nativeEvent.locationX, event.nativeEvent.locationY, signaturePadSize);
          activeSignaturePath.current = `${activeSignaturePath.current} L ${point}`;
          setDrawPaths((current) => {
            if (!current.length) return current;
            const next = [...current];
            next[next.length - 1] = activeSignaturePath.current;
            return next;
          });
        },
        onPanResponderRelease: () => {
          activeSignaturePath.current = '';
        },
        onPanResponderTerminate: () => {
          activeSignaturePath.current = '';
        },
      }),
    [signaturePadSize],
  );

  const save = async () => {
    if (!draft.businessName.trim()) {
      setMessage('Business name is required.');
      return;
    }
    if (draft.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())) {
      setMessage('Enter a valid email address.');
      return;
    }
    try {
      await saveProfile(draft);
      setMessage('Business profile saved.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Business profile save failed.');
    }
  };

  const uploadLogo = async () => {
    try {
      const nextLogo = await pickAndCacheBusinessLogo();
      if (!nextLogo) return;
      const nextDraft = { ...draft, logo: nextLogo };
      setDraft(nextDraft);
      try {
        await saveProfile(nextDraft);
        setMessage('Logo updated.');
      } catch {
        setMessage('Logo selected. Click Save to apply.');
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Logo upload failed.');
    }
  };

  const clearLogo = async () => {
    const nextDraft = { ...draft, logo: '' };
    setDraft(nextDraft);
    try {
      if (profile?.id) {
        await removeLogo();
      } else {
        await saveProfile(nextDraft);
      }
      setMessage('Logo removed.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Failed to remove logo.');
    }
  };

  const uploadSignature = async () => {
    try {
      const signature = await pickAndCacheSignature();
      if (!signature) return;
      setDraft((current) => ({ ...current, signature }));
      setMessage('Signature uploaded.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Signature upload failed.');
    }
  };

  const openSignaturePad = () => {
    setDrawPaths(parseDrawSignature(draft.signature));
    setSignaturePadVisible(true);
    setMessage('');
  };

  const createAutoSignature = () => {
    const name = (draft.ownerName || draft.businessName || 'Authorized Signature').trim();
    update('signature', `${AUTO_SIGNATURE_PREFIX}${encodeURIComponent(name)}`);
    setMessage('Auto signature created.');
  };

  const saveDrawnSignature = () => {
    const cleanPaths = drawPaths.filter((path) => path.includes('M '));
    if (!cleanPaths.length) {
      setMessage('Draw your signature first.');
      return;
    }
    update('signature', `${DRAW_SIGNATURE_PREFIX}${cleanPaths.join('|')}`);
    setSignaturePadVisible(false);
    setMessage('Signature saved.');
  };

  const clearSignature = () => {
    update('signature', '');
    setMessage('Signature removed.');
  };

  const shareCard = async () => {
    try {
      const uri = await captureBusinessCard(cardRef);
      await shareBusinessCardImage(uri, draft.businessName || 'Business Card');
      setMessage('Business card ready to share.');
    } catch {
      await Share.share({
        title: draft.businessName,
        message: `${draft.businessName}\n${draft.phone1}\n${draft.email}\n${draft.address}`.trim(),
      });
    }
  };

  const downloadPng = async () => {
    try {
      const uri = await captureBusinessCard(cardRef);
      const saved = await saveBusinessCardToGallery(uri);
      setMessage(formatGalleryMessage(saved));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save PNG to gallery.');
    }
  };

  const exportPdf = async () => {
    try {
      const pdf = await exportBusinessCardPdf(cardRef, draft);
      await shareBusinessCardImage(pdf.uri, `${draft.businessName || 'Business Card'} PDF`);
      setMessage(`Card PDF exported: ${pdf.uri}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not export PDF.');
    }
  };

  const saveToGallery = async () => {
    try {
      const uri = await captureBusinessCard(cardRef);
      const saved = await saveBusinessCardToGallery(uri);
      setMessage(formatGalleryMessage(saved));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save to gallery.');
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerIcon} activeOpacity={0.75} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={26} color="#3C4655" />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle} allowFontScaling={false}>Business Profile</Text>
          <Text style={styles.headerSubtitle} allowFontScaling={false}>Offline synced business identity</Text>
        </View>
        <TouchableOpacity style={styles.headerIconRaised} activeOpacity={0.78} onPress={uploadLogo}>
          <Ionicons name="images-outline" size={24} color="#687080" />
          <View style={styles.addBadge}>
            <Ionicons name="add" size={16} color={COLORS.white} />
          </View>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View ref={cardRef} collapsable={false}>
          <BusinessCardPreview draft={draft} />
        </View>

        <View style={styles.progressCard}>
          <Text style={styles.progressText} allowFontScaling={false}>Profile {completion}% complete.</Text>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${completion}%` }]} />
          </View>
        </View>

        <Section title="Basic Details">
          <Field label="Business Name" value={draft.businessName} onChangeText={(value) => update('businessName', value)} />
          <Field label="Owner Name" value={draft.ownerName} onChangeText={(value) => update('ownerName', value)} />
          <Field label="Phone Number 1" value={draft.phone1} onChangeText={(value) => update('phone1', value)} keyboardType="phone-pad" />
          <Field label="Phone Number 2" value={draft.phone2} onChangeText={(value) => update('phone2', value)} keyboardType="phone-pad" />
          <Field label="Email ID" value={draft.email} onChangeText={(value) => update('email', value)} keyboardType="email-address" />
          <Field label="Business Address" value={draft.address} onChangeText={(value) => update('address', value)} multiline />
        </Section>

        <Section title="Business Details">
          <Field label="Business Type" value={draft.businessType} onChangeText={(value) => update('businessType', value)} />
          <Field label="Business Category" value={draft.businessCategory} onChangeText={(value) => update('businessCategory', value)} />
          <Field label="Business Description" value={draft.description} onChangeText={(value) => update('description', value)} multiline />
        </Section>

        <Section title="Branding">
          <View style={styles.logoRow}>
            <BusinessLogo profile={{ ...(profile as BusinessProfile), ...draft, id: draft.id || profile?.id || '', createdAt: '', updatedAt: '', syncStatus: 'pending' }} size={72} />
            <View style={styles.logoActions}>
              <TouchableOpacity style={styles.outlineButton} activeOpacity={0.78} onPress={uploadLogo}>
                <Ionicons name="cloud-upload-outline" size={18} color={BLUE} />
                <Text style={styles.outlineButtonText} allowFontScaling={false}>Upload logo</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.outlineButton} activeOpacity={0.78} onPress={clearLogo}>
                <Ionicons name="trash-outline" size={18} color={RED} />
                <Text style={[styles.outlineButtonText, styles.redText]} allowFontScaling={false}>Remove logo</Text>
              </TouchableOpacity>
            </View>
          </View>
          <Field label="Logo URI" value={draft.logo} onChangeText={(value) => update('logo', value)} placeholder="Paste local file path or image URL" />
        </Section>

        <Section title="Signature">
          <View style={styles.signatureBox}>
            {draft.signature ? (
              <SignatureDisplay signature={draft.signature} />
            ) : (
              <>
                <MaterialCommunityIcons name="draw" size={28} color={BLUE} />
                <Text style={styles.signatureHint} allowFontScaling={false}>Draw, auto-create, or upload your signature here</Text>
              </>
            )}
          </View>
          <View style={styles.buttonRow}>
            <TouchableOpacity style={styles.pillButton} activeOpacity={0.78} onPress={openSignaturePad}>
              <Text style={styles.pillButtonText} allowFontScaling={false}>Draw</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.pillButton} activeOpacity={0.78} onPress={createAutoSignature}>
              <Text style={styles.pillButtonText} allowFontScaling={false}>Auto</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.pillButton} activeOpacity={0.78} onPress={uploadSignature}>
              <Text style={styles.pillButtonText} allowFontScaling={false}>Upload</Text>
            </TouchableOpacity>
          </View>
          {draft.signature ? (
            <TouchableOpacity style={styles.clearSignatureButton} activeOpacity={0.78} onPress={clearSignature}>
              <Ionicons name="close-circle-outline" size={18} color={RED} />
              <Text style={styles.clearSignatureText} allowFontScaling={false}>Clear signature</Text>
            </TouchableOpacity>
          ) : null}
        </Section>

        <Modal visible={signaturePadVisible} transparent animationType="fade" onRequestClose={() => setSignaturePadVisible(false)}>
          <View style={styles.signatureModalOverlay}>
            <View style={styles.signatureModalCard}>
              <View style={styles.signatureModalHeader}>
                <View>
                  <Text style={styles.signatureModalTitle} allowFontScaling={false}>Draw Signature</Text>
                  <Text style={styles.signatureModalSubTitle} allowFontScaling={false}>Use your finger inside the box.</Text>
                </View>
                <TouchableOpacity style={styles.signatureModalClose} activeOpacity={0.78} onPress={() => setSignaturePadVisible(false)}>
                  <Ionicons name="close" size={23} color="#687080" />
                </TouchableOpacity>
              </View>
              <View
                style={styles.signaturePad}
                onLayout={(event) => setSignaturePadSize(event.nativeEvent.layout)}
                {...signaturePanResponder.panHandlers}
              >
                {drawPaths.length ? (
                  <Svg width="100%" height="100%" viewBox={`0 0 ${SIGNATURE_VIEWBOX_WIDTH} ${SIGNATURE_VIEWBOX_HEIGHT}`}>
                    {drawPaths.map((path, index) => (
                      <Path key={`${path}-${index}`} d={path} stroke="#123C4A" strokeWidth={4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                    ))}
                  </Svg>
                ) : (
                  <Text style={styles.signaturePadHint} allowFontScaling={false}>Draw here</Text>
                )}
              </View>
              <View style={styles.signatureModalActions}>
                <TouchableOpacity style={styles.signatureSecondaryButton} activeOpacity={0.78} onPress={() => setDrawPaths((current) => current.slice(0, -1))}>
                  <Text style={styles.signatureSecondaryText} allowFontScaling={false}>Undo</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.signatureSecondaryButton} activeOpacity={0.78} onPress={() => setDrawPaths([])}>
                  <Text style={styles.signatureSecondaryText} allowFontScaling={false}>Clear</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.signatureSaveButton} activeOpacity={0.78} onPress={saveDrawnSignature}>
                  <Text style={styles.signatureSaveText} allowFontScaling={false}>Save</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        <Section title="Download & Share">
          <View style={styles.exportGrid}>
            <ExportButton icon="download-outline" label="Download PNG" onPress={downloadPng} />
            <ExportButton icon="share-social-outline" label="Share Card" onPress={shareCard} />
            <ExportButton icon="document-text-outline" label="Export PDF" onPress={exportPdf} />
            <ExportButton icon="image-outline" label="Save Gallery" onPress={saveToGallery} />
          </View>
        </Section>

        {message ? <Text style={styles.message} allowFontScaling={false}>{message}</Text> : null}
      </ScrollView>

      <View style={styles.saveBar}>
        <TouchableOpacity style={styles.cancelBtn} activeOpacity={0.78} onPress={() => setDraft(toDraft(profile))}>
          <Text style={styles.cancelText} allowFontScaling={false}>Cancel</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.saveBtn} activeOpacity={0.82} onPress={save} disabled={saving}>
          <Text style={styles.saveText} allowFontScaling={false}>{saving ? 'Saving...' : 'Save'}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

function BusinessCardPreview({ draft }: { draft: BusinessProfileDraft }) {
  const theme = getCardTheme(draft.cardTheme);
  const fakeProfile = { ...draft, id: draft.id || 'preview', createdAt: '', updatedAt: '', syncStatus: 'pending' } as BusinessProfile;
  return (
    <View style={[styles.cardPreview, { backgroundColor: theme.background }]}>
      <View style={[styles.patternLeft, { borderColor: theme.pattern }]} />
      <View style={[styles.patternRight, { borderColor: theme.pattern }]} />
      <View style={styles.cardHeader}>
        <BusinessLogo profile={fakeProfile} size={52} />
        <View style={styles.cardTitleWrap}>
          <Text style={[styles.cardName, { color: theme.text }]} numberOfLines={1} allowFontScaling={false}>{draft.businessName || 'Business Name'}</Text>
          <Text style={[styles.cardCategory, { color: theme.muted }]} numberOfLines={1} allowFontScaling={false}>{draft.businessCategory || draft.businessType || 'Business Category'}</Text>
        </View>
        <QrMark value={`${draft.businessName}${draft.phone1}${draft.email}`} />
      </View>
      <View style={styles.cardLines}>
        <CardLine icon="call-outline" text={draft.phone1 || 'Phone no'} color={theme.text} />
        <CardLine icon="mail-outline" text={draft.email || 'Email address'} color={theme.text} />
        <CardLine icon="location-outline" text={draft.address || 'Business address'} color={theme.text} />
      </View>
      {draft.signature ? (
        <View style={styles.cardSignature}>
          <SignatureDisplay signature={draft.signature} compact color={theme.text} />
        </View>
      ) : null}
    </View>
  );
}

function CardLine({ icon, text, color }: { icon: keyof typeof Ionicons.glyphMap; text: string; color: string }) {
  return (
    <View style={styles.cardLine}>
      <Ionicons name={icon} size={15} color={BLUE} />
      <Text style={[styles.cardLineText, { color }]} numberOfLines={1} allowFontScaling={false}>{text}</Text>
    </View>
  );
}

function QrMark({ value }: { value: string }) {
  const code = useMemo(() => QRCode.create(value || 'business-card', { errorCorrectionLevel: 'M' }), [value]);
  const matrixSize = code.modules.size;
  const data = Array.from(code.modules.data);
  return (
    <View style={styles.qrBox}>
      <Svg width={35} height={35} viewBox={`0 0 ${matrixSize} ${matrixSize}`}>
        {data.map((active, index) => {
          if (!active) return null;
          const x = index % matrixSize;
          const y = Math.floor(index / matrixSize);
          return <Rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="#111827" />;
        })}
      </Svg>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle} allowFontScaling={false}>{title}</Text>
      {children}
    </View>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  multiline,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  keyboardType?: 'default' | 'email-address' | 'phone-pad';
  multiline?: boolean;
}) {
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.fieldLabel} allowFontScaling={false}>{label}</Text>
      <TextInput
        style={[styles.input, multiline && styles.inputMultiline]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder || label}
        placeholderTextColor="#8A929D"
        keyboardType={keyboardType}
        multiline={multiline}
        allowFontScaling={false}
      />
    </View>
  );
}

function ExportButton({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.exportButton} activeOpacity={0.78} onPress={onPress}>
      <Ionicons name={icon} size={20} color={BLUE} />
      <Text style={styles.exportText} allowFontScaling={false}>{label}</Text>
    </TouchableOpacity>
  );
}

function SignatureDisplay({ signature, compact, color = '#123C4A' }: { signature: string; compact?: boolean; color?: string }) {
  const value = signature.trim();
  const drawPaths = parseDrawSignature(value);
  const autoSignature = parseAutoSignature(value);

  if (drawPaths.length) {
    return (
      <Svg
        width={compact ? 128 : 280}
        height={compact ? 48 : 104}
        viewBox={`0 0 ${SIGNATURE_VIEWBOX_WIDTH} ${SIGNATURE_VIEWBOX_HEIGHT}`}
      >
        {drawPaths.map((path, index) => (
          <Path key={`${path}-${index}`} d={path} stroke={color} strokeWidth={4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        ))}
      </Svg>
    );
  }

  if (autoSignature) {
    return (
      <Text style={[compact ? styles.cardAutoSignature : styles.autoSignature, { color }]} numberOfLines={1} allowFontScaling={false}>
        {autoSignature}
      </Text>
    );
  }

  if (isImageUri(value)) {
    return <Image source={{ uri: value }} style={compact ? styles.cardSignatureImage : styles.signatureImage} resizeMode="contain" />;
  }

  return (
    <Text style={[compact ? styles.cardAutoSignature : styles.autoSignature, { color }]} numberOfLines={compact ? 1 : 2} allowFontScaling={false}>
      {value}
    </Text>
  );
}

function toDraft(profile: BusinessProfile | null): BusinessProfileDraft {
  return {
    id: profile?.id,
    businessName: profile?.businessName ?? '',
    ownerName: profile?.ownerName ?? '',
    email: profile?.email ?? '',
    phone1: profile?.phone1 ?? '',
    phone2: profile?.phone2 ?? '',
    logo: profile?.logo ?? '',
    address: profile?.address ?? '',
    description: profile?.description ?? '',
    businessType: profile?.businessType ?? 'Retail',
    businessCategory: profile?.businessCategory ?? '',
    signature: profile?.signature ?? '',
    cardTheme: profile?.cardTheme ?? 'modern',
  };
}

function signaturePointFromEvent(locationX: number, locationY: number, size: { width: number; height: number }) {
  const width = Math.max(1, size.width);
  const height = Math.max(1, size.height);
  const x = Math.max(0, Math.min(SIGNATURE_VIEWBOX_WIDTH, (locationX / width) * SIGNATURE_VIEWBOX_WIDTH));
  const y = Math.max(0, Math.min(SIGNATURE_VIEWBOX_HEIGHT, (locationY / height) * SIGNATURE_VIEWBOX_HEIGHT));
  return `${x.toFixed(1)} ${y.toFixed(1)}`;
}

function parseDrawSignature(value: string) {
  if (!value.startsWith(DRAW_SIGNATURE_PREFIX)) return [];
  return value
    .slice(DRAW_SIGNATURE_PREFIX.length)
    .split('|')
    .map((path) => path.trim())
    .filter(Boolean);
}

function parseAutoSignature(value: string) {
  if (!value.startsWith(AUTO_SIGNATURE_PREFIX)) return '';
  try {
    return decodeURIComponent(value.slice(AUTO_SIGNATURE_PREFIX.length)).trim();
  } catch {
    return value.slice(AUTO_SIGNATURE_PREFIX.length).trim();
  }
}

function formatGalleryMessage(saved: Awaited<ReturnType<typeof saveBusinessCardToGallery>>) {
  const albumPath = saved.albumName ? ` > ${saved.albumName}` : '';
  return `Business card saved to Gallery${albumPath} (${saved.asset.filename}).`;
}

function isImageUri(value: string) {
  return /^(file|content|asset|https?|data):/i.test(value.trim());
}

function getCardTheme(theme: string) {
  if (theme === 'luxury') return { background: '#3B0713', text: '#FFFFFF', muted: '#F9D5A7', pattern: '#C28C3C' };
  if (theme === 'minimal') return { background: '#FFFFFF', text: '#1F2937', muted: '#687080', pattern: '#E5E7EB' };
  if (theme === 'dark') return { background: '#111827', text: '#FFFFFF', muted: '#CBD5E1', pattern: '#334155' };
  if (theme === 'corporate') return { background: '#EAF6FF', text: '#143044', muted: '#4F7080', pattern: '#087EA3' };
  if (theme === 'bengali') return { background: '#4A0B1A', text: '#FFFFFF', muted: '#FFD7A8', pattern: '#F59E0B' };
  return { background: '#FFFFFF', text: '#1F2937', muted: '#687080', pattern: '#D72752' };
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.white },
  header: { height: 78, backgroundColor: COLORS.white, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: '#E7EDF3' },
  headerIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  headerIconRaised: { width: 48, height: 48, borderRadius: 24, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center', elevation: 4 },
  addBadge: { position: 'absolute', right: -2, bottom: 0, width: 22, height: 22, borderRadius: 11, backgroundColor: BLUE, alignItems: 'center', justifyContent: 'center' },
  headerTitleWrap: { flex: 1, minWidth: 0 },
  headerTitle: { color: '#3C4655', fontSize: 22, fontWeight: '900' },
  headerSubtitle: { color: '#8A929D', fontSize: 12, fontWeight: '700', marginTop: 2 },
  screen: { flex: 1, backgroundColor: SCREEN_BLUE },
  content: { padding: 16, paddingBottom: 96 },
  cardPreview: { minHeight: 198, borderRadius: 12, padding: 16, paddingBottom: 58, overflow: 'hidden', elevation: 3, shadowColor: '#6B8EA6', shadowOpacity: 0.16, shadowRadius: 8, shadowOffset: { width: 0, height: 4 } },
  patternLeft: { position: 'absolute', left: -62, top: -42, width: 160, height: 160, borderRadius: 80, borderWidth: 24, opacity: 0.3 },
  patternRight: { position: 'absolute', right: -62, bottom: -42, width: 160, height: 160, borderRadius: 80, borderWidth: 24, opacity: 0.3 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardTitleWrap: { flex: 1, minWidth: 0 },
  cardName: { fontSize: 18, fontWeight: '900' },
  cardCategory: { fontSize: 11, fontWeight: '800', marginTop: 3 },
  cardLines: { marginTop: 24, gap: 9, maxWidth: '82%' },
  cardLine: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  cardLineText: { flex: 1, fontSize: 12, fontWeight: '800' },
  cardSignature: { position: 'absolute', right: 16, bottom: 12, width: 146, minHeight: 48, alignItems: 'flex-end', justifyContent: 'center' },
  cardSignatureImage: { width: 128, height: 48 },
  cardAutoSignature: { fontSize: 19, fontWeight: '700', fontStyle: 'italic', fontFamily: Platform.select({ ios: 'Snell Roundhand', android: 'serif', default: 'serif' }), maxWidth: 146 },
  qrBox: { width: 45, height: 45, borderRadius: 7, backgroundColor: COLORS.white, padding: 5, flexDirection: 'row', flexWrap: 'wrap', gap: 2 },
  qrCell: { width: 5, height: 5, backgroundColor: '#EDF2F7' },
  qrCellActive: { backgroundColor: '#111827' },
  progressCard: { backgroundColor: COLORS.white, marginTop: 14, borderRadius: 10, padding: 14 },
  progressText: { color: '#3C4655', fontSize: 15, fontWeight: '900', marginBottom: 12 },
  progressTrack: { height: 7, borderRadius: 6, backgroundColor: '#E5E7EB', overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: '#087DE0' },
  section: { backgroundColor: COLORS.white, borderRadius: 10, padding: 14, marginTop: 14 },
  sectionTitle: { color: '#D72752', fontSize: 16, fontWeight: '900', marginBottom: 12 },
  fieldWrap: { marginBottom: 13 },
  fieldLabel: { alignSelf: 'flex-start', backgroundColor: COLORS.white, color: '#687080', fontSize: 12, fontWeight: '800', marginLeft: 14, marginBottom: -8, paddingHorizontal: 4, zIndex: 1 },
  input: { minHeight: 52, borderWidth: 1, borderColor: '#9EA7B3', borderRadius: 5, paddingHorizontal: 14, color: '#1F2937', fontSize: 15, fontWeight: '800', backgroundColor: COLORS.white },
  inputMultiline: { minHeight: 92, textAlignVertical: 'top', paddingTop: 14 },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 12 },
  logoActions: { flex: 1, gap: 8 },
  outlineButton: { minHeight: 42, borderRadius: 8, borderWidth: 1, borderColor: '#CFE7F6', backgroundColor: '#F4FBFF', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 10 },
  outlineButtonText: { color: BLUE, fontSize: 12, fontWeight: '900' },
  redText: { color: RED },
  signatureBox: { minHeight: 150, borderRadius: 10, borderWidth: 1.2, borderStyle: 'dashed', borderColor: '#B8C0CC', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: '#FBFCFE' },
  signatureImage: { width: '86%', height: 104 },
  autoSignature: { maxWidth: '86%', fontSize: 31, fontWeight: '700', fontStyle: 'italic', fontFamily: Platform.select({ ios: 'Snell Roundhand', android: 'serif', default: 'serif' }) },
  signatureHint: { color: '#3C4655', fontSize: 14, fontWeight: '800', textAlign: 'center' },
  buttonRow: { flexDirection: 'row', justifyContent: 'center', gap: 10, marginTop: 14, flexWrap: 'wrap' },
  pillButton: { flex: 1, minWidth: 92, height: 46, borderRadius: 23, backgroundColor: '#E1F2FF', alignItems: 'center', justifyContent: 'center' },
  pillButtonText: { color: BLUE, fontSize: 14, fontWeight: '900' },
  clearSignatureButton: { alignSelf: 'center', minHeight: 36, borderRadius: 18, paddingHorizontal: 13, marginTop: 10, backgroundColor: '#FFF1F3', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  clearSignatureText: { color: RED, fontSize: 12, fontWeight: '900' },
  signatureModalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'center', padding: 18 },
  signatureModalCard: { backgroundColor: COLORS.white, borderRadius: 18, padding: 16, elevation: 10, shadowColor: '#0F172A', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 10 } },
  signatureModalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  signatureModalTitle: { color: '#1F2937', fontSize: 18, fontWeight: '900' },
  signatureModalSubTitle: { color: '#687080', fontSize: 12, fontWeight: '700', marginTop: 3 },
  signatureModalClose: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  signaturePad: { height: 170, borderRadius: 14, borderWidth: 1.3, borderStyle: 'dashed', borderColor: '#B8C0CC', backgroundColor: '#FBFCFE', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  signaturePadHint: { color: '#9AA1AD', fontSize: 15, fontWeight: '900' },
  signatureModalActions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  signatureSecondaryButton: { flex: 1, height: 44, borderRadius: 12, borderWidth: 1, borderColor: '#D8E2EA', alignItems: 'center', justifyContent: 'center' },
  signatureSecondaryText: { color: '#687080', fontSize: 13, fontWeight: '900' },
  signatureSaveButton: { flex: 1, height: 44, borderRadius: 12, backgroundColor: BLUE, alignItems: 'center', justifyContent: 'center' },
  signatureSaveText: { color: COLORS.white, fontSize: 13, fontWeight: '900' },
  themeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  themeChip: { minHeight: 40, borderRadius: 20, borderWidth: 1, borderColor: '#D8E2EA', paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  themeChipActive: { borderColor: RED, backgroundColor: '#FFF1F4' },
  themeChipText: { color: '#687080', fontSize: 12, fontWeight: '900' },
  themeChipTextActive: { color: RED },
  exportGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  exportButton: { width: '48%', minHeight: 50, borderRadius: 9, backgroundColor: '#F4FBFF', borderWidth: 1, borderColor: '#D8EAF7', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  exportText: { color: BLUE, fontSize: 12, fontWeight: '900' },
  message: { color: BLUE, fontSize: 13, fontWeight: '800', textAlign: 'center', marginTop: 14 },
  saveBar: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 64, flexDirection: 'row', backgroundColor: COLORS.white, borderTopWidth: 1, borderTopColor: '#E5E7EB' },
  cancelBtn: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  cancelText: { color: '#687080', fontSize: 16, fontWeight: '900' },
  saveBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F01843' },
  saveText: { color: COLORS.white, fontSize: 16, fontWeight: '900' },
});
