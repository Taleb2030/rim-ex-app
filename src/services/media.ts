// الكاميرا والمعرض والميكروفون والرفع (02 §9) — نسخة التطبيق من services/camera.ts و recorder.ts في الموقع
import { Linking } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File } from 'expo-file-system';
import { AppError } from '@/lib/api';

export type LocalFile = { uri: string; type: string; ext: string; size: number };

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_VOICE_SECONDS = 120;
export const MAX_VOICE_BYTES = 5 * 1024 * 1024;

export const openSettings = () => Linking.openSettings().catch(() => undefined);

/** يفتح الكاميرا أو المعرض. يرجع [] إذا ألغى المستخدم. يرمي CAMERA_DENIED عند رفض الإذن. */
export async function pickImages(source: 'camera' | 'gallery', multiple = false): Promise<ImagePicker.ImagePickerAsset[]> {
  const perm = source === 'camera'
    ? await ImagePicker.requestCameraPermissionsAsync()
    : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new AppError('CAMERA_DENIED');
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, allowsMultipleSelection: multiple && source === 'gallery', selectionLimit: multiple ? 3 : 1 };
  const result = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  return result.canceled ? [] : result.assets;
}

/** ضغط قبل الرفع (02 §6.2): أقصى عرض 1600px، جودة 0.8، JPEG (يحوّل HEIC أيضاً) */
export async function compressImage(asset: Pick<ImagePicker.ImagePickerAsset, 'uri' | 'width'>, maxWidth = 1600, quality = 0.8): Promise<LocalFile> {
  const ctx = ImageManipulator.manipulate(asset.uri);
  if (asset.width > maxWidth) ctx.resize({ width: maxWidth });
  const ref = await ctx.renderAsync();
  const saved = await ref.saveAsync({ compress: quality, format: SaveFormat.JPEG });
  return { uri: saved.uri, type: 'image/jpeg', ext: 'jpg', size: new File(saved.uri).size ?? 0 };
}

export function fileSize(uri: string): number {
  try {
    return new File(uri).size ?? 0;
  } catch {
    return 0;
  }
}

/** محتوى ملف محلي للرفع إلى Supabase Storage (Blob لا يعمل بشكل موثوق في React Native) */
export function readFile(uri: string): Promise<ArrayBuffer> {
  return new File(uri).arrayBuffer();
}
