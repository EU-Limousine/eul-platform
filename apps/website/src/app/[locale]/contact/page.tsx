import type { Metadata } from 'next';
import { Mail, MapPin, Phone } from 'lucide-react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PageHero, Section } from '@/components/page/blocks';
import { Reveal } from '@/components/motion/reveal';
import { EnquiryForm } from '@/components/page/enquiry-form';
import { ArrowLink } from '@/components/ui';
import { COMPANY } from '@/config/site';
import { pageMetadata } from '@/lib/page-metadata';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'pages.contact' });
  return pageMetadata({ locale, path: '/contact', title: t('metaTitle'), description: t('text') });
}

/** Contact details (only when filled in src/config/site.ts) + contact form → POST /public/enquiries. */
export default async function ContactPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('pages.contact');
  const common = await getTranslations('pages.common');
  const hasDetails = COMPANY.phone || COMPANY.email || COMPANY.address;

  return (
    <main>
      <PageHero title={t('title')} text={t('text')} image="/images/site/hero-contact.jpg" imagePosition="70% center" crumbs={[{ href: '/', label: common('home') }, { label: t('eyebrow') }]} />
      <Section>
        <div className="grid items-start gap-12 lg:grid-cols-[5fr_7fr] lg:gap-16">
          <Reveal className="space-y-10">
            {hasDetails && (
              <ul className="rv border-t border-border">
                {COMPANY.phone && (
                  <li className="flex gap-4 border-b border-border py-5">
                    <Phone size={20} strokeWidth={1.5} aria-hidden className="mt-1 text-site-gold-text" />
                    <a href={`tel:${COMPANY.phone.replace(/\s/g, '')}`} className="font-display text-xl text-text hover:underline">{COMPANY.phone}</a>
                  </li>
                )}
                {COMPANY.email && (
                  <li className="flex gap-4 border-b border-border py-5">
                    <Mail size={20} strokeWidth={1.5} aria-hidden className="mt-1 text-site-gold-text" />
                    <a href={`mailto:${COMPANY.email}`} className="font-display text-xl text-text hover:underline">{COMPANY.email}</a>
                  </li>
                )}
                {COMPANY.address && (
                  <li className="flex gap-4 border-b border-border py-5">
                    <MapPin size={20} strokeWidth={1.5} aria-hidden className="mt-1 text-site-gold-text" />
                    <span className="text-text">{COMPANY.address}</span>
                  </li>
                )}
              </ul>
            )}
            <div className="rv rounded-card bg-site-dark p-7 text-site-on-dark">
              <h2 className="font-display text-2xl">{t('priceTitle')}</h2>
              <p className="mt-2 text-site-on-dark-muted">{t('priceText')}</p>
              <div className="mt-5">
                <ArrowLink href="/book" tone="dark">{common('getPrice')}</ArrowLink>
              </div>
            </div>
            <div className="rv border-t border-border pt-7">
              <h2 className="font-display text-2xl text-text">{t('faqTitle')}</h2>
              <p className="mt-2 text-text-muted">{t('faqText')}</p>
              <div className="mt-4">
                <ArrowLink href="/faq">{t('faqLink')}</ArrowLink>
              </div>
            </div>
          </Reveal>
          <Reveal>
            <div className="rv rounded-card border border-border bg-site-card p-6 sm:p-10">
              <h2 className="mb-6 font-display text-3xl text-text">{t('formTitle')}</h2>
              <EnquiryForm type="GENERAL" topic="contact" />
            </div>
          </Reveal>
        </div>
      </Section>
    </main>
  );
}
