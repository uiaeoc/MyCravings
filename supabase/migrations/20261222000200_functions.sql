-- ════════════════════════════════════════════════════════════════════
-- My Cravings — 0002: Business logic (SECURITY DEFINER functions/RPCs)
--
-- Every write that touches more than one table, or that must enforce a
-- rule the client cannot be trusted with, goes through these functions.
-- All of them validate auth.uid() themselves.
-- Errors are raised with stable machine-readable codes (e.g. 'NOT_FRIENDS')
-- which the frontend maps to translated messages.
-- ════════════════════════════════════════════════════════════════════

-- ── Role / relationship helpers (used by RLS and RPCs) ──────────────
create or replace function public.is_admin(p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = p_user_id and p.role = 'admin' and p.is_disabled = false
  );
$$;

create or replace function public.is_account_active(p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = p_user_id and p.is_disabled = false
  );
$$;

-- "Social" actions (carts, friend requests, wishlist) require an active,
-- non-restricted account. Disabled > restricted > normal.
create or replace function public.can_social(p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = p_user_id and p.is_disabled = false and p.is_restricted = false
  );
$$;

create or replace function public.are_friends(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.friendships f
    where f.user1_id = least(p_a, p_b) and f.user2_id = greatest(p_a, p_b)
  );
$$;

create or replace function public.require_admin()
returns uuid
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  if not public.is_admin(v_uid) then
    raise exception 'ADMIN_ONLY';
  end if;
  return v_uid;
end;
$$;

-- Internal: raise the right error for a user who may not perform social actions.
create or replace function public.assert_can_social(p_user_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_disabled boolean;
begin
  select p.is_disabled into v_disabled from public.profiles p where p.id = p_user_id;
  if not found then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  if v_disabled then
    raise exception 'ACCOUNT_DISABLED';
  end if;
  if not public.can_social(p_user_id) then
    raise exception 'ACCOUNT_RESTRICTED';
  end if;
end;
$$;

-- ── New auth user → profile ─────────────────────────────────────────
-- Username comes from sign-up metadata (validated) or is generated for OAuth.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_meta_username text;
  v_base text;
  v_username text;
  v_attempt integer := 0;
  v_avatar text;
begin
  v_meta_username := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'username', '')), '');
  v_avatar := nullif(coalesce(
    new.raw_user_meta_data ->> 'avatar_url',
    new.raw_user_meta_data ->> 'picture',
    ''
  ), '');

  if v_meta_username is not null and v_meta_username ~ '^[A-Za-z0-9_]{3,20}$' then
    v_username := v_meta_username;
  else
    v_base := lower(regexp_replace(split_part(coalesce(new.email, ''), '@', 1), '[^a-z0-9_]', '', 'g'));
    if char_length(v_base) < 3 then
      v_base := 'craver';
    end if;
    v_base := left(v_base, 14);
    v_username := v_base;
    while exists (select 1 from public.profiles p where lower(p.username) = lower(v_username)) loop
      v_attempt := v_attempt + 1;
      v_username := v_base || '_' || substr(md5(random()::text || v_attempt::text || clock_timestamp()::text), 1, 4);
    end loop;
  end if;

  begin
    insert into public.profiles (id, username, avatar_url)
    values (new.id, v_username, left(v_avatar, 500));
  exception
    when unique_violation then
      raise exception 'USERNAME_TAKEN';
  end;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ── Account / profile RPCs ──────────────────────────────────────────

-- Public (pre-signup) check used by the registration form.
create or replace function public.is_username_available(p_username text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(p_username, '') ~ '^[A-Za-z0-9_]{3,20}$'
     and not exists (
       select 1 from public.profiles p where lower(p.username) = lower(coalesce(p_username, ''))
     );
$$;

-- Safe profile lookup: enforces privacy for "friends only" accounts without
-- exposing the full row to strangers.
create or replace function public.get_profile(p_username text)
returns table (
  id uuid,
  username text,
  bio text,
  avatar_url text,
  privacy text,
  created_at timestamptz,
  is_self boolean,
  is_friend boolean,
  relation text,
  wishlist_visible boolean,
  bio_visible boolean
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_target public.profiles%rowtype;
  v_is_friend boolean;
  v_relation text;
  v_bio_visible boolean;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  if not public.is_account_active(v_uid) then
    raise exception 'ACCOUNT_DISABLED';
  end if;

  select * into v_target
  from public.profiles p
  where lower(p.username) = lower(btrim(coalesce(p_username, '')))
  limit 1;

  if not found or v_target.is_disabled then
    raise exception 'USER_NOT_FOUND';
  end if;

  v_is_friend := public.are_friends(v_uid, v_target.id);
  v_bio_visible := v_target.id = v_uid or v_target.privacy = 'public' or v_is_friend;

  if v_target.id = v_uid then
    v_relation := 'self';
  elsif v_is_friend then
    v_relation := 'friend';
  elsif exists (
    select 1 from public.friend_requests fr
    where fr.status = 'pending' and fr.requester_id = v_target.id and fr.addressee_id = v_uid
  ) then
    v_relation := 'incoming';
  elsif exists (
    select 1 from public.friend_requests fr
    where fr.status = 'pending' and fr.requester_id = v_uid and fr.addressee_id = v_target.id
  ) then
    v_relation := 'outgoing';
  else
    v_relation := 'none';
  end if;

  return query
  select
    v_target.id,
    v_target.username,
    case when v_bio_visible then v_target.bio else null end,
    v_target.avatar_url,
    v_target.privacy,
    v_target.created_at,
    (v_target.id = v_uid),
    v_is_friend,
    v_relation,
    (v_target.id = v_uid or v_target.privacy = 'public' or v_is_friend),
    v_bio_visible;
end;
$$;

create or replace function public.get_my_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  if not public.is_account_active(v_uid) then
    raise exception 'ACCOUNT_DISABLED';
  end if;
  return jsonb_build_object(
    'wishlist_count', (select count(*) from public.wishlists w where w.user_id = v_uid),
    'friends_count', (select count(*) from public.friendships f where v_uid in (f.user1_id, f.user2_id)),
    'carts_sent', (select count(*) from public.carts c where c.sender_id = v_uid),
    'carts_received', (select count(*) from public.carts c where c.recipient_id = v_uid)
  );
end;
$$;

-- ── Friends system ──────────────────────────────────────────────────

create or replace function public.search_users(p_query text)
returns table (
  id uuid,
  username text,
  avatar_url text,
  privacy text,
  relation text
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_q text := btrim(coalesce(p_query, ''));
  v_like text;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  if not public.is_account_active(v_uid) then
    raise exception 'ACCOUNT_DISABLED';
  end if;
  if char_length(v_q) < 2 then
    return;
  end if;

  v_like := '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';

  return query
  select
    p.id,
    p.username,
    p.avatar_url,
    p.privacy,
    case
      when p.id = v_uid then 'self'
      when public.are_friends(v_uid, p.id) then 'friend'
      when exists (
        select 1 from public.friend_requests fr
        where fr.status = 'pending' and fr.requester_id = p.id and fr.addressee_id = v_uid
      ) then 'incoming'
      when exists (
        select 1 from public.friend_requests fr
        where fr.status = 'pending' and fr.requester_id = v_uid and fr.addressee_id = p.id
      ) then 'outgoing'
      else 'none'
    end as relation
  from public.profiles p
  where p.is_disabled = false
    and p.id <> v_uid
    and p.username ilike v_like escape '\'
  order by (lower(p.username) = lower(v_q)) desc, p.username asc
  limit 20;
end;
$$;

-- Pending requests with the other person's public card, in both directions.
create or replace function public.list_friend_requests()
returns table (
  id uuid,
  direction text,
  status text,
  created_at timestamptz,
  user_id uuid,
  username text,
  avatar_url text,
  bio text
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  if not public.is_account_active(v_uid) then
    raise exception 'ACCOUNT_DISABLED';
  end if;
  return query
  select
    fr.id,
    case when fr.addressee_id = v_uid then 'incoming' else 'outgoing' end,
    fr.status,
    fr.created_at,
    p.id,
    p.username,
    p.avatar_url,
    p.bio
  from public.friend_requests fr
  join public.profiles p
    on p.id = case when fr.addressee_id = v_uid then fr.requester_id else fr.addressee_id end
  where fr.status = 'pending'
    and (fr.addressee_id = v_uid or fr.requester_id = v_uid)
  order by fr.created_at desc;
end;
$$;

create or replace function public.list_friends()
returns table (
  id uuid,
  username text,
  avatar_url text,
  bio text,
  friends_since timestamptz
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  if not public.is_account_active(v_uid) then
    raise exception 'ACCOUNT_DISABLED';
  end if;
  return query
  select p.id, p.username, p.avatar_url, p.bio, f.created_at
  from public.friendships f
  join public.profiles p
    on p.id = case when f.user1_id = v_uid then f.user2_id else f.user1_id end
  where v_uid in (f.user1_id, f.user2_id)
  order by f.created_at desc;
end;
$$;

create or replace function public.send_friend_request(p_username text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_target public.profiles%rowtype;
  v_actor text;
  v_request_id uuid;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  perform public.assert_can_social(v_uid);

  select * into v_target
  from public.profiles p
  where lower(p.username) = lower(btrim(coalesce(p_username, '')))
  limit 1;

  if not found or v_target.is_disabled then
    raise exception 'USER_NOT_FOUND';
  end if;
  if v_target.id = v_uid then
    raise exception 'SELF_ACTION';
  end if;
  if public.are_friends(v_uid, v_target.id) then
    raise exception 'ALREADY_FRIENDS';
  end if;
  if exists (
    select 1 from public.friend_requests fr
    where fr.status = 'pending'
      and least(fr.requester_id, fr.addressee_id) = least(v_uid, v_target.id)
      and greatest(fr.requester_id, fr.addressee_id) = greatest(v_uid, v_target.id)
  ) then
    raise exception 'REQUEST_EXISTS';
  end if;

  select p.username into v_actor from public.profiles p where p.id = v_uid;

  begin
    insert into public.friend_requests (requester_id, addressee_id)
    values (v_uid, v_target.id)
    returning id into v_request_id;
  exception
    when unique_violation then
      raise exception 'REQUEST_EXISTS';
  end;

  insert into public.notifications (user_id, type, data)
  values (
    v_target.id,
    'friend_request',
    jsonb_build_object('request_id', v_request_id, 'actor_id', v_uid, 'actor_username', v_actor)
  );

  insert into public.activity_logs (user_id, actor_id, type, data) values
    (v_uid, v_uid, 'friend_request_sent', jsonb_build_object('request_id', v_request_id, 'target_username', v_target.username)),
    (v_target.id, v_uid, 'friend_request_received', jsonb_build_object('request_id', v_request_id, 'actor_username', v_actor));

  return v_request_id;
end;
$$;

create or replace function public.respond_friend_request(p_request_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_req public.friend_requests%rowtype;
  v_actor text;
  v_requester text;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  if not public.is_account_active(v_uid) then
    raise exception 'ACCOUNT_DISABLED';
  end if;

  select * into v_req from public.friend_requests fr where fr.id = p_request_id for update;
  if not found then
    raise exception 'REQUEST_NOT_FOUND';
  end if;
  if v_req.addressee_id <> v_uid then
    raise exception 'NOT_ALLOWED';
  end if;
  if v_req.status <> 'pending' then
    raise exception 'INVALID_STATUS';
  end if;

  select p.username into v_actor from public.profiles p where p.id = v_uid;
  select p.username into v_requester from public.profiles p where p.id = v_req.requester_id;

  if coalesce(p_accept, false) then
    update public.friend_requests
      set status = 'accepted', responded_at = now()
      where id = v_req.id;

    insert into public.friendships (user1_id, user2_id)
    values (least(v_uid, v_req.requester_id), greatest(v_uid, v_req.requester_id))
    on conflict do nothing;

    insert into public.notifications (user_id, type, data)
    values (
      v_req.requester_id,
      'friend_accepted',
      jsonb_build_object('request_id', v_req.id, 'actor_id', v_uid, 'actor_username', v_actor)
    );

    insert into public.activity_logs (user_id, actor_id, type, data) values
      (v_req.requester_id, v_uid, 'friend_request_accepted', jsonb_build_object('actor_username', v_actor)),
      (v_uid, v_req.requester_id, 'friend_accepted', jsonb_build_object('actor_username', v_requester));
  else
    update public.friend_requests
      set status = 'declined', responded_at = now()
      where id = v_req.id;

    insert into public.activity_logs (user_id, actor_id, type, data)
    values (v_uid, v_req.requester_id, 'friend_request_declined', jsonb_build_object('actor_username', v_requester));
  end if;
end;
$$;

create or replace function public.cancel_friend_request(p_request_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_req public.friend_requests%rowtype;
  v_target text;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  select * into v_req from public.friend_requests fr where fr.id = p_request_id for update;
  if not found then
    raise exception 'REQUEST_NOT_FOUND';
  end if;
  if v_req.requester_id <> v_uid then
    raise exception 'NOT_ALLOWED';
  end if;
  if v_req.status <> 'pending' then
    raise exception 'INVALID_STATUS';
  end if;

  update public.friend_requests
    set status = 'cancelled', responded_at = now()
    where id = v_req.id;

  select p.username into v_target from public.profiles p where p.id = v_req.addressee_id;

  -- The invitation no longer exists, so remove its actionable notification
  -- from the recipient's notification center.
  delete from public.notifications n
  where n.user_id = v_req.addressee_id
    and n.type = 'friend_request'
    and n.data ->> 'request_id' = v_req.id::text;

  insert into public.activity_logs (user_id, actor_id, type, data)
  values (v_uid, v_uid, 'friend_request_cancelled', jsonb_build_object('target_username', v_target));
end;
$$;

-- ── Carts ───────────────────────────────────────────────────────────

-- Atomically create a cart with its items and notify the recipient.
-- p_items: [{ "product_id": "<uuid>", "quantity": 2 }, ...]
create or replace function public.create_cart(p_recipient uuid, p_note text, p_items jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_cart_id uuid;
  v_element jsonb;
  v_product_id uuid;
  v_qty integer;
  v_items_count integer := 0;
  v_units_count integer := 0;
  v_actor text;
  v_actor_id uuid;
  v_recipient public.profiles%rowtype;
  v_note text := coalesce(btrim(p_note), '');
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  perform public.assert_can_social(v_uid);

  if p_recipient is null then
    raise exception 'USER_NOT_FOUND';
  end if;
  if p_recipient = v_uid then
    raise exception 'SELF_ACTION';
  end if;

  select * into v_recipient from public.profiles p where p.id = p_recipient;
  if not found then
    raise exception 'USER_NOT_FOUND';
  end if;
  if v_recipient.is_disabled then
    raise exception 'USER_UNAVAILABLE';
  end if;
  if not public.are_friends(v_uid, p_recipient) then
    raise exception 'NOT_FRIENDS';
  end if;
  if char_length(v_note) > 500 then
    raise exception 'INVALID_INPUT';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'EMPTY_CART';
  end if;
  if jsonb_array_length(p_items) > 50 then
    raise exception 'INVALID_ITEMS';
  end if;

  select p.username, p.id into v_actor, v_actor_id from public.profiles p where p.id = v_uid;

  insert into public.carts (sender_id, recipient_id, note)
  values (v_uid, p_recipient, v_note)
  returning id into v_cart_id;

  for v_element in select value from jsonb_array_elements(p_items) loop
    if v_element is null or jsonb_typeof(v_element) <> 'object'
       or (v_element ->> 'product_id') is null
       or (v_element ->> 'product_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then
      raise exception 'INVALID_ITEMS';
    end if;

    if (v_element ->> 'quantity') is null or (v_element ->> 'quantity') !~ '^[0-9]{1,2}$' then
      raise exception 'INVALID_QUANTITY';
    end if;

    v_product_id := (v_element ->> 'product_id')::uuid;
    v_qty := (v_element ->> 'quantity')::integer;

    if v_qty < 1 or v_qty > 99 then
      raise exception 'INVALID_QUANTITY';
    end if;

    if not exists (
      select 1 from public.products pr where pr.id = v_product_id and pr.is_available
    ) then
      raise exception 'PRODUCT_UNAVAILABLE';
    end if;

    insert into public.cart_items (cart_id, product_id, quantity)
    values (v_cart_id, v_product_id, v_qty)
    on conflict (cart_id, product_id)
      do update set quantity = least(public.cart_items.quantity + excluded.quantity, 99);

    v_units_count := v_units_count + v_qty;
  end loop;

  select count(*) into v_items_count from public.cart_items ci where ci.cart_id = v_cart_id;
  if v_items_count = 0 then
    raise exception 'EMPTY_CART';
  end if;

  -- Real popularity signal: every unit added to a sent cart counts.
  update public.products pr
    set add_count = pr.add_count + ci.total
    from (
      select ci2.product_id, sum(ci2.quantity)::integer as total
      from public.cart_items ci2
      where ci2.cart_id = v_cart_id
      group by ci2.product_id
    ) ci
    where pr.id = ci.product_id;

  insert into public.notifications (user_id, type, data)
  values (
    p_recipient,
    'cart_received',
    jsonb_build_object(
      'cart_id', v_cart_id,
      'actor_id', v_actor_id,
      'actor_username', v_actor,
      'items_count', v_items_count,
      'units_count', v_units_count
    )
  );

  insert into public.activity_logs (user_id, actor_id, type, data) values
    (p_recipient, v_uid, 'cart_received', jsonb_build_object('cart_id', v_cart_id, 'actor_username', v_actor, 'items_count', v_items_count, 'units_count', v_units_count)),
    (v_uid, v_uid, 'cart_sent', jsonb_build_object('cart_id', v_cart_id, 'target_username', v_recipient.username, 'items_count', v_items_count, 'units_count', v_units_count));

  return v_cart_id;
end;
$$;

-- Recipient accepts or declines a pending cart.
create or replace function public.respond_cart(p_cart_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_cart public.carts%rowtype;
  v_actor text;
  v_sender text;
  v_new_status text;
  v_type text;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  if not public.is_account_active(v_uid) then
    raise exception 'ACCOUNT_DISABLED';
  end if;

  select * into v_cart from public.carts c where c.id = p_cart_id for update;
  if not found then
    raise exception 'CART_NOT_FOUND';
  end if;
  if v_cart.recipient_id <> v_uid then
    raise exception 'NOT_ALLOWED';
  end if;
  if v_cart.status <> 'pending' then
    raise exception 'INVALID_STATUS';
  end if;

  if coalesce(p_accept, false) then
    v_new_status := 'accepted';
    v_type := 'cart_accepted';
  else
    v_new_status := 'declined';
    v_type := 'cart_declined';
  end if;

  select p.username into v_actor from public.profiles p where p.id = v_uid;
  select p.username into v_sender from public.profiles p where p.id = v_cart.sender_id;

  update public.carts
    set status = v_new_status, responded_at = now()
    where id = v_cart.id;

  insert into public.notifications (user_id, type, data)
  values (
    v_cart.sender_id,
    v_type,
    jsonb_build_object('cart_id', v_cart.id, 'actor_id', v_uid, 'actor_username', v_actor)
  );

  insert into public.activity_logs (user_id, actor_id, type, data) values
    (v_cart.sender_id, v_uid, v_type, jsonb_build_object('cart_id', v_cart.id, 'actor_username', v_actor)),
    (v_uid, v_uid, case when v_new_status = 'accepted' then 'cart_responded_accepted' else 'cart_responded_declined' end,
       jsonb_build_object('cart_id', v_cart.id, 'target_username', v_sender));
end;
$$;

-- Either party marks an accepted cart as completed (offline, not a payment).
create or replace function public.complete_cart(p_cart_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_cart public.carts%rowtype;
  v_actor text;
  v_sender text;
  v_recipient text;
  v_other uuid;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  if not public.is_account_active(v_uid) then
    raise exception 'ACCOUNT_DISABLED';
  end if;

  select * into v_cart from public.carts c where c.id = p_cart_id for update;
  if not found then
    raise exception 'CART_NOT_FOUND';
  end if;
  if v_uid not in (v_cart.sender_id, v_cart.recipient_id) then
    raise exception 'NOT_ALLOWED';
  end if;
  if v_cart.status <> 'accepted' then
    raise exception 'INVALID_STATUS';
  end if;

  select p.username into v_actor from public.profiles p where p.id = v_uid;
  select p.username into v_sender from public.profiles p where p.id = v_cart.sender_id;
  select p.username into v_recipient from public.profiles p where p.id = v_cart.recipient_id;
  v_other := case when v_uid = v_cart.sender_id then v_cart.recipient_id else v_cart.sender_id end;

  update public.carts
    set status = 'completed', completed_at = now()
    where id = v_cart.id;

  insert into public.notifications (user_id, type, data)
  values (
    v_other,
    'cart_completed',
    jsonb_build_object('cart_id', v_cart.id, 'actor_id', v_uid, 'actor_username', v_actor)
  );

  insert into public.activity_logs (user_id, actor_id, type, data) values
    (v_cart.sender_id, v_uid, 'cart_completed',
      jsonb_build_object('cart_id', v_cart.id, 'actor_username', v_actor, 'by_recipient', (v_uid = v_cart.recipient_id), 'role', 'sender', 'sender_username', v_sender)),
    (v_cart.recipient_id, v_uid, 'cart_completed',
      jsonb_build_object('cart_id', v_cart.id, 'actor_username', v_actor, 'by_recipient', (v_uid = v_cart.recipient_id), 'role', 'recipient', 'sender_username', v_sender));
end;
$$;

-- Carts for the signed-in user, with the other participant's public card.
create or replace function public.list_my_carts(p_role text)
returns table (
  id uuid,
  note text,
  status text,
  created_at timestamptz,
  updated_at timestamptz,
  responded_at timestamptz,
  completed_at timestamptz,
  counterpart_id uuid,
  counterpart_username text,
  counterpart_avatar_url text
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  if not public.is_account_active(v_uid) then
    raise exception 'ACCOUNT_DISABLED';
  end if;

  if p_role = 'sent' then
    return query
    select c.id, c.note, c.status, c.created_at, c.updated_at, c.responded_at, c.completed_at,
           rp.id, rp.username, rp.avatar_url
    from public.carts c
    join public.profiles rp on rp.id = c.recipient_id
    where c.sender_id = v_uid
    order by c.created_at desc
    limit 200;
  elsif p_role = 'received' then
    return query
    select c.id, c.note, c.status, c.created_at, c.updated_at, c.responded_at, c.completed_at,
           sp.id, sp.username, sp.avatar_url
    from public.carts c
    join public.profiles sp on sp.id = c.sender_id
    where c.recipient_id = v_uid
    order by c.created_at desc
    limit 200;
  else
    raise exception 'INVALID_INPUT';
  end if;
end;
$$;

-- ── Admin: catalog logging trigger ───────────────────────────────────
-- Records every product/category change made through the admin's session.
-- Counter-only product updates and pure category reorders are ignored here
-- (reorders are logged explicitly by admin_reorder_categories).
create or replace function public.log_catalog_admin_action()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_action text;
  v_target uuid;
  v_details jsonb := '{}'::jsonb;
  v_old jsonb;
  v_new jsonb;
begin
  if v_uid is null or not public.is_admin(v_uid) then
    return coalesce(new, old);
  end if;

  if tg_table_name = 'products' then
    if tg_op = 'INSERT' then
      v_action := 'product_created';
      v_target := new.id;
      v_details := jsonb_build_object('name', new.name_en);
    elsif tg_op = 'UPDATE' then
      v_old := to_jsonb(old) - 'updated_at' - 'add_count' - 'wishlist_count';
      v_new := to_jsonb(new) - 'updated_at' - 'add_count' - 'wishlist_count';
      if v_old = v_new then
        return new;
      end if;
      v_action := 'product_updated';
      v_target := new.id;
      v_details := jsonb_build_object('name', new.name_en);
    else
      v_action := 'product_deleted';
      v_target := old.id;
      v_details := jsonb_build_object('name', old.name_en);
    end if;
  else
    if tg_op = 'INSERT' then
      v_action := 'category_created';
      v_target := new.id;
      v_details := jsonb_build_object('name', new.name_en);
    elsif tg_op = 'UPDATE' then
      v_old := to_jsonb(old) - 'updated_at' - 'sort_order';
      v_new := to_jsonb(new) - 'updated_at' - 'sort_order';
      if v_old = v_new then
        return new;
      end if;
      v_action := 'category_updated';
      v_target := new.id;
      v_details := jsonb_build_object('name', new.name_en);
    else
      v_action := 'category_deleted';
      v_target := old.id;
      v_details := jsonb_build_object('name', old.name_en);
    end if;
  end if;

  insert into public.admin_actions (admin_id, action, target_id, details)
  values (v_uid, v_action, v_target, coalesce(v_details, '{}'::jsonb));

  return coalesce(new, old);
end;
$$;

create trigger products_log_admin_action
  after insert or update or delete on public.products
  for each row execute function public.log_catalog_admin_action();

create trigger categories_log_admin_action
  after insert or update or delete on public.categories
  for each row execute function public.log_catalog_admin_action();

-- ── Admin: catalog RPCs ─────────────────────────────────────────────

create or replace function public.admin_reorder_categories(p_category_ids uuid[])
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := require_admin();
  v_count integer;
begin
  select count(*) into v_count from public.categories;
  if coalesce(array_length(p_category_ids, 1), 0) <> v_count
     or (select count(distinct x) from unnest(p_category_ids) x) <> v_count
     or exists (
       select 1 from unnest(p_category_ids) x
       left join public.categories c on c.id = x
       where c.id is null
     )
  then
    raise exception 'INVALID_INPUT';
  end if;

  update public.categories c
    set sort_order = x.ord
    from unnest(p_category_ids) with ordinality as x(id, ord)
    where c.id = x.id;

  insert into public.admin_actions (admin_id, action, details)
  values (v_uid, 'categories_reordered', jsonb_build_object('count', v_count));
end;
$$;

-- Safe category deletion: products are reassigned or explicitly uncategorized.
create or replace function public.admin_delete_category(p_category_id uuid, p_reassign_to uuid default null)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := require_admin();
  v_category public.categories%rowtype;
  v_affected integer := 0;
  v_reassigned integer := 0;
begin
  select * into v_category from public.categories c where c.id = p_category_id;
  if not found then
    raise exception 'CATEGORY_NOT_FOUND';
  end if;

  if p_reassign_to is not null then
    if p_reassign_to = p_category_id then
      raise exception 'INVALID_INPUT';
    end if;
    if not exists (select 1 from public.categories c where c.id = p_reassign_to) then
      raise exception 'CATEGORY_NOT_FOUND';
    end if;

    update public.products pr
      set category_id = p_reassign_to
      where pr.category_id = p_category_id;
    get diagnostics v_reassigned = row_count;
  else
    update public.products pr
      set category_id = null
      where pr.category_id = p_category_id;
    get diagnostics v_affected = row_count;
  end if;

  delete from public.categories c where c.id = p_category_id;

  insert into public.admin_actions (admin_id, action, target_id, details)
  values (
    v_uid,
    'category_deleted',
    p_category_id,
    jsonb_build_object(
      'name', v_category.name_en,
      'reassigned_to', p_reassign_to,
      'reassigned_count', v_reassigned,
      'uncategorized_count', v_affected
    )
  );
end;
$$;

-- ── Admin: dashboard / users / carts overview ───────────────────────

create or replace function public.admin_dashboard_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := require_admin();
  v_result jsonb;
begin
  select jsonb_build_object(
    'users', (select count(*) from public.profiles),
    'users_new_7d', (select count(*) from public.profiles p where p.created_at > now() - interval '7 days'),
    'restricted_users', (select count(*) from public.profiles p where p.is_restricted),
    'disabled_users', (select count(*) from public.profiles p where p.is_disabled),
    'admins', (select count(*) from public.profiles p where p.role = 'admin'),
    'products', (select count(*) from public.products),
    'products_available', (select count(*) from public.products p where p.is_available),
    'categories', (select count(*) from public.categories),
    'carts', (select count(*) from public.carts),
    'carts_pending', (select count(*) from public.carts c where c.status = 'pending'),
    'carts_accepted', (select count(*) from public.carts c where c.status = 'accepted'),
    'carts_declined', (select count(*) from public.carts c where c.status = 'declined'),
    'carts_completed', (select count(*) from public.carts c where c.status = 'completed'),
    'carts_7d', (select count(*) from public.carts c where c.created_at > now() - interval '7 days'),
    'top_products', coalesce((
      select jsonb_agg(x)
      from (
        select pr.id, pr.name_en, pr.name_ar, pr.add_count, pr.wishlist_count, pr.image_url
        from public.products pr
        order by pr.add_count desc, pr.wishlist_count desc, pr.created_at desc
        limit 5
      ) x
    ), '[]'::jsonb),
    'daily_carts', coalesce((
      select jsonb_agg(jsonb_build_object('day', d::date, 'count', coalesce(c.cnt, 0)) order by d)
      from generate_series(current_date - interval '13 days', current_date, interval '1 day') d
      left join (
        select c2.created_at::date as day, count(*) as cnt
        from public.carts c2
        where c2.created_at >= current_date - interval '13 days'
        group by 1
      ) c on c.day = d::date
    ), '[]'::jsonb),
    'recent_carts', coalesce((
      select jsonb_agg(x)
      from (
        select
          c.id, c.status, c.created_at, c.responded_at, c.completed_at,
          sp.username as sender_username,
          rp.username as recipient_username,
          (select count(*) from public.cart_items ci where ci.cart_id = c.id) as items_count,
          (select coalesce(sum(ci.quantity), 0) from public.cart_items ci where ci.cart_id = c.id) as units_count
        from public.carts c
        join public.profiles sp on sp.id = c.sender_id
        join public.profiles rp on rp.id = c.recipient_id
        order by c.created_at desc
        limit 6
      ) x
    ), '[]'::jsonb),
    'recent_actions', coalesce((
      select jsonb_agg(x)
      from (
        select
          a.id, a.action, a.created_at, a.details, a.target_user_id,
          ap.username as admin_username
        from public.admin_actions a
        left join public.profiles ap on ap.id = a.admin_id
        order by a.created_at desc
        limit 8
      ) x
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

create or replace function public.admin_list_users(
  p_search text default '',
  p_limit integer default 25,
  p_offset integer default 0
)
returns table (
  id uuid,
  username text,
  email text,
  avatar_url text,
  role text,
  privacy text,
  is_restricted boolean,
  is_disabled boolean,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  carts_sent bigint,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := require_admin();
  v_q text := btrim(coalesce(p_search, ''));
  v_like text;
begin
  v_like := '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';

  return query
  select
    p.id,
    p.username,
    u.email::text,
    p.avatar_url,
    p.role,
    p.privacy,
    p.is_restricted,
    p.is_disabled,
    p.created_at,
    u.last_sign_in_at,
    (select count(*) from public.carts c where c.sender_id = p.id) as carts_sent,
    count(*) over () as total_count
  from public.profiles p
  join auth.users u on u.id = p.id
  where v_q = ''
     or p.username ilike v_like escape '\'
     or u.email ilike v_like escape '\'
  order by p.created_at desc
  limit greatest(1, least(coalesce(p_limit, 25), 100))
  offset greatest(0, coalesce(p_offset, 0));
end;
$$;

create or replace function public.admin_set_user_status(
  p_user_id uuid,
  p_is_restricted boolean default null,
  p_is_disabled boolean default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := require_admin();
  v_target public.profiles%rowtype;
  v_restricted boolean;
  v_disabled boolean;
begin
  if p_user_id = v_uid then
    raise exception 'CANNOT_TARGET_SELF';
  end if;

  select * into v_target from public.profiles p where p.id = p_user_id for update;
  if not found then
    raise exception 'USER_NOT_FOUND';
  end if;

  v_restricted := coalesce(p_is_restricted, v_target.is_restricted);
  v_disabled := coalesce(p_is_disabled, v_target.is_disabled);

  update public.profiles p
    set is_restricted = v_restricted, is_disabled = v_disabled
    where p.id = p_user_id;

  insert into public.admin_actions (admin_id, action, target_user_id, details)
  values (
    v_uid,
    'user_status_updated',
    p_user_id,
    jsonb_build_object(
      'username', v_target.username,
      'is_restricted', v_restricted,
      'is_disabled', v_disabled
    )
  );

  if v_restricted <> v_target.is_restricted or v_disabled <> v_target.is_disabled then
    insert into public.notifications (user_id, type, data)
    values (
      p_user_id,
      'account_status',
      jsonb_build_object('is_restricted', v_restricted, 'is_disabled', v_disabled)
    );
  end if;
end;
$$;

create or replace function public.admin_send_warning(
  p_user_id uuid,
  p_message_en text,
  p_message_ar text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := require_admin();
  v_en text := btrim(coalesce(p_message_en, ''));
  v_ar text := btrim(coalesce(p_message_ar, ''));
  v_target public.profiles%rowtype;
begin
  if p_user_id = v_uid then
    raise exception 'CANNOT_TARGET_SELF';
  end if;
  if char_length(v_en) < 1 or char_length(v_en) > 500 or char_length(v_ar) < 1 or char_length(v_ar) > 500 then
    raise exception 'INVALID_INPUT';
  end if;

  select * into v_target from public.profiles p where p.id = p_user_id;
  if not found then
    raise exception 'USER_NOT_FOUND';
  end if;

  insert into public.notifications (user_id, type, data)
  values (p_user_id, 'warning', jsonb_build_object('message_en', v_en, 'message_ar', v_ar));

  insert into public.admin_actions (admin_id, action, target_user_id, details)
  values (
    v_uid,
    'warning_sent',
    p_user_id,
    jsonb_build_object('username', v_target.username, 'message_en', v_en, 'message_ar', v_ar)
  );
end;
$$;

create or replace function public.admin_delete_user(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := require_admin();
  v_target public.profiles%rowtype;
begin
  if p_user_id = v_uid then
    raise exception 'CANNOT_TARGET_SELF';
  end if;

  select * into v_target from public.profiles p where p.id = p_user_id;
  if not found then
    raise exception 'USER_NOT_FOUND';
  end if;

  insert into public.admin_actions (admin_id, action, target_user_id, details)
  values (v_uid, 'user_deleted', p_user_id, jsonb_build_object('username', v_target.username));

  -- Cascades to profile, carts, requests, wishlists, notifications, etc.
  delete from auth.users u where u.id = p_user_id;
end;
$$;
