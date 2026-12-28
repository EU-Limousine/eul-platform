import { expect, test, type APIRequestContext } from '@playwright/test';
import { IS_LOCAL, TARGET, URLS } from './env';

interface MailpitMessage {
  ID: string;
  Subject: string;
  To: { Address: string }[];
}

/** Waits (up to 20 s) for an email whose subject contains all the given parts. */
export async function expectEmail(request: APIRequestContext, ...subjectParts: string[]): Promise<void> {
  if (!IS_LOCAL) {
    // No Mailpit on staging: emails really go out. The step is recorded in the report instead.
    test.info().annotations.push({ type: 'email not checked', description: `${TARGET}: ${subjectParts.join(' + ')}` });
    return;
  }
  await expect
    .poll(
      async () => {
        const res = await request.get(`${URLS.mailpit}/api/v1/messages?limit=100`);
        const { messages } = (await res.json()) as { messages: MailpitMessage[] };
        return messages.some((m) => subjectParts.every((p) => m.Subject.toLowerCase().includes(p.toLowerCase())));
      },
      { timeout: 20_000, message: `email with subject containing: ${subjectParts.join(' + ')}` },
    )
    .toBe(true);
}

/**
 * Waits for the newest email to `to` whose subject contains `subjectPart`, and returns its plain text.
 * Local only (Mailpit). Pass `after` (ISO time) to skip emails sent before a step.
 */
export async function emailText(request: APIRequestContext, to: string, subjectPart: string, after?: string): Promise<string> {
  let id = '';
  await expect
    .poll(
      async () => {
        const res = await request.get(`${URLS.mailpit}/api/v1/messages?limit=100`);
        const { messages } = (await res.json()) as { messages: (MailpitMessage & { Created: string })[] };
        const match = messages.find(
          (m) =>
            m.To.some((r) => r.Address.toLowerCase() === to.toLowerCase()) &&
            m.Subject.toLowerCase().includes(subjectPart.toLowerCase()) &&
            (!after || new Date(m.Created) > new Date(after)),
        );
        id = match?.ID ?? '';
        return id !== '';
      },
      { timeout: 20_000, message: `email to ${to} with subject containing: ${subjectPart}` },
    )
    .toBe(true);
  const message = (await (await request.get(`${URLS.mailpit}/api/v1/message/${id}`)).json()) as { Text: string };
  return message.Text;
}
