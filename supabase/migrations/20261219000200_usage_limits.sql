begin;

-- Per-user counters in one-minute buckets. Clients cannot read or edit them directly.
create table public.usage_counters (
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null check (action in ('analyze', 'calendar', 'publish')),
  bucket timestamptz not null,
  hits integer not null default 0,
  primary key (user_id, action, bucket)
);
alter table public.usage_counters enable row level security;
revoke all on public.usage_counters from public, anon, authenticated;

-- Limits live here, not in the request, so callers cannot raise their own quota.
create function public.consume_quota(kind text)
returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  per_minute integer;
  per_day integer;
  last_minute integer;
  last_day integer;
begin
  if uid is null then return false; end if;
  case kind
    when 'analyze' then per_minute := 6; per_day := 120;
    when 'calendar' then per_minute := 20; per_day := 400;
    when 'publish' then per_minute := 3; per_day := 20;
    else return false;
  end case;
  perform pg_advisory_xact_lock(hashtextextended(uid::text || ':' || kind, 0));
  select
    coalesce(sum(hits) filter (where bucket >= date_trunc('minute', now())), 0),
    coalesce(sum(hits), 0)
  into last_minute, last_day
  from public.usage_counters
  where user_id = uid and action = kind and bucket > now() - interval '1 day';
  if last_minute >= per_minute or last_day >= per_day then return false; end if;
  insert into public.usage_counters (user_id, action, bucket, hits)
  values (uid, kind, date_trunc('minute', now()), 1)
  on conflict (user_id, action, bucket) do update set hits = public.usage_counters.hits + 1;
  delete from public.usage_counters
  where user_id = uid and action = kind and bucket < now() - interval '2 days';
  return true;
end;
$$;
revoke all on function public.consume_quota(text) from public;
grant execute on function public.consume_quota(text) to authenticated;

-- At most 50 live links per author. A trigger avoids a self-referencing RLS policy.
create function public.enforce_link_cap()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.owner_id::text || ':links', 0));
  if (select count(*) from public.shared_recaps where owner_id = new.owner_id) >= 50 then
    raise exception 'link limit reached' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function public.enforce_link_cap() from public;
create trigger shared_recaps_link_cap before insert on public.shared_recaps
  for each row execute function public.enforce_link_cap();

commit;
