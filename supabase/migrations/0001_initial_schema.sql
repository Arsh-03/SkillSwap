-- SkillSwap Street Initial Schema Migration
-- Matches docs/API_CONTRACT.md

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. shops
CREATE TABLE IF NOT EXISTS public.shops (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    slug text NOT NULL UNIQUE,
    name text NOT NULL,
    category text NOT NULL,
    owner_name text NOT NULL,
    whatsapp_number text NOT NULL,
    upi_id text NOT NULL,
    language text NOT NULL DEFAULT 'kn',
    location_area text NOT NULL,
    distance_km double precision NOT NULL DEFAULT 0.5,
    timings text NOT NULL DEFAULT '8:00 AM - 9:00 PM',
    voice_transcript text NOT NULL DEFAULT '',
    status text NOT NULL DEFAULT 'scaffolded',
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_shops_slug ON public.shops (slug);
CREATE INDEX IF NOT EXISTS idx_shops_status ON public.shops (status);
CREATE INDEX IF NOT EXISTS idx_shops_category ON public.shops (category);

-- 2. menu_items
CREATE TABLE IF NOT EXISTS public.menu_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
    name text NOT NULL,
    local_name text NOT NULL DEFAULT '',
    price_inr integer NOT NULL CHECK (price_inr >= 0),
    category text NOT NULL DEFAULT 'General',
    in_stock boolean NOT NULL DEFAULT true,
    is_popular boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_menu_items_shop_id ON public.menu_items (shop_id);
CREATE INDEX IF NOT EXISTS idx_menu_items_in_stock ON public.menu_items (in_stock);

-- 3. sprints
CREATE TABLE IF NOT EXISTS public.sprints (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
    team_name text,
    student_1_name text,
    student_1_github text,
    student_2_name text,
    student_2_github text,
    tasks_json jsonb NOT NULL DEFAULT '[]'::jsonb,
    status text NOT NULL DEFAULT 'open',
    badge_hash text,
    claimed_at timestamptz,
    completed_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sprints_shop_id ON public.sprints (shop_id);
CREATE INDEX IF NOT EXISTS idx_sprints_status ON public.sprints (status);

-- 4. orders
CREATE TABLE IF NOT EXISTS public.orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
    customer_name text NOT NULL,
    customer_phone text NOT NULL,
    items_json jsonb NOT NULL DEFAULT '[]'::jsonb,
    total_inr integer NOT NULL CHECK (total_inr >= 0),
    payment_method text NOT NULL DEFAULT 'upi',
    status text NOT NULL DEFAULT 'pending',
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_orders_shop_id ON public.orders (shop_id);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders (created_at DESC);

-- Row-Level Security (RLS)
ALTER TABLE public.shops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sprints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

-- Shops policies (public read for storefronts; authenticated or MVP anon write)
CREATE POLICY "shops_select_public"
    ON public.shops FOR SELECT
    TO anon, authenticated
    USING (true);

CREATE POLICY "shops_insert_mvp"
    ON public.shops FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

CREATE POLICY "shops_update_authenticated"
    ON public.shops FOR UPDATE
    TO authenticated
    USING ((select auth.uid()) IS NOT NULL)
    WITH CHECK ((select auth.uid()) IS NOT NULL);

CREATE POLICY "shops_delete_authenticated"
    ON public.shops FOR DELETE
    TO authenticated
    USING ((select auth.uid()) IS NOT NULL);

-- Menu items policies
CREATE POLICY "menu_items_select_public"
    ON public.menu_items FOR SELECT
    TO anon, authenticated
    USING (true);

CREATE POLICY "menu_items_insert_mvp"
    ON public.menu_items FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

CREATE POLICY "menu_items_update_mvp"
    ON public.menu_items FOR UPDATE
    TO anon, authenticated
    USING (true)
    WITH CHECK (true);

CREATE POLICY "menu_items_delete_authenticated"
    ON public.menu_items FOR DELETE
    TO authenticated
    USING ((select auth.uid()) IS NOT NULL);

-- Sprints policies
CREATE POLICY "sprints_select_public"
    ON public.sprints FOR SELECT
    TO anon, authenticated
    USING (true);

CREATE POLICY "sprints_insert_mvp"
    ON public.sprints FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

CREATE POLICY "sprints_update_mvp"
    ON public.sprints FOR UPDATE
    TO anon, authenticated
    USING (true)
    WITH CHECK (true);

CREATE POLICY "sprints_delete_authenticated"
    ON public.sprints FOR DELETE
    TO authenticated
    USING ((select auth.uid()) IS NOT NULL);

-- Orders policies
CREATE POLICY "orders_select_authenticated"
    ON public.orders FOR SELECT
    TO authenticated
    USING ((select auth.uid()) IS NOT NULL);

CREATE POLICY "orders_insert_public"
    ON public.orders FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

CREATE POLICY "orders_update_authenticated"
    ON public.orders FOR UPDATE
    TO authenticated
    USING ((select auth.uid()) IS NOT NULL)
    WITH CHECK ((select auth.uid()) IS NOT NULL);

CREATE POLICY "orders_delete_authenticated"
    ON public.orders FOR DELETE
    TO authenticated
    USING ((select auth.uid()) IS NOT NULL);
