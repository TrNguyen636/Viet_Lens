package com.vietlens.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * Entity lưu trữ bản dịch đa ngôn ngữ cho địa điểm (Schema v2: place_translations).
 */
@Getter
@Setter
@Entity
@Table(
        name = "place_translations",
        uniqueConstraints = {
                @UniqueConstraint(name = "uq_place_translations_lang", columnNames = {"place_id", "language_code"})
        }
)
public class HeritageTranslation {

    @Id
    @GeneratedValue(strategy = GenerationType.AUTO)
    private UUID id;

    @Column(name = "place_id", nullable = false)
    private UUID heritageId;

    @Column(name = "language_code", nullable = false, length = 10)
    private String languageCode;

    @Column(nullable = false)
    private String name;

    @Column(columnDefinition = "TEXT")
    private String description;

    private String address;

    @Column(name = "created_at")
    private OffsetDateTime createdAt;

    @Column(name = "updated_at")
    private OffsetDateTime updatedAt;

    public HeritageTranslation() {
    }

    public HeritageTranslation(UUID id, UUID heritageId, String languageCode, String name,
                               String description, String address,
                               OffsetDateTime createdAt, OffsetDateTime updatedAt) {
        this.id = id;
        this.heritageId = heritageId;
        this.languageCode = languageCode;
        this.name = name;
        this.description = description;
        this.address = address;
        this.createdAt = createdAt;
        this.updatedAt = updatedAt;
    }
}
