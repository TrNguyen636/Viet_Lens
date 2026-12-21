package com.vietlens.repository;

import com.vietlens.entity.TagTranslation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Repository
public interface TagTranslationRepository extends JpaRepository<TagTranslation, UUID> {
    List<TagTranslation> findByTagIdInAndLanguageCode(Collection<UUID> tagIds, String languageCode);
}
