-- Phase 2. Owner-only staging. No seed data, API grants or tracking dependencies.
create schema catalogue;
revoke all on schema catalogue from public, anon, authenticated;
create domain catalogue.label as text check (value ~ '[^[:space:]]' and value = btrim(value));

create table catalogue.sources (
  source_key catalogue.label primary key,
  snapshot_ref catalogue.label not null,
  licence_ref catalogue.label not null,
  attribution catalogue.label not null,
  approved_scope catalogue.label not null,
  approved_by catalogue.label not null,
  reviewed_on date not null check (reviewed_on <= current_date and isfinite(reviewed_on))
);

-- Coordinates are optional. Evidence is mandatory for any supplied point.
create table catalogue.places (
  place_key catalogue.label primary key,
  canonical_name catalogue.label not null,
  aliases catalogue.label[] not null default '{}',
  source_key text not null references catalogue.sources,
  latitude numeric check (latitude between -90 and 90),
  longitude numeric check (longitude between -180 and 180),
  point_source text references catalogue.sources,
  point_verified_on date check (point_verified_on <= current_date and isfinite(point_verified_on)),
  check (num_nonnulls(latitude, longitude, point_source, point_verified_on) in (0,4)),
  check (coalesce(array_ndims(aliases),1)=1 and array_position(aliases,null) is null)
);

-- Each row is a complete, immutable snapshot of one direction of one variant.
-- A place may occur more than once on a loop. Ordinality supplies contiguous positions.
create table catalogue.revisions (
  bus_number catalogue.label not null,
  variant catalogue.label not null,
  direction_key catalogue.label not null,
  revision integer not null check (revision >= 1),
  previous_revision integer generated always as (nullif(revision - 1,0)) stored,
  primary key (bus_number, variant, direction_key, revision),
  foreign key (bus_number, variant, direction_key, previous_revision)
    references catalogue.revisions(bus_number, variant, direction_key, revision),
  state text not null default 'draft' check (state in ('draft','verified','withdrawn')),
  source_key text not null references catalogue.sources,
  direction_evidence catalogue.label not null,
  place_keys catalogue.label[] not null check (
    cardinality(place_keys) >= 2 and array_ndims(place_keys)=1 and array_lower(place_keys,1)=1
  ),
  verified_on date check (verified_on <= current_date and isfinite(verified_on)),
  verified_by catalogue.label,
  check (state <> 'verified' or (verified_on is not null and verified_by is not null)),
  -- Optional independently verified path artifact, never inferred from landmarks.
  geometry_ref catalogue.label,
  geometry_version catalogue.label,
  geometry_source text references catalogue.sources,
  geometry_verified_on date check (geometry_verified_on <= current_date and isfinite(geometry_verified_on)),
  check (num_nonnulls(geometry_ref,geometry_version,geometry_source,geometry_verified_on) in (0,4)),
  authorized_by catalogue.label not null,
  change_reason catalogue.label not null,
  recorded_at timestamptz not null default now()
);

create function catalogue.validate_order() returns trigger language plpgsql as $$
begin
  if exists (
    select from unnest(new.place_keys) as k(key)
    where not exists (select from catalogue.places p where p.place_key=k.key)
  ) then raise exception 'Unknown or missing place key'; end if;
  if exists (
    select from unnest(new.place_keys) with ordinality as k(key,pos)
    where pos>1 and key=new.place_keys[(pos-1)::integer]
  ) then raise exception 'Adjacent duplicate place'; end if;
  return new;
end $$;
create trigger validate_order before insert on catalogue.revisions
  for each row execute function catalogue.validate_order();

create function catalogue.preserve_history() returns trigger language plpgsql as $$
begin
  raise exception 'Append a new source, place or route revision to preserve history';
end $$;
create trigger preserve_history before update or delete on catalogue.revisions
  for each row execute function catalogue.preserve_history();
create trigger preserve_history before update or delete on catalogue.places
  for each row execute function catalogue.preserve_history();
create trigger preserve_history before update or delete on catalogue.sources
  for each row execute function catalogue.preserve_history();

alter table catalogue.sources enable row level security;
alter table catalogue.places enable row level security;
alter table catalogue.revisions enable row level security;

create view catalogue.current_routes as
  select distinct on (bus_number,variant,direction_key) r.*,
    place_keys[1] as origin_key, place_keys[cardinality(place_keys)] as destination_key,
    geometry_ref is not null as has_verified_path
  from catalogue.revisions r
  order by bus_number,variant,direction_key,revision desc;

-- Filter after choosing the latest revision, so withdrawals hide older versions.
create view catalogue.verified_order as
  select r.bus_number,r.variant,r.direction_key,r.revision,r.origin_key,r.destination_key,
         k.pos,p.place_key,p.canonical_name,p.aliases::text[] as aliases,p.latitude,p.longitude,
         r.source_key,r.verified_on,r.has_verified_path
  from catalogue.current_routes r
  cross join lateral unnest(r.place_keys) with ordinality as k(key,pos)
  join catalogue.places p on p.place_key=k.key
  where r.state='verified';
