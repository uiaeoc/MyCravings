-- ════════════════════════════════════════════════════════════════════
-- My Cravings — 0001: Core schema
-- Tables, constraints, indexes and timestamp triggers.
-- ════════════════════════════════════════════════════════════════════

-- ── Shared updated_at trigger ───────────────────────────────────────
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ── profiles ────────────────────────────────────────────────────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  bio text not null default '',
  avatar_url text,
  privacy text not null default 'public',
  role text not null default 'user',
  is_restricted boolean not null default false,
  is_disabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[A-Za-z0-9_]{3,20}$'),
  constraint profiles_bio_length check (char_length(bio) <= 300),
  constraint profiles_privacy_check check (privacy in ('public', 'friends')),
  constraint profiles_role_check check (role in ('user', 'admin')),
  constraint profiles_avatar_url_length check (avatar_url is null or char_length(avatar_url) <= 500)
);

-- Case-insensitive unique usernames
create unique index profiles_username_lower_key on public.profiles (lower(username));
create index profiles_created_at_idx on public.profiles (created_at desc);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ── categories ──────────────────────────────────────────────────────
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name_en text not null,
  name_ar text not null,
  icon text not null default 'Sparkles',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint categories_name_en_length check (char_length(btrim(name_en)) between 1 and 40),
  constraint categories_name_ar_length check (char_length(btrim(name_ar)) between 1 and 40),
  constraint categories_icon_format check (icon ~ '^[A-Za-z0-9]{1,40}$')
);

create index categories_sort_order_idx on public.categories (sort_order, created_at);

create trigger categories_set_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

-- ── products ────────────────────────────────────────────────────────
create table public.products (
  id uuid primary key default gen_random_uuid(),
  name_en text not null,
  name_ar text not null default '',
  description_en text not null default '',
  description_ar text not null default '',
  price numeric(10, 2),
  currency text not null default 'USD',
  category_id uuid references public.categories (id) on delete set null,
  image_url text not null,
  is_available boolean not null default true,
  add_count integer not null default 0,
  wishlist_count integer not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint products_name_en_length check (char_length(btrim(name_en)) between 1 and 80),
  constraint products_name_ar_length check (char_length(name_ar) <= 80),
  constraint products_description_en_length check (char_length(description_en) <= 600),
  constraint products_description_ar_length check (char_length(description_ar) <= 600),
  constraint products_price_check check (price is null or (price >= 0 and price <= 99999999.99)),
  constraint products_currency_check check (currency ~ '^[A-Z]{3}$'),
  constraint products_image_url_length check (char_length(image_url) between 1 and 500),
  constraint products_add_count_check check (add_count >= 0),
  constraint products_wishlist_count_check check (wishlist_count >= 0)
);

create index products_category_idx on public.products (category_id);
create index products_created_at_idx on public.products (created_at desc);
create index products_popular_idx on public.products (add_count desc, wishlist_count desc, created_at desc);
create index products_available_idx on public.products (is_available) where is_available;

create trigger products_set_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();

-- ── wishlists ───────────────────────────────────────────────────────
create table public.wishlists (
  user_id uuid not null references public.profiles (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

create index wishlists_product_idx on public.wishlists (product_id);

-- Keep products.wishlist_count in sync with real wishlist activity.
create or replace function public.handle_wishlist_count()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    update public.products set wishlist_count = wishlist_count + 1 where id = new.product_id;
  elsif tg_op = 'DELETE' then
    update public.products set wishlist_count = greatest(wishlist_count - 1, 0) where id = old.product_id;
  end if;
  return null;
end;
$$;

create trigger wishlists_count_insert
  after insert on public.wishlists
  for each row execute function public.handle_wishlist_count();

create trigger wishlists_count_delete
  after delete on public.wishlists
  for each row execute function public.handle_wishlist_count();

-- ── friend_requests ─────────────────────────────────────────────────
create table public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  constraint friend_requests_status_check check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  constraint friend_requests_not_self check (requester_id <> addressee_id)
);

-- Only one *pending* request may exist between two users, in either direction.
create unique index friend_requests_one_pending_idx
  on public.friend_requests (least(requester_id, addressee_id), greatest(requester_id, addressee_id))
  where status = 'pending';

create index friend_requests_requester_idx on public.friend_requests (requester_id, created_at desc);
create index friend_requests_addressee_idx on public.friend_requests (addressee_id, created_at desc);

-- ── friendships (mutual, stored once with ordered ids) ──────────────
create table public.friendships (
  user1_id uuid not null references public.profiles (id) on delete cascade,
  user2_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user1_id, user2_id),
  constraint friendships_order_check check (user1_id < user2_id)
);

create index friendships_user2_idx on public.friendships (user2_id);

-- ── carts ───────────────────────────────────────────────────────────
create table public.carts (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  note text not null default '',
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  responded_at timestamptz,
  completed_at timestamptz,
  constraint carts_not_self check (sender_id <> recipient_id),
  constraint carts_note_length check (char_length(note) <= 500),
  constraint carts_status_check check (status in ('pending', 'accepted', 'declined', 'completed'))
);

create index carts_sender_idx on public.carts (sender_id, created_at desc);
create index carts_recipient_idx on public.carts (recipient_id, created_at desc);
create index carts_status_idx on public.carts (status);
create index carts_created_at_idx on public.carts (created_at desc);

create trigger carts_set_updated_at
  before update on public.carts
  for each row execute function public.set_updated_at();

-- ── cart_items ──────────────────────────────────────────────────────
-- Products referenced by a cart can never be hard-deleted (history stays intact).
create table public.cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references public.carts (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete restrict,
  quantity integer not null,
  created_at timestamptz not null default now(),
  constraint cart_items_quantity_check check (quantity between 1 and 99),
  constraint cart_items_unique_product unique (cart_id, product_id)
);

create index cart_items_cart_idx on public.cart_items (cart_id);
create index cart_items_product_idx on public.cart_items (product_id);

-- ── notifications ───────────────────────────────────────────────────
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null,
  data jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint notifications_type_check check (
    type in (
      'friend_request',
      'friend_accepted',
      'cart_received',
      'cart_accepted',
      'cart_declined',
      'cart_completed',
      'warning',
      'account_status'
    )
  )
);

create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

-- ── activity_logs ───────────────────────────────────────────────────
-- Per-user timeline of relevant social activity (each user only sees their own rows).
create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  type text not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint activity_logs_type_check check (
    type in (
      'friend_request_sent',
      'friend_request_received',
      'friend_request_accepted',
      'friend_accepted',
      'friend_request_declined',
      'friend_request_cancelled',
      'cart_sent',
      'cart_received',
      'cart_accepted',
      'cart_declined',
      'cart_responded_accepted',
      'cart_responded_declined',
      'cart_completed'
    )
  )
);

create index activity_logs_user_idx on public.activity_logs (user_id, created_at desc);

-- ── admin_actions ───────────────────────────────────────────────────
create table public.admin_actions (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references public.profiles (id) on delete set null,
  action text not null,
  target_id uuid,
  target_user_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index admin_actions_created_idx on public.admin_actions (created_at desc);
