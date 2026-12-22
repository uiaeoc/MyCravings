-- ════════════════════════════════════════════════════════════════════
-- My Cravings — 0003: Privileges, Row Level Security & function grants
--
-- Security model:
--   • anon has NO access to any table or RPC except is_username_available.
--   • authenticated users may only SELECT most tables (filtered by RLS).
--   • Direct writes are allowed only for:
--       - profiles  : UPDATE of (username, bio, avatar_url, privacy) on own row
--       - wishlists : INSERT / DELETE own rows
--       - notifications : UPDATE of (read_at) on own rows
--       - products / categories : INSERT/UPDATE/DELETE only when is_admin()
--   • All other state changes go through SECURITY DEFINER RPCs (0002),
--     which validate the caller themselves.
--   • role / is_restricted / is_disabled can NEVER be written by clients.
-- ════════════════════════════════════════════════════════════════════

-- ── 1. Table privileges ─────────────────────────────────────────────
revoke all on all tables in schema public from anon, authenticated;

grant select on
  public.profiles,
  public.categories,
  public.products,
  public.wishlists,
  public.friend_requests,
  public.friendships,
  public.carts,
  public.cart_items,
  public.notifications,
  public.activity_logs,
  public.admin_actions
to authenticated;

-- Users may edit only these columns of their own profile (RLS below limits the row).
grant update (username, bio, avatar_url, privacy) on public.profiles to authenticated;

-- Wishlist toggling is a plain table write protected by RLS.
grant insert, delete on public.wishlists to authenticated;

-- Users may only mark their own notifications as read.
grant update (read_at) on public.notifications to authenticated;

-- Catalog management is done from the admin panel (RLS restricts to admins).
grant insert, update, delete on public.products to authenticated;
grant insert, update, delete on public.categories to authenticated;

-- ── 2. Function privileges ──────────────────────────────────────────
revoke execute on all functions in schema public from public;
revoke execute on all functions in schema public from anon, authenticated;

-- Needed by RLS policies
grant execute on function public.is_admin(uuid) to authenticated;
grant execute on function public.is_account_active(uuid) to authenticated;
grant execute on function public.can_social(uuid) to authenticated;
grant execute on function public.are_friends(uuid, uuid) to authenticated;

-- Public (pre-registration) helper
grant execute on function public.is_username_available(text) to anon, authenticated;

-- Authenticated RPCs
grant execute on function public.get_profile(text) to authenticated;
grant execute on function public.get_my_stats() to authenticated;
grant execute on function public.search_users(text) to authenticated;
grant execute on function public.list_friends() to authenticated;
grant execute on function public.list_friend_requests() to authenticated;
grant execute on function public.list_my_carts(text) to authenticated;
grant execute on function public.send_friend_request(text) to authenticated;
grant execute on function public.respond_friend_request(uuid, boolean) to authenticated;
grant execute on function public.cancel_friend_request(uuid) to authenticated;
grant execute on function public.create_cart(uuid, text, jsonb) to authenticated;
grant execute on function public.respond_cart(uuid, boolean) to authenticated;
grant execute on function public.complete_cart(uuid) to authenticated;
grant execute on function public.admin_dashboard_stats() to authenticated;
grant execute on function public.admin_list_users(text, integer, integer) to authenticated;
grant execute on function public.admin_set_user_status(uuid, boolean, boolean) to authenticated;
grant execute on function public.admin_send_warning(uuid, text, text) to authenticated;
grant execute on function public.admin_delete_user(uuid) to authenticated;
grant execute on function public.admin_reorder_categories(uuid[]) to authenticated;
grant execute on function public.admin_delete_category(uuid, uuid) to authenticated;

-- ── 3. Row Level Security ───────────────────────────────────────────
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.wishlists enable row level security;
alter table public.friend_requests enable row level security;
alter table public.friendships enable row level security;
alter table public.carts enable row level security;
alter table public.cart_items enable row level security;
alter table public.notifications enable row level security;
alter table public.activity_logs enable row level security;
alter table public.admin_actions enable row level security;

-- profiles ------------------------------------------------------------
create policy profiles_select_visible
  on public.profiles for select to authenticated
  using (
    id = auth.uid()
    or (
      public.is_account_active(auth.uid())
      and not is_disabled
      and (
        public.is_admin()
        or privacy = 'public'
        or public.are_friends(auth.uid(), id)
      )
    )
  );

create policy profiles_update_own
  on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- categories ----------------------------------------------------------
create policy categories_select_all
  on public.categories for select to authenticated
  using (public.is_account_active(auth.uid()));

create policy categories_admin_insert
  on public.categories for insert to authenticated
  with check (public.is_admin());

create policy categories_admin_update
  on public.categories for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy categories_admin_delete
  on public.categories for delete to authenticated
  using (public.is_admin());

-- products ------------------------------------------------------------
-- Visibility of unavailable products is filtered by the app; rows stay
-- readable so that past carts keep rendering their product details.
create policy products_select_all
  on public.products for select to authenticated
  using (public.is_account_active(auth.uid()));

create policy products_admin_insert
  on public.products for insert to authenticated
  with check (public.is_admin());

create policy products_admin_update
  on public.products for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy products_admin_delete
  on public.products for delete to authenticated
  using (public.is_admin());

-- wishlists -----------------------------------------------------------
-- Owners always see their wishlist. Others see it only if the owner's
-- privacy is public OR they are friends (mirrors the profile privacy rule).
create policy wishlists_select_visible
  on public.wishlists for select to authenticated
  using (
    public.is_account_active(auth.uid())
    and (
      user_id = auth.uid()
      or exists (
        select 1 from public.profiles p
        where p.id = wishlists.user_id
          and p.is_disabled = false
          and (p.privacy = 'public' or public.are_friends(auth.uid(), p.id))
      )
    )
  );

create policy wishlists_insert_own
  on public.wishlists for insert to authenticated
  with check (
    user_id = auth.uid()
    and public.can_social(auth.uid())
    and exists (
      select 1 from public.products pr
      where pr.id = wishlists.product_id and pr.is_available
    )
  );

create policy wishlists_delete_own
  on public.wishlists for delete to authenticated
  using (user_id = auth.uid());

-- friend_requests -----------------------------------------------------
create policy friend_requests_select_own
  on public.friend_requests for select to authenticated
  using (
    public.is_account_active(auth.uid())
    and (requester_id = auth.uid() or addressee_id = auth.uid())
  );

-- friendships ---------------------------------------------------------
create policy friendships_select_own
  on public.friendships for select to authenticated
  using (
    public.is_account_active(auth.uid())
    and (user1_id = auth.uid() or user2_id = auth.uid())
  );

-- carts ---------------------------------------------------------------
create policy carts_select_participants
  on public.carts for select to authenticated
  using (
    public.is_account_active(auth.uid())
    and (sender_id = auth.uid() or recipient_id = auth.uid())
  );

-- cart_items ----------------------------------------------------------
create policy cart_items_select_participants
  on public.cart_items for select to authenticated
  using (
    public.is_account_active(auth.uid())
    and exists (
      select 1 from public.carts c
      where c.id = cart_items.cart_id
        and (c.sender_id = auth.uid() or c.recipient_id = auth.uid())
    )
  );

-- notifications -------------------------------------------------------
create policy notifications_select_own
  on public.notifications for select to authenticated
  using (public.is_account_active(auth.uid()) and user_id = auth.uid());

create policy notifications_update_own
  on public.notifications for update to authenticated
  using (public.is_account_active(auth.uid()) and user_id = auth.uid())
  with check (user_id = auth.uid());

-- activity_logs -------------------------------------------------------
create policy activity_logs_select_own
  on public.activity_logs for select to authenticated
  using (public.is_account_active(auth.uid()) and user_id = auth.uid());

-- admin_actions -------------------------------------------------------
create policy admin_actions_select_admin
  on public.admin_actions for select to authenticated
  using (public.is_admin());
