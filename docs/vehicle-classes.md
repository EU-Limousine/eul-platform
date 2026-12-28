# Vehicle classes

Management decision of 21 December 2026. Codes never change: photos (`fleet-<code>.jpg`), prices and
the website's class groups depend on them. Seats, luggage and models are still unconfirmed demo data
(decision D-09).

| Order | Code | Name | Shown as | Seats · luggage | Online price | Photo |
|---|---|---|---|---|---|---|
| 0 | `BUSINESS` | Business / First Class | Mercedes E- or S-Class or similar | 3 · 3 bags | Yes | fleet-business.jpg |
| 1 | `ELECTRIC` | Electric Class | Mercedes EQE or similar | 3 · 3 bags | Yes | fleet-electric.jpg |
| 2 | `PREMIUM_MINIVAN` | Business Van | Mercedes V-Class or similar | 7 · 6 large + 5 small | Yes | fleet-premium-minivan.jpg |
| 3 | `PREMIUM_ELECTRIC_VAN` | Electric Van | Mercedes EQV or similar | 7 · 6 large + 5 small | Yes | fleet-premium-electric-van.jpg |
| 4 | `GROUP_SPRINTER` | Group Coach | Mercedes Sprinter or similar | 16 · small bags | No: "Get a quote" | fleet-group-sprinter.jpg |
| 5 | `LUXURY_BUS` | Luxury Bus | Mercedes coach or similar | 50 · large luggage | No: "Get a quote" | fleet-luxury-bus.jpg |

`FIRST` (First Class) is switched off: it joined Business. The row stays in the database because old
bookings and quotes point to it; its cars moved to `BUSINESS`.

## Quote only

`quote_only = true` on a class means: the booking flow leaves it out, the website shows **Get a quote**
instead of **Book**, and no "from" price is shown. The team prices these rides on request (and, for
business clients, books them from the dashboard).

## How the change reaches the database

- New databases: `packages/db/prisma/seed.ts`.
- Existing databases: migration `20261221090000_fleet_classes_v2`. It renames `GROUP_SHUTTLE` →
  `GROUP_SPRINTER` and `LUXURY_COACH` → `LUXURY_BUS` (folding in a duplicate if a seed already created
  the new code), moves First Class cars to Business, switches First Class off, and sets the names,
  order and quote-only flag.

## Why these names

The first names followed Blacklane and SIXT ride (Business Class, Electric Class, Business Van). On
21 December 2026 management merged Business and First, and chose Group Coach and Luxury Bus for the
group classes.

- [Blacklane: vehicle classes](https://help.blacklane.com/en/articles/2686914-what-vehicles-does-blacklane-use)
- [SIXT ride: Business, First, Business XL](https://sixt.co.uk/ride/chauffeur-service)
