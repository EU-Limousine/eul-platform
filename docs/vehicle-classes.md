# Vehicle classes

Class names follow the names customers already know from the big chauffeur platforms, so a traveller
who has booked Blacklane or SIXT ride recognises them at once. Checked 17 December 2026.

| Code (never changes) | Name | Shown as | Seats · luggage | Photo |
|---|---|---|---|---|
| `BUSINESS` | Business Class | Mercedes E-Class or similar | 3 · 3 bags | fleet-business.jpg |
| `FIRST` | First Class | Mercedes S-Class or similar | 2 · 2 bags | fleet-first.jpg |
| `ELECTRIC` | Electric Class | Mercedes EQE or similar | 3 · 3 bags | fleet-electric.jpg |
| `PREMIUM_MINIVAN` | Business Van | Mercedes V-Class or similar | 7 · 6 large + 5 small | fleet-premium-minivan.jpg |
| `PREMIUM_ELECTRIC_VAN` | Electric Van | Mercedes EQV or similar | 7 · 6 large + 5 small | fleet-premium-electric-van.jpg |
| `GROUP_SPRINTER` | Minibus | Mercedes Sprinter or similar | 16 · small bags | fleet-group-shuttle.jpg |
| `LUXURY_BUS` | Luxury Bus | Mercedes bus or similar | 50 · large luggage | fleet-luxury-coach.jpg |

Seats, luggage and models are still unconfirmed demo data (decision D-09). The order above is the
order on the website and in the booking flow.

## Why these names

- **Business Class / First Class**: the standard ladder at Blacklane (E-Class = Business, S-Class =
  First) and SIXT ride (Business, First).
- **Electric Class**: Blacklane's name for its electric class; SIXT ride lists the Mercedes EQE in
  its electric business class (Business Green).
- **Business Van**: Blacklane's "Business Van/SUV" (Mercedes V-Class or similar); SIXT ride calls the
  same car "Business XL". Replaces "Premium Minivan".
- **Electric Van**: the electric twin of the Business Van (Mercedes EQV; SIXT ride: Business Green XL).
  Replaces "Premium Electric Van".
- **Minibus**: what Copenhagen transfer sites call a 12–16 seat Mercedes Sprinter (Transfeero:
  "Minibus (16 Pax)"; Blacklane: "Sprinter Class"). Replaces "Group Sprinter".
- **Luxury Bus**: unchanged; the big platforms do not sell coaches.

## How the rename reaches the database

- New databases: `packages/db/prisma/seed.ts`.
- Existing databases (local, staging): migration `20261217090000_vehicle_class_names`. It only renames
  classes that are still unconfirmed (`is_confirmed = false`), so a class confirmed and edited in the
  dashboard is left alone.

## Sources

- [Blacklane: vehicle classes](https://help.blacklane.com/en/articles/2686914-what-vehicles-does-blacklane-use)
- [Blacklane: Business Van/SUV, Electric Class, Sprinter Class](https://blacklane.com/de/travel-agencies/)
- [SIXT ride: Business, First, Business XL](https://sixt.co.uk/ride/chauffeur-service)
- [SIXT ride: Business Green (EQE), Business Green XL (EQV)](https://www.sixt.com/ride/?form=login)
- [Transfeero Copenhagen: Van First Class, Minibus (12/16 Pax)](https://www.transfeero.com/en/city/copenhagen/)
