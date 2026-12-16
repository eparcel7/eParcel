-- Customer phone signup without SMS verification.
-- Unverified accounts are activated as Customer only; Super Admin and Franchise
-- roles continue to require a verified phone number.
create or replace function public.activate_verified_phone_profile(p_display_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_phone text;
  v_confirmed_at timestamptz;
  v_digits text;
  v_role text := 'customer';
  v_franchise_id text := null;
  v_extra jsonb;
  v_active boolean;
begin
  if v_uid is null then raise exception 'Sign in required.'; end if;
  select u.phone, u.phone_confirmed_at into v_phone, v_confirmed_at
  from auth.users u where u.id = v_uid;
  if v_phone is null then raise exception 'Mobile number is missing from this account.'; end if;
  v_digits := regexp_replace(v_phone, '[^0-9]', '', 'g');
  if length(v_digits) < 10 or length(v_digits) > 15 then raise exception 'Mobile number is invalid.'; end if;
  if v_digits = '918128558182' and v_confirmed_at is null then
    raise exception 'The Super Admin number must be verified before activation.';
  end if;
  select p.extra,p.active into v_extra,v_active from public.profiles p where p.id=v_uid;
  if not found then raise exception 'Account profile was not created. Please contact admin.'; end if;
  if coalesce(v_extra->>'phone_activated_at','') <> '' and v_active = false then
    raise exception 'This account is disabled. Please contact eParcel Admin.';
  end if;
  if v_confirmed_at is not null and v_digits = '918128558182' then
    v_role := 'super_admin';
  elsif v_confirmed_at is not null then
    select f.id into v_franchise_id from public.franchises f
    where f.active=true and right(regexp_replace(coalesce(f.phone,''),'[^0-9]','','g'),10)=right(v_digits,10)
    limit 1;
    if v_franchise_id is not null then v_role := 'franchise'; end if;
  end if;
  update public.profiles
  set display_name=upper(trim(coalesce(p_display_name,''))), phone='+'||v_digits,
      role=v_role, active=true, franchise_id=v_franchise_id,
      extra=jsonb_set(coalesce(extra,'{}'::jsonb),'{phone_activated_at}',to_jsonb(now()::text),true),
      updated_at=now()
  where id=v_uid;
end;
$function$;
revoke all on function public.activate_verified_phone_profile(text) from public,anon;
grant execute on function public.activate_verified_phone_profile(text) to authenticated;
