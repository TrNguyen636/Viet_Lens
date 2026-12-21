package com.vietlens.repository;

import java.util.UUID;

/**
 * Projection hứng kết quả trả về từ Native Query tính khoảng cách Haversine (Schema v2).
 */
public interface HeritageDistanceProjection {
    UUID getId();
    String getSlug();
    String getName();
    String getDescription();
    String getCategory();
    String getProvince();
    UUID getProvinceId();
    String getAddress();
    Double getLatitude();
    Double getLongitude();
    String getImageUrl();
    Double getDistance();
}
