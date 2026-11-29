import Link from "next/link";
import { createSessionClient } from "@/lib/supabase/server";
import { requireStaff } from "@/lib/auth";
import { Flash, PageHeader, Pill } from "@/components/admin/ui";
import { formatDate, formatVnd } from "@/lib/format";
import type { CostDiscount } from "@/lib/types";

const SEL: Record<string, string> = { auto: "Tự áp dụng", checkbox: "Khách tick chọn", select: "Chọn trong nhóm" };

export default async function CostDiscountsAdmin({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  await requireStaff();
  const sp = await searchParams;
  const sb = await createSessionClient();
  const [{ data }, { data: vehicles }] = await Promise.all([
    sb.from("cost_discounts").select("*").order("sort_order").order("created_at"),
    sb.from("vehicles").select("id, name"),
  ]);
  const list = (data ?? []) as CostDiscount[];
  const vName = (id: string) => vehicles?.find((v) => v.id === id)?.name ?? "?";
  const now = Date.now();
  return (
    <>
      <PageHeader title="Ưu đãi trong dự toán" desc="Ưu đãi, giảm giá hiển thị và được trừ trong công cụ dự toán lăn bánh. Chỉ bật chương trình đã được xác nhận."
        actions={<Link href="/admin/cost-discounts/new" className="btn btn-primary btn-sm">Thêm ưu đãi</Link>} />
      <Flash ok={sp.ok} error={sp.error} />
      <div className="overflow-x-auto rounded-2xl border border-silver bg-white">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="bg-mist text-steel"><tr><th className="p-3">Ưu đãi</th><th className="p-3">Mức</th><th className="p-3">Cách áp dụng</th><th className="p-3">Mẫu xe</th><th className="p-3">Thời gian</th><th className="p-3">Trạng thái</th></tr></thead>
          <tbody>
            {list.map((d) => {
              const expired = d.end_at && new Date(d.end_at).getTime() < now;
              return (
                <tr key={d.id} className="border-t border-silver align-top">
                  <td className="p-3"><Link href={`/admin/cost-discounts/${d.id}`} className="font-semibold hover:text-brand">{d.name}</Link>{d.group_label ? <p className="text-xs text-steel">Nhóm: {d.group_label}</p> : null}</td>
                  <td className="p-3 tabular-nums">{d.kind === "percent" ? `${Number(d.value)}%` : formatVnd(Number(d.value))}</td>
                  <td className="p-3">{SEL[d.selection]}</td>
                  <td className="p-3 text-xs">{d.vehicle_ids.length ? d.vehicle_ids.map(vName).join(", ") : "Mọi mẫu xe"}</td>
                  <td className="p-3 text-steel">{formatDate(d.start_at)} → {d.end_at ? formatDate(d.end_at) : "không thời hạn"}</td>
                  <td className="p-3">{expired ? <Pill tone="red">Hết hạn</Pill> : d.is_active ? <Pill tone="green">Đang bật</Pill> : <Pill>Tắt</Pill>}</td>
                </tr>
              );
            })}
            {!list.length && <tr><td colSpan={6} className="p-8 text-center text-steel">Chưa có ưu đãi. Công cụ dự toán sẽ hiện lời mời liên hệ để nhận ưu đãi.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="mt-4 rounded-2xl bg-white p-5 text-sm text-steel">
        <p><b>Tự áp dụng:</b> trừ thẳng vào giá cho mọi khách (vd chương trình khuyến mãi tháng).</p>
        <p className="mt-1"><b>Khách tick chọn:</b> khách tự xác nhận đủ điều kiện (vd ưu đãi chuyển đổi từ xe xăng, ngành nghề đặc thù).</p>
        <p className="mt-1"><b>Chọn trong nhóm:</b> các mức loại trừ nhau, khách chọn 1 (vd hạng thành viên). Đặt cùng “Tên nhóm” để gom lại.</p>
      </div>
    </>
  );
}
