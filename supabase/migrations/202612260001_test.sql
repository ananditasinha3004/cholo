create schema fieldtest;
revoke all on schema fieldtest from public, anon, authenticated;
create table fieldtest.runs (
  id uuid primary key,
  platform text not null,
  scenario text not null,
  started timestamptz not null,
  last_seen timestamptz not null,
  stopped timestamptz,
  events jsonb not null default '[]'
);
alter table fieldtest.runs enable row level security;
create index on fieldtest.runs(started);

-- Only the Edge Function can call this. Lock before reading the authoritative time.
create function public.field_run(action text, run_id uuid, payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r fieldtest.runs;
  t timestamptz;
  deadline timestamptz;
  fix double precision;
  now_ms double precision;
  state text;
  accepted boolean := false;
begin
  if action='start' then
    t := clock_timestamp();
    if (select count(*) from fieldtest.runs where started > t - interval '1 hour') >= 60 then
      return '{"error":"limit"}';
    end if;
    insert into fieldtest.runs(id,platform,scenario,started,last_seen)
      values(run_id,payload->>'platform',payload->>'scenario',t,t);
  end if;
  select * into r from fieldtest.runs where id=run_id for update;
  t := clock_timestamp();
  if r.id is null or t >= r.started + interval '7 days' then return '{"error":"missing"}'; end if;
  deadline := least(r.started + interval '30 minutes',r.last_seen + interval '90 seconds');
  now_ms := extract(epoch from t)*1000;
  if action='stop' and r.stopped is null and t<deadline then
    r.stopped := t;
    update fieldtest.runs set stopped=t where id=run_id;
  elsif action='fix' and r.stopped is null and t<deadline then
    fix := (payload->>'fix')::double precision;
    if fix between now_ms-60000 and now_ms+2000
       and fix > coalesce((r.events->-1->>'fix')::double precision,0)
       and (r.events='[]' or t-r.last_seen >= interval '10 seconds') then
      accepted := true;
      r.events := r.events || jsonb_build_array(payload || jsonb_build_object('received',now_ms));
      update fieldtest.runs set last_seen=t, events=r.events where id=run_id;
      deadline := least(r.started + interval '30 minutes',t + interval '90 seconds');
    end if;
  end if;
  state := case when r.stopped is not null then 'stopped' when t>=deadline then 'expired' else 'active' end;
  return jsonb_build_object('state',state,'now',now_ms,'accepted',accepted,
    'until',extract(epoch from coalesce(r.stopped,deadline))*1000,
    'started',extract(epoch from r.started)*1000,
    'events',case when action in ('results','stop') then r.events else null end);
end $$;
revoke all on function public.field_run(text,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.field_run(text,uuid,jsonb) to service_role;

-- Approved seven-day retention. Schedule independently of browser activity.
create extension if not exists pg_cron;
select cron.schedule('fieldtest-retention','* * * * *',
  $job$delete from fieldtest.runs where started <= clock_timestamp() - interval '7 days'$job$);
