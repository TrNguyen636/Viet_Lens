package com.vietlens.repository;

import com.vietlens.entity.ProvinceTranslation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Repository
public interface ProvinceTranslationRepository extends JpaRepository<ProvinceTranslation, UUID> {
    List<ProvinceTranslation> findByProvinceIdInAndLanguageCode(Collection<UUID> provinceIds, String languageCode);
}
