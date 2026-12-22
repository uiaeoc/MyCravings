# My Cravings

A social web app for sharing what you crave: build a cart of treats, send it to an accepted friend, and let them accept, decline, or mark it done. Not a store — there is no checkout, payment or store list. Just cravings between friends.

Bilingual **English / العربية** with full RTL, real Supabase Auth, Postgres, Storage, Realtime and Row Level Security, plus an admin panel.

---

## Features

| Area | What it does |
| --- | --- |
| **Auth** | Sign up (unique username + email + password), sign in with email **or** username, Google OAuth, forgot / reset password, sign out (this device or everywhere), session persistence. |
| **Home** | Product cards with image, name, optional price, category, description, **Add to cart** and **Wishlist**. Sort by **Most popular** (default, real add/wishlist counts), **Recently added**, or **Recommended for you** (rule-based on your wishlist, cart history and categories). |
| **Discover** | Search products and filter by category (separate from friend search). |
| **Categories** | Six seeded categories (Sweets, Food, Drinks, Snacks, Gifts, Flowers). Admin can add / edit / delete and drag-and-drop reorder. Deleting a category never deletes products — they are reassigned or left uncategorised. |
| **Wishlist** | Per-user wishlist, no duplicates, privacy-aware (public / friends only). |
| **Carts** | Multi-product cart with quantities and a personal note. You can only send to an **accepted friend**. Statuses: `pending → accepted / declined → completed`. Sent and Received pages with Accept / Decline / Mark completed. |
| **Friends** | Mutual friendships: search users, send / cancel a request, accept / decline. Duplicate, self and invalid requests are rejected server-side. |
| **Realtime** | Supabase Realtime delivers friend-request and cart notifications to the right user only (RLS applies to Realtime). Animated toasts slide from the top with Accept / Decline actions. Activity page shows read/unread notifications with timestamps and mark-as-read. |
| **Profile** | Avatar (Supabase Storage), username, bio, privacy. Viewing someone's profile at `/u/:username` respects privacy; edit only your own. |
| **Settings** | Privacy, language (EN / AR), password change, sign out. |
| **Admin** | Dashboard with real stats and a 14-day carts chart, Products CRUD with image upload, Categories CRUD with drag-and-drop ordering and safe delete, Users management (inspect, restrict, disable, send warning, delete, all audit-logged), Carts overview. |

---

## Tech stack

- **Frontend:** React 19, TypeScript, Vite 7, Tailwind CSS v4, React Router 7, i18next / react-i18next, framer-motion, lucide-react, @dnd-kit
- **Backend:** Supabase (Postgres + RLS, Auth, Storage, Realtime, Edge Functions)
- **Hosting:** any free static host — Vercel or Cloudflare Pages configs are included

---

## Project structure

```
.
├── index.html                     # Google Fonts, meta, #root
├── public/
│   ├── favicon.svg
│   └── _redirects                 # SPA fallback for Cloudflare Pages / Netlify
├── vercel.json                    # SPA fallback for Vercel
├── .env.example                   # Copy to .env.local
├── src/
│   ├── main.tsx                   # Entry: i18n + css + <App />
│   ├── App.tsx                    # Router + provider composition (admin area is lazy-loaded)
│   ├── index.css                  # Tailwind v4 theme: colors, fonts, shadows, keyframes
│   ├── types/database.ts          # Typed Supabase schema + RPC result types
│   ├── lib/                       # supabase client, auth helpers, error mapping, i18n helpers,
│   │                              # notifications text, product ranking, storage cleanup, events
│   ├── i18n/                      # i18next setup + locales/en.json + locales/ar.json
│   ├── contexts/                  # Auth, Toast, Categories, Wishlist, Cart, Notifications
│   ├── hooks/                     # useProducts, useRecommendationSignals, useSidebarBadges, useCartHistoryIds
│   ├── components/
│   │   ├── ui/                    # Button, Input, Select, Modal, ConfirmDialog, Badge, Tabs, Toggle, ...
│   │   ├── layout/                # AppShell, Sidebar, Topbar, ProtectedRoute, AdminRoute, AdminLayout, ...
│   │   ├── products/              # ProductCard, ProductImage
│   │   ├── cart/                  # CartDrawer (+ SendCartModal)
│   │   ├── carts/                 # CartStatusBadge
│   │   ├── profile/               # EditProfileModal
│   │   └── admin/                 # ProductFormModal, CategoryFormModal, CategoryDeleteModal,
│   │                              # UserManageModal, CartsBarChart
│   └── pages/
│       ├── WelcomePage.tsx  ResetPasswordPage.tsx  HomePage.tsx  DiscoverPage.tsx
│       ├── WishlistPage.tsx  FriendsPage.tsx  CartsPage.tsx  ActivityPage.tsx
│       ├── ProfilePage.tsx  UserProfilePage.tsx  SettingsPage.tsx  NotFoundPage.tsx
│       └── admin/                 # AdminDashboardPage, AdminProductsPage, AdminCategoriesPage,
│                                  # AdminUsersPage, AdminCartsPage
└── supabase/
    ├── migrations/
    │   ├── 20261222000100_schema.sql           # Tables, constraints, indexes, triggers
    │   ├── 20261222000200_functions.sql        # SECURITY DEFINER RPCs + auth trigger
    │   ├── 20261222000300_rls.sql              # Grants, RLS policies, function privileges
    │   ├── 20261222000400_storage_realtime.sql # Buckets, storage policies, Realtime publication
    │   └── 20261222000500_seed.sql             # Six starter categories
    ├── admin_setup.sql                         # Promote your account to admin (edit CHANGE_ME)
    ├── functions/resolve-login/index.ts        # Optional Edge Function for username sign-in
    └── tests/security_tests.sql                # Live security test suite (runs in a rolled-back transaction)
```

---

## Setup (one-time, ~15 minutes)

You need a free [Supabase](https://supabase.com) account and Node.js 20+.

### 1. Create the Supabase project

Create a new project at supabase.com and pick a region near your users.

### 2. Run the database migrations

Open **SQL Editor** in the Supabase dashboard and run each file **in order**, one at a time:

1. `supabase/migrations/20261222000100_schema.sql`
2. `supabase/migrations/20261222000200_functions.sql`
3. `supabase/migrations/20261222000300_rls.sql`
4. `supabase/migrations/20261222000400_storage_realtime.sql`
5. `supabase/migrations/20261222000500_seed.sql`

These create all tables, triggers, RPCs, RLS policies, the `avatars` and `product-images` storage buckets, the Realtime publication entries, and the six starter categories.

> With the Supabase CLI you can alternatively link the project (`supabase link --project-ref <ref>`) and run `supabase db push`.

### 3. Configure the frontend environment

```powershell
Copy-Item .env.example .env.local
```

Fill `.env.local` from **Project Settings → API**:

```env
VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<your public anon / publishable key>
```

Only the public anon key belongs in the frontend. **Never** put the `service_role` / secret key in any `VITE_*` variable.

Until these are set, the app shows an honest "Connect your Supabase project" screen instead of pretending to work.

### 4. Install and run

```powershell
npm install
npm run dev
```

Open http://localhost:5173, switch between English and Arabic with the toggle in the header (the choice is saved in `localStorage`).

### 5. Create your account and make it the admin

1. Sign up in the app with your personal account (choose your username).
2. Open `supabase/admin_setup.sql`, replace `CHANGE_ME` with that username, paste it into the SQL Editor and run it.

The `role` column is not writable by any browser or API client — this script is the **only** way an admin is created. Regular users can never promote themselves.

### 6. Authentication settings (Supabase Dashboard → Authentication)

- **URL Configuration:** set **Site URL** to your production URL and add Redirect URLs for every origin you use, e.g.
  - `http://localhost:5173/**`
  - `https://<your-domain>/**`

  The app uses `${origin}/reset-password` for password recovery and `${origin}/` after email confirmation / OAuth.
- **Email confirmation** (Providers → Email): you may leave it ON. New sign-ups then see a "check your email" message and can sign in after confirming. With it OFF they are signed in immediately.
- Locally, Supabase's built-in email sender is rate-limited and only delivers to team members — use **Authentication → Users → Add user** (with "Auto confirm") for quick test accounts, or configure your own SMTP provider.

### 7. Google sign-in (optional)

1. In Google Cloud Console → **APIs & Services → OAuth consent screen**, configure an External app (while in "Testing", add your own Google account as a test user).
2. **Credentials → Create credentials → OAuth client ID → Web application.** Add the authorized redirect URI:
   `https://<your-project-ref>.supabase.co/auth/v1/callback`
3. Supabase Dashboard → **Authentication → Providers → Google**: enable it and paste the Client ID and Client Secret.

If Google is not configured, clicking "Continue with Google" shows a friendly translated error.

### 8. Username sign-in Edge Function (optional)

Email + password sign-in works without any extra setup. To also allow **username + password**, deploy the small `resolve-login` function (it maps username → email server-side using the service-role key, which never leaves the server):

**Dashboard:** Edge Functions → Deploy a new function → name it `resolve-login` → paste `supabase/functions/resolve-login/index.ts` → **disable "Verify JWT"** (callers are not signed in yet).

**Or CLI:**

```powershell
supabase link --project-ref <your-project-ref>
supabase functions deploy resolve-login --no-verify-jwt
```

Optional hardening — restrict which browser origins may call it:

```powershell
supabase secrets set APP_ORIGINS="http://localhost:5173,https://<your-domain>"
```

Without the function, entering a username at sign-in shows a translated "username sign-in is unavailable, use your email" style error; email sign-in is unaffected.

---

## Security model

Security lives in the database, not in hidden buttons:

- **RLS is enabled on every table.** `anon` has no table access at all; only `is_username_available()` is public.
- **Column-level privileges** let users update only `username, bio, avatar_url, privacy` on their **own** profile row. `role`, `is_restricted` and `is_disabled` can never be written by a client.
- **All state changes go through `SECURITY DEFINER` RPCs** with `search_path` pinned. They validate the caller themselves and raise stable error codes (`NOT_FRIENDS`, `ADMIN_ONLY`, `INVALID_STATUS`, …) that the UI translates.
- **Admin checks are done inside the database** (`require_admin()`); admin RPCs raise `ADMIN_ONLY` for anyone else, and the `/admin` route is only a UX layer on top.
- **Friendship is mutual** (`friendships` with ordered pair + unique constraint). Carts can only be sent to an accepted, non-disabled friend; products must be available.
- **Cart workflow:** only the recipient can accept/decline a `pending` cart; only once; either participant can mark an `accepted` cart as `completed`. Non-participants cannot see carts or cart items.
- **Notifications** are readable/updatable only by their owner — including admins (the admin panel only shows audit logs and aggregate cart stats, never private notes).
- **Privacy:** "Friends only" profiles and wishlists are hidden from non-friends; `get_profile()` applies the same rules without exposing raw rows.
- **Storage:** avatars are uploaded only to `avatars/{own-uid}/…` (2 MB max, JPEG/PNG/WebP); product images only by admins to `product-images/…` (5 MB max).
- **Disabled accounts** are blocked from all RPCs and from reading data; **restricted accounts** can browse but cannot perform social actions or upload avatars.
- **Admin audit log:** product/category changes (trigger), category reorder/delete, user status changes, warnings and user deletion are recorded in `admin_actions` with the acting admin.
- **Admin delete safety:** products referenced by any cart cannot be hard-deleted (FK `RESTRICT`) — mark them unavailable instead; history stays intact. Deleting a category reassigns or uncategorises its products, never deletes them.
- **Deleting a user** removes the `auth.users` row; profiles, carts, requests, wishlists, notifications and logs cascade.
- **`resolve-login`** only accepts valid usernames, answers unknown and disabled accounts identically (`NOT_FOUND`), never returns IDs or roles, and sends `Cache-Control: no-store`.

### Attempts that are designed to fail

| Attempt | Result |
| --- | --- |
| Normal user opens `/admin` or calls `admin_dashboard_stats()` / `admin_list_users()` / `admin_reorder_categories()` | `ADMIN_ONLY` (route shows a friendly "admins only" screen) |
| Normal user inserts / updates / deletes a product or category via the API | RLS error `42501` / 0 rows affected |
| User updates another user's profile, or changes their own `role` | 0 rows / permission denied on column |
| User reads or marks read another user's notifications | 0 rows visible / 0 rows updated |
| User sends a cart to a pending friend request, a stranger, or themselves | `NOT_FRIENDS` / `SELF_ACTION` |
| Non-recipient tries to accept / decline a cart | `NOT_ALLOWED` |
| User answers the same cart twice, or completes a non-accepted cart | `INVALID_STATUS` |
| Anonymous client reads any table or calls any admin RPC | permission denied |
| Restricted user sends friend requests, sends carts, toggles wishlist, uploads avatar | `ACCOUNT_RESTRICTED` / RLS error |
| `/admin` API call from a non-admin via the browser console | same RPC errors — the UI is not the security boundary |

---

## Testing

```powershell
npm run typecheck   # tsc --noEmit
npm run build       # typecheck + production build
```

### Database security suite (live project)

`supabase/tests/security_tests.sql` is a self-contained suite for your **real** Supabase project. Paste it into the SQL Editor and run it. It creates four temporary users (one admin, three members) inside a single transaction, exercises the security table above plus the happy paths (friend accept, cart send → accept → complete, admin stats, warning delivery, restriction, user deletion), and **rolls everything back**.

- All checks pass → you get the row `ALL LIVE SECURITY TESTS PASSED` and nothing is left in the database.
- Any check fails → you get an error like `FAIL [alice] …` and the transaction aborts (nothing is committed).
- NOTICE lines beginning with `PASS` appear in `psql` / CLI output.

### What has been verified so far — honestly

| Check | Status |
| --- | --- |
| TypeScript strict typecheck + production build | ✅ passed |
| Backend logic on a simulated Postgres (PGlite with Supabase Auth/Storage stubs): schema, triggers, RPCs, RLS, privacy, carts, admin ops, storage policies, `admin_setup.sql` guard | ✅ **212 / 212 assertions passed** |
| `security_tests.sql` itself | ✅ executed end-to-end in the same PGlite environment; rollback verified clean |
| i18n key parity (EN ⇄ AR, all keys, plural forms) and all keys used in code exist | ✅ checked by script |
| Public UI in headless Edge: setup screen, welcome / sign-in (EN + AR desktop, AR mobile), sign-up (EN desktop, AR mobile), expired reset link (AR), 404 (EN) | ✅ rendered with no console errors, no horizontal overflow; screenshots reviewed |
| **Live Supabase project**: auth flows, email delivery, Google OAuth, Storage upload, Realtime toasts, RLS against Supabase's real roles, Edge Function, and every signed-in page | ⏳ **not yet executed** — no project credentials were available while building. Run the SQL suite above and click through the app after Step 5–8 to verify. |

---

## Deploying for free

### Vercel

1. Push the project to GitHub and import it in Vercel.
2. Framework preset: **Vite**. Build command `npm run build`, output directory `dist`.
3. Add environment variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (Production + Preview).
4. `vercel.json` already rewrites unknown paths to `/index.html` so routes like `/carts/sent` work on refresh.

### Cloudflare Pages

1. Connect the repository; build command `npm run build`, output directory `dist`.
2. Add the same two environment variables.
3. `public/_redirects` (copied to `dist/_redirects`) handles the SPA fallback.

### After deploying

- Supabase **Authentication → URL Configuration**: set Site URL to your live URL and add `https://<your-domain>/**` to Redirect URLs (needed for OAuth, email confirmation and password reset).
- If you deployed `resolve-login`, add your live origin to `APP_ORIGINS` (or redeploy with it set).
- Free tiers are enough for a friends-and-family app. Supabase pauses inactive free projects; keep that in mind for long-term use.

---

## Design system

- **Palette:** warm cream paper (`cream-50…400`) with a subtle dot texture, dark chocolate typography (`cocoa-50…900`), tangerine orange accents (`tangerine-50…800`), plus honey / berry / sage / sky / grape support colors for categories and badges.
- **Type:** Fredoka (display) + Nunito (body); Arabic swaps to Baloo Bhaijaan 2 + Tajawal via `:root:lang(ar)`.
- **Shape & motion:** large rounded corners (`rounded-4xl`), soft shadows (`shadow-soft`, `shadow-lift`), gentle float / fade-up animations, and a `prefers-reduced-motion` fallback.
- **RTL:** all layout uses logical properties (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start/end`), so Arabic mirrors automatically. Icons that imply direction are flipped with `rtl:rotate-180`.
- **States:** every data view has loading skeletons, empty states, error states with retry, and success feedback through toasts.

### Internationalisation

- Dictionaries: `src/i18n/locales/en.json` and `ar.json`. English is the default; the selected language persists under `mc_lang` and updates `<html lang dir>`.
- When adding a key, add it to **both** files. English uses `_one/_other` plurals; Arabic uses `_zero/_one/_two/_few/_many/_other`. Numbers are rendered with Latin digits in Arabic (`ar-u-nu-latn`).
- Server error codes (`NOT_FRIENDS`, `ADMIN_ONLY`, …) are machine-readable and mapped to translated messages in `src/lib/errors.ts` + `errors.codes.*`.

---

## Known limitations & out of scope for v1

- **No live backend was attached during development**, so live Supabase verification is the one remaining step (see the testing table). Everything backend-side was exercised against PGlite running the exact migration SQL, not against a hosted project.
- **Username sign-in** needs the optional `resolve-login` Edge Function (Step 8). Email sign-in works without it.
- **Product images:** one image per product; image is required.
- **Product deletion:** a product that has ever been in a cart cannot be hard-deleted (history stays intact). Mark it unavailable instead — it disappears from shopping views but stays in past carts.
- **Catalog loading:** the product catalog is loaded in one query and kept fresh with Realtime; Discover filters client-side. Fine for a friends-and-family catalog, but very large catalogs (thousands of products) would want server-side pagination/full-text search.
- **Admin Carts page** shows aggregate counters, the 14-day chart and the 6 most recent carts (same privacy-safe data as the dashboard) — not a full cart browser. Admins deliberately cannot read private cart notes or members' notifications.
- **Username changes** change `/u/:username`; old profile links are not redirected.
- **Email sending** in local dev relies on Supabase's built-in SMTP (limited). Configure custom SMTP for production-quality delivery.
- **Rate limiting** of sign-in / sign-up is provided by Supabase Auth defaults; there is no custom application-level rate limiter.
- **Bundle:** the main JS chunk is ~150 kB gzipped plus vendor chunks (Supabase, framer-motion, i18n); admin screens are lazy-loaded on demand. Vite may still print a size-warning for the main chunk.
- **Not in v1 by design:** stores / multi-store marketplace / countries, payments or checkout, and private messaging between friends. The schema keeps products/carts separate so a future store dimension can be added without rewriting the core.

---

## Stage report

| Stage | Status | Notes |
| --- | --- | --- |
| **1 — Foundation** | ✅ Done | Vite + React + TS + Tailwind v4 scaffold, strict TS config, design tokens/fonts, i18n setup (EN/AR), UI primitives, layout shell. |
| **2 — Supabase** | ✅ Done (code) / ⏳ needs your project | Five migrations: schema, RPCs, RLS, storage + realtime, seed. `admin_setup.sql`. Validated on PGlite (212 assertions). |
| **3 — Core features** | ✅ Done | Welcome/auth pages, Home ranking, Discover, Wishlist, Cart drawer + send flow, cart statuses, Profile, Settings, avatar upload. Public screens smoke-tested in headless browser. |
| **4 — Social** | ✅ Done | Friends (search, requests, accept/decline/cancel), mutual friendships, user profiles with privacy, friends-only cart recipients. |
| **5 — Real-time** | ✅ Done (code) / ⏳ needs your project | Supabase Realtime subscriptions for notifications/carts/products, toast component with Accept/Decline actions, Activity page, unread badges. |
| **6 — Admin** | ✅ Done | Dashboard, Products, Categories (drag-and-drop, safe delete), Users (restrict/disable/warn/delete), Carts overview, lazy-loaded admin bundle, audit log. |
| **7 — Testing & refinement** | 🟡 Partially verified | Typecheck/build ✅, backend 212/212 ✅, i18n parity ✅, public UI browser-smoke-tested ✅. **Pending:** live Supabase run of `security_tests.sql` and manual click-through of signed-in flows with real credentials. Polish from UI smoke tests: welcome floating icons no longer clipped, Button icon spacing, removed a redundant 404 link. |

**What the owner still needs to do:** follow Setup Steps 1–5 (mandatory: Supabase project, run 5 migrations, `.env.local`, create account, run `admin_setup.sql` with your username), then optionally Steps 6–8 (URL config, Google OAuth, `resolve-login` deploy), then run `supabase/tests/security_tests.sql` in the SQL Editor.
