import { COMPANY, LOGO } from '@/config/site';
import { SITE_URL } from '@/lib/page-metadata';

/** Structured data for search engines. JSON is safe inside a script tag once "<" is escaped. */
export function JsonLd({ data }: { data: Record<string, unknown> }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />;
}

const ORG_ID = `${SITE_URL}/#organization`;

/**
 * Home page: Organization + WebSite. Only facts we have: name, URL, logo, area served.
 * Phone, address and opening hours (LocalBusiness) are added once COMPANY has them (TODO(content)).
 */
export function SiteJsonLd({ locale }: { locale: string }) {
  const sameAs = Object.values(COMPANY.social).filter(Boolean);
  return (
    <JsonLd
      data={{
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'Organization',
            '@id': ORG_ID,
            name: COMPANY.name,
            url: SITE_URL,
            logo: `${SITE_URL}${LOGO.src}`,
            areaServed: [{ '@type': 'City', name: 'Copenhagen' }, { '@type': 'Airport', name: 'Copenhagen Airport', iataCode: 'CPH' }],
            ...(COMPANY.email ? { email: COMPANY.email } : {}),
            ...(COMPANY.phone ? { telephone: COMPANY.phone } : {}),
            ...(sameAs.length ? { sameAs } : {}),
          },
          { '@type': 'WebSite', url: `${SITE_URL}/${locale}`, name: COMPANY.name, inLanguage: locale, publisher: { '@id': ORG_ID } },
        ],
      }}
    />
  );
}

/** Service pages: what the service is, who provides it and where. */
export function ServiceJsonLd({ name, description, path, locale }: { name: string; description: string; path: string; locale: string }) {
  return (
    <JsonLd
      data={{
        '@context': 'https://schema.org',
        '@type': 'Service',
        name,
        description,
        serviceType: 'Chauffeur service',
        url: `${SITE_URL}/${locale}${path}`,
        provider: { '@type': 'Organization', '@id': ORG_ID, name: COMPANY.name, url: SITE_URL },
        areaServed: { '@type': 'City', name: 'Copenhagen' },
      }}
    />
  );
}
