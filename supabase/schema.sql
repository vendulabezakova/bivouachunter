-- Tabulka uložených míst pro BivouacHunter.
-- Spusť jednou v Supabase: SQL Editor → New query → vlož → Run.

create table if not exists public.saved_places (
    id          bigint generated always as identity primary key,
    user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
    lat         double precision not null check (lat between -90 and 90),
    lng         double precision not null check (lng between -180 and 180),
    note        text check (char_length(note) <= 1000),
    created_at  timestamptz not null default now()
);

create index if not exists saved_places_user_id_idx on public.saved_places (user_id);

-- Row Level Security: každý vidí, přidává a maže jen svoje místa.
alter table public.saved_places enable row level security;

drop policy if exists "Vlastní místa: čtení" on public.saved_places;
create policy "Vlastní místa: čtení" on public.saved_places
    for select to authenticated
    using ((select auth.uid()) = user_id);

drop policy if exists "Vlastní místa: přidání" on public.saved_places;
create policy "Vlastní místa: přidání" on public.saved_places
    for insert to authenticated
    with check ((select auth.uid()) = user_id);

drop policy if exists "Vlastní místa: smazání" on public.saved_places;
create policy "Vlastní místa: smazání" on public.saved_places
    for delete to authenticated
    using ((select auth.uid()) = user_id);

-- Přístup přes Data API jen pro přihlášené (nepřihlášení nemají k tabulce přístup vůbec).
revoke all on public.saved_places from anon;
grant select, insert, update, delete on public.saved_places to authenticated;
