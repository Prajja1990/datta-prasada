-- Deploy the WebP files before applying this migration. No automatic deletion.
begin;
create index if not exists idx_orders_updated_at on public.orders(updated_at);
create index if not exists idx_orders_number_created on public.orders(token_number,created_at desc);

update public.menu_items set image_url='/menu-photos/54981681a3125f4902f723de.webp'
where id in ('7718ec67-ea64-43b6-9753-9015703904ce','1b627e4e-ef72-4ab3-946e-87e564dac007')
  and md5(image_url)='e6daf9453c28f2f0e9f16f3e459d7ad8';

create or replace function public.get_tracking_state(p_tracking_token text)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('status',o.order_status,'payment',o.payment_status,'updated',o.updated_at)
  from public.orders o where o.tracking_token=p_tracking_token and length(p_tracking_token)>=32
$$;
revoke all on function public.get_tracking_state(text) from public;
grant execute on function public.get_tracking_state(text) to anon,authenticated;

create or replace function public.get_capacity_snapshot()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null or public.auth_has_role('SUPER_ADMIN') is not true then
    raise exception 'Super admin required' using errcode='42501';
  end if;
  return jsonb_build_object('database_bytes',pg_database_size(current_database()),
    'today',(select count(*) from public.orders where created_at >=
    ((now() at time zone 'Asia/Kolkata')::date::timestamp at time zone 'Asia/Kolkata')),
    'oldest',(select min(created_at) from public.orders));
end $$;
revoke all on function public.get_capacity_snapshot() from public,anon;
grant execute on function public.get_capacity_snapshot() to authenticated;

create or replace function public.manage_order_retention(p_month date,p_receipt uuid default null,p_confirmation text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  batch jsonb;
  proof datta_retention.receipts;
  valid boolean;
  removed integer;
  today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if auth.uid() is null or public.auth_has_role('SUPER_ADMIN') is not true then
    raise exception 'Active Super Admin required' using errcode='42501';
  end if;
  if p_month is null or extract(day from p_month)<>1 or p_month + interval '1 month' > today - 60 then
    raise exception 'Choose a full month that ended at least 60 days ago.';
  end if;
  if p_receipt is not null then
    -- Fail immediately if checkout or a payment update is writing to these tables.
    lock table public.orders, public.order_items, public.order_status_history, public.payments,
      public.order_feedback in share row exclusive mode nowait;
    if exists(select 1 from pg_constraint where contype='f' and (
      (confrelid='public.orders'::regclass and conrelid not in ('public.order_items'::regclass,
      'public.order_status_history'::regclass,'public.payments'::regclass,'public.order_feedback'::regclass))
      or confrelid in ('public.order_items'::regclass,'public.order_status_history'::regclass,
        'public.payments'::regclass,'public.order_feedback'::regclass))) then
      raise exception 'Related tables changed. Review backup coverage first.';
    end if;
  end if;
  batch := datta_retention.batch(p_month);
  select * into proof from datta_retention.receipts where period=p_month for update;
  valid := proof.id is not null and proof.used_at is null and proof.checked_at > clock_timestamp()-interval '1 hour'
    and proof.fingerprint = batch->>'fingerprint' and (batch->>'orders')::int>0;
  if p_receipt is null then
    return (batch-'fingerprint') || jsonb_build_object('receipt',case when valid then proof.id end,
      'verified',proof.checked_at,'snapshot',proof.snapshot,'removedAt',proof.used_at);
  end if;
  if valid is not true or proof.id is distinct from p_receipt or
    p_confirmation is distinct from 'REMOVE '||to_char(p_month,'YYYY-MM')||' '||(batch->>'orders') then
    raise exception 'Verification expired, records changed or confirmation is incorrect. Verify again.';
  end if;
  -- Group items and feedback separately to avoid multiplying order totals.
  with eligible as materialized (
    select id,(created_at at time zone 'Asia/Kolkata')::date as day,total_amount,payment_method
    from public.orders where created_at >= (p_month::timestamp at time zone 'Asia/Kolkata')
      and created_at < ((p_month + interval '1 month') at time zone 'Asia/Kolkata')
      and order_status='COMPLETED' and payment_status='PAID' and token_number not like 'TEST-%'
  ), items as (
    select e.day,i.item_name as name,sum(i.quantity) as quantity,sum(i.total_price) as revenue
    from eligible e join public.order_items i on i.order_id=e.id group by e.day,i.item_name
  ), reviews as (
    select e.day,sum(f.rating) as score,count(f.rating) as reviews
    from eligible e join public.order_feedback f on f.order_id=e.id group by e.day
  )
  insert into datta_retention.sales_daily(receipt,day,orders,revenue,cash,upi,score,reviews,dishes)
  select proof.id,e.day,count(*),sum(e.total_amount),
    coalesce(sum(e.total_amount) filter(where e.payment_method='CASH'),0),
    coalesce(sum(e.total_amount) filter(where e.payment_method='UPI'),0),
    coalesce(r.score,0),coalesce(r.reviews,0),
    coalesce((select jsonb_agg(to_jsonb(i)-'day') from items i where i.day=e.day),'[]'::jsonb)
  from eligible e left join reviews r using(day) group by e.day,r.score,r.reviews;

  delete from public.orders where created_at >= (p_month::timestamp at time zone 'Asia/Kolkata')
    and created_at < ((p_month + interval '1 month') at time zone 'Asia/Kolkata')
    and order_status='COMPLETED' and payment_status='PAID';
  get diagnostics removed = row_count;
  if removed <> (batch->>'orders')::int then raise exception 'Order count changed'; end if;
  update datta_retention.receipts set used_at=clock_timestamp() where id=proof.id;
  insert into public.audit_logs(actor_id,actor_name,action,entity_type,entity_id,old_values)
    values(auth.uid(),(select full_name from public.user_profiles where id=auth.uid()),
      'ARCHIVED_ORDERS_REMOVED','orders',proof.id,batch || jsonb_build_object('period',p_month,'snapshot',proof.snapshot));
  return jsonb_build_object('removed',removed);
end $$;
revoke all on function public.manage_order_retention(date,uuid,text) from public,anon,authenticated;
grant execute on function public.manage_order_retention(date,uuid,text) to authenticated;
commit;
