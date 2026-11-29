import Link from "next/link";
import { notFound } from "next/navigation";
import { createSessionClient } from "@/lib/supabase/server";
import { requireStaff } from "@/lib/auth";
import { Card, Field, Flash, PageHeader } from "@/components/admin/ui";
import { deleteArea, saveArea } from "@/app/admin/_actions/areas";
import { isoToLocal } from "@/lib/admin-format";
import type { Area } from "@/lib/types";

const money = (n: number | null | undefined) => (n == null ? "" : n.toLocaleString("vi-VN"));

export default async function AreaEdit({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  await requireStaff();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  let a: Area | null = null;
  if (id !== "new") {
    const sb = await createSessionClient();
    const { data } = await sb.from("areas").select("*").eq("id", id).maybeSingle();
    if (!data) notFound();
    a = data as Area;
  }
  const words = (a?.page_content ?? "").split(/\s+/).filter(Boolean).length;
  return (
    <>
      <PageHeader title={a ? a.name : "Thêm khu vực"} actions={<>
        {a?.page_published ? <Link href={`/khu-vuc/${a.slug}`} target="_blank" className="btn btn-ghost btn-sm">Xem trang</Link> : null}
        <Link href="/admin/areas" className="btn btn-ghost btn-sm">Danh sách</Link>
      </>} />
      <Flash ok={sp.ok} error={sp.error} />
      <form action={saveArea} className="grid max-w-4xl gap-5">
        {a ? <input type="hidden" name="id" value={a.id} /> : null}
        <Card title="Thông tin">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tên khu vực *"><input name="name" required defaultValue={a?.name} className="field" placeholder="TP. Cần Thơ" /></Field>
            <Field label="Slug" hint="Dùng cho đường dẫn /khu-vuc/…"><input name="slug" defaultValue={a?.slug} className="field" /></Field>
            <Field label="Tên cũ / khu vực bao gồm" hint="Ví dụ: Cần Thơ, Sóc Trăng, Hậu Giang" className="sm:col-span-2"><input name="old_names" defaultValue={a?.old_names ?? ""} className="field" /></Field>
            <Field label="Thứ tự"><input name="sort_order" type="number" defaultValue={a?.sort_order ?? 0} className="field" /></Field>
            <div className="flex flex-col justify-end gap-2 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" name="is_active" defaultChecked={a?.is_active ?? true} className="size-4" /> Hiện trong công cụ dự toán</label>
              <label className="flex items-center gap-2"><input type="checkbox" name="is_default" defaultChecked={a?.is_default} className="size-4" /> Chọn sẵn khi mở công cụ</label>
            </div>
          </div>
        </Card>

        <Card title="Phí lăn bánh theo nơi đăng ký">
          <p className="mb-4 text-sm text-steel">Chỉ nhập số liệu đã xác nhận theo quy định hiện hành. Để trống khoản nào chưa có — công cụ sẽ ghi “Chưa cập nhật” và không cộng vào tổng.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Lệ phí trước bạ (%)" hint="Tính trên giá niêm yết + phụ thu màu"><input name="registration_tax_percent" inputMode="decimal" defaultValue={a?.registration_tax_percent ?? ""} className="field tabular-nums" /></Field>
            <Field label="Lệ phí cấp biển số (₫)"><input name="plate_fee" inputMode="numeric" defaultValue={money(a?.plate_fee)} className="field tabular-nums" /></Field>
            <Field label="Phí đăng kiểm (₫)"><input name="inspection_fee" inputMode="numeric" defaultValue={money(a?.inspection_fee)} className="field tabular-nums" /></Field>
            <Field label="Chi phí bắt buộc khác (₫)"><input name="other_fees" inputMode="numeric" defaultValue={money(a?.other_fees)} className="field tabular-nums" /></Field>
            <Field label="Dịch vụ đăng ký hộ (₫)" hint="Khách tự chọn. Để trống nếu không cung cấp"><input name="service_fee" inputMode="numeric" defaultValue={money(a?.service_fee)} className="field tabular-nums" /></Field>
            <Field label="Ngày cập nhật số liệu"><input type="datetime-local" name="fees_updated_at" defaultValue={isoToLocal(a?.fees_updated_at)} className="field" /></Field>
            <Field label="Ghi chú hiển thị cho khách" className="sm:col-span-2"><input name="fee_note" defaultValue={a?.fee_note ?? ""} className="field" /></Field>
            <Field label="Nguồn số liệu (nội bộ)" className="sm:col-span-2"><input name="fee_source" defaultValue={a?.fee_source ?? ""} className="field" placeholder="Văn bản quy định, ngày áp dụng" /></Field>
          </div>
        </Card>

        <Card title="Trang khu vực (SEO)">
          <p className="mb-4 text-sm text-steel">
            Trang <b>/khu-vuc/{a?.slug ?? "…"}</b> giúp khách tìm “xe VinFast {a?.name ?? "…"}” thấy bạn. Trang tự có bảng giá lăn bánh tại khu vực, danh sách xe và form tư vấn.
            Phần nội dung phải <b>viết riêng cho khu vực này</b> (ít nhất 150 từ): bạn hỗ trợ khách ở đây thế nào, giao xe ra sao, trạm sạc, quãng đường đi lại… Không sao chép cùng một đoạn cho nhiều tỉnh — Google coi đó là trang rác.
          </p>
          <div className="grid gap-4">
            <Field label="Tiêu đề trang (H1)" hint={`Để trống = “Mua xe VinFast tại ${a?.name ?? "…"}”`}><input name="page_title" defaultValue={a?.page_title ?? ""} className="field" /></Field>
            <Field label="Đoạn mở đầu"><textarea name="page_intro" rows={2} defaultValue={a?.page_intro ?? ""} className="field" maxLength={300} /></Field>
            <Field label={`Nội dung (Markdown) — hiện ${words} từ`}><textarea name="page_content" rows={14} defaultValue={a?.page_content ?? ""} className="field text-sm" placeholder={"## Hỗ trợ khách hàng tại …\n\nNội dung riêng…\n\n## Sạc xe và đi lại\n\n…"} /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="SEO title"><input name="seo_title" defaultValue={a?.seo_title ?? ""} maxLength={70} className="field" /></Field>
              <Field label="SEO description"><input name="seo_description" defaultValue={a?.seo_description ?? ""} maxLength={170} className="field" /></Field>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="page_published" defaultChecked={a?.page_published} className="size-4" /> Xuất bản trang khu vực</label>
          </div>
        </Card>
        <div className="flex gap-2"><button className="btn btn-primary">Lưu khu vực</button></div>
      </form>
      {a ? (
        <form action={deleteArea} className="mt-6"><input type="hidden" name="id" value={a.id} /><button className="text-sm font-semibold text-signal">Xoá khu vực</button></form>
      ) : null}
    </>
  );
}
