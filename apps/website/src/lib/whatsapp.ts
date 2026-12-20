import { COMPANY } from '@/config/site';

/** Digits only, as wa.me wants them: '+45 60 200 114' → '4560200114'. */
const NUMBER = COMPANY.whatsapp.replace(/\D/g, '');

export const hasWhatsApp = NUMBER.length > 0;

/**
 * Click-to-chat link: opens WhatsApp (app or web) with the message already typed.
 * The customer sends it themselves; nothing goes through our servers or a WhatsApp API.
 */
export function whatsappUrl(text: string): string {
  return `https://wa.me/${NUMBER}?text=${encodeURIComponent(text)}`;
}
