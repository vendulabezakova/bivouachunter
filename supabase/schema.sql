-- Tabulka uložených míst pro BivouacHunter.
-- Odpovídá tabulce, která už v Supabase je. Pro nový projekt: SQL Editor → New query → vlož → Run.

create table if not exists public.saved_places (
    id          bigint generated always as identity primary key,
    user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
    lat         double precision not null check (lat between -90 and 90),
    lng         double precision not null check (lng between -180 and 180),
    note        text check (char_length(note) <= 1000),
    created_at  timestamptz not null default now()
);

create index if not exists saved_places_user_id_idx on public.saved_places (user_id);

-- Row Level Security: každý vidí, přidává, upravuje a maže jen svoje místa.
alter table public.saved_places enable row level security;

create policy "own places" on public.saved_places for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Přístup přes Data API jen pro přihlášené (nepřihlášení nemají k tabulce přístup vůbec).
revoke all on public.saved_places from anon;
grant select, insert, update, delete on public.saved_places to authenticated;
