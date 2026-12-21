package com.vietlens.repository;

import com.vietlens.entity.HeritageInfo;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface HeritageInfoRepository extends JpaRepository<HeritageInfo, UUID> {

    String KEYWORD_LANG_CONDITION = """
        (
            LOWER(h.name) LIKE LOWER(CONCAT('%', :keyword, '%')) OR
            LOWER(h.address) LIKE LOWER(CONCAT('%', :keyword, '%')) OR
            LOWER(h.description) LIKE LOWER(CONCAT('%', :keyword, '%')) OR
            (pt.name IS NOT NULL AND LOWER(pt.name) LIKE LOWER(CONCAT('%', :keyword, '%'))) OR
            (ht.name IS NOT NULL AND LOWER(ht.name) LIKE LOWER(CONCAT('%', :keyword, '%'))) OR
            (ht.description IS NOT NULL AND LOWER(ht.description) LIKE LOWER(CONCAT('%', :keyword, '%'))) OR
            (ht.address IS NOT NULL AND LOWER(ht.address) LIKE LOWER(CONCAT('%', :keyword, '%')))
        )
    """;

    /**
     * Lấy toàn bộ danh sách địa điểm hợp lệ (Schema v2: places)
     */
    @Query("SELECT h FROM HeritageInfo h ORDER BY h.name ASC")
    List<HeritageInfo> findAllAllowed();

    /**
     * Lấy danh sách địa điểm hợp lệ có phân trang Pageable
     */
    @Query("SELECT h FROM HeritageInfo h ORDER BY h.name ASC")
    Page<HeritageInfo> findAllAllowed(Pageable pageable);

    /**
     * Tìm kiếm địa danh đa ngôn ngữ trên places, place_translations và province_translations
     */
    @Query("SELECT DISTINCT h FROM HeritageInfo h " +
           "LEFT JOIN HeritageTranslation ht ON ht.heritageId = h.id AND ht.languageCode = :lang " +
           "LEFT JOIN ProvinceTranslation pt ON pt.provinceId = h.provinceId AND pt.languageCode = :lang " +
           "WHERE " + KEYWORD_LANG_CONDITION)
    List<HeritageInfo> searchAllowedByKeywordAndLang(@Param("keyword") String keyword, @Param("lang") String lang);

    /**
     * Tìm kiếm địa danh đa ngôn ngữ có phân trang
     */
    @Query(
        value = "SELECT DISTINCT h FROM HeritageInfo h " +
                "LEFT JOIN HeritageTranslation ht ON ht.heritageId = h.id AND ht.languageCode = :lang " +
                "LEFT JOIN ProvinceTranslation pt ON pt.provinceId = h.provinceId AND pt.languageCode = :lang " +
                "WHERE " + KEYWORD_LANG_CONDITION,
        countQuery = "SELECT COUNT(DISTINCT h) FROM HeritageInfo h " +
                     "LEFT JOIN HeritageTranslation ht ON ht.heritageId = h.id AND ht.languageCode = :lang " +
                     "LEFT JOIN ProvinceTranslation pt ON pt.provinceId = h.provinceId AND pt.languageCode = :lang " +
                     "WHERE " + KEYWORD_LANG_CONDITION
    )
    Page<HeritageInfo> searchAllowedByKeywordAndLang(@Param("keyword") String keyword, @Param("lang") String lang, Pageable pageable);

    /**
     * Tính khoảng cách đường chim bay bằng công thức Haversine trên bảng places (Schema v2)
     */
    @Query(value = """
        SELECT
            h.id AS id,
            h.slug AS slug,
            h.name AS name,
            h.description AS description,
            c.name AS category,
            pt.name AS province,
            h.province_id AS "provinceId",
            h.address AS address,
            h.latitude AS latitude,
            h.longitude AS longitude,
            h.image_url AS "imageUrl",
            (6371 * acos(
                LEAST(1.0, GREATEST(-1.0,
                    cos(radians(:lat)) * cos(radians(h.latitude)) * cos(radians(h.longitude) - radians(:lng)) +
                    sin(radians(:lat)) * sin(radians(h.latitude))
                ))
            )) AS distance
        FROM places h
        LEFT JOIN place_categories pc ON pc.place_id = h.id AND pc.is_primary = true
        LEFT JOIN categories c ON c.id = pc.category_id
        LEFT JOIN province_translations pt ON pt.province_id = h.province_id AND pt.language_code = 'vi'
        WHERE h.latitude BETWEEN :minLat AND :maxLat
          AND h.longitude BETWEEN :minLng AND :maxLng
          AND (6371 * acos(
                LEAST(1.0, GREATEST(-1.0,
                    cos(radians(:lat)) * cos(radians(h.latitude)) * cos(radians(h.longitude) - radians(:lng)) +
                    sin(radians(:lat)) * sin(radians(h.latitude))
                ))
          )) <= :radius
        ORDER BY distance ASC
        LIMIT :limit
        """, nativeQuery = true)
    List<HeritageDistanceProjection> findNearbyWithBoundingBox(
            @Param("lat") double lat,
            @Param("lng") double lng,
            @Param("minLat") double minLat,
            @Param("maxLat") double maxLat,
            @Param("minLng") double minLng,
            @Param("maxLng") double maxLng,
            @Param("radius") double radius,
            @Param("limit") int limit
    );

    /**
     * Lấy danh sách địa danh trong khung nhìn Bounding Box phục vụ Google Maps (Schema v2: places)
     */
    @Query(value = """
        SELECT h.* FROM places h
        WHERE h.latitude BETWEEN :minLat AND :maxLat
          AND h.longitude BETWEEN :minLng AND :maxLng
        LIMIT :limit
        """, nativeQuery = true)
    List<HeritageInfo> findByBoundingBox(
            @Param("minLat") double minLat,
            @Param("minLng") double minLng,
            @Param("maxLat") double maxLat,
            @Param("maxLng") double maxLng,
            @Param("limit") int limit
    );
}
