-- Run privately in SQL Editor. No session keys or coordinates in the output.
-- A full 15-minute window includes gaps after suspension and expiry.
with runs as (
  select *, least(900000, extract(epoch from clock_timestamp()-started)*1000) as ms,
    extract(epoch from started)*1000 as t0
  from fieldtest.runs where started > now()-interval '7 days'
), samples as (
  select id, t0, ms, least(ms,(e->>'fix')::numeric-t0+60000) as fresh_end,
     (e->>'received')::numeric-t0 as arrival
  from runs cross join lateral jsonb_array_elements(events) e
  where (e->>'received')::numeric-t0<=ms
), gaps as (
  select *,lag(arrival,1,0::numeric) over w as previous,
    lag(fresh_end,1,0::numeric) over w as prior_end
  from samples window w as (partition by id order by arrival)
)
select started,platform,scenario,stopped,round(r.ms/1000) as seconds_observed,
  count(g.arrival) receipts,
  round(100*sum(greatest(0,g.fresh_end-greatest(g.prior_end,g.arrival)))/nullif(r.ms,0),2) fresh_pct,
  round(greatest(max(g.arrival-g.previous),r.ms-coalesce(max(g.arrival),0))/1000,1) max_gap_seconds,
  least(started+interval '30 minutes',last_seen+interval '90 seconds',stopped) as end_deadline
from runs r left join gaps g using(id)
group by r.id,started,platform,scenario,stopped,r.ms,last_seen order by started desc;
