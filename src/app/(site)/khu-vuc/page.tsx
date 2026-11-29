import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageIntro } from "@/components/site/PageIntro";
import { getAreas, getSiteData } from "@/lib/data";

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getSiteData();
  return {
    title: `Khu vực tư vấn xe VinFast – ${seo.service_area}`,
    description: `Danh sách khu vực Nhật Thanh tư vấn, báo giá và hỗ trợ mua ô tô điện VinFast: ${seo.service_area}.`,
    alternates: { canonical: "/khu-vuc" },
  };
}

export default async function AreasIndex() {
  const [areas, { seo }] = await Promise.all([getAreas(), getSiteData()]);
  const pages = areas.filter((a) => a.page_published);
  if (!pages.length) notFound();
  return (
    <>
      <PageIntro title="Khu vực phục vụ" lede={`Tư vấn, báo giá và hỗ trợ thủ tục mua xe VinFast cho khách hàng ${seo.service_area}.`} />
      <section className="container-x py-12 md:py-16">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {pages.map((a) => (
            <li key={a.id}>
              <Link href={`/khu-vuc/${a.slug}`} className="block h-full rounded-[var(--radius-card)] border border-silver p-6 hover:border-ink">
                <p className="text-xl font-bold tracking-[-0.02em]">{a.page_title || `Xe VinFast ${a.name}`}</p>
                {a.old_names ? <p className="mt-1 text-sm text-steel">Gồm: {a.old_names}</p> : null}
                {a.page_intro ? <p className="mt-3 line-clamp-3 text-steel">{a.page_intro}</p> : null}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
