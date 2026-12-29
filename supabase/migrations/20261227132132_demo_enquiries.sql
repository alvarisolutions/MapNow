-- Optional business-contact register. No API role can read rows or choose a recipient.
create table private.demo_enquiries (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 60 and name !~ '[[:cntrl:]]'),
  organisation text not null check (length(organisation) between 1 and 110 and organisation !~ '[[:cntrl:]]'),
  email text not null check (length(email) between 5 and 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$'),
  topic text not null check (topic in ('workflow','brief','revision','report','coverage')),
  created_at timestamptz not null default now(),
  contacted_at timestamptz
);
create index demo_enquiries_mail_idx on private.demo_enquiries(email,topic,created_at desc);
create index demo_enquiries_pending_idx on private.demo_enquiries(created_at) where contacted_at is null;
create table private.demo_attempts (
  id bigint generated always as identity primary key,
  origin_hash text not null check (origin_hash ~ '^[a-f0-9]{64}$'),
  requested_at timestamptz not null default now()
);
create index demo_attempts_time_idx on private.demo_attempts(requested_at);
create index demo_attempts_origin_idx on private.demo_attempts(origin_hash,requested_at);
alter table private.demo_enquiries enable row level security;
alter table private.demo_attempts enable row level security;
revoke all on private.demo_enquiries,private.demo_attempts from public,anon,authenticated;

create function ingress.request_demo(payload jsonb) returns text
language plpgsql security definer set search_path='' as $$
declare
  addr text := lower(trim(payload->>'email'));
  source_hash text := payload->>'origin_hash';
  subject text := payload->>'topic';
begin
  perform private.require_gateway('enquiries');
  if octet_length(payload::text)>3072 then raise insufficient_privilege; end if;
  -- Keep the deduplication and quota decisions in one short transaction.
  perform pg_advisory_xact_lock(571293184007);
  delete from private.demo_attempts where requested_at<now()-interval '1 hour';
  if (select count(*) from private.demo_attempts where origin_hash=source_hash
      and requested_at>=now()-interval '10 minutes')>=5
    or (select count(*) from private.demo_attempts)>=120 then return 'limited'; end if;
  insert into private.demo_attempts(origin_hash) values(source_hash);
  if not exists(select 1 from private.demo_enquiries where email=addr and topic=subject
    and created_at>now()-interval '15 minutes') then
    insert into private.demo_enquiries(name,organisation,email,topic)
      values(trim(payload->>'name'),trim(payload->>'organisation'),addr,subject);
  end if;
  return 'received';
end $$;
revoke all on function ingress.request_demo(jsonb) from public,anon,authenticated;
grant execute on function ingress.request_demo(jsonb) to anon;
create function api.mapnow_request_demo(payload jsonb) returns text
language sql security invoker set search_path='' as $$ select ingress.request_demo(payload) $$;
revoke all on function api.mapnow_request_demo(jsonb) from public,anon,authenticated;
grant execute on function api.mapnow_request_demo(jsonb) to anon;
