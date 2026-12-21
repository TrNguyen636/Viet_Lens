package com.vietlens.repository;

import com.vietlens.entity.PlaceTag;
import com.vietlens.entity.PlaceTagId;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Repository
public interface PlaceTagRepository extends JpaRepository<PlaceTag, PlaceTagId> {
    List<PlaceTag> findByPlaceIdIn(Collection<UUID> placeIds);
    List<PlaceTag> findByPlaceId(UUID placeId);
}
