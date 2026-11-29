"use client";
import Link from "next/link";
import { useActionState, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, Phone, Printer } from "lucide-react";
import { SafeImage } from "@/components/ui/SafeImage";
import { LoanCalculator } from "@/components/site/LoanCalculator";
import { submitLead, type LeadState } from "@/app/actions/lead";
import { calculateRolling, discountAmount, discountApplies } from "@/lib/rolling";
import { swatchStyle } from "@/lib/colors";
import { formatDate, formatVnd, telHref } from "@/lib/format";
import { variantLabel } from "@/lib/pricing";
import type { Area, ColorOption, ContactSettings, CostDiscount, FinanceSettings, RollingSettings } from "@/lib/types";

export interface ToolVehicle {
  id: string;
  name: string;
  slug: string;
  price: number | null;               // giá đã xác minh (null nếu chưa)
  cover_image: string | null;
  colors: ColorOption[];              // chỉ màu ngoại thất
  road_fee_12m: number | null;
  tnds_fee: number | null;
}
export interface ToolVariant { id: string; vehicle_id: string; name: string; price: number | null }
export interface ToolImage { vehicle_id: string; color_name: string | null; image_url: string; alt_text: string; variant_id: string | null }

interface Props {
  vehicles: ToolVehicle[];
  variants: ToolVariant[];
  images: ToolImage[];
  areas: Area[];
  discounts: CostDiscount[];
  rolling: RollingSettings;
  contact: ContactSettings;
  finance: FinanceSettings;
  siteUrl: string;
  initial: { vehicle?: string; variant?: string; area?: string; color?: string };
}

const money = (n: number) => formatVnd(n);
const parseMoney = (s: string) => Number(s.replace(/[^\d]/g, "")) || 0;

export function RollingCostTool(p: Props) {
  const firstVehicle = p.vehicles.find((v) => v.slug === p.initial.vehicle) ?? p.vehicles.find((v) => v.price) ?? p.vehicles[0];
  const [vehicleId, setVehicleId] = useState(firstVehicle?.id ?? "");
  const vehicle = p.vehicles.find((v) => v.id === vehicleId);
  const vVariants = useMemo(() => p.variants.filter((x) => x.vehicle_id === vehicleId), [p.variants, vehicleId]);
  const [variantId, setVariantId] = useState(() => {
    const vs = p.variants.filter((x) => x.vehicle_id === firstVehicle?.id);
    return vs.find((x) => x.id === p.initial.variant)?.id ?? vs.find((x) => x.price)?.id ?? vs[0]?.id ?? "";
  });
  const variant = vVariants.find((x) => x.id === variantId);
  const defaultArea = p.areas.find((a) => a.slug === p.initial.area) ?? p.areas.find((a) => a.is_default) ?? p.areas[0];
  const [areaId, setAreaId] = useState(defaultArea?.id ?? "");
  const area = p.areas.find((a) => a.id === areaId) ?? null;
  const [colorName, setColorName] = useState(() => firstVehicle?.colors.find((c) => c.name === p.initial.color)?.name ?? firstVehicle?.colors[0]?.name ?? "");
  const color = vehicle?.colors.find((c) => c.name === colorName);
  const [checked, setChecked] = useState<string[]>([]);
  const [selects, setSelects] = useState<Record<string, string>>({});
  const [service, setService] = useState(false);
  const [manualPrice, setManualPrice] = useState(0);
  const [customer, setCustomer] = useState({ name: "", phone: "", note: "" });

  // Đổi xe → chọn lại phiên bản và màu đầu tiên
  function chooseVehicle(id: string) {
    setVehicleId(id);
    const vs = p.variants.filter((x) => x.vehicle_id === id);
    setVariantId(vs.find((x) => x.price)?.id ?? vs[0]?.id ?? "");
    setColorName(p.vehicles.find((v) => v.id === id)?.colors[0]?.name ?? "");
    setChecked([]);
    setSelects({});
    setManualPrice(0);
  }

  // Giữ link chia sẻ được: ?xe=…&phien-ban=…&khu-vuc=…&mau=…
  useEffect(() => {
    const q = new URLSearchParams();
    if (vehicle) q.set("xe", vehicle.slug);
    if (variant) q.set("phien-ban", variant.id);
    if (area) q.set("khu-vuc", area.slug);
    if (colorName) q.set("mau", colorName);
    window.history.replaceState(null, "", `${window.location.pathname}?${q.toString()}`);
  }, [vehicle, variant, area, colorName]);

  // Giá phiên bản; nếu xe chỉ có 1 phiên bản mà phiên bản chưa có giá → dùng giá công khai của xe
  const verifiedPrice = variant?.price ?? (vVariants.length <= 1 ? vehicle?.price ?? null : null);
  const listedPrice = verifiedPrice ?? manualPrice;
  const applicable = useMemo(() => p.discounts.filter((d) => discountApplies(d, vehicleId)), [p.discounts, vehicleId]);
  const groups = useMemo(() => {
    const m = new Map<string, { label: string; items: CostDiscount[] }>();
    for (const d of applicable.filter((x) => x.selection === "select")) {
      const k = d.group_key || d.id;
      if (!m.has(k)) m.set(k, { label: d.group_label || "Ưu đãi", items: [] });
      m.get(k)!.items.push(d);
    }
    return [...m.entries()];
  }, [applicable]);

  const result = calculateRolling({
    listedPrice,
    colorSurcharge: color?.surcharge ?? 0,
    vehicleId,
    discounts: p.discounts,
    selected: { checkbox: checked, select: selects },
    area,
    vehicleFees: { road_fee_12m: vehicle?.road_fee_12m, tnds_fee: vehicle?.tnds_fee },
    defaults: p.rolling,
    includeService: service,
  });

  const preview =
    p.images.find((i) => i.vehicle_id === vehicleId && i.color_name === colorName && (!i.variant_id || i.variant_id === variantId)) ??
    null;
  const modelName = vehicle ? variantLabel(vehicle.name, variant?.name) : "";
  const today = formatDate(new Date().toISOString());

  // ---------- Gửi báo giá (lưu lead) ----------
  const [leadState, leadAction, leadPending] = useActionState<LeadState, FormData>(submitLead, { status: "idle" });
  const [startedAt, setStartedAt] = useState(0);
  useEffect(() => setStartedAt(Date.now()), []);
  const summary = [
    `Dự toán lăn bánh: ${modelName || "chưa chọn xe"}`,
    color ? `Màu: ${color.name}` : "",
    area ? `Nơi đăng ký: ${area.name}` : "",
    `Giá xe sau ưu đãi: ${money(result.carPrice)}`,
    `Tổng lăn bánh dự kiến: ${money(result.total)}${result.missing.length ? " (chưa đủ các khoản phí)" : ""}`,
    customer.note ? `Ghi chú: ${customer.note}` : "",
  ].filter(Boolean).join(" | ");

  const row = "flex items-start justify-between gap-4 py-2.5";
  const select = "field";

  return (
    <>
      <div className="quote-screen grid gap-8 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="grid content-start gap-6">
          {/* Xe & nơi đăng ký */}
          <section className="rounded-[var(--radius-card)] border border-silver bg-white p-5 md:p-6">
            <h2 className="text-lg font-bold">Xe và nơi đăng ký</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="block sm:col-span-2"><span className="label">Dòng xe</span>
                <select className={select} value={vehicleId} onChange={(e) => chooseVehicle(e.target.value)}>
                  {p.vehicles.map((v) => <option key={v.id} value={v.id}>{v.name}{v.price || p.variants.some((x) => x.vehicle_id === v.id && x.price) ? "" : " (liên hệ báo giá)"}</option>)}
                </select>
              </label>
              {vVariants.length ? (
                <label className="block"><span className="label">Phiên bản</span>
                  <select className={select} value={variantId} onChange={(e) => setVariantId(e.target.value)}>
                    {vVariants.map((x) => {
                      const pr = x.price ?? (vVariants.length <= 1 ? vehicle?.price : null);
                      return <option key={x.id} value={x.id}>{x.name}{pr ? ` – ${money(pr)}` : " (liên hệ)"}</option>;
                    })}
                  </select>
                </label>
              ) : null}
              <label className={`block ${vVariants.length ? "" : "sm:col-span-2"}`}><span className="label">Nơi đăng ký biển số</span>
                {p.areas.length ? (
                  <select className={select} value={areaId} onChange={(e) => setAreaId(e.target.value)}>
                    {p.areas.map((a) => <option key={a.id} value={a.id}>{a.name}{a.old_names ? ` (${a.old_names})` : ""}</option>)}
                  </select>
                ) : <p className="rounded-xl bg-mist px-4 py-3 text-sm text-steel">Chưa cấu hình khu vực.</p>}
              </label>
              {verifiedPrice == null ? (
                <label className="block sm:col-span-2"><span className="label">Giá xe theo báo giá bạn nhận được (₫)</span>
                  <input className="field tabular-nums" inputMode="numeric" value={manualPrice ? manualPrice.toLocaleString("vi-VN") : ""} onChange={(e) => setManualPrice(parseMoney(e.target.value))} placeholder="Mẫu xe này chưa có giá xác minh — nhập giá để ước tính" />
                </label>
              ) : null}
            </div>
          </section>

          {/* Màu */}
          <section className="rounded-[var(--radius-card)] border border-silver bg-white p-5 md:p-6">
            <h2 className="text-lg font-bold">Màu ngoại thất</h2>
            <div className="relative mt-4 aspect-[16/9] overflow-hidden rounded-xl bg-gradient-to-b from-mist to-silver/70">
              <SafeImage key={preview?.image_url ?? vehicle?.cover_image ?? "none"} src={preview?.image_url ?? vehicle?.cover_image} alt={preview?.alt_text || `${vehicle?.name ?? ""} ${colorName}`} fill sizes="(min-width:1024px) 50vw, 100vw" className="object-contain p-4" />
            </div>
            {vehicle?.colors.length ? (
              <div className="mt-4">
                <p className="text-sm text-steel">Màu đang chọn: <b className="text-ink">{color?.name ?? "—"}</b>{color?.surcharge ? <> • phụ thu <b className="text-ink">{money(color.surcharge)}</b></> : null}</p>
                <div className="mt-3 flex flex-wrap gap-3" role="radiogroup" aria-label="Màu ngoại thất">
                  {vehicle.colors.map((c) => (
                    <button key={c.name} type="button" role="radio" aria-checked={c.name === colorName} title={`${c.name}${c.surcharge ? ` (+${money(c.surcharge)})` : ""}`} onClick={() => setColorName(c.name)}
                      className={`rounded-full p-1 ring-2 ${c.name === colorName ? "ring-ink" : "ring-transparent hover:ring-silver"}`}>
                      <span className="block size-9 rounded-full border border-black/10" style={swatchStyle(c)} />
                      <span className="sr-only">{c.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : <p className="mt-3 text-sm text-steel">Bảng màu đang được cập nhật.</p>}
          </section>

          {/* Ưu đãi */}
          <section className="rounded-[var(--radius-card)] border border-silver bg-white p-5 md:p-6">
            <h2 className="text-lg font-bold">Ưu đãi và chính sách</h2>
            {applicable.length ? (
              <div className="mt-4 grid gap-4">
                {applicable.filter((d) => d.selection === "auto").map((d) => (
                  <div key={d.id} className="flex items-start gap-3 rounded-xl bg-emerald-50 p-3 text-sm">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-700" />
                    <div><b>{d.name}</b>{listedPrice ? <> — giảm {money(discountAmount(d, listedPrice))}</> : null}{d.description ? <p className="text-steel">{d.description}</p> : null}{d.end_at ? <p className="text-xs text-steel">Đến hết {formatDate(d.end_at)}</p> : null}</div>
                  </div>
                ))}
                {applicable.filter((d) => d.selection === "checkbox").map((d) => (
                  <label key={d.id} className="flex items-start gap-3 rounded-xl border border-silver p-3 text-sm">
                    <input type="checkbox" className="mt-0.5 size-4" checked={checked.includes(d.id)} onChange={(e) => setChecked((c) => (e.target.checked ? [...c, d.id] : c.filter((x) => x !== d.id)))} />
                    <span><b>{d.name}</b>{d.kind === "percent" ? ` (${Number(d.value).toLocaleString("vi-VN")}%)` : ` (${money(Number(d.value))})`}{d.description ? <span className="block text-steel">{d.description}</span> : null}</span>
                  </label>
                ))}
                {groups.map(([k, g]) => (
                  <label key={k} className="block"><span className="label">{g.label}</span>
                    <select className={select} value={selects[k] ?? ""} onChange={(e) => setSelects((s) => ({ ...s, [k]: e.target.value }))}>
                      <option value="">Không áp dụng</option>
                      {g.items.map((d) => <option key={d.id} value={d.id}>{d.name} — {d.kind === "percent" ? `${Number(d.value).toLocaleString("vi-VN")}%` : money(Number(d.value))}</option>)}
                    </select>
                  </label>
                ))}
                <p className="text-xs text-steel">Điều kiện áp dụng cụ thể sẽ được xác nhận khi làm hợp đồng.</p>
              </div>
            ) : (
              <p className="mt-3 text-sm text-steel">Chưa có chương trình được cập nhật cho mẫu xe này. <Link href="/lien-he?nhu-cau=promotion#dang-ky" className="font-semibold text-brand underline">Liên hệ để nhận ưu đãi mới nhất</Link>.</p>
            )}
            {area?.service_fee != null ? (
              <label className="mt-4 flex items-start gap-3 rounded-xl border border-silver p-3 text-sm">
                <input type="checkbox" className="mt-0.5 size-4" checked={service} onChange={(e) => setService(e.target.checked)} />
                <span><b>Dịch vụ làm thủ tục đăng ký hộ</b> ({money(area.service_fee)}) <span className="block text-steel">Tuỳ chọn, nếu bạn muốn được hỗ trợ trọn gói thủ tục biển số.</span></span>
              </label>
            ) : null}
          </section>

          {/* Gửi báo giá */}
          <section className="rounded-[var(--radius-card)] border border-silver bg-white p-5 md:p-6" id="nhan-bao-gia">
            <h2 className="text-lg font-bold">Nhận báo giá chi tiết</h2>
            {leadState.status === "success" ? (
              <p role="status" className="mt-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">{leadState.message}{leadState.code ? ` Mã yêu cầu: ${leadState.code}.` : ""}</p>
            ) : (
              <form action={leadAction} className="mt-4 grid gap-4 sm:grid-cols-2">
                <input type="hidden" name="source_page" value="/du-toan-chi-phi" />
                <input type="hidden" name="started_at" value={startedAt} />
                <input type="hidden" name="inquiry_type" value="quote" />
                <input type="hidden" name="vehicle_id" value={vehicleId} />
                <input type="hidden" name="message" value={summary.slice(0, 1000)} />
                <div className="hidden" aria-hidden><input name="company_website" tabIndex={-1} autoComplete="off" /></div>
                <label className="block"><span className="label">Họ và tên</span>
                  <input name="full_name" className="field" autoComplete="name" value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} required />
                </label>
                <label className="block"><span className="label">Số điện thoại</span>
                  <input name="phone" type="tel" inputMode="tel" className="field" autoComplete="tel" value={customer.phone} onChange={(e) => setCustomer({ ...customer, phone: e.target.value })} required />
                </label>
                <label className="block sm:col-span-2"><span className="label">Ghi chú</span>
                  <input name="preferred_contact_at" className="field" placeholder="Ví dụ: muốn trả góp, gọi sau 18h" value={customer.note} onChange={(e) => setCustomer({ ...customer, note: e.target.value })} maxLength={100} />
                </label>
                <label className="flex items-start gap-3 text-sm text-steel sm:col-span-2">
                  <input type="checkbox" name="consent" className="mt-0.5 size-5 shrink-0" required />
                  <span>Tôi đồng ý để Nhật Thanh liên hệ tư vấn theo <Link href="/chinh-sach-quyen-rieng-tu" className="underline" target="_blank">chính sách quyền riêng tư</Link>.</span>
                </label>
                {leadState.status === "error" ? <p role="alert" className="rounded-xl bg-signal/10 px-4 py-3 text-sm text-signal sm:col-span-2">{leadState.message}{leadState.fieldErrors ? ` ${Object.values(leadState.fieldErrors).join(" ")}` : ""}</p> : null}
                <div className="flex flex-wrap gap-2 sm:col-span-2">
                  <button className="btn btn-primary" disabled={leadPending}>{leadPending ? <Loader2 className="size-4 animate-spin" /> : null} Gửi báo giá cho tôi</button>
                  <button type="button" className="btn btn-ghost" onClick={() => window.print()}><Printer className="size-4" /> In / Lưu PDF</button>
                </div>
              </form>
            )}
          </section>
        </div>

        {/* Bảng tính */}
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-[var(--radius-card)] bg-ink p-6 text-white">
            <p className="text-sm text-white/60">Dự toán lăn bánh</p>
            <p className="mt-1 text-xl font-bold">{modelName || "Chọn mẫu xe"}</p>
            <p className="text-sm text-white/60">{[color?.name, area?.name].filter(Boolean).join(" • ")}</p>

            <dl className="mt-5 divide-y divide-white/10 text-sm">
              <div className={row}><dt className="text-white/70">Giá xe niêm yết</dt><dd className="tabular-nums">{listedPrice ? money(result.listedPrice) : "Chưa có giá"}</dd></div>
              {result.surcharge ? <div className={row}><dt className="text-white/70">Phụ thu màu {color?.name}</dt><dd className="tabular-nums">+ {money(result.surcharge)}</dd></div> : null}
              {result.discountLines.map((d) => <div key={d.id} className={row}><dt className="text-white/70">{d.label}</dt><dd className="tabular-nums text-emerald-300">− {money(d.amount)}</dd></div>)}
              <div className={`${row} font-semibold`}><dt>Giá xe sau ưu đãi</dt><dd className="tabular-nums">{listedPrice ? money(result.carPrice) : "—"}</dd></div>
              {result.feeLines.filter((f) => !(f.key === "other" && f.amount == null)).map((f) => (
                <div key={f.key} className={row}><dt className="text-white/70">{f.label}</dt><dd className={`tabular-nums ${f.amount == null ? "text-amber-300" : ""}`}>{f.amount == null ? "Chưa cập nhật" : money(f.amount)}</dd></div>
              ))}
              {result.serviceLine ? <div className={row}><dt className="text-white/70">{result.serviceLine.label}</dt><dd className="tabular-nums">{money(result.serviceLine.amount ?? 0)}</dd></div> : null}
            </dl>
            <div className="mt-4 border-t border-white/20 pt-4">
              <p className="text-sm text-white/60">Tổng chi phí lăn bánh dự kiến</p>
              <p className="mt-1 text-4xl font-extrabold tracking-[-0.03em] tabular-nums">{listedPrice ? money(result.total) : "—"}</p>
            </div>
            {result.missing.length && listedPrice ? (
              <p className="mt-4 flex gap-2 rounded-xl bg-amber-400/10 p-3 text-xs text-amber-200">
                <AlertTriangle className="size-4 shrink-0" /> Tổng chưa gồm: {result.missing.join(", ")}. Liên hệ để được tính đủ các khoản tại {area?.name ?? "nơi bạn đăng ký"}.
              </p>
            ) : null}
            {area?.fee_note ? <p className="mt-3 text-xs text-white/50">{area.fee_note}</p> : null}
            <p className="mt-3 text-xs text-white/40">Số liệu mang tính tham khảo{area?.fees_updated_at ? `, cập nhật ${formatDate(area.fees_updated_at)}` : ""}. Chi phí thực tế xác nhận tại thời điểm làm hồ sơ.</p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <a href={telHref(p.contact.hotline_tel || p.contact.hotline)} className="btn btn-primary btn-sm"><Phone className="size-4" /> Gọi tư vấn</a>
              <a href="#tra-gop" className="btn btn-ghost-dark btn-sm">Tính trả góp</a>
            </div>
          </div>
        </aside>
      </div>

      {/* Trả góp dựa trên giá xe sau ưu đãi */}
      <section id="tra-gop" className="quote-screen mt-14 scroll-mt-24">
        <h2 className="h-section">Trả góp {modelName}</h2>
        <p className="lede mt-3">Khoản vay tính trên giá xe sau ưu đãi; các khoản phí lăn bánh được cộng vào tổng chi phí.</p>
        <div className="mt-8">
          <LoanCalculator key={`${vehicleId}-${variantId}-${result.carPrice}-${result.totalFees}`} hideVehicleSelect finance={p.finance}
            vehicles={[{ id: "rolling", name: modelName, price: result.carPrice || null }]} defaultVehicleId="rolling" initialExtraFees={result.totalFees + (result.serviceLine?.amount ?? 0)} />
        </div>
      </section>

      {/* Bản in báo giá A4 */}
      <div className="quote-print hidden">
        <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "2px solid #101114", paddingBottom: 12 }}>
          <div>
            <div style={{ fontSize: 20, fontWeight: 800 }}>{p.contact.display_name}</div>
            <div>Tư vấn bán hàng ô tô VinFast • Hotline {p.contact.hotline}</div>
            <div>{p.siteUrl.replace(/^https?:\/\//, "")}{p.contact.address ? ` • ${p.contact.address}` : ""}</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 16, fontWeight: 700 }}>BÁO GIÁ DỰ TOÁN LĂN BÁNH</div>
            <div>Ngày lập: {today}</div>
          </div>
        </div>
        <table style={{ width: "100%", marginTop: 14, fontSize: 13 }}>
          <tbody>
            <tr><td style={{ width: "50%" }}>Khách hàng: <b>{customer.name || "………………………"}</b></td><td>Điện thoại: <b>{customer.phone || "………………………"}</b></td></tr>
            <tr><td>Mẫu xe: <b>{modelName}</b></td><td>Màu ngoại thất: <b>{color?.name ?? "—"}</b></td></tr>
            <tr><td>Nơi đăng ký: <b>{area?.name ?? "—"}</b></td><td>Ghi chú: {customer.note || "—"}</td></tr>
          </tbody>
        </table>
        <table className="quote-table">
          <thead><tr><th>Hạng mục</th><th style={{ textAlign: "right" }}>Số tiền (VND)</th></tr></thead>
          <tbody>
            <tr className="grp"><td colSpan={2}>1. Giá xe</td></tr>
            <tr><td>Giá xe niêm yết (đã gồm VAT)</td><td className="num">{money(result.listedPrice)}</td></tr>
            {result.surcharge ? <tr><td>Phụ thu màu {color?.name}</td><td className="num">{money(result.surcharge)}</td></tr> : null}
            {result.discountLines.map((d) => <tr key={d.id}><td>{d.label}</td><td className="num">− {money(d.amount)}</td></tr>)}
            <tr><td><b>Giá xe sau ưu đãi</b></td><td className="num"><b>{money(result.carPrice)}</b></td></tr>
            <tr className="grp"><td colSpan={2}>2. Thuế, phí theo quy định</td></tr>
            {result.feeLines.filter((f) => !(f.key === "other" && f.amount == null)).map((f) => <tr key={f.key}><td>{f.label}</td><td className="num">{f.amount == null ? "Chưa cập nhật" : money(f.amount)}</td></tr>)}
            {result.serviceLine ? <><tr className="grp"><td colSpan={2}>3. Dịch vụ tuỳ chọn</td></tr><tr><td>{result.serviceLine.label}</td><td className="num">{money(result.serviceLine.amount ?? 0)}</td></tr></> : null}
            <tr className="total"><td>TỔNG CHI PHÍ LĂN BÁNH DỰ KIẾN</td><td className="num">{money(result.total)}</td></tr>
          </tbody>
        </table>
        {result.missing.length ? <p style={{ fontSize: 12, marginTop: 8 }}>* Tổng chưa gồm: {result.missing.join(", ")}.</p> : null}
        <div style={{ fontSize: 11.5, marginTop: 14, lineHeight: 1.5 }}>
          <b>Lưu ý:</b> Báo giá chỉ mang tính tham khảo tại ngày lập. Giá xe, ưu đãi và các khoản phí thực tế được xác nhận tại thời điểm ký hợp đồng và làm hồ sơ đăng ký.
          Tài liệu do {p.contact.display_name} — tư vấn bán hàng — lập, không phải văn bản chính thức của VinFast.
        </div>
        <div style={{ display: "flex", justifyContent: "space-around", marginTop: 40, textAlign: "center", fontSize: 13 }}>
          <div><b>Khách hàng</b><div style={{ fontSize: 11 }}>(Ký, ghi rõ họ tên)</div></div>
          <div><b>Tư vấn bán hàng</b><div style={{ fontSize: 11 }}>(Ký, ghi rõ họ tên)</div><div style={{ marginTop: 56 }}>{p.contact.display_name}</div></div>
        </div>
      </div>

      <style>{`
        .quote-table { width: 100%; border-collapse: collapse; margin-top: 14px; font-size: 13px; }
        .quote-table th, .quote-table td { border: 1px solid #c9ccd1; padding: 6px 8px; }
        .quote-table th { background: #f1f2f4; text-align: left; }
        .quote-table .num { text-align: right; white-space: nowrap; }
        .quote-table .grp td { background: #f7f7f8; font-weight: 700; }
        .quote-table .total td { font-weight: 800; font-size: 14px; background: #eef3ff; }
        @media print {
          @page { size: A4; margin: 14mm; }
          header, footer, .quote-screen, main > *:not(:has(.quote-print)) { display: none !important; }
          body * { visibility: hidden !important; }
          .quote-print, .quote-print * { visibility: visible !important; }
          .quote-print { display: block !important; position: absolute; inset: 0; color: #000; background: #fff; font-family: "Be Vietnam Pro", Arial, sans-serif; font-size: 13px; }
          body { padding: 0 !important; }
        }
      `}</style>
    </>
  );
}
