import type { Area, SiteData } from "./types";
import { SITE_URL } from "./env";

/** Khu vực thật sự (bỏ mục gom "Tỉnh/thành khác") */
export const realAreas = (areas: Area[]) => areas.filter((a) => a.slug !== "tinh-thanh-khac");

/**
 * Dữ liệu cấu trúc doanh nghiệp địa phương. Chỉ khai báo thông tin có thật trong cấu hình:
 * tên, điện thoại, website, địa chỉ (nếu có), khu vực phục vụ.
 */
export function localBusinessJsonLd(site: SiteData, areas: Area[], served?: Area[]) {
  const { contact, seo } = site;
  const list = served ?? realAreas(areas);
  return {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    "@id": `${SITE_URL}/#business`,
    name: contact.display_name,
    description: seo.description,
    url: SITE_URL,
    telephone: contact.hotline_tel || contact.hotline,
    ...(contact.email ? { email: contact.email } : {}),
    ...(contact.address
      ? { address: { "@type": "PostalAddress", streetAddress: contact.address, addressRegion: seo.region, addressCountry: "VN" } }
      : {}),
    ...(list.length ? { areaServed: list.map((a) => ({ "@type": "AdministrativeArea", name: a.name })) } : {}),
    ...(contact.zalo_url ? { sameAs: [contact.zalo_url] } : {}),
  };
}

export function jsonLdScript(data: unknown) {
  return { __html: JSON.stringify(data).replace(/</g, "\\u003c") };
}
