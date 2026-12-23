-- Apply as the database owner. Only public is exposed through the Data API.
create schema catalogue_private;
revoke all on schema catalogue_private from public, anon, authenticated, service_role;
grant usage on schema catalogue_private to authenticated;

create table catalogue_private.admin_config (
  singleton boolean primary key default true check (singleton),
  user_id uuid not null references auth.users(id) on delete cascade,
  email text not null check (
    email = lower(btrim(email)) and email ~ '^[^@[:space:]]+@[^@[:space:]]+$'
  )
);
alter table catalogue_private.admin_config enable row level security;
revoke all on catalogue_private.admin_config from public, anon, authenticated, service_role;

-- No parameters, no writes, no return of identity data. Check current Auth state too.
create function catalogue_private.is_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from catalogue_private.admin_config a
    join auth.users u on u.id = a.user_id
    where a.user_id = auth.uid()
      and a.email = lower(btrim(auth.jwt() ->> 'email'))
      and a.email = lower(btrim(u.email))
      and u.email_confirmed_at is not null
      and u.deleted_at is null
      and (u.banned_until is null or u.banned_until <= now())
  );
$$;
revoke all on function catalogue_private.is_admin() from public, anon, authenticated, service_role;
grant execute on function catalogue_private.is_admin() to authenticated;

-- Reject embedded credentials, whitespace and backslashes. Server validation also
-- checks the configured host, URL parsing, content and ownership before upload.
create function catalogue_private.https_url(url text)
returns boolean language sql immutable strict security invoker
set search_path = ''
as $$
  select url ~ '^https://[a-zA-Z0-9]([a-zA-Z0-9.-]*[a-zA-Z0-9])?(:[0-9]{1,5})?([/?#].*)?$'
    and url !~ '[[:space:][:cntrl:]\\]';
$$;

create function catalogue_private.valid_media(url text, path text, folder text)
returns boolean language sql immutable security invoker
set search_path = ''
as $$
  select (url is null and path is null) or (
    url is not null and path is not null
    and catalogue_private.https_url(url)
    and split_part(path, '/', 1) = folder
    and path ~ '^[a-z]+/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|pdf)$'
    and (folder = 'catalogues' or path like '%.webp')
    and url !~ '[?#]'
    and right(url, length(path) + 1) = '/' || path
  );
$$;
revoke all on function catalogue_private.https_url(text),
  catalogue_private.valid_media(text,text,text) from public, anon, authenticated, service_role;
grant execute on function catalogue_private.https_url(text),
  catalogue_private.valid_media(text,text,text) to authenticated;

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name ~ '[^[:space:]]'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index categories_name_key on public.categories (lower(btrim(name)));

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name ~ '[^[:space:]]'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index brands_name_key on public.brands (lower(btrim(name)));

create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name ~ '[^[:space:]]'),
  brand_id uuid not null references public.brands(id) on delete restrict,
  category_id uuid not null references public.categories(id) on delete restrict,
  mrp numeric(12,2) not null check (mrp >= 0 and mrp < 'Infinity'::numeric),
  selling_price numeric(12,2) not null check (selling_price between 0 and mrp),
  image_url text,
  image_path text,
  check (catalogue_private.valid_media(image_url, image_path, 'products')),
  in_stock boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index products_brand on public.products (brand_id, created_at desc, id desc);
create index products_category on public.products (category_id, created_at desc, id desc);
create index products_stock on public.products (in_stock, created_at desc, id desc);
create index products_order on public.products (created_at desc, id desc);

create table public.company_catalogues (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete restrict,
  title text not null check (title ~ '[^[:space:]]'),
  description text,
  file_type text not null check (file_type in ('pdf', 'image', 'link')),
  file_url text not null check (catalogue_private.https_url(file_url)),
  file_path text,
  check (
    (file_type = 'link' and file_path is null) or
    (file_type in ('pdf', 'image')
      and catalogue_private.valid_media(file_url, file_path, 'catalogues')
      and (file_type = 'pdf') = (file_path like '%.pdf'))
  ),
  cover_url text,
  cover_path text,
  check (catalogue_private.valid_media(cover_url, cover_path, 'covers')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index catalogues_brand on public.company_catalogues (brand_id);
create index catalogues_order on public.company_catalogues (is_active, updated_at desc, id desc);

create table public.offers (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid references public.brands(id) on delete restrict,
  title text not null check (title ~ '[^[:space:]]'),
  subtitle text,
  badge_text text,
  image_url text,
  image_path text,
  check (catalogue_private.valid_media(image_url, image_path, 'offers')),
  starts_at timestamptz check (isfinite(starts_at)),
  ends_at timestamptz check (isfinite(ends_at)),
  check (ends_at >= starts_at),
  is_active boolean not null default true,
  show_on_banner boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index offers_brand on public.offers (brand_id);
create index offers_schedule on public.offers (starts_at, ends_at) where is_active;
create index offers_order on public.offers (is_active, created_at desc, id desc);

create table public.store_settings (
  id uuid primary key default '00000000-0000-0000-0000-000000000001'
    check (id = '00000000-0000-0000-0000-000000000001'),
  store_name text not null check (store_name ~ '[^[:space:]]'),
  logo_url text,
  logo_path text,
  check (catalogue_private.valid_media(logo_url, logo_path, 'logos')),
  about_description text,
  phone text,
  address text,
  maps_url text check (catalogue_private.https_url(maps_url)),
  opening_hours text,
  website_title text,
  website_description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create function catalogue_private.prepare_record()
returns trigger language plpgsql security invoker
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.id is distinct from old.id then
      raise exception 'Record IDs are immutable' using errcode = '23514';
    end if;
    new.created_at := old.created_at;
  else
    new.created_at := statement_timestamp();
  end if;
  new.updated_at := statement_timestamp();
  if tg_table_name in ('brands','categories') then
    new.name := regexp_replace(new.name, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  end if;
  return new;
end;
$$;
revoke all on function catalogue_private.prepare_record() from public, anon, authenticated, service_role;

-- Start with explicit privileges even when the platform grants broad defaults.
do $$
declare
  relation regclass;
begin
  foreach relation in array array[
    'public.categories'::regclass, 'public.brands'::regclass, 'public.products'::regclass,
    'public.company_catalogues'::regclass, 'public.offers'::regclass, 'public.store_settings'::regclass
  ] loop
    execute format('alter table %s enable row level security', relation);
    execute format('revoke all on %s from public, anon, authenticated, service_role', relation);
    execute format('grant select on %s to anon, authenticated', relation);
    execute format('create trigger prepare_record before insert or update on %s
      for each row execute function catalogue_private.prepare_record()', relation);

    if relation <> 'public.store_settings'::regclass then
      execute format('grant insert, update, delete on %s to authenticated', relation);
      execute format('create policy admin_manage on %s for all to authenticated
        using ((select catalogue_private.is_admin()))
        with check ((select catalogue_private.is_admin()))', relation);
    end if;
  end loop;
end;
$$;

create policy read_categories on public.categories for select to anon, authenticated using (true);
create policy read_brands on public.brands for select to anon, authenticated using (true);
create policy read_products on public.products for select to anon, authenticated using (true);
create policy read_settings on public.store_settings for select to anon, authenticated using (true);
create policy read_catalogues on public.company_catalogues for select to anon, authenticated
  using (is_active);
create policy read_offers on public.offers for select to anon, authenticated
  using (is_active and (starts_at is null or starts_at <= now())
                   and (ends_at is null or ends_at >= now()));

grant update on public.store_settings to authenticated;
create policy admin_settings on public.store_settings for update to authenticated
  using ((select catalogue_private.is_admin()))
  with check ((select catalogue_private.is_admin()));
