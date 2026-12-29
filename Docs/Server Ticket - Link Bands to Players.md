# Server ticket: link NFC bands to players

**For:** the Central server team (alleycat-rs)
**From:** Mission Control
**Blocks:** recognising a player by their band when the band itself is blank, old, lost or replaced

## Summary

Players register at a desk and carry their identity on an NFC band. Please store bands on the server and link them to players, with three new routes and two optional fields on `POST /players`.

## Why

The desk already writes a player's four-digit code and an event tag to the band, and puts the player on their PDN. The server knows nothing about bands, so:

- The code on the band is the only link. A blank or damaged band cannot be traced to its player.
- A lost band cannot be turned off. Whoever has it can load that player onto a PDN.
- Nothing stops two bands from holding the same player.
- If the reply to `POST /players` is lost, a retry can fail as a duplicate name or create a second player.

## Terms

| Term | Format |
| --- | --- |
| `band_id` | The band's own ID, upper-case hex, 8, 14 or 20 characters. Example `04A1B2C3` |
| `code` | The player's `pdn_code`, four digits as text. Keep leading zeros |
| `event_tag` | The first 6 bytes of the event's UUID, 12 lower-case hex characters. Event `0123abcd-4567-…` is `0123abcd4567` |

Paths and field names below are proposals. Change them if they don't fit, and tell us. JSON is fine for all of them.

## 1. Look up a band

`GET /bands/{band_id}`

```json
{ "band_id": "04A1B2C3", "active": true, "player": { …PlayerResponse… } }
```

- `player` is `null` when the band is known but not linked in the active event.
- A deactivated band returns `200` with `"active": false`, not `404`.
- `404` means only that the band has never been seen. Mission Control treats it as a new band, so please don't use it for any other failure.

## 2. Link a band to an existing player

`POST /bands/{band_id}/link` with `{ "player_id": "…" }`

In one transaction:

1. Remove the band's link to any other player.
2. Deactivate the player's other active band, if there is one.
3. Create the band if it is new, link it and make it active.
4. Log what changed.

It returns the same body as route 1. Sending the same link again succeeds and changes nothing. An unknown player is `404`.

Two rules the database should enforce: a band has at most one player, and a player has at most one active band.

## 3. Create a player and link their band together

`POST /players`, as today, plus two optional fields:

| Field | Meaning |
| --- | --- |
| `band_id` | Link this band to the new player, by the rules in route 2, in the same transaction. If the link fails, no player is created |
| `request_id` | A UUID that Mission Control makes once per form and sends again on every retry. A repeat returns the first result and creates nothing |

Requests without these fields work as they do now. `request_id` is useful by itself, so it can ship first.

## 4. Find the player on an older band

`GET /players/by-band-code?event_tag=0123abcd4567&code=0042`

Returns that event's player with that code, or `404`. It must also search past events. The desk shows the result and asks, "Is this the right player?" It also covers bands written before this ticket, which have a code but no link.

## 5. Codes across events

- **A new player must not get a code used at a past event.** Otherwise an old band could name the wrong person. The firmware team's design suggests adding past codes to `reserved_pdn_codes`, which allocation already skips.
- **A returning player keeps their code.** When route 2 gets a player from a past event, find or create their record in the active event with the same code, in the same transaction, and return that record.

## Please keep as it is

`GET /device/players/by-pin/{code}` is now used at the desk. Mission Control passes its protobuf body to the PDN unchanged.

- The body must stay at or under **1024 bytes**. A larger one cannot be sent to a PDN.
- A code with no player must stay a `404`.

## Done when

- [ ] A new band returns `404`. After linking, it returns its player
- [ ] Linking a second band to a player deactivates the first
- [ ] Linking a band to a second player removes it from the first
- [ ] The same link sent twice gives the same result
- [ ] Two links sent at the same moment never leave a band with two players, or a player with two active bands
- [ ] `POST /players` sent twice with one `request_id` creates one player
- [ ] `POST /players` whose link fails creates no player
- [ ] A past event's band is found by event tag and code
- [ ] A new player never gets a past event's code
- [ ] A returning player has the same code in the active event

## Questions for you

1. Should deactivating a player also deactivate their band? We suggest yes.
2. Does `by-pin` return deactivated players today? The desk should not load one onto a PDN.
3. What authentication should these routes use? They change who a band belongs to, so they should not be open.
4. Which parts can ship first? The most useful order for us is `request_id`, then routes 1 to 3, then 4 and 5.

## What Mission Control will do

Once the routes are on a test server, we will add them to Master Control Server and the Registration desk. No firmware change is needed.
