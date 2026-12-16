-- eParcel phone-first authentication, single-owner lock, and uppercase data normalization.
-- Supabase project: ckhygmowbapqgzypmlhv
-- Phone auth + an SMS provider must be enabled in Supabase Auth before new accounts can be created.

create or replace function private.handle_new_eparcel_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_phone text; v_role text := 'customer'; v_franchise_id text := null; v_name text;
begin
  v_phone := regexp_replace(coalesce(new.phone, new.raw_user_meta_data ->> 'phone', ''), '[^0-9]', '', 'g');
  v_name := upper(coalesce(new.raw_user_meta_data ->> 'display_name', ''));
  if v_phone = '918128558182' then
    v_role := 'super_admin';
  else
    select f.id into v_franchise_id from public.franchises f
    where f.active = true
      and right(regexp_replace(coalesce(f.phone,''), '[^0-9]', '', 'g'),10) = right(v_phone,10)
    limit 1;
    if v_franchise_id is not null then v_role := 'franchise'; end if;
  end if;
  insert into public.profiles(id,display_name,phone,role,active,franchise_id,updated_at)
  values(new.id,v_name,case when v_phone='' then null else '+'||v_phone end,v_role,true,v_franchise_id,now())
  on conflict(id) do update set
    display_name=case when excluded.display_name<>'' then excluded.display_name else public.profiles.display_name end,
    phone=coalesce(excluded.phone,public.profiles.phone),
    role=case when excluded.phone='+918128558182' then 'super_admin' else public.profiles.role end,
    active=case when excluded.phone='+918128558182' then true else public.profiles.active end,
    updated_at=now();
  return new;
end;
$$;

create or replace function public.phone_account_exists(p_phone text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where regexp_replace(coalesce(p.phone,''), '[^0-9]', '', 'g')
      = regexp_replace(coalesce(p_phone,''), '[^0-9]', '', 'g')
  );
$$;
revoke all on function public.phone_account_exists(text) from public;
grant execute on function public.phone_account_exists(text) to anon, authenticated;

create or replace function public.enforce_eparcel_uppercase()
returns trigger language plpgsql set search_path = ''
as $$
declare v_row jsonb := to_jsonb(new); v_field text; v_fields text[];
begin
  v_fields := case tg_table_name
    when 'profiles' then array['display_name']
    when 'franchises' then array['name','address']
    when 'customers' then array['name']
    when 'rate_master' then array['country','carrier']
    when 'riders' then array['name','hub']
    when 'portal_settings' then array['business_name','currency']
    when 'addresses' then array['type','name','city','address']
    when 'support_tickets' then array['type','message']
    when 'bookings' then array['shipper_name','destination_country','parcel_details','current_location']
    when 'tracking_events' then array['location','description']
    when 'ledger_entries' then array['reference','description']
    when 'public_enquiries' then array['name','destination_country','parcel_details']
    else array[]::text[]
  end;
  foreach v_field in array v_fields loop
    if v_row ? v_field and jsonb_typeof(v_row -> v_field) = 'string' then
      v_row := jsonb_set(v_row, array[v_field], to_jsonb(upper(v_row ->> v_field)));
    end if;
  end loop;
  new := jsonb_populate_record(new, v_row);
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['profiles','franchises','customers','rate_master','riders','portal_settings','addresses','support_tickets','bookings','tracking_events','ledger_entries','public_enquiries'] loop
    execute format('drop trigger if exists eparcel_uppercase_%I on public.%I',t,t);
    execute format('create trigger eparcel_uppercase_%I before insert or update on public.%I for each row execute function public.enforce_eparcel_uppercase()',t,t);
  end loop;
end $$;

create or replace function public.protect_single_super_admin()
returns trigger language plpgsql set search_path = ''
as $$
declare v_phone text;
begin
  v_phone := regexp_replace(coalesce(new.phone,''), '[^0-9]', '', 'g');
  if new.role = 'super_admin' and v_phone <> '918128558182' then
    raise exception 'Only the registered owner number can be Super Admin.';
  end if;
  if tg_op = 'UPDATE' and regexp_replace(coalesce(old.phone,''), '[^0-9]', '', 'g') = '918128558182' then
    new.phone := '+918128558182';
    new.role := 'super_admin';
    new.active := true;
  end if;
  return new;
end;
$$;
drop trigger if exists protect_single_super_admin on public.profiles;
create trigger protect_single_super_admin before insert or update on public.profiles
for each row execute function public.protect_single_super_admin();

create or replace function public.submit_public_enquiry(
  p_name text, p_phone text, p_country text, p_weight numeric default null, p_details text default null
)
returns text language plpgsql security definer set search_path = 'public'
as $$
declare v_ref text;
begin
  if length(trim(coalesce(p_name,''))) < 2 or length(trim(p_name)) > 100 then raise exception 'Please enter a valid name.'; end if;
  if length(regexp_replace(coalesce(p_phone,''),'[^0-9]','','g')) < 8 or length(regexp_replace(coalesce(p_phone,''),'[^0-9]','','g')) > 15 then raise exception 'Please enter a valid mobile number.'; end if;
  if length(trim(coalesce(p_country,''))) < 2 or length(trim(p_country)) > 80 then raise exception 'Please select a destination country.'; end if;
  if p_weight is not null and (p_weight <= 0 or p_weight > 1000) then raise exception 'Please enter a valid parcel weight.'; end if;
  if length(coalesce(p_details,'')) > 1000 then raise exception 'Parcel details are too long.'; end if;
  insert into public.public_enquiries(name,phone,destination_country,weight_kg,parcel_details)
  values(upper(trim(p_name)),trim(p_phone),upper(trim(p_country)),p_weight,nullif(upper(trim(coalesce(p_details,''))), ''))
  returning reference_code into v_ref;
  return v_ref;
end;
$$;
