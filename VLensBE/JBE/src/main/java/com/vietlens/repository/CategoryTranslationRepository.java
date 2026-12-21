package com.vietlens.repository;

import com.vietlens.entity.CategoryTranslation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Repository
public interface CategoryTranslationRepository extends JpaRepository<CategoryTranslation, UUID> {
    List<CategoryTranslation> findByCategoryIdInAndLanguageCode(Collection<UUID> categoryIds, String languageCode);
}
