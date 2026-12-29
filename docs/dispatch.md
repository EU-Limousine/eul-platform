# Automatic dispatch

How a booked ride finds its driver (CLAUDE.md §4.2). Rules and database steps are in `packages/db/src/dispatch.ts`,
shared by the worker (rounds, expiries) and the API (accept, decline). Tests: `apps/api/src/dispatch/dispatch-rules.spec.ts`
and `e2e/tests/dispatch.spec.ts`.

**Switched off by default.** Until `autoDispatch` is on (dashboard → **Dispatch**, admins only),
nothing is offered automatically and dispatchers assign by hand, as before. With it off, a dispatcher can still press
**Start dispatch** on one booking to offer just that ride.

## Flow

1. A booking is saved (website payment or business order) as `NEW`. The API adds an `open` job for the moment the
   dispatch window opens (`leadTimeMinutes` before pickup). The worker's minute **sweep** also opens every `NEW`
   ride whose window is open, so nothing is lost if Redis loses a job or a setting changes.
2. **Eligible drivers**: active, on duty, a vehicle of the booked class that fits the passengers, and no other
   unfinished ride within `busyWindowMinutes` of this pickup. Spare drivers of that day (Dispatch → Spares) count
   even when off duty: being spare is the agreement to be asked.
3. **Rounds**, never asking anyone twice:
   - Regular: `BROADCAST` = every eligible non-spare driver at once; `SEQUENTIAL` = one at a time,
     fewest rides that day first.
   - Spare: the day's spare drivers in their order, `spareChunkSize` at a time.
   - Nobody left: `NEEDS_ATTENTION`. A dispatcher assigns by hand.
4. Each offer is one `booking_driver_notifications` row, a push ("New ride available", no passenger details) and
   an expiry job whose **job id is the offer id**. Answer time: `offerTimeoutSeconds`, or `sameDayOfferTimeoutSeconds`
   for same-day rides, never past the pickup.
5. **Accept** runs the one locked assignment (`AssignmentService.assignLocked`, `SELECT … FOR UPDATE`), shared with
   manual assignment: the first acceptance wins, the other offers close, their expiry jobs are removed, the customer
   gets the confirmation email. Anyone later gets `409` "This ride is no longer available."
6. **Decline** or **expiry**: when no offer is still open, the next round goes out.
7. **Same-day** rides not accepted after `sameDayEscalationMinutes` become `NEEDS_ATTENTION` while their offers keep
   running (a driver can still accept).
8. Every step is in the audit log: `dispatch.status`, `dispatch.offers.sent`, `dispatch.offer.accepted|declined|expired`,
   `booking.assign`, `dispatch.settings.update`.

## Driver app endpoints

`GET /driver/offers` (with `serverTime` for the countdown), `GET /driver/offers/:id` (marks it viewed),
`POST /driver/offers/:id/accept`, `POST /driver/offers/:id/decline`, `GET /driver/rides?scope=upcoming|past`,
`POST /driver/rides/:bookingId/status` (next step only). Before accepting, a driver sees time, addresses, class and
passenger count; name, phone, flight and notes only once the ride is theirs. Another driver's offer or ride is a 404.

## Settings (`dispatch_settings`, one row)

| Setting | Default | Meaning |
|---|---|---|
| `autoDispatch` | off | Automatic offers on/off |
| `regularStrategy` | BROADCAST | All at once or one at a time (D-03) |
| `offerTimeoutSeconds` | 600 | Answer time, rides booked ahead (D-03) |
| `sameDayOfferTimeoutSeconds` | 180 | Answer time, same-day rides |
| `leadTimeMinutes` | 1440 | Dispatch starts this long before pickup (D-04) |
| `sameDayThresholdHours` | 4 | Booked this close to pickup = same-day |
| `sameDayEscalationMinutes` | 10 | Same-day ride not taken after this: needs attention |
| `spareChunkSize` | 3 | Spare drivers asked at a time |
| `busyWindowMinutes` | 120 | Another ride this close = busy |

Management still has to confirm D-03/D-04; the values are settings, not code.

## Dashboard (phase 5)

- **Dispatch** page: the on/off switch, the settings above (admins edit, others read), who is on duty now.
- **Booking → Offers to drivers**: every offer with round, time sent, answer (Sent, Seen, Accepted, Declined,
  No answer, Closed) and when; how many drivers are suitable now and how many the next round asks.
  Buttons: **Start dispatch** (a `NEW` ride, now, whatever the settings) and **Ask the next drivers**
  (offers out or needs attention, once nobody is still deciding). `POST /dispatch/bookings/:id/start`;
  409 when drivers are still deciding or nobody suitable is left.
- **Needs attention**: the bell shows the count (refreshes every 30 s). When it goes up, a desktop alert
  ("1 ride needs attention") if the dispatcher turned desktop alerts on in the bell menu, and a screen-reader
  announcement. Works while the dashboard is open in a tab; Web Push for closed dashboards is a later step.
