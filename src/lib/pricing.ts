import type { Variant, Vehicle } from "./types";

/*
 * Quy tắc giá công khai (dùng thống nhất ở mọi trang):
 * - Giá xe: hiển thị khi xe đã "xác minh giá" (tab Giá).
 * - Giá phiên bản: hiển thị khi phiên bản được tick xác minh riêng, HOẶC xe đã xác minh giá
 *   (xác minh ở cấp xe áp dụng cho bảng giá các phiên bản của xe đó).
 */

type VPrice = Pick<Vehicle, "price_verified" | "listed_price" | "starting_price">;

export function vehiclePublicPrice(v: VPrice): number | null {
  return v.price_verified ? (v.listed_price ?? v.starting_price ?? null) : null;
}

export function variantPublicPrice(x: Pick<Variant, "price" | "price_verified">, v: Pick<Vehicle, "price_verified">): number | null {
  if (x.price == null) return null;
  return x.price_verified || v.price_verified ? x.price : null;
}

/** Ghép tên xe + phiên bản, tránh lặp kiểu “VinFast VF 2 – VinFast VF 2” */
export function variantLabel(vehicleName: string, variantName?: string | null): string {
  if (!variantName) return vehicleName;
  const short = vehicleName.replace(/^VinFast\s+/i, "").trim().toLowerCase();
  const vn = variantName.trim();
  const low = vn.toLowerCase();
  if (low === vehicleName.toLowerCase() || low === short) return vehicleName;
  if (low.startsWith(vehicleName.toLowerCase())) return vn;
  if (low.startsWith(short)) return `VinFast ${vn}`;
  return `${vehicleName} ${vn}`;
}
