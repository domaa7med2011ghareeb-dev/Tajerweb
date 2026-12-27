-- 026_product_category.sql: إضافة خانة القسم الحرة للمنتجات وتضمينها في public_products والتصدير
alter table public.products
  add column if not exists category text;

alter table public.products drop constraint if exists products_category_len_chk;
alter table public.products add constraint products_category_len_chk
  check (category is null or char_length(category) <= 40);

create or replace function public.products_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.name := trim(coalesce(new.name, ''));
  new.category := nullif(trim(coalesce(new.category, '')), '');
  if char_length(new.name) < 1 or char_length(new.name) > 120 then
    raise exception 'بيانات المنتج غير صالحة';
  end if;
  if new.category is not null and char_length(new.category) > 40 then
    raise exception 'اسم القسم طويل جدًا';
  end if;
  if new.cost_price is null or new.cost_price < 0 or new.cost_price > 100000000
     or new.sell_price is null or new.sell_price < 0 or new.sell_price > 100000000
     or new.stock is null or new.stock < 0 or new.stock > 10000000 then
    raise exception 'بيانات المنتج غير صالحة';
  end if;
  return new;
end;
$$;

create or replace view public.public_products as
select p.id, p.store_id, p.name, p.description, p.image_url, p.sell_price, p.stock, p.category
from public.products p
join public.stores s on s.id = p.store_id
where p.is_active and s.is_active;

revoke all on public.public_products from anon, authenticated;
grant select on public.public_products to anon, authenticated;
