package com.vietlens.repository;

import com.vietlens.entity.Tag;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface TagRepository extends JpaRepository<Tag, UUID> {
    List<Tag> findByIsActiveTrueOrderByTagGroupAscNameAsc();
    List<Tag> findByIsActiveTrueAndTagGroupOrderByNameAsc(String tagGroup);
    List<Tag> findByIdIn(Collection<UUID> ids);
    Optional<Tag> findBySlug(String slug);
}
