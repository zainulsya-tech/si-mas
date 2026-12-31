create or replace function public.price_reservation_item()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare
  v_rate numeric; v_code text; v_mult numeric := 1; v_period numeric; v_price numeric; v_days integer; v_extra numeric;
begin
  if coalesce(auth.role(), '') not in ('authenticated', 'service_role', 'anon') then return NEW; end if;
  if TG_OP = 'UPDATE'
     and (NEW.reservation_id, NEW.tab, NEW.start_date, NEW.end_date) is not distinct from (OLD.reservation_id, OLD.tab, OLD.start_date, OLD.end_date)
     and NEW.room_id is not distinct from OLD.room_id
     and NEW.facility_id is not distinct from OLD.facility_id
     and not (NEW.tab = 'MANASIK' and coalesce(current_setting('app.reprice_manasik', true), '') = '1') then
    NEW.price := OLD.price; NEW.nights := OLD.nights; NEW.total := OLD.total;
    return NEW;
  end if;
  if NEW.end_date < NEW.start_date then
    raise exception 'Rentang tanggal tidak valid.';
  end if;
  v_days := NEW.end_date - NEW.start_date;
  NEW.nights := case when NEW.tab = 'KAMAR' then greatest(1, v_days) else greatest(1, v_days + 1) end;
  if NEW.room_id is not null then
    select r.rate, r.code, case when NEW.tab = 'KAMAR' and r.rate_unit = 'org' then r.capacity else 1 end
      into v_rate, v_code, v_mult from public.rooms r where r.id = NEW.room_id;
  elsif NEW.facility_id is not null then
    select f.rate, f.code into v_rate, v_code from public.facilities f where f.id = NEW.facility_id;
    if NEW.tab = 'MANASIK' then
      select greatest(1, r.pax_count) into v_mult from public.reservations r where r.id = NEW.reservation_id;
    end if;
  end if;
  if v_code is null then
    raise exception 'Unit reservasi tidak dikenal.';
  end if;
  v_extra := null;
  begin
    select case
      when NEW.tab = 'MANASIK' and coalesce(NEW.service_name, '') ilike '%anak%' then nullif(t.val ->> 'rate_child', '')::numeric
      when NEW.tab = 'MANASIK' then nullif(t.val ->> 'rate_adult', '')::numeric
      when NEW.tab in ('SERBAGUNA', 'AULA', 'RUANG_RAPAT') and coalesce(NEW.service_name, '') ilike '%12 jam%' then nullif(t.val ->> 'rate_12', '')::numeric
      when NEW.tab in ('SERBAGUNA', 'AULA', 'RUANG_RAPAT') then nullif(t.val ->> 'rate_8', '')::numeric
      else null
    end into v_extra
    from public.app_settings s, jsonb_each(s.value::jsonb) as t(code, val)
    where s.key = 'rates.facility' and t.code = v_code
    limit 1;
  exception when others then
    v_extra := null;
  end;
  if v_extra is not null then v_rate := v_extra; end if;
  begin
    select nullif(e ->> 'price', '')::numeric into v_period
      from public.app_settings s, jsonb_array_elements(s.value::jsonb) with ordinality t(e, ord)
     where s.key = 'rates.period'
       and e ->> 'service_code' = v_code
       and (coalesce(e ->> 'start_date', '') = '' or NEW.start_date::text >= e ->> 'start_date')
       and (coalesce(e ->> 'end_date', '') = '' or NEW.start_date::text <= e ->> 'end_date')
     order by ord limit 1;
  exception when others then
    v_period := null;
  end;
  v_price := coalesce(v_period, v_rate, 0) * coalesce(v_mult, 1);
  if NEW.tab = 'MANASIK' then
    -- Per-person lines always follow the recorded participant count; a sent price is never kept.
    NEW.price := v_price;
  elsif NEW.price is distinct from v_price and not exists (
    select 1 from public.reservation_items i
     where i.reservation_id = NEW.reservation_id and i.id <> NEW.id
       and i.room_id is not distinct from NEW.room_id
       and i.facility_id is not distinct from NEW.facility_id
       and i.price = NEW.price
  ) then
    NEW.price := v_price;
  end if;
  NEW.total := NEW.price * NEW.nights;
  return NEW;
end $function$;

create or replace function public.reprice_manasik_on_pax_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if NEW.pax_count is distinct from OLD.pax_count
     and exists (select 1 from public.reservation_items i where i.reservation_id = NEW.id and i.tab = 'MANASIK') then
    perform set_config('app.reprice_manasik', '1', true);
    update public.reservation_items set price = price where reservation_id = NEW.id and tab = 'MANASIK';
    perform set_config('app.reprice_manasik', '', true);
  end if;
  return null;
end $$;
revoke execute on function public.reprice_manasik_on_pax_change() from public, anon, authenticated;
create trigger reprice_manasik_on_pax_change after update on public.reservations for each row execute function public.reprice_manasik_on_pax_change();