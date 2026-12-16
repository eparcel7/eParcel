-- Role activation happens only after Supabase Auth confirms the phone OTP.
-- Existing disabled accounts cannot reactivate themselves through this function.

create or replace function private.handle_new_eparcel_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_phone text; v_name text;
begin
  v_phone := regexp_replace(coalesce(new.phone, ''), '[^0-9]', '', 'g');
  v_name := upper(coalesce(new.raw_user_meta_data ->> 'display_name', ''));
  insert into public.profiles(id,display_name,phone,role,active,updated_at)
  values(new.id,v_name,case when v_phone='' then null else '+'||v_phone end,'customer',false,now())
  on conflict(id) do nothing;
  return new;
end;
$$;

create or replace function public.phone_account_exists(p_phone text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p join auth.users u on u.id=p.id
    where regexp_replace(coalesce(p.phone,''), '[^0-9]', '', 'g')
        = regexp_replace(coalesce(p_phone,''), '[^0-9]', '', 'g')
      and (p.active=true or u.phone_confirmed_at is not null)
  );
$$;
revoke all on function public.phone_account_exists(text) from public;
grant execute on function public.phone_account_exists(text) to anon, authenticated;

create or replace function public.activate_verified_phone_profile(p_display_name text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_phone text;
  v_digits text;
  v_role text := 'customer';
  v_franchise_id text := null;
  v_extra jsonb;
  v_active boolean;
begin
  if v_uid is null then raise exception 'Sign in required.'; end if;
  select u.phone into v_phone from auth.users u
  where u.id=v_uid and u.phone_confirmed_at is not null;
  if v_phone is null then raise exception 'Verify your mobile number with SMS OTP first.'; end if;
  v_digits := regexp_replace(v_phone, '[^0-9]', '', 'g');
  if length(v_digits)<10 or length(v_digits)>15 then raise exception 'Verified mobile number is invalid.'; end if;
  select p.extra,p.active into v_extra,v_active from public.profiles p where p.id=v_uid;
  if not found then raise exception 'Account profile was not created. Please contact admin.'; end if;
  if coalesce(v_extra->>'phone_activated_at','')<>'' and v_active=false then
    raise exception 'This account is disabled. Please contact eParcel Admin.';
  end if;
  if v_digits='918128558182' then
    v_role:='super_admin';
  else
    select f.id into v_franchise_id from public.franchises f
    where f.active=true and right(regexp_replace(coalesce(f.phone,''),'[^0-9]','','g'),10)=right(v_digits,10)
    limit 1;
    if v_franchise_id is not null then v_role:='franchise'; end if;
  end if;
  update public.profiles
  set display_name=upper(trim(coalesce(p_display_name,''))),
      phone='+'||v_digits,role=v_role,active=true,franchise_id=v_franchise_id,
      extra=jsonb_set(coalesce(extra,'{}'::jsonb),'{phone_activated_at}',to_jsonb(now()::text),true),
      updated_at=now()
  where id=v_uid;
end;
$$;
revoke all on function public.activate_verified_phone_profile(text) from public, anon;
grant execute on function public.activate_verified_phone_profile(text) to authenticated;

-- Verify owner phone claims against the actual verified Auth user, not editable profile metadata.
create or replace function public.protect_single_super_admin()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_auth_phone text; v_confirmed timestamptz; v_auth_digits text; v_new_digits text;
begin
  select u.phone,u.phone_confirmed_at into v_auth_phone,v_confirmed from auth.users u where u.id=new.id;
  v_auth_digits := regexp_replace(coalesce(v_auth_phone,''), '[^0-9]', '', 'g');
  v_new_digits := regexp_replace(coalesce(new.phone,''), '[^0-9]', '', 'g');
  if new.role='super_admin' and not (v_auth_digits='918128558182' and v_confirmed is not null) then
    raise exception 'Only the verified owner mobile +91 8128558182 can be Super Admin.';
  end if;
  if v_new_digits='918128558182' and not (v_auth_digits='918128558182' and (v_confirmed is not null or (tg_op='INSERT' and new.role='customer' and new.active=false))) then
    raise exception 'Owner mobile number must be verified through phone OTP.';
  end if;
  if tg_op='UPDATE' and regexp_replace(coalesce(old.phone,''), '[^0-9]', '', 'g')='918128558182' then
    new.phone:='+918128558182'; new.role:='super_admin'; new.active:=true;
  end if;
  return new;
end;
$$;

revoke all on function public.protect_single_super_admin() from public, anon, authenticated;

-- Rate-limit anonymous phone-account existence lookups to reduce number enumeration.
create table if not exists private.phone_account_lookup_rate_limit (
  ip_hash text primary key,
  window_start timestamptz not null default now(),
  attempts integer not null default 0
);
revoke all on table private.phone_account_lookup_rate_limit from public, anon, authenticated;
create or replace function public.phone_account_exists(p_phone text)
returns boolean language plpgsql volatile security definer set search_path = ''
as $$
declare v_headers jsonb; v_ip text; v_attempts integer;
begin
  begin v_headers:=coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
  exception when others then v_headers:='{}'::jsonb; end;
  v_ip:=coalesce(v_headers->>'cf-connecting-ip',v_headers->>'x-real-ip',v_headers->>'x-forwarded-for');
  if v_ip is not null then
    insert into private.phone_account_lookup_rate_limit(ip_hash,window_start,attempts) values(md5(v_ip),now(),1)
    on conflict(ip_hash) do update set
      attempts=case when private.phone_account_lookup_rate_limit.window_start<now()-interval '1 hour' then 1 else private.phone_account_lookup_rate_limit.attempts+1 end,
      window_start=case when private.phone_account_lookup_rate_limit.window_start<now()-interval '1 hour' then now() else private.phone_account_lookup_rate_limit.window_start end
    returning attempts into v_attempts;
    if v_attempts>60 then return false; end if;
  end if;
  return exists(select 1 from public.profiles p join auth.users u on u.id=p.id
    where regexp_replace(coalesce(p.phone,''),'[^0-9]','','g')=regexp_replace(coalesce(p_phone,''),'[^0-9]','','g')
      and (p.active=true or (u.phone_confirmed_at is not null and coalesce(p.extra->>'phone_activated_at','')<>'')));
end;
$$;
revoke all on function public.phone_account_exists(text) from public;
grant execute on function public.phone_account_exists(text) to anon, authenticated;

-- One active franchise identity per normalized mobile number.
create unique index if not exists franchises_phone_last10_unique
on public.franchises (right(regexp_replace(phone, '[^0-9]', '', 'g'),10))
where phone is not null and length(regexp_replace(phone, '[^0-9]', '', 'g')) >= 10;

-- Profile identity and role fields are managed by the Auth trigger and Super Admin only.
drop policy if exists profiles_insert_pending_customer on public.profiles;
drop policy if exists profiles_admin_insert on public.profiles;
drop policy if exists profiles_update_self_limited on public.profiles;
