-- ============================================================================
-- VietLens Database Schema v2 — VERIFICATION QUERIES (READ-ONLY)
-- Chạy trên Supabase SQL Editor sau V2_1 và sau V2_2 để kiểm chứng dữ liệu.
-- ============================================================================

-- 1. Kiểm tra 6 bảng mới & số lượng dòng (chạy sau V2_1 hoặc V2_2)
SELECT 'categories' AS table_name, count(*) AS row_count FROM public.categories
UNION ALL
SELECT 'category_translations', count(*) FROM public.category_translations
UNION ALL
SELECT 'place_categories', count(*) FROM public.place_categories
UNION ALL
SELECT 'tags', count(*) FROM public.tags
UNION ALL
SELECT 'tag_translations', count(*) FROM public.tag_translations
UNION ALL
SELECT 'place_tags', count(*) FROM public.place_tags;

-- 2. Kiểm tra phân bố địa điểm theo category chính
SELECT c.slug, c.name, count(pc.place_id) AS places_count
FROM public.categories c
LEFT JOIN public.place_categories pc ON pc.category_id = c.id AND pc.is_primary = true
GROUP BY c.slug, c.name, c.sort_order
ORDER BY c.sort_order;

-- 3. (Chạy SAU V2_2) Kiểm tra bảng places & place_translations
-- SELECT count(*) AS total_places, count(DISTINCT slug) AS unique_slugs, count(province_id) AS with_province FROM public.places;
-- SELECT language_code, count(*) FROM public.place_translations GROUP BY language_code ORDER BY language_code;

-- 4. Kiểm tra toàn bộ Foreign Keys trong schema public
SELECT
    conrelid::regclass::text AS table_name,
    conname AS constraint_name,
    pg_get_constraintdef(oid) AS definition
FROM pg_constraint
WHERE contype = 'f'
  AND connamespace = 'public'::regnamespace
ORDER BY 1, 2;

-- 5. Kiểm tra trạng thái RLS của tất cả các bảng public
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;
