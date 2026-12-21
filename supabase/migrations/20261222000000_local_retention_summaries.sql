-- Daily facts preserve arbitrary date ranges. Receipts separate late completions in the same month.
create table datta_retention.sales_daily (
  receipt uuid not null, day date not null, orders bigint not null,
  revenue numeric not null, cash numeric not null, upi numeric not null,
  score bigint not null, reviews bigint not null, dishes jsonb not null,
  primary key(day,receipt)
);
alter table datta_retention.sales_daily enable row level security;
create view datta_retention.sales_monthly as
select date_trunc('month',day::timestamp)::date as month, sum(orders) orders, sum(revenue) revenue,
  sum(cash) cash, sum(upi) upi, sum(score) score, sum(reviews) reviews
from datta_retention.sales_daily group by 1;
revoke all on datta_retention.sales_daily,datta_retention.sales_monthly from public,anon,authenticated;

drop function datta_retention.attest(date,text,text,text);
create function datta_retention.attest(p_month date,p_snapshot text,p_local text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if p_snapshot is null or p_snapshot !~ '^daily/[0-9-]+[a-f0-9-]+[.]enc$'
    or p_local is null
    or p_local is distinct from (datta_retention.batch(p_month)->>'fingerprint')
    then raise exception 'Restored data does not match current records'; end if;
  insert into datta_retention.receipts(period,snapshot,fingerprint)
    values(p_month,p_snapshot,p_local)
    on conflict(period) do update set id=gen_random_uuid(), snapshot=excluded.snapshot,
      fingerprint=excluded.fingerprint,checked_at=clock_timestamp(),used_at=null;
end $$;
revoke all on all functions in schema datta_retention from public,anon,authenticated;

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
  if p_month is null or extract(day from p_month)<>1 or p_month + interval '1 month' > today - 30 then
    raise exception 'Choose a full month that ended at least 30 days ago.';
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


create or replace function public.get_overall_customer_rating() returns jsonb
language sql stable security definer set search_path='' as $$
  with ratings as (
    select sum(f.rating)::numeric score,count(f.rating) reviews
    from public.order_feedback f join public.orders o on o.id=f.order_id
    where o.order_status='COMPLETED' and o.token_number not like 'TEST-%'
    union all select score,reviews from datta_retention.sales_daily
  )
  select jsonb_build_object('average_rating',round(sum(score)/nullif(sum(reviews),0),1),
    'review_count',sum(reviews)) from ratings;
$$;

create or replace function public.get_sales_report(p_range text default 'TODAY', p_start_date date default null, p_end_date date default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$

DECLARE
    v_since TIMESTAMPTZ;
    v_until TIMESTAMPTZ := NOW();
    v_result JSONB;
BEGIN
    IF public.auth_has_permission('reports.view') IS NOT TRUE THEN
        RAISE EXCEPTION 'Permission denied: reports.view is required' USING ERRCODE = '42501';
    END IF;
    CASE p_range
        WHEN 'TODAY' THEN v_since := date_trunc('day', NOW() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata';
        WHEN 'WEEK' THEN v_since := NOW() - INTERVAL '7 days';
        WHEN 'MONTH' THEN v_since := NOW() - INTERVAL '30 days';
        WHEN 'CUSTOM' THEN
            IF p_start_date IS NULL OR p_end_date IS NULL OR p_end_date < p_start_date THEN
                RAISE EXCEPTION 'Select a valid start and end date' USING ERRCODE = '22023';
            END IF;
            v_since := p_start_date::TIMESTAMP AT TIME ZONE 'Asia/Kolkata';
            v_until := (p_end_date + 1)::TIMESTAMP AT TIME ZONE 'Asia/Kolkata';
        WHEN 'ALL' THEN v_since := '-infinity'::TIMESTAMPTZ;
        ELSE RAISE EXCEPTION 'Invalid report date range' USING ERRCODE = '22023';
    END CASE;


  with live as materialized (
    select * from public.orders where created_at>=v_since and created_at<v_until and token_number not like 'TEST-%'
  ), archived as materialized (
    select * from datta_retention.sales_daily
    where day::timestamp at time zone 'Asia/Kolkata' >= v_since
      and day::timestamp at time zone 'Asia/Kolkata' < v_until
  ), sales as (
    select (created_at at time zone 'Asia/Kolkata')::date as date,count(*) orders,
      count(*) filter(where payment_status='PAID') paid_orders,
      sum(case when payment_status='PAID' then total_amount else 0 end) revenue,
      sum(case when payment_status='PAID' and payment_method='CASH' then total_amount else 0 end) cash,
      sum(case when payment_status='PAID' and payment_method='UPI' then total_amount else 0 end) upi
    from live group by 1
    union all select day,orders,orders,revenue,cash,upi from archived
  ), periods as (
    select case when grouping(date)=0 then date::text else to_char(date,'YYYY-MM') end as date,
      grouping(date) as monthly, sum(orders) orders,sum(paid_orders) paid_orders,
      sum(revenue) revenue,sum(cash) cash,sum(upi) upi
    from sales group by grouping sets ((date),(to_char(date,'YYYY-MM')))
  ), totals as (
    select coalesce(sum(orders),0) orders,coalesce(sum(paid_orders),0) paid,
      coalesce(sum(revenue),0) revenue,coalesce(sum(cash),0) cash,coalesce(sum(upi),0) upi from sales
  ), dishes as (
    select name,sum(quantity) quantity,sum(revenue) revenue from (
      select i.item_name as name,i.quantity,i.total_price as revenue
      from public.order_items i join live o on i.order_id=o.id where o.payment_status='PAID'
      union all select d.* from archived a cross join lateral
        jsonb_to_recordset(a.dishes) as d(name text,quantity numeric,revenue numeric)
    ) items group by name
  )
  select jsonb_build_object('totalRevenue',t.revenue,'totalOrdersCount',t.orders,'paidOrdersCount',t.paid,
    'aov',coalesce(t.revenue/nullif(t.paid,0),0),'cashTotal',t.cash,'upiTotal',t.upi,
    'itemSales',coalesce((select jsonb_agg(to_jsonb(d)||jsonb_build_object('share',
      case when t.revenue>0 then d.revenue*100/t.revenue else 0 end) order by d.revenue desc,d.name) from dishes d),'[]'),
    'orders',coalesce((select jsonb_agg(to_jsonb(o) order by o.created_at desc,o.id) from live o),'[]'),
    'dailySales',coalesce((select jsonb_agg(to_jsonb(p)-'monthly' order by p.date desc) from periods p where monthly=0),'[]'),
    'monthlySales',coalesce((select jsonb_agg(to_jsonb(p)-'monthly' order by p.date desc) from periods p where monthly=1),'[]'),
    'generatedAt',now()) into v_result from totals t;
  return v_result;
end $$;
