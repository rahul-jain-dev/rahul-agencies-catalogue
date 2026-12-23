create function public.get_distinct_categories()
returns table(id uuid, name text)
language sql stable security invoker
set search_path = ''
as $$
  select t.id, t.name from public.categories t
  where exists (select from public.products p where p.category_id = t.id)
  order by lower(t.name), t.id;
$$;

create function public.get_distinct_brands()
returns table(id uuid, name text)
language sql stable security invoker
set search_path = ''
as $$
  select t.id, t.name from public.brands t
  where exists (select from public.products p where p.brand_id = t.id)
  order by lower(t.name), t.id;
$$;

-- Keep the count available even if the requested page is empty.
create function public.search_products(
  p_search text default null,
  p_brand_id uuid default null,
  p_category_id uuid default null,
  p_in_stock boolean default null,
  p_page integer default 1
)
returns table(total_count bigint, items jsonb)
language plpgsql stable security invoker
set search_path = ''
as $$
declare
  term text := lower(btrim(coalesce(p_search, '')));
begin
  if p_page is null or p_page < 1 then
    raise exception 'Page numbers start at 1' using errcode = '22023';
  end if;

  return query
    with matches as (
      select p.id, p.created_at
      from public.products p
      join public.brands b on b.id = p.brand_id
      where (p_brand_id is null or p.brand_id = p_brand_id)
        and (p_category_id is null or p.category_id = p_category_id)
        and (p_in_stock is null or p.in_stock = p_in_stock)
        and (term = '' or strpos(lower(p.name), term) > 0 or strpos(lower(b.name), term) > 0)
    ), page as (
      select p.*, b.name as brand_name, c.name as category_name
      from (
        select id from matches order by created_at desc, id desc
        limit 24 offset (p_page::bigint - 1) * 24
      ) m
      join public.products p on p.id = m.id
      join public.brands b on b.id = p.brand_id
      join public.categories c on c.id = p.category_id
    )
    select (select count(*) from matches),
      coalesce(jsonb_agg(to_jsonb(page) order by page.created_at desc, page.id desc), '[]'::jsonb)
    from page;
end;
$$;

revoke all on function public.get_distinct_brands(), public.get_distinct_categories(),
  public.search_products(text,uuid,uuid,boolean,integer) from public, anon, authenticated, service_role;
grant execute on function public.get_distinct_brands(), public.get_distinct_categories(),
  public.search_products(text,uuid,uuid,boolean,integer) to anon, authenticated;

create function public.get_category_usage()
returns table(id uuid, name text, product_count bigint)
language sql stable security invoker
set search_path = ''
as $$
  select c.id, c.name, (select count(*) from public.products p where p.category_id = c.id)
  from public.categories c
  where (select catalogue_private.is_admin())
  order by lower(c.name), c.id;
$$;

create function public.get_brand_usage()
returns table(id uuid, name text, product_count bigint, catalogue_count bigint, offer_count bigint)
language sql stable security invoker
set search_path = ''
as $$
  select b.id, b.name,
    (select count(*) from public.products p where p.brand_id = b.id),
    (select count(*) from public.company_catalogues c where c.brand_id = b.id),
    (select count(*) from public.offers o where o.brand_id = b.id)
  from public.brands b
  where (select catalogue_private.is_admin())
  order by lower(b.name), b.id;
$$;

-- Each call transfers all references and retires the source atomically.
create function public.reassign_category(source_id uuid, target_id uuid)
returns void language plpgsql security invoker
set search_path = ''
as $$
declare
  locked_count bigint;
begin
  if not catalogue_private.is_admin() then
    raise insufficient_privilege;
  end if;

  -- Lock both parents in the same order across concurrent requests.
  perform id from public.categories
    where id in (source_id, target_id) order by id for update;
  get diagnostics locked_count = row_count;
  if locked_count <> 2 then
    raise exception 'Two distinct existing categories are required' using errcode = '22023';
  end if;

  update public.products set category_id = target_id where category_id = source_id;
  delete from public.categories where id = source_id;
end;
$$;

create function public.reassign_brand(source_id uuid, target_id uuid)
returns void language plpgsql security invoker
set search_path = ''
as $$
declare
  locked_count bigint;
begin
  if not catalogue_private.is_admin() then
    raise insufficient_privilege;
  end if;

  -- Lock both parents in the same order across concurrent requests.
  perform id from public.brands
    where id in (source_id, target_id) order by id for update;
  get diagnostics locked_count = row_count;
  if locked_count <> 2 then
    raise exception 'Two distinct existing brands are required' using errcode = '22023';
  end if;

  update public.products set brand_id = target_id where brand_id = source_id;
  update public.company_catalogues set brand_id = target_id where brand_id = source_id;
  update public.offers set brand_id = target_id where brand_id = source_id;
  delete from public.brands where id = source_id;
end;
$$;

revoke all on function public.get_category_usage(), public.get_brand_usage(),
  public.reassign_category(uuid,uuid), public.reassign_brand(uuid,uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.get_category_usage(), public.get_brand_usage(),
  public.reassign_category(uuid,uuid), public.reassign_brand(uuid,uuid) to authenticated;
