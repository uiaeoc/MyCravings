-- ════════════════════════════════════════════════════════════════════
-- My Cravings — 0005: Initial categories
-- Stable UUIDs make this migration idempotent.
-- (Products are added by the admin from the Admin Panel — no mock catalog.)
-- ════════════════════════════════════════════════════════════════════

insert into public.categories (id, name_en, name_ar, icon, sort_order)
values
  ('11111111-1111-4111-8111-111111111101', 'Sweets',  'حلويات',   'Candy',          1),
  ('11111111-1111-4111-8111-111111111102', 'Food',    'طعام',     'UtensilsCrossed', 2),
  ('11111111-1111-4111-8111-111111111103', 'Drinks',  'مشروبات',  'CupSoda',        3),
  ('11111111-1111-4111-8111-111111111104', 'Snacks',  'سناكس',    'Popcorn',        4),
  ('11111111-1111-4111-8111-111111111105', 'Gifts',   'هدايا',    'Gift',           5),
  ('11111111-1111-4111-8111-111111111106', 'Flowers', 'زهور',     'Flower2',        6)
on conflict (id) do nothing;
