package com.vietlens.repository;

import com.vietlens.entity.PlaceCategory;
import com.vietlens.entity.PlaceCategoryId;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Repository
public interface PlaceCategoryRepository extends JpaRepository<PlaceCategory, PlaceCategoryId> {
    List<PlaceCategory> findByPlaceIdIn(Collection<UUID> placeIds);
    List<PlaceCategory> findByPlaceId(UUID placeId);
}
