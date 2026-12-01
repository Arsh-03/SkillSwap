-- SkillSwap Street v2 Migration: Social Swipe Feed, Concurrent Chats & AI Micro-Contracts
-- Matches docs/API_CONTRACT.md (v2)

-- 1. Extend shops table with GPS, requirements.md, brochure/photo, and expanding radius metadata
ALTER TABLE public.shops
    ADD COLUMN IF NOT EXISTS latitude double precision NOT NULL DEFAULT 15.8147,
    ADD COLUMN IF NOT EXISTS longitude double precision NOT NULL DEFAULT 74.4875,
    ADD COLUMN IF NOT EXISTS requirements_md text NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS brochure_name text,
    ADD COLUMN IF NOT EXISTS photo_url text,
    ADD COLUMN IF NOT EXISTS radius_km_stage integer NOT NULL DEFAULT 2,
    ADD COLUMN IF NOT EXISTS posted_hours_ago integer NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_shops_radius_stage ON public.shops (radius_km_stage);

-- 2. swipe_actions
CREATE TABLE IF NOT EXISTS public.swipe_actions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
    student_github text NOT NULL,
    action text NOT NULL CHECK (action IN ('right', 'left', 'down')),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_swipe_actions_shop_id ON public.swipe_actions (shop_id);
CREATE INDEX IF NOT EXISTS idx_swipe_actions_student_github ON public.swipe_actions (student_github);
CREATE INDEX IF NOT EXISTS idx_swipe_actions_created_at ON public.swipe_actions (created_at DESC);

-- 3. chat_threads
CREATE TABLE IF NOT EXISTS public.chat_threads (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
    student_name text NOT NULL,
    student_github text NOT NULL,
    student_college text NOT NULL DEFAULT 'KLS Gogte Institute of Technology, Belagavi',
    student_distance_km double precision NOT NULL DEFAULT 0.5,
    student_shipped_count integer NOT NULL DEFAULT 0,
    status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'awarded', 'closed')),
    contract_status text NOT NULL DEFAULT 'none' CHECK (contract_status IN ('none', 'gathering_info', 'drafted', 'signed')),
    contract_md text,
    agreed_price_inr integer,
    agreed_deadline text,
    vendor_signed boolean NOT NULL DEFAULT false,
    student_signed boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chat_threads_shop_id ON public.chat_threads (shop_id);
CREATE INDEX IF NOT EXISTS idx_chat_threads_student_github ON public.chat_threads (student_github);
CREATE INDEX IF NOT EXISTS idx_chat_threads_status ON public.chat_threads (status);

-- 4. chat_messages
CREATE TABLE IF NOT EXISTS public.chat_messages (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    chat_id uuid NOT NULL REFERENCES public.chat_threads(id) ON DELETE CASCADE,
    sender_role text NOT NULL CHECK (sender_role IN ('vendor', 'student', 'ai_cofounder')),
    content text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_chat_id ON public.chat_messages (chat_id);
CREATE INDEX IF NOT EXISTS idx_chat_messages_created_at ON public.chat_messages (created_at ASC);

-- Row-Level Security (RLS)
ALTER TABLE public.swipe_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

-- swipe_actions policies
CREATE POLICY "swipe_actions_select_public"
    ON public.swipe_actions FOR SELECT
    TO anon, authenticated
    USING (true);

CREATE POLICY "swipe_actions_insert_mvp"
    ON public.swipe_actions FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

CREATE POLICY "swipe_actions_delete_mvp"
    ON public.swipe_actions FOR DELETE
    TO anon, authenticated
    USING (true);

-- chat_threads policies
CREATE POLICY "chat_threads_select_public"
    ON public.chat_threads FOR SELECT
    TO anon, authenticated
    USING (true);

CREATE POLICY "chat_threads_insert_mvp"
    ON public.chat_threads FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

CREATE POLICY "chat_threads_update_mvp"
    ON public.chat_threads FOR UPDATE
    TO anon, authenticated
    USING (true)
    WITH CHECK (true);

CREATE POLICY "chat_threads_delete_authenticated"
    ON public.chat_threads FOR DELETE
    TO authenticated
    USING ((select auth.uid()) IS NOT NULL);

-- chat_messages policies
CREATE POLICY "chat_messages_select_public"
    ON public.chat_messages FOR SELECT
    TO anon, authenticated
    USING (true);

CREATE POLICY "chat_messages_insert_mvp"
    ON public.chat_messages FOR INSERT
    TO anon, authenticated
    WITH CHECK (true);

CREATE POLICY "chat_messages_delete_authenticated"
    ON public.chat_messages FOR DELETE
    TO authenticated
    USING ((select auth.uid()) IS NOT NULL);
