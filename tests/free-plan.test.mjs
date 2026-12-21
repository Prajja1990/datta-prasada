// No network client or environment credentials. Every run starts with an empty in-memory database.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
const require = createRequire(new URL('../supabase/.temp/retention-test/package.json', import.meta.url));
const { PGlite } = require('@electric-sql/pglite');
const { pgcrypto } = require('@electric-sql/pglite/contrib/pgcrypto');
const migration = name => readFileSync(new URL('../supabase/migrations/' + name + '.sql', import.meta.url),'utf8');
const base = migration('20261212000000_complete_setup');
const offers = migration('20261216000000_combo_and_addon_offers');
function section(sql, start, end) {
  const i = sql.indexOf(start), j = sql.indexOf(end, i);
  assert.ok(i >= 0 && j > i);
  return sql.slice(i, j);
}

test('300 two-item orders against the application SQL, in memory only', async () => {
  const db = new PGlite({ extensions: { pgcrypto } });
  const one = async (sql, args=[]) => (await db.query(sql,args)).rows[0];
  try {
    await db.exec(`
      create extension pgcrypto;
      create role anon; create role authenticated;
      create schema auth;
      create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
      create function auth_has_permission(text) returns boolean language sql as $$ select true $$;
      create function auth_has_role(text) returns boolean language sql as $$ select false $$;
      create table user_profiles(id uuid primary key);
      create table restaurant_settings(id int,parcel_charge numeric);
      insert into restaurant_settings values(1,5);
      create schema datta_retention;
      create table datta_retention.receipts(id uuid);
      ${section(base,'CREATE TABLE IF NOT EXISTS public.categories','CREATE OR REPLACE FUNCTION public.create_order_with_token')}
      alter table orders add column parcel_charge numeric;
      ${section(offers,'ALTER TABLE public.menu_items','CREATE OR REPLACE FUNCTION public.save_menu_offer')}
      ${section(offers,'CREATE OR REPLACE FUNCTION public.validate_menu_offers','COMMIT;')}
      ${section(base,'CREATE OR REPLACE FUNCTION public.advance_order_status','GRANT EXECUTE ON FUNCTION public.set_order_payment_status')}
      ${section(base,'CREATE OR REPLACE FUNCTION public.get_order_by_tracking_token','REVOKE ALL ON FUNCTION public.get_order_by_tracking_token')}
      insert into categories(name,name_kn) values ('Breakfast','Breakfast');
      insert into menu_items(category_id,name,name_kn,price)
        select id,dish,dish,50 from categories cross join unnest(array['Idli','Vade']) dish;
    `);
    // Only install quote and settlement SQL. No payment SDK, webhook or network.
    const gatewaySQL = readFileSync(new URL('../supabase/razorpay_checkout.sql', import.meta.url),'utf8');
    await db.exec('create role service_role;' + section(gatewaySQL,'begin;', '-- Separate counter') +
      gatewaySQL.slice(gatewaySQL.indexOf('create or replace function public.finish_razorpay')));
    await db.exec(migration('20261223000000_free_plan_performance'));
    await assert.rejects(db.query('select get_capacity_snapshot()'), /Super admin required/);
    const items = (await one("select jsonb_agg(jsonb_build_object('menu_item_id',id,'quantity',1)) as cart from menu_items")).cart;
    const tokens = new Set();
    const timings = [];
    let checks = 0;
    const started = performance.now();
    for (let i=0; i<300; i++) {
      const t = performance.now();
      const type = i%2 ? 'TAKEAWAY' : 'DINE_IN';
      let result;
      if (i%4 < 2) {
        ({ result } = await one("select create_order_with_token('Synthetic','0000000000',$1,null,0,0,0,'CASH','PENDING',null,$2) as result",
          [type,JSON.stringify(items)]));
        timings.push(performance.now()-t);
        if (!i) await assert.rejects(db.query("select advance_order_status($1,'ACCEPTED','staff')",[result.order_id]),/paid|payment/i);
        await one("select set_order_payment_status($1,'PAID','staff')",[result.order_id]);
      } else {
        const cart = JSON.stringify({type,items,name:'Synthetic',mobile:'0000000000'});
        await db.query("insert into razorpay_checkouts(gateway_id,amount,cart,test_mode) values($1,checkout_quote($2::jsonb),$2::jsonb,false)",['mock'+i,cart]);
        const settle = () => one("select finish_razorpay($1,$2) as receipt",['mock'+i,'fake'+i]);
        const {receipt} = await settle();
        timings.push(performance.now()-t);
        assert.deepEqual((await settle()).receipt,receipt);
        result = await one('select id order_id,token_number,tracking_token,total_amount::int from orders where tracking_token=$1',[receipt.tracking_token]);
      }
      assert.equal(result.total_amount, i%2 ? 110:105);
      tokens.add(result.token_number);
      const id = result.order_id;
      for (const status of ['ACCEPTED','PREPARING','READY','COMPLETED']) {
        await one("select advance_order_status($1,$2,'staff')",[id,status]);
        const { state } = await one('select get_tracking_state($1) as state',[result.tracking_token]);
        assert.equal(state.status,status);
        assert.equal(state.payment,'PAID');
        checks++;
      }
      const { ticket } = await one('select get_order_by_tracking_token($1) as ticket',[result.tracking_token]);
      assert.equal(ticket.items.length,2);
      assert.equal(ticket.order.order_status,'COMPLETED');
    }
    assert.equal(tokens.size,300);
    const stats = await one(`select (select count(*)::int from payments) payments,
      (select count(*)::int from order_items) items,(select count(*)::int from order_status_history) history,
      (select sum(amount)::int from payments) total`);
    assert.deepEqual(stats,{payments:300, items:600, history:1650,total:32250});
    timings.sort((a,b)=>a-b);
    console.log({ ...stats, checks, elapsedMs: Math.round(performance.now()-started), checkoutSQLP95ms:timings[284].toFixed(2) });
    const feed = await db.query('select o.*, (select json_agg(i) from order_items i where i.order_id=o.id) order_items from orders o');
    console.log('300-order compressed snapshot bytes', gzipSync(JSON.stringify(feed.rows)).length);
    await db.exec(`insert into orders(token_number,token_date,tracking_token,customer_name,customer_mobile,order_type,payment_method,order_status,created_at,updated_at)
      select 'OLD-'||i,current_date-2,gen_random_uuid()::text,'Synthetic','0000000000','DINE_IN','CASH',
        case when i=1 then 'READY' else 'COMPLETED' end, now()-interval '2 days',now()-interval '2 days' from generate_series(1,18000) i;
      insert into order_items(order_id,item_name,quantity,unit_price,total_price,menu_item_id)
        select o.id,m.name,1,50,50,m.id from orders o cross join menu_items m where token_number like 'OLD-%';
      insert into payments(order_id,amount,payment_status) select id,105,'PAID' from orders where token_number like 'OLD-%';
      insert into order_status_history(order_id,new_status,changed_by_name)
        select id,state,'Synthetic staff' from orders cross join unnest(array['PLACED','PLACED','ACCEPTED','PREPARING','READY','COMPLETED']) state where token_number like 'OLD-%';
      analyze orders;`);
    assert.equal((await one("select count(*)::int n from orders where created_at>=current_date or order_status in ('PLACED','ACCEPTED','PREPARING','READY')")).n,301);
    const {bytes} = await one("select sum(pg_total_relation_size(relid))::int bytes from pg_stat_user_tables where relname in ('orders','order_items','payments','order_status_history','razorpay_checkouts')");
    assert.ok(bytes>0 && bytes<300000000);
    console.log('Core order tables and indexes bytes',bytes);
    const plan = await db.query("explain analyze select * from orders where updated_at>now()-interval '1 day' order by created_at desc");
    assert.match(JSON.stringify(plan.rows), /idx_orders_updated_at/);
    console.log(plan.rows.map(x=>x['QUERY PLAN']).filter(x=>/idx_orders_updated_at|Execution Time/.test(x)));
  } finally { await db.close(); }
});
