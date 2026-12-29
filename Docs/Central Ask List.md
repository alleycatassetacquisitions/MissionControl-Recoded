# Central Server ask-list (Mission Control)

Revised after Central’s Oct 2026 ship (`GET /events`, `GET /game-state`, JSON `POST /players`, `PATCH /players`, teams, scoring / delayed-scores, **event affiliations**).

## Already covered — no action needed

- JSON `POST /players` + `PlayerResponse` body (incl. `pdn_code`, `email`, `team_*`, `active`, `affiliations[]`)
- `GET /events`
- Active event via `GET /game-state`
- `PATCH /players/{id}` (name / email / team_id / active / affiliations map)
- Teams under `/teams` (active-event scoped; not `/events/{id}/teams`)
- Soft inactive via `active` (no hard DELETE required)
- Scoring + delayed-scores as `PUT /scoring` and `PUT /delayed-scores` (active-event scoped)
- **Affiliation management JSON API** (ADR 0006 / 0008) — `GET/POST /affiliation-categories`, rename, list/create affiliations under a category; player assignment via `PATCH /players/{id}` `affiliations` object. Categories and choices are **per active event**.

## When you’re ready

0. **Link NFC bands to players** — see [the ticket](Server%20Ticket%20-%20Link%20Bands%20to%20Players.md). Most wanted.
1. ~~**Hours of operation** API~~ — no longer needed. MCS stores per-day hours in its own event-details store (`/opt/mcs/event_details.db`) and merges them into its event responses. If Central adds a schedule later, MCS can switch to it without callers changing.
2. **Special-event trigger** API — if operators should fire named gameplay specials from Game Master.
3. **Confirm/fix auth on `PUT /scoring` (and likely `/delayed-scores`)** — these currently appear to accept unauthenticated calls on Central; Mission Control expects Bearer (or equivalent) on gameplay toggles.

## Not requesting

- Hard `DELETE /players`
- Form-urlencoded player create
- Separate `GET /events/active` (we use `game-state`)
- Restored fixed `mode` enum (we use teams)
- Server-global affiliations above events (per-event is correct)
