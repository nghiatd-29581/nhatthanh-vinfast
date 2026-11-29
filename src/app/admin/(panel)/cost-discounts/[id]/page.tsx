import Link from "next/link";
import { notFound } from "next/navigation";
import { createSessionClient } from "@/lib/supabase/server";
import { requireStaff } from "@/lib/auth";
import { Card, Field, Flash, PageHeader } from "@/components/admin/ui";
import { deleteCostDiscount, saveCostDiscount } from "@/app/admin/_actions/areas";
import { isoToLocal } from "@/lib/admin-format";
import type { CostDiscount } from "@/lib/types";

export default async function CostDiscountEdit({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  await requireStaff();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const sb = await createSessionClient();
  const { data: vehicles } = await sb.from("vehicles").select("id, name").is("deleted_at", null).order("sort_order");
  let d: CostDiscount | null = null;
  if (id !== "new") {
    const { data } = await sb.from("cost_discounts").select("*").eq("id", id).maybeSingle();
    if (!data) notFound();
    d = data as CostDiscount;
  }
  return (
    <>
      <PageHeader title={d ? "Sửa ưu đãi dự toán" : "Thêm ưu đãi dự toán"} actions={<Link href="/admin/cost-discounts" className="btn btn-ghost btn-sm">Danh sách</Link>} />
      <Flash error={sp.error} />
      <form action={saveCostDiscount} className="grid max-w-4xl gap-5">
        {d ? <input type="hidden" name="id" value={d.id} /> : null}
        <Card title="Ưu đãi">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tên hiển thị *" className="sm:col-span-2"><input name="name" required defaultValue={d?.name} className="field" placeholder="Ví dụ: Ưu đãi tháng 11" /></Field>
            <Field label="Điều kiện áp dụng (hiển thị cho khách)" className="sm:col-span-2"><textarea name="description" rows={2} defaultValue={d?.description ?? ""} className="field" /></Field>
            <Field label="Loại">
              <select name="kind" defaultValue={d?.kind ?? "amount"} className="field">
                <option value="amount">Số tiền (₫)</option>
                <option value="percent">Phần trăm giá niêm yết (%)</option>
              </select>
            </Field>
            <Field label="Giá trị"><input name="value" required defaultValue={d ? (d.kind === "percent" ? Number(d.value) : Number(d.value).toLocaleString("vi-VN")) : ""} className="field tabular-nums" /></Field>
            <Field label="Cách áp dụng">
              <select name="selection" defaultValue={d?.selection ?? "auto"} className="field">
                <option value="auto">Tự áp dụng cho mọi khách</option>
                <option value="checkbox">Khách tick chọn nếu đủ điều kiện</option>
                <option value="select">Chọn 1 trong nhóm</option>
              </select>
            </Field>
            <Field label="Tên nhóm" hint="Chỉ dùng cho “Chọn 1 trong nhóm”, ví dụ: Hạng thành viên"><input name="group_label" defaultValue={d?.group_label ?? ""} className="field" /></Field>
            <Field label="Bắt đầu"><input type="datetime-local" name="start_at" defaultValue={isoToLocal(d?.start_at)} className="field" /></Field>
            <Field label="Kết thúc"><input type="datetime-local" name="end_at" defaultValue={isoToLocal(d?.end_at)} className="field" /></Field>
            <Field label="Thứ tự"><input name="sort_order" type="number" defaultValue={d?.sort_order ?? 0} className="field" /></Field>
            <Field label="Nguồn xác nhận (nội bộ) *" hint="Bắt buộc khi bật"><input name="source_note" defaultValue={d?.source_note ?? ""} className="field" /></Field>
          </div>
        </Card>
        <Card title="Mẫu xe áp dụng">
          <p className="mb-3 text-sm text-steel">Không chọn xe nào = áp dụng cho mọi mẫu xe.</p>
          <div className="grid gap-2 sm:grid-cols-3">
            {vehicles?.map((v) => (
              <label key={v.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="vehicle_ids" value={v.id} defaultChecked={d?.vehicle_ids.includes(v.id)} className="size-4" /> {v.name}</label>
            ))}
          </div>
        </Card>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_active" defaultChecked={d?.is_active} className="size-4" /> Bật ưu đãi (hiển thị trong công cụ dự toán)</label>
        <div><button className="btn btn-primary">Lưu ưu đãi</button></div>
      </form>
      {d ? <form action={deleteCostDiscount} className="mt-6"><input type="hidden" name="id" value={d.id} /><button className="text-sm font-semibold text-signal">Xoá ưu đãi</button></form> : null}
    </>
  );
}
