-- =============================================================================
-- معمار المنزل — 0011: منح الدور المسبق بالبريد الإلكتروني أيضاً
-- يسمح بتحديد مدير قبل دخوله سواء دخل بالجوال أو بالبريد.
-- =============================================================================

alter table private.pending_role_grants drop constraint pending_role_grants_pkey;
alter table private.pending_role_grants alter column phone drop not null;
alter table private.pending_role_grants
  add column id uuid not null default gen_random_uuid() primary key,
  add column email text check (email is null or email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  add constraint pending_role_grants_one_identifier check (num_nonnulls(phone, email) = 1);
create unique index pending_role_grants_phone_key on private.pending_role_grants (phone) where phone is not null;
create unique index pending_role_grants_email_key on private.pending_role_grants (email) where email is not null;

create or replace function private.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_phone text := nullif(regexp_replace(coalesce(new.phone, ''), '[^0-9]', '', 'g'), '');
  v_email text := nullif(lower(trim(coalesce(new.email, ''))), '');
  v_role public.app_role;
begin
  update private.pending_role_grants g
     set consumed_at = now()
   where g.consumed_at is null
     and ((v_phone is not null and g.phone = v_phone) or (v_email is not null and g.email = v_email))
  returning g.role into v_role;
  v_role := coalesce(v_role, 'customer');

  insert into public.profiles (id, phone, email, full_name, role)
  values (
    new.id,
    nullif(new.phone, ''),
    v_email,
    nullif(left(new.raw_user_meta_data ->> 'full_name', 120), ''),
    v_role
  )
  on conflict (id) do nothing;

  if v_role <> 'customer' then
    insert into public.activity_logs (actor_id, actor_role, action, entity_type, entity_id, metadata)
    values (new.id, v_role, 'role.granted_on_signup', 'profile', new.id, jsonb_build_object('role', v_role));
  end if;
  return new;
end;
$$;
