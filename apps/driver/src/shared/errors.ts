import { ApiError } from '@eul/api-client';

/** The API's own message for known errors; a generic line for network and server failures. */
export function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.status < 500 && error.body.message) return error.body.message;
  return fallback;
}
