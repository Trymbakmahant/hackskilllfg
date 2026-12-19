begin;

-- Links now store the recap video's slides as validated JSON. Older text links keep working.
alter table public.shared_recaps alter column body drop not null;
alter table public.shared_recaps
  add column deck jsonb check (deck is null or octet_length(deck::text) <= 20000),
  add constraint shared_recaps_has_content check (deck is not null or body is not null);
grant insert (deck) on public.shared_recaps to authenticated;

drop function public.read_shared_recap(uuid);
create function public.read_shared_recap(link_id uuid)
returns table (year integer, title text, body text, deck jsonb)
language sql stable security definer set search_path = ''
as $$
  select r.year, r.title, r.body, r.deck
  from public.shared_recaps as r where r.id = link_id;
$$;
revoke all on function public.read_shared_recap(uuid) from public;
grant execute on function public.read_shared_recap(uuid) to anon, authenticated;

commit;
