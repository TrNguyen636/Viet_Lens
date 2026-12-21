package com.vietlens.repository;

import com.vietlens.entity.Category;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface CategoryRepository extends JpaRepository<Category, UUID> {
    List<Category> findByIsActiveTrueOrderBySortOrderAscNameAsc();
    List<Category> findByIdIn(Collection<UUID> ids);
    Optional<Category> findBySlug(String slug);
}
