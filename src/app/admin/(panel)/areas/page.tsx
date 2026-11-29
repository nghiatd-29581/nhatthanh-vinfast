import Link from "next/link";
import { createSessionClient } from "@/lib/supabase/server";
import { requireStaff } from "@/lib/auth";
import { Flash, PageHeader, Pill } from "@/components/admin/ui";
import { areaFeesReady } from "@/lib/rolling";
import { formatDate, formatVnd } from "@/lib/format";
import type { Area } from "@/lib/types";

export default async function AreasAdmin({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  await requireStaff();
  const sp = await searchParams;
  const sb = await createSessionClient();
  const { data } = await sb.from("areas").select("*").order("sort_order").order("name");
  const areas = (data ?? []) as Area[];
  return (
    <>
      <PageHeader title="Khu vực và phí lăn bánh" desc="Phí theo nơi đăng ký dùng cho công cụ dự toán. Mỗi khu vực có thể có một trang riêng (/khu-vuc/…) giúp SEO địa phương."
        actions={<Link href="/admin/areas/new" className="btn btn-primary btn-sm">Thêm khu vực</Link>} />
      <Flash ok={sp.ok} error={sp.error} />
      <div className="overflow-x-auto rounded-2xl border border-silver bg-white">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="bg-mist text-steel"><tr><th className="p-3">Khu vực</th><th className="p-3">Trước bạ</th><th className="p-3">Biển số</th><th className="p-3">Đăng kiểm</th><th className="p-3">Phí</th><th className="p-3">Trang SEO</th><th className="p-3">Cập nhật</th></tr></thead>
          <tbody>
            {areas.map((a) => (
              <tr key={a.id} className="border-t border-silver">
                <td className="p-3">
                  <Link href={`/admin/areas/${a.id}`} className="font-semibold hover:text-brand">{a.name}</Link>
                  {a.is_default ? <span className="ml-2"><Pill tone="blue">Mặc định</Pill></span> : null}
                  {!a.is_active ? <span className="ml-2"><Pill>Ẩn khỏi dự toán</Pill></span> : null}
                  {a.old_names ? <p className="text-xs text-steel">{a.old_names}</p> : null}
                </td>
                <td className="p-3 tabular-nums">{a.registration_tax_percent == null ? "—" : `${Number(a.registration_tax_percent)}%`}</td>
                <td className="p-3 tabular-nums">{a.plate_fee == null ? "—" : formatVnd(a.plate_fee)}</td>
                <td className="p-3 tabular-nums">{a.inspection_fee == null ? "—" : formatVnd(a.inspection_fee)}</td>
                <td className="p-3">{areaFeesReady(a) ? <Pill tone="green">Đủ</Pill> : <Pill tone="amber">Thiếu</Pill>}</td>
                <td className="p-3">{a.page_published ? <Link href={`/khu-vuc/${a.slug}`} target="_blank" className="text-brand underline">Đang hiển thị</Link> : <span className="text-steel">Chưa</span>}</td>
                <td className="p-3 text-steel">{formatDate(a.fees_updated_at)}</td>
              </tr>
            ))}
            {!areas.length && <tr><td colSpan={7} className="p-8 text-center text-steel">Chưa có khu vực. Chạy migration 20261112000001 để có danh sách khởi tạo.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-sm text-steel">Phí bảo trì đường bộ và bảo hiểm TNDS là mức chung, nhập ở <Link href="/admin/settings" className="font-semibold text-brand underline">Cấu hình</Link> hoặc riêng từng xe ở tab Giá.</p>
    </>
  );
}
