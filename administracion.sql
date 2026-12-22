-- Zenith Importados: finanzas, compras y datos de despacho.
-- Ejecutar una sola vez en Supabase > SQL Editor.
create table if not exists purchases (
 id uuid primary key default gen_random_uuid(),
 description text not null,
 product_id uuid references products(id) on delete set null,
 quantity integer not null default 0 check (quantity >= 0),
 unit_cost integer not null default 0 check (unit_cost >= 0),
 shipping_cost integer not null default 0 check (shipping_cost >= 0),
 other_cost integer not null default 0 check (other_cost >= 0),
 total integer generated always as (quantity * unit_cost + shipping_cost + other_cost) stored,
 variant_id uuid references variants(id) on delete set null,
 purchased_at date not null default current_date,
 notes text,
 created_at timestamptz not null default now()
);
alter table orders add column if not exists recipient_name text;
alter table orders add column if not exists recipient_dni text;
alter table orders add column if not exists recipient_email text;
alter table orders add column if not exists recipient_postal_code text;
alter table orders add column if not exists recipient_province text;
alter table orders add column if not exists recipient_city text;
alter table orders add column if not exists recipient_street text;
alter table orders add column if not exists recipient_number text;
alter table orders add column if not exists recipient_floor text;
alter table orders add column if not exists recipient_apartment text;
alter table orders add column if not exists package_weight integer;
alter table orders add column if not exists package_length integer;
alter table orders add column if not exists package_width integer;
alter table orders add column if not exists package_height integer;
alter table orders add column if not exists shipping_cost integer;
alter table orders add column if not exists shipping_tracking text;
alter table orders add column if not exists shipping_service text;
alter table orders add column if not exists shipping_notes text;
alter table purchases enable row level security;
drop policy if exists purchases_admin_only on purchases;
create policy purchases_admin_only on purchases for all using (is_admin()) with check (is_admin());

-- Registra compra y suma unidades al talle/color seleccionado en una sola transacción.
create or replace function register_purchase(
 p_description text, p_product_id uuid, p_variant_id uuid, p_quantity integer,
 p_unit_cost integer, p_shipping_cost integer, p_other_cost integer, p_purchased_at date, p_notes text
) returns uuid language plpgsql security definer set search_path = public as $$
declare new_id uuid;
begin
 if not is_admin() then raise exception 'No autorizado.'; end if;
 if coalesce(trim(p_description),'') = '' or p_quantity < 0 or p_unit_cost < 0 or p_shipping_cost < 0 or p_other_cost < 0 then raise exception 'Revisá los datos de la compra.'; end if;
 if p_variant_id is not null then
   if not exists (select 1 from variants where id=p_variant_id and (p_product_id is null or product_id=p_product_id)) then raise exception 'El talle/color seleccionado no coincide con el producto.'; end if;
 end if;
 insert into purchases(description,product_id,variant_id,quantity,unit_cost,shipping_cost,other_cost,purchased_at,notes)
 values(left(trim(p_description),120),p_product_id,p_variant_id,p_quantity,p_unit_cost,p_shipping_cost,p_other_cost,coalesce(p_purchased_at,current_date),left(coalesce(p_notes,''),300)) returning id into new_id;
 if p_variant_id is not null and p_quantity > 0 then update variants set qty=qty+p_quantity where id=p_variant_id; end if;
 return new_id;
end $$;
