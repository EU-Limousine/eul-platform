import { applyDecorators } from '@nestjs/common';
import { IsEmail, Matches } from 'class-validator';
import { PUBLIC_EMAIL_PATTERN } from './public-email-pattern';

export { PUBLIC_EMAIL_PATTERN };

/** IsEmail plus PUBLIC_EMAIL_PATTERN, for every email typed on the public website (audit D2). */
export function IsPublicEmail() {
  return applyDecorators(IsEmail(), Matches(PUBLIC_EMAIL_PATTERN, { message: 'email contains characters that are not allowed' }));
}
