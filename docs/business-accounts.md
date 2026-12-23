# Business accounts (hotels, companies, agencies)

Management decision of 21 December 2026. Status: **plan agreed, building in slices**.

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

## Build order

| Slice | Content | Depends on |
|---|---|---|
| 1 | Class changes: Business / First Class, Group Coach and Luxury Bus quote only, "Get a quote" on the home page | — |
| 2 | Company accounts + staff booking on account (several vehicles per order) + requests linked | 1 |
| 3 | Monthly invoices: drafts, PDF, email, paid / overdue | 2, invoice details below |
| 4 | Portal login: company users, invites, password reset | 2 |
| 5 | Portal: book on account, rides, invoices, requests, users | 3, 4 |

Each slice: database migration, API with permissions and tests, dashboard or website screens in all
languages, end-to-end tests, then merge.

## Open questions (needed before slice 3 at the latest)

1. **Invoice details**: legal company name, CVR, address, bank account / IBAN for transfers
   (same as the legal pages).
2. **VAT on invoices**: passenger transport is normally exempt; buses outside scheduled routes are
   not (legal draft, question 2). The accountant confirms per class.
3. **Default payment terms** (e.g. 14 or 30 days) and the first invoice number.
4. **Cancelled rides** on an invoice: fee or not (D-07).
5. **Can the discount apply to every class**, or not to quote-only classes?
6. **Portal users**: may a normal company user see prices and invoices, or only the company admin?
