begin;
create table if not exists public.razorpay_checkouts (
  gateway_id text primary key, amount bigint not null check(amount >= 100),
  cart jsonb not null, test_mode boolean not null, payment_id text unique,
  tracking_token text, created_at timestamptz not null default now()
);
alter table public.razorpay_checkouts enable row level security;
revoke all on public.razorpay_checkouts from public,anon,authenticated;
grant select,insert,update on public.razorpay_checkouts to service_role;

create or replace function public.checkout_quote(cart jsonb) returns bigint
language plpgsql security invoker set search_path=public,pg_temp as $$
declare subtotal numeric; parcel numeric:=0;
begin
  if coalesce(cart->>'type','') not in ('DINE_IN','TAKEAWAY')
    or coalesce(cart->>'mobile','') !~ '^[0-9]{10}$'
    or coalesce(length(trim(cart->>'name')),0) not between 1 and 100
    or coalesce(jsonb_array_length(cart->'items'),0) not between 1 and 100
    then raise exception 'Invalid checkout'; end if;
  perform public.validate_menu_offers(cart->'items');
  select sum(m.price*x.quantity) into subtotal
    from jsonb_to_recordset(cart->'items') x(menu_item_id uuid,quantity int)
    left join public.menu_items m on m.id=x.menu_item_id and m.available
    having count(m.id)=count(*) and count(x.quantity)=count(*) and bool_and(x.quantity between 1 and 100);
  if subtotal is null then raise exception 'Invalid basket'; end if;
  if cart->>'type'='TAKEAWAY' then select sum(m.parcel_charge*x.quantity) into parcel from jsonb_to_recordset(cart->'items') x(menu_item_id uuid,quantity int) join public.menu_items m on m.id=x.menu_item_id; end if;
  return ((subtotal+round(subtotal*0.05,2)+parcel)*100)::bigint;
end $$;

-- Separate counter. Reuse the installed menu checks and order item snapshots.
create table if not exists public.test_token_sequences (
  token_date date primary key, last_sequence integer not null
);
alter table public.test_token_sequences enable row level security;
revoke all on public.test_token_sequences from public,anon,authenticated;

do $migration$
declare definition text;
begin
  select pg_get_functiondef('public.create_order_with_token(text,text,text,text,numeric,numeric,numeric,text,text,text,jsonb,uuid)'::regprocedure)
    into definition;
  if position('daily_token_sequences' in definition)=0 or position('''DP-''' in definition)=0 then
    raise exception 'Review order token generator before installation';
  end if;
  definition:=replace(definition,'public.create_order_with_token(', 'public.create_test_order_with_token(');
  definition:=replace(definition,'daily_token_sequences','test_token_sequences');
  definition:=replace(definition,'''DP-''','''TEST-''');
  definition:=replace(definition,'LPAD(v_seq::TEXT, 3,','LPAD(v_seq::TEXT, greatest(3,length(v_seq::text)),');
  definition:=replace(definition,'v_today DATE := CURRENT_DATE','v_today DATE := (now() at time zone ''Asia/Kolkata'')::date');
  if position('public.create_test_order_with_token(' in definition)=0 then raise exception 'Unexpected function name'; end if;
  execute definition;

  select pg_get_functiondef('public.get_sales_report(text,date,date)'::regprocedure) into definition;
  if position('TEST-%' in definition)=0 then
    definition:=replace(definition,'FROM public.orders WHERE created_at','FROM public.orders WHERE token_number NOT LIKE ''TEST-%'' AND created_at');
    if position('TEST-%' in definition)=0 then raise exception 'Unexpected report query'; end if;
    execute definition;
  end if;
  select pg_get_functiondef('public.get_overall_customer_rating()'::regprocedure) into definition;
  if position('TEST-%' in definition)=0 then
    definition:=replace(definition,'WHERE o.order_status','WHERE o.token_number NOT LIKE ''TEST-%'' AND o.order_status');
    if position('TEST-%' in definition)=0 then raise exception 'Unexpected rating query'; end if;
    execute definition;
  end if;
end $migration$;
revoke all on function public.create_test_order_with_token(text,text,text,text,numeric,numeric,numeric,text,text,text,jsonb,uuid) from public,anon,authenticated,service_role;

create or replace function public.finish_razorpay(gateway text,payment text) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare c public.razorpay_checkouts; result jsonb; body jsonb;
begin
  if nullif(trim(payment),'') is null then raise exception 'Missing payment'; end if;
  select * into strict c from public.razorpay_checkouts where gateway_id=gateway for update;
  if c.payment_id is not null and c.payment_id<>payment then raise exception 'Payment conflict'; end if;
  if c.payment_id is null then
    body:=c.cart;
    if c.test_mode then
      result:=public.create_test_order_with_token(body->>'name',body->>'mobile',body->>'type',body->>'tableNumber',
        0,0,c.amount/100.0,'UPI','PENDING',body->>'notes',body->'items');
      if coalesce(result->>'token_number','') not like 'TEST-%' then raise exception 'Invalid test token'; end if;
    else
      result:=public.create_order_with_token(body->>'name',body->>'mobile',body->>'type',body->>'tableNumber',
        0,0,c.amount/100.0,'UPI','PENDING',body->>'notes',body->'items');
    end if;
    if (result->>'total_amount')::numeric*100 is distinct from c.amount then raise exception 'Amount mismatch'; end if;
    update public.orders set payment_status='PAID' where id=(result->>'order_id')::uuid;
    if not c.test_mode then
      insert into public.payments(order_id,payment_provider,transaction_id,amount,payment_status,verified_at)
        values ((result->>'order_id')::uuid,'RAZORPAY',payment,c.amount/100.0,'PAID',now());
    end if;
    c.tracking_token:=result->>'tracking_token';
    update public.razorpay_checkouts set payment_id=payment,tracking_token=c.tracking_token,cart='{}' where gateway_id=gateway;
  end if;
  return jsonb_build_object('success',true,'test',c.test_mode,'tracking_token',c.tracking_token);
end $$;
revoke all on function public.checkout_quote(jsonb), public.finish_razorpay(text,text) from public,anon,authenticated;
grant execute on function public.checkout_quote(jsonb), public.finish_razorpay(text,text) to service_role;
commit;
