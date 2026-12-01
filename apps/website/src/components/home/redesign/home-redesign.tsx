import type { PublicCategoryDto } from '@eul/api-client';
import { AreaMap } from './area-map';
import { BusinessBand } from './business-band';
import { FaqTeaser } from './faq-teaser';
import { FleetRail } from './fleet-rail';
import { HeroRoute } from './hero-route';
import { RouteCta } from './route-cta';
import { RouteSteps } from './route-steps';
import { ServicesShowcase } from './services-showcase';

/**
 * The redesigned home page (designs/website-layout-draft). Every section is its own component.
 * Reviews stay out until real, permitted reviews exist (CLAUDE.md §6).
 */
export function HomeRedesign({ categories }: { categories: PublicCategoryDto[] }) {
  return (
    <>
      <HeroRoute />
      <ServicesShowcase />
      <RouteSteps />
      <FleetRail categories={categories} />
      <BusinessBand />
      <AreaMap />
      <FaqTeaser />
      <RouteCta />
    </>
  );
}
