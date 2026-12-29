-- A separate approval is needed to see business contact details.
-- Only for a named Catalise operator with an active training membership.
-- Use the verified Auth UUID and an explicit expiry with time zone in a private admin session.
do $grant_manager$
declare
  actor_id uuid := null;
  until_at timestamptz := null;
  max_expiry timestamptz;
begin
  select least(a.expires,m.expires) into max_expiry
  from private.pilot_access a
  join private.members m on (m.org_id,m.actor)=(a.org_id,a.actor)
  where a.actor=actor_id and m.active and not m.test_operator;
  if max_expiry is null or max_expiry<=now()
  then raise exception 'Select an active training member'; end if;
  if until_at is null or not isfinite(until_at) or until_at<=now() or until_at>max_expiry
  then raise exception 'Set a future expiry within the approved membership period'; end if;
  insert into private.demo_managers(actor,expires,enabled) values(actor_id,until_at,true);
end $grant_manager$;
