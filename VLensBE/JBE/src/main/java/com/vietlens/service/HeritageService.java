package com.vietlens.service;

import com.vietlens.dto.CategoryDTO;
import com.vietlens.dto.HeritageResponseDTO;
import com.vietlens.dto.TagDTO;
import com.vietlens.entity.*;
import com.vietlens.repository.*;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.*;
import java.util.stream.Collectors;

/**
 * Service xử lý nghiệp vụ tra cứu, tìm kiếm và định vị địa điểm (Schema v2: places + categories + tags).
 */
@Slf4j
@Service
public class HeritageService {

    private final HeritageInfoRepository repository;
    private final HeritageTranslationRepository translationRepository;
    private final HeritageImageRepository imageRepository;
    private final ProvinceTranslationRepository provinceTranslationRepository;
    private final PlaceCategoryRepository placeCategoryRepository;
    private final CategoryRepository categoryRepository;
    private final CategoryTranslationRepository categoryTranslationRepository;
    private final PlaceTagRepository placeTagRepository;
    private final TagRepository tagRepository;
    private final TagTranslationRepository tagTranslationRepository;

    public HeritageService(HeritageInfoRepository repository,
                           HeritageTranslationRepository translationRepository,
                           HeritageImageRepository imageRepository,
                           ProvinceTranslationRepository provinceTranslationRepository,
                           PlaceCategoryRepository placeCategoryRepository,
                           CategoryRepository categoryRepository,
                           CategoryTranslationRepository categoryTranslationRepository,
                           PlaceTagRepository placeTagRepository,
                           TagRepository tagRepository,
                           TagTranslationRepository tagTranslationRepository) {
        this.repository = repository;
        this.translationRepository = translationRepository;
        this.imageRepository = imageRepository;
        this.provinceTranslationRepository = provinceTranslationRepository;
        this.placeCategoryRepository = placeCategoryRepository;
        this.categoryRepository = categoryRepository;
        this.categoryTranslationRepository = categoryTranslationRepository;
        this.placeTagRepository = placeTagRepository;
        this.tagRepository = tagRepository;
        this.tagTranslationRepository = tagTranslationRepository;
    }

    private String normalizeLanguage(String lang) {
        if (lang != null) {
            String l = lang.trim().toLowerCase();
            if (l.startsWith("en")) return "en";
            if (l.startsWith("ja")) return "ja";
        }
        return "vi";
    }

    private Map<UUID, HeritageTranslation> getTranslationsMap(Collection<UUID> ids, String targetLang) {
        if (ids == null || ids.isEmpty()) return Collections.emptyMap();
        try {
            return translationRepository.findByHeritageIdInAndLanguageCode(ids, targetLang)
                    .stream()
                    .collect(Collectors.toMap(HeritageTranslation::getHeritageId, t -> t, (a, b) -> a));
        } catch (Exception e) {
            log.warn("Chưa tải được bản dịch place_translations: {}", e.getMessage());
            return Collections.emptyMap();
        }
    }

    private Map<UUID, String> getProvinceNamesMap(Collection<UUID> provinceIds, String targetLang) {
        Set<UUID> nonNullIds = provinceIds == null ? Set.of() : provinceIds.stream().filter(Objects::nonNull).collect(Collectors.toSet());
        if (nonNullIds.isEmpty()) return Collections.emptyMap();
        try {
            Map<UUID, String> localized = provinceTranslationRepository
                    .findByProvinceIdInAndLanguageCode(nonNullIds, targetLang)
                    .stream()
                    .collect(Collectors.toMap(ProvinceTranslation::getProvinceId, ProvinceTranslation::getName, (a, b) -> a));

            if (localized.size() < nonNullIds.size() && !"vi".equals(targetLang)) {
                provinceTranslationRepository.findByProvinceIdInAndLanguageCode(nonNullIds, "vi")
                        .forEach(pt -> localized.putIfAbsent(pt.getProvinceId(), pt.getName()));
            }
            return localized;
        } catch (Exception e) {
            log.warn("Chưa tải được province_translations: {}", e.getMessage());
            return Collections.emptyMap();
        }
    }

    private Map<UUID, List<CategoryDTO>> getCategoriesByPlaceMap(Collection<UUID> placeIds, String targetLang) {
        if (placeIds == null || placeIds.isEmpty()) return Collections.emptyMap();
        try {
            List<PlaceCategory> links = placeCategoryRepository.findByPlaceIdIn(placeIds);
            if (links.isEmpty()) return Collections.emptyMap();

            Set<UUID> catIds = links.stream().map(PlaceCategory::getCategoryId).collect(Collectors.toSet());
            Map<UUID, Category> catMap = categoryRepository.findByIdIn(catIds)
                    .stream()
                    .collect(Collectors.toMap(Category::getId, c -> c, (a, b) -> a));
            Map<UUID, CategoryTranslation> trMap = categoryTranslationRepository
                    .findByCategoryIdInAndLanguageCode(catIds, targetLang)
                    .stream()
                    .collect(Collectors.toMap(CategoryTranslation::getCategoryId, t -> t, (a, b) -> a));

            Map<UUID, List<CategoryDTO>> grouped = new HashMap<>();
            for (PlaceCategory link : links) {
                Category c = catMap.get(link.getCategoryId());
                if (c == null) continue;
                CategoryTranslation tr = trMap.get(c.getId());
                CategoryDTO dto = CategoryDTO.builder()
                        .id(c.getId())
                        .name(tr != null && tr.getName() != null && !tr.getName().isBlank() ? tr.getName() : c.getName())
                        .slug(c.getSlug())
                        .description(tr != null && tr.getDescription() != null && !tr.getDescription().isBlank() ? tr.getDescription() : c.getDescription())
                        .parentId(c.getParentId())
                        .icon(c.getIcon())
                        .sortOrder(c.getSortOrder())
                        .isPrimary(Boolean.TRUE.equals(link.getIsPrimary()))
                        .build();
                grouped.computeIfAbsent(link.getPlaceId(), k -> new ArrayList<>()).add(dto);
            }
            // Đặt primary category lên đầu mỗi danh sách
            grouped.values().forEach(list -> list.sort(Comparator.comparing(c -> !Boolean.TRUE.equals(c.getIsPrimary()))));
            return grouped;
        } catch (Exception e) {
            log.warn("Chưa tải được place_categories: {}", e.getMessage());
            return Collections.emptyMap();
        }
    }

    private Map<UUID, List<TagDTO>> getTagsByPlaceMap(Collection<UUID> placeIds, String targetLang) {
        if (placeIds == null || placeIds.isEmpty()) return Collections.emptyMap();
        try {
            List<PlaceTag> links = placeTagRepository.findByPlaceIdIn(placeIds);
            if (links.isEmpty()) return Collections.emptyMap();

            Set<UUID> tagIds = links.stream().map(PlaceTag::getTagId).collect(Collectors.toSet());
            Map<UUID, Tag> tagMap = tagRepository.findByIdIn(tagIds)
                    .stream()
                    .collect(Collectors.toMap(Tag::getId, t -> t, (a, b) -> a));
            Map<UUID, TagTranslation> trMap = tagTranslationRepository
                    .findByTagIdInAndLanguageCode(tagIds, targetLang)
                    .stream()
                    .collect(Collectors.toMap(TagTranslation::getTagId, t -> t, (a, b) -> a));

            Map<UUID, List<TagDTO>> grouped = new HashMap<>();
            for (PlaceTag link : links) {
                Tag tag = tagMap.get(link.getTagId());
                if (tag == null) continue;
                TagTranslation tr = trMap.get(tag.getId());
                TagDTO dto = TagDTO.builder()
                        .id(tag.getId())
                        .name(tr != null && tr.getName() != null && !tr.getName().isBlank() ? tr.getName() : tag.getName())
                        .slug(tag.getSlug())
                        .tagGroup(tag.getTagGroup())
                        .description(tag.getDescription())
                        .build();
                grouped.computeIfAbsent(link.getPlaceId(), k -> new ArrayList<>()).add(dto);
            }
            return grouped;
        } catch (Exception e) {
            log.warn("Chưa tải được place_tags: {}", e.getMessage());
            return Collections.emptyMap();
        }
    }

    private void applyRelationalMetadata(HeritageResponseDTO dto,
                                         Map<UUID, String> provinceMap,
                                         Map<UUID, List<CategoryDTO>> catMap,
                                         Map<UUID, List<TagDTO>> tagMap) {
        if (dto == null) return;
        if (dto.getProvinceId() != null && provinceMap.containsKey(dto.getProvinceId())) {
            dto.setProvince(provinceMap.get(dto.getProvinceId()));
        }
        List<CategoryDTO> cats = catMap.getOrDefault(dto.getId(), Collections.emptyList());
        dto.setCategories(cats);
        if (!cats.isEmpty()) {
            dto.setCategory(cats.get(0).getName());
        }
        dto.setTags(tagMap.getOrDefault(dto.getId(), Collections.emptyList()));
    }

    private List<HeritageResponseDTO> enrichEntities(List<HeritageInfo> list, String lang) {
        if (list == null || list.isEmpty()) return Collections.emptyList();
        String targetLang = normalizeLanguage(lang);
        List<UUID> ids = list.stream().map(HeritageInfo::getId).toList();
        List<UUID> provIds = list.stream().map(HeritageInfo::getProvinceId).toList();

        Map<UUID, HeritageTranslation> transMap = getTranslationsMap(ids, targetLang);
        Map<UUID, String> provMap = getProvinceNamesMap(provIds, targetLang);
        Map<UUID, List<CategoryDTO>> catMap = getCategoriesByPlaceMap(ids, targetLang);
        Map<UUID, List<TagDTO>> tagMap = getTagsByPlaceMap(ids, targetLang);

        return list.stream().map(h -> {
            HeritageResponseDTO dto = HeritageResponseDTO.fromEntityAndTranslation(h, transMap.get(h.getId()));
            applyRelationalMetadata(dto, provMap, catMap, tagMap);
            return dto;
        }).toList();
    }

    @Transactional(readOnly = true)
    public List<HeritageResponseDTO> getAllHeritage(String lang) {
        return enrichEntities(repository.findAllAllowed(), lang);
    }

    @Transactional(readOnly = true)
    public Page<HeritageResponseDTO> getAllHeritage(Pageable pageable, String lang) {
        Page<HeritageInfo> page = repository.findAllAllowed(pageable);
        List<HeritageResponseDTO> enriched = enrichEntities(page.getContent(), lang);
        return new PageImpl<>(enriched, pageable, page.getTotalElements());
    }

    @Transactional(readOnly = true)
    public List<HeritageResponseDTO> searchHeritage(String keyword, String lang) {
        if (keyword == null || keyword.trim().isBlank()) return Collections.emptyList();
        String targetLang = normalizeLanguage(lang);
        return enrichEntities(repository.searchAllowedByKeywordAndLang(keyword.trim(), targetLang), targetLang);
    }

    @Transactional(readOnly = true)
    public Page<HeritageResponseDTO> searchHeritage(String keyword, Pageable pageable, String lang) {
        if (keyword == null || keyword.trim().isBlank()) return Page.empty(pageable);
        String targetLang = normalizeLanguage(lang);
        Page<HeritageInfo> page = repository.searchAllowedByKeywordAndLang(keyword.trim(), targetLang, pageable);
        List<HeritageResponseDTO> enriched = enrichEntities(page.getContent(), targetLang);
        return new PageImpl<>(enriched, pageable, page.getTotalElements());
    }

    @Transactional(readOnly = true)
    public HeritageResponseDTO getById(UUID id, String lang) {
        HeritageInfo heritage = repository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Không tìm thấy di sản với ID: " + id));

        HeritageResponseDTO dto = enrichEntities(List.of(heritage), lang).get(0);
        try {
            List<String> gallery = imageRepository.findByHeritageIdOrderByDisplayOrderAsc(id)
                    .stream()
                    .map(HeritageImage::getImageUrl)
                    .filter(url -> url != null && !url.isBlank())
                    .toList();
            dto.setGalleryImages(gallery);
        } catch (Exception e) {
            log.warn("Chưa tải được gallery images cho di sản {}: {}", id, e.getMessage());
        }
        return dto;
    }

    @Transactional(readOnly = true)
    public List<HeritageResponseDTO> getNearby(Double lat, Double lng, Double radius, Integer limit, String lang) {
        if (lat == null || lng == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tọa độ lat và lng là bắt buộc!");
        }
        double safeRadius = (radius != null && radius > 0) ? Math.min(radius, 200.0) : 10.0;
        int safeLimit = (limit != null && limit > 0) ? Math.min(limit, 100) : 20;

        double degLat = safeRadius / 111.0;
        double cosLat = Math.max(0.1, Math.cos(Math.toRadians(lat)));
        double degLng = safeRadius / (111.0 * cosLat);

        List<HeritageDistanceProjection> results = repository.findNearbyWithBoundingBox(
                lat, lng, lat - degLat, lat + degLat, lng - degLng, lng + degLng, safeRadius, safeLimit
        );
        if (results.isEmpty()) return Collections.emptyList();

        String targetLang = normalizeLanguage(lang);
        List<UUID> ids = results.stream().map(HeritageDistanceProjection::getId).toList();
        List<UUID> provIds = results.stream().map(HeritageDistanceProjection::getProvinceId).toList();

        Map<UUID, HeritageTranslation> transMap = getTranslationsMap(ids, targetLang);
        Map<UUID, String> provMap = getProvinceNamesMap(provIds, targetLang);
        Map<UUID, List<CategoryDTO>> catMap = getCategoriesByPlaceMap(ids, targetLang);
        Map<UUID, List<TagDTO>> tagMap = getTagsByPlaceMap(ids, targetLang);

        return results.stream().map(p -> {
            HeritageResponseDTO dto = HeritageResponseDTO.fromProjectionAndTranslation(p, transMap.get(p.getId()));
            applyRelationalMetadata(dto, provMap, catMap, tagMap);
            return dto;
        }).toList();
    }

    @Transactional(readOnly = true)
    public List<HeritageResponseDTO> getByBoundingBox(Double minLat, Double minLng, Double maxLat, Double maxLng, Integer limit, String lang) {
        if (minLat == null || minLng == null || maxLat == null || maxLng == null) {
            return List.of();
        }
        int safeLimit = (limit != null && limit > 0) ? Math.min(limit, 300) : 100;
        List<HeritageInfo> entities = repository.findByBoundingBox(
                Math.min(minLat, maxLat),
                Math.min(minLng, maxLng),
                Math.max(minLat, maxLat),
                Math.max(minLng, maxLng),
                safeLimit
        );
        return enrichEntities(entities, lang);
    }
}
