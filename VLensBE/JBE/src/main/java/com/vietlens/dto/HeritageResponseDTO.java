package com.vietlens.dto;

import com.vietlens.entity.HeritageInfo;
import com.vietlens.entity.HeritageTranslation;
import com.vietlens.repository.HeritageDistanceProjection;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;
import java.util.UUID;

/**
 * DTO đại diện cho thông tin địa điểm / di sản trả về cho Frontend (Schema v2).
 * Giữ nguyên toàn bộ trường cũ (category, province, distance, galleryImages) để tương thích 100% FE,
 * đồng thời bổ sung slug, provinceId, categories (N-N), và tags (N-N).
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class HeritageResponseDTO {
    private UUID id;
    private String slug;
    private String name;
    private String description;
    private String category;
    private String province;
    private UUID provinceId;
    private String address;
    private Double latitude;
    private Double longitude;
    private String imageUrl;
    private Double distance;
    private List<String> galleryImages;
    private List<CategoryDTO> categories;
    private List<TagDTO> tags;

    public static HeritageResponseDTO fromEntity(HeritageInfo entity) {
        if (entity == null) {
            return null;
        }
        return HeritageResponseDTO.builder()
                .id(entity.getId())
                .slug(entity.getSlug())
                .name(entity.getName())
                .description(entity.getDescription())
                .category(entity.getCategory())
                .province(entity.getProvince())
                .provinceId(entity.getProvinceId())
                .address(entity.getAddress())
                .latitude(entity.getLatitude())
                .longitude(entity.getLongitude())
                .imageUrl(entity.getImageUrl())
                .distance(null)
                .build();
    }

    public static HeritageResponseDTO fromEntityAndTranslation(HeritageInfo entity, HeritageTranslation translation) {
        if (entity == null) {
            return null;
        }
        return HeritageResponseDTO.builder()
                .id(entity.getId())
                .slug(entity.getSlug())
                .name(translation != null && translation.getName() != null && !translation.getName().isBlank()
                        ? translation.getName() : entity.getName())
                .description(translation != null && translation.getDescription() != null && !translation.getDescription().isBlank()
                        ? translation.getDescription() : entity.getDescription())
                .category(entity.getCategory())
                .province(entity.getProvince())
                .provinceId(entity.getProvinceId())
                .address(translation != null && translation.getAddress() != null && !translation.getAddress().isBlank()
                        ? translation.getAddress() : entity.getAddress())
                .latitude(entity.getLatitude())
                .longitude(entity.getLongitude())
                .imageUrl(entity.getImageUrl())
                .distance(null)
                .build();
    }

    public static HeritageResponseDTO fromProjectionAndTranslation(HeritageDistanceProjection p, HeritageTranslation translation) {
        if (p == null) {
            return null;
        }
        Double dist = p.getDistance();
        Double roundedDistance = (dist != null) ? Math.round(dist * 100.0) / 100.0 : null;

        return HeritageResponseDTO.builder()
                .id(p.getId())
                .slug(p.getSlug())
                .name(translation != null && translation.getName() != null && !translation.getName().isBlank()
                        ? translation.getName() : p.getName())
                .description(translation != null && translation.getDescription() != null && !translation.getDescription().isBlank()
                        ? translation.getDescription() : p.getDescription())
                .category(p.getCategory())
                .province(p.getProvince())
                .provinceId(p.getProvinceId())
                .address(translation != null && translation.getAddress() != null && !translation.getAddress().isBlank()
                        ? translation.getAddress() : p.getAddress())
                .latitude(p.getLatitude())
                .longitude(p.getLongitude())
                .imageUrl(p.getImageUrl())
                .distance(roundedDistance)
                .build();
    }
}
