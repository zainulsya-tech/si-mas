create type public.app_role as enum ('SUPER_ADMIN','ADMIN','MANAGER_ZONA','ASISTEN_MANAGER','KOORD_RESEPSIONIS','KOORD_KEUANGAN','KOORD_QC','KOORD_TEKNISI','RESEPSIONIS','BENDAHARA','STAFF_KEUANGAN','QC','TEKNISI','PETUGAS_GEDUNG');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  full_name text not null,
  nip text,
  phone text,
  building_code text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  unique (user_id, role)
);
create index user_roles_user_id_idx on public.user_roles (user_id);

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;
create or replace function public.is_admin(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role in ('SUPER_ADMIN','ADMIN'))
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;
revoke execute on function public.is_admin(uuid) from public, anon;
grant execute on function public.is_admin(uuid) to authenticated, service_role;

create table public.zones (id uuid primary key default gen_random_uuid(), code text not null unique, name text not null, description text);
create table public.buildings (
  id uuid primary key default gen_random_uuid(), code text not null unique, name text not null,
  zone_id uuid references public.zones(id) on delete set null, kind text not null default 'PENGINAPAN', floors int not null default 1
);
create index buildings_zone_id_idx on public.buildings (zone_id);
create table public.rooms (
  id uuid primary key default gen_random_uuid(), code text not null unique,
  building_id uuid not null references public.buildings(id) on delete restrict,
  floor int not null default 1, room_type text not null default 'Standar', bed_type text not null default '2 Single Bed',
  capacity int not null default 2, rate numeric not null default 0, rate_unit text not null default 'kmr',
  status text not null default 'READY', notes text
);
create index rooms_building_id_idx on public.rooms (building_id);
create table public.facilities (
  id uuid primary key default gen_random_uuid(), code text not null unique, name text not null, kind text not null,
  building_id uuid references public.buildings(id) on delete set null, capacity int not null default 0, rate numeric not null default 0, active boolean not null default true
);
create index facilities_building_id_idx on public.facilities (building_id);
create table public.room_rates (id uuid primary key default gen_random_uuid(), code text not null unique, room_type text not null, bed_type text not null, category text not null, rate numeric not null default 0, unit text not null default 'kmr');
create table public.service_packages (id uuid primary key default gen_random_uuid(), code text not null unique, name text not null, kind text not null, price numeric not null default 0, unit text not null default 'hari');
create table public.period_rates (id uuid primary key default gen_random_uuid(), name text not null, start_date date not null, end_date date not null, percent numeric not null default 0);
create table public.item_units (id uuid primary key default gen_random_uuid(), name text not null unique);

create sequence public.reservation_code_seq;
create sequence public.receipt_code_seq;
create sequence public.maintenance_code_seq;

create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('RSV-' || to_char(now(),'YYMM') || '-' || lpad(nextval('public.reservation_code_seq')::text, 4, '0')),
  reserved_at date not null default current_date,
  kind text not null default 'INDIVIDU', category text not null default 'UMUM',
  guest_name text not null, pic_name text, id_type text, id_number text, address text,
  phone text not null, phone2 text, letter_no text, pax_count int not null default 1, notes text,
  subtotal numeric not null default 0, discount numeric not null default 0, total numeric not null default 0, paid numeric not null default 0,
  status text not null default 'BOOKING', created_by uuid, created_at timestamptz not null default now()
);
create index reservations_status_idx on public.reservations (status);
create index reservations_reserved_at_idx on public.reservations (reserved_at desc);
create table public.reservation_items (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.reservations(id) on delete cascade,
  tab text not null, start_date date not null, end_date date not null, nights int not null default 1,
  service_code text, service_name text, price numeric not null default 0, total numeric not null default 0,
  building_code text, unit_code text,
  room_id uuid references public.rooms(id) on delete set null,
  facility_id uuid references public.facilities(id) on delete set null,
  transit boolean not null default false
);
create index reservation_items_reservation_id_idx on public.reservation_items (reservation_id);
create index reservation_items_room_id_idx on public.reservation_items (room_id);
create index reservation_items_facility_id_idx on public.reservation_items (facility_id);
create index reservation_items_dates_idx on public.reservation_items (start_date, end_date);
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  receipt_no text not null unique default ('KWT-' || to_char(now(),'YYMM') || '-' || lpad(nextval('public.receipt_code_seq')::text, 4, '0')),
  reservation_id uuid not null references public.reservations(id) on delete cascade,
  amount numeric not null, method text not null default 'TUNAI', paid_at date not null default current_date, note text,
  created_by uuid, created_at timestamptz not null default now()
);
create index payments_reservation_id_idx on public.payments (reservation_id);
create index payments_paid_at_idx on public.payments (paid_at);
create table public.clearances (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.reservations(id) on delete cascade,
  unit_code text not null, status text not null default 'MENUNGGU_CEK', findings text, fine numeric not null default 0,
  created_at timestamptz not null default now()
);
create index clearances_reservation_id_idx on public.clearances (reservation_id);
create table public.maintenance_tickets (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('MT-' || to_char(now(),'YYMM') || '-' || lpad(nextval('public.maintenance_code_seq')::text, 4, '0')),
  unit_code text not null, building_code text, category text not null default 'LAINNYA', severity text not null default 'RINGAN',
  description text not null, status text not null default 'PENDING', assignee text, reported_by text,
  created_at timestamptz not null default now(), resolved_at timestamptz
);
create index maintenance_tickets_status_idx on public.maintenance_tickets (status);
create table public.inventory_items (
  id uuid primary key default gen_random_uuid(), code text not null unique, name text not null, category text not null default 'Umum',
  unit text not null default 'Unit', qty numeric not null default 0, min_qty numeric not null default 0, location text, condition text not null default 'Baik'
);
create table public.notes (
  id uuid primary key default gen_random_uuid(), kind text not null default 'AGENDA', title text not null, body text,
  note_date date not null default current_date, user_id uuid not null, author_name text, created_at timestamptz not null default now()
);
create index notes_user_id_idx on public.notes (user_id);
create table public.chat_messages (id uuid primary key default gen_random_uuid(), user_id uuid not null, sender_name text not null, body text not null, created_at timestamptz not null default now());
create index chat_messages_created_at_idx on public.chat_messages (created_at desc);
create table public.audit_logs (id uuid primary key default gen_random_uuid(), user_id uuid not null, actor_name text, action text not null, entity text, detail text, created_at timestamptz not null default now());
create index audit_logs_created_at_idx on public.audit_logs (created_at desc);
create table public.app_settings (key text primary key, value text not null default '');
create table public.role_permissions (role public.app_role not null, perm text not null, allowed boolean not null, primary key (role, perm));
create table public.user_sessions (
  id uuid primary key default gen_random_uuid(), user_id uuid not null, username text, device text,
  started_at timestamptz not null default now(), last_seen timestamptz not null default now()
);
create index user_sessions_user_id_idx on public.user_sessions (user_id);
create table public.account_requests (
  id uuid primary key default gen_random_uuid(), kind text not null check (kind in ('REGISTER','RESET')),
  full_name text check (char_length(full_name) <= 120), nip text check (char_length(nip) <= 40),
  username text not null check (char_length(username) between 3 and 40), phone text check (char_length(phone) <= 30),
  division text check (char_length(division) <= 80), note text check (char_length(note) <= 500),
  status text not null default 'PENDING', created_at timestamptz not null default now()
);

grant usage on sequence public.reservation_code_seq, public.receipt_code_seq, public.maintenance_code_seq to authenticated, service_role;

do $$
declare t text;
begin
  -- master data: everyone signed in reads, admins write
  foreach t in array array['zones','buildings','facilities','room_rates','service_packages','period_rates','item_units','app_settings'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "staff read" on public.%I for select to authenticated using (true)', t);
    execute format('create policy "admin insert" on public.%I for insert to authenticated with check ((select public.is_admin((select auth.uid()))))', t);
    execute format('create policy "admin update" on public.%I for update to authenticated using ((select public.is_admin((select auth.uid())))) with check ((select public.is_admin((select auth.uid()))))', t);
    execute format('create policy "admin delete" on public.%I for delete to authenticated using ((select public.is_admin((select auth.uid()))))', t);
  end loop;
  -- operational data: staff read/create/update, admins delete
  foreach t in array array['rooms','reservations','reservation_items','payments','clearances','maintenance_tickets','inventory_items'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "staff read" on public.%I for select to authenticated using (true)', t);
    execute format('create policy "staff update" on public.%I for update to authenticated using (true) with check (true)', t);
  end loop;
  foreach t in array array['reservations','payments','clearances','maintenance_tickets','inventory_items'] loop
    execute format('create policy "staff insert" on public.%I for insert to authenticated with check (true)', t);
    execute format('create policy "admin delete" on public.%I for delete to authenticated using ((select public.is_admin((select auth.uid()))))', t);
  end loop;
end $$;

drop policy "admin delete" on public.reservations;
create policy "super admin delete" on public.reservations for delete to authenticated using ((select public.has_role((select auth.uid()), 'SUPER_ADMIN')));
create policy "admin insert" on public.rooms for insert to authenticated with check ((select public.is_admin((select auth.uid()))));
create policy "admin delete" on public.rooms for delete to authenticated using ((select public.is_admin((select auth.uid()))));
create policy "staff insert" on public.reservation_items for insert to authenticated with check (true);
create policy "staff delete" on public.reservation_items for delete to authenticated using (true);

grant select, update on public.profiles to authenticated; grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "staff read profiles" on public.profiles for select to authenticated using (true);
create policy "admin update profiles" on public.profiles for update to authenticated using ((select public.is_admin((select auth.uid())))) with check ((select public.is_admin((select auth.uid()))));

grant select on public.user_roles to authenticated; grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;
create policy "own or admin read roles" on public.user_roles for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin((select auth.uid()))));

grant select, insert, update, delete on public.notes to authenticated; grant all on public.notes to service_role;
alter table public.notes enable row level security;
create policy "read notes" on public.notes for select to authenticated using (kind <> 'PRIVATE' or user_id = (select auth.uid()));
create policy "insert own notes" on public.notes for insert to authenticated with check (user_id = (select auth.uid()));
create policy "update own notes" on public.notes for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "delete own notes" on public.notes for delete to authenticated using (user_id = (select auth.uid()) or (kind <> 'PRIVATE' and (select public.is_admin((select auth.uid())))));

grant select, insert on public.chat_messages to authenticated; grant all on public.chat_messages to service_role;
alter table public.chat_messages enable row level security;
create policy "read chat" on public.chat_messages for select to authenticated using (true);
create policy "send chat" on public.chat_messages for insert to authenticated with check (user_id = (select auth.uid()));

grant select, insert on public.audit_logs to authenticated; grant all on public.audit_logs to service_role;
alter table public.audit_logs enable row level security;
create policy "admin read audit" on public.audit_logs for select to authenticated using ((select public.is_admin((select auth.uid()))));
create policy "write own audit" on public.audit_logs for insert to authenticated with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.role_permissions to authenticated; grant all on public.role_permissions to service_role;
alter table public.role_permissions enable row level security;
create policy "read perms" on public.role_permissions for select to authenticated using (true);
create policy "super insert perms" on public.role_permissions for insert to authenticated with check ((select public.has_role((select auth.uid()), 'SUPER_ADMIN')));
create policy "super update perms" on public.role_permissions for update to authenticated using ((select public.has_role((select auth.uid()), 'SUPER_ADMIN'))) with check ((select public.has_role((select auth.uid()), 'SUPER_ADMIN')));
create policy "super delete perms" on public.role_permissions for delete to authenticated using ((select public.has_role((select auth.uid()), 'SUPER_ADMIN')));

grant select, insert, update, delete on public.user_sessions to authenticated; grant all on public.user_sessions to service_role;
alter table public.user_sessions enable row level security;
create policy "read sessions" on public.user_sessions for select to authenticated using (user_id = (select auth.uid()) or (select public.is_admin((select auth.uid()))));
create policy "insert own session" on public.user_sessions for insert to authenticated with check (user_id = (select auth.uid()));
create policy "update own session" on public.user_sessions for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "delete session" on public.user_sessions for delete to authenticated using (user_id = (select auth.uid()) or (select public.is_admin((select auth.uid()))));

grant insert on public.account_requests to anon;
grant select, insert, update, delete on public.account_requests to authenticated; grant all on public.account_requests to service_role;
alter table public.account_requests enable row level security;
create policy "anyone can submit request" on public.account_requests for insert to anon, authenticated with check (status = 'PENDING');
create policy "admin read requests" on public.account_requests for select to authenticated using ((select public.is_admin((select auth.uid()))));
create policy "admin update requests" on public.account_requests for update to authenticated using ((select public.is_admin((select auth.uid())))) with check ((select public.is_admin((select auth.uid()))));
create policy "admin delete requests" on public.account_requests for delete to authenticated using ((select public.is_admin((select auth.uid()))));

create or replace function public.dashboard_monthly(_year int)
returns table (month int, series text, value numeric) language sql stable security invoker set search_path = public as $$
  select extract(month from i.start_date)::int,
    case when i.tab = 'KAMAR' then 'ROOM' when i.tab = 'SERBAGUNA' then 'SERBAGUNA' when i.tab in ('AULA','RUANG_RAPAT') then 'AULA' when i.tab = 'MANASIK' then 'MANASIK' else 'LAIN' end,
    sum(case when i.tab = 'KAMAR' then i.nights when i.tab = 'MANASIK' then r.pax_count else (i.end_date - i.start_date + 1) end)::numeric
  from public.reservation_items i join public.reservations r on r.id = i.reservation_id
  where r.status <> 'BATAL' and extract(year from i.start_date)::int = _year
  group by 1, 2
$$;
revoke execute on function public.dashboard_monthly(int) from public, anon;
grant execute on function public.dashboard_monthly(int) to authenticated, service_role;

create or replace function public.verify_document(_code text)
returns table (doc_kind text, doc_code text, guest_name text, amount numeric, doc_status text, doc_date date)
language sql stable security definer set search_path = public as $$
  select 'INVOICE', r.code, r.guest_name, r.total, r.status, r.reserved_at from public.reservations r where r.code = upper(trim(_code))
  union all
  select 'KWITANSI', p.receipt_no, r.guest_name, p.amount, 'LUNAS', p.paid_at from public.payments p join public.reservations r on r.id = p.reservation_id where p.receipt_no = upper(trim(_code))
$$;
grant execute on function public.verify_document(text) to anon, authenticated, service_role;

-- ===== seed =====
insert into public.zones (code, name, description) values
 ('Z1','Zona 1','Gedung A, B, C'),('Z2','Zona 2','Gedung D1 – D5'),('Z3','Zona 3','Gedung E, G, H'),('Z4','Zona 4','Gedung Utama & fasilitas umum');
insert into public.buildings (code, name, zone_id, kind, floors)
select v.code, v.name, z.id, v.kind, v.floors from (values
 ('A','Gedung A','Z1','PENGINAPAN',2),('B','Gedung B','Z1','PENGINAPAN',2),('C','Gedung C','Z1','PENGINAPAN',2),
 ('D1','Gedung D1','Z2','PENGINAPAN',2),('D2','Gedung D2','Z2','PENGINAPAN',2),('D3','Gedung D3','Z2','PENGINAPAN',2),('D4','Gedung D4','Z2','PENGINAPAN',2),('D5','Gedung D5','Z2','PENGINAPAN',2),
 ('E','Gedung E','Z3','PENGINAPAN',2),('G','Gedung G','Z3','PENGINAPAN',2),('H','Gedung H','Z3','PENGINAPAN',2),
 ('GU','Gedung Utama (GU)','Z4','KANTOR',3),('SG1','Gedung Serbaguna 1','Z4','PERTEMUAN',1),('SG2','Gedung Serbaguna 2','Z4','PERTEMUAN',1),('SG3','Gedung Serbaguna 3','Z4','PERTEMUAN',1),
 ('MNS','Lapangan Manasik','Z4','MANASIK',1),('MSJ','Masjid','Z4','MASJID',1)
) as v(code,name,zone,kind,floors) join public.zones z on z.code = v.zone;

insert into public.rooms (code, building_id, floor, room_type, bed_type, capacity, rate, rate_unit, status)
select v.b || '-' || (100 + n), b.id, 1, v.rt, v.bt, v.cap, v.rate, v.unit, case when v.b = 'B' and n = 5 then 'DIRTY' else 'READY' end
from (values
 ('A',6,'Superior','Double Bed',2,300000,'kmr'),('B',8,'Standar','2 Single Bed',2,55000,'org'),('C',6,'Standar','4 Single Bed',4,45000,'org'),
 ('D1',3,'Ekonomi','6 Single Bed',6,35000,'org'),('D2',3,'Ekonomi','6 Single Bed',6,35000,'org'),('D3',3,'Ekonomi','8 Single Bed',8,30000,'org'),
 ('D4',3,'Ekonomi','8 Single Bed',8,30000,'org'),('D5',3,'Ekonomi','8 Single Bed',8,30000,'org'),
 ('E',4,'Standar','3 Single Bed',3,50000,'org'),('G',3,'VIP','Double Bed',2,450000,'kmr'),('GU',3,'Suite','Double Bed',2,750000,'kmr'),('H',2,'Standar','2 Single Bed',2,55000,'org')
) as v(b,cnt,rt,bt,cap,rate,unit) join public.buildings b on b.code = v.b cross join lateral generate_series(1, v.cnt) n;

insert into public.facilities (code, name, kind, building_id, capacity, rate)
select 'SG-' || n, 'Aula Serbaguna ' || n, 'SERBAGUNA', b.id, 500, 7500000 from generate_series(1,3) n join public.buildings b on b.code = 'SG' || n;
insert into public.facilities (code, name, kind, building_id, capacity, rate)
select v.code, v.name, 'AULA', b.id, v.cap, v.rate from (values
 ('AL-GU1','Aula Utama 1','GU',200,3000000),('AL-GU2','Aula Utama 2','GU',150,2500000),('AL-GU3','Aula Utama 3','GU',100,2000000),
 ('AL-E1','Aula Gedung E','E',100,1500000),('AL-G1','Aula Gedung G','G',80,1500000),('AL-H1','Aula Gedung H','H',80,1250000)
) as v(code,name,b,cap,rate) join public.buildings b on b.code = v.b;
insert into public.facilities (code, name, kind, building_id, capacity, rate)
select 'RR-' || b.code || 'A' || n, 'Ruang Rapat ' || b.code || ' A' || n, 'RUANG_RAPAT', b.id, 30, 500000
from public.buildings b cross join generate_series(1,2) n where b.kind = 'PENGINAPAN';
insert into public.facilities (code, name, kind, building_id, capacity, rate)
select 'MNS-1','Lapangan Manasik','MANASIK', b.id, 1000, 25000 from public.buildings b where b.code = 'MNS';
insert into public.facilities (code, name, kind, building_id, capacity, rate)
select 'MSJ-1','Masjid Asrama Haji','MASJID', b.id, 800, 0 from public.buildings b where b.code = 'MSJ';

insert into public.room_rates (code, room_type, bed_type, category, rate, unit)
select 'TK-' || lpad((row_number() over (order by t.ord, c.ord))::text, 2, '0'), t.rt, t.bt, c.cat, round(t.rate * c.f), t.unit
from (values (1,'Superior','Double Bed',300000,'kmr'),(2,'Standar','2 Single Bed',55000,'org'),(3,'Standar','3 Single Bed',50000,'org'),(4,'Standar','4 Single Bed',45000,'org'),
 (5,'Ekonomi','6 Single Bed',35000,'org'),(6,'Ekonomi','8 Single Bed',30000,'org'),(7,'VIP','Double Bed',450000,'kmr')) as t(ord,rt,bt,rate,unit)
cross join (values (1,'UMUM',1.0),(2,'INSTANSI',1.0),(3,'JEMAAH',0.8)) as c(ord,cat,f)
order by t.ord, c.ord limit 20;

insert into public.service_packages (code, name, kind, price, unit)
select 'PKT-' || f.code, 'Sewa ' || f.name || ' (1 hari)', f.kind, f.rate, case when f.kind = 'MANASIK' then 'org' else 'hari' end from public.facilities f;
insert into public.service_packages (code, name, kind, price, unit)
select 'PKT-' || f.code || '-H', 'Sewa ' || f.name || ' (setengah hari)', f.kind, round(f.rate * 0.6), 'sesi' from public.facilities f where f.kind = 'RUANG_RAPAT';
insert into public.service_packages (code, name, kind, price, unit) values
 ('LYN-SOUND','Sound System','LAYANAN',750000,'hari'),('LYN-PROY','Proyektor & Layar','LAYANAN',350000,'hari'),('LYN-SNACK','Konsumsi Snack Box','LAYANAN',20000,'org'),
 ('LYN-MAKAN','Makan Prasmanan','LAYANAN',45000,'org'),('LYN-XBED','Extra Bed','LAYANAN',75000,'malam'),('LYN-LAUNDRY','Laundry','LAYANAN',15000,'kg'),('LYN-BERSIH','Kebersihan Tambahan','LAYANAN',150000,'kali');

insert into public.item_units (name) values ('Unit'),('Buah'),('Set'),('Lembar'),('Pasang'),('Dus'),('Kg'),('Liter');
insert into public.inventory_items (code, name, category, unit, qty, min_qty, location, condition) values
 ('INV-001','Kasur Single','Perlengkapan Kamar','Unit',220,20,'Gudang A','Baik'),('INV-002','Bantal','Perlengkapan Kamar','Buah',300,40,'Gudang A','Baik'),
 ('INV-003','Sprei','Linen','Lembar',350,60,'Gudang Linen','Baik'),('INV-004','Selimut','Linen','Lembar',280,50,'Gudang Linen','Baik'),
 ('INV-005','AC Split 1 PK','Elektronik','Unit',52,2,'Terpasang','Baik'),('INV-006','TV LED 32"','Elektronik','Unit',18,1,'Terpasang','Baik'),
 ('INV-007','Kursi Lipat','Perlengkapan Aula','Unit',600,50,'Gudang Aula','Baik'),('INV-008','Proyektor','Elektronik','Unit',6,1,'Gedung Utama','Baik');
insert into public.app_settings (key, value) values
 ('org.name','ASRAMA HAJI JAKARTA'),('org.ministry','KEMENTERIAN HAJI DAN UMRAH REPUBLIK INDONESIA'),('org.address','Jl. Raya Pondok Gede, Pinang Ranti, Makasar, Jakarta Timur'),
 ('org.helpdesk','0816243154'),('org.hours','Senin–Jumat, 08.00–16.00 WIB'),('bank.name',''),('bank.account',''),('bank.holder',''),
 ('policy.checkin','14.00'),('policy.checkout','12.00'),('policy.session_hours','12');

insert into public.reservations (id, code, reserved_at, kind, category, guest_name, pic_name, phone, pax_count, notes, subtotal, total, status) values
 ('00000000-0000-0000-0000-0000000000a1','RSV-CONTOH-01','2026-12-20','ROMBONGAN','INSTANSI','PUSDIKLAT KEMENAG RI (CONTOH)','Bpk. Ahmad','081200000001',8,'Data contoh',2400000,2400000,'BOOKING'),
 ('00000000-0000-0000-0000-0000000000a2','RSV-CONTOH-02','2026-12-21','ROMBONGAN','INSTANSI','RAPAT KERJA DITJEN PHU (CONTOH)','Ibu Siti','081200000002',25,'Data contoh',500000,500000,'BOOKING');
insert into public.reservation_items (reservation_id, tab, start_date, end_date, nights, service_code, service_name, price, total, building_code, unit_code, room_id)
select '00000000-0000-0000-0000-0000000000a1','KAMAR','2026-12-23','2026-12-25',2,'TK-02','Superior · Double Bed',300000,600000,'A',r.code,r.id
from public.rooms r where r.code in ('A-101','A-102','A-103','A-104');
insert into public.reservation_items (reservation_id, tab, start_date, end_date, nights, service_code, service_name, price, total, building_code, unit_code, facility_id)
select '00000000-0000-0000-0000-0000000000a2','RUANG_RAPAT','2026-12-25','2026-12-25',1,'PKT-RR-BA1','Sewa Ruang Rapat B A1 (1 hari)',500000,500000,'B',f.code,f.id from public.facilities f where f.code = 'RR-BA1';