/// <reference path="../mc-panel/globals.d.ts" />
/**
 * Game Master panel — event management + gameplay controls via MCS → Central.
 *
 * Game Master owns event create / edit / set-active (Phase 1c).  Registration
 * is read-only for the active event (roster-gating only).
 *
 * Websocket:
 *  - game_master/get_events           (Phase 1c — moved from registration)
 *  - game_master/get_game_state
 *  - game_master/set_scoring, set_delayed_scores
 *  - game_master/get_affiliation_catalog
 *  - game_master/get_event_details    (MCS details; starts_on = "Start from" preview)
 *
 * HA services:
 *  - game_master.create_event / update_event / set_active_event
 *  - game_master.create_affiliation_category / rename_affiliation_category
 *  - game_master.create_affiliation / rename_affiliation
 *  - game_master.set_default_affiliation
 */

import { AffCatalog, AffCategory, emptyCatalog } from "../shared/affiliations";

type GmEvent = {
  id?: string;
  name?: string;
  venue_name?: string | null;
  created_at?: string;
};

/** alleycat.mcs.v1.EventDetails as JSON (MCS-owned). */
type GmScheduleDay = { date: string; opens_at: string; closes_at: string };
type GmDetails = {
  starts_on?: string;
  day_count?: number;
  schedule?: GmScheduleDay[];
  timezone?: string;
  notes?: string;
  app_settings?: Record<string, string>;
  copied_from_event_id?: string;
};

/** Form state: one row per event day, so closed days keep their slot. */
type DayDraft = { open: boolean; opens_at: string; closes_at: string };
type DetailsDraft = {
  starts_on: string;
  days: DayDraft[];
  timezone: string;
  notes: string;
  settings: { key: string; value: string }[];
  copied_from_event_id: string;
};

const DEFAULT_OPENS = "10:00";
const DEFAULT_CLOSES = "22:00";
const MAX_EVENT_DAYS = 14;

function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

function emptyDraft(timezone: string): DetailsDraft {
  return {
    starts_on: "",
    days: [{ open: true, opens_at: DEFAULT_OPENS, closes_at: DEFAULT_CLOSES }],
    timezone,
    notes: "",
    settings: [],
    copied_from_event_id: "",
  };
}

function draftFromDetails(d: GmDetails | null | undefined, timezone: string): DetailsDraft {
  if (!d) return emptyDraft(timezone);
  const start = d.starts_on || d.schedule?.[0]?.date || "";
  const count = Math.max(1, Math.min(MAX_EVENT_DAYS, d.day_count || d.schedule?.length || 1));
  const byDate = new Map((d.schedule || []).map((s) => [s.date, s]));
  const days: DayDraft[] = [];
  for (let i = 0; i < count; i++) {
    const hit = start ? byDate.get(addDays(start, i)) : d.schedule?.[i];
    days.push(
      hit
        ? { open: true, opens_at: hit.opens_at, closes_at: hit.closes_at }
        : { open: false, opens_at: DEFAULT_OPENS, closes_at: DEFAULT_CLOSES }
    );
  }
  return {
    starts_on: start,
    days,
    timezone: d.timezone || timezone,
    notes: d.notes || "",
    settings: Object.entries(d.app_settings || {}).map(([key, value]) => ({ key, value })),
    copied_from_event_id: d.copied_from_event_id || "",
  };
}

function scheduleFromDraft(draft: DetailsDraft): GmScheduleDay[] {
  if (!draft.starts_on) return [];
  return draft.days
    .map((day, i) => ({ day, date: addDays(draft.starts_on, i) }))
    .filter(({ day }) => day.open)
    .map(({ day, date }) => ({ date, opens_at: day.opens_at, closes_at: day.closes_at }));
}

function settingsFromDraft(draft: DetailsDraft): Record<string, string> {
  const out: Record<string, string> = {};
  for (const { key, value } of draft.settings) {
    if (key.trim()) out[key.trim()] = value;
  }
  return out;
}

function detailsFromDraft(draft: DetailsDraft): GmDetails {
  const out: GmDetails = {
    schedule: scheduleFromDraft(draft),
    day_count: draft.days.length,
    timezone: draft.timezone.trim(),
    notes: draft.notes,
    app_settings: settingsFromDraft(draft),
  };
  if (draft.starts_on) out.starts_on = draft.starts_on;
  if (draft.copied_from_event_id) out.copied_from_event_id = draft.copied_from_event_id;
  return out;
}

type GmScoring = {
  enabled?: boolean;
  started_at?: string | null;
};

type GmState = {
  active_event?: GmEvent | null;
  scoring?: GmScoring | null;
  accepting_delayed_scores?: boolean | null;
  server_time_utc?: string;
};

class GameMasterPanel extends window.McPanel.Base {
  static get properties() {
    return {
      ...super.properties,
      _state: { state: true },
      _busy: { state: true },
      // Events strip
      _events: { state: true },
      _eventsReady: { state: true },
      _eventsDetail: { state: true },
      _evMode: { state: true },
      _evCreateName: { state: true },
      _evCreateVenue: { state: true },
      _evCreateSetActive: { state: true },
      _evCreateFrom: { state: true },
      _evCreateDetails: { state: true },
      _evEditDetails: { state: true },
      _defaultTz: { state: true },
      _evEditId: { state: true },
      _evEditName: { state: true },
      _evEditVenue: { state: true },
      _evSetActiveId: { state: true },
      // Affiliation catalog
      _catalog: { state: true },
      _catCreateName: { state: true },
      _choiceDrafts: { state: true },
      _renameCatId: { state: true },
      _renameCatName: { state: true },
      _renameChoiceKey: { state: true },
      _renameChoiceName: { state: true },
    };
  }

  declare _state: GmState | null;
  declare _busy: boolean;
  // Events strip
  declare _events: GmEvent[];
  declare _eventsReady: boolean;
  declare _eventsDetail: string;
  declare _evMode: "create" | "edit" | "set";
  declare _evCreateName: string;
  declare _evCreateVenue: string;
  declare _evCreateSetActive: boolean;
  declare _evCreateFrom: string;
  declare _evCreateDetails: DetailsDraft;
  declare _evEditDetails: DetailsDraft | null;
  _evEditSettingKeys: string[] = [];
  declare _defaultTz: string;
  declare _evEditId: string;
  declare _evEditName: string;
  declare _evEditVenue: string;
  declare _evSetActiveId: string;
  // Affiliation catalog
  declare _catalog: AffCatalog;
  declare _catCreateName: string;
  declare _choiceDrafts: Record<string, string>;
  declare _renameCatId: string;
  declare _renameCatName: string;
  declare _renameChoiceKey: string;
  declare _renameChoiceName: string;

  constructor() {
    super();
    this._state = null;
    this._busy = false;
    this._events = [];
    this._eventsReady = false;
    this._eventsDetail = "";
    this._evMode = "create";
    this._evCreateName = "";
    this._evCreateVenue = "";
    this._evCreateSetActive = true;
    this._evCreateFrom = "";
    this._defaultTz = "";
    this._evCreateDetails = emptyDraft("");
    this._evEditDetails = null;
    this._evEditId = "";
    this._evEditName = "";
    this._evEditVenue = "";
    this._evSetActiveId = "";
    this._catalog = emptyCatalog();
    this._catCreateName = "";
    this._choiceDrafts = {};
    this._renameCatId = "";
    this._renameCatName = "";
    this._renameChoiceKey = "";
    this._renameChoiceName = "";
  }

  static get styles() {
    const base = super.styles;
    const baseArr = Array.isArray(base) ? base : base ? [base] : [];
    return [
      ...baseArr,
      window.McPanel.css`
        :host {
          min-height: 100vh;
        }
        .wrap {
          max-width: 720px;
          margin: 0 auto;
          padding: 0 20px 40px;
        }
        .page-header {
          padding: 28px 0 18px;
          border-bottom: 1px solid var(--divider-color, #1f3a44);
          margin-bottom: 28px;
        }
        .page-header h1 {
          margin: 0;
          font-size: 28px;
          letter-spacing: 0.02em;
        }
        .sub {
          color: var(--secondary-text-color, #7aa8b8);
          font-size: 14px;
          margin-top: 8px;
          line-height: 1.4;
        }
        .section {
          margin-bottom: 28px;
        }
        .section h2 {
          margin: 0 0 10px;
          font-size: 15px;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          color: var(--secondary-text-color, #7aa8b8);
        }
        /* ------------------------------------------------------------------ */
        /* Events strip                                                         */
        /* ------------------------------------------------------------------ */
        .events-block {
          padding: 16px 0 4px;
        }
        .active-line {
          font-size: 14px;
          margin: 0 0 10px;
        }
        .active-line strong {
          color: var(--primary-color, #00e5ff);
        }
        .events-gate {
          font-size: 13px;
          color: var(--secondary-text-color, #7aa8b8);
          margin: 0 0 12px;
        }
        .mode-toggle {
          display: flex;
          gap: 0;
          margin: 0 0 12px;
          border: 1px solid var(--primary-color, #00e5ff);
          border-radius: 6px;
          overflow: hidden;
        }
        .mode-toggle button {
          flex: 1;
          margin: 0;
          padding: 8px 10px;
          background: transparent;
          color: var(--primary-color, #00e5ff);
          border: 0;
          border-right: 1px solid var(--primary-color, #00e5ff);
          font: inherit;
          font-size: 12px;
          font-weight: 600;
          letter-spacing: 0.04em;
          text-transform: uppercase;
          cursor: pointer;
        }
        .mode-toggle button:last-child {
          border-right: 0;
        }
        .mode-toggle button.active {
          background: var(--primary-color, #00e5ff);
          color: #041016;
        }
        .events-block label {
          display: block;
          font-size: 11px;
          letter-spacing: 0.06em;
          text-transform: uppercase;
          color: var(--secondary-text-color, #7aa8b8);
          margin: 8px 0 4px;
        }
        .events-block input,
        .events-block select {
          width: 100%;
          box-sizing: border-box;
          padding: 8px 10px;
          background: var(--secondary-background-color, #0d1418);
          color: var(--primary-text-color, #e8f6ff);
          border: 1px solid var(--divider-color, #1f3a44);
          border-radius: 6px;
          font: inherit;
        }
        .events-block label.check-row {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-top: 10px;
          margin-bottom: 0;
          font-size: 13px;
          text-transform: none;
          letter-spacing: 0;
          color: var(--primary-text-color, #e8f6ff);
        }
        .events-block label.check-row input {
          width: auto;
          flex-shrink: 0;
          margin: 0;
        }
        .events-block .btn-create,
        .events-block .btn-ghost {
          margin-top: 12px;
          width: 100%;
        }
        .events-block textarea {
          width: 100%;
          box-sizing: border-box;
          min-height: 56px;
          padding: 8px 10px;
          background: var(--secondary-background-color, #0d1418);
          color: var(--primary-text-color, #e8f6ff);
          border: 1px solid var(--divider-color, #1f3a44);
          border-radius: 6px;
          font: inherit;
        }
        .details-box {
          margin-top: 14px;
          padding: 10px 12px 12px;
          border: 1px solid var(--divider-color, #1f3a44);
          border-radius: 8px;
        }
        .details-box h3 {
          margin: 0 0 4px;
          font-size: 13px;
          letter-spacing: 0.06em;
          text-transform: uppercase;
        }
        .details-pair,
        .day-row,
        .setting-row {
          display: grid;
          gap: 8px;
          align-items: center;
        }
        .details-pair {
          grid-template-columns: 1fr 1fr;
        }
        .day-row {
          grid-template-columns: 7.5em auto 1fr 1fr;
          margin-top: 6px;
          font-size: 13px;
        }
        .events-block .day-row input[type="checkbox"] {
          width: auto;
        }
        .day-row.closed .hours {
          opacity: 0.4;
        }
        .setting-row {
          grid-template-columns: 1fr 1fr auto;
          margin-top: 6px;
        }
        .events-block .setting-row .btn-ghost,
        .events-block .btn-small {
          margin-top: 6px;
          width: auto;
          padding: 6px 10px;
        }
        /* ------------------------------------------------------------------ */
        /* Shared button / layout                                               */
        /* ------------------------------------------------------------------ */
        .status-card {
          padding: 16px 0;
        }
        .status-line {
          font-size: 18px;
          margin: 0 0 6px;
        }
        .status-line strong {
          color: var(--primary-color, #00e5ff);
        }
        .meta {
          font-size: 13px;
          color: var(--secondary-text-color, #7aa8b8);
          margin: 0;
        }
        .toggle-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          padding: 14px 0;
          border-top: 1px solid var(--divider-color, #1f3a44);
        }
        .toggle-row:last-child {
          border-bottom: 1px solid var(--divider-color, #1f3a44);
        }
        .toggle-copy h3 {
          margin: 0 0 4px;
          font-size: 16px;
        }
        .toggle-copy p {
          margin: 0;
          font-size: 13px;
          color: var(--secondary-text-color, #7aa8b8);
        }
        .switch {
          position: relative;
          width: 48px;
          height: 28px;
          flex-shrink: 0;
        }
        .switch input {
          opacity: 0;
          width: 0;
          height: 0;
        }
        .slider {
          position: absolute;
          inset: 0;
          cursor: pointer;
          background: var(--disabled-color, #3a4a52);
          border-radius: 28px;
          transition: 0.2s;
        }
        .slider::before {
          content: "";
          position: absolute;
          height: 22px;
          width: 22px;
          left: 3px;
          top: 3px;
          background: #fff;
          border-radius: 50%;
          transition: 0.2s;
        }
        .switch input:checked + .slider {
          background: var(--primary-color, #00e5ff);
        }
        .switch input:checked + .slider::before {
          transform: translateX(20px);
        }
        .switch input:disabled + .slider {
          opacity: 0.45;
          cursor: not-allowed;
        }
        .gated {
          opacity: 0.55;
        }
        .gated .hint {
          font-size: 13px;
          color: var(--secondary-text-color, #7aa8b8);
          margin: 0 0 8px;
        }
        .actions {
          display: flex;
          gap: 10px;
          margin-top: 8px;
        }
        .catalog-block {
          padding-top: 4px;
        }
        .catalog-block label {
          display: block;
          font-size: 12px;
          letter-spacing: 0.06em;
          text-transform: uppercase;
          color: var(--secondary-text-color, #7aa8b8);
          margin: 12px 0 6px;
        }
        .catalog-block input[type="text"] {
          width: 100%;
          box-sizing: border-box;
          padding: 8px 10px;
          background: var(--secondary-background-color, #0d1418);
          color: var(--primary-text-color, #e8f6ff);
          border: 1px solid var(--divider-color, #1f3a44);
          border-radius: 6px;
          font: inherit;
        }
        .input-row {
          display: flex;
          gap: 8px;
          align-items: stretch;
        }
        .input-row input[type="text"] {
          flex: 1;
          min-width: 0;
        }
        .input-row .btn-ghost,
        .input-row .btn-create {
          margin-top: 0;
          white-space: nowrap;
        }
        .cat-card {
          padding: 14px 0;
          border-top: 1px solid var(--divider-color, #1f3a44);
        }
        .cat-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin-bottom: 8px;
        }
        .cat-head h3 {
          margin: 0;
          font-size: 16px;
        }
        .chip-row {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          margin-bottom: 10px;
        }
        .chip {
          margin: 0;
          padding: 5px 12px;
          background: transparent;
          color: var(--primary-color, #00e5ff);
          border: 1px solid var(--primary-color, #00e5ff);
          border-radius: 999px;
          font: inherit;
          font-size: 13px;
          cursor: pointer;
        }
        .chip:hover {
          background: rgba(0, 229, 255, 0.08);
        }
        .chip.default {
          background: var(--primary-color, #00e5ff);
          color: #041016;
          font-weight: 600;
        }
        .chip:disabled {
          opacity: 0.45;
          cursor: not-allowed;
        }
        .default-row {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 8px;
          margin-bottom: 10px;
        }
        .default-row label {
          margin: 0;
          text-transform: none;
          letter-spacing: 0;
          font-size: 13px;
          color: var(--primary-text-color, #e8f6ff);
        }
        .default-row select {
          flex: 1;
          min-width: 140px;
          box-sizing: border-box;
          padding: 6px 10px;
          background: var(--secondary-background-color, #0d1418);
          color: var(--primary-text-color, #e8f6ff);
          border: 1px solid var(--divider-color, #1f3a44);
          border-radius: 4px;
          font: inherit;
          font-size: 13px;
        }
        .small-btn {
          margin: 0;
          padding: 4px 10px;
          font-size: 12px;
          background: transparent;
          color: var(--primary-color, #00e5ff);
          border: 1px solid var(--primary-color, #00e5ff);
          border-radius: 4px;
          cursor: pointer;
          font: inherit;
        }
        .small-btn:disabled {
          opacity: 0.45;
          cursor: not-allowed;
        }
        .btn-create {
          background: var(--primary-color, #00e5ff);
          color: #041016;
          border: 0;
          border-radius: 6px;
          padding: 10px 16px;
          font-weight: 600;
          cursor: pointer;
          font: inherit;
        }
        .btn-ghost {
          background: transparent;
          color: var(--primary-color, #00e5ff);
          border: 1px solid var(--primary-color, #00e5ff);
          border-radius: 6px;
          padding: 10px 16px;
          cursor: pointer;
          font: inherit;
        }
        .btn-create:disabled,
        .btn-ghost:disabled,
        .small-btn:disabled {
          opacity: 0.45;
          cursor: not-allowed;
        }
      `,
    ];
  }

  _formatErr(err: unknown): string {
    if (err == null) return "unknown error";
    if (typeof err === "string") return err;
    const e = err as {
      message?: string;
      error?: string | { message?: string };
      code?: string;
    };
    if (typeof e.error === "object" && e.error?.message) return e.error.message;
    if (typeof e.error === "string") return e.error;
    return e.message || e.code || JSON.stringify(err);
  }

  override async _boot() {
    await Promise.all([this._refresh(), this._loadDefaultTimezone()]);
  }

  /** Net Time's timezone setting is the default for new events. */
  async _loadDefaultTimezone() {
    try {
      const status = await this.hass!.callWS<{ timezone?: string }>({ type: "net_time/status" });
      this._defaultTz = status?.timezone || "";
    } catch {
      this._defaultTz = "";
    }
    if (!this._evCreateDetails.timezone) {
      this._evCreateDetails = { ...this._evCreateDetails, timezone: this._defaultTz };
    }
  }

  async _fetchDetails(eventId: string, startsOn = ""): Promise<GmDetails | null> {
    const result = await this.hass!.callWS<{ details: GmDetails | null }>({
      type: "game_master/get_event_details",
      event_id: eventId,
      ...(startsOn ? { starts_on: startsOn } : {}),
    });
    return result?.details ?? null;
  }

  /** "Start from": MCS moves the earlier event's pattern to our start date. */
  async _applyStartFrom() {
    const from = this._evCreateFrom;
    const startsOn = this._evCreateDetails.starts_on;
    if (!from) {
      this._evCreateDetails = { ...emptyDraft(this._defaultTz), starts_on: startsOn };
      return;
    }
    try {
      const details = await this._fetchDetails(from, startsOn);
      if (!details) {
        this._feedback("That event has no details stored; starting blank", "warn");
        this._evCreateDetails = { ...emptyDraft(this._defaultTz), starts_on: startsOn };
        return;
      }
      const draft = draftFromDetails(details, this._defaultTz);
      this._evCreateDetails = { ...draft, copied_from_event_id: from };
    } catch (err) {
      this._feedback("Could not load event details: " + this._formatErr(err), "err");
    }
  }

  async _refresh() {
    this._busy = true;
    try {
      const result = await this.hass!.callWS<GmState>({
        type: "game_master/get_game_state",
      });
      this._state = result || {};
      this._feedback("Game state refreshed", "ok");
    } catch (err) {
      this._state = null;
      this._feedback("Could not load game state: " + this._formatErr(err), "err");
    } finally {
      this._busy = false;
    }
    await Promise.all([this._loadEvents(), this._loadCatalog()]);
  }

  // -------------------------------------------------------------------------
  // Events strip
  // -------------------------------------------------------------------------

  async _loadEvents() {
    try {
      const result = await this.hass!.callWS<{
        ready?: boolean;
        events?: GmEvent[];
        detail?: string | null;
      }>({ type: "game_master/get_events" });
      this._events = result?.events ?? [];
      this._eventsReady = Boolean(result?.ready);
      this._eventsDetail = result?.detail || "";
      // Pre-select active event in the "Set" tab if not yet chosen.
      const activeId = String(this._state?.active_event?.id || "");
      if (activeId && !this._evSetActiveId) {
        this._evSetActiveId = activeId;
      }
    } catch (err) {
      this._events = [];
      this._eventsReady = false;
      this._eventsDetail = this._formatErr(err);
    }
  }

  async _onEditEventPick(eventId: string) {
    this._evEditId = eventId;
    const ev = this._events.find((e) => String(e.id) === String(eventId));
    this._evEditName = ev?.name || "";
    this._evEditVenue = ev?.venue_name || "";
    this._evEditDetails = null;
    this._evEditSettingKeys = [];
    if (!eventId) return;
    try {
      const details = await this._fetchDetails(eventId);
      if (this._evEditId !== eventId) return; // another event was picked meanwhile
      this._evEditDetails = draftFromDetails(details, this._defaultTz);
      this._evEditSettingKeys = Object.keys(details?.app_settings || {});
    } catch (err) {
      this._feedback("Could not load event details: " + this._formatErr(err), "err");
    }
  }

  async _createEvent() {
    const name = this._evCreateName.trim();
    const venue = this._evCreateVenue.trim();
    const setActive = this._evCreateSetActive;
    if (!name) {
      this._feedback("Enter an event name", "warn");
      return;
    }
    this._busy = true;
    try {
      await this.hass!.callService("game_master", "create_event", {
        name,
        venue_name: venue,
        set_active: setActive,
        details: detailsFromDraft(this._evCreateDetails),
      });
      this._feedback(
        setActive ? `Created and activated "${name}"` : `Created event "${name}"`,
        "ok"
      );
      this._evCreateName = "";
      this._evCreateVenue = "";
      this._evCreateFrom = "";
      this._evCreateDetails = emptyDraft(this._defaultTz);
      await this._refresh();
    } catch (err) {
      this._feedback("Create event failed: " + this._formatErr(err), "err");
    } finally {
      this._busy = false;
    }
  }

  async _updateEvent() {
    if (!this._evEditId) {
      this._feedback("Pick an event to edit", "warn");
      return;
    }
    const payload: {
      event_id: string;
      name?: string;
      venue_name?: string;
      details?: GmDetails;
    } = { event_id: this._evEditId };
    if (this._evEditName.trim()) payload.name = this._evEditName.trim();
    payload.venue_name = this._evEditVenue.trim() || "";
    if (this._evEditDetails) {
      const d = this._evEditDetails;
      // Whole-form save: schedule replaces; removed settings are sent as "" (deletes).
      const settings = settingsFromDraft(d);
      for (const key of this._evEditSettingKeys) {
        if (!(key in settings)) settings[key] = "";
      }
      payload.details = {
        starts_on: d.starts_on,
        day_count: d.days.length,
        schedule: scheduleFromDraft(d),
        timezone: d.timezone.trim(),
        notes: d.notes,
        app_settings: settings,
      };
    }
    this._busy = true;
    try {
      await this.hass!.callService("game_master", "update_event", payload);
      this._feedback("Event updated", "ok");
      await this._loadEvents();
      await this._onEditEventPick(this._evEditId);
    } catch (err) {
      this._feedback("Update event failed: " + this._formatErr(err), "err");
    } finally {
      this._busy = false;
    }
  }

  async _setActiveEvent() {
    if (!this._evSetActiveId) {
      this._feedback("Pick an event to activate", "warn");
      return;
    }
    this._busy = true;
    try {
      await this.hass!.callService("game_master", "set_active_event", {
        event_id: this._evSetActiveId,
      });
      this._feedback("Active event saved", "ok");
      await this._refresh();
    } catch (err) {
      this._feedback("Set active failed: " + this._formatErr(err), "err");
    } finally {
      this._busy = false;
    }
  }

  /** Event details form. `set` receives a new draft (the old one is never mutated). */
  _detailsForm(draft: DetailsDraft, set: (d: DetailsDraft) => void, prefix: string) {
    const html = window.McPanel.html;
    const update = (fn: (d: DetailsDraft) => void) => {
      const next: DetailsDraft = {
        ...draft,
        days: draft.days.map((x) => ({ ...x })),
        settings: draft.settings.map((x) => ({ ...x })),
      };
      fn(next);
      set(next);
    };
    const val = (e: Event) => (e.target as HTMLInputElement).value;
    return html`
      <div class="details-box">
        <h3>Event details</h3>
        <div class="details-pair">
          <div>
            <label for="${prefix}-start">Start date</label>
            <input id="${prefix}-start" type="date" ?disabled=${this._busy}
              .value=${draft.starts_on}
              @change=${(e: Event) => update((d) => { d.starts_on = val(e); })} />
          </div>
          <div>
            <label for="${prefix}-days">Days</label>
            <input id="${prefix}-days" type="number" min="1" max=${MAX_EVENT_DAYS} ?disabled=${this._busy}
              .value=${String(draft.days.length)}
              @change=${(e: Event) => update((d) => {
                const n = Math.max(1, Math.min(MAX_EVENT_DAYS, Number(val(e)) || 1));
                const last = d.days[d.days.length - 1];
                while (d.days.length < n) d.days.push({ ...last, open: true });
                d.days.length = n;
              })} />
          </div>
        </div>
        ${draft.days.map((day, i) => html`
          <div class="day-row ${day.open ? "" : "closed"}">
            <span>Day ${i + 1}${draft.starts_on ? ` · ${addDays(draft.starts_on, i).slice(5)}` : ""}</span>
            <input type="checkbox" title="Open this day" .checked=${day.open} ?disabled=${this._busy}
              @change=${(e: Event) => update((d) => { d.days[i].open = (e.target as HTMLInputElement).checked; })} />
            <input class="hours" type="time" aria-label="Day ${i + 1} opens" .value=${day.opens_at}
              ?disabled=${this._busy || !day.open}
              @change=${(e: Event) => update((d) => { d.days[i].opens_at = val(e); })} />
            <input class="hours" type="time" aria-label="Day ${i + 1} closes" .value=${day.closes_at}
              ?disabled=${this._busy || !day.open}
              @change=${(e: Event) => update((d) => { d.days[i].closes_at = val(e); })} />
          </div>`)}
        ${draft.days.some((d) => d.open) && !draft.starts_on
          ? html`<p class="hint">Set a start date to save the hours.</p>`
          : ""}
        <label for="${prefix}-tz">Timezone</label>
        <input id="${prefix}-tz" type="text" placeholder="America/Los_Angeles" ?disabled=${this._busy}
          .value=${draft.timezone}
          @change=${(e: Event) => update((d) => { d.timezone = val(e); })} />
        <label for="${prefix}-notes">Notes</label>
        <textarea id="${prefix}-notes" ?disabled=${this._busy} .value=${draft.notes}
          @change=${(e: Event) => update((d) => { d.notes = (e.target as HTMLTextAreaElement).value; })}></textarea>
        <label>App settings</label>
        ${draft.settings.map((row, i) => html`
          <div class="setting-row">
            <input type="text" placeholder="app.key" aria-label="Setting key" .value=${row.key} ?disabled=${this._busy}
              @change=${(e: Event) => update((d) => { d.settings[i].key = val(e); })} />
            <input type="text" placeholder="value" aria-label="Setting value" .value=${row.value} ?disabled=${this._busy}
              @change=${(e: Event) => update((d) => { d.settings[i].value = val(e); })} />
            <button class="btn-ghost" type="button" ?disabled=${this._busy}
              @click=${() => update((d) => { d.settings.splice(i, 1); })}>Remove</button>
          </div>`)}
        <button class="btn-ghost btn-small" type="button" ?disabled=${this._busy}
          @click=${() => update((d) => { d.settings.push({ key: "", value: "" }); })}>Add setting</button>
      </div>
    `;
  }

  _eventsSection() {
    const html = window.McPanel.html;
    const eventOptions = this._events.length > 0 ? this._events : [];
    const activeId = String(this._state?.active_event?.id || "");
    const activeName = (this._state?.active_event?.name || "").trim();

    return html`
      <section class="section">
        <h2>Events</h2>
        <div class="events-block">
          <p class="active-line">
            Active: <strong>${activeName || activeId || "None"}</strong>
          </p>
          ${!this._eventsReady && this._eventsDetail
            ? html`<p class="events-gate">${this._eventsDetail}</p>`
            : ""}
          <div class="mode-toggle" role="tablist" aria-label="Event action">
            <button
              type="button"
              class=${this._evMode === "create" ? "active" : ""}
              ?disabled=${this._busy}
              @click=${() => { this._evMode = "create"; }}
            >
              Create
            </button>
            <button
              type="button"
              class=${this._evMode === "edit" ? "active" : ""}
              ?disabled=${this._busy}
              @click=${() => { this._evMode = "edit"; }}
            >
              Edit
            </button>
            <button
              type="button"
              class=${this._evMode === "set" ? "active" : ""}
              ?disabled=${this._busy}
              @click=${() => { this._evMode = "set"; }}
            >
              Set Active
            </button>
          </div>

          ${this._evMode === "create"
            ? html`
                <label for="ev-create-name">Name</label>
                <input
                  id="ev-create-name"
                  type="text"
                  ?disabled=${this._busy}
                  .value=${this._evCreateName}
                  @input=${(e: Event) => {
                    this._evCreateName = (e.target as HTMLInputElement).value;
                  }}
                />
                <label for="ev-create-venue">Venue (optional)</label>
                <input
                  id="ev-create-venue"
                  type="text"
                  ?disabled=${this._busy}
                  .value=${this._evCreateVenue}
                  @input=${(e: Event) => {
                    this._evCreateVenue = (e.target as HTMLInputElement).value;
                  }}
                />
                <label for="ev-create-from">Start from</label>
                <select
                  id="ev-create-from"
                  .value=${this._evCreateFrom}
                  ?disabled=${this._busy}
                  @change=${(e: Event) => {
                    this._evCreateFrom = (e.target as HTMLSelectElement).value;
                    void this._applyStartFrom();
                  }}
                >
                  <option value="">Blank</option>
                  ${eventOptions.map(
                    (ev) => html`<option value=${ev.id ?? ""}>${ev.name || ev.id}</option>`
                  )}
                </select>
                ${this._detailsForm(
                  this._evCreateDetails,
                  (d) => {
                    const moved = d.starts_on !== this._evCreateDetails.starts_on;
                    this._evCreateDetails = d;
                    if (moved && this._evCreateFrom && d.starts_on) void this._applyStartFrom();
                  },
                  "ev-create"
                )}
                <label class="check-row">
                  <input
                    type="checkbox"
                    .checked=${this._evCreateSetActive}
                    ?disabled=${this._busy}
                    @change=${(e: Event) => {
                      this._evCreateSetActive = (e.target as HTMLInputElement).checked;
                    }}
                  />
                  Set active after create
                </label>
                <button
                  class="btn-create"
                  ?disabled=${this._busy}
                  @click=${() => this._createEvent()}
                >
                  Create event
                </button>
              `
            : this._evMode === "edit"
              ? html`
                  <label for="ev-edit-pick">Event</label>
                  <select
                    id="ev-edit-pick"
                    .value=${this._evEditId}
                    ?disabled=${this._busy || eventOptions.length === 0}
                    @change=${(e: Event) => {
                      this._onEditEventPick((e.target as HTMLSelectElement).value);
                    }}
                  >
                    <option value="">
                      ${eventOptions.length ? "Select…" : "No cached events yet — create one"}
                    </option>
                    ${eventOptions.map(
                      (ev) => html`<option value=${ev.id ?? ""}>
                        ${ev.name || ev.id}
                      </option>`
                    )}
                  </select>
                  <label for="ev-edit-name">Name</label>
                  <input
                    id="ev-edit-name"
                    type="text"
                    ?disabled=${this._busy}
                    .value=${this._evEditName}
                    @input=${(e: Event) => {
                      this._evEditName = (e.target as HTMLInputElement).value;
                    }}
                  />
                  <label for="ev-edit-venue">Venue</label>
                  <input
                    id="ev-edit-venue"
                    type="text"
                    ?disabled=${this._busy}
                    .value=${this._evEditVenue}
                    @input=${(e: Event) => {
                      this._evEditVenue = (e.target as HTMLInputElement).value;
                    }}
                  />
                  ${this._evEditId && this._evEditDetails
                    ? this._detailsForm(
                        this._evEditDetails,
                        (d) => { this._evEditDetails = d; },
                        "ev-edit"
                      )
                    : ""}
                  <button
                    class="btn-ghost"
                    ?disabled=${this._busy || !this._evEditId}
                    @click=${() => this._updateEvent()}
                  >
                    Save event
                  </button>
                `
              : html`
                  <label for="ev-set-active">Event</label>
                  <select
                    id="ev-set-active"
                    .value=${this._evSetActiveId}
                    ?disabled=${this._busy || eventOptions.length === 0}
                    @change=${(e: Event) => {
                      this._evSetActiveId = (e.target as HTMLSelectElement).value;
                    }}
                  >
                    <option value="">
                      ${eventOptions.length ? "Select…" : "No cached events yet — create one"}
                    </option>
                    ${eventOptions.map(
                      (ev) => html`<option
                        value=${ev.id ?? ""}
                        ?selected=${String(ev.id ?? "") === activeId}
                      >
                        ${ev.name || ev.id}
                      </option>`
                    )}
                  </select>
                  <button
                    class="btn-create"
                    ?disabled=${this._busy || !this._evSetActiveId}
                    @click=${() => this._setActiveEvent()}
                  >
                    Set active
                  </button>
                `}
        </div>
      </section>
    `;
  }

  // -------------------------------------------------------------------------
  // Affiliation catalog
  // -------------------------------------------------------------------------

  async _loadCatalog() {
    const prevEvent = this._catalog?.event_id || null;
    try {
      const result = await this.hass!.callWS<AffCatalog>({
        type: "game_master/get_affiliation_catalog",
      });
      const next: AffCatalog = {
        event_id: result?.event_id ?? null,
        categories: result?.categories ?? [],
      };
      if (
        prevEvent &&
        next.event_id &&
        String(prevEvent) !== String(next.event_id)
      ) {
        this._choiceDrafts = {};
        this._cancelRenames();
      }
      this._catalog = next;
    } catch (err) {
      this._catalog = emptyCatalog();
      this._feedback(
        "Could not load affiliation catalog: " + this._formatErr(err),
        "err"
      );
    }
  }

  _cancelRenames() {
    this._renameCatId = "";
    this._renameCatName = "";
    this._renameChoiceKey = "";
    this._renameChoiceName = "";
  }

  async _createCategory() {
    const name = this._catCreateName.trim();
    if (!name) {
      this._feedback("Enter a category name", "warn");
      return;
    }
    this._busy = true;
    try {
      await this.hass!.callService("game_master", "create_affiliation_category", {
        name,
      });
      this._catCreateName = "";
      await this._loadCatalog();
      this._feedback(`Created category ${name}`, "ok");
    } catch (err) {
      this._feedback("Create category failed: " + this._formatErr(err), "err");
    } finally {
      this._busy = false;
    }
  }

  async _saveCategoryRename() {
    const categoryId = this._renameCatId;
    const name = this._renameCatName.trim();
    if (!categoryId || !name) {
      this._feedback("Enter a category name", "warn");
      return;
    }
    this._busy = true;
    try {
      await this.hass!.callService("game_master", "rename_affiliation_category", {
        category_id: categoryId,
        name,
      });
      this._cancelRenames();
      await this._loadCatalog();
      this._feedback(`Renamed category to ${name}`, "ok");
    } catch (err) {
      this._feedback("Rename category failed: " + this._formatErr(err), "err");
    } finally {
      this._busy = false;
    }
  }

  async _createChoice(categoryId: string) {
    const name = (this._choiceDrafts[categoryId] || "").trim();
    if (!name) {
      this._feedback("Enter a choice name", "warn");
      return;
    }
    this._busy = true;
    try {
      await this.hass!.callService("game_master", "create_affiliation", {
        category_id: categoryId,
        name,
      });
      this._choiceDrafts = { ...this._choiceDrafts, [categoryId]: "" };
      await this._loadCatalog();
      this._feedback(`Created ${name}`, "ok");
    } catch (err) {
      this._feedback("Create affiliation failed: " + this._formatErr(err), "err");
    } finally {
      this._busy = false;
    }
  }

  async _saveChoiceRename(categoryId: string, affiliationId: string) {
    const name = this._renameChoiceName.trim();
    if (!name) {
      this._feedback("Enter a choice name", "warn");
      return;
    }
    this._busy = true;
    try {
      await this.hass!.callService("game_master", "rename_affiliation", {
        category_id: categoryId,
        affiliation_id: affiliationId,
        name,
      });
      this._cancelRenames();
      await this._loadCatalog();
      this._feedback(`Renamed to ${name}`, "ok");
    } catch (err) {
      this._feedback("Rename affiliation failed: " + this._formatErr(err), "err");
    } finally {
      this._busy = false;
    }
  }

  async _setDefault(categoryId: string, affiliationId: string) {
    this._busy = true;
    try {
      await this.hass!.callService("game_master", "set_default_affiliation", {
        category_id: categoryId,
        affiliation_id: affiliationId,
      });
      await this._loadCatalog();
      this._feedback(
        affiliationId ? "Default affiliation saved" : "Default affiliation cleared",
        "ok"
      );
    } catch (err) {
      this._feedback("Set default failed: " + this._formatErr(err), "err");
    } finally {
      this._busy = false;
    }
  }

  _catalogSection() {
    const html = window.McPanel.html;
    const cats = this._catalog.categories || [];
    const hasActive = Boolean(this._state?.active_event?.id);
    return html`
      <section class="section">
        <h2>Affiliation catalog</h2>
        <div class="catalog-block">
          <p class="meta">
            Categories and choices for the active event (cleared when the
            event changes). Set a default per category to prefill Registration
            when creating a player (HA-only; not written to Central). GBN
            selects from the catalog only.
          </p>
          <label for="cat-create">New category</label>
          <div class="input-row">
            <input
              id="cat-create"
              type="text"
              placeholder="e.g. Allegiance"
              .value=${this._catCreateName}
              ?disabled=${this._busy || !hasActive}
              @input=${(e: Event) => {
                this._catCreateName = (e.target as HTMLInputElement).value;
              }}
              @keydown=${(e: KeyboardEvent) => {
                if (e.key === "Enter") this._createCategory();
              }}
            />
            <button
              class="btn-ghost"
              ?disabled=${this._busy || !hasActive}
              @click=${() => this._createCategory()}
            >
              Add category
            </button>
          </div>
          ${!hasActive
            ? html`<p class="meta" style="margin-top:12px">
                Set an active event in the Events section above before editing the catalog.
              </p>`
            : ""}
          ${cats.length === 0
            ? html`<p class="meta" style="margin-top:12px">
                No affiliation categories yet.
              </p>`
            : cats.map((cat) => this._categoryCard(cat))}
        </div>
      </section>
    `;
  }

  _categoryCard(cat: AffCategory) {
    const html = window.McPanel.html;
    const catId = String(cat.id);
    const renamingCat = this._renameCatId === catId;
    const choices = cat.affiliations || [];
    const defaultId = String(cat.default_affiliation_id || "");
    return html`
      <div class="cat-card">
        <div class="cat-head">
          ${renamingCat
            ? html`<div class="input-row" style="flex:1">
                <input
                  type="text"
                  .value=${this._renameCatName}
                  @input=${(e: Event) => {
                    this._renameCatName = (e.target as HTMLInputElement).value;
                  }}
                  @keydown=${(e: KeyboardEvent) => {
                    if (e.key === "Enter") this._saveCategoryRename();
                    if (e.key === "Escape") this._cancelRenames();
                  }}
                />
                <button
                  class="btn-create"
                  ?disabled=${this._busy}
                  @click=${() => this._saveCategoryRename()}
                >
                  Save
                </button>
                <button class="btn-ghost" @click=${() => this._cancelRenames()}>
                  Cancel
                </button>
              </div>`
            : html`<h3>${cat.name || cat.id}</h3>
                <button
                  class="small-btn"
                  ?disabled=${this._busy}
                  @click=${() => {
                    this._cancelRenames();
                    this._renameCatId = catId;
                    this._renameCatName = cat.name || "";
                  }}
                >
                  Rename
                </button>`}
        </div>
        ${choices.length === 0
          ? html`<p class="meta" style="margin-bottom:10px">No choices yet.</p>`
          : html`<div class="chip-row">
              ${choices.map((c) => {
                const key = `${catId}:${c.id}`;
                const isDefault = defaultId === String(c.id);
                if (this._renameChoiceKey === key) {
                  return html`<div class="input-row" style="width:100%">
                    <input
                      type="text"
                      .value=${this._renameChoiceName}
                      @input=${(e: Event) => {
                        this._renameChoiceName = (
                          e.target as HTMLInputElement
                        ).value;
                      }}
                      @keydown=${(e: KeyboardEvent) => {
                        if (e.key === "Enter")
                          this._saveChoiceRename(catId, String(c.id));
                        if (e.key === "Escape") this._cancelRenames();
                      }}
                    />
                    <button
                      class="btn-create"
                      ?disabled=${this._busy}
                      @click=${() => this._saveChoiceRename(catId, String(c.id))}
                    >
                      Save
                    </button>
                    <button class="btn-ghost" @click=${() => this._cancelRenames()}>
                      Cancel
                    </button>
                  </div>`;
                }
                return html`<button
                  type="button"
                  class="chip ${isDefault ? "default" : ""}"
                  title=${isDefault
                    ? "Default for new players — click to rename"
                    : "Click to rename"}
                  ?disabled=${this._busy}
                  @click=${() => {
                    this._cancelRenames();
                    this._renameChoiceKey = key;
                    this._renameChoiceName = c.name || "";
                  }}
                >
                  ${c.name}${isDefault ? " ★" : ""}
                </button>`;
              })}
            </div>
            <div class="default-row">
              <label for=${`def-${catId}`}>Default for new players</label>
              <select
                id=${`def-${catId}`}
                .value=${defaultId}
                ?disabled=${this._busy}
                @change=${(e: Event) => {
                  this._setDefault(
                    catId,
                    (e.target as HTMLSelectElement).value
                  );
                }}
              >
                <option value="">None</option>
                ${choices.map(
                  (c) => html`<option
                    value=${c.id}
                    ?selected=${defaultId === String(c.id)}
                  >
                    ${c.name}
                  </option>`
                )}
              </select>
            </div>`}
        <div class="input-row">
          <input
            type="text"
            placeholder="New choice, e.g. Helix Industries"
            .value=${this._choiceDrafts[catId] || ""}
            ?disabled=${this._busy}
            @input=${(e: Event) => {
              this._choiceDrafts = {
                ...this._choiceDrafts,
                [catId]: (e.target as HTMLInputElement).value,
              };
            }}
            @keydown=${(e: KeyboardEvent) => {
              if (e.key === "Enter") this._createChoice(catId);
            }}
          />
          <button
            class="btn-ghost"
            ?disabled=${this._busy}
            @click=${() => this._createChoice(catId)}
          >
            Add choice
          </button>
        </div>
      </div>
    `;
  }

  // -------------------------------------------------------------------------
  // Scoring toggles
  // -------------------------------------------------------------------------

  async _setScoring(enabled: boolean) {
    this._busy = true;
    try {
      await this.hass!.callWS({
        type: "game_master/set_scoring",
        enabled,
      });
      this._feedback(enabled ? "Game live — scoring on" : "Scoring off", "ok");
      await this._refresh();
    } catch (err) {
      this._feedback("Scoring update failed: " + this._formatErr(err), "err");
      this._busy = false;
    }
  }

  async _setDelayed(enabled: boolean) {
    this._busy = true;
    try {
      await this.hass!.callWS({
        type: "game_master/set_delayed_scores",
        enabled,
      });
      this._feedback(
        enabled ? "Delayed scores accepted" : "Delayed scores blocked",
        "ok"
      );
      await this._refresh();
    } catch (err) {
      this._feedback("Delayed scores update failed: " + this._formatErr(err), "err");
      this._busy = false;
    }
  }

  _activeLabel(): string {
    const ev = this._state?.active_event;
    if (!ev) return "None — create or set an active event in the Events section";
    const name = (ev.name || "").trim();
    const venue = (ev.venue_name || "").trim();
    if (name && venue) return `${name} · ${venue}`;
    return name || ev.id || "Unknown event";
  }

  _formatTime(value?: string | null): string {
    if (!value) return "";
    try {
      const d = new Date(value);
      if (Number.isNaN(d.getTime())) return value;
      return d.toLocaleString();
    } catch {
      return value;
    }
  }

  override render() {
    const html = window.McPanel.html;
    const state = this._state;
    const scoringOn = Boolean(state?.scoring?.enabled);
    const delayedOn =
      state?.accepting_delayed_scores !== false && state != null
        ? Boolean(state.accepting_delayed_scores)
        : false;
    const hasActive = Boolean(state?.active_event?.id);
    const canToggle = hasActive && !this._busy;

    return html`
      <div class="wrap">
        <header class="page-header">
          <h1>Game Master</h1>
          <p class="sub">
            Manage events and control live gameplay for the active event.
          </p>
        </header>

        ${this._eventsSection()}

        <section class="section">
          <h2>Active event</h2>
          <div class="status-card">
            <p class="status-line">
              <strong>${this._activeLabel()}</strong>
            </p>
            <p class="meta">
              Server time:
              ${this._formatTime(state?.server_time_utc) || "—"}
              ${scoringOn && state?.scoring?.started_at
                ? html` · Scoring since
                  ${this._formatTime(state.scoring.started_at)}`
                : ""}
            </p>
          </div>
          <div class="actions">
            <button
              class="btn-ghost"
              ?disabled=${this._busy}
              @click=${() => this._refresh()}
            >
              Refresh
            </button>
          </div>
        </section>

        <section class="section">
          <h2>Gameplay</h2>
          <div class="toggle-row">
            <div class="toggle-copy">
              <h3>Game live</h3>
              <p>Turns scoring on or off for the active event.</p>
            </div>
            <label class="switch">
              <input
                type="checkbox"
                .checked=${scoringOn}
                ?disabled=${!canToggle}
                @change=${(e: Event) => {
                  const on = (e.target as HTMLInputElement).checked;
                  this._setScoring(on);
                }}
              />
              <span class="slider"></span>
            </label>
          </div>
          <div class="toggle-row">
            <div class="toggle-copy">
              <h3>Accept delayed scores</h3>
              <p>
                When off, matches from closed scoring periods are saved as
                delayed_scores_disabled.
              </p>
            </div>
            <label class="switch">
              <input
                type="checkbox"
                .checked=${delayedOn}
                ?disabled=${!canToggle}
                @change=${(e: Event) => {
                  const on = (e.target as HTMLInputElement).checked;
                  this._setDelayed(on);
                }}
              />
              <span class="slider"></span>
            </label>
          </div>
          ${!hasActive
            ? html`<p class="meta" style="margin-top:12px">
                Set an active event above before toggling gameplay.
              </p>`
            : ""}
        </section>

        ${this._catalogSection()}

        <section class="section">
          <h2>Hours of operation</h2>
          <p class="hint">
            Set the open hours for each day in <strong>Event details</strong> (Events → Create or Edit).
            MCS stores them with the event.
          </p>
        </section>

        <section class="section gated">
          <h2>Special events</h2>
          <p class="hint">Waiting on Central — trigger named gameplay specials.</p>
          <button class="btn-ghost" disabled>Trigger special</button>
        </section>

        ${this._feedbackTemplate()}
      </div>
    `;
  }
}

customElements.define("game-master-panel", GameMasterPanel);
