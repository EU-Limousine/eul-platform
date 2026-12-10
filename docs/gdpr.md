# GDPR: how the platform handles personal data

EU Limousine is the **data controller** for customer, staff and driver data. This page lists what the
code does, what staff must do, and the legal documents management still has to complete. It is not
legal advice: a Danish data-protection lawyer should review the policy texts and the record below.

## 1. Requests from customers (Art. 15, 17, 20)

Answer within **one month** of the request (Art. 12(3)). Check that the request comes from the
address's owner (e.g. reply to the same email address) before sending data.

| Request | In the dashboard | What happens |
|---|---|---|
| "Give me my data" (access, portability) | **Privacy requests → Download their data** | One JSON file with the customer, bookings, payments, unfinished checkouts, website messages and emails sent. Send it by a secure route. |
| "Delete my data" (erasure) | **Privacy requests → Erase their data…** (Admin / Super Admin) | Name, email, phone, addresses, passenger details, flight, notes and website messages are removed, also from the notification and audit logs. Reference, date, vehicle class and amount stay: the **Bookkeeping Act** requires them. Not possible while a booking is still open. |
| "Correct my data" (rectification) | Ask the customer to book again or edit by hand (TODO: edit screen) | Each booking stores the name and phone typed for it. |

Both actions are written to the audit log (who, when, why, how many records; never the data itself).

## 2. Retention (Art. 5(1)(e))

The worker runs a **retention job every night at 03:15** (Copenhagen time). Periods are env vars on the
worker; **TODO(decision D-26)**: management and the lawyer confirm them, and the privacy policy states
the same numbers.

| Data | Default | Env var | Then |
|---|---|---|---|
| Price checks and checkouts that never became a booking | 30 days | `RETENTION_UNBOOKED_DAYS` | Deleted. A *paid* checkout without a booking is kept for a refund (audit H3). |
| Website messages (contact, business, events) | 24 months | `RETENTION_ENQUIRY_MONTHS` | Deleted |
| Notification log (who was emailed, when) | 12 months | `RETENTION_NOTIFICATION_MONTHS` | Deleted |
| Bookings | 6 years after pickup | `RETENTION_BOOKING_YEARS` | Personal data removed, amounts and dates kept (Bookkeeping Act: 5 years from the end of the financial year) |
| Customers | when all their bookings are anonymised | (same) | Name, email, phone removed |
| Audit log | 6 years | (same) | Deleted |
| Live driver location (Phase 1E) | latest position only, Redis TTL | n/a | Overwritten / expires |

## 3. Built-in protections

- **Data stays in the EU:** Google Cloud `europe-west1` (Belgium): database, files, backups, logs.
- **No personal data in logs or Sentry** (coordinates and contact details are stripped).
- **Customer records are never overwritten** by a later booking with the same email (audit M4); each
  booking keeps its own contact details.
- **Cookie consent** before any optional cookie; none are used yet.
- **Staging** only emails `@eulimousine.com` addresses (`MAIL_ALLOWLIST`) and is not indexed.
- **Card data never touches our servers**: payments use the provider's hosted / redirect checkout (PCI-DSS SAQ A).

## 4. Legal documents management must complete

These are not code; the audit could not check them. Keep signed copies in the company's files.

1. **Data processing agreements (Art. 28)** with every processor:
   | Processor | What they process | How to get the DPA |
   |---|---|---|
   | Google Cloud (Google Ireland) | everything (hosting, database, backups) | Accept the Cloud Data Processing Addendum in the Cloud console (Billing account / Privacy & Security settings) |
   | Google Maps Platform | addresses typed in the booking form (Places, Routes) | Part of the Google Cloud / Maps terms; confirm in the console |
   | Hostinger | staff mailboxes; transactional email if Hostinger SMTP is chosen (D-20) | Request / accept Hostinger's DPA |
   | Cloudflare | DNS and Turnstile (IP address, browser signals) | Cloudflare's DPA, accepted in the dashboard |
   | Flatpay (payment provider, D-01), with its platform partner Frisbii | name, email, phone, amount; card / MobilePay data only on Frisbii's payment page | Part of the Flatpay agreement; ask for their DPA covering Frisbii, and the sub-processor list |
   | GitHub | source code only (no customer data) | Not needed for customer data |
   | Sentry (when added) | error reports, scrubbed | Their DPA, before enabling |
2. **Record of processing activities (Art. 30)**: template in section 5.
3. **Privacy policy and booking terms in Danish** (and the other site languages): today only English
   drafts exist (audit F3). The lawyer finalises them; the policy must list the processors and the
   retention periods above.
4. **Breach procedure (Art. 33)**: who decides, and notification to Datatilsynet within 72 hours.
5. **Driver and staff information**: drivers must be told about on-duty location sharing (§4.8) before
   Phase 1E, with the consent / information text (`TODO(content)` in CLAUDE.md).

## 5. Record of processing (Art. 30): draft from the code

Fill in the `TODO` items and have the lawyer review it.

| Field | Content |
|---|---|
| Controller | EU Limousine, TODO(content): legal name, CVR, address, contact for privacy questions |
| Purposes | Taking and carrying out chauffeur bookings; payment; customer service (website messages); dispatching drivers; bookkeeping; security (audit log, bot protection) |
| Legal basis | Contract (Art. 6(1)(b)) for bookings; legal obligation (6(1)(c)) for bookkeeping; legitimate interest (6(1)(f)) for security and answering enquiries. TODO: lawyer confirms |
| Data subjects | Customers and passengers; people who write via the website; staff; drivers |
| Categories of data | Name, email, phone; pickup and drop-off addresses, date/time, flight number, notes; payment status and amount (no card data); messages; staff/driver accounts and audit trail; driver location while on duty (Phase 1E) |
| Recipients | Assigned driver (name, phone, pickup details); processors in section 4 |
| Transfers outside the EU/EEA | None planned for hosting (EU region). TODO: check each processor's sub-processors (e.g. Cloudflare, payment provider) and the transfer mechanism they use |
| Retention | Section 2 |
| Security measures | Encryption in transit (HTTPS) and at rest (Google Cloud), role-based permissions checked in the API, audit log, secrets in Secret Manager, backups, staging isolated from production |
