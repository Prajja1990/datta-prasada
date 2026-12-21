-- Recovery receipts can only be issued by the trusted backup connection.
create schema if not exists datta_retention;
revoke all on schema datta_retention from public,anon,authenticated;
create table datta_retention.receipts (
  id uuid primary key default gen_random_uuid(),
  period date unique not null, snapshot text not null, fingerprint text not null,
  checked_at timestamptz not null default clock_timestamp(), used_at timestamptz
);
alter table datta_retention.receipts enable row level security;
revoke all on datta_retention.receipts from public,anon,authenticated;
create index if not exists retention_payments_order_idx on public.payments(order_id);

create function datta_retention.batch(p_month date) returns jsonb
language sql stable set search_path='' set timezone='UTC' as $$
  with candidates as materialized (
    select o.id from public.orders o
    where o.created_at >= (p_month::timestamp at time zone 'Asia/Kolkata')
      and o.created_at < ((p_month + interval '1 month') at time zone 'Asia/Kolkata')
      and o.order_status='COMPLETED' and o.payment_status='PAID'
  ), records as (
    select 'orders' kind, row_to_json(t)::text body from public.orders t join candidates c on t.id=c.id
    union all select 'order_items',row_to_json(t)::text from public.order_items t join candidates c on t.order_id=c.id
    union all select 'payments',row_to_json(t)::text from public.payments t join candidates c on t.order_id=c.id
    union all select 'order_status_history',row_to_json(t)::text from public.order_status_history t join candidates c on t.order_id=c.id
    union all select 'order_feedback',row_to_json(t)::text from public.order_feedback t join candidates c on t.order_id=c.id
  ), hashes as (
    select kind, encode(sha256(convert_to(kind || ':' || body,'UTF8')),'hex') h from records
  )
  select jsonb_build_object(
    'orders',count(*) filter(where kind='orders'),
    'payments',count(*) filter(where kind='payments'),
    'items',count(*) filter(where kind='order_items'),
    'history',count(*) filter(where kind='order_status_history'),
    'feedback',count(*) filter(where kind='order_feedback'),
    'fingerprint',encode(sha256(convert_to(string_agg(h,'' order by h collate "C"),'UTF8')),'hex')
  ) from hashes;
$$;

create function datta_retention.attest(p_month date,p_snapshot text,p_local text,p_cloud text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if p_snapshot is null or p_snapshot !~ '^daily/[0-9-]+[a-f0-9-]+[.]enc$'
    or p_local is null or p_cloud is distinct from p_local
    or p_local is distinct from (datta_retention.batch(p_month)->>'fingerprint')
    then raise exception 'Restored data does not match current records'; end if;
  insert into datta_retention.receipts(period,snapshot,fingerprint)
    values(p_month,p_snapshot,p_local)
    on conflict(period) do update set id=gen_random_uuid(), snapshot=excluded.snapshot,
      fingerprint=excluded.fingerprint,checked_at=clock_timestamp(),used_at=null;
end $$;
revoke all on all functions in schema datta_retention from public,anon,authenticated;

create function public.manage_order_retention(p_month date,p_receipt uuid default null,p_confirmation text default null)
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
