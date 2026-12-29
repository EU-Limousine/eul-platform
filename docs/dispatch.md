# Automatic dispatch

How a booked ride finds its driver (CLAUDE.md §4.2). Rules and database steps are in `packages/db/src/dispatch.ts`,
shared by the worker (rounds, expiries) and the API (accept, decline). Tests: `apps/api/src/dispatch/dispatch-rules.spec.ts`
and `e2e/tests/dispatch.spec.ts`.

**Switched off by default.** Until `autoDispatch` is on (`PUT /dispatch/settings`; dashboard switch in phase 5),
nothing is offered automatically and dispatchers assign by hand, as before.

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
