begin;

-- An immutable snapshot. Source records, account details and prompts are not published.
create table public.shared_recaps (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  year integer not null check (year between 1900 and 2100),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  body text not null check (char_length(btrim(body)) between 1 and 8000),
  created_at timestamptz not null default now()
);

create index shared_recaps_owner on public.shared_recaps (owner_id, created_at desc);
alter table public.shared_recaps enable row level security;
revoke all on public.shared_recaps from public, anon, authenticated;
grant select, delete, insert (year,title,body) on public.shared_recaps to authenticated;

create policy "List my shares" on public.shared_recaps for select
  to authenticated using (owner_id = (select auth.uid()));
create policy "Publish my recap" on public.shared_recaps for insert
  to authenticated with check (owner_id = (select auth.uid()));
create policy "Revoke my links" on public.shared_recaps for delete
  to authenticated using (owner_id = (select auth.uid()));

-- A link holder may retrieve one snapshot, never enumerate the table or read its owner.
create function public.read_shared_recap(link_id uuid)
returns table (year integer, title text, body text)
language sql stable security definer set search_path = ''
as $$
  select r.year, r.title, r.body
  from public.shared_recaps as r where r.id = link_id;
$$;
revoke all on function public.read_shared_recap(uuid) from public;
grant execute on function public.read_shared_recap(uuid) to anon, authenticated;

commit;
