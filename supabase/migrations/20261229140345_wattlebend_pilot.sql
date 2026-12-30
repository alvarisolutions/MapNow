-- Extend the two existing guarded functions. Retain the gateway, MFA,
-- ownership, expiry, append-only history and archive checks. No new grants.
-- A WB07 record carries 15 layers including all 118 lots. Allow 16 drafts
-- within a bounded record. Eight records still fit in the directory response.
alter table private.pilot_projects
  drop constraint pilot_projects_state_text_check,
  add constraint pilot_projects_state_text_check check (octet_length(state_text)<=480000);

create or replace function private.pilot(op text, payload jsonb) returns jsonb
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
       coalesce(doc->>'caseId','') not in ('MN00','WB07') or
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
    or (doc->>'caseId') is distinct from (snap.state_text::jsonb->>'caseId')
    or coalesce(doc->>'caseId','') not in ('MN00','WB07')
    or (doc->>'caseId'='WB07' and (doc->'layers') is distinct from (snap.state_text::jsonb->'layers'))
    or (doc->>'version')::int is distinct from snap.version+1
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

create or replace function private.manage_inbox(op text, payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor_id uuid := auth.uid();
  manager boolean;
  items jsonb;
  row_id uuid;
  done boolean;
  start_row integer;
begin
  -- Reuse the live session, gateway, MFA and organisation expiry checks.
  perform private.pilot('session','{}'::jsonb);
  manager := actor_id is not null and exists (
    select 1 from private.demo_managers d
    where d.actor=actor_id and d.enabled and d.expires>now()
  );
  if op='directory' then
    return jsonb_build_object(
      'projects',private.pilot('list','{}'::jsonb),
      'inbox',manager,
      'pending',case when manager then
        (select count(*) from private.demo_enquiries where contacted_at is null)
      else null end
    );
  end if;
  if not manager then raise insufficient_privilege; end if;
  -- A foreground alert must never include contact details or project state.
  if op='pending' then
    return (select jsonb_build_object('pending',count(*),
      'latest',coalesce(floor(extract(epoch from max(created_at))*1000),0))
      from private.demo_enquiries where contacted_at is null);
  end if;
  if op='inbox' then
    done := (payload->>'contacted')::boolean;
    start_row := (payload->>'offset')::int;
    if done is null or start_row is null or start_row<0 then raise insufficient_privilege; end if;
    select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc,q.id),'[]'::jsonb)
      into items from (
        select id,name,email,organisation,topic,created_at,contacted_at
        from private.demo_enquiries where (contacted_at is not null)=done
        order by created_at desc,id limit 25 offset start_row
      ) q;
    return jsonb_build_object(
      'rows',items,
      'total',(select count(*) from private.demo_enquiries where (contacted_at is not null)=done)
    );
  end if;
  row_id := (payload->>'id')::uuid;
  if op='contacted' and jsonb_typeof(payload->'contacted')='boolean' then
    update private.demo_enquiries
       set contacted_at=case when (payload->>'contacted')::boolean
                             then coalesce(contacted_at,now()) else null end
     where id=row_id;
  elsif op='erase' and payload->'confirm'='true'::jsonb then
    delete from private.demo_enquiries where id=row_id;
  else
    raise insufficient_privilege;
  end if;
  return jsonb_build_object('updated',found);
end $$;

create or replace function api.mapnow_pilot(op text,payload jsonb) returns jsonb
language sql security invoker set search_path='' as $$
  select case when op in ('directory','pending','inbox','contacted','erase')
      then private.manage_inbox(op,payload)
      else private.pilot(op,payload) end
$$;
