-- Invited synthetic exercises only. Existing Studio operators are not pilot members.
-- No API role owns a launch table. Only invoker wrappers live in the exposed schemas.
create schema if not exists ingress;
revoke all on schema ingress from public;
grant usage on schema ingress to anon, authenticated;
grant usage on schema api to anon;

create table private.launch_keys (
  purpose text primary key check (purpose in ('pilot', 'enquiries')),
  digest bytea not null check (octet_length(digest) = 32),
  active boolean not null default false
);
alter table private.launch_keys enable row level security;
revoke all on private.launch_keys from public, anon, authenticated;

-- The server supplies a separate random, high-entropy value for each channel.
-- Only its digest is provisioned in the database. An absent key disables that channel.
create function private.require_gateway(channel text) returns void
language plpgsql stable security invoker set search_path = '' as $$
declare
  secret text := nullif(current_setting('request.headers',true),'')::jsonb ->> 'x-mapnow-gate';
begin
  if length(secret) is distinct from 64 or not exists (
    select 1 from private.launch_keys where purpose=channel and active
      and digest=sha256(convert_to(secret,'UTF8'))
  ) then raise insufficient_privilege; end if;
end $$;
revoke all on function private.require_gateway(text) from public, anon, authenticated;

create index members_actor_idx on private.members(actor);
create index memberships_by_actor on private.project_members(org_id,actor);
create index measurements_by_source on app.measurements(org_id,project_id,source_id);
create table private.pilot_access (
  actor uuid primary key,
  org_id uuid not null,
  expires timestamptz not null,
  foreign key (org_id,actor) references private.members(org_id,actor)
);
create index pilot_access_org_idx on private.pilot_access(org_id,actor);

-- Preserve the serialised project byte order for the existing renderer.
-- Archives are synthetic-only and bounded for the pilot function response limit.
create table private.pilot_projects (
  project_id uuid primary key,
  org_id uuid not null,
  actor uuid not null,
  version integer not null check (version>0),
  state_text text not null check (octet_length(state_text)<=384000),
  updated_at timestamptz not null default now(),
  foreign key (org_id,project_id,actor) references private.project_members(org_id,project_id,actor)
);
create index pilot_projects_owner_idx on private.pilot_projects(actor,org_id,updated_at desc);
create index pilot_projects_members_idx on private.pilot_projects(org_id,project_id,actor);
create table private.pilot_archives (
  run_id uuid primary key,
  project_id uuid not null references private.pilot_projects,
  content bytea not null check (octet_length(content) between 1 and 4200000),
  created_at timestamptz not null default now()
);
create index pilot_archives_project_idx on private.pilot_archives(project_id,created_at);
alter table private.pilot_access enable row level security;
alter table private.pilot_projects enable row level security;
alter table private.pilot_archives enable row level security;
revoke all on private.pilot_access,private.pilot_projects,private.pilot_archives
  from public,anon,authenticated;

create function private.pilot(op text, payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  claims jsonb := auth.jwt();
  tenant uuid;
  expiry timestamptz;
  pid uuid := (payload->>'project')::uuid;
  rid uuid := (payload->>'run')::uuid;
  doc jsonb;
  snap private.pilot_projects;
  old_runs jsonb;
  bundle bytea;
  run_data jsonb;
  response jsonb;
begin
  perform private.require_gateway('pilot');
  if caller is null or (claims->>'aal') is distinct from 'aal2'
     or coalesce((claims->>'is_anonymous')::boolean,false)
     or not exists (select 1 from auth.sessions s where s.user_id=caller
       and s.id=(claims->>'session_id')::uuid)
    then raise insufficient_privilege; end if;
  select a.org_id, least(a.expires,m.expires) into tenant,expiry
    from private.pilot_access a
    join private.members m on (m.org_id,m.actor)=(a.org_id,a.actor)
    where a.actor=caller and m.active and a.expires>now()
      and (m.expires is null or m.expires>now());
  if tenant is null then raise insufficient_privilege; end if;
  if op='session' then
    return jsonb_build_object('active',true,'expires',expiry);
  end if;
  if op='list' then
    select coalesce(jsonb_agg(h.state_text order by h.updated_at desc),'[]'::jsonb)
      into response from private.pilot_projects h
      join app.projects p on (p.org_id,p.id)=(h.org_id,h.project_id)
      where h.actor=caller and h.org_id=tenant and p.kind='synthetic'
        and private.allowed(tenant,h.project_id,false);
    return response;
  end if;
  if op='create' then
    perform pg_advisory_xact_lock(hashtextextended(caller::text, 42));
    if (select count(*) from private.pilot_projects where actor=caller)>=8
      then raise exception 'Pilot project limit'; end if;
    doc := (payload->>'state')::jsonb;
    if pid is null or (doc->>'id') is distinct from pid::text or
       (doc->>'studio') is distinct from 'false' or
       (doc->>'version') is distinct from '1' or
       (doc->>'caseId') is distinct from 'MN00' or
       (doc->'runs') is distinct from '[]'::jsonb then raise insufficient_privilege; end if;
    insert into app.projects(org_id,id,kind,name) values(tenant,pid,'synthetic',doc->>'name');
    insert into private.project_members(org_id,project_id,actor,capability,expires)
      values(tenant,pid,caller,'consultant',expiry);
    insert into private.pilot_projects(project_id,org_id,actor,version,state_text)
      values(pid,tenant,caller,1,payload->>'state');
    return '{"saved":true}'::jsonb;
  end if;
  if op='save' then
    select * into snap from private.pilot_projects
      where project_id=pid and org_id=tenant and actor=caller for update;
  else
    select * into snap from private.pilot_projects
      where project_id=pid and org_id=tenant and actor=caller;
  end if;
  if snap.project_id is null or not private.allowed(tenant,pid,op='save')
    or not exists (select 1 from app.projects p where p.id=pid and p.org_id=tenant and p.kind='synthetic')
    then raise insufficient_privilege; end if;
  if op='open' then return to_jsonb(snap.state_text); end if;
  if op='archive' then
    select content into bundle from private.pilot_archives where project_id=pid and run_id=rid;
    if bundle is null then raise insufficient_privilege; end if;
    return to_jsonb(encode(bundle,'base64'));
  end if;
  if op='analyse' then
    if octet_length(payload::text)>196608 or (payload->>'srid') is distinct from '7850'
      then raise insufficient_privilege; end if;
    return geo.analysis(payload->'features',7850,coalesce((payload->>'complete')::boolean,false));
  end if;
  if op is distinct from 'save' then raise insufficient_privilege; end if;
  if snap.version is distinct from (payload->>'version')::int
    then raise exception 'Project changed' using errcode='40001'; end if;
  doc := (payload->>'state')::jsonb;
  if (doc->>'id') is distinct from pid::text or (doc->>'studio') is distinct from 'false'
    or (doc->>'caseId') is distinct from 'MN00' or (doc->>'version')::int is distinct from snap.version+1
    or (doc->'layers') is distinct from (snap.state_text::jsonb->'layers')
       and ((doc->'layers')-'survey_extent_s2'-'vegetation_s2') is distinct from
           ((snap.state_text::jsonb->'layers')-'survey_extent_s2'-'vegetation_s2')
    then raise insufficient_privilege; end if;
  old_runs := snap.state_text::jsonb->'runs';
  if rid is not null then
    if jsonb_array_length(old_runs)>=16 then raise exception 'Pilot draft limit'; end if;
    run_data := doc->'runs'->-1;
    if (run_data->>'id') is distinct from rid::text or
      ((doc->'runs')-(-1)) is distinct from old_runs then raise insufficient_privilege; end if;
    bundle := decode(payload->>'archive','base64');
    if bundle is null or not exists (
      select from jsonb_each_text(run_data->'manifest') x
        where right(x.key,4)='.zip' and x.value=encode(sha256(bundle),'hex')
    ) then raise exception 'Draft archive mismatch'; end if;
    insert into private.pilot_archives(run_id,project_id,content) values(rid,pid,bundle);
  elsif (doc->'runs') is distinct from old_runs then raise insufficient_privilege;
  end if;
  update private.pilot_projects set state_text=payload->>'state',version=snap.version+1,updated_at=now()
    where project_id=pid and actor=caller;
  return '{"saved":true}'::jsonb;
end $$;
revoke all on function private.pilot(text,jsonb) from public, anon, authenticated;
grant execute on function private.pilot(text,jsonb) to authenticated;

create function api.mapnow_pilot(op text,payload jsonb) returns jsonb
language sql security invoker set search_path='' as $$ select private.pilot(op,payload) $$;
revoke all on function api.mapnow_pilot(text,jsonb) from public,anon,authenticated;
grant execute on function api.mapnow_pilot(text,jsonb) to authenticated;
