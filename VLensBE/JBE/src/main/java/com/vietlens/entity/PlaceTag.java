package com.vietlens.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.OffsetDateTime;
import java.util.UUID;

@Getter
@Setter
@Entity
@IdClass(PlaceTagId.class)
@Table(name = "place_tags")
public class PlaceTag {

    @Id
    @Column(name = "place_id", nullable = false)
    private UUID placeId;

    @Id
    @Column(name = "tag_id", nullable = false)
    private UUID tagId;

    @Column(name = "created_at")
    private OffsetDateTime createdAt;
}
