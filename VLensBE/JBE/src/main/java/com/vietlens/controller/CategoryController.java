package com.vietlens.controller;

import com.vietlens.dto.CategoryDTO;
import com.vietlens.entity.Category;
import com.vietlens.entity.CategoryTranslation;
import com.vietlens.repository.CategoryRepository;
import com.vietlens.repository.CategoryTranslationRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/categories")
public class CategoryController {

    private final CategoryRepository categoryRepository;
    private final CategoryTranslationRepository translationRepository;

    public CategoryController(CategoryRepository categoryRepository,
                              CategoryTranslationRepository translationRepository) {
        this.categoryRepository = categoryRepository;
        this.translationRepository = translationRepository;
    }

    private String normalizeLanguage(String lang) {
        if (lang != null) {
            String l = lang.trim().toLowerCase();
            if (l.startsWith("en")) return "en";
            if (l.startsWith("ja")) return "ja";
        }
        return "vi";
    }

    @GetMapping
    public ResponseEntity<List<CategoryDTO>> getAllCategories(
            @RequestHeader(value = "Accept-Language", defaultValue = "vi") String lang
    ) {
        String targetLang = normalizeLanguage(lang);
        List<Category> categories = categoryRepository.findByIsActiveTrueOrderBySortOrderAscNameAsc();
        List<UUID> ids = categories.stream().map(Category::getId).toList();
        Map<UUID, CategoryTranslation> transMap = ids.isEmpty()
                ? Map.of()
                : translationRepository.findByCategoryIdInAndLanguageCode(ids, targetLang)
                        .stream()
                        .collect(Collectors.toMap(CategoryTranslation::getCategoryId, t -> t, (a, b) -> a));

        List<CategoryDTO> result = categories.stream().map(c -> {
            CategoryTranslation tr = transMap.get(c.getId());
            return CategoryDTO.builder()
                    .id(c.getId())
                    .name(tr != null && tr.getName() != null && !tr.getName().isBlank() ? tr.getName() : c.getName())
                    .slug(c.getSlug())
                    .description(tr != null && tr.getDescription() != null && !tr.getDescription().isBlank() ? tr.getDescription() : c.getDescription())
                    .parentId(c.getParentId())
                    .icon(c.getIcon())
                    .sortOrder(c.getSortOrder())
                    .build();
        }).toList();

        return ResponseEntity.ok(result);
    }
}
