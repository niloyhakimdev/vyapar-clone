import { Share } from 'react-native';
import type { RefObject } from 'react';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';
import { BusinessProfileDraft } from './BusinessProfileService';

const mediaRoot = `${FileSystem.documentDirectory ?? FileSystem.cacheDirectory ?? ''}business-profile/`;
const businessCardAlbumName = 'Hisabi';

async function ensureMediaRoot() {
  if (!mediaRoot) return;
  await FileSystem.makeDirectoryAsync(mediaRoot, { intermediates: true }).catch(() => undefined);
}

async function cacheAndEncodeImage(uri: string, fileName: string) {
  await ensureMediaRoot();
  const destination = mediaRoot ? `${mediaRoot}${fileName}` : uri;
  if (mediaRoot) {
    await FileSystem.copyAsync({ from: uri, to: destination });
  }
  const base64 = await FileSystem.readAsStringAsync(destination, { encoding: FileSystem.EncodingType.Base64 });
  return `data:image/png;base64,${base64}`;
}

export async function pickAndCacheBusinessLogo() {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Photo permission is required to upload a logo.');
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 1,
  });

  if (result.canceled || !result.assets?.[0]?.uri) return null;

  const resized = await manipulateAsync(
    result.assets[0].uri,
    [{ resize: { width: 512, height: 512 } }],
    { compress: 0.9, format: SaveFormat.PNG },
  );
  return cacheAndEncodeImage(resized.uri, `business-logo-${Date.now()}.png`);
}

export async function pickAndCacheSignature() {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new Error('Photo permission is required to upload a signature.');
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [4, 1],
    quality: 1,
  });

  if (result.canceled || !result.assets?.[0]?.uri) return null;

  const resized = await manipulateAsync(
    result.assets[0].uri,
    [{ resize: { width: 900 } }],
    { compress: 0.9, format: SaveFormat.PNG },
  );
  return cacheAndEncodeImage(resized.uri, `business-signature-${Date.now()}.png`);
}

export async function captureBusinessCard(cardRef: RefObject<unknown>, result: 'tmpfile' | 'data-uri' = 'tmpfile') {
  if (!cardRef.current) throw new Error('Business card preview is not ready.');
  return captureRef(cardRef, {
    format: 'png',
    quality: 1,
    result,
    fileName: `business-card-${Date.now()}`,
  });
}

export async function shareBusinessCardImage(uri: string, title: string) {
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { dialogTitle: title });
    return;
  }
  await Share.share({ title, url: uri, message: title });
}

export async function saveBusinessCardToGallery(uri: string) {
  const permission = await MediaLibrary.requestPermissionsAsync(false, ['photo']);
  if (!permission.granted) {
    throw new Error('Gallery permission is required to save the business card.');
  }
  const asset = await MediaLibrary.createAssetAsync(uri);
  const albumAdded = await addBusinessCardToAlbum(asset);
  return { asset, albumName: albumAdded ? businessCardAlbumName : null };
}

async function addBusinessCardToAlbum(asset: MediaLibrary.Asset) {
  try {
    const existingAlbum = await MediaLibrary.getAlbumAsync(businessCardAlbumName);
    if (existingAlbum) {
      await MediaLibrary.addAssetsToAlbumAsync([asset], existingAlbum, false);
      return true;
    }
    await MediaLibrary.createAlbumAsync(businessCardAlbumName, asset, false);
    return true;
  } catch {
    return false;
  }
}

export async function exportBusinessCardPdf(cardRef: RefObject<unknown>, draft: BusinessProfileDraft) {
  const dataUri = await captureBusinessCard(cardRef, 'data-uri');
  const html = `
    <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <style>
          body { margin: 0; padding: 32px; font-family: Arial, sans-serif; background: #f5f7fa; }
          .wrap { width: 100%; text-align: center; }
          img { max-width: 100%; border-radius: 14px; box-shadow: 0 8px 24px rgba(15, 23, 42, 0.16); }
          h1 { font-size: 18px; margin: 20px 0 0; color: #1f2937; }
        </style>
      </head>
      <body>
        <div class="wrap">
          <img src="${dataUri}" />
          <h1>${escapeHtml(draft.businessName || 'Business Card')}</h1>
        </div>
      </body>
    </html>`;
  return Print.printToFileAsync({ html, width: 842, height: 595 });
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
