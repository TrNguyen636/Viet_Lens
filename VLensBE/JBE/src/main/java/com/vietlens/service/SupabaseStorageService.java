package com.vietlens.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Base64;
import java.util.UUID;

/**
 * Dịch vụ upload tệp lên Supabase Storage thông qua REST API từ phía Backend (JBE),
 * giúp Frontend không cần gọi trực tiếp Supabase Storage.
 */
@Service
public class SupabaseStorageService {

    private static final Logger log = LoggerFactory.getLogger(SupabaseStorageService.class);
    private static final int MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

    private final HttpClient httpClient;
    private final String projectUrl;
    private final String bucketName;
    private final String serviceRoleKey;
    private final String anonKey;

    public SupabaseStorageService(
            @Value("${supabase.project-url}") String projectUrl,
            @Value("${supabase.storage.bucket:vqa-images}") String bucketName,
            @Value("${supabase.storage.service-role-key:}") String serviceRoleKey,
            @Value("${supabase.storage.anon-key:}") String anonKey
    ) {
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
        this.projectUrl = projectUrl != null ? projectUrl.replaceAll("/+$", "") : "";
        this.bucketName = (bucketName != null && !bucketName.isBlank()) ? bucketName.trim() : "vqa-images";
        this.serviceRoleKey = serviceRoleKey != null ? serviceRoleKey.trim() : "";
        this.anonKey = anonKey != null ? anonKey.trim() : "";
    }

    /**
     * Giải mã ảnh JPEG Base64 và upload lên Supabase Storage bucket (mặc định: vqa-images).
     *
     * @param userId      UUID của người dùng đang đăng nhập
     * @param imageBase64 Chuỗi Base64 (có thể kèm hoặc không kèm prefix data:image/...;base64,)
     * @param userJwt     JWT Bearer token của người dùng (dùng khi chưa cấu hình service-role-key)
     * @return Public HTTPS URL của ảnh sau khi upload thành công
     */
    public String uploadChatImage(UUID userId, String imageBase64, String userJwt) {
        if (imageBase64 == null || imageBase64.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Thiếu dữ liệu ảnh Base64.");
        }

        String cleaned = imageBase64
                .replaceFirst("^data:image/[a-zA-Z0-9.+-]+;base64,", "")
                .replaceAll("\\s+", "");

        byte[] imageBytes;
        try {
            imageBytes = Base64.getDecoder().decode(cleaned);
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Chuỗi Base64 ảnh không hợp lệ.");
        }

        if (imageBytes.length == 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Dữ liệu ảnh rỗng.");
        }
        if (imageBytes.length > MAX_IMAGE_BYTES) {
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "Ảnh vượt quá giới hạn 5MB.");
        }

        String rand = UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        String filePath = "chat/" + userId + "/" + System.currentTimeMillis() + "_" + rand + ".jpg";
        String uploadUrl = projectUrl + "/storage/v1/object/" + bucketName + "/" + filePath;

        HttpRequest.Builder reqBuilder = HttpRequest.newBuilder()
                .uri(URI.create(uploadUrl))
                .timeout(Duration.ofSeconds(20))
                .header("Content-Type", "image/jpeg")
                .header("x-upsert", "false")
                .header("cache-control", "31536000")
                .POST(HttpRequest.BodyPublishers.ofByteArray(imageBytes));

        if (!serviceRoleKey.isEmpty()) {
            reqBuilder.header("Authorization", "Bearer " + serviceRoleKey);
            reqBuilder.header("apikey", serviceRoleKey);
        } else {
            if (userJwt != null && !userJwt.isBlank()) {
                reqBuilder.header("Authorization", "Bearer " + userJwt.trim());
            }
            if (!anonKey.isEmpty()) {
                reqBuilder.header("apikey", anonKey);
            }
        }

        try {
            HttpResponse<String> response = httpClient.send(reqBuilder.build(), HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() >= 200 && response.statusCode() < 300) {
                String publicUrl = projectUrl + "/storage/v1/object/public/" + bucketName + "/" + filePath;
                log.info("Uploaded chat image for user {} -> {}", userId, publicUrl);
                return publicUrl;
            }

            log.warn("Supabase Storage upload failed (HTTP {}): {}", response.statusCode(), response.body());
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "Không thể tải ảnh lên Supabase Storage (HTTP " + response.statusCode() + ")."
            );
        } catch (IOException ex) {
            log.error("IO error uploading chat image to Supabase Storage", ex);
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Lỗi kết nối tới Supabase Storage.");
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Quá trình tải ảnh bị gián đoạn.");
        }
    }
}
