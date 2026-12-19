/** Facts used by the About / trust pages and the footer. Change them here, once. */
export const EDITOR = "William Johnson";
export const CONTACT_EMAIL = "admin@ontariomoney.ca";
export const TRUST_UPDATED = "2026-12-18";
export const REPLY_PROMISE = "We endeavour to reply to messages within 5 days.";

export const trustLinks = [
  { label: "About", href: "/about/" },
  { label: "Methodology", href: "/methodology/" },
  { label: "Corrections", href: "/corrections/" },
  { label: "Contact", href: "/contact/" },
  { label: "Privacy", href: "/privacy/" },
  { label: "Terms", href: "/terms/" },
];

/** Public corrections log, newest first. Add an entry whenever a published number or sentence is fixed. */
export interface Correction { date: string; page: string; href: string; change: string }
export const corrections: Correction[] = [];

/** Organization info for search engines. Rendered on every page by the base layout. */
export const organizationLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": "https://ontariomoney.ca/#organization",
  name: "Ontario Money",
  url: "https://ontariomoney.ca/",
  logo: "https://ontariomoney.ca/favicon.svg",
  email: CONTACT_EMAIL,
  description: "Free Ontario money calculators and guides that show their working, with dated rates.",
  areaServed: { "@type": "AdministrativeArea", name: "Ontario, Canada" },
  address: { "@type": "PostalAddress", addressRegion: "ON", addressCountry: "CA" },
  founder: { "@type": "Person", name: EDITOR },
  sameAs: ["https://www.youtube.com/@OntarioMoney"],
  contactPoint: { "@type": "ContactPoint", contactType: "customer support", email: CONTACT_EMAIL, availableLanguage: "English" },
};
