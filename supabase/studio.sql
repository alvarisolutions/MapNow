-- Private project data. No public table or object access.
create schema if not exists private;
create schema if not exists app;
create schema if not exists api;
revoke all on schema api, private, app from public;
grant usage on schema api, private, app to authenticated;
create table app.organisations(id uuid primary key default gen_random_uuid(), name text not null);
create table private.members(
 org_id uuid references app.organisations, actor uuid not null references auth.users,
 active boolean not null default true, expires timestamptz, test_operator boolean not null default false,
 primary key(org_id,actor)
);
create table app.projects(
 org_id uuid not null references app.organisations,id uuid primary key default gen_random_uuid(),
 kind text not null check(kind in ('synthetic','live')),name text not null,
 unique(org_id,id)
);
create table private.project_members(
 org_id uuid not null,project_id uuid not null,actor uuid not null,
 capability text not null check(capability in ('viewer','consultant','lead','reviewer')),
 expires timestamptz, primary key(org_id,project_id,actor),
 foreign key(org_id,project_id) references app.projects(org_id,id),
 foreign key(org_id,actor) references private.members(org_id,actor)
);
create index on private.project_members(actor,org_id);
create table app.source_versions(
 org_id uuid not null,project_id uuid not null,id uuid default gen_random_uuid(),
 object_key text not null unique,sha256 text not null check(length(sha256)=64),created_at timestamptz default now(),
 primary key(org_id,project_id,id),foreign key(org_id,project_id) references app.projects(org_id,id)
);
create table app.measurements(
 org_id uuid not null,project_id uuid not null,source_id uuid not null,
 id uuid primary key default gen_random_uuid(),metric text not null,status text not null,area_m2 numeric,
 foreign key(org_id,project_id,source_id) references app.source_versions(org_id,project_id,id),
 check ((status in ('withheld','not_requested') and area_m2 is null)
 or (status='verified_zero' and area_m2 is not null and area_m2=0)
 or (status='calculated' and area_m2 is not null and area_m2>0))
);
alter table app.projects enable row level security;
alter table app.source_versions enable row level security;
alter table app.measurements enable row level security;
alter table app.organisations enable row level security;
alter table private.members enable row level security;
alter table private.project_members enable row level security;
create function private.allowed(org uuid,project uuid,write_access boolean) returns boolean
 language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(
 select from private.members m join private.project_members pm using(org_id,actor)
 where m.org_id=org and pm.project_id=project and m.actor=auth.uid() and m.active
 and coalesce(pm.expires>now(),true) and coalesce(m.expires>now(),true)
 and (not write_access or pm.capability in ('lead','consultant')))
$$;
revoke all on function private.allowed(uuid,uuid,boolean) from public;
grant execute on function private.allowed(uuid,uuid,boolean) to authenticated;
create policy permitted_project on app.projects for select to authenticated using (private.allowed(org_id,id,false));
grant select on app.projects to authenticated;
create table private.scenarios(id text primary key,case_id text not null,version int not null,actions text[] not null);
-- REGISTER_ACTIONS
create table private.executions(
 org_id uuid not null,project_id uuid not null,actor uuid not null,request_id uuid not null,
 id uuid primary key default gen_random_uuid(),scenario_id text not null references private.scenarios,
 status text not null default 'running',created_at timestamptz default now(),
 unique(actor,request_id),foreign key(org_id,project_id,actor) references private.project_members(org_id,project_id,actor)
);
create table private.steps(
 execution uuid references private.executions,idx int check(idx between 1 and 30),
 action text not null,state text not null default 'queued',lease uuid,expires timestamptz,
 result jsonb,passed boolean,evidence_id uuid,primary key(execution,idx)
);
alter table private.scenarios enable row level security;
alter table private.executions enable row level security;
alter table private.steps enable row level security;
create index on private.steps(state,expires);
create function private.studio(op text,payload jsonb) returns jsonb
 language plpgsql security definer set search_path='' as $$
<<studio>>
declare
 user_id uuid:=auth.uid();org uuid;project uuid;idx integer;sc private.scenarios;
 ex private.executions;step private.steps;scope jsonb;outcome text;
begin
 if user_id is null then raise insufficient_privilege; end if;
 if op='begin_scenario' then
  select * into strict sc from private.scenarios where id=payload->>'scenarioId'
   and case_id=payload->>'caseId' and version=(payload->>'version')::integer;
  select org_id into strict org from private.members where actor=user_id and active and test_operator and coalesce(expires>now(),true);
  perform pg_advisory_xact_lock(hashtext(payload->>'requestId'));
  select * into ex from private.executions where actor=user_id and request_id=(payload->>'requestId')::uuid;
  if not found then
   insert into app.projects(org_id,kind,name) values(org,'synthetic',sc.id) returning id into project;
   insert into private.project_members(org_id,project_id,actor,capability) values(org,project,user_id,'consultant');
   insert into private.executions(org_id,project_id,actor,request_id,scenario_id)
   values(org,project,user_id,(payload->>'requestId')::uuid,sc.id) returning * into ex;
  elsif ex.scenario_id<>sc.id then raise exception 'Conflicting request'; end if;
 else
  if payload->>'kind' is distinct from 'synthetic' then raise insufficient_privilege; end if;
  select * into strict ex from private.executions where actor=user_id and id=(payload->>'runId')::uuid
    and project_id=(payload->>'projectId')::uuid for update;
  select * into strict sc from private.scenarios where id=ex.scenario_id;
 end if;
 if not private.allowed(ex.org_id,ex.project_id,true) or not exists(
  select from app.projects p join private.members m using(org_id)
  where p.id=ex.project_id and p.kind='synthetic' and m.actor=user_id and m.test_operator
 ) then raise insufficient_privilege; end if;
 scope:=jsonb_build_object('kind','synthetic','projectId',ex.project_id,'runId',ex.id);
 if op='begin_scenario' then
   return scope||jsonb_build_object('scenarioId',sc.id,'caseId',sc.case_id,'version',sc.version);
 elsif op='finish_scenario' then
   if ex.status='running' then
    outcome:=case
     when payload->>'clientStatus' in ('error','cancelled','blocked') then payload->>'clientStatus'
     when payload->>'clientStatus'='passed' and
      (select count(*) from private.steps where execution=ex.id and state='observed' and passed and evidence_id is not null)=cardinality(sc.actions) then 'passed'
     else 'failed' end;
    update private.executions set status=outcome where id=ex.id returning * into ex;
   end if;
   return scope||jsonb_build_object('finalised',true,'status',ex.status);
 elsif op not in ('start_scenario_step','get_test_step') or op is null then raise insufficient_privilege; end if;
 idx:=(payload->>'stepIndex')::int;
 if idx is null or idx<1 or idx>cardinality(sc.actions) then raise exception 'Invalid step'; end if;
 if op='start_scenario_step' then
   if ex.status<>'running' or ex.created_at<now()-interval '24 hours' or
    (select count(*) from private.steps s where s.execution=ex.id and s.idx<studio.idx and s.passed and s.state='observed')<>idx-1
    then raise exception 'Step out of order'; end if;
   insert into private.steps(execution,idx,action) values(ex.id,idx,sc.actions[idx]) on conflict do nothing;
 end if;
 select * into strict step from private.steps s where s.execution=ex.id and s.idx=studio.idx;
 return scope||jsonb_build_object('stepIndex',idx,'action',step.action,'state',step.state,'observed',step.result,'evidenceId',step.evidence_id);
end $$;
revoke all on function private.studio(text,jsonb) from public;
grant execute on function private.studio(text,jsonb) to authenticated;
do $functions$
declare n text;
begin
 foreach n in array array['begin_scenario','start_scenario_step','get_test_step','finish_scenario'] loop
  execute format('create function api.%I(payload jsonb) returns jsonb language sql security invoker set search_path='''' as %L',n,format('select private.studio(%L,payload)',n));
  execute format('revoke all on function api.%I(jsonb) from public',n);
  execute format('grant execute on function api.%I(jsonb) to authenticated',n);
 end loop;
end $functions$;
