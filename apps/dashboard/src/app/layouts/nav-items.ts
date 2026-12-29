import {
  Building2,
  CalendarCheck,
  CalendarClock,
  Car,
  Handshake,
  Inbox,
  LayoutDashboard,
  type LucideIcon,
  Radio,
  ScrollText,
  ShieldCheck,
  Tag,
  UserCog,
  Users,
  Wallet,
} from 'lucide-react';

type AppPath =
  | '/'
  | '/bookings'
  | '/enquiries'
  | '/companies'
  | '/dispatch'
  | '/spares'
  | '/drivers'
  | '/vehicles'
  | '/partners'
  | '/payouts'
  | '/pricing'
  | '/users'
  | '/audit'
  | '/privacy';

export interface NavItem {
  to: AppPath;
  labelKey: string;
  icon: LucideIcon;
  permission?: string; // shown only when the user has it (the API checks again)
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', labelKey: 'nav.overview', icon: LayoutDashboard },
  { to: '/bookings', labelKey: 'nav.bookings', icon: CalendarClock, permission: 'bookings.read' },
  { to: '/enquiries', labelKey: 'nav.enquiries', icon: Inbox, permission: 'enquiries.read' },
  { to: '/companies', labelKey: 'nav.companies', icon: Building2, permission: 'companies.read' },
  { to: '/dispatch', labelKey: 'nav.dispatch', icon: Radio, permission: 'dispatch.assign' },
  { to: '/spares', labelKey: 'nav.spares', icon: CalendarCheck, permission: 'drivers.read' },
  { to: '/drivers', labelKey: 'nav.drivers', icon: Users, permission: 'drivers.read' },
  { to: '/vehicles', labelKey: 'nav.vehicles', icon: Car, permission: 'vehicles.read' },
  { to: '/partners', labelKey: 'nav.partners', icon: Handshake, permission: 'partners.read' },
  { to: '/payouts', labelKey: 'nav.payouts', icon: Wallet, permission: 'payouts.read' },
  { to: '/pricing', labelKey: 'nav.pricing', icon: Tag, permission: 'pricing.read' },
  { to: '/users', labelKey: 'nav.users', icon: UserCog, permission: 'users.read' },
  { to: '/audit', labelKey: 'nav.audit', icon: ScrollText, permission: 'audit.read' },
  { to: '/privacy', labelKey: 'nav.privacy', icon: ShieldCheck, permission: 'data.export' },
];
