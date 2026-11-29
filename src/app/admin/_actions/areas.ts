"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { assertStaff } from "@/lib/auth";
import { slugify } from "@/lib/format";
import { localToIso, parseMoneyInput, str } from "@/lib/admin-format";

function done() {
  revalidatePath("/", "layout");
  revalidatePath("/du-toan-chi-phi");
  revalidatePath("/khu-vuc");
}

export async function saveArea(formData: FormData) {
  const { supabase } = await assertStaff();
  const id = str(formData.get("id"));
  const back = `/admin/areas/${id ?? "new"}`;
  const name = str(formData.get("name"));
  if (!name) redirect(`${back}?error=${encodeURIComponent("Vui lòng nhập tên khu vực")}`);
  const slug = slugify(str(formData.get("slug")) ?? name!);
  const tax = String(formData.get("registration_tax_percent") ?? "").replace(",", ".").trim();
  const taxNum = tax === "" ? null : Number(tax);
  if (taxNum != null && (!Number.isFinite(taxNum) || taxNum < 0 || taxNum > 100)) redirect(`${back}?error=${encodeURIComponent("Lệ phí trước bạ phải từ 0 đến 100%")}`);
  const isDefault = formData.get("is_default") === "on";
  const pagePublished = formData.get("page_published") === "on";
  const content = String(formData.get("page_content") ?? "").trim();
  if (pagePublished && content.split(/\s+/).filter(Boolean).length < 150) {
    redirect(`${back}?error=${encodeURIComponent("Trang khu vực cần nội dung riêng ít nhất 150 từ trước khi xuất bản (tránh trang mỏng bị Google đánh giá thấp).")}`);
  }

  const payload = {
    name,
    slug,
    old_names: str(formData.get("old_names")),
    sort_order: Number(formData.get("sort_order") ?? 0) || 0,
    is_active: formData.get("is_active") === "on",
    is_default: isDefault,
    registration_tax_percent: taxNum,
    plate_fee: parseMoneyInput(formData.get("plate_fee")),
    inspection_fee: parseMoneyInput(formData.get("inspection_fee")),
    other_fees: parseMoneyInput(formData.get("other_fees")),
    service_fee: parseMoneyInput(formData.get("service_fee")),
    fee_note: str(formData.get("fee_note")),
    fee_source: str(formData.get("fee_source")),
    fees_updated_at: localToIso(formData.get("fees_updated_at")) ?? new Date().toISOString(),
    page_published: pagePublished,
    page_title: str(formData.get("page_title")),
    page_intro: str(formData.get("page_intro")),
    page_content: content,
    seo_title: str(formData.get("seo_title")),
    seo_description: str(formData.get("seo_description")),
  };
  if (isDefault) await supabase.from("areas").update({ is_default: false }).eq("is_default", true);
  const { data, error } = id
    ? await supabase.from("areas").update(payload).eq("id", id).select("id").single()
    : await supabase.from("areas").insert(payload).select("id").single();
  if (error || !data) redirect(`${back}?error=${encodeURIComponent(error?.code === "23505" ? "Slug đã tồn tại" : "Không lưu được khu vực")}`);
  done();
  revalidatePath(`/khu-vuc/${slug}`);
  redirect(`/admin/areas/${data.id}?ok=${encodeURIComponent("Đã lưu khu vực")}`);
}

export async function deleteArea(formData: FormData) {
  const { supabase } = await assertStaff();
  await supabase.from("areas").delete().eq("id", String(formData.get("id")));
  done();
  redirect(`/admin/areas?ok=${encodeURIComponent("Đã xoá khu vực")}`);
}

export async function saveCostDiscount(formData: FormData) {
  const { supabase } = await assertStaff();
  const id = str(formData.get("id"));
  const back = `/admin/cost-discounts/${id ?? "new"}`;
  const name = str(formData.get("name"));
  if (!name) redirect(`${back}?error=${encodeURIComponent("Vui lòng nhập tên ưu đãi")}`);
  const kind = formData.get("kind") === "percent" ? "percent" : "amount";
  const raw = String(formData.get("value") ?? "").trim();
  const value = kind === "percent" ? Number(raw.replace(",", ".")) : parseMoneyInput(raw);
  if (value == null || !Number.isFinite(value) || value < 0 || (kind === "percent" && value > 100)) {
    redirect(`${back}?error=${encodeURIComponent("Giá trị ưu đãi không hợp lệ")}`);
  }
  const selection = String(formData.get("selection"));
  const start = localToIso(formData.get("start_at"));
  const end = localToIso(formData.get("end_at"));
  if (start && end && new Date(end) <= new Date(start)) redirect(`${back}?error=${encodeURIComponent("Ngày kết thúc phải sau ngày bắt đầu")}`);
  const active = formData.get("is_active") === "on";
  const sourceNote = str(formData.get("source_note"));
  if (active && !sourceNote) redirect(`${back}?error=${encodeURIComponent("Cần ghi nguồn xác nhận trước khi bật ưu đãi")}`);
  const groupLabel = str(formData.get("group_label"));
  const payload = {
    name,
    description: str(formData.get("description")),
    kind,
    value,
    selection: ["auto", "checkbox", "select"].includes(selection) ? selection : "auto",
    group_key: selection === "select" ? slugify(groupLabel ?? name!) : null,
    group_label: selection === "select" ? groupLabel : null,
    vehicle_ids: formData.getAll("vehicle_ids").map(String).filter(Boolean),
    start_at: start,
    end_at: end,
    source_note: sourceNote,
    sort_order: Number(formData.get("sort_order") ?? 0) || 0,
    is_active: active,
  };
  const { error } = id ? await supabase.from("cost_discounts").update(payload).eq("id", id) : await supabase.from("cost_discounts").insert(payload);
  if (error) redirect(`${back}?error=${encodeURIComponent("Không lưu được ưu đãi")}`);
  done();
  redirect(`/admin/cost-discounts?ok=${encodeURIComponent("Đã lưu ưu đãi")}`);
}

export async function deleteCostDiscount(formData: FormData) {
  const { supabase } = await assertStaff();
  await supabase.from("cost_discounts").delete().eq("id", String(formData.get("id")));
  done();
  redirect(`/admin/cost-discounts?ok=${encodeURIComponent("Đã xoá ưu đãi")}`);
}
