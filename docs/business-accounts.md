# Business accounts (hotels, companies, agencies)

Management decision of 21 December 2026. Status: **slices 1, 2, 4, 5a and 5b built** (class changes; accounts, bookings on account, requests; portal sign-in; portal booking, rides, quote requests and users). Slice 3 (invoices) and 5c (invoices in the portal) to do.

## What it does

A hotel calls: "1 Business / First Class to the airport at 08:00, and 2 Group Coaches for our
conference guests at 18:00." EU Limousine books all three on the hotel's account. At the end of the
month the hotel gets one invoice with every ride. The hotel can also book itself in its own portal,
see its rides and download its invoices, and every request it sends shows up on its account in the
dashboard.

| Decision | Choice |
|---|---|
| Who books | The company itself in its **portal**, from the start. Our team can also book for them in the dashboard. |
| How they pay | **Per company**: monthly invoice (bank transfer) or card for each booking like a normal customer. |
| Prices | Website price minus a **discount % set per company**. Quote-only classes (Group Coach, Luxury Bus): price set by our team per ride. |

## The pieces

### 1. Company account (dashboard → Companies)
- Name, CVR, billing address, billing email, contact person, phone.
- Payment: **Invoice** (payment terms in days, e.g. 14) or **Card**.
- Discount % (0–100, two decimals).
- Notes for the team; active / inactive.
- Tabs: Rides · Invoices · Requests · Portal users.

### 2. Bookings on account
- A booking can belong to a company. It keeps the normal booking reference, status, dispatch and
  driver flow: nothing changes for dispatchers and drivers.
- **Order**: several vehicles booked together ("1 Business + 2 Group Coach") share one order
  reference, so the hotel sees them as one request. Each vehicle is its own booking for dispatch.
- Extra fields: guest name and phone (exists), cost centre / PO number (optional), booked by.
- Price: the API calculates the website price, applies the company discount and stores the result
  as today (price snapshot). Quote-only classes: the team enters the price.
- Invoice companies: no card payment, the booking is confirmed straight away as "on account".
  Card companies: the normal payment page.

### 3. Monthly invoices (dashboard → Invoices)
- "Create invoices for November": one draft per invoice company with every completed on-account
  ride of that month that is not yet invoiced (and cancelled rides with a fee, once D-07 decides).
- The team checks the draft, then **Send**: PDF to the billing email, status Sent.
- **Mark paid** when the money arrives; **Overdue** shown automatically after the due date.
- Invoice number: running number per year (`2027-0001`), never reused. A sent invoice is never
  changed; mistakes are fixed with a credit note.
- One currency per invoice (the company's currency).

### 4. Requests (enquiries)
- Messages from the portal, and website enquiries whose email matches a company user, are linked
  to the company and shown on its account and in the existing Enquiries inbox (filter: company).
- Quote-only rides requested in the portal arrive here; the team prices them and turns them into
  bookings with one click.

### 5. Portal (website → /portal, all 7 languages)
- Login with email and password; company admins invite colleagues (invite link sets the password).
  Separate from staff logins (Decision Log November §3).
- **Book**: the normal booking steps with the company's discount; invoice companies skip card
  payment. Several vehicles in one order. Quote-only classes → "Request a quote".
- **Rides**: upcoming and past, status, chauffeur details once assigned. Admins see all company
  rides, users their own.
- **Invoices**: list and PDF download.
- **Requests**: send a message, see earlier ones.
- **Users** (company admin only): invite, remove.

## Built in slice 2 (22 December 2026)

- **Dashboard → Business clients**: list, add/edit (admins: `companies.write`), account page with terms,
  contact, rides and requests. Dispatchers can see accounts and book on them (`companies.read` +
  `bookings.write`) but not change discounts or payment terms. Every terms change is in the audit log.
- **Book rides** on an account: one booker, up to 10 vehicles, each with its own route, time and
  passengers. One transaction: all vehicles are booked, or none. Shared order number `ORD-XXXXXX`;
  each vehicle gets its own `EUL-` reference and goes through dispatch like any booking.
- **Prices** (calculated in the API only): website price minus the company discount, or the price
  typed by the team (required for Group Coach and Luxury Bus, which have no online price; the discount
  is not applied to a typed price). The calculated price, discount and source are kept in the booking's
  price snapshot.
- Bookings made by the team are **always on account** (no card payment), also for "card" clients:
  they go on the monthly invoice in slice 3. "Card" only matters for the portal (slice 5).
- The booker gets one email listing every ride (English for now, like the other emails).
- **Requests**: a website message is linked to the client automatically when the sender's email books
  for that client or is its billing email (exact email only, never guessed from the domain). Staff can
  link or unlink a message in the Enquiries dialog.
- Bookings list and detail show the client, order, cost centre, who booked, and "On account".
  Search finds an order number or a client name.

API: `GET/POST /companies`, `GET/PATCH /companies/:id`, `POST /companies/:id/orders`,
`PATCH /enquiries/:id/company`, filters `companyId` / `orderReference` on `GET /bookings` and
`companyId` on `GET /enquiries`. Database: migration `20261222090000_business_accounts`.

## Built in slice 4 (28 December 2026)

- **Dashboard → business client → Portal users**: everyone who books for the client, with status
  (Not invited, Invited, Active, No access). Admins (`companies.write`) invite (company admin or booker,
  email language), send the invite again, switch role, or remove access (signs the person out at once;
  their rides stay on the account). Re-inviting someone whose access was removed makes them choose a
  new password.
- **Emails**: invite (link valid 7 days) and password reset (1 hour). The link's token is in the
  `#fragment`, so it never reaches a server log; only its SHA-256 is stored, and it works once.
  New links make older ones stop working. English for now, like the other emails.
- **Website → /portal** (7 languages, not in search results): sign in, forgot password (same answer
  for every email), choose password from the link, and a first portal page (who is signed in, for which
  company, payment and discount). Footer link "Business login". Booking, rides, invoices and users
  come in slice 5.
- **Security**: separate from staff logins — token audience `portal` (staff tokens are refused and
  vice versa), cookie `eul_prt` on `/portal/auth` (HttpOnly, Secure, SameSite=Lax), own session table
  with the same rotation and reuse detection, argon2 passwords (12+ characters, not the email),
  rate limits, timing-safe login, CSRF origin check also on `/portal/auth`. GDPR erase removes the
  password and every portal session and link.

API: `/portal/auth/{login,refresh,logout,me,link,set-password,forgot-password}`,
`/companies/:id/portal-users` (GET, POST, `/:customerId/resend`, PATCH `/:customerId`).
Migration `20261228090000_portal_login`. Tests: `portal-rules.spec.ts`, templates, CSRF,
`e2e/tests/portal-login.spec.ts`.

## Built in slice 5a (29 December 2026)

Decisions of 28 December 2026: company admins see all company rides and prices, bookers see prices
and only their own rides; **every portal booking is on account** (monthly invoice), also for "card"
clients; quote-only classes become a quote request (slice 5b).

- **Portal menu**: Overview · Book rides · Your rides · Sign out, with the company name.
- **Book rides**: up to 10 vehicles in one order, each with its own route, date and time (Copenhagen),
  passengers, class, guest, flight and note for the chauffeur. "Add a vehicle for the same trip" copies
  the trip. Prices per class come from the API with the company discount (the website price shown
  struck through); classes too small for the group or priced on request can't be chosen. Optional cost
  centre / PO number. One click books everything on account (all or nothing), then shows the order
  number, each ride's reference and the total. The booker gets the same email as for staff orders.
- **Your rides**: upcoming and past, 20 per page: time, route, class, guest, flight, chauffeur once
  assigned, price and a simple status (Booked, Chauffeur assigned, on the way, arrived, Completed,
  Cancelled). Company admins also see who booked and the cost centre.
- **Overview**: the next 5 rides, the account's terms (on account, discount) and how to reach us.
- **Rules in the API** (never in the website): the signed-in person must still have access and belong
  to the company; the company must be active; prices are calculated again on booking; quote-only
  classes and typed prices are refused from the portal; rides are filtered by company, and by booker
  for bookers. Audit and status history show "booked in the portal" and the portal user.

API: `POST /portal/prices`, `POST /portal/orders`, `GET /portal/rides?when=upcoming|past`
(portal token only). No database change. Tests: `ride-scope.spec.ts`,
`e2e/tests/portal-booking.spec.ts`.

## Built in slice 5b (29 December 2026)

- **Quote requests**: in Book rides, Group Coach and Luxury Bus show "Request a quote" (when the group
  fits). It sends that vehicle's trip — class, route, Copenhagen date and time, passengers, guest and
  note — to **Enquiries**, linked to the client's account (topic "Quote request from the business
  portal"), and emails the team like a website enquiry. The team prices it and books it with
  Business clients → the client → Book rides, then replies to the requester. Nothing is booked
  automatically.
- **Users** (menu item for company admins only): everyone who books for the company, with role, status
  and number of rides. Invite a colleague (name, email, booker or company admin, email language),
  send the invite again, change the role, remove access (signs them out at once; rides stay) or give
  access again. Admins can't change themselves. The invite email names the colleague who sent it.
- **Rules in the API**: the caller's current role is read from the database on every request (a role
  change or removal works at once, not after the token expires); bookers get 403; everything is in the
  audit log as `portal:<person>`. Same checks as staff invites (one business account per email).

API: `GET/POST /portal/users`, `POST /portal/users/:id/resend`, `PATCH /portal/users/:id`,
`POST /portal/quote-requests`. No database change. Tests: `quote-request-text.spec.ts`,
`e2e/tests/portal-team.spec.ts`.

## Build order

| Slice | Content | Depends on |
|---|---|---|
| 1 ✅ | Class changes: Business / First Class, Group Coach and Luxury Bus quote only, "Get a quote" on the home page | — |
| 2 ✅ | Company accounts + staff booking on account (several vehicles per order) + requests linked | 1 |
| 3 | Monthly invoices: drafts, PDF, email, paid / overdue | 2, invoice details below |
| 4 ✅ | Portal login: company users, invites, password reset | 2 |
| 5a ✅ | Portal: book on account (several vehicles), rides | 2, 4 |
| 5b ✅ | Portal: quote requests for Group Coach / Luxury Bus, users page for company admins | 5a |
| 5c | Portal: invoices list and PDF | 3 |

Each slice: database migration, API with permissions and tests, dashboard or website screens in all
languages, end-to-end tests, then merge.

## Open questions (needed before slice 3 at the latest)

1. **Invoice details**: legal company name, CVR, address, bank account / IBAN for transfers
   (same as the legal pages).
2. **VAT on invoices**: passenger transport is normally exempt; buses outside scheduled routes are
   not (legal draft, question 2). The accountant confirms per class.
3. **Default payment terms** (e.g. 14 or 30 days) and the first invoice number.
4. **Cancelled rides** on an invoice: fee or not (D-07).
5. ~~Can the discount apply to every class?~~ Built as: discount on online prices only; Group Coach and
   Luxury Bus are priced per ride by the team. Say if this should change.
6. ~~**Portal users**: may a normal company user see prices and invoices?~~ Decided 28 December:
   bookers see prices and their own rides; company admins see everything (invoices too, slice 5c).
7. **Currency per client**: the demo prices are in EUR only. A client in DKK can only be booked once
   DKK prices exist (Pricing screen), or with typed prices.
