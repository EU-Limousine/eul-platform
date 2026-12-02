import { applyDecorators } from '@nestjs/common';
import { IsEmail, Matches } from 'class-validator';

/**
 * Email from the public (website forms). RFC-valid characters like ? & = # % are refused: staff
 * open these addresses in mailto: links, where they could smuggle in bcc/body parameters (audit D2).
 */
export const PUBLIC_EMAIL_PATTERN = /^[^\s?&=#%<>"]+$/;

export function IsPublicEmail() {
  return applyDecorators(IsEmail(), Matches(PUBLIC_EMAIL_PATTERN, { message: 'email contains characters that are not allowed' }));
}
