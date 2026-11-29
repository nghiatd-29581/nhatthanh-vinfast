import type { Metadata } from "next";
import { PageIntro } from "@/components/site/PageIntro";
import { RollingCostTool } from "@/components/cost/RollingCostTool";
import { getAllVariants, getAreas, getColorImages, getCostDiscounts, getSiteData, getVehicles } from "@/lib/data";
import { exteriorColors } from "@/lib/colors";
import { SITE_URL } from "@/lib/env";
import { variantPublicPrice, vehiclePublicPrice } from "@/lib/pricing";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getSiteData();
  const title = `Dự toán chi phí lăn bánh xe VinFast tại ${seo.region} và các tỉnh`;
  return {
    title,
    description: `Tính giá lăn bánh ô tô điện VinFast theo phiên bản, màu xe, ưu đãi và nơi đăng ký (${seo.service_area}): lệ phí trước bạ, biển số, đăng kiểm, bảo hiểm, kèm ước tính trả góp.`,
    alternates: { canonical: "/du-toan-chi-phi" },
  };
}

type SP = { xe?: string; "phien-ban"?: string; "khu-vuc"?: string; mau?: string };

export default async function CostPage({ searchParams }: { searchParams: Promise<SP> }) {
  const [sp, vehicles, variants, areas, discounts, images, site] = await Promise.all([
    searchParams, getVehicles(), getAllVariants(), getAreas(), getCostDiscounts(), getColorImages(), getSiteData(),
  ]);
  const toolVehicles = vehicles.map((v) => ({
    id: v.id,
    name: v.name,
    slug: v.slug,
    price: vehiclePublicPrice(v),
    cover_image: v.cover_image,
    colors: exteriorColors(v.colors),
    road_fee_12m: v.road_fee_12m ?? null,
    tnds_fee: v.tnds_fee ?? null,
  }));
  const byId = new Map(vehicles.map((v) => [v.id, v]));
  const toolVariants = variants
    .filter((x) => byId.has(x.vehicle_id))
    .map((x) => ({ id: x.id, vehicle_id: x.vehicle_id, name: x.name, price: variantPublicPrice(x, byId.get(x.vehicle_id)!) }));

  return (
    <>
      <PageIntro
        title="Dự toán chi phí lăn bánh"
        lede={`Chọn mẫu xe, phiên bản, màu và nơi đăng ký để xem giá lăn bánh dự kiến tại ${site.seo.service_area}. Có thể in báo giá hoặc nhận báo giá chi tiết qua điện thoại.`}
      />
      <section className="container-x py-12 md:py-16">
        {toolVehicles.length ? (
          <RollingCostTool
            vehicles={toolVehicles}
            variants={toolVariants}
            images={images.map((i) => ({ vehicle_id: i.vehicle_id, color_name: i.color_name, image_url: i.image_url, alt_text: i.alt_text, variant_id: i.variant_id }))}
            areas={areas.filter((a) => a.is_active)}
            discounts={discounts}
            rolling={site.rolling}
            contact={site.contact}
            finance={site.finance}
            siteUrl={SITE_URL}
            initial={{ vehicle: sp.xe, variant: sp["phien-ban"], area: sp["khu-vuc"], color: sp.mau }}
          />
        ) : (
          <p className="rounded-[var(--radius-card)] bg-mist p-10 text-center text-steel">Chưa có dữ liệu xe.</p>
        )}
        {site.rolling.note ? <p className="mt-10 max-w-3xl text-sm text-steel">{site.rolling.note}</p> : null}
      </section>
    </>
  );
}
