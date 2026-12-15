import { supabase } from './supabase';

const CHAT_IMAGE_BUCKET = 'vqa-images';
const MAX_INLINE_DATA_URI_CHARS = 450000; // ~330 KB ảnh JPEG nén để fallback an toàn vào cột TEXT

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const BASE64_LOOKUP = new Uint8Array(256);
for (let i = 0; i < BASE64_CHARS.length; i++) {
  BASE64_LOOKUP[BASE64_CHARS.charCodeAt(i)] = i;
}

/**
 * Chuyển chuỗi Base64 sang Uint8Array thuần JS (an toàn 100% trên Hermes / Android / iOS, không cần atob/Buffer)
 */
function base64ToUint8Array(base64Str) {
  const clean = String(base64Str || '').replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '').replace(/\s/g, '');
  let bufferLength = (clean.length * 3) / 4;
  if (clean.endsWith('==')) bufferLength -= 2;
  else if (clean.endsWith('=')) bufferLength -= 1;

  const bytes = new Uint8Array(bufferLength);
  let p = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const encoded1 = BASE64_LOOKUP[clean.charCodeAt(i)];
    const encoded2 = BASE64_LOOKUP[clean.charCodeAt(i + 1)];
    const encoded3 = BASE64_LOOKUP[clean.charCodeAt(i + 2)];
    const encoded4 = BASE64_LOOKUP[clean.charCodeAt(i + 3)];

    bytes[p++] = (encoded1 << 2) | (encoded2 >> 4);
    if (p < bufferLength) bytes[p++] = ((encoded2 & 15) << 4) | (encoded3 >> 2);
    if (p < bufferLength) bytes[p++] = ((encoded3 & 3) << 6) | (encoded4 & 63);
  }
  return bytes;
}

/**
 * Upload ảnh chụp/chọn từ Chat lên Supabase Storage (bucket: vqa-images)
 * để lưu URL vĩnh viễn vào lịch sử chat thay vì đường dẫn cache tạm file://...
 *
 * - Ưu tiên 1: Upload lên Supabase Storage -> trả về Public HTTPS URL
 * - Dự phòng 2: Nếu Storage chưa mở quyền RLS hoặc lỗi mạng, dùng data:image/jpeg;base64,... (nếu <= 330KB)
 * - Dự phòng 3: Trả về imageUri gốc
 */
export async function uploadChatImageForHistory(imageUri, imageBase64 = null) {
  const cleanBase64 = imageBase64
    ? String(imageBase64).replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '').trim()
    : '';

  if (!cleanBase64) {
    return imageUri || null;
  }

  try {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    const userId = session?.user?.id;
    if (userId) {
      const fileBytes = base64ToUint8Array(cleanBase64);
      const rand = Math.random().toString(36).slice(2, 8);
      const filePath = `chat/${userId}/${Date.now()}_${rand}.jpg`;

      const { error: uploadError } = await supabase.storage
        .from(CHAT_IMAGE_BUCKET)
        .upload(filePath, fileBytes.buffer, {
          contentType: 'image/jpeg',
          cacheControl: '31536000',
          upsert: false,
        });

      if (!uploadError) {
        const { data: publicData } = supabase.storage
          .from(CHAT_IMAGE_BUCKET)
          .getPublicUrl(filePath);

        if (publicData?.publicUrl) {
          console.log('[ChatImageUpload] Đã upload ảnh lên Supabase Storage:', publicData.publicUrl);
          return publicData.publicUrl;
        }
      } else {
        console.warn('[ChatImageUpload] Upload Supabase Storage thất bại, chuyển sang dự phòng:', uploadError.message);
      }
    }
  } catch (err) {
    console.warn('[ChatImageUpload] Lỗi upload ảnh:', err?.message);
  }

  // Dự phòng: Lưu dạng Data URI nếu kích thước nhỏ gọn để ảnh vẫn hiển thị được sau khi cài lại app
  if (cleanBase64.length <= MAX_INLINE_DATA_URI_CHARS) {
    return `data:image/jpeg;base64,${cleanBase64}`;
  }

  return imageUri || null;
}
