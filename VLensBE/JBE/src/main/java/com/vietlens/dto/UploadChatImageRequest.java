package com.vietlens.dto;

import lombok.Data;

/**
 * Payload gửi ảnh Base64 từ ứng dụng di động lên Backend để upload vào Supabase Storage.
 */
@Data
public class UploadChatImageRequest {
    private String imageBase64;
}
