-- ════════════════════════════════════════════════════════════════════
-- My Cravings — Initial admin setup
--
-- 1. Deploy the app and register your personal account from the UI
--    (choose the username you want, e.g. "owner").
-- 2. Open this file in the Supabase Dashboard → SQL Editor.
-- 3. Replace CHANGE_ME below with your username, then Run.
--
-- This is the ONLY place where the admin role is assigned. The role
-- column cannot be written by any browser/API client: table privileges
-- only allow authenticated users to update (username, bio, avatar_url,
-- privacy) on their own profile row.
-- ════════════════════════════════════════════════════════════════════

do $$
declare
  v_username text := 'uiaeoc';
  v_count integer;
begin
  update public.profiles
     set role = 'admin'
   where lower(username) = lower(btrim(v_username));

  get diagnostics v_count = row_count;

  if v_count = 0 then
    raise exception 'No profile found with username "%". Register the account in the app first, then retry.', v_username;
  end if;

  raise notice 'Done: "%" is now an administrator.', v_username;
end;
$$;

-- Verify:
select p.username, p.role, p.created_at
from public.profiles p
where p.role = 'admin'
order by p.created_at;
