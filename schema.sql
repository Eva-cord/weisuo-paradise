-- ==========================================
-- 微縮樂園 (Weisuo Paradise) — Supabase 資料庫綱要 (SQL Schema)
-- 適用於 Supabase SQL Editor，可一鍵複製執行
-- ==========================================

-- 啟用必要的擴充套件 (如 UUID 生成器)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. 邀請碼資料表 (invite_codes)
CREATE TABLE IF NOT EXISTS public.invite_codes (
    code TEXT PRIMARY KEY,
    is_used BOOLEAN DEFAULT false,
    used_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 啟用邀請碼資料表安全策略 (Row Level Security - RLS)
ALTER TABLE public.invite_codes ENABLE ROW LEVEL SECURITY;

-- 任何人都可以讀取邀請碼（以便註冊時驗證）
CREATE POLICY "Allow public read on invite_codes" ON public.invite_codes
    FOR SELECT USING (true);

-- 僅允許經過身份驗證的用戶更新邀請碼狀態
CREATE POLICY "Allow auth users to update invite_codes" ON public.invite_codes
    FOR UPDATE USING (auth.role() = 'authenticated');


-- 2. 使用者個人資料表 (profiles)
CREATE TABLE IF NOT EXISTS public.profiles (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    nickname TEXT NOT NULL,
    age INTEGER,
    interest_tags TEXT[] DEFAULT '{}'::TEXT[], -- 興趣標籤陣列
    bio TEXT,
    avatar_color TEXT DEFAULT '#E8714A',
    avatar_hat TEXT DEFAULT 'leaf',
    gender TEXT DEFAULT '👤',
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 啟用個人資料表安全策略 (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- 任何人都可以讀取所有人的個人資料（以便在 3D 校園中顯示其他玩家）
CREATE POLICY "Allow public read on profiles" ON public.profiles
    FOR SELECT USING (true);

-- 用戶僅能新增/更新自己的個人資料
CREATE POLICY "Allow users to insert their own profile" ON public.profiles
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Allow users to update their own profile" ON public.profiles
    FOR UPDATE USING (auth.uid() = user_id);


-- 3. 聊天訊息資料表 (messages)
CREATE TABLE IF NOT EXISTS public.messages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    sender_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    receiver_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    text TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 啟用訊息資料表安全策略 (RLS)
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

-- 用戶僅能讀取與自己相關的訊息 (自己發送的或發送給自己的)
CREATE POLICY "Allow users to read their own messages" ON public.messages
    FOR SELECT USING (auth.uid() = sender_id OR auth.uid() = receiver_id);

-- 用戶僅能發送發件人為自己的訊息
CREATE POLICY "Allow users to insert their own messages" ON public.messages
    FOR INSERT WITH CHECK (auth.uid() = sender_id);


-- 4. 好友關係與角色卡交換表 (friendships)
CREATE TABLE IF NOT EXISTS public.friendships (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    requester_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    addressee_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    status TEXT DEFAULT 'pending'::text NOT NULL, -- 'pending' (申請中) | 'accepted' (已好友/已交換)
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT unique_friendship UNIQUE (requester_id, addressee_id)
);

-- 啟用好友關係表安全策略 (RLS)
ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;

-- 用戶僅能讀取與自己相關的好友關係
CREATE POLICY "Allow users to read their own friendships" ON public.friendships
    FOR SELECT USING (auth.uid() = requester_id OR auth.uid() = addressee_id);

-- 用戶僅能發起與自己相關的好友邀請
CREATE POLICY "Allow users to insert their own friendships" ON public.friendships
    FOR INSERT WITH CHECK (auth.uid() = requester_id);

-- 用戶僅能更新與自己相關的好友邀請狀態
CREATE POLICY "Allow users to update their own friendships" ON public.friendships
    FOR UPDATE USING (auth.uid() = requester_id OR auth.uid() = addressee_id);


-- ==========================================
-- 5. 即時連線（Realtime）設定
-- ==========================================
-- 允許上述資料表加入 Supabase Realtime 發布訂閱機制，以便即時同步聊天與好友狀態
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.friendships;
alter publication supabase_realtime add table public.profiles;
