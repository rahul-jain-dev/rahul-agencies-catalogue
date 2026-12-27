-- Disposable freshly migrated local Supabase only. Run as postgres, stop on error.
begin;
create schema checkpoint_test;
grant usage on schema checkpoint_test to anon, authenticated;

create function checkpoint_test.require(ok boolean, label text)
returns void language plpgsql security invoker as $$
begin
  if ok is not true then
    raise exception 'Failed assertion: %', label;
  end if;
end;
$$;

-- Test-only dynamic statements execute with the current test role's privileges.
create function checkpoint_test.reject(command text, expected text)
returns void language plpgsql security invoker as $$
begin
  begin
    execute command;
  exception when others then
    -- PostgreSQL reports RESTRICT as restrict_violation or foreign_key_violation.
    if sqlstate = expected or (expected = '23503' and sqlstate = '23001') then
      return;
    end if;
    raise;
  end;
  raise exception 'Expected SQLSTATE % for %', expected, command;
end;
$$;

select checkpoint_test.require(
  (select array_agg(name order by id) from public.categories) = array[
    'Bath Soaps',
    'Detergents (Bars, Powders & Liquids)',
    'Liquid Handwash',
    'Dishwash (Bars & Liquids)',
    'Bathroom & Toilet Cleaners',
    'Home Cleaning Tools',
    'Cooking Oils',
    'Ghee',
    'Dry Fruits',
    'Spices & Masalas',
    'Biscuits',
    'Namkeen',
    'Chocolates & Toffees',
    'Hair Oils',
    'Hair Colour & Dye',
    'Mehndi',
    'Perfumes & Deodorants',
    'Body Lotions',
    'Face Creams',
    'Shaving Essentials',
    'Agarbatti & Dhoop',
    'Pooja Essentials',
    'Shampoos & Conditioners',
    'Oral Care (Toothpaste & Brushes)',
    'Floor & Surface Cleaners',
    'Mosquito & Pest Control',
    'Air Fresheners',
    'Tea, Coffee & Beverages',
    'Chips, Noodles & Instant Foods',
    'Sanitary Pads & Feminine Hygiene',
    'Baby Care & Diapers',
    'Face Wash & Talcum Powder',
    'Antiseptics, Balms & Wellness',
    'Sauces, Jams & Pickles',
    'Mouth Fresheners & Digestives',
    'Everyday Utilities'
  ], 'exact 36 category names');
select checkpoint_test.require(
  (select array_agg(name order by id) from public.brands) = array[
    'Anchor',
    'Anjani Namkeen',
    'Bajaj Consumer Care',
    'Bellar',
    'Bharti Mahila (Loose Agarbatti)',
    'Bhor Detergent',
    'Bikaji',
    'Cadbury (Mondelēz)',
    'Candy',
    'CavinKare (Chik)',
    'Ciba',
    'Colgate-Palmolive',
    'Cycle Pure Agarbatti',
    'Dabur',
    'Divine Agarbatti',
    'DS Group',
    'Elois',
    'Emami',
    'Garnier',
    'Gillette (P&G)',
    'Godrej (GCPL)',
    'Himalaya',
    'Hindustan Unilever (HUL)',
    'ITC',
    'Kaveri Mehndi',
    'Maheshwari Tea',
    'Marico',
    'Neha Mehndi',
    'Paras',
    'Patanjali',
    'Perfetti Van Melle',
    'Perfume',
    'Pooja Items',
    'Priyagold',
    'Raj (Detergent & Soap)',
    'Reckitt (Dettol)',
    'RSPL (Ghadi)',
    'Shagun Dry Fruits',
    'Spiritual Solutions',
    'Ujala',
    'Wagh Bakri Tea',
    'Zed Black (MDPH)'
  ], 'exact 42 brand names');
select checkpoint_test.require(
  (select count(*) = 1 and bool_and(store_name = 'Rahul Agencies'
    and num_nonnulls(logo_url, logo_path, about_description, phone, address,
      maps_url, opening_hours, website_title, website_description) = 0)
   from public.store_settings)
  and not exists (select from public.products)
  and not exists (select from public.company_catalogues)
  and not exists (select from public.offers)
  and not exists (select from catalogue_private.admin_config), 'clean installation');
select checkpoint_test.require(
  (select count(*) = 6 from pg_class
   where relnamespace = 'public'::regnamespace and relrowsecurity
     and relname in ('categories','brands','products','company_catalogues','offers','store_settings')),
  'RLS enabled on all business tables');
select checkpoint_test.reject(
  $$insert into public.store_settings (id,store_name) values (gen_random_uuid(),'Second')$$, '23514');

-- Local test identities exist only in this transaction. No passwords or tokens.
insert into auth.users(id, email, email_confirmed_at) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','owner@example.invalid',now()),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','other@example.invalid',now());
set local role authenticated;
set local request.jwt.claims = '{"role":"authenticated","sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","email":"owner@example.invalid"}';
select checkpoint_test.require(not catalogue_private.is_admin(), 'missing configuration');
select checkpoint_test.reject($$insert into public.brands(name) values ('Denied')$$, '42501');
select checkpoint_test.reject($sql$
  insert into public.products(name, brand_id, category_id, mrp, selling_price)
  select 'Authorization fixture', b.id, c.id, 92, 90
  from public.brands b cross join public.categories c
  where b.name = 'Colgate-Palmolive' and c.name = 'Oral Care (Toothpaste & Brushes)'
$sql$, '42501');
reset role;
insert into catalogue_private.admin_config(user_id,email)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','owner@example.invalid');
set local role authenticated;
set local request.jwt.claims = '{"role":"authenticated","sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","email":"owner@example.invalid"}';
select checkpoint_test.require(not catalogue_private.is_admin(), 'wrong UID');
set local request.jwt.claims = '{"role":"authenticated","sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","email":"other@example.invalid"}';
select checkpoint_test.require(not catalogue_private.is_admin(), 'wrong email');
reset role;
update auth.users set email_confirmed_at=null where email='owner@example.invalid';
set local role authenticated;
set local request.jwt.claims = '{"role":"authenticated","sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","email":"owner@example.invalid"}';
select checkpoint_test.require(not catalogue_private.is_admin(), 'unconfirmed Auth identity');
reset role;
update auth.users set email_confirmed_at=now() where email='owner@example.invalid';
set local role authenticated;
set local request.jwt.claims = '{"role":"authenticated","sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","email":" OWNER@example.invalid "}';
select checkpoint_test.require(catalogue_private.is_admin(), 'matching UID and normalized email');
select checkpoint_test.reject('select * from catalogue_private.admin_config','42501');
select checkpoint_test.reject('delete from catalogue_private.admin_config','42501');

savepoint authorized_product_insert;
insert into public.products(name, brand_id, category_id, mrp, selling_price, image_url, image_path)
select 'Authorization fixture', b.id, c.id, 92, 90,
  'https://example.invalid/products/00000000-0000-4000-8000-000000000001.webp',
  'products/00000000-0000-4000-8000-000000000001.webp'
from public.brands b cross join public.categories c
where b.name = 'Colgate-Palmolive' and c.name = 'Oral Care (Toothpaste & Brushes)';
select checkpoint_test.require(
  (select count(*) = 1 from public.products where name = 'Authorization fixture' and image_path is not null),
  'matching admin can insert a product with a photo');
rollback to savepoint authorized_product_insert;

select checkpoint_test.reject($$insert into public.brands(name) values ('  anCHor ')$$,'23505');
select checkpoint_test.reject($$insert into public.categories(name) values (' Bath SOAPS  ')$$,'23505');
select checkpoint_test.reject($$insert into public.categories(name) values ('   ')$$,'23514');
insert into public.categories(name) values (' Test category ');
insert into public.brands(name) values (' Test brand ');

-- All content fixtures are rolled back. Tied timestamps exercise the ID tiebreaker.
insert into public.products(name, brand_id, category_id, mrp, selling_price, in_stock)
select 'Item ' || i, b.id, c.id, 10, 8, false
from public.brands b cross join public.categories c cross join generate_series(1,25) i
where b.name = 'Test brand' and c.name = 'Test category';
select checkpoint_test.require((select count(*) = 25 from public.products), 'admin insert');
select checkpoint_test.reject('update public.products set mrp=-1, selling_price=-2','23514');
select checkpoint_test.reject('update public.products set selling_price=-1','23514');
select checkpoint_test.reject('update public.products set selling_price=11','23514');
select checkpoint_test.reject($$update public.products set mrp='NaN'$$,'23514');
select checkpoint_test.reject($$update public.products set selling_price='NaN'$$,'23514');
select checkpoint_test.reject($$update public.products set mrp='Infinity'$$,'22003');
select checkpoint_test.reject($$update public.products set image_url='https://example.invalid/a'$$,'23514');
select checkpoint_test.reject($$update public.products set image_path='products/../other.webp',
  image_url='https://example.invalid/products/../other.webp'$$,'23514');
update public.products set mrp=0, selling_price=0 where name='Item 1';

savepoint product_management;
do $$
declare
  row_id uuid;
  row_version timestamptz;
  affected integer;
begin
  select id into strict row_id from public.products where name = 'Item 1';
  update public.products set name = 'Edited product', in_stock = true
    where id = row_id and updated_at = '-infinity';
  get diagnostics affected = row_count;
  perform checkpoint_test.require(affected = 0, 'stale product edit affects no rows');

  select updated_at into row_version from public.products where id = row_id;
  update public.products set name = 'Edited product', in_stock = true
    where id = row_id and updated_at = row_version;
  perform checkpoint_test.require(
    (select total_count = 1 from public.search_products('Edited product', p_in_stock => true)),
    'product edit and stock update reflected in search');

  update public.products set image_path = 'products/00000000-0000-4000-8000-000000000001.webp',
    image_url = 'https://example.invalid/products/00000000-0000-4000-8000-000000000001.webp'
    where id = row_id returning updated_at into row_version;
  perform checkpoint_test.reject($sql$
    update public.products set selling_price = -1,
      image_path = 'products/00000000-0000-4000-8000-000000000002.webp',
      image_url = 'https://example.invalid/products/00000000-0000-4000-8000-000000000002.webp'
    where name = 'Edited product'
  $sql$, '23514');
  perform checkpoint_test.require(
    (select image_path like '%000001.webp' from public.products where id = row_id),
    'failed replacement leaves original product media linked');

  update public.products set image_path = 'products/00000000-0000-4000-8000-000000000002.webp',
    image_url = 'https://example.invalid/products/00000000-0000-4000-8000-000000000002.webp'
    where id = row_id and updated_at = row_version returning updated_at into row_version;
  perform checkpoint_test.require(
    (select total_count = 1 and items->0->>'image_path' like '%000002.webp' from public.search_products('Edited product')),
    'storefront search returns the saved replacement image');

  delete from public.products where id = row_id and updated_at = '-infinity';
  get diagnostics affected = row_count;
  perform checkpoint_test.require(affected = 0, 'stale delete preserves a row with stored media');

  delete from public.products where id = row_id and updated_at = row_version;
  get diagnostics affected = row_count;
  perform checkpoint_test.require(affected = 1, 'product with media can be deleted at the expected version');
end $$;
rollback to savepoint product_management;

insert into public.company_catalogues(brand_id,title,file_type,file_url,is_active)
select b.id, v.title, 'link', 'https://example.invalid/file', v.active
from public.brands b cross join (values ('Visible',true), ('Hidden',false)) v(title,active)
where b.name='Test brand';
select checkpoint_test.reject($$update public.company_catalogues set file_type='pdf'$$,'23514');
select checkpoint_test.reject($$update public.company_catalogues set file_url='javascript:void(0)'$$,'23514');
update public.company_catalogues set file_type='pdf',
  file_path='catalogues/00000000-0000-4000-8000-000000000001.pdf',
  file_url='https://example.invalid/catalogues/00000000-0000-4000-8000-000000000001.pdf'
where title='Visible';
select checkpoint_test.reject($$update public.company_catalogues set file_type='link'$$,'23514');

insert into public.offers(brand_id,title,starts_at,ends_at,is_active)
select b.id,v.* from public.brands b cross join (values
  ('Current', null, null, true),
  ('Boundary', now(), now(), true),
  ('Expired', null, now() - interval '1 second', true),
  ('Scheduled', now() + interval '1 second', null, true),
  ('Disabled', null, null, false)
) v(title,starts_at,ends_at,is_active) where b.name='Test brand';
select checkpoint_test.reject(
  $$update public.offers set starts_at=now(),ends_at=now()-interval '1 second'$$,'23514');
select checkpoint_test.require(
  (select count(*)=5 from public.offers) and (select count(*)=2 from public.company_catalogues),
  'admin sees every status');
update public.store_settings set store_name='Updated';
select checkpoint_test.require((select store_name='Updated' from public.store_settings),'settings update');
select checkpoint_test.reject('delete from public.store_settings','42501');
select checkpoint_test.reject($$insert into public.store_settings(store_name) values ('Extra')$$,'42501');
select checkpoint_test.reject($$delete from public.brands where name='Test brand'$$,'23503');
select checkpoint_test.reject($$delete from public.categories where name='Test category'$$,'23503');
update public.brands set name='Renamed brand' where name='Test brand';
update public.categories set name='Renamed category' where name='Test category';
select checkpoint_test.require(
  (select product_count=25 and catalogue_count=2 and offer_count=5
   from public.get_brand_usage() where name='Renamed brand')
  and (select product_count=25 from public.get_category_usage() where name='Renamed category'),
  'counts after rename include hidden content');
select checkpoint_test.require(
  (select items->0->>'brand_name'='Renamed brand' and items->0->>'category_name'='Renamed category'
   from public.search_products()), 'renames propagate to search');
reset role;

create function checkpoint_test.verify_reader()
returns void language plpgsql security invoker as $$
declare
  relation text;
  affected bigint;
begin
  perform checkpoint_test.require(
    (select count(*)=25 from public.products) and (select count(*)=37 from public.categories)
    and (select count(*)=43 from public.brands)
    and (select store_name='Updated' from public.store_settings), 'reader access');
  perform checkpoint_test.require(
    (select array_agg(title order by title) from public.offers)=array['Boundary','Current']
    and (select array_agg(title) from public.company_catalogues)=array['Visible'],
    'public schedules, inclusive boundaries and hidden catalogue');
  perform checkpoint_test.require(
    (select array_agg(name) from public.get_distinct_categories())=array['Renamed category']
    and (select array_agg(name) from public.get_distinct_brands())=array['Renamed brand'],
    'unused seeds excluded and out-of-stock items included');
  perform checkpoint_test.require(
    (select total_count=25 and jsonb_array_length(items)=24
     from public.search_products('RENAMED', (select id from public.get_distinct_brands()),
       (select id from public.get_distinct_categories()), false))
    and (select total_count=25 and jsonb_array_length(items)=1 and
      items->0->>'id'=(select id::text from public.products order by id limit 1)
      from public.search_products('item',p_page=>2))
    and (select total_count=25 and items='[]'::jsonb from public.search_products(p_page=>3))
    and (select total_count=0 from public.search_products('%'))
    and (select total_count=0 from public.search_products(p_in_stock=>true))
    and (select total_count=11 from public.search_products('item 1')),
    'literal search, filters, exact counts and page order');
  perform checkpoint_test.reject('select * from public.search_products(p_page=>0)','22023');
  perform checkpoint_test.reject('select * from catalogue_private.admin_config','42501');
  perform checkpoint_test.reject('delete from catalogue_private.admin_config','42501');
  perform checkpoint_test.reject($q$insert into public.brands(name) values ('Denied')$q$,'42501');
  perform checkpoint_test.reject('select public.reassign_brand(null,null)','42501');
  perform checkpoint_test.reject('select public.reassign_category(null,null)','42501');
  foreach relation in array array['categories','brands','products','company_catalogues','offers','store_settings']
  loop
    perform checkpoint_test.reject(format('insert into public.%I default values',relation),'42501');
    if current_user = 'anon' then
      perform checkpoint_test.reject(format('update public.%I set id=id',relation),'42501');
    else
      execute format('update public.%I set id=id',relation);
      get diagnostics affected = row_count;
      perform checkpoint_test.require(affected=0, 'non-admin update ' || relation);
    end if;
    if current_user = 'anon' or relation = 'store_settings' then
      perform checkpoint_test.reject(format('delete from public.%I',relation),'42501');
    else
      execute format('delete from public.%I',relation);
      get diagnostics affected = row_count;
      perform checkpoint_test.require(affected=0, 'non-admin delete ' || relation);
    end if;
  end loop;
end;
$$;
grant execute on all functions in schema checkpoint_test to anon, authenticated;

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select checkpoint_test.verify_reader();
select checkpoint_test.reject('select * from public.get_brand_usage()','42501');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"role":"authenticated","sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","email":"other@example.invalid","user_metadata":{"admin":true}}';
select checkpoint_test.verify_reader();
select checkpoint_test.require(not exists(select from public.get_brand_usage())
  and not exists(select from public.get_category_usage()),'management counts protected');

set local request.jwt.claims = '{"role":"authenticated","sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","email":"owner@example.invalid"}';
select checkpoint_test.reject(
  $$select public.reassign_brand(id,id) from public.brands where name='Renamed brand'$$,'22023');
select public.reassign_brand(
  (select id from public.brands where name='Renamed brand'),
  (select id from public.brands where name='Anchor'));
select public.reassign_category(
  (select id from public.categories where name='Renamed category'),
  (select id from public.categories where name='Bath Soaps'));
select checkpoint_test.require(
  (select product_count=25 and catalogue_count=2 and offer_count=5
   from public.get_brand_usage() where name='Anchor')
  and (select product_count=25 from public.get_category_usage() where name='Bath Soaps')
  and (select count(*)=42 from public.brands) and (select count(*)=36 from public.categories),
  'atomic transfer and source removal');
delete from public.products;
select checkpoint_test.reject($$delete from public.brands where name='Anchor'$$,'23503');
delete from public.company_catalogues;
select checkpoint_test.reject($$delete from public.brands where name='Anchor'$$,'23503');
delete from public.offers;
select checkpoint_test.require(not exists(select from public.products)
  and not exists(select from public.company_catalogues)
  and not exists(select from public.offers),'admin deletes');
reset role;
rollback;
