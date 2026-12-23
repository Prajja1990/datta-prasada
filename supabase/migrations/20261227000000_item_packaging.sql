-- Per sellable unit. Combo components are not billed separately.
alter table public.menu_items
  add column parcel_charge numeric(10,2) not null default 0 check (parcel_charge between 0 and 99999.99),
  add column packaging_type text not null default 'None' check (packaging_type in ('None','Bottle','Box','Container','Pouch','Pack'));

update public.menu_items m set
  parcel_charge = case
    when m.offer_type = 'COMBO' then case when c.name = 'Rice Specialities' or m.name = 'Heritage Special' then 15 else 10 end
    when m.offer_type = 'ADDON' then 5
    when c.name = 'AddOns' then 0
    when c.name in ('Healthy Drinks','Salads') then 8
    when c.name = 'Rice Specialities' then 10
    when m.name ~* '[(]3 (Idli|Vade)' then 10
    when m.name ~* '[(]2 (Idli|Vade)' or m.name ilike 'Button %' then 7
    else 5 end,
  packaging_type = case
    when m.offer_type = 'COMBO' then 'Pack'
    when c.name = 'AddOns' then 'None'
    when c.name = 'Healthy Drinks' then 'Bottle'
    when c.name in ('Rice Specialities','Desserts','Salads') then 'Container'
    when c.name = 'PopCorn' then 'Pouch'
    else 'Box' end
from public.categories c where c.id=m.category_id;

-- Keep the old settings field at zero for older clients.
update public.restaurant_settings set parcel_charge=0 where id=1;
alter table public.restaurant_settings alter column parcel_charge set default 0;

create function public.guard_packaging_price() returns trigger language plpgsql set search_path='' as $$
begin
  if (tg_op='INSERT' and new.parcel_charge <> 0 or tg_op='UPDATE' and
      (old.parcel_charge,old.packaging_type) is distinct from (new.parcel_charge,new.packaging_type))
     and not coalesce(public.auth_has_permission('menu.manage_price'),false) then
    raise exception 'Packaging changes require menu.manage_price' using errcode='42501';
  end if;
  return new;
end $$;
revoke all on function public.guard_packaging_price() from public,anon,authenticated;
create trigger guard_packaging_price before insert or update of parcel_charge,packaging_type on public.menu_items
for each row execute function public.guard_packaging_price();

-- Preserve installed token sequencing, catalog checks and function grants.
do $migration$
declare f record; def text; original text;
begin
  for f in select oid,proname from pg_proc where pronamespace='public'::regnamespace
    and proname in ('create_order_with_token','create_test_order_with_token','save_menu_offer','save_restaurant_settings','checkout_quote')
  loop
    original:=replace(pg_get_functiondef(f.oid),chr(13),'');
    def:=original;
    if f.proname in ('create_order_with_token','create_test_order_with_token') then
      def:=replace(def,'SELECT parcel_charge INTO STRICT v_parcel_charge FROM public.restaurant_settings WHERE id = 1;',
        $code$SELECT sum(m.parcel_charge * i.quantity) INTO STRICT v_parcel_charge
        FROM jsonb_to_recordset(p_items) i(menu_item_id uuid,quantity int)
        JOIN public.menu_items m ON m.id=i.menu_item_id;$code$);
      if def=original then raise exception 'Unexpected order totals for %',f.proname; end if;
      def:=replace(def,'v_total_amount := v_subtotal + v_tax_amount + v_parcel_charge;',
        $code$v_total_amount := v_subtotal + v_tax_amount + v_parcel_charge;
    IF p_payment_method='CASH' AND p_order_type='TAKEAWAY' AND p_total_amount IS DISTINCT FROM v_total_amount THEN
      RAISE EXCEPTION 'Prices or packaging changed. Refresh checkout and review the total.';
    END IF;$code$);
      if position('Prices or packaging changed' in def)=0 then raise exception 'Missing cash validation'; end if;
    elsif f.proname='checkout_quote' then
      def:=replace(def,'select parcel_charge into strict parcel from public.restaurant_settings where id=1;',
        'select sum(m.parcel_charge*x.quantity) into parcel from jsonb_to_recordset(cart->''items'') x(menu_item_id uuid,quantity int) join public.menu_items m on m.id=x.menu_item_id;');
    elsif f.proname='save_menu_offer' then
      def:=replace(def,'RETURN v_offer_id;', $code$IF p_offer ? 'parcel_charge' THEN
      UPDATE public.menu_items SET parcel_charge=(p_offer->>'parcel_charge')::numeric,
        packaging_type=p_offer->>'packaging_type' WHERE id=v_offer_id;
    END IF;
    RETURN v_offer_id;$code$);
    else
      def:=replace(def,$code$parcel_charge = COALESCE((p_settings->>'parcel_charge')::NUMERIC, parcel_charge),$code$,'parcel_charge = 0,');
    end if;
    if def=original then raise exception 'Unexpected definition for %',f.proname; end if;
    execute def;
  end loop;
end $migration$;
