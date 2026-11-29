-- =====================================================================
-- Khu vực phục vụ + phí lăn bánh + ưu đãi trong công cụ dự toán
-- Chạy SAU các migration trước. Mọi khoản phí để trống (null) — Admin tự nhập theo nguồn chính thức.
-- =====================================================================

-- ---------- Khu vực (dùng cho dự toán lăn bánh và trang SEO /khu-vuc/[slug]) ----------
create table if not exists public.areas (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  old_names text,                                   -- tên đơn vị cũ trước sáp nhập, giúp người dùng dễ nhận ra
  sort_order int not null default 0,
  is_active boolean not null default true,          -- hiện trong danh sách chọn của công cụ dự toán
  is_default boolean not null default false,        -- khu vực chọn sẵn

  -- Phí lăn bánh theo nơi đăng ký (VND). null = chưa cấu hình
  registration_tax_percent numeric(5,2) check (registration_tax_percent is null or registration_tax_percent between 0 and 100),
  plate_fee bigint check (plate_fee is null or plate_fee >= 0),
  inspection_fee bigint check (inspection_fee is null or inspection_fee >= 0),
  other_fees bigint check (other_fees is null or other_fees >= 0),
  service_fee bigint check (service_fee is null or service_fee >= 0),   -- dịch vụ đăng ký hộ (khách tự chọn)
  fee_note text,
  fee_source text,
  fees_updated_at timestamptz,

  -- Trang khu vực (SEO). Chỉ hiển thị khi page_published = true
  page_published boolean not null default false,
  page_title text,
  page_intro text,
  page_content text not null default '',            -- Markdown, nội dung RIÊNG cho từng khu vực
  seo_title text,
  seo_description text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists areas_one_default on public.areas (is_default) where is_default;
drop trigger if exists areas_updated_at on public.areas;
create trigger areas_updated_at before update on public.areas for each row execute function public.set_updated_at();

-- ---------- Ưu đãi trong công cụ dự toán ----------
-- selection: auto = tự áp dụng; checkbox = khách tick nếu đủ điều kiện; select = chọn 1 trong nhóm (cùng group_key)
create table if not exists public.cost_discounts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,                                 -- điều kiện áp dụng, hiển thị cho khách
  kind text not null default 'amount' check (kind in ('amount', 'percent')),
  value numeric(14,2) not null check (value >= 0),
  selection text not null default 'auto' check (selection in ('auto', 'checkbox', 'select')),
  group_key text,                                   -- vd "hang-thanh-vien": gom các lựa chọn thành 1 ô chọn
  group_label text,
  vehicle_ids uuid[] not null default '{}',         -- rỗng = mọi mẫu xe
  start_at timestamptz,
  end_at timestamptz,
  source_note text,                                 -- nguồn xác nhận (nội bộ)
  sort_order int not null default 0,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind <> 'percent' or value <= 100),
  check (end_at is null or start_at is null or end_at > start_at)
);
drop trigger if exists cost_discounts_updated_at on public.cost_discounts;
create trigger cost_discounts_updated_at before update on public.cost_discounts for each row execute function public.set_updated_at();

-- ---------- Phí theo xe (ghi đè mức chung) ----------
alter table public.vehicles add column if not exists road_fee_12m bigint check (road_fee_12m is null or road_fee_12m >= 0);
alter table public.vehicles add column if not exists tnds_fee bigint check (tnds_fee is null or tnds_fee >= 0);

-- ---------- RLS ----------
alter table public.areas enable row level security;
alter table public.cost_discounts enable row level security;

drop policy if exists "areas public read" on public.areas;
create policy "areas public read" on public.areas for select using (is_active or page_published or public.is_staff());
drop policy if exists "areas staff write" on public.areas;
create policy "areas staff write" on public.areas for all using (public.is_staff()) with check (public.is_staff());

drop policy if exists "cost discounts public read" on public.cost_discounts;
create policy "cost discounts public read" on public.cost_discounts for select using (
  (is_active and (start_at is null or start_at <= now()) and (end_at is null or end_at > now())) or public.is_staff());
drop policy if exists "cost discounts staff write" on public.cost_discounts;
create policy "cost discounts staff write" on public.cost_discounts for all using (public.is_staff()) with check (public.is_staff());

-- ---------- Khu vực khởi tạo (đơn vị hành chính cấp tỉnh từ 01/07/2025) ----------
-- Phí để trống. Vui lòng kiểm tra lại tên đơn vị và nhập phí theo quy định hiện hành trong Admin.
insert into public.areas (name, slug, old_names, sort_order, is_default) values
  ('TP. Cần Thơ', 'can-tho', 'Cần Thơ, Sóc Trăng, Hậu Giang', 1, true),
  ('Vĩnh Long', 'vinh-long', 'Vĩnh Long, Bến Tre, Trà Vinh', 2, false),
  ('An Giang', 'an-giang', 'An Giang, Kiên Giang', 3, false),
  ('Đồng Tháp', 'dong-thap', 'Đồng Tháp, Tiền Giang', 4, false),
  ('Cà Mau', 'ca-mau', 'Cà Mau, Bạc Liêu', 5, false),
  ('Tây Ninh', 'tay-ninh', 'Tây Ninh, Long An', 6, false),
  ('TP. Hồ Chí Minh', 'ho-chi-minh', null, 7, false),
  ('Hà Nội', 'ha-noi', null, 8, false),
  ('Tỉnh/thành khác', 'tinh-thanh-khac', null, 99, false)
on conflict (slug) do nothing;

-- Phí chung (áp dụng mọi xe, có thể ghi đè ở từng xe) + tên khu vực chính dùng trong tiêu đề SEO
insert into public.site_settings (key, value) values
  ('rolling', '{"road_fee_12m": null, "tnds_fee": null, "fee_source": "", "note": ""}'::jsonb)
on conflict (key) do nothing;

-- Đoạn giới thiệu khu vực trên trang chủ (SEO địa phương)
insert into public.site_content (section_key, content) values
  ('local', '{"title": "Tư vấn xe VinFast tại Cần Thơ và miền Tây", "body": ""}'::jsonb)
on conflict (section_key) do nothing;
