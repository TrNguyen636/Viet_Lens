import appService from '../api/appService';

const MAX_INLINE_DATA_URI_CHARS = 450000; // ~330 KB ảnh JPEG nén để fallback an toàn vào cột TEXT

/**
 * Upload ảnh chụp/chọn từ Chat lên Supabase Storage thông qua Spring Boot Backend (POST /api/chat/images)
 * để lưu URL vĩnh viễn vào lịch sử chat thay vì đường dẫn cache tạm file://...
 *
 * - Ưu tiên 1: Upload qua Backend (VLensBE) -> trả về Public HTTPS URL
 * - Dự phòng 2: Nếu Backend chưa sẵn sàng hoặc lỗi mạng, dùng data:image/jpeg;base64,... (nếu <= 330KB)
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
    const res = await appService.uploadChatImage(cleanBase64);
    if (res?.imageUrl) {
      console.log('[ChatImageUpload] Đã upload ảnh qua Backend:', res.imageUrl);
      return res.imageUrl;
    }
  } catch (err) {
    console.warn('[ChatImageUpload] Upload qua Backend thất bại, chuyển sang dự phòng:', err?.message);
  }

  // Dự phòng: Lưu dạng Data URI nếu kích thước nhỏ gọn để ảnh vẫn hiển thị được sau khi cài lại app
  if (cleanBase64.length <= MAX_INLINE_DATA_URI_CHARS) {
    return `data:image/jpeg;base64,${cleanBase64}`;
  }

  return imageUri || null;
}
