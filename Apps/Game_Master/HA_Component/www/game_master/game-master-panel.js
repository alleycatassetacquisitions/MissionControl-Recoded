"use strict";
(() => {
  // src/shared/affiliations.ts
  function emptyCatalog() {
    return { event_id: null, categories: [] };
  }

  // src/shared/layout.ts
  var layoutStyles = window.McPanel.css`
  .wrap {
    max-width: 1400px;
    padding-top: 0;
  }
  [hidden] {
    display: none !important;
  }
  /* Sticky so save / error messages stay in view on long pages. */
  .page-header {
    position: sticky;
    top: 0;
    z-index: 10;
    align-items: center;
    min-height: 40px;
    padding-top: 1rem;
    background-color: var(--mc-bg-primary);
  }
  .header-actions {
    min-width: 0;
  }
  .feedback {
    overflow-wrap: anywhere;
  }
  .layout {
    display: grid;
    grid-template-columns: 270px minmax(0, 1fr);
    gap: 20px;
    align-items: start;
  }

  /* Sidebar */
  .side {
    position: sticky;
    top: 88px;
    max-height: calc(100vh - 104px);
    overflow-y: auto;
    box-sizing: border-box;
    padding: 12px;
  }
  .side-title {
    display: flex;
    justify-content: space-between;
    margin: 18px 8px 6px;
    font-size: 12px;
    letter-spacing: 0.08em;
    color: var(--mc-text-secondary);
  }
  .side-title:first-child {
    margin-top: 4px;
  }
  .side .hint {
    margin: 4px 8px;
  }
  .nav {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 8px;
    border: 0;
    border-left: 3px solid transparent;
    border-radius: 4px;
    background: transparent;
    color: var(--mc-text-primary);
    font: inherit;
    font-size: 14px;
    text-align: left;
    cursor: pointer;
  }
  .nav:hover {
    background: color-mix(in srgb, var(--mc-accent) 8%, transparent);
  }
  .nav.active {
    border-left-color: var(--mc-accent);
    background: color-mix(in srgb, var(--mc-accent) 16%, transparent);
  }
  .nav-name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .nav-note {
    font-size: 12px;
    color: var(--mc-text-secondary);
    white-space: nowrap;
  }
  .dot {
    flex: none;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    background: var(--disabled-text-color, #888);
  }
  .dot.online {
    background: var(--mc-color-ok);
  }
  .dot.offline {
    background: var(--mc-color-err);
  }

  /* Main column */
  .main {
    display: flex;
    flex-direction: column;
    gap: 16px;
    min-width: 0;
  }
  .page {
    display: contents;
  }
  .title {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 12px;
  }
  .title h2 {
    margin: 0;
    font-size: 22px;
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  .title .hint,
  .title .title-actions {
    margin-left: auto;
  }
  .title-actions,
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .actions {
    margin-top: 14px;
  }
  .cols {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(290px, 1fr));
    gap: 16px;
  }
  .card-top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }
  .card-top .card-header {
    flex: 1;
  }
  .card-body > .hint:first-child {
    margin-top: 0;
  }
  dl {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 8px 16px;
    margin: 0;
    font-size: 14px;
  }
  dt {
    color: var(--mc-text-secondary);
  }
  dd {
    margin: 0;
    text-align: right;
    overflow-wrap: anywhere;
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    gap: 16px;
  }
  .tile {
    text-align: left;
    color: inherit;
    font: inherit;
  }
  button.tile {
    cursor: pointer;
  }
  .tile b {
    display: block;
    margin-top: 6px;
    font-size: 28px;
    font-weight: 600;
  }
  .tabs {
    display: flex;
    gap: 4px;
    border-bottom: 1px solid var(--mc-border-subtle);
  }
  .tab {
    padding: 8px 16px;
    border: 0;
    border-bottom: 2px solid transparent;
    background: transparent;
    color: var(--mc-text-secondary);
    font: inherit;
    font-size: 14px;
    cursor: pointer;
  }
  .tab.active {
    color: var(--mc-accent);
    border-bottom-color: var(--mc-accent);
  }

  /* Forms */
  .form {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
    gap: 4px 16px;
    align-items: end;
  }
  .form .wide {
    grid-column: 1 / -1;
  }
  input[type="color"] {
    height: 37px;
    padding: 3px;
  }
  input[type="checkbox"] {
    width: auto;
  }
  input[type="range"] {
    padding: 4px 0;
    accent-color: var(--mc-accent);
  }
  .check {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 37px;
    margin: 0;
    font-size: 14px;
    letter-spacing: 0;
    text-transform: none;
    color: var(--mc-text-primary);
  }
  .inline {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .inline button {
    flex: none;
  }
  .btn-danger,
  .btn.btn-danger {
    padding: 6px 12px;
    border: 1px solid var(--mc-color-err);
    border-radius: var(--mc-radius-btn);
    background: transparent;
    color: var(--mc-color-err);
    font: inherit;
    font-size: 13px;
    cursor: pointer;
  }
  .btn-danger:hover {
    background: color-mix(in srgb, var(--mc-color-err) 12%, transparent);
  }
  button:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .nav:focus-visible,
  .tab:focus-visible,
  .link:focus-visible,
  .tile:focus-visible,
  .btn:focus-visible,
  .btn-primary:focus-visible,
  .btn-ghost:focus-visible,
  .btn-danger:focus-visible {
    outline: 2px solid var(--mc-accent);
    outline-offset: -2px;
  }

  /* Rows and tables */
  .member {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 0;
    border-bottom: 1px solid var(--mc-border-subtle);
    font-size: 14px;
  }
  .member:last-child {
    border-bottom: 0;
  }
  .grow {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .link {
    flex: 1;
    padding: 4px 0;
    border: 0;
    background: transparent;
    color: var(--mc-text-primary);
    font: inherit;
    font-size: 14px;
    text-align: left;
    cursor: pointer;
  }
  .link:hover {
    color: var(--mc-accent);
  }
  a {
    color: var(--mc-accent);
    overflow-wrap: anywhere;
  }
  .scroll {
    overflow-x: auto;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 14px;
  }
  th,
  td {
    padding: 8px 10px;
    text-align: left;
    white-space: nowrap;
    border-bottom: 1px solid var(--mc-border-subtle);
  }
  th {
    font-weight: 500;
    color: var(--mc-text-secondary);
  }
  td .link {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .empty.error {
    text-align: left;
  }
  .empty.error strong {
    color: var(--mc-color-err);
  }

  /* Dialogs */
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 20;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(0, 0, 0, 0.65);
  }
  .dialog {
    box-sizing: border-box;
    width: min(440px, 94vw);
    max-height: 90vh;
    overflow: auto;
    padding: 20px;
    border: 1px solid var(--mc-border-input);
    border-radius: var(--mc-radius-card);
    background: var(--mc-bg-card);
  }
  .dialog.wide {
    width: min(760px, 94vw);
  }

  @media (max-width: 800px) {
    .layout {
      grid-template-columns: minmax(0, 1fr);
    }
    .side {
      position: static;
      max-height: 45vh;
    }
  }
`;
  function withLayout(base, own) {
    return [base, layoutStyles, own ?? []].flat(2);
  }
  function nav(name, active, onSelect, opts = {}) {
    const html = window.McPanel.html;
    return html`<button
    type="button"
    class="nav ${active ? "active" : ""}"
    aria-current=${active ? "true" : "false"}
    @click=${onSelect}
  >
    ${opts.presence ? html`<span class="dot ${opts.presence}" title=${opts.presence}></span>` : ""}
    <span class="nav-name" title=${name}>${name}</span>
    <span class="nav-note">${opts.note || ""}</span>
  </button>`;
  }
  function heading(name, presence = "", note = "") {
    const html = window.McPanel.html;
    return html`<div class="title">
    ${presence ? html`<span class="dot ${presence}"></span>` : ""}
    <h2>${name}</h2>
    ${presence ? html`<span class="nav-note">${presence}</span>` : ""}
    ${note ? html`<span class="hint">${note}</span>` : ""}
  </div>`;
  }
  function options(value, items) {
    return items.map(
      ([v, label]) => window.McPanel.html`<option value=${v} .selected=${v === value}>
        ${label}
      </option>`
    );
  }

  // src/panels/game-master-panel.ts
  var DEFAULT_OPENS = "10:00";
  var DEFAULT_CLOSES = "22:00";
  var MAX_EVENT_DAYS = 14;
  function addDays(iso, n) {
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + n));
    return dt.toISOString().slice(0, 10);
  }
  function emptyDraft(timezone) {
    return {
      starts_on: "",
      days: [{ open: true, opens_at: DEFAULT_OPENS, closes_at: DEFAULT_CLOSES }],
      timezone,
      notes: "",
      settings: [],
      copied_from_event_id: ""
    };
  }
  function draftFromDetails(d, timezone) {
    if (!d) return emptyDraft(timezone);
    const start = d.starts_on || d.schedule?.[0]?.date || "";
    const count = Math.max(1, Math.min(MAX_EVENT_DAYS, d.day_count || d.schedule?.length || 1));
    const byDate = new Map((d.schedule || []).map((s) => [s.date, s]));
    const days = [];
    for (let i = 0; i < count; i++) {
      const hit = start ? byDate.get(addDays(start, i)) : d.schedule?.[i];
      days.push(
        hit ? { open: true, opens_at: hit.opens_at, closes_at: hit.closes_at } : { open: false, opens_at: DEFAULT_OPENS, closes_at: DEFAULT_CLOSES }
      );
    }
    return {
      starts_on: start,
      days,
      timezone: d.timezone || timezone,
      notes: d.notes || "",
      settings: Object.entries(d.app_settings || {}).map(([key, value]) => ({ key, value })),
      copied_from_event_id: d.copied_from_event_id || ""
    };
  }
  function scheduleFromDraft(draft) {
    if (!draft.starts_on) return [];
    return draft.days.map((day, i) => ({ day, date: addDays(draft.starts_on, i) })).filter(({ day }) => day.open).map(({ day, date }) => ({ date, opens_at: day.opens_at, closes_at: day.closes_at }));
  }
  function settingsFromDraft(draft) {
    const out = {};
    for (const { key, value } of draft.settings) {
      if (key.trim()) out[key.trim()] = value;
    }
    return out;
  }
  function detailsFromDraft(draft) {
    const out = {
      schedule: scheduleFromDraft(draft),
      day_count: draft.days.length,
      timezone: draft.timezone.trim(),
      notes: draft.notes,
      app_settings: settingsFromDraft(draft)
    };
    if (draft.starts_on) out.starts_on = draft.starts_on;
    if (draft.copied_from_event_id) out.copied_from_event_id = draft.copied_from_event_id;
    return out;
  }
  var GameMasterPanel = class extends window.McPanel.Base {
    constructor() {
      super();
      this._evEditId = "";
      this._evEditSettingKeys = [];
      this._state = null;
      this._busy = false;
      this._sel = { type: "live" };
      this._events = [];
      this._eventsReady = false;
      this._eventsDetail = "";
      this._evCreateName = "";
      this._evCreateVenue = "";
      this._evCreateSetActive = true;
      this._evCreateFrom = "";
      this._defaultTz = "";
      this._evCreateDetails = emptyDraft("");
      this._evEditDetails = null;
      this._evEditName = "";
      this._evEditVenue = "";
      this._catalog = emptyCatalog();
      this._catCreateName = "";
      this._renameCatName = "";
      this._choiceDrafts = {};
      this._renameChoiceKey = "";
      this._renameChoiceName = "";
    }
    static get properties() {
      return {
        ...super.properties,
        _state: { state: true },
        _busy: { state: true },
        _sel: { state: true },
        // Events
        _events: { state: true },
        _eventsReady: { state: true },
        _eventsDetail: { state: true },
        _evCreateName: { state: true },
        _evCreateVenue: { state: true },
        _evCreateSetActive: { state: true },
        _evCreateFrom: { state: true },
        _evCreateDetails: { state: true },
        _evEditDetails: { state: true },
        _defaultTz: { state: true },
        _evEditName: { state: true },
        _evEditVenue: { state: true },
        // Affiliation catalog
        _catalog: { state: true },
        _catCreateName: { state: true },
        _choiceDrafts: { state: true },
        _renameCatName: { state: true },
        _renameChoiceKey: { state: true },
        _renameChoiceName: { state: true }
      };
    }
    static get styles() {
      return withLayout(
        super.styles,
        window.McPanel.css`
        .active-name {
          margin-top: 4px;
          font-size: 20px;
          color: var(--mc-accent);
          overflow-wrap: anywhere;
        }
        .toggle {
          display: flex;
          align-items: center;
          gap: 16px;
          padding: 12px 0;
          border-bottom: 1px solid var(--mc-border-subtle);
        }
        .toggle:last-child {
          border-bottom: 0;
        }
        .toggle .hint {
          display: block;
          margin-top: 4px;
        }
        .switch {
          position: relative;
          flex: none;
          width: 48px;
          height: 28px;
          margin: 0;
        }
        .switch input {
          position: absolute;
          opacity: 0;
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
          left: 3px;
          top: 3px;
          width: 22px;
          height: 22px;
          background: #fff;
          border-radius: 50%;
          transition: 0.2s;
        }
        .switch input:checked + .slider {
          background: var(--mc-accent);
        }
        .switch input:checked + .slider::before {
          transform: translateX(20px);
        }
        .switch input:focus-visible + .slider {
          outline: 2px solid var(--mc-accent);
          outline-offset: 2px;
        }
        .switch input:disabled + .slider {
          opacity: 0.45;
          cursor: not-allowed;
        }
        .details-box {
          margin-top: 14px;
          padding: 10px 12px 12px;
          border: 1px solid var(--mc-border-subtle);
          border-radius: 8px;
        }
        .details-box h3 {
          margin: 0 0 4px;
          font-size: 13px;
          letter-spacing: 0.06em;
          text-transform: uppercase;
        }
        .details-box textarea {
          min-height: 56px;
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
        .day-row input[type="checkbox"] {
          width: auto;
        }
        .day-row.closed .hours {
          opacity: 0.4;
        }
        .setting-row {
          grid-template-columns: 1fr 1fr auto;
          margin-top: 6px;
        }
        .setting-row .btn-ghost,
        .details-box .btn-small {
          margin-top: 6px;
          width: auto;
          padding: 6px 10px;
        }
      `
      );
    }
    _formatErr(err) {
      if (err == null) return "unknown error";
      if (typeof err === "string") return err;
      const e = err;
      if (typeof e.error === "object" && e.error?.message) return e.error.message;
      if (typeof e.error === "string") return e.error;
      return e.message || e.code || JSON.stringify(err);
    }
    async _boot() {
      await Promise.all([this._refresh(), this._loadDefaultTimezone()]);
    }
    /** Net Time's timezone setting is the default for new events. */
    async _loadDefaultTimezone() {
      try {
        const status = await this.hass.callWS({ type: "net_time/status" });
        this._defaultTz = status?.timezone || "";
      } catch {
        this._defaultTz = "";
      }
      if (!this._evCreateDetails.timezone) {
        this._evCreateDetails = { ...this._evCreateDetails, timezone: this._defaultTz };
      }
    }
    async _fetchDetails(eventId, startsOn = "") {
      const result = await this.hass.callWS({
        type: "game_master/get_event_details",
        event_id: eventId,
        ...startsOn ? { starts_on: startsOn } : {}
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
    /** Pass quiet after an action so its own message is not replaced. */
    async _refresh(quiet = false) {
      this._busy = true;
      try {
        const result = await this.hass.callWS({
          type: "game_master/get_game_state"
        });
        this._state = result || {};
        if (!quiet) this._feedback("Game state refreshed", "ok");
      } catch (err) {
        this._state = null;
        this._feedback("Could not load game state: " + this._formatErr(err), "err");
      } finally {
        this._busy = false;
      }
      await Promise.all([this._loadEvents(), this._loadCatalog()]);
    }
    _select(sel) {
      this._sel = sel;
      this._cancelRenames();
      if (sel.type === "event") {
        const ev = this._events.find((e) => String(e.id) === sel.id);
        this._evEditName = ev?.name || "";
        this._evEditVenue = ev?.venue_name || "";
        void this._loadEditDetails(sel.id);
      } else if (sel.type === "category") {
        const cat = this._catalog.categories.find((c) => String(c.id) === sel.id);
        this._renameCatName = cat?.name || "";
      }
    }
    // -------------------------------------------------------------------------
    // Events
    // -------------------------------------------------------------------------
    async _loadEditDetails(eventId) {
      this._evEditId = eventId;
      this._evEditDetails = null;
      this._evEditSettingKeys = [];
      if (!eventId) return;
      try {
        const details = await this._fetchDetails(eventId);
        if (this._evEditId !== eventId) return;
        this._evEditDetails = draftFromDetails(details, this._defaultTz);
        this._evEditSettingKeys = Object.keys(details?.app_settings || {});
      } catch (err) {
        this._feedback("Could not load event details: " + this._formatErr(err), "err");
      }
    }
    async _loadEvents() {
      try {
        const result = await this.hass.callWS({ type: "game_master/get_events" });
        this._events = result?.events ?? [];
        this._eventsReady = Boolean(result?.ready);
        this._eventsDetail = result?.detail || "";
      } catch (err) {
        this._events = [];
        this._eventsReady = false;
        this._eventsDetail = this._formatErr(err);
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
        await this.hass.callService("game_master", "create_event", {
          name,
          venue_name: venue,
          set_active: setActive,
          details: detailsFromDraft(this._evCreateDetails)
        });
        this._feedback(
          setActive ? `Created and activated "${name}"` : `Created event "${name}"`,
          "ok"
        );
        this._evCreateName = "";
        this._evCreateVenue = "";
        this._evCreateFrom = "";
        this._evCreateDetails = emptyDraft(this._defaultTz);
        const known = new Set(this._events.map((e) => String(e.id)));
        await this._refresh(true);
        const created = this._events.find((e) => !known.has(String(e.id)));
        this._select(
          created ? { type: "event", id: String(created.id) } : { type: "live" }
        );
      } catch (err) {
        this._feedback("Create event failed: " + this._formatErr(err), "err");
      } finally {
        this._busy = false;
      }
    }
    async _updateEvent(eventId) {
      const payload = { event_id: eventId };
      if (this._evEditName.trim()) payload.name = this._evEditName.trim();
      payload.venue_name = this._evEditVenue.trim() || "";
      if (this._evEditDetails && this._evEditId === eventId) {
        const d = this._evEditDetails;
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
          app_settings: settings
        };
      }
      this._busy = true;
      try {
        await this.hass.callService("game_master", "update_event", payload);
        this._feedback("Event updated", "ok");
        await this._refresh(true);
        await this._loadEditDetails(eventId);
      } catch (err) {
        this._feedback("Update event failed: " + this._formatErr(err), "err");
      } finally {
        this._busy = false;
      }
    }
    async _setActiveEvent(eventId) {
      this._busy = true;
      try {
        await this.hass.callService("game_master", "set_active_event", {
          event_id: eventId
        });
        this._feedback("Active event changed", "ok");
        await this._refresh(true);
      } catch (err) {
        this._feedback("Set active failed: " + this._formatErr(err), "err");
      } finally {
        this._busy = false;
      }
    }
    _text(label, value, set, onEnter, placeholder = "") {
      const html = window.McPanel.html;
      return html`<label for=${label}>${label}</label>
      <input
        id=${label}
        type="text"
        autocomplete="off"
        placeholder=${placeholder}
        ?disabled=${this._busy}
        .value=${value}
        @input=${(e) => set(e.target.value)}
        @keydown=${(e) => {
        if (e.key === "Enter") onEnter?.();
      }}
      />`;
    }
    /** Event details form. `set` receives a new draft (the old one is never mutated). */
    _detailsForm(draft, set, prefix) {
      const html = window.McPanel.html;
      const update = (fn) => {
        const next = {
          ...draft,
          days: draft.days.map((x) => ({ ...x })),
          settings: draft.settings.map((x) => ({ ...x }))
        };
        fn(next);
        set(next);
      };
      const val = (e) => e.target.value;
      return html`
      <div class="details-box">
        <h3>Event details</h3>
        <div class="details-pair">
          <div>
            <label for="${prefix}-start">Start date</label>
            <input id="${prefix}-start" type="date" ?disabled=${this._busy}
              .value=${draft.starts_on}
              @change=${(e) => update((d) => {
        d.starts_on = val(e);
      })} />
          </div>
          <div>
            <label for="${prefix}-days">Days</label>
            <input id="${prefix}-days" type="number" min="1" max=${MAX_EVENT_DAYS} ?disabled=${this._busy}
              .value=${String(draft.days.length)}
              @change=${(e) => update((d) => {
        const n = Math.max(1, Math.min(MAX_EVENT_DAYS, Number(val(e)) || 1));
        const last = d.days[d.days.length - 1];
        while (d.days.length < n) d.days.push({ ...last, open: true });
        d.days.length = n;
      })} />
          </div>
        </div>
        ${draft.days.map((day, i) => html`
          <div class="day-row ${day.open ? "" : "closed"}">
            <span>Day ${i + 1}${draft.starts_on ? ` \xB7 ${addDays(draft.starts_on, i).slice(5)}` : ""}</span>
            <input type="checkbox" title="Open this day" .checked=${day.open} ?disabled=${this._busy}
              @change=${(e) => update((d) => {
        d.days[i].open = e.target.checked;
      })} />
            <input class="hours" type="time" aria-label="Day ${i + 1} opens" .value=${day.opens_at}
              ?disabled=${this._busy || !day.open}
              @change=${(e) => update((d) => {
        d.days[i].opens_at = val(e);
      })} />
            <input class="hours" type="time" aria-label="Day ${i + 1} closes" .value=${day.closes_at}
              ?disabled=${this._busy || !day.open}
              @change=${(e) => update((d) => {
        d.days[i].closes_at = val(e);
      })} />
          </div>`)}
        ${draft.days.some((d) => d.open) && !draft.starts_on ? html`<p class="hint">Set a start date to save the hours.</p>` : ""}
        <label for="${prefix}-tz">Timezone</label>
        <input id="${prefix}-tz" type="text" placeholder="America/Los_Angeles" ?disabled=${this._busy}
          .value=${draft.timezone}
          @change=${(e) => update((d) => {
        d.timezone = val(e);
      })} />
        <label for="${prefix}-notes">Notes</label>
        <textarea id="${prefix}-notes" ?disabled=${this._busy} .value=${draft.notes}
          @change=${(e) => update((d) => {
        d.notes = e.target.value;
      })}></textarea>
        <label>App settings</label>
        ${draft.settings.map((row, i) => html`
          <div class="setting-row">
            <input type="text" placeholder="app.key" aria-label="Setting key" .value=${row.key} ?disabled=${this._busy}
              @change=${(e) => update((d) => {
        d.settings[i].key = val(e);
      })} />
            <input type="text" placeholder="value" aria-label="Setting value" .value=${row.value} ?disabled=${this._busy}
              @change=${(e) => update((d) => {
        d.settings[i].value = val(e);
      })} />
            <button class="btn-ghost" type="button" ?disabled=${this._busy}
              @click=${() => update((d) => {
        d.settings.splice(i, 1);
      })}>Remove</button>
          </div>`)}
        <button class="btn-ghost btn-small" type="button" ?disabled=${this._busy}
          @click=${() => update((d) => {
        d.settings.push({ key: "", value: "" });
      })}>Add setting</button>
      </div>
    `;
    }
    _newEventView() {
      const html = window.McPanel.html;
      return html`${heading("New event")}
      <section class="card">
        <div class="card-header">Event details</div>
        <div class="card-body">
          ${this._text("Name", this._evCreateName, (v) => {
        this._evCreateName = v;
      })}
          ${this._text("Venue (optional)", this._evCreateVenue, (v) => {
        this._evCreateVenue = v;
      })}
          <label for="ev-create-from">Start from</label>
          <select
            id="ev-create-from"
            .value=${this._evCreateFrom}
            ?disabled=${this._busy}
            @change=${(e) => {
        this._evCreateFrom = e.target.value;
        void this._applyStartFrom();
      }}
          >
            <option value="">Blank</option>
            ${this._events.map(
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
          <label class="check" style="margin-top:8px">
            <input
              type="checkbox"
              .checked=${this._evCreateSetActive}
              ?disabled=${this._busy}
              @change=${(e) => {
        this._evCreateSetActive = e.target.checked;
      }}
            />
            Make this the active event
          </label>
          <div class="row">
            <button
              class="btn-primary"
              ?disabled=${this._busy}
              @click=${() => this._createEvent()}
            >
              Create event
            </button>
          </div>
        </div>
      </section>`;
    }
    _eventView(ev) {
      const html = window.McPanel.html;
      const id = String(ev.id ?? "");
      const isActive = id === String(this._state?.active_event?.id || "");
      return html`${heading(ev.name || id, "", isActive ? "Active event" : "")}
      <div class="cols">
        <section class="card">
          <div class="card-header">Event details</div>
          <div class="card-body">
            ${this._text("Name", this._evEditName, (v) => {
        this._evEditName = v;
      })}
            ${this._text("Venue", this._evEditVenue, (v) => {
        this._evEditVenue = v;
      })}
            ${this._evEditId === id && this._evEditDetails ? this._detailsForm(
        this._evEditDetails,
        (d) => {
          this._evEditDetails = d;
        },
        "ev-edit"
      ) : html`<p class="hint">Loading event details…</p>`}
            <div class="row">
              <button
                class="btn-primary"
                ?disabled=${this._busy}
                @click=${() => this._updateEvent(id)}
              >
                Save event
              </button>
            </div>
          </div>
        </section>
        <section class="card">
          <div class="card-header">Active event</div>
          <div class="card-body">
            <p class="hint">
              ${isActive ? "Players register and score in this event." : "Switching moves registration, scoring and posters to this event, and loads its affiliations."}
            </p>
            <button
              class="btn-primary"
              ?disabled=${this._busy || isActive}
              @click=${() => this._setActiveEvent(id)}
            >
              ${isActive ? "This event is active" : "Set active"}
            </button>
          </div>
        </section>
      </div>`;
    }
    // -------------------------------------------------------------------------
    // Affiliation catalog
    // -------------------------------------------------------------------------
    async _loadCatalog() {
      const prevEvent = this._catalog?.event_id || null;
      try {
        const result = await this.hass.callWS({
          type: "game_master/get_affiliation_catalog"
        });
        const next = {
          event_id: result?.event_id ?? null,
          categories: result?.categories ?? []
        };
        if (prevEvent && next.event_id && String(prevEvent) !== String(next.event_id)) {
          this._choiceDrafts = {};
          this._cancelRenames();
        }
        this._catalog = next;
        const s = this._sel;
        if (s.type === "category" && !next.categories.some((c) => String(c.id) === s.id)) {
          this._sel = { type: "live" };
        }
      } catch (err) {
        this._catalog = emptyCatalog();
        this._feedback(
          "Could not load affiliation catalog: " + this._formatErr(err),
          "err"
        );
      }
    }
    _cancelRenames() {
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
        await this.hass.callService("game_master", "create_affiliation_category", {
          name
        });
        this._catCreateName = "";
        await this._loadCatalog();
        this._feedback(`Created category ${name}`, "ok");
        const created = this._catalog.categories.find((c) => c.name === name);
        if (created) this._select({ type: "category", id: String(created.id) });
      } catch (err) {
        this._feedback("Create category failed: " + this._formatErr(err), "err");
      } finally {
        this._busy = false;
      }
    }
    async _saveCategoryRename(categoryId) {
      const name = this._renameCatName.trim();
      if (!name) {
        this._feedback("Enter a category name", "warn");
        return;
      }
      this._busy = true;
      try {
        await this.hass.callService("game_master", "rename_affiliation_category", {
          category_id: categoryId,
          name
        });
        await this._loadCatalog();
        this._feedback(`Renamed category to ${name}`, "ok");
      } catch (err) {
        this._feedback("Rename category failed: " + this._formatErr(err), "err");
      } finally {
        this._busy = false;
      }
    }
    async _createChoice(categoryId) {
      const name = (this._choiceDrafts[categoryId] || "").trim();
      if (!name) {
        this._feedback("Enter a choice name", "warn");
        return;
      }
      this._busy = true;
      try {
        await this.hass.callService("game_master", "create_affiliation", {
          category_id: categoryId,
          name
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
    async _saveChoiceRename(categoryId, affiliationId) {
      const name = this._renameChoiceName.trim();
      if (!name) {
        this._feedback("Enter a choice name", "warn");
        return;
      }
      this._busy = true;
      try {
        await this.hass.callService("game_master", "rename_affiliation", {
          category_id: categoryId,
          affiliation_id: affiliationId,
          name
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
    async _setDefault(categoryId, affiliationId) {
      this._busy = true;
      try {
        await this.hass.callService("game_master", "set_default_affiliation", {
          category_id: categoryId,
          affiliation_id: affiliationId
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
    _newCategoryView() {
      const html = window.McPanel.html;
      const hasActive = Boolean(this._state?.active_event?.id);
      return html`${heading("New category")}
      <section class="card">
        <div class="card-header">Affiliation category</div>
        <div class="card-body">
          <p class="hint">
            Categories group the choices players pick at registration, such as an
            allegiance or a faction. They belong to the active event.
          </p>
          ${hasActive ? html`${this._text(
        "Name",
        this._catCreateName,
        (v) => {
          this._catCreateName = v;
        },
        () => void this._createCategory(),
        "e.g. Allegiance"
      )}
                <div class="row">
                  <button
                    class="btn-primary"
                    ?disabled=${this._busy}
                    @click=${() => this._createCategory()}
                  >
                    Add category
                  </button>
                </div>` : html`<p class="hint">Set an active event first.</p>`}
        </div>
      </section>`;
    }
    _choiceRow(catId, choice, isDefault) {
      const html = window.McPanel.html;
      const choiceId = String(choice.id);
      const key = `${catId}:${choiceId}`;
      if (this._renameChoiceKey === key) {
        return html`<div class="member">
        <input
          type="text"
          aria-label="New name"
          .value=${this._renameChoiceName}
          @input=${(e) => {
          this._renameChoiceName = e.target.value;
        }}
          @keydown=${(e) => {
          if (e.key === "Enter") void this._saveChoiceRename(catId, choiceId);
          if (e.key === "Escape") this._cancelRenames();
        }}
        />
        <button
          class="btn-primary"
          ?disabled=${this._busy}
          @click=${() => this._saveChoiceRename(catId, choiceId)}
        >
          Save
        </button>
        <button class="btn-ghost" @click=${() => this._cancelRenames()}>
          Cancel
        </button>
      </div>`;
      }
      return html`<div class="member">
      <span class="grow">${choice.name}</span>
      ${isDefault ? html`<span class="nav-note">Default</span>` : ""}
      <button
        class="btn-ghost"
        aria-label=${`Rename ${choice.name}`}
        ?disabled=${this._busy}
        @click=${() => {
        this._renameChoiceKey = key;
        this._renameChoiceName = choice.name || "";
      }}
      >
        Rename
      </button>
    </div>`;
    }
    _categoryView(cat) {
      const html = window.McPanel.html;
      const catId = String(cat.id);
      const choices = cat.affiliations || [];
      const defaultId = String(cat.default_affiliation_id || "");
      return html`${heading(cat.name || catId)}
      <div class="cols">
        <section class="card">
          <div class="card-header">Default for new players</div>
          <div class="card-body">
            <p class="hint">Filled in for you when registering a player.</p>
            <select
              aria-label="Default for new players"
              ?disabled=${this._busy || !choices.length}
              @change=${(e) => {
        void this._setDefault(catId, e.target.value);
      }}
            >
              ${options(defaultId, [
        ["", "None"],
        ...choices.map((c) => [
          String(c.id),
          c.name || String(c.id)
        ])
      ])}
            </select>
          </div>
        </section>
        <section class="card">
          <div class="card-header">Rename category</div>
          <div class="card-body inline">
            <input
              type="text"
              aria-label="Category name"
              ?disabled=${this._busy}
              .value=${this._renameCatName}
              @input=${(e) => {
        this._renameCatName = e.target.value;
      }}
              @keydown=${(e) => {
        if (e.key === "Enter") void this._saveCategoryRename(catId);
      }}
            />
            <button
              class="btn-ghost"
              ?disabled=${this._busy || this._renameCatName.trim() === (cat.name || "")}
              @click=${() => this._saveCategoryRename(catId)}
            >
              Rename
            </button>
          </div>
        </section>
      </div>
      <section class="card">
        <div class="card-header">Choices (${choices.length})</div>
        <div class="card-body">
          ${choices.length ? choices.map(
        (c) => this._choiceRow(catId, c, defaultId === String(c.id))
      ) : html`<span class="hint">No choices yet. Add the first one below.</span>`}
          <div class="inline" style="margin-top:14px">
            <input
              type="text"
              aria-label="New choice"
              placeholder="New choice, e.g. Helix Industries"
              .value=${this._choiceDrafts[catId] || ""}
              ?disabled=${this._busy}
              @input=${(e) => {
        this._choiceDrafts = {
          ...this._choiceDrafts,
          [catId]: e.target.value
        };
      }}
              @keydown=${(e) => {
        if (e.key === "Enter") void this._createChoice(catId);
      }}
            />
            <button
              class="btn-primary"
              ?disabled=${this._busy}
              @click=${() => this._createChoice(catId)}
            >
              Add choice
            </button>
          </div>
        </div>
      </section>`;
    }
    // -------------------------------------------------------------------------
    // Scoring toggles
    // -------------------------------------------------------------------------
    async _setScoring(enabled) {
      this._busy = true;
      try {
        await this.hass.callWS({
          type: "game_master/set_scoring",
          enabled
        });
        this._feedback(enabled ? "Game live, scoring on" : "Scoring off", "ok");
        await this._refresh(true);
      } catch (err) {
        this._feedback("Scoring update failed: " + this._formatErr(err), "err");
        this._busy = false;
      }
    }
    async _setDelayed(enabled) {
      this._busy = true;
      try {
        await this.hass.callWS({
          type: "game_master/set_delayed_scores",
          enabled
        });
        this._feedback(
          enabled ? "Delayed scores accepted" : "Delayed scores blocked",
          "ok"
        );
        await this._refresh(true);
      } catch (err) {
        this._feedback("Delayed scores update failed: " + this._formatErr(err), "err");
        this._busy = false;
      }
    }
    _formatTime(value) {
      if (!value) return "";
      try {
        const d = new Date(value);
        if (Number.isNaN(d.getTime())) return value;
        return d.toLocaleString();
      } catch {
        return value;
      }
    }
    _toggle(title, copy, on, enabled, set) {
      const html = window.McPanel.html;
      return html`<div class="toggle">
      <div class="grow">
        ${title}
        <span class="hint">${copy}</span>
      </div>
      <span class="nav-note">${on ? "On" : "Off"}</span>
      <label class="switch">
        <input
          type="checkbox"
          aria-label=${title}
          .checked=${on}
          ?disabled=${!enabled}
          @change=${(e) => {
        const input = e.target;
        const wanted = input.checked;
        input.checked = on;
        set(wanted);
      }}
        />
        <span class="slider"></span>
      </label>
    </div>`;
    }
    _liveView() {
      const html = window.McPanel.html;
      const state = this._state;
      const ev = state?.active_event;
      const scoringOn = Boolean(state?.scoring?.enabled);
      const canToggle = Boolean(ev?.id) && !this._busy;
      return html`${heading(
        "Live game",
        "",
        state?.server_time_utc ? `Server time ${this._formatTime(state.server_time_utc)}` : ""
      )}
      <section class="card">
        <div class="card-header">Active event</div>
        <div class="card-body">
          ${ev?.id ? html`<div class="active-name">${(ev.name || "").trim() || ev.id}</div>
                <p class="hint">
                  ${[
        (ev.venue_name || "").trim(),
        scoringOn && state?.scoring?.started_at ? `Scoring since ${this._formatTime(state.scoring.started_at)}` : ""
      ].filter(Boolean).join(" \xB7 ")}
                </p>
                <button
                  class="btn-ghost"
                  @click=${() => this._select({ type: "event", id: String(ev.id) })}
                >
                  View event
                </button>` : html`<p class="hint">
                  No active event. Pick one on the left and set it active, or
                  create a new one.
                </p>
                <button
                  class="btn-primary"
                  @click=${() => this._select({ type: "new-event" })}
                >
                  New event
                </button>`}
        </div>
      </section>
      <section class="card">
        <div class="card-header">Gameplay</div>
        <div class="card-body">
          ${this._toggle(
        "Game live",
        "Turns scoring on or off for the active event.",
        scoringOn,
        canToggle,
        (on) => void this._setScoring(on)
      )}
          ${this._toggle(
        "Accept delayed scores",
        "When off, matches from closed scoring periods are saved as delayed_scores_disabled.",
        Boolean(state?.accepting_delayed_scores),
        canToggle,
        (on) => void this._setDelayed(on)
      )}
        </div>
      </section>
      <section class="card">
        <div class="card-header">Coming later</div>
        <div class="card-body hint">
          Special events are waiting on Central. Open hours are set per event, in its Event details.
        </div>
      </section>`;
    }
    _nav(name, sel, note = "") {
      const active = JSON.stringify(sel) === JSON.stringify(this._sel);
      return nav(name, active, () => this._select(sel), { note });
    }
    _sidebar() {
      const html = window.McPanel.html;
      const activeId = String(this._state?.active_event?.id || "");
      const cats = this._catalog.categories || [];
      return html`<nav class="card side" aria-label="Game Master">
      ${this._nav(
        "Live game",
        { type: "live" },
        this._state?.scoring?.enabled ? "Scoring on" : "Scoring off"
      )}
      <div class="side-title"><span>Events</span></div>
      ${this._events.map((ev) => {
        const id = String(ev.id ?? "");
        return this._nav(
          ev.name || id,
          { type: "event", id },
          id === activeId ? "Active" : ""
        );
      })}
      ${!this._eventsReady && this._eventsDetail ? html`<p class="hint">${this._eventsDetail}</p>` : ""}
      ${this._nav("+ New event", { type: "new-event" })}
      <div class="side-title"><span>Affiliations</span></div>
      ${cats.map((cat) => {
        const n = (cat.affiliations || []).length;
        return this._nav(
          cat.name || String(cat.id),
          { type: "category", id: String(cat.id) },
          `${n} ${n === 1 ? "choice" : "choices"}`
        );
      })}
      ${this._nav("+ New category", { type: "new-category" })}
    </nav>`;
    }
    _mainView() {
      const s = this._sel;
      if (s.type === "new-event") return this._newEventView();
      if (s.type === "new-category") return this._newCategoryView();
      if (s.type === "event") {
        const ev = this._events.find((e) => String(e.id) === s.id);
        if (ev) return this._eventView(ev);
        return window.McPanel.html`${heading("Event")}
        <p class="hint">This event is not in the current event list. Try Refresh.</p>`;
      }
      if (s.type === "category") {
        const cat = this._catalog.categories.find((c) => String(c.id) === s.id);
        if (cat) return this._categoryView(cat);
      }
      return this._liveView();
    }
    render() {
      const html = window.McPanel.html;
      return html`
      <div class="wrap">
        <header class="page-header">
          <h1>Game Master</h1>
          <div class="header-actions">
            ${this._feedbackTemplate()}
            <button
              class="btn btn-secondary"
              ?disabled=${this._busy}
              @click=${() => this._refresh()}
            >
              Refresh
            </button>
          </div>
        </header>
        <div class="layout">
          ${this._sidebar()}
          <main class="main">${this._mainView()}</main>
        </div>
      </div>
    `;
    }
  };
  customElements.define("game-master-panel", GameMasterPanel);
})();
