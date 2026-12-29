-- A training invitation never confers access to business contacts. This separate
-- grant belongs only to a nominated Catalise enquiry manager, with an expiry.
create index execution_project_member_idx on private.executions(org_id,project_id,actor);
create index execution_scenario_idx on private.executions(scenario_id);
create table private.demo_managers (
  actor uuid primary key references private.pilot_access(actor),
  expires timestamptz not null,
  enabled boolean not null default true
);
alter table private.demo_managers enable row level security;
revoke all on private.demo_managers from public,anon,authenticated;

create function private.manage_inbox(op text, payload jsonb) returns jsonb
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
revoke all on function private.manage_inbox(text,jsonb) from public,anon,authenticated;
grant execute on function private.manage_inbox(text,jsonb) to authenticated;
create or replace function api.mapnow_pilot(op text,payload jsonb) returns jsonb
language sql security invoker set search_path='' as $$
  select case when op in ('directory','inbox','contacted','erase')
      then private.manage_inbox(op,payload)
      else private.pilot(op,payload) end
$$;

-- Keep access explicit on future migrations in the default schema as well.
-- Only the api schema is served by the MapNow hosted profile.
alter default privileges in schema public revoke all on tables from anon,authenticated;
alter default privileges in schema public revoke all on sequences from anon,authenticated;
alter default privileges in schema public revoke execute on functions from anon,authenticated;
