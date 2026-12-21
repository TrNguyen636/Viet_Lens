package com.vietlens.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.OffsetDateTime;
import java.util.UUID;

@Getter
@Setter
@Entity
@IdClass(PlaceCategoryId.class)
@Table(name = "place_categories")
public class PlaceCategory {

    @Id
    @Column(name = "place_id", nullable = false)
    private UUID placeId;

    @Id
    @Column(name = "category_id", nullable = false)
    private UUID categoryId;

    @Column(name = "is_primary", nullable = false)
    private Boolean isPrimary = false;

    @Column(name = "created_at")
    private OffsetDateTime createdAt;
}
