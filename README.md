# 🍰 My Cravings

**Share what you crave with the people you love.**

My Cravings is a small social web app. You build a cart of treats, send it to a friend, and they accept, decline, or mark it as done. There is no store, no checkout and no payment — just cravings between friends.

The interface works in **English and العربية**, with full right-to-left support.

---

## Features

- **Accounts** — sign up with a unique username and email, sign in with email or username, reset your password, and sign out from one device or all devices.
- **Catalog** — browse cravings with images, categories and prices. Sort by most popular, recently added, or personalized recommendations.
- **Discover** — search and filter the catalog by category.
- **Wishlist** — save cravings to your own list, with visibility you control.
- **Carts** — add several items with quantities and a personal note, then send the cart to an accepted friend.
- **Cart status** — a sent cart moves from `pending` to `accepted` or `declined`, and then to `completed`. Both sides see Sent and Received lists.
- **Friends** — search people, send requests, and accept or decline them. Friendships are always mutual.
- **Live updates** — friend requests and cart updates appear as notifications without a page reload.
- **Activity** — one page for all notifications, with read and unread states.
- **Profiles** — avatar, bio and privacy settings. Public profile pages live at `/u/:username`.
- **Settings** — privacy, language, password and sessions.
- **Admin panel** — dashboard with real numbers, products and categories management, user management, and a carts overview.

---

## Tech stack

| Layer | Tools |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4, React Router, i18next, framer-motion |
| Backend | Supabase — Postgres, Auth, Storage, Realtime, Edge Functions |
| Security | Row Level Security (RLS) on every table, with all writes through validated database functions |
| Hosting | Any static host (configs for Vercel and Cloudflare Pages included) |

---

## Getting started

You need Node.js 20+ and a free [Supabase](https://supabase.com) project.

**1. Create the database**

In your Supabase project, open the SQL Editor and run these files in order:

```
supabase/migrations/20261222000100_schema.sql
supabase/migrations/20261222000200_functions.sql
supabase/migrations/20261222000300_rls.sql
supabase/migrations/20261222000400_storage_realtime.sql
supabase/migrations/20261222000500_seed.sql
```

**2. Add your environment variables**

```bash
cp .env.example .env.local
```

Then fill in the two values from **Project Settings → API**:

```env
VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<your public anon key>
```

Only the public anon key goes in the frontend. Never put the `service_role` key in a `VITE_*` variable.

**3. Run the app**

```bash
npm install
npm run dev
```

Open <http://localhost:5173>.

**4. Create your admin account**

Sign up in the app, then open `supabase/admin_setup.sql`, replace `CHANGE_ME` with your username, and run it in the SQL Editor.

**5. Set your URLs**

In **Authentication → URL Configuration**, set the Site URL and add a redirect URL for each origin you use, for example `http://localhost:5173/**`.

### Optional setup

- **Username sign-in** — deploy the `resolve-login` Edge Function from `supabase/functions/resolve-login/index.ts` and turn off "Verify JWT" for it. Email sign-in works without it.
- **Google sign-in** — enable the Google provider in Supabase and add `https://<your-project-ref>.supabase.co/auth/v1/callback` as an authorized redirect URI in Google Cloud Console.
- **Custom email** — the built-in email sender is rate-limited. Configure your own SMTP provider for production.

---

## Project structure

```
src/
├── components/   # UI primitives, layout, product, cart and admin components
├── contexts/     # Auth, cart, wishlist, categories, notifications, toasts
├── hooks/        # Products, recommendations, sidebar badges
├── i18n/         # i18next setup + en.json / ar.json
├── lib/          # Supabase client, auth helpers, error mapping, utilities
├── pages/        # App screens (admin screens are lazy-loaded)
└── types/        # Typed database schema

supabase/
├── migrations/   # Schema, functions, RLS, storage, seed data
├── functions/    # resolve-login Edge Function
├── admin_setup.sql
└── tests/        # Database security test suite
```

---

## Security

Security is enforced in the database, not in the interface.

- RLS is on for every table. Anonymous users have no table access.
- Users can change only their own username, bio, avatar and privacy setting. Roles and account flags are read-only for clients.
- Every state change runs through a database function that checks the caller and returns a clear error code.
- Carts are visible only to the two people in them. Admins cannot read private notes.
- "Friends only" profiles and wishlists are hidden from strangers.
- Uploads are limited by bucket, owner and file type.
- Admin actions are written to an audit log.

`supabase/tests/security_tests.sql` runs a full security check inside one transaction and rolls everything back.

---

## Build and deploy

```bash
npm run typecheck   # TypeScript check
npm run build       # typecheck + production build into dist/
```

To deploy, import the repository in Vercel or Cloudflare Pages, set the build command to `npm run build` and the output directory to `dist`. Add the same two environment variables. After deployment, add your live URL to the Supabase URL Configuration.

---

## License

No license has been added yet. All rights reserved by the author.
