import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, Phone } from "lucide-react";
import { Markdown } from "@/components/news/Markdown";
import { VehicleCard } from "@/components/site/VehicleCard";
import { LeadForm } from "@/components/site/LeadForm";
import { PostCard } from "@/components/news/PostCard";
import { getAreaPage, getAreas, getCostDiscounts, getSiteData, getVehicles } from "@/lib/data";
import { getPosts } from "@/lib/post-data";
import { calculateRolling } from "@/lib/rolling";
import { formatDate, formatVnd, telHref } from "@/lib/format";
import { jsonLdScript, localBusinessJsonLd } from "@/lib/local-seo";
import { SITE_URL } from "@/lib/env";

export const revalidate = 300;

export async function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = await getAreaPage((await params).slug);
  if (!a) return { title: "Không tìm thấy khu vực" };
  const title = a.seo_title || `Mua xe VinFast tại ${a.name} – báo giá, lăn bánh, trả góp`;
  const description = a.seo_description || a.page_intro || `Tư vấn mua ô tô điện VinFast tại ${a.name}: báo giá, dự toán chi phí lăn bánh, lái thử và trả góp cùng Nhật Thanh.`;
  return { title, description, alternates: { canonical: `/khu-vuc/${a.slug}` }, openGraph: { title, description, url: `/khu-vuc/${a.slug}` } };
}

export default async function AreaPage({ params }: Props) {
  const slug = (await params).slug;
  const a = await getAreaPage(slug);
  if (!a) notFound();
  const [site, vehicles, discounts, areas, posts] = await Promise.all([getSiteData(), getVehicles(), getCostDiscounts(), getAreas(), getPosts({ perPage: 3 })]);
  const tel = telHref(site.contact.hotline_tel || site.contact.hotline);
  const priced = vehicles.filter((v) => v.price_verified && (v.listed_price ?? v.starting_price));
  // Bảng giá lăn bánh tham khảo tại khu vực — chỉ tính ưu đãi tự động áp dụng
  const rows = priced.map((v) => {
    const r = calculateRolling({
      listedPrice: (v.listed_price ?? v.starting_price)!,
      vehicleId: v.id,
      discounts: discounts.filter((d) => d.selection === "auto"),
      selected: { checkbox: [], select: {} },
      area: a,
      vehicleFees: { road_fee_12m: v.road_fee_12m, tnds_fee: v.tnds_fee },
      defaults: site.rolling,
    });
    return { v, r };
  });
  const anyMissing = rows.some((x) => x.r.missing.length);
  const h1 = a.page_title || `Mua xe VinFast tại ${a.name}`;

  const jsonLd = [
    localBusinessJsonLd(site, areas, [a]),
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Trang chủ", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: "Khu vực", item: `${SITE_URL}/khu-vuc` },
        { "@type": "ListItem", position: 3, name: a.name, item: `${SITE_URL}/khu-vuc/${a.slug}` },
      ],
    },
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdScript(jsonLd)} />
      <header className="bg-ink pb-12 pt-28 text-white md:pb-16 md:pt-36">
        <div className="container-x">
          <nav aria-label="Breadcrumb" className="text-sm text-white/55">
            <ol className="flex flex-wrap items-center gap-1">
              <li><Link href="/" className="hover:text-white">Trang chủ</Link></li>
              <li aria-hidden><ChevronRight className="size-3.5" /></li>
              <li><Link href="/khu-vuc" className="hover:text-white">Khu vực</Link></li>
              <li aria-hidden><ChevronRight className="size-3.5" /></li>
              <li aria-current="page" className="text-white">{a.name}</li>
            </ol>
          </nav>
          <h1 className="display mt-6 max-w-4xl text-[clamp(2.2rem,1.4rem+3.4vw,4.4rem)]">{h1}</h1>
          {a.page_intro ? <p className="mt-5 max-w-3xl text-lg text-white/70">{a.page_intro}</p> : null}
          {a.old_names ? <p className="mt-3 text-sm text-white/50">Khu vực gồm: {a.old_names}</p> : null}
          <div className="mt-8 flex flex-wrap gap-3">
            <a href={tel} className="btn btn-primary"><Phone className="size-4" /> {site.contact.hotline}</a>
            <Link href={`/du-toan-chi-phi?khu-vuc=${a.slug}`} className="btn btn-ghost-dark">Dự toán lăn bánh tại {a.name}</Link>
          </div>
        </div>
      </header>

      {a.page_content.trim() ? (
        <section className="container-x py-12 md:py-16">
          <article className="max-w-[72ch]"><Markdown content={a.page_content} /></article>
        </section>
      ) : null}

      {rows.length ? (
        <section className="border-t border-silver" aria-labelledby="gia-lan-banh">
          <div className="container-x py-12 md:py-16">
            <h2 id="gia-lan-banh" className="h-section">Giá lăn bánh tham khảo tại {a.name}</h2>
            <p className="lede mt-3">Tính trên giá niêm yết thấp nhất của từng mẫu, ưu đãi đang áp dụng chung và phí đăng ký tại {a.name}{a.fees_updated_at ? ` (cập nhật ${formatDate(a.fees_updated_at)})` : ""}.</p>
            <div className="mt-8 overflow-x-auto rounded-[var(--radius-card)] border border-silver">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="bg-mist text-steel"><tr><th className="p-4">Mẫu xe</th><th className="p-4 text-right">Giá niêm yết</th><th className="p-4 text-right">Thuế, phí</th><th className="p-4 text-right">Lăn bánh dự kiến</th><th className="p-4" /></tr></thead>
                <tbody>
                  {rows.map(({ v, r }) => (
                    <tr key={v.id} className="border-t border-silver">
                      <td className="p-4 font-semibold"><Link href={`/xe/${v.slug}`} className="hover:text-brand">{v.name}</Link></td>
                      <td className="p-4 text-right tabular-nums">{formatVnd(r.listedPrice)}</td>
                      <td className="p-4 text-right tabular-nums">{formatVnd(r.totalFees)}{r.missing.length ? "*" : ""}</td>
                      <td className="p-4 text-right font-bold tabular-nums">{formatVnd(r.total)}{r.missing.length ? "*" : ""}</td>
                      <td className="p-4 text-right"><Link href={`/du-toan-chi-phi?xe=${v.slug}&khu-vuc=${a.slug}`} className="text-sm font-semibold text-brand hover:underline">Chi tiết</Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {anyMissing ? <p className="mt-3 text-sm text-steel">* Chưa gồm một số khoản phí chưa được cập nhật. Gọi {site.contact.hotline} để nhận con số đầy đủ.</p> : null}
            {a.fee_note ? <p className="mt-2 text-sm text-steel">{a.fee_note}</p> : null}
          </div>
        </section>
      ) : null}

      <section className="border-t border-silver" aria-labelledby="dong-xe">
        <div className="container-x py-12 md:py-16">
          <h2 id="dong-xe" className="h-section">Các dòng xe VinFast tư vấn tại {a.name}</h2>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {vehicles.slice(0, 6).map((v) => <VehicleCard key={v.id} v={v} />)}
          </div>
          <Link href="/xe" className="btn btn-ghost mt-8">Xem tất cả dòng xe</Link>
        </div>
      </section>

      {posts.posts.length ? (
        <section className="border-t border-silver">
          <div className="container-x py-12 md:py-16">
            <h2 className="h-section">Kiến thức hữu ích</h2>
            <div className="mt-10 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">{posts.posts.map((p) => <PostCard key={p.id} post={p} />)}</div>
          </div>
        </section>
      ) : null}

      <section className="bg-ink py-16 text-white md:py-20">
        <div className="container-x grid gap-12 lg:grid-cols-[0.9fr_1.1fr]">
          <div>
            <h2 className="h-section">Tư vấn mua xe VinFast tại {a.name}</h2>
            <p className="lede mt-4 !text-white/60">Để lại số điện thoại để nhận báo giá lăn bánh đầy đủ tại {a.name}.</p>
          </div>
          <LeadForm dark sourcePage={`/khu-vuc/${a.slug}`} vehicles={vehicles.map((v) => ({ id: v.id, name: v.name }))} />
        </div>
      </section>
    </>
  );
}
