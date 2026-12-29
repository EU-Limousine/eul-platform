# Partner companies, driver earnings and payouts

Decision of 29 December 2026 (Muhammad Mukarram Ali). Built in step 54.

## Who is paid for a ride

| Driver | Paid per completed ride to | Rate |
|---|---|---|
| Drives for a **partner company** (a company that supplies drivers and cars) | The **partner company** | The partner's commission % |
| **Contract driver** without a partner | The **driver** | The driver's own commission % |
| **Employee** | Nobody per ride (salary). Rides are still counted. | — |

The **commission %** is what EU Limousine keeps (basis points: 2000 = 20 %). The payee gets the rest.
Rounding: the commission is rounded once, half up, in minor units; the payout is ride price minus
commission, so the two always add up to the ride price.

The partner is decided when the driver is **assigned** (snapshot on the assignment). Moving a driver
to another partner later does not change who is paid for earlier rides.

The ride value is the booking's agreed price (`price_minor`, the price snapshot, incl. VAT as charged).
TODO(decision): confirm with the accountant whether the split is on the price incl. or excl. VAT.

## When a ride counts

Only **COMPLETED** rides, by the day they were completed (`bookings.completed_at`, Copenhagen time).
Until the driver app (phase 1C) sends the trip steps, a dispatcher records them on the booking page:
On the way → Arrived → Passenger on board → Completed. "Mark completed" fills in the steps in between;
every step goes through the status state machine and is in the status history and audit log.

## Settlement

- Each partner and contract driver has a **settlement period**: weekly (Mon–Sun), every 2 weeks, or
  monthly. The Payouts screen picks the payees of one period type and suggests the last finished period.
- **Create statements**: one DRAFT statement per payee and currency with every unsettled completed ride
  in the period. Amounts are **frozen** on the statement (lines per ride). A ride can be on one
  statement only (unique line per booking), so a ride is never paid twice.
- Payees without a commission % are listed but get no statement until the % is set.
- **Pay by bank**, then **Mark paid** (date and optional transfer reference). A paid statement can never
  be changed or deleted. A draft can be deleted; its rides become unsettled again.
- Bank accounts are stored as typed (`partners.bank_account`, `drivers.bank_account`), shown only to
  people with `payouts.read`, and never copied into the audit log.

## Permissions

| Permission | ADMIN, SUPER_ADMIN | DISPATCHER, DEVELOPER |
|---|---|---|
| `partners.read` / `partners.write` | ✓ | — |
| `payouts.read` / `payouts.write` | ✓ | — |

Setting a driver's partner, commission %, settlement period or bank account needs `payouts.write`
(not just `drivers.write`). Recording trip steps needs `bookings.write`.

## Screens (dashboard)

- **Partners**: list, add/edit (contact, CVR, bank account, commission %, settlement period), detail with
  its drivers and cars, rides and earnings per period, statements.
- **Drivers → a driver**: pay terms, rides and earnings per period, statements (contract drivers).
  The driver form has a "Pay terms" section for admins. The vehicle form has "Owned by".
- **Payouts**: settled weekly / every 2 weeks / monthly, period presets (this week, last week, last 2
  weeks, this month, last month, or dates), what each payee earned, "Create statements", statements
  list with "Mark paid".
- **Booking → Trip progress**: the trip steps above.

## API

`GET/POST /partners`, `GET/PATCH /partners/:id`, `POST /bookings/:id/status`,
`GET /payouts/preview`, `POST/GET /payouts/statements`, `GET /payouts/statements/:id`,
`POST /payouts/statements/:id/paid`, `DELETE /payouts/statements/:id`,
`GET /payouts/drivers/:id/earnings`, `GET /payouts/partners/:id/earnings`.
Filters `partnerId` on `GET /drivers` and `GET /vehicles`.

Database: migration `20261229090000_partners_payouts`.
Tests: `payout-rules.spec.ts` (split, payee, Copenhagen periods incl. clock changes),
`booking-rules.spec.ts` (trip steps), `permissions.spec.ts`, dashboard `periods.test.ts`,
`e2e/tests/payouts.spec.ts`.

## Later

- Shifts (log-in and on-duty hours per driver) come with the PWA driver app.
- A partner portal (partners see their own drivers, rides and statements) and statement PDFs.
- Deductions (fuel, fines, cancellation fees) once the policies are decided (D-07).
