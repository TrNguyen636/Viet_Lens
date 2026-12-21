-- ============================================================================
-- VietLens Database Schema v2 — PHASE 2 (CONTRACT & RENAME)
-- File: V2_2__rename_places_and_contract.sql
--
-- ĐIỀU KIỆN TIÊN QUYẾT:
--   1. Đã chạy xong V2_1__expand_categories_and_tags.sql và kiểm tra
--      place_categories đã backfill đủ 100% địa điểm (is_primary = true).
--   2. Đã sẵn sàng deploy đồng bộ VLensBE (Spring Boot v2) & VLensFE v2.
--
-- THAY ĐỔI CHÍNH:
--   1. Thêm cột slug (UNIQUE) và updated_at (timestamptz) cho heritage_info.
--   2. Đổi tên heritage_info -> places, heritage_translations -> place_translations.
--   3. Đổi tên place_translations.heritage_id -> place_id.
--   4. Xóa các cột text trùng lặp category, province trên places và place_translations.
--   5. Đảm bảo RLS & policy đọc công khai trên places và place_translations.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Kiểm tra an toàn trước khi drop cột text (fail-fast nếu thiếu dữ liệu)
-- ----------------------------------------------------------------------------
DO $$
DECLARE
    missing_prov integer;
    missing_cat  integer;
BEGIN
    SELECT count(*) INTO missing_prov FROM public.heritage_info WHERE province_id IS NULL;
    IF missing_prov > 0 THEN
        RAISE EXCEPTION 'Không thể tiếp tục V2_2: còn % dòng heritage_info bị NULL province_id!', missing_prov;
    END IF;

    SELECT count(*) INTO missing_cat
    FROM public.heritage_info h
    WHERE NOT EXISTS (
        SELECT 1 FROM public.place_categories pc WHERE pc.place_id = h.id AND pc.is_primary = true
    );
    IF missing_cat > 0 THEN
        RAISE EXCEPTION 'Không thể tiếp tục V2_2: còn % dòng heritage_info chưa có primary category trong place_categories!', missing_cat;
    END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 2. Bổ sung cột slug (UNIQUE) và updated_at cho heritage_info trước khi rename
-- ----------------------------------------------------------------------------
ALTER TABLE public.heritage_info
    ADD COLUMN IF NOT EXISTS slug varchar(200),
    ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- Sinh slug chuẩn ASCII + hậu tố ngắn từ UUID (bảo đảm 100% duy nhất)
WITH generated AS (
    SELECT
        id,
        trim(both '-' FROM regexp_replace(
            lower(
                translate(
                    name,
                    'áàảãạăắằẳẵặâấầẩẫậđéèẻẽẹêếềểễệíìỉĩịóòỏõọôốồổỗộơớờởỡợúùủũụưứừửữựýỳỷỹỵÁÀẢÃẠĂẮẰẲẴẶÂẤẦẨẪẬĐÉÈẺẼẸÊẾỀỂỄỆÍÌỈĨỊÓÒỎÕỌÔỐỒỔỖỘƠỚỜỞỠỢÚÙỦŨỤƯỨỪỬỮỰÝỲỶỸỴ',
                    'aaaaaaaaaaaaaaaaadeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyAAAAAAAAAAAAAAAAADEEEEEEEEEEEIIIIIOOOOOOOOOOOOOOOOOUUUUUUUUUUUYYYYY'
                )
            ),
            '[^a-z0-9]+', '-', 'g'
        )) AS base_slug
    FROM public.heritage_info
    WHERE slug IS NULL OR slug = ''
),
ranked AS (
    SELECT
        id,
        base_slug,
        row_number() OVER (PARTITION BY base_slug ORDER BY id) AS rn
    FROM generated
)
UPDATE public.heritage_info h
SET slug = CASE
    WHEN r.rn = 1 THEN left(r.base_slug, 190)
    ELSE left(r.base_slug, 180) || '-' || substr(h.id::text, 1, 8)
END
FROM ranked r
WHERE h.id = r.id;

ALTER TABLE public.heritage_info
    ALTER COLUMN slug SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_places_slug ON public.heritage_info (slug);

-- ----------------------------------------------------------------------------
-- 3. Đổi tên bảng heritage_info -> places & heritage_translations -> place_translations
-- ----------------------------------------------------------------------------
ALTER TABLE public.heritage_info RENAME TO places;
ALTER TABLE public.heritage_translations RENAME TO place_translations;

-- Đổi tên cột heritage_id -> place_id trong place_translations
ALTER TABLE public.place_translations RENAME COLUMN heritage_id TO place_id;

-- Đảm bảo UNIQUE (place_id, language_code) trên place_translations
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conrelid = 'public.place_translations'::regclass
          AND contype = 'u'
          AND pg_get_constraintdef(oid) LIKE '%(place_id, language_code)%'
    ) THEN
        ALTER TABLE public.place_translations
            ADD CONSTRAINT uq_place_translations_lang UNIQUE (place_id, language_code);
    END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 4. Gắn trigger tự động cập nhật updated_at cho places
-- ----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_places_updated_at ON public.places;
CREATE TRIGGER trg_places_updated_at
    BEFORE UPDATE ON public.places
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Đánh index cho province_id và tọa độ trên places
CREATE INDEX IF NOT EXISTS idx_places_province_id ON public.places (province_id);
CREATE INDEX IF NOT EXISTS idx_places_lat_lng ON public.places (latitude, longitude);
CREATE INDEX IF NOT EXISTS idx_place_translations_lang ON public.place_translations (language_code);

-- ----------------------------------------------------------------------------
-- 5. Xóa các cột text trùng lặp category & province
-- ----------------------------------------------------------------------------
ALTER TABLE public.places
    DROP COLUMN IF EXISTS category,
    DROP COLUMN IF EXISTS province;

ALTER TABLE public.place_translations
    DROP COLUMN IF EXISTS category,
    DROP COLUMN IF EXISTS province;

-- ----------------------------------------------------------------------------
-- 6. Đảm bảo RLS đọc công khai cho places & place_translations
-- ----------------------------------------------------------------------------
ALTER TABLE public.places ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.place_translations ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'places' AND policyname = 'Public read places') THEN
        CREATE POLICY "Public read places" ON public.places FOR SELECT TO public USING (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'place_translations' AND policyname = 'Public read place_translations') THEN
        CREATE POLICY "Public read place_translations" ON public.place_translations FOR SELECT TO public USING (true);
    END IF;
END $$;

COMMIT;
