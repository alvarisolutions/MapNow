-- Only trusted controllers supply inventory completeness. Projected synthetic profiles only.
create schema if not exists geo;
create or replace function geo.analysis(input jsonb, zone integer, complete boolean)
returns jsonb language plpgsql set search_path=pg_catalog,extensions,public,geo as $$
declare
  s geometry; d geometry; e geometry; f geometry; u geometry; v geometry;
  old geometry; r geometry; g geometry; raw geometry; envelope geometry;
  x jsonb; t text; reason text; gap geometry; overlap geometry;
  totals jsonb; total double precision; conflict double precision;
  invalid_class boolean := false; invalid_native boolean := false;
  shapes geometry[] := '{}'; codes text[] := '{}'; natives boolean[] := '{}';
begin
  if zone not in (7850,28349) then raise exception 'Unapproved projected CRS'; end if;
  for x in select * from jsonb_array_elements(input) loop
    raw:=st_setsrid(st_geomfromgeojson(x->'geometry'),zone);
    if raw is null or st_ndims(raw)<>2 or geometrytype(raw) not in ('POLYGON','MULTIPOLYGON')
      or st_isempty(raw) or not st_isvalid(raw) or st_area(raw)<=0
      or not st_coveredby(raw,st_makeenvelope(100000,1000000,900000,10000000,zone))
      then raise exception 'Check geometry, units and ring validity for %',x->>'role'; end if;
    case x->>'role'
      when 'site' then s:=st_union(coalesce(s,raw),raw);
      when 'works' then d:=st_union(coalesce(d,raw),raw);
      when 'old' then old:=st_union(coalesce(old,raw),raw);
      when 'survey_extent' then u:=st_union(coalesce(u,raw),raw);
      when 'retention' then r:=st_union(coalesce(r,raw),raw);
      when 'exclusion' then e:=st_union(coalesce(e,raw),raw);
      when 'envelope' then envelope:=st_union(coalesce(envelope,raw),raw);
      when 'vegetation' then
        shapes:=array_append(shapes,raw);
        t:=x->>'code';
        if t is null or t not in ('excellent','very_good','good','degraded','completely_degraded','pristine') then invalid_class:=true; end if;
        if coalesce(x->>'native','') not in ('0','1') then invalid_native:=true; end if;
        codes:=array_append(codes,t);
        natives:=array_append(natives,x->>'native'='1');
      else raise exception 'Unknown geometry role';
    end case;
  end loop;
  if exists(select 1 from unnest(shapes,codes,natives) with ordinality a(sh,code,nat,i)
    join unnest(shapes,codes,natives) with ordinality b(sh,code,nat,i)
      on a.i<b.i and (a.code<>b.code or a.nat<>b.nat) and a.sh && b.sh
    where st_area(st_intersection(a.sh,b.sh))>0) then invalid_class:=true; end if;
  f:=case when e is null then d else st_collectionextract(st_difference(d,e),3) end;
  conflict:=st_area(st_intersection(d,r));
  if s is null then reason:='HOLD_SITE';
  elsif d is null then reason:='HOLD_WORKS';
  elsif not st_coveredby(d,s) then reason:='HOLD_OUTSIDE';
  elsif conflict>0 then reason:='HOLD_RETENTION';
  elsif st_isempty(f) or (e is not null and not st_coveredby(e,d)) then reason:='HOLD_EXCLUSION';
  elsif u is null or complete is not true then reason:='HOLD_SURVEY';
  elsif not st_coveredby(f,u) then
    gap:=st_collectionextract(st_difference(f,u),3);
    reason:='HOLD_SURVEY_GAP';
  elsif invalid_class then reason:='HOLD_CONDITION';
  elsif invalid_native then reason:='HOLD_NATIVE';
  else
    with grouped as (select code,st_unaryunion(st_collect(sh)) g1
       from unnest(shapes,codes,natives) a(sh,code,nat) where nat group by code)
    select coalesce(jsonb_object_agg(code,st_area(st_intersection(f,g1))),'{}')
       into totals from grouped;
    select st_unaryunion(st_collect(sh)) into v from unnest(shapes,natives) a(sh,nat) where nat;
    overlap:=st_collectionextract(st_intersection(f,v),3);
    total:=coalesce(st_area(overlap),0);
    if total<0 or total>st_area(f) or abs(total-coalesce((select sum(value::float) from jsonb_each_text(totals)),0))>0.01
      then raise exception 'Class totals do not reconcile'; end if;
  end if;
  return jsonb_build_object('reason',reason,'invalidClass',invalid_class,
    'areas',jsonb_build_object('siteM2',st_area(s),'worksM2',st_area(d),'envelopeM2',st_area(envelope),
    'evaluatedM2',st_area(f),'exclusionM2',coalesce(st_area(e),0),'retentionConflictM2',conflict,
    'gapM2',case when gap is not null then st_area(gap) when total is not null then 0 end,
    'overlapM2',total,'classes',totals),
    'shapes',jsonb_build_object('site',st_asgeojson(s,12,0)::jsonb,'works',st_asgeojson(d,12,0)::jsonb,
      'gap',st_asgeojson(gap,12,0)::jsonb,'overlap',case when total>0 then st_asgeojson(overlap,12,0)::jsonb end,
      'added',st_asgeojson(st_collectionextract(st_difference(d,old),3),12,0)::jsonb,
      'removed',st_asgeojson(st_collectionextract(st_difference(old,d),3),12,0)::jsonb),
    'addedM2',st_area(st_difference(d,old)),'removedM2',st_area(st_difference(old,d)));
end $$;
revoke all on function geo.analysis(jsonb,integer,boolean) from public;
