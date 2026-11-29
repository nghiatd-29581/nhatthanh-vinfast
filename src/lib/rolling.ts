import type { Area, CostDiscount, RollingSettings } from "./types";

/*
 * Dự toán chi phí lăn bánh. Hàm thuần, dùng chung cho trang công cụ, trang khu vực và bản in báo giá.
 * Nguyên tắc: khoản phí nào Admin chưa cấu hình (null) thì KHÔNG đoán — đưa vào danh sách "missing"
 * và không cộng vào tổng, để người xem biết tổng chưa đầy đủ.
 */

export interface RollingInput {
  listedPrice: number;                 // giá niêm yết của phiên bản (đã gồm VAT)
  colorSurcharge?: number | null;      // phụ thu màu
  vehicleId?: string | null;
  discounts: CostDiscount[];           // danh sách ưu đãi đang hoạt động
  selected: { checkbox: string[]; select: Record<string, string> };   // lựa chọn của khách
  area: Area | null;
  vehicleFees?: { road_fee_12m?: number | null; tnds_fee?: number | null };
  defaults: RollingSettings;
  includeService?: boolean;
}

export interface FeeLine { key: string; label: string; amount: number | null; note?: string }
export interface DiscountLine { id: string; label: string; amount: number }

export interface RollingResult {
  listedPrice: number;
  surcharge: number;
  discountLines: DiscountLine[];
  totalDiscount: number;
  carPrice: number;          // giá xe sau ưu đãi (đã cộng phụ thu màu)
  feeLines: FeeLine[];
  serviceLine: FeeLine | null;
  totalFees: number;         // chỉ cộng các khoản đã cấu hình
  total: number;             // tổng lăn bánh dự kiến
  missing: string[];         // các khoản chưa có số liệu
}

export function discountApplies(d: CostDiscount, vehicleId?: string | null): boolean {
  return !d.vehicle_ids?.length || (!!vehicleId && d.vehicle_ids.includes(vehicleId));
}

export function discountAmount(d: CostDiscount, base: number): number {
  return Math.round(d.kind === "percent" ? (base * Number(d.value)) / 100 : Number(d.value));
}

export function calculateRolling(i: RollingInput): RollingResult {
  const listed = Math.max(0, Math.round(i.listedPrice));
  const surcharge = Math.max(0, Math.round(i.colorSurcharge ?? 0));
  const applicable = i.discounts.filter((d) => discountApplies(d, i.vehicleId));

  const chosen = applicable.filter((d) =>
    d.selection === "auto" ||
    (d.selection === "checkbox" && i.selected.checkbox.includes(d.id)) ||
    (d.selection === "select" && i.selected.select[d.group_key ?? d.id] === d.id),
  );
  const discountLines = chosen.map((d) => ({ id: d.id, label: d.name, amount: discountAmount(d, listed) }));
  const rawDiscount = discountLines.reduce((s, x) => s + x.amount, 0);
  const totalDiscount = Math.min(rawDiscount, listed + surcharge);
  const carPrice = listed + surcharge - totalDiscount;

  const a = i.area;
  const road = i.vehicleFees?.road_fee_12m ?? i.defaults.road_fee_12m;
  const tnds = i.vehicleFees?.tnds_fee ?? i.defaults.tnds_fee;
  // Lệ phí trước bạ tính trên giá niêm yết + phụ thu (giá tính lệ phí thực tế do cơ quan thuế quy định)
  const taxBase = listed + surcharge;
  const tax = a?.registration_tax_percent == null ? null : Math.round((taxBase * Number(a.registration_tax_percent)) / 100);

  const feeLines: FeeLine[] = [
    { key: "tax", label: `Lệ phí trước bạ${a?.registration_tax_percent != null ? ` (${Number(a.registration_tax_percent).toLocaleString("vi-VN")}%)` : ""}`, amount: tax },
    { key: "plate", label: "Lệ phí cấp biển số", amount: a?.plate_fee ?? null },
    { key: "road", label: "Phí bảo trì đường bộ (12 tháng)", amount: road ?? null },
    { key: "tnds", label: "Bảo hiểm TNDS bắt buộc (1 năm)", amount: tnds ?? null },
    { key: "inspection", label: "Phí đăng kiểm", amount: a?.inspection_fee ?? null },
    { key: "other", label: "Chi phí bắt buộc khác", amount: a?.other_fees ?? null },
  ];
  // "Chi phí khác" để trống không tính là thiếu
  const missing = feeLines.filter((f) => f.amount == null && f.key !== "other").map((f) => f.label.replace(/ \(.+\)$/, ""));
  if (!a) missing.unshift("Nơi đăng ký");

  const serviceLine = i.includeService && a?.service_fee != null ? { key: "service", label: "Dịch vụ đăng ký hộ", amount: a.service_fee } : null;
  const totalFees = feeLines.reduce((s, f) => s + (f.amount ?? 0), 0);
  const total = carPrice + totalFees + (serviceLine?.amount ?? 0);

  return { listedPrice: listed, surcharge, discountLines, totalDiscount, carPrice, feeLines, serviceLine, totalFees, total, missing };
}

/** Khu vực đã cấu hình đủ phí chính chưa */
export function areaFeesReady(a: Pick<Area, "registration_tax_percent" | "plate_fee" | "inspection_fee">): boolean {
  return a.registration_tax_percent != null && a.plate_fee != null && a.inspection_fee != null;
}
