-- Run only in the authorised MapNow SQL editor. This file cannot grant access unchanged.
-- Set actor_id to the approved Auth UUID and until_at to an explicit timestamp with time zone.
-- Set exactly one of tenant (an existing organisation UUID) or new_org (a new training name).
-- Keep the filled values in a private admin session. Never commit a filled copy.
do $grant_member$
declare
  actor_id uuid := null;
  until_at timestamptz := null;
  tenant uuid := null;
  new_org text := null;
begin
  if actor_id is null or not exists (select 1 from auth.users where id=actor_id)
  then raise exception 'Select an approved Auth user'; end if;
  if until_at is null or not isfinite(until_at) or until_at <= now()
  then raise exception 'Enter a finite future expiry'; end if;
  if exists (select 1 from private.members where actor=actor_id)
  then raise exception 'Review the existing membership before making changes'; end if;
  new_org := nullif(btrim(new_org),'');
  if (tenant is null) = (new_org is null)
  then raise exception 'Choose an existing organisation or specify one new name'; end if;
  if tenant is null then
    if exists (select 1 from app.organisations where lower(btrim(name))=lower(new_org))
    then raise exception 'Review the existing organisation and use its UUID'; end if;
    insert into app.organisations(name) values(new_org) returning id into tenant;
  elsif not exists (select 1 from app.organisations where id=tenant)
  then raise exception 'Unknown organisation'; end if;
  insert into private.members(org_id,actor,active,expires,test_operator)
    values(tenant,actor_id,true,until_at,false);
  insert into private.pilot_access(actor,org_id,expires)
    values(actor_id,tenant,until_at);
end $grant_member$;
