/** JSON-LD for a kids tool page: a free WebApplication plus its FAQ. */
export function kidsLd(o: { name: string; path: string; level: string; description: string; faqs: { q: string; a: string }[]; category?: string }) {
  return [
    { "@context": "https://schema.org", "@type": "WebApplication", name: o.name, url: `https://ontariomoney.ca${o.path}`,
      applicationCategory: o.category ?? "EducationalApplication", operatingSystem: "Any", isAccessibleForFree: true, offers: { "@type": "Offer", price: "0", priceCurrency: "CAD" },
      educationalLevel: o.level, audience: { "@type": "EducationalAudience", educationalRole: "teacher" }, description: o.description },
    { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: o.faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
  ];
}
