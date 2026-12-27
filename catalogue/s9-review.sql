-- Local review only. Apply once after s9-osm-draft.sql.
begin;
create table catalogue.review_notes (
  bus_number text not null,
  variant text not null,
  direction_key text not null,
  revision integer not null,
  topic catalogue.label not null,
  stop_position integer check (stop_position > 0), -- null for route-wide questions
  proposed_name catalogue.label,
  confidence text check (confidence in ('low','medium','medium-high','high')),
  rationale catalogue.label not null,
  source_urls catalogue.label[] not null check (cardinality(source_urls)>0 and array_position(source_urls,null) is null),
  reviewed_on date not null,
  primary key (bus_number,variant,direction_key,revision,topic),
  foreign key (bus_number,variant,direction_key,revision) references catalogue.revisions
);
alter table catalogue.review_notes enable row level security;
revoke all on catalogue.review_notes from public, anon, authenticated, service_role;
create trigger preserve_history before update or delete on catalogue.review_notes
  for each row execute function catalogue.preserve_history();

do $$
declare
  wbtc constant text := 'https://wbtconline.in/wbtc-city-bus-routes';
  stages constant text := 'https://www.onefivenine.com/india/BusRouteStage/bus_CityBus_701075_Route.htm';
  busjatri constant text := 'https://busjatri.in/bus-time-table/karunamoyee-saltlake-kolkata-to-jadavpur-8b';
  busgo constant text := 'https://busgo.in/bus/s-9-pbg20261481-4152';
  wiki constant text := 'https://wikiroutes.info/en/stops/915642';
  r catalogue.revisions%rowtype;
begin
  select * into strict r from catalogue.revisions
    where bus_number='S-9' and variant='osm-15351819' and revision=1
    and direction_key='salt-lake-karunamoyee-to-jadavpur' and state='draft'
    and source_key='osm-relation-15351819-v19-2026-12-27';
  insert into catalogue.review_notes
  select r.bus_number,r.variant,r.direction_key,r.revision,n.*,date '2026-12-27'
  from (values
    ('Origin',1,'Karunamoyee','high','Retain the terminal name. WBTC lists the opposite direction. Confirm the exact departure bay.',array[wbtc,stages,busgo]),
    ('Second boarding point',2,null,'low','Keep Karunamoyee 1 separate pending confirmation. Listings do not establish two boarding points.',array[stages,busgo]),
    ('Time qualifier',9,'Chingrighata','medium','BusGo lists a morning trip. The exact boarding point and meaning of Evening remain unclear. Do not infer a time restriction.',array[busgo,stages,busjatri]),
    ('Dhapa and Mathpukur',11,null,null,'Compare nearby Mathpukur with Dhapa. The stage lists use Mathpukur before Science City. No alias or merge established.',array[stages,busjatri,'https://mapcarta.com/N2461251724']),
    ('Unnamed stop',12,'Science City','medium-high','Stage order between Mathpukur and Uttar Panchannagram and proximity to the landmark support this candidate. Confirm the precise stop after Dhapa.',array[stages,busjatri,busgo,'https://www.findlatitudeandlongitude.com/l/Science%2BCity%2C%2BEastern%2BMetropolitan%2BBypass%2C%2BKolkata%2BDistrict%2C%2BWest%2BBengal%2C%2B700044%2C%2BIndia/9694516/']),
    ('Northern stop',13,'Uttar Panchanna Gram','high','Check spelling. Stage lists use Uttar Panchannagram. WikiRoutes distinguishes two nearby stops.',array[wiki,stages,busjatri]),
    ('Southern stop',14,'Panchanna Gram','high','Check spelling and retain distinction from stop 13. Confirm S-9 serves both.',array[wiki]),
    ('Retail landmark',20,'Metro Cash & Carry','high','Retain name for review. The February 2026 retailer catalogue supports the landmark only. Confirm the local boarding name.',array['https://www.metro.co.in/pdf/bandhan-elite/bandhan-elite-max-catalog-february-2026/Kolkata.pdf#page=4']),
    ('Bridge spelling',30,'Sukanta Setu','high','WBTC uses this spelling for S-9 in the opposite direction.',array[wbtc]),
    ('Destination',33,'Jadavpur 8B','high','Retain name. BusGo and stage lists identify 8B. Confirm exact final stop.',array[busgo,stages,busjatri]),
    ('Central Park',null,null,null,'Check whether this is another name, a variant or an omitted stop. Order unresolved.',array[wbtc,busgo,stages]),
    ('KBKC More',null,null,null,'WBTC and BusGo mention this junction. Check whether it corresponds to an existing stop or a different alignment.',array[wbtc,busgo])
  ) n;
end $$;
commit;
