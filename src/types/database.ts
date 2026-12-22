/**
 * My Cravings — database types.
 *
 * Mirrors supabase/migrations/*.sql. When you change a migration, update
 * the matching type here (or regenerate with `supabase gen types typescript`).
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type UserRole = 'user' | 'admin';
export type PrivacySetting = 'public' | 'friends';
export type CartStatus = 'pending' | 'accepted' | 'declined' | 'completed';
export type FriendRequestStatus = 'pending' | 'accepted' | 'declined' | 'cancelled';
export type Relation = 'self' | 'friend' | 'incoming' | 'outgoing' | 'none';

export type NotificationType =
  | 'friend_request'
  | 'friend_accepted'
  | 'cart_received'
  | 'cart_accepted'
  | 'cart_declined'
  | 'cart_completed'
  | 'warning'
  | 'account_status';

export type ActivityType =
  | 'friend_request_sent'
  | 'friend_request_received'
  | 'friend_request_accepted'
  | 'friend_accepted'
  | 'friend_request_declined'
  | 'friend_request_cancelled'
  | 'cart_sent'
  | 'cart_received'
  | 'cart_accepted'
  | 'cart_declined'
  | 'cart_responded_accepted'
  | 'cart_responded_declined'
  | 'cart_completed';

export type AdminActionType =
  | 'product_created'
  | 'product_updated'
  | 'product_deleted'
  | 'category_created'
  | 'category_updated'
  | 'category_deleted'
  | 'categories_reordered'
  | 'user_status_updated'
  | 'warning_sent'
  | 'user_deleted';

// ── Table rows ────────────────────────────────────────────────────────
export type Profile = {
  id: string;
  username: string;
  bio: string;
  avatar_url: string | null;
  privacy: PrivacySetting;
  role: UserRole;
  is_restricted: boolean;
  is_disabled: boolean;
  created_at: string;
  updated_at: string;
};

export type Category = {
  id: string;
  name_en: string;
  name_ar: string;
  icon: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
};

export type Product = {
  id: string;
  name_en: string;
  name_ar: string;
  description_en: string;
  description_ar: string;
  price: number | null;
  currency: string;
  category_id: string | null;
  image_url: string;
  is_available: boolean;
  add_count: number;
  wishlist_count: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type WishlistRow = {
  user_id: string;
  product_id: string;
  created_at: string;
};

export type FriendRequest = {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: FriendRequestStatus;
  created_at: string;
  responded_at: string | null;
};

export type Friendship = {
  user1_id: string;
  user2_id: string;
  created_at: string;
};

export type Cart = {
  id: string;
  sender_id: string;
  recipient_id: string;
  note: string;
  status: CartStatus;
  created_at: string;
  updated_at: string;
  responded_at: string | null;
  completed_at: string | null;
};

export type CartItem = {
  id: string;
  cart_id: string;
  product_id: string;
  quantity: number;
  created_at: string;
};

export type AppNotification = {
  id: string;
  user_id: string;
  type: NotificationType;
  data: Json;
  read_at: string | null;
  created_at: string;
};

export type ActivityLog = {
  id: string;
  user_id: string;
  actor_id: string | null;
  type: ActivityType;
  data: Json;
  created_at: string;
};

export type AdminAction = {
  id: string;
  admin_id: string | null;
  action: AdminActionType;
  target_id: string | null;
  target_user_id: string | null;
  details: Json;
  created_at: string;
};

// ── RPC result shapes ─────────────────────────────────────────────────
export type ProfileLookup = {
  id: string;
  username: string;
  bio: string | null;
  avatar_url: string | null;
  privacy: PrivacySetting;
  created_at: string;
  is_self: boolean;
  is_friend: boolean;
  relation: Relation;
  wishlist_visible: boolean;
  bio_visible: boolean;
};

export type MyStats = {
  wishlist_count: number;
  friends_count: number;
  carts_sent: number;
  carts_received: number;
};

export type UserSearchResult = {
  id: string;
  username: string;
  avatar_url: string | null;
  privacy: PrivacySetting;
  relation: Relation;
};

export type FriendSummary = {
  id: string;
  username: string;
  avatar_url: string | null;
  bio: string;
  friends_since: string;
};

export type FriendRequestView = {
  id: string;
  direction: 'incoming' | 'outgoing';
  status: FriendRequestStatus;
  created_at: string;
  user_id: string;
  username: string;
  avatar_url: string | null;
  bio: string;
};

export type CartListRow = {
  id: string;
  note: string;
  status: CartStatus;
  created_at: string;
  updated_at: string;
  responded_at: string | null;
  completed_at: string | null;
  counterpart_id: string;
  counterpart_username: string;
  counterpart_avatar_url: string | null;
};

export type AdminUserRow = {
  id: string;
  username: string;
  email: string;
  avatar_url: string | null;
  role: UserRole;
  privacy: PrivacySetting;
  is_restricted: boolean;
  is_disabled: boolean;
  created_at: string;
  last_sign_in_at: string | null;
  carts_sent: number;
  total_count: number;
};

export type DashboardStats = {
  users: number;
  users_new_7d: number;
  restricted_users: number;
  disabled_users: number;
  admins: number;
  products: number;
  products_available: number;
  categories: number;
  carts: number;
  carts_pending: number;
  carts_accepted: number;
  carts_declined: number;
  carts_completed: number;
  carts_7d: number;
  top_products: Array<{
    id: string;
    name_en: string;
    name_ar: string;
    add_count: number;
    wishlist_count: number;
    image_url: string;
  }>;
  daily_carts: Array<{ day: string; count: number }>;
  recent_carts: Array<{
    id: string;
    status: CartStatus;
    created_at: string;
    responded_at: string | null;
    completed_at: string | null;
    sender_username: string;
    recipient_username: string;
    items_count: number;
    units_count: number;
  }>;
  recent_actions: Array<{
    id: string;
    action: AdminActionType;
    created_at: string;
    details: Json;
    target_user_id: string | null;
    admin_username: string | null;
  }>;
};

// ── Supabase client schema ────────────────────────────────────────────
type TableShape<Row, Insert, Update> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      profiles: TableShape<
        Profile,
        {
          id: string;
          username: string;
          bio?: string;
          avatar_url?: string | null;
          privacy?: PrivacySetting;
          role?: UserRole;
          is_restricted?: boolean;
          is_disabled?: boolean;
        },
        {
          username?: string;
          bio?: string;
          avatar_url?: string | null;
          privacy?: PrivacySetting;
        }
      >;
      categories: TableShape<
        Category,
        { name_en: string; name_ar: string; icon: string; sort_order?: number },
        { name_en?: string; name_ar?: string; icon?: string; sort_order?: number }
      >;
      products: TableShape<
        Product,
        {
          name_en: string;
          name_ar?: string;
          description_en?: string;
          description_ar?: string;
          price?: number | null;
          currency?: string;
          category_id?: string | null;
          image_url: string;
          is_available?: boolean;
          created_by?: string | null;
        },
        {
          name_en?: string;
          name_ar?: string;
          description_en?: string;
          description_ar?: string;
          price?: number | null;
          currency?: string;
          category_id?: string | null;
          image_url?: string;
          is_available?: boolean;
        }
      >;
      wishlists: TableShape<
        WishlistRow,
        { user_id: string; product_id: string },
        { user_id?: string; product_id?: string }
      >;
      friend_requests: TableShape<
        FriendRequest,
        { requester_id: string; addressee_id: string; status?: FriendRequestStatus },
        { status?: FriendRequestStatus; responded_at?: string | null }
      >;
      friendships: TableShape<
        Friendship,
        { user1_id: string; user2_id: string },
        { user1_id?: string; user2_id?: string }
      >;
      carts: TableShape<
        Cart,
        { sender_id: string; recipient_id: string; note?: string; status?: CartStatus },
        { note?: string; status?: CartStatus; responded_at?: string | null; completed_at?: string | null }
      >;
      cart_items: TableShape<
        CartItem,
        { cart_id: string; product_id: string; quantity: number },
        { quantity?: number }
      >;
      notifications: TableShape<
        AppNotification,
        { user_id: string; type: NotificationType; data?: Json },
        { read_at?: string | null }
      >;
      activity_logs: TableShape<
        ActivityLog,
        { user_id: string; actor_id?: string | null; type: ActivityType; data?: Json },
        { type?: ActivityType; data?: Json }
      >;
      admin_actions: TableShape<
        AdminAction,
        {
          admin_id?: string | null;
          action: AdminActionType;
          target_id?: string | null;
          target_user_id?: string | null;
          details?: Json;
        },
        { action?: AdminActionType; details?: Json }
      >;
    };
    Views: { [_ in never]: never };
    Functions: {
      is_username_available: { Args: { p_username: string }; Returns: boolean };
      get_profile: { Args: { p_username: string }; Returns: ProfileLookup[] };
      get_my_stats: { Args: Record<string, never>; Returns: MyStats };
      search_users: { Args: { p_query: string }; Returns: UserSearchResult[] };
      list_friends: { Args: Record<string, never>; Returns: FriendSummary[] };
      list_friend_requests: { Args: Record<string, never>; Returns: FriendRequestView[] };
      list_my_carts: { Args: { p_role: string }; Returns: CartListRow[] };
      send_friend_request: { Args: { p_username: string }; Returns: string };
      respond_friend_request: { Args: { p_request_id: string; p_accept: boolean }; Returns: undefined };
      cancel_friend_request: { Args: { p_request_id: string }; Returns: undefined };
      create_cart: { Args: { p_recipient: string; p_note: string; p_items: Json }; Returns: string };
      respond_cart: { Args: { p_cart_id: string; p_accept: boolean }; Returns: undefined };
      complete_cart: { Args: { p_cart_id: string }; Returns: undefined };
      admin_dashboard_stats: { Args: Record<string, never>; Returns: DashboardStats };
      admin_list_users: {
        Args: { p_search?: string; p_limit?: number; p_offset?: number };
        Returns: AdminUserRow[];
      };
      admin_set_user_status: {
        Args: { p_user_id: string; p_is_restricted?: boolean | null; p_is_disabled?: boolean | null };
        Returns: undefined;
      };
      admin_send_warning: {
        Args: { p_user_id: string; p_message_en: string; p_message_ar: string };
        Returns: undefined;
      };
      admin_delete_user: { Args: { p_user_id: string }; Returns: undefined };
      admin_reorder_categories: { Args: { p_category_ids: string[] }; Returns: undefined };
      admin_delete_category: { Args: { p_category_id: string; p_reassign_to?: string | null }; Returns: undefined };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
