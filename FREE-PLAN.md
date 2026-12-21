# Datta Prasada capacity and rollout

## Local checks

Use Node 24. Install app dependencies with `npm ci` and backup dependencies with `npm ci --prefix scripts/backup --ignore-scripts`. Install the embedded Postgres test dependency with `npm install --prefix supabase/.temp/retention-test @electric-sql/pglite@0.6.3`. Run `npm run test:capacity`. The tests use synthetic records, in-memory PostgreSQL, stub permissions and simulated gateway confirmations. They do not need Supabase credentials. Never point the workload at a live database.

The test processes 300 sequential two-item orders, half cash, half simulated online. It replays online settlement, checks tracking and payments, then adds 18,000 prior orders with items, payments and history for a query plan check. It measures local SQL time, not concurrent hosted throughput. The archive test separately exercises 31 days of 300 synthetic orders per day.

## Traffic budget

The model in tests/polling-budget.test.mjs assumes 31 days, 300 ordering visits per day, two menu loads, two active staff displays for 12 hours, and ten minutes of tracking including five minutes preparing. Response sizes are allowances, not billing telemetry. It estimates 2.64 GB plus 0.5 GB reserve. With four displays, 1,200 daily visits and 20 minutes tracking, the model exceeds 5 GB. Check organization-wide Supabase Usage weekly and review actual transfer at 3.5 GB. Check other projects, extra open tabs, long-running orders, database backups, failed checkouts and admin reports. Do not rely on the model as a spending cap.

The dashboard counts Supabase requests in this browser tab and measures time to response headers. Database size comes from PostgreSQL. The app does not have a billing token. Do not put a management token into Vite.

## Rollout after review

1. Run `npm run build:pages` with existing production build variables. Deploy the website assets before changing the two database image paths. Verify /menu-photos/54981681a3125f4902f723de.webp returns an image. Keep original photos available for old links and admin forms.
2. Confirm the two prior retention migrations are installed. Apply only the new 20261223000000_free_plan_performance.sql migration in a maintenance window. It adds indexes, a compact tracking RPC, a Super Admin capacity RPC, changes two exact-match embedded images and enforces a minimum 60-day retention period. Before migration tracking falls back to full lookups and capacity metrics are unavailable.
3. Check the menu, both offer images, a staff feed, the kitchen feed and Super Admin overview. Confirm only authorized staff see capacity information.
4. Review storage at 300 MB. Use Backup & Retention monthly only after verified local recovery. Whole-month cleanup retains at least 60 days and can leave nearly 90 days of detailed records. This does not delete unmatched payments, abandoned checkouts, cancelled orders or audit logs. Check those separately. No automated deletion is enabled.
5. For future image additions run `npm run photos:sync` for Supabase images or `node scripts/optimize-menu.mjs` after adding static images. Include the WebP files and generated map with the site deployment.
