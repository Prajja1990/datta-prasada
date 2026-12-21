// Run from the project root after installing @electric-sql/pglite in supabase/.temp/retention-test.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { names, recover } from './retention.mjs';
const { PGlite } = createRequire(new URL('../../supabase/.temp/retention-test/package.json',import.meta.url))('@electric-sql/pglite');

test('retention permissions, changed payments, atomic cascades, replay',async()=>{
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated;
      create schema auth;
      create function auth.uid() returns uuid language sql as $$ select '00000000-0000-0000-0000-000000000001'::uuid $$;
      create function auth_has_role(text) returns boolean language sql as $$ select current_setting('test.role',true)=$1 $$;
      create table user_profiles(id uuid,full_name text);
      create table audit_logs(actor_id uuid,actor_name text,action text,entity_type text,entity_id uuid,old_values jsonb);
      create table orders(id int primary key,created_at timestamptz,order_status text,payment_status text);
      insert into orders values(1,'2020-01-31 19:00+00','COMPLETED','PAID'),(2,'2020-02-12','PLACED','PENDING');
      set timezone='UTC';
    `);
    for(const table of names.slice(1)) await db.exec('create table '+table+'(order_id int references orders on delete cascade, amount numeric);insert into '+table+' values(1,1.00)');
    await db.exec(readFileSync('supabase/migrations/20261221000000_verified_retention.sql','utf8'));
    await db.exec(`
      create function auth_has_permission(text) returns boolean language sql as $$ select true $$;
      alter table orders add column token_number text default 'DP-001', add column total_amount numeric default 105, add column payment_method text default 'CASH';
      alter table order_items add column item_name text default 'Idli',add column quantity int default 2,add column total_price numeric default 100;
      alter table order_feedback add column rating int default 5;
      insert into orders values(3,'2020-02-01','COMPLETED','PAID','TEST-001',200,'UPI'),
        (4,'2020-03-01','COMPLETED','PAID','DP-002',120,'UPI');
      insert into order_feedback values(3,1,1),(4,1,3);
    `);
    await db.exec(readFileSync('supabase/migrations/20261222000000_local_retention_summaries.sql','utf8'));
    await db.exec("create table menu_items(id uuid, image_url text); alter table orders add column updated_at timestamptz, add column tracking_token text;");
    await db.exec(readFileSync('supabase/migrations/20261223000000_free_plan_performance.sql','utf8'));
    const reports = async()=> (await db.query(`select get_sales_report('ALL')-'orders'-'generatedAt' as sales,
      get_sales_report('CUSTOM','2020-02-01','2020-02-01')-'orders'-'generatedAt' as day,
      get_overall_customer_rating() as rating`)).rows[0];
    const before = await reports();
    assert.equal(before.day.totalRevenue,105);
    assert.equal(before.sales.monthlySales.length,2);
    assert.deepEqual(before.rating,{review_count:2,average_rating:4});
    const preview = async()=> (await db.query("select manage_order_retention('2020-02-01') as result")).rows[0].result;
    await assert.rejects(preview,/Super Admin/);
    await db.exec("set test.role='SUPER_ADMIN'");
    await assert.rejects(db.query("select manage_order_retention((date_trunc('month',now() at time zone 'Asia/Kolkata') - interval '1 month')::date)"),/60 days/);
    assert.equal((await preview()).receipt,null);
    const tables = {}, chunks = {};
    for(const n of names) {
      const rows = (await db.query('select row_to_json(t)::text as line from '+n+' t')).rows;
      tables['public.'+n]=[{id:n,count:rows.length}];
      chunks[n]=Buffer.from(rows.map(r=>r.line).join('\n'));
    }
    const digest = recover({read:()=>JSON.stringify({version:1,ref:'test',tables}),get:n=>chunks[n]},'file','2020-02','test');
    const attest = fingerprint => db.query("select datta_retention.attest('2020-02-01','daily/2020-03-01-abc.enc',$1)",[fingerprint]);
    await assert.rejects(()=>attest('wrong'),/match/);
    await attest(digest);
    const receipt=(await preview()).receipt;
    assert.ok(receipt);
    const remove = phrase => db.query("select manage_order_retention('2020-02-01',$1,$2)",[receipt,phrase]);
    await assert.rejects(()=>remove('wrong'),/confirmation/);
    await db.exec('update payments set amount=2.00');
    await assert.rejects(()=>remove('REMOVE 2020-02 2'),/confirmation/);
    await db.exec('update payments set amount=1.00');
    await remove('REMOVE 2020-02 2');
    await assert.rejects(()=>remove('REMOVE 2020-02 2'),/confirmation/);
    assert.deepEqual((await db.query('select id from orders order by id')).rows,[{id:2},{id:4}]);
    for(const n of names.slice(1)) assert.equal((await db.query('select * from '+n+' where order_id in (1,3)')).rows.length,0);
    assert.deepEqual(await reports(),before);
    assert.equal((await db.query('select * from audit_logs')).rows.length,1);
  } finally { await db.close(); }
});
