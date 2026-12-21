package com.vietlens.controller;

import com.vietlens.dto.TagDTO;
import com.vietlens.entity.Tag;
import com.vietlens.entity.TagTranslation;
import com.vietlens.repository.TagRepository;
import com.vietlens.repository.TagTranslationRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/tags")
public class TagController {

    private final TagRepository tagRepository;
    private final TagTranslationRepository translationRepository;

    public TagController(TagRepository tagRepository,
                         TagTranslationRepository translationRepository) {
        this.tagRepository = tagRepository;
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
    public ResponseEntity<List<TagDTO>> getAllTags(
            @RequestParam(value = "group", required = false) String tagGroup,
            @RequestHeader(value = "Accept-Language", defaultValue = "vi") String lang
    ) {
        String targetLang = normalizeLanguage(lang);
        List<Tag> tags = (tagGroup != null && !tagGroup.isBlank())
                ? tagRepository.findByIsActiveTrueAndTagGroupOrderByNameAsc(tagGroup.trim())
                : tagRepository.findByIsActiveTrueOrderByTagGroupAscNameAsc();

        List<UUID> ids = tags.stream().map(Tag::getId).toList();
        Map<UUID, TagTranslation> transMap = ids.isEmpty()
                ? Map.of()
                : translationRepository.findByTagIdInAndLanguageCode(ids, targetLang)
                        .stream()
                        .collect(Collectors.toMap(TagTranslation::getTagId, t -> t, (a, b) -> a));

        List<TagDTO> result = tags.stream().map(tag -> {
            TagTranslation tr = transMap.get(tag.getId());
            return TagDTO.builder()
                    .id(tag.getId())
                    .name(tr != null && tr.getName() != null && !tr.getName().isBlank() ? tr.getName() : tag.getName())
                    .slug(tag.getSlug())
                    .tagGroup(tag.getTagGroup())
                    .description(tag.getDescription())
                    .build();
        }).toList();

        return ResponseEntity.ok(result);
    }
}
