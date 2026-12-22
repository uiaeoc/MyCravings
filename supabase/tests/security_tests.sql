-- ════════════════════════════════════════════════════════════════════
-- My Cravings — Live security test suite
--
-- What it is: an end-to-end check of the security model (RLS + RPCs) that
-- runs against your REAL Supabase database. It is self-contained and runs
-- inside a single transaction that is ROLLED BACK at the end, so it leaves
-- no test users, products, carts or logs behind.
--
-- How to run:
--   • Supabase Dashboard → SQL Editor → paste this whole file → Run.
--   • If any check fails you get an error like
--       "FAIL [alice] ..." and nothing is committed.
--   • If everything passes you get a row:
--       ALL LIVE SECURITY TESTS PASSED
--     and NOTICE lines (in psql / `supabase db` output) beginning with PASS.
--
-- Requirements:
--   • Migrations 0001–0005 applied.
--   • Run as the database owner (`postgres`) — the SQL Editor does this.
--
-- Users created by this test (rolled back afterwards):
--   owner  aaaaaaaa-aaa4-4aaa-8aaa-0000000000a1  → promoted to admin
--   alice  bbbbbbbb-bbb4-4bbb-8bbb-0000000000a2  → normal user
--   bob    cccccccc-ccc4-4ccc-8ccc-0000000000a3  → normal user
--   carol  dddddddd-ddd4-4ddd-8ddd-0000000000a4  → normal user
-- ════════════════════════════════════════════════════════════════════

begin;

-- ── [0] Fixtures (as postgres, which bypasses RLS) ──────────────────
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-aaa4-4aaa-8aaa-0000000000a1', 'mc-owner@test.local', '{"username":"mc_owner"}'),
  ('bbbbbbbb-bbb4-4bbb-8bbb-0000000000a2', 'mc-alice@test.local', '{"username":"mc_alice"}'),
  ('cccccccc-ccc4-4ccc-8ccc-0000000000a3', 'mc-bob@test.local',   '{"username":"mc_bob"}'),
  ('dddddddd-ddd4-4ddd-8ddd-0000000000a4', 'mc-carol@test.local', '{"username":"mc_carol"}');

update public.profiles set role = 'admin' where id = 'aaaaaaaa-aaa4-4aaa-8aaa-0000000000a1';

-- A notification that belongs to bob — used to prove nobody else can read it.
insert into public.notifications (user_id, type, data)
values ('cccccccc-ccc4-4ccc-8ccc-0000000000a3', 'warning',
        '{"message_en":"Fixture","message_ar":"Fixture"}'::jsonb);

do $setup$
begin
  if not exists (
    select 1 from public.profiles
    where id = 'aaaaaaaa-aaa4-4aaa-8aaa-0000000000a1' and role = 'admin'
  ) then
    raise exception 'SETUP FAILED: owner was not promoted';
  end if;
  if (select role from public.profiles where id = 'bbbbbbbb-bbb4-4bbb-8bbb-0000000000a2') <> 'user' then
    raise exception 'SETUP FAILED: new accounts must default to role user';
  end if;
  raise notice 'SETUP OK: 4 test users created inside the transaction';
end
$setup$;

-- ════════════════════════════════════════════════════════════════════
-- [A] ANONYMOUS (not signed in)
-- ════════════════════════════════════════════════════════════════════
set local role anon;
select set_config('request.jwt.claims', '', true);

do $anon$
begin
  -- A1. No direct table access.
  begin
    perform count(*) from public.profiles;
    raise exception 'FAIL [anon] anonymous user could read profiles';
  exception when insufficient_privilege then
    raise notice 'PASS [anon] direct table access is denied';
  end;

  begin
    perform count(*) from public.products;
    raise exception 'FAIL [anon] anonymous user could read products';
  exception when insufficient_privilege then
    raise notice 'PASS [anon] products table is not readable anonymously';
  end;

  -- A2. No admin RPC.
  begin
    perform public.admin_dashboard_stats();
    raise exception 'FAIL [anon] anonymous user could call admin_dashboard_stats';
  exception when insufficient_privilege then
    raise notice 'PASS [anon] admin RPCs are not executable anonymously';
  end;

  -- A3. The one public helper works (pre-registration username check).
  if public.is_username_available('mc_alice') is not false then
    raise exception 'FAIL [anon] is_username_available reported a taken username as free';
  end if;
  if public.is_username_available('mc_someone_new') is not true then
    raise exception 'FAIL [anon] is_username_available reported a free username as taken';
  end if;
  raise notice 'PASS [anon] is_username_available works for pre-registration checks';
end
$anon$;

reset role;

-- Everything below runs as a signed-in user, like PostgREST does.
set local role authenticated;

-- ════════════════════════════════════════════════════════════════════
-- [B] ADMIN (owner) — legitimate admin operations must work
-- ════════════════════════════════════════════════════════════════════
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaa4-4aaa-8aaa-0000000000a1","role":"authenticated","aud":"authenticated","email":"mc-owner@test.local"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaa4-4aaa-8aaa-0000000000a1', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.email', 'mc-owner@test.local', true);

do $owner_a$
declare
  v_owner   constant uuid := 'aaaaaaaa-aaa4-4aaa-8aaa-0000000000a1';
  v_product constant uuid := '99999999-9994-4999-8999-0000000000b1';
  v_n       integer;
begin
  insert into public.products (id, name_en, name_ar, description_en, description_ar, image_url, created_by)
  values (v_product, 'Security Test Brownie', 'براوني اختبار', 'Created by the security test suite.',
          'أُنشئ بواسطة اختبار الأمان.', 'https://example.com/security-test.jpg', v_owner);

  select count(*) into v_n from public.admin_actions
  where action = 'product_created' and target_id = v_product and admin_id = v_owner;
  if v_n <> 1 then
    raise exception 'FAIL [owner] admin catalog action was not recorded in admin_actions';
  end if;
  raise notice 'PASS [owner] admin can add products and the action is logged';

  -- An admin cannot restrict/disable themselves (lock-out guard).
  begin
    perform public.admin_set_user_status(v_owner, true, false);
    raise exception 'FAIL [owner] admin was allowed to restrict their own account';
  exception when others then
    if sqlerrm not like '%CANNOT_TARGET_SELF%' then raise; end if;
    raise notice 'PASS [owner] admin cannot target their own account';
  end;
end
$owner_a$;

-- ════════════════════════════════════════════════════════════════════
-- [C] ALICE (normal user) — every attempt to exceed her role must fail
-- ════════════════════════════════════════════════════════════════════
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbb4-4bbb-8bbb-0000000000a2","role":"authenticated","aud":"authenticated","email":"mc-alice@test.local"}', true);
select set_config('request.jwt.claim.sub', 'bbbbbbbb-bbb4-4bbb-8bbb-0000000000a2', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.email', 'mc-alice@test.local', true);

do $alice_a$
declare
  v_alice   constant uuid := 'bbbbbbbb-bbb4-4bbb-8bbb-0000000000a2';
  v_bob     constant uuid := 'cccccccc-ccc4-4ccc-8ccc-0000000000a3';
  v_carol   constant uuid := 'dddddddd-ddd4-4ddd-8ddd-0000000000a4';
  v_product constant uuid := '99999999-9994-4999-8999-0000000000b1';
  v_rows    integer;
  v_n       integer;
  v_req     uuid;
begin
  -- C1. Promote herself to admin → column privilege denied.
  begin
    update public.profiles set role = 'admin' where id = v_alice;
    raise exception 'FAIL [alice] she was allowed to change her own role';
  exception when insufficient_privilege then
    raise notice 'PASS [alice] cannot change her own role to admin';
  end;
  if (select role from public.profiles where id = v_alice) <> 'user' then
    raise exception 'FAIL [alice] her role changed after the attempt';
  end if;

  -- C2. Admin RPCs.
  begin
    perform public.admin_dashboard_stats();
    raise exception 'FAIL [alice] admin_dashboard_stats was callable';
  exception when others then
    if sqlerrm not like '%ADMIN_ONLY%' then raise; end if;
    raise notice 'PASS [alice] admin_dashboard_stats is admin-only';
  end;

  begin
    perform * from public.admin_list_users('', 25, 0);
    raise exception 'FAIL [alice] admin_list_users was callable';
  exception when others then
    if sqlerrm not like '%ADMIN_ONLY%' then raise; end if;
    raise notice 'PASS [alice] admin_list_users is admin-only';
  end;

  begin
    perform public.admin_reorder_categories(array[
      '11111111-1111-4111-8111-111111111101', '11111111-1111-4111-8111-111111111102',
      '11111111-1111-4111-8111-111111111103', '11111111-1111-4111-8111-111111111104',
      '11111111-1111-4111-8111-111111111105', '11111111-1111-4111-8111-111111111106'
    ]::uuid[]);
    raise exception 'FAIL [alice] admin_reorder_categories was callable';
  exception when others then
    if sqlerrm not like '%ADMIN_ONLY%' then raise; end if;
    raise notice 'PASS [alice] admin category management is admin-only';
  end;

  -- C3. Admin data is not readable.
  select count(*) into v_n from public.admin_actions;
  if v_n <> 0 then
    raise exception 'FAIL [alice] she can read admin_actions (% rows)', v_n;
  end if;
  raise notice 'PASS [alice] admin_actions are hidden from normal users';

  -- C4. Catalog write protection.
  begin
    insert into public.products (name_en, name_ar, image_url, created_by)
    values ('Rogue product', 'منتج', 'https://example.com/rogue.jpg', v_alice);
    raise exception 'FAIL [alice] she inserted a product directly';
  exception when insufficient_privilege then
    raise notice 'PASS [alice] cannot add a product through the API';
  end;

  update public.products set name_en = 'Hijacked' where id = v_product;
  get diagnostics v_rows = row_count;
  if v_rows <> 0 then
    raise exception 'FAIL [alice] she updated a product (% rows)', v_rows;
  end if;

  delete from public.products where id = v_product;
  get diagnostics v_rows = row_count;
  if v_rows <> 0 then
    raise exception 'FAIL [alice] she deleted a product (% rows)', v_rows;
  end if;
  raise notice 'PASS [alice] cannot edit or delete products';

  begin
    insert into public.categories (name_en, name_ar, icon, sort_order)
    values ('Rogue', 'تصنيف', 'Gift', 99);
    raise exception 'FAIL [alice] she inserted a category directly';
  exception when insufficient_privilege then
    raise notice 'PASS [alice] cannot add categories through the API';
  end;

  -- C5. Profile ownership.
  update public.profiles set bio = 'Hacked by alice' where id = v_bob;
  get diagnostics v_rows = row_count;
  if v_rows <> 0 then
    raise exception 'FAIL [alice] she modified bob''s profile (% rows)', v_rows;
  end if;
  raise notice 'PASS [alice] cannot modify another user''s profile';

  update public.profiles
     set bio = 'Sweet tooth. Security test bio.', privacy = 'public'
   where id = v_alice;
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'FAIL [alice] she could not update her own profile (% rows)', v_rows;
  end if;
  raise notice 'PASS [alice] can still edit her own profile';

  update public.profiles set username = 'taken_by_alice' where id = v_bob;
  get diagnostics v_rows = row_count;
  if v_rows <> 0 then
    raise exception 'FAIL [alice] she renamed bob (% rows)', v_rows;
  end if;

  -- C6. Notifications of other users.
  select count(*) into v_n from public.notifications where user_id <> v_alice;
  if v_n <> 0 then
    raise exception 'FAIL [alice] she can read other users'' notifications (% rows)', v_n;
  end if;

  update public.notifications set read_at = now() where user_id = v_bob;
  get diagnostics v_rows = row_count;
  if v_rows <> 0 then
    raise exception 'FAIL [alice] she marked bob''s notifications as read (% rows)', v_rows;
  end if;
  raise notice 'PASS [alice] cannot read or touch other users'' notifications';

  -- C7. Friendships: request, duplicate, self.
  v_req := public.send_friend_request('mc_bob');
  if v_req is null then
    raise exception 'FAIL [alice] friend request was not created';
  end if;

  begin
    perform public.send_friend_request('mc_bob');
    raise exception 'FAIL [alice] a duplicate friend request was accepted';
  exception when others then
    if sqlerrm not like '%REQUEST_EXISTS%' then raise; end if;
    raise notice 'PASS [alice] duplicate friend request rejected';
  end;

  begin
    perform public.send_friend_request('mc_alice');
    raise exception 'FAIL [alice] she sent a friend request to herself';
  exception when others then
    if sqlerrm not like '%SELF_ACTION%' then raise; end if;
    raise notice 'PASS [alice] self friend request rejected';
  end;

  -- C8. Carts require an ACCEPTED friendship.
  begin
    perform public.create_cart(v_bob, 'While still pending', jsonb_build_array(jsonb_build_object('product_id', v_product, 'quantity', 1)));
    raise exception 'FAIL [alice] she sent a cart to a pending friend request';
  exception when others then
    if sqlerrm not like '%NOT_FRIENDS%' then raise; end if;
    raise notice 'PASS [alice] cannot send a cart while the request is still pending';
  end;

  begin
    perform public.create_cart(v_carol, 'To a stranger', jsonb_build_array(jsonb_build_object('product_id', v_product, 'quantity', 1)));
    raise exception 'FAIL [alice] she sent a cart to a non-friend';
  exception when others then
    if sqlerrm not like '%NOT_FRIENDS%' then raise; end if;
    raise notice 'PASS [alice] cannot send a cart to a non-friend';
  end;
end
$alice_a$;

-- ════════════════════════════════════════════════════════════════════
-- [D] BOB — accepts the friend request
-- ════════════════════════════════════════════════════════════════════
select set_config('request.jwt.claims', '{"sub":"cccccccc-ccc4-4ccc-8ccc-0000000000a3","role":"authenticated","aud":"authenticated","email":"mc-bob@test.local"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-ccc4-4ccc-8ccc-0000000000a3', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.email', 'mc-bob@test.local', true);

do $bob_a$
declare
  v_alice constant uuid := 'bbbbbbbb-bbb4-4bbb-8bbb-0000000000a2';
  v_bob   constant uuid := 'cccccccc-ccc4-4ccc-8ccc-0000000000a3';
  v_req   uuid;
  v_rows  integer;
  v_n     integer;
begin
  select id into v_req
  from public.friend_requests
  where requester_id = v_alice and addressee_id = v_bob and status = 'pending'
  limit 1;
  if v_req is null then
    raise exception 'FAIL [bob] could not see the incoming friend request';
  end if;
  raise notice 'PASS [bob] can see the friend request addressed to him';

  perform public.respond_friend_request(v_req, true);
  if not exists (
    select 1 from public.friendships
    where (user1_id = v_alice and user2_id = v_bob) or (user1_id = v_bob and user2_id = v_alice)
  ) then
    raise exception 'FAIL [bob] friendship was not created after accepting';
  end if;
  raise notice 'PASS [bob] accepting creates a real mutual friendship';

  -- Notifications isolation (bob has the fixture warning + his own events).
  select count(*) into v_n from public.notifications where user_id <> v_bob;
  if v_n <> 0 then
    raise exception 'FAIL [bob] he can read other users'' notifications (% rows)', v_n;
  end if;
  if (select count(*) from public.notifications where user_id = v_bob and read_at is null) < 1 then
    raise exception 'FAIL [bob] he cannot see his own unread notifications';
  end if;
  raise notice 'PASS [bob] sees only his own notifications';

  -- Bob cannot edit alice's profile either.
  update public.profiles set bio = 'Hacked by bob' where id = v_alice;
  get diagnostics v_rows = row_count;
  if v_rows <> 0 then
    raise exception 'FAIL [bob] he modified alice''s profile (% rows)', v_rows;
  end if;
  raise notice 'PASS [bob] cannot modify another user''s profile';
end
$bob_a$;

-- ════════════════════════════════════════════════════════════════════
-- [E] ALICE — now that they are friends, sending a cart works
-- ════════════════════════════════════════════════════════════════════
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbb4-4bbb-8bbb-0000000000a2","role":"authenticated","aud":"authenticated","email":"mc-alice@test.local"}', true);
select set_config('request.jwt.claim.sub', 'bbbbbbbb-bbb4-4bbb-8bbb-0000000000a2', true);

do $alice_b$
declare
  v_bob     constant uuid := 'cccccccc-ccc4-4ccc-8ccc-0000000000a3';
  v_carol   constant uuid := 'dddddddd-ddd4-4ddd-8ddd-0000000000a4';
  v_product constant uuid := '99999999-9994-4999-8999-0000000000b1';
  v_cart    uuid;
begin
  v_cart := public.create_cart(
    v_bob,
    'Security test cart',
    jsonb_build_array(jsonb_build_object('product_id', v_product, 'quantity', 2))
  );
  if v_cart is null then
    raise exception 'FAIL [alice] cart was not created for an accepted friend';
  end if;
  -- Hand the id to the later blocks so carol can attempt to answer the REAL cart.
  perform set_config('mc_test.cart_id', v_cart::text, true);
  raise notice 'PASS [alice] can send a cart to an accepted friend';

  -- Carol is still not her friend.
  begin
    perform public.create_cart(v_carol, 'Still a stranger', jsonb_build_array(jsonb_build_object('product_id', v_product, 'quantity', 1)));
    raise exception 'FAIL [alice] she sent a cart to a non-friend after becoming friends with bob';
  exception when others then
    if sqlerrm not like '%NOT_FRIENDS%' then raise; end if;
    raise notice 'PASS [alice] non-friends still cannot receive carts';
  end;
end
$alice_b$;

-- ════════════════════════════════════════════════════════════════════
-- [F] CAROL — a stranger must not see or touch the cart
-- ════════════════════════════════════════════════════════════════════
select set_config('request.jwt.claims', '{"sub":"dddddddd-ddd4-4ddd-8ddd-0000000000a4","role":"authenticated","aud":"authenticated","email":"mc-carol@test.local"}', true);
select set_config('request.jwt.claim.sub', 'dddddddd-ddd4-4ddd-8ddd-0000000000a4', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.email', 'mc-carol@test.local', true);

do $carol_a$
declare
  v_cart uuid;
  v_n    integer;
begin
  select count(*) into v_n from public.carts;
  if v_n <> 0 then
    raise exception 'FAIL [carol] she can read carts she is not part of (% rows)', v_n;
  end if;

  select count(*) into v_n from public.cart_items;
  if v_n <> 0 then
    raise exception 'FAIL [carol] she can read cart items she is not part of (% rows)', v_n;
  end if;
  raise notice 'PASS [carol] carts and cart items of other users are invisible';

  -- Carol cannot see the cart row (it is filtered by RLS) but the id was
  -- handed over by the test harness: the RPC itself must reject her.
  v_cart := nullif(current_setting('mc_test.cart_id', true), '')::uuid;
  if v_cart is null then
    raise exception 'SETUP FAILED [carol] cart id was not passed between test blocks';
  end if;

  begin
    perform public.respond_cart(v_cart, true);
    raise exception 'FAIL [carol] she could respond to someone else''s cart';
  exception when others then
    if sqlerrm not like '%NOT_ALLOWED%' then raise; end if;
    raise notice 'PASS [carol] cannot respond to a cart that is not hers';
  end;

  begin
    perform public.complete_cart(v_cart);
    raise exception 'FAIL [carol] she could complete someone else''s cart';
  exception when others then
    if sqlerrm not like '%NOT_ALLOWED%' then raise; end if;
    raise notice 'PASS [carol] cannot complete a cart that is not hers';
  end;

  select count(*) into v_n from public.notifications where user_id <> 'dddddddd-ddd4-4ddd-8ddd-0000000000a4';
  if v_n <> 0 then
    raise exception 'FAIL [carol] she can read other users'' notifications (% rows)', v_n;
  end if;
  raise notice 'PASS [carol] notifications of other users are invisible';
end
$carol_a$;

-- ════════════════════════════════════════════════════════════════════
-- [G] BOB — accepts the cart; only the recipient can respond, only once
-- ════════════════════════════════════════════════════════════════════
select set_config('request.jwt.claims', '{"sub":"cccccccc-ccc4-4ccc-8ccc-0000000000a3","role":"authenticated","aud":"authenticated","email":"mc-bob@test.local"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-ccc4-4ccc-8ccc-0000000000a3', true);

do $bob_b$
declare
  v_bob   constant uuid := 'cccccccc-ccc4-4ccc-8ccc-0000000000a3';
  v_cart  uuid;
  v_n     integer;
begin
  select count(*) into v_n from public.carts where recipient_id = v_bob;
  if v_n <> 1 then
    raise exception 'FAIL [bob] expected exactly 1 received cart, found %', v_n;
  end if;
  select id into v_cart from public.carts where recipient_id = v_bob limit 1;

  select count(*) into v_n from public.cart_items where cart_id = v_cart;
  if v_n <> 1 then
    raise exception 'FAIL [bob] he cannot read the items of his own cart';
  end if;

  perform public.respond_cart(v_cart, true);
  if (select status from public.carts where id = v_cart) <> 'accepted' then
    raise exception 'FAIL [bob] cart status did not change to accepted';
  end if;
  raise notice 'PASS [bob] recipient can accept his cart';

  begin
    perform public.respond_cart(v_cart, false);
    raise exception 'FAIL [bob] he could respond to the same cart twice';
  exception when others then
    if sqlerrm not like '%INVALID_STATUS%' then raise; end if;
    raise notice 'PASS [bob] a cart can only be answered once';
  end;
end
$bob_b$;

-- ════════════════════════════════════════════════════════════════════
-- [H] ALICE — the sender cannot answer her own cart; either party can complete
-- ════════════════════════════════════════════════════════════════════
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbb4-4bbb-8bbb-0000000000a2","role":"authenticated","aud":"authenticated","email":"mc-alice@test.local"}', true);
select set_config('request.jwt.claim.sub', 'bbbbbbbb-bbb4-4bbb-8bbb-0000000000a2', true);

do $alice_c$
declare
  v_bob  constant uuid := 'cccccccc-ccc4-4ccc-8ccc-0000000000a3';
  v_cart uuid;
  v_n    integer;
begin
  select id into v_cart from public.carts
  where sender_id = 'bbbbbbbb-bbb4-4bbb-8bbb-0000000000a2' and recipient_id = v_bob
  limit 1;
  if v_cart is null then
    raise exception 'FAIL [alice] she cannot read her own sent cart';
  end if;

  begin
    perform public.respond_cart(v_cart, false);
    raise exception 'FAIL [alice] the sender answered her own cart';
  exception when others then
    if sqlerrm not like '%NOT_ALLOWED%' then raise; end if;
    raise notice 'PASS [alice] only the recipient can accept or decline a cart';
  end;

  select count(*) into v_n from public.notifications
  where user_id = 'bbbbbbbb-bbb4-4bbb-8bbb-0000000000a2' and type = 'cart_accepted';
  if v_n < 1 then
    raise exception 'FAIL [alice] she did not receive the cart accepted notification';
  end if;

  perform public.complete_cart(v_cart);
  if (select status from public.carts where id = v_cart) <> 'completed' then
    raise exception 'FAIL [alice] cart did not move to completed';
  end if;
  raise notice 'PASS [alice] accepted cart can be marked completed by a participant';
end
$alice_c$;

-- ════════════════════════════════════════════════════════════════════
-- [I] ADMIN — dashboard, user management and warnings
-- ════════════════════════════════════════════════════════════════════
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaa4-4aaa-8aaa-0000000000a1","role":"authenticated","aud":"authenticated","email":"mc-owner@test.local"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaa4-4aaa-8aaa-0000000000a1', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.email', 'mc-owner@test.local', true);

do $owner_b$
declare
  v_alice constant uuid := 'bbbbbbbb-bbb4-4bbb-8bbb-0000000000a2';
  v_bob   constant uuid := 'cccccccc-ccc4-4ccc-8ccc-0000000000a3';
  v_stats jsonb;
  v_n     integer;
begin
  v_stats := public.admin_dashboard_stats();
  if v_stats is null or (v_stats ->> 'users')::int < 4 then
    raise exception 'FAIL [owner] dashboard stats are missing or wrong: %', v_stats;
  end if;
  if (v_stats ->> 'carts')::int < 1 or (v_stats ->> 'carts_completed')::int < 1 then
    raise exception 'FAIL [owner] dashboard cart counters are wrong: %', v_stats;
  end if;
  if jsonb_array_length(coalesce(v_stats -> 'recent_carts', '[]'::jsonb)) < 1 then
    raise exception 'FAIL [owner] dashboard recent_carts is empty';
  end if;
  raise notice 'PASS [owner] admin_dashboard_stats returns real aggregates';

  -- The dashboard exposes counters and display names only, never private notes/messages.
  if exists (
    select 1 from jsonb_array_elements(v_stats -> 'recent_carts') c
    where c ? 'note'
  ) then
    raise exception 'FAIL [owner] dashboard leaked private cart notes';
  end if;

  select count(*) into v_n from public.admin_list_users('mc_alice', 25, 0);
  if v_n <> 1 then
    raise exception 'FAIL [owner] admin_list_users search returned % rows for mc_alice', v_n;
  end if;
  raise notice 'PASS [owner] admin_list_users search works';

  -- Note: admins cannot read other users' notifications (by design), so here
  -- we verify the audit log; delivery is checked in the recipient's own block.
  perform public.admin_send_warning(v_bob, 'Please keep it friendly.', 'يرجى الالتزام باللطف.');
  select count(*) into v_n from public.admin_actions
  where action = 'warning_sent' and target_user_id = v_bob
    and details ->> 'message_en' = 'Please keep it friendly.';
  if v_n <> 1 then
    raise exception 'FAIL [owner] warning was not recorded in admin_actions';
  end if;
  raise notice 'PASS [owner] sending a warning is audit-logged';

  -- Restricted users can browse but cannot perform social actions.
  perform public.admin_set_user_status(v_alice, true, false);
  if not (select is_restricted from public.profiles where id = v_alice) then
    raise exception 'FAIL [owner] restriction was not applied';
  end if;
  select count(*) into v_n from public.admin_actions
  where action = 'user_status_updated' and target_user_id = v_alice
    and (details ->> 'is_restricted')::boolean is true;
  if v_n <> 1 then
    raise exception 'FAIL [owner] status change was not recorded in admin_actions';
  end if;
  raise notice 'PASS [owner] restricting a user is applied and audit-logged';
end
$owner_b$;

-- ════════════════════════════════════════════════════════════════════
-- [I2] BOB — received the warning; cannot see anybody else's notifications
-- ════════════════════════════════════════════════════════════════════
select set_config('request.jwt.claims', '{"sub":"cccccccc-ccc4-4ccc-8ccc-0000000000a3","role":"authenticated","aud":"authenticated","email":"mc-bob@test.local"}', true);
select set_config('request.jwt.claim.sub', 'cccccccc-ccc4-4ccc-8ccc-0000000000a3', true);

do $bob_c$
declare
  v_bob constant uuid := 'cccccccc-ccc4-4ccc-8ccc-0000000000a3';
  v_n   integer;
begin
  select count(*) into v_n from public.notifications
  where user_id = v_bob and type = 'warning'
    and data ->> 'message_en' = 'Please keep it friendly.';
  if v_n <> 1 then
    raise exception 'FAIL [bob] the admin warning was not delivered to him';
  end if;

  select count(*) into v_n from public.notifications where user_id <> v_bob;
  if v_n <> 0 then
    raise exception 'FAIL [bob] he can read notifications addressed to other users';
  end if;
  raise notice 'PASS [bob] received the warning and sees nobody else''s notifications';
end
$bob_c$;

-- ════════════════════════════════════════════════════════════════════
-- [J] ALICE (restricted) — browsing is fine, social actions are blocked
-- ════════════════════════════════════════════════════════════════════
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbb4-4bbb-8bbb-0000000000a2","role":"authenticated","aud":"authenticated","email":"mc-alice@test.local"}', true);
select set_config('request.jwt.claim.sub', 'bbbbbbbb-bbb4-4bbb-8bbb-0000000000a2', true);

do $alice_d$
declare
  v_alice   constant uuid := 'bbbbbbbb-bbb4-4bbb-8bbb-0000000000a2';
  v_product constant uuid := '99999999-9994-4999-8999-0000000000b1';
begin
  if (select count(*) from public.products where id = v_product) <> 1 then
    raise exception 'FAIL [alice] a restricted user should still be able to browse';
  end if;

  if not exists (
    select 1 from public.notifications
    where user_id = v_alice and type = 'account_status' and (data ->> 'is_restricted')::boolean
  ) then
    raise exception 'FAIL [alice] the account status notification was not delivered to her';
  end if;
  raise notice 'PASS [alice] is notified about the restriction (only she can see it)';

  begin
    perform public.send_friend_request('mc_carol');
    raise exception 'FAIL [alice] a restricted user sent a friend request';
  exception when others then
    if sqlerrm not like '%ACCOUNT_RESTRICTED%' then raise; end if;
    raise notice 'PASS [alice] restricted account cannot send friend requests';
  end;

  begin
    insert into public.wishlists (user_id, product_id) values ('bbbbbbbb-bbb4-4bbb-8bbb-0000000000a2', v_product);
    raise exception 'FAIL [alice] a restricted user wrote to her wishlist';
  exception when insufficient_privilege then
    raise notice 'PASS [alice] restricted account cannot write to wishlists';
  end;
end
$alice_d$;

-- ════════════════════════════════════════════════════════════════════
-- [K] ADMIN — lift restriction, then delete a user (cascade + audit log)
-- ════════════════════════════════════════════════════════════════════
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaa4-4aaa-8aaa-0000000000a1","role":"authenticated","aud":"authenticated","email":"mc-owner@test.local"}', true);
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaa4-4aaa-8aaa-0000000000a1', true);
select set_config('request.jwt.claim.role', 'authenticated', true);
select set_config('request.jwt.claim.email', 'mc-owner@test.local', true);

do $owner_c$
declare
  v_carol constant uuid := 'dddddddd-ddd4-4ddd-8ddd-0000000000a4';
  v_alice constant uuid := 'bbbbbbbb-bbb4-4bbb-8bbb-0000000000a2';
  v_n     integer;
begin
  perform public.admin_set_user_status(v_alice, false, false);

  perform public.admin_delete_user(v_carol);

  if exists (select 1 from public.profiles where id = v_carol) then
    raise exception 'FAIL [owner] deleted user still has a profile';
  end if;
  select count(*) into v_n from public.admin_actions
  where action = 'user_deleted' and target_user_id = v_carol and admin_id = 'aaaaaaaa-aaa4-4aaa-8aaa-0000000000a1';
  if v_n <> 1 then
    raise exception 'FAIL [owner] user deletion was not recorded in admin_actions';
  end if;
  -- (auth.users is not readable by signed-in roles; the profile cascade is
  -- checked above and admin_delete_user removes the auth.users row itself.)
  raise notice 'PASS [owner] deleting a user cascades and is audit-logged';
end
$owner_c$;

-- ── Final report row ────────────────────────────────────────────────
select 'ALL LIVE SECURITY TESTS PASSED' as result,
       'No data was changed (the whole transaction is rolled back).' as note;

rollback;
