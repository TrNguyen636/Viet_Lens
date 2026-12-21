-- ============================================================================
-- VietLens Database Schema v2 — PHASE 1 (EXPAND)
-- File: V2_1__expand_categories_and_tags.sql
--
-- MỤC ĐÍCH:
--   1. Tạo 6 bảng mới: categories, category_translations, place_categories,
--      tags, tag_translations, place_tags.
--   2. Tạo đầy đủ PK, FK, UNIQUE, Partial Unique Index, FK Indexes, Trigger
--      updated_at và Supabase RLS (public SELECT).
--   3. Backfill 4 danh mục hiện có từ heritage_info.category (+ bản dịch vi/en/ja)
--      vào categories, category_translations và place_categories (is_primary = true).
--   4. Bảng tags, tag_translations, place_tags giữ cấu trúc trống (tự nạp sau).
--


BEGIN;

-- ----------------------------------------------------------------------------
-- 0. Trigger function cập nhật tự động cột updated_at
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. Bảng categories (phân cấp cha–con bằng parent_id tự tham chiếu)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.categories (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name        varchar(150) NOT NULL,
    slug        varchar(150) NOT NULL UNIQUE,
    description text,
    parent_id   uuid REFERENCES public.categories(id) ON DELETE SET NULL,
    icon        varchar(100),
    sort_order  integer NOT NULL DEFAULT 0,
    is_active   boolean NOT NULL DEFAULT true,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT chk_categories_no_self_parent CHECK (parent_id IS NULL OR parent_id <> id)
);

CREATE INDEX IF NOT EXISTS idx_categories_parent_id ON public.categories (parent_id);
CREATE INDEX IF NOT EXISTS idx_categories_active_sort ON public.categories (is_active, sort_order);

DROP TRIGGER IF EXISTS trg_categories_updated_at ON public.categories;
CREATE TRIGGER trg_categories_updated_at
    BEFORE UPDATE ON public.categories
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. Bảng category_translations
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.category_translations (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id   uuid NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
    language_code varchar(10) NOT NULL REFERENCES public.languages(code) ON UPDATE CASCADE ON DELETE RESTRICT,
    name          varchar(150) NOT NULL,
    description   text,
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_category_translations_lang UNIQUE (category_id, language_code)
);

CREATE INDEX IF NOT EXISTS idx_category_translations_lang ON public.category_translations (language_code);

DROP TRIGGER IF EXISTS trg_category_translations_updated_at ON public.category_translations;
CREATE TRIGGER trg_category_translations_updated_at
    BEFORE UPDATE ON public.category_translations
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. Bảng trung gian place_categories (Many-to-Many: places <-> categories)
--    (Ở V2_1 trỏ tới heritage_info(id); khi V2_2 đổi tên heritage_info -> places,
--     Postgres tự động cập nhật FK tham chiếu sang places(id).)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.place_categories (
    place_id    uuid NOT NULL REFERENCES public.heritage_info(id) ON UPDATE CASCADE ON DELETE CASCADE,
    category_id uuid NOT NULL REFERENCES public.categories(id) ON DELETE CASCADE,
    is_primary  boolean NOT NULL DEFAULT false,
    created_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (place_id, category_id)
);

-- Mỗi địa điểm chỉ có tối đa 1 category chính (is_primary = true)
CREATE UNIQUE INDEX IF NOT EXISTS uq_place_primary_category
    ON public.place_categories (place_id)
    WHERE is_primary = true;

CREATE INDEX IF NOT EXISTS idx_place_categories_category_id ON public.place_categories (category_id);

-- ----------------------------------------------------------------------------
-- 4. Bảng tags (cấu trúc trống để nạp dữ liệu sau)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tags (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name        varchar(120) NOT NULL,
    slug        varchar(120) NOT NULL UNIQUE,
    tag_group   varchar(80),
    description text,
    is_active   boolean NOT NULL DEFAULT true,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tags_group_active ON public.tags (tag_group, is_active);

DROP TRIGGER IF EXISTS trg_tags_updated_at ON public.tags;
CREATE TRIGGER trg_tags_updated_at
    BEFORE UPDATE ON public.tags
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. Bảng tag_translations
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.tag_translations (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tag_id        uuid NOT NULL REFERENCES public.tags(id) ON DELETE CASCADE,
    language_code varchar(10) NOT NULL REFERENCES public.languages(code) ON UPDATE CASCADE ON DELETE RESTRICT,
    name          varchar(120) NOT NULL,
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_tag_translations_lang UNIQUE (tag_id, language_code)
);

CREATE INDEX IF NOT EXISTS idx_tag_translations_lang ON public.tag_translations (language_code);

DROP TRIGGER IF EXISTS trg_tag_translations_updated_at ON public.tag_translations;
CREATE TRIGGER trg_tag_translations_updated_at
    BEFORE UPDATE ON public.tag_translations
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. Bảng trung gian place_tags (Many-to-Many: places <-> tags)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.place_tags (
    place_id   uuid NOT NULL REFERENCES public.heritage_info(id) ON UPDATE CASCADE ON DELETE CASCADE,
    tag_id     uuid NOT NULL REFERENCES public.tags(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (place_id, tag_id)
);

CREATE INDEX IF NOT EXISTS idx_place_tags_tag_id ON public.place_tags (tag_id);

-- ----------------------------------------------------------------------------
-- 7. Bật Row Level Security (RLS) & Policy đọc công khai cho 6 bảng mới
-- ----------------------------------------------------------------------------
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.category_translations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.place_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tag_translations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.place_tags ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'categories' AND policyname = 'Public read categories') THEN
        CREATE POLICY "Public read categories" ON public.categories FOR SELECT TO public USING (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'category_translations' AND policyname = 'Public read category_translations') THEN
        CREATE POLICY "Public read category_translations" ON public.category_translations FOR SELECT TO public USING (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'place_categories' AND policyname = 'Public read place_categories') THEN
        CREATE POLICY "Public read place_categories" ON public.place_categories FOR SELECT TO public USING (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'tags' AND policyname = 'Public read tags') THEN
        CREATE POLICY "Public read tags" ON public.tags FOR SELECT TO public USING (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'tag_translations' AND policyname = 'Public read tag_translations') THEN
        CREATE POLICY "Public read tag_translations" ON public.tag_translations FOR SELECT TO public USING (true);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'place_tags' AND policyname = 'Public read place_tags') THEN
        CREATE POLICY "Public read place_tags" ON public.place_tags FOR SELECT TO public USING (true);
    END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 8. Seed 7 danh mục chuẩn (v2) + 21 bản dịch vi/en/ja & Backfill 240 địa điểm
--    - 7 nhóm cha rành mạch (phẳng 1 cấp, sẵn sàng mở rộng parent_id sau)
--    - Gắn đúng 1 category chính (is_primary = true) cho 240/240 địa điểm
--    - Gắn thêm category phụ (is_primary = false) cho các địa điểm giao thoa (N-N)
-- ----------------------------------------------------------------------------
INSERT INTO public.categories (name, slug, description, icon, sort_order, is_active)
VALUES
    ('Di tích Lịch sử & Cung đình',   'historical-heritage',  'Hoàng thành, thành cổ, dinh thự, lăng tẩm và di tích lịch sử cách mạng',          'shield-outline',     1, true),
    ('Tâm linh & Tín ngưỡng',         'religious-spiritual',  'Chùa chiền, đền đài, đình làng, miếu, nhà thờ và công trình tín ngưỡng',        'sparkles-outline',   2, true),
    ('Bảo tàng & Triển lãm',          'museums-exhibitions',  'Bảo tàng lịch sử, nghệ thuật, dân tộc học và nhà trưng bày chuyên đề',          'library-outline',    3, true),
    ('Kiến trúc & Biểu tượng Đô thị', 'iconic-architecture',  'Cầu biểu tượng, bưu điện, hải đăng, tượng đài và công trình kiến trúc nổi bật', 'business-outline',   4, true),
    ('Thiên nhiên & Danh thắng',      'nature-scenery',       'Biển, đảo, vịnh, núi, đèo, hang động, hồ và khu bảo tồn thiên nhiên',           'leaf-outline',       5, true),
    ('Làng nghề, Chợ & Phố cổ',       'markets-culture',      'Chợ truyền thống, làng nghề thủ công, buôn làng bản địa và phố cổ',             'storefront-outline', 6, true),
    ('Giải trí & Thể thao',           'leisure-sports',       'Công viên chủ đề, khu du lịch giải trí, sân vận động và khu nghỉ dưỡng',        'football-outline',   7, true)
ON CONFLICT (slug) DO NOTHING;

-- Bản dịch đa ngôn ngữ (vi / en / ja) cho 7 danh mục
INSERT INTO public.category_translations (category_id, language_code, name, description)
SELECT c.id, v.lang, v.t_name, v.t_desc
FROM public.categories c
JOIN (VALUES
    ('historical-heritage', 'vi', 'Di tích Lịch sử & Cung đình',   'Hoàng thành, thành cổ, dinh thự, lăng tẩm và di tích lịch sử cách mạng'),
    ('historical-heritage', 'en', 'Historical & Royal Heritage',   'Imperial citadels, ancient fortresses, palaces, royal tombs, and historical relics'),
    ('historical-heritage', 'ja', '歴史遺跡・王宮',                 '王宮、古城、歴史的邸宅、陵墓、歴史遺産'),

    ('religious-spiritual', 'vi', 'Tâm linh & Tín ngưỡng',         'Chùa chiền, đền đài, đình làng, miếu, nhà thờ và công trình tín ngưỡng'),
    ('religious-spiritual', 'en', 'Temples & Spiritual Sites',     'Pagodas, temples, communal houses, cathedrals, and sacred sanctuaries'),
    ('religious-spiritual', 'ja', '寺院・宗教建築',                 '寺院、神社、廟、大聖堂、信仰の聖地'),

    ('museums-exhibitions', 'vi', 'Bảo tàng & Triển lãm',          'Bảo tàng lịch sử, nghệ thuật, dân tộc học và nhà trưng bày chuyên đề'),
    ('museums-exhibitions', 'en', 'Museums & Exhibitions',         'Historical, fine arts, ethnology museums, and cultural exhibition halls'),
    ('museums-exhibitions', 'ja', '博物館・展示館',                 '歴史・美術・民族学博物館および展示施設'),

    ('iconic-architecture', 'vi', 'Kiến trúc & Biểu tượng Đô thị', 'Cầu biểu tượng, bưu điện, hải đăng, tượng đài và công trình kiến trúc nổi bật'),
    ('iconic-architecture', 'en', 'Iconic Architecture & Bridges', 'Signature bridges, historic post offices, lighthouses, monuments, and urban landmarks'),
    ('iconic-architecture', 'ja', '象徴的建築・橋',                 '象徴的な橋、歴史的郵便局、灯台、記念碑、建築名所'),

    ('nature-scenery',      'vi', 'Thiên nhiên & Danh thắng',      'Biển, đảo, vịnh, núi, đèo, hang động, hồ và khu bảo tồn thiên nhiên'),
    ('nature-scenery',      'en', 'Nature & Scenic Wonders',       'Beaches, islands, bays, mountains, passes, caves, lakes, and natural reserves'),
    ('nature-scenery',      'ja', '自然・景勝地',                   'ビーチ、島、湾、山々、峠、洞窟、湖、自然保護区'),

    ('markets-culture',     'vi', 'Làng nghề, Chợ & Phố cổ',       'Chợ truyền thống, làng nghề thủ công, buôn làng bản địa và phố cổ'),
    ('markets-culture',     'en', 'Markets, Craft Villages & Old Towns', 'Traditional markets, handicraft villages, ethnic villages, and ancient quarters'),
    ('markets-culture',     'ja', '市場・伝統工芸・旧市街',          '伝統市場、工芸村、少数民族の村、旧市街'),

    ('leisure-sports',      'vi', 'Giải trí & Thể thao',           'Công viên chủ đề, khu du lịch giải trí, sân vận động và khu nghỉ dưỡng'),
    ('leisure-sports',      'en', 'Leisure, Parks & Stadiums',     'Theme parks, cultural resorts, stadiums, and recreational complexes'),
    ('leisure-sports',      'ja', 'レジャー・スポーツ',             'テーマパーク、リゾート、スタジアム、娯楽施設')
) AS v(slug, lang, t_name, t_desc)
    ON c.slug = v.slug
ON CONFLICT (category_id, language_code) DO NOTHING;

-- Backfill 1: Gắn category CHÍNH (is_primary = true) cho 100% (240/240) địa điểm
WITH primary_mapping AS (
    SELECT
        h.id AS place_id,
        CASE
            WHEN lower(h.name) ~ '(bảo tàng|nhà trưng bày|triển lãm|phòng trưng bày)' THEN 'museums-exhibitions'
            WHEN lower(h.name) ~ '(chùa|đền|đình|miếu|nhà thờ|thánh thất|thiền viện|văn miếu|phủ tây hồ|quán thánh|thánh địa|tháp bà|tháp chàm|tháp đôi|tượng phật|tượng chúa|nghĩa trang)' THEN 'religious-spiritual'
            WHEN lower(h.name) ~ '(sân vận động|công viên châu á|asia park|đầm sen|suối tiên|đại nam|resort|intercontinental|cà phê|sân golf|khu du lịch|vinwonders|sun world)' THEN 'leisure-sports'
            WHEN lower(h.name) ~ '(chợ |làng |buôn |phố cổ|phố tây|phố đi bộ|bản cát cát|bản tả van|bản lác)' THEN 'markets-culture'
            WHEN lower(h.name) ~ '(cầu |bưu điện|hải đăng|tượng |nhà hát|biệt thự|crazy house|nhà ga|ga đà lạt|con đường gốm sứ|cung văn hóa|nhà quốc hội|tòa nhà|landmark|bitexco)' THEN 'iconic-architecture'
            WHEN lower(h.name) ~ '(hoàng thành|kinh thành|thành cổ|thành nhà hồ|thành điện hải|cố đô|lăng |dinh |bạch dinh|địa đạo|nhà tù|bến nhà rồng|căn cứ|chiến khu|di tích|cột cờ|khu di tích|đồi a1|hầm đờ cát|sân bay tà cơn|hiền lương|vĩ tuyến|nhà sàn|khu tưởng niệm)' THEN 'historical-heritage'
            WHEN lower(h.name) ~ '(biển|đảo|vịnh|núi|đèo|đỉnh|hang |động |hồ |thác |suối |rừng|vườn quốc gia|đồi cát|ghềnh|mũi |bán đảo|eo gió|kỳ co|tràng an|tam cốc|ngũ hành sơn|cù lao|côn đảo|phú quốc|cát bà|sông |đầm |khu bảo tồn)' THEN 'nature-scenery'
            WHEN h.category = 'Danh lam thắng cảnh' THEN 'nature-scenery'
            WHEN h.category = 'Di tích lịch sử' THEN 'historical-heritage'
            WHEN h.category = 'Văn hóa & Đời sống' THEN 'markets-culture'
            ELSE 'iconic-architecture'
        END AS target_slug
    FROM public.heritage_info h
)
INSERT INTO public.place_categories (place_id, category_id, is_primary)
SELECT pm.place_id, c.id, true
FROM primary_mapping pm
JOIN public.categories c ON c.slug = pm.target_slug
ON CONFLICT (place_id, category_id) DO NOTHING;

-- Backfill 2: Gắn thêm category PHỤ (is_primary = false) cho các địa điểm giao thoa (N-N)
WITH secondary_mapping AS (
    -- Các điểm tâm linh nằm trong danh thắng thiên nhiên (Chùa Hương, Sơn Trà & Chùa Linh Ứng, Chùa Bích Động...)
    SELECT h.id AS place_id, 'nature-scenery' AS target_slug
    FROM public.heritage_info h
    WHERE lower(h.name) ~ '(bán đảo sơn trà|chùa hương|bích động|yên tử|núi bà đen|bái đính)'
    UNION ALL
    -- Các điểm danh thắng có quần thể chùa / tâm linh (Ngũ Hành Sơn, Tràng An, Bà Nà...)
    SELECT h.id AS place_id, 'religious-spiritual' AS target_slug
    FROM public.heritage_info h
    WHERE lower(h.name) ~ '(ngũ hành sơn|tràng an|chùa cầu)'
    UNION ALL
    -- Các công trình tâm linh / lịch sử mang giá trị kiến trúc biểu tượng (Chùa Cầu, Văn Miếu, Nhà thờ Đức Bà, Nhà thờ Con Gà, Đại Nội Huế)
    SELECT h.id AS place_id, 'iconic-architecture' AS target_slug
    FROM public.heritage_info h
    WHERE lower(h.name) ~ '(chùa cầu|văn miếu|nhà thờ đức bà|nhà thờ chính tòa|đại nội huế|tháp bà|thánh địa mỹ sơn)'
    UNION ALL
    -- Các công trình kiến trúc / cầu có giá trị di tích lịch sử (Cầu Long Biên, Biệt thự Cầu Đá Bảo Đại, Bưu điện Trung tâm Sài Gòn)
    SELECT h.id AS place_id, 'historical-heritage' AS target_slug
    FROM public.heritage_info h
    WHERE lower(h.name) ~ '(cầu long biên|biệt thự cầu đá|bưu điện trung tâm|đền ngọc sơn|đền quán thánh|đền đô|đền hai bà trưng|văn miếu)'
)
INSERT INTO public.place_categories (place_id, category_id, is_primary)
SELECT sm.place_id, c.id, false
FROM secondary_mapping sm
JOIN public.categories c ON c.slug = sm.target_slug
ON CONFLICT (place_id, category_id) DO NOTHING;

COMMIT;
