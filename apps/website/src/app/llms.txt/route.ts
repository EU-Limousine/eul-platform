import en from '../../../messages/en.json';
import { SERVICE_PAGES } from '@/components/page/services-data';
import { SITE_URL } from '@/lib/page-metadata';

/**
 * /llms.txt (https://llmstxt.org): a short, plain summary of the company and its key pages for AI
 * assistants. Built from the English texts and the service list, so it stays in sync with the site.
 * Only facts the website itself states; nothing invented.
 */
export const dynamic = 'force-static';

export function GET() {
  const url = (path: string) => `${SITE_URL}/en${path}`;
  const items = en.pages.services.items;
  const services = SERVICE_PAGES.map((s) => `- [${items[s.key].title}](${url(`/services/${s.slug}`)}): ${items[s.key].short}`).join('\n');

  const body = `# EU Limousine

> Private chauffeur service in Copenhagen, Denmark, and to and from Copenhagen Airport (CPH). Customers book online: they enter their journey, choose a vehicle class, see the price calculated for that journey, and pay. A booking is confirmed once a chauffeur has been assigned.

The website is available in English, Danish, German, French, Spanish, Italian and Romansh (/en/, /da/, /de/, /fr/, /es/, /it/, /rm/).

Prices are calculated from the journey details (route, date and time, vehicle class and number of passengers) and shown before payment. Groups, events, tours and other multi-vehicle jobs can be priced through an enquiry.

## Book and contact

- [Book a ride](${url('/book')}): online booking in five steps (journey, vehicle, details, payment, confirmation)
- [Contact](${url('/contact')}): questions, and quotes for groups and events
- [Business travel](${url('/business')}): accounts for companies, booking for employees and guests

## Services

${services}

## About

- [Fleet](${url('/fleet')}): vehicle classes, passengers and luggage
- [Service areas](${url('/service-areas')}): Copenhagen and Copenhagen Airport today
- [About](${url('/about')}): the company and its chauffeurs
- [FAQ](${url('/faq')}): booking, prices, airport pickups, changes and business accounts

## Optional

- [Terms and booking conditions](${url('/legal/terms')})
- [Privacy policy](${url('/legal/privacy')})
`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}
