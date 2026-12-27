"use strict";
(() => {
  // src/shared/stay-synced.ts
  var RETRY_MS = 5e3;
  var StaySynced = class {
    /** `load` brings everything up to date; false means it did not work. */
    constructor(_load) {
      this._load = _load;
      this._stop = null;
      this._retry = null;
    }
    /** Load now, and again on every return. Safe to call again. */
    async start(hass) {
      this.stop();
      const connection = hass?.connection ?? {};
      const again = () => void this._run();
      const seen = () => {
        if (!document.hidden) again();
      };
      connection.addEventListener?.("ready", again);
      document.addEventListener("visibilitychange", seen);
      this._stop = () => {
        connection.removeEventListener?.("ready", again);
        document.removeEventListener("visibilitychange", seen);
      };
      await this._run();
    }
    stop() {
      this._stop?.();
      this._stop = null;
      if (this._retry) clearTimeout(this._retry);
      this._retry = null;
    }
    async _run() {
      if (this._retry) clearTimeout(this._retry);
      this._retry = null;
      const running = this._stop;
      const worked = await this._load();
      if (!worked && running && running === this._stop && !this._retry) {
        this._retry = setTimeout(() => void this._run(), RETRY_MS);
      }
    }
  };

  // src/shared/affiliations.ts
  function emptyCatalog() {
    return { event_id: null, categories: [] };
  }
  function filterChoices(choices, query) {
    const q = (query || "").trim().toLowerCase();
    if (!q) return choices;
    return choices.filter((c) => (c.name || "").toLowerCase().includes(q));
  }
  function findChoiceExact(choices, name) {
    const needle = (name || "").trim().toLowerCase();
    if (!needle) return void 0;
    return choices.find((c) => (c.name || "").trim().toLowerCase() === needle);
  }
  function playerAssignmentForCategory(affiliations, category) {
    if (!affiliations?.length) return "";
    const catId = category.id;
    const catName = (category.name || "").trim().toLowerCase();
    for (const row of affiliations) {
      if (row.category_id && String(row.category_id) === String(catId)) {
        return (row.affiliation_name || "").trim();
      }
      if (catName && (row.category_name || "").trim().toLowerCase() === catName) {
        return (row.affiliation_name || "").trim();
      }
    }
    return "";
  }
  function isFactionCategory(name) {
    return (name || "").trim().toLowerCase() === "faction";
  }
  function defaultChoiceName(category) {
    const id = (category.default_affiliation_id || "").trim();
    if (!id) return "";
    const match = (category.affiliations || []).find(
      (c) => String(c.id) === String(id)
    );
    return (match?.name || "").trim();
  }
  function defaultsByCategoryId(categories) {
    const out = {};
    for (const cat of categories || []) {
      const name = defaultChoiceName(cat);
      if (name) out[cat.id] = name;
    }
    return out;
  }
  function buildAffiliationsPayload(categories, selectedByCategoryId, opts) {
    const previousByCategoryId = opts?.previousByCategoryId;
    const out = {};
    for (const cat of categories) {
      const chosenName = (selectedByCategoryId[cat.id] || "").trim();
      const match = findChoiceExact(cat.affiliations || [], chosenName);
      const prev = previousByCategoryId?.[cat.id];
      if (match) {
        out[cat.id] = match.id;
      } else if (prev && !chosenName) {
        out[cat.id] = null;
      }
    }
    return out;
  }
  async function ensureAffiliationChoice(hass, categoryId, name) {
    const cleaned = (name || "").trim();
    if (!cleaned || !categoryId) return null;
    await hass.callService("game_master", "create_affiliation", {
      category_id: categoryId,
      name: cleaned
    });
    const catalog = await hass.callWS({
      type: "game_master/get_affiliation_catalog"
    });
    const cat = (catalog.categories || []).find(
      (c) => String(c.id) === String(categoryId)
    );
    return findChoiceExact(cat?.affiliations || [], cleaned) || null;
  }

  // src/shared/combo.ts
  function comboStyles() {
    return window.McPanel.css`
    .combo {
      position: relative;
    }
    .combo-menu {
      position: absolute;
      z-index: 5;
      left: 0;
      right: 0;
      top: calc(100% + 2px);
      max-height: 220px;
      overflow-y: auto;
      margin: 0;
      padding: 4px 0;
      list-style: none;
      background: var(--mc-bg-secondary);
      border: 1px solid var(--mc-border-input);
      border-radius: var(--mc-radius-input);
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
    }
    .combo-menu li {
      padding: 8px 12px;
      font-size: 14px;
      cursor: pointer;
    }
    .combo-menu li:hover,
    .combo-menu li.active {
      background: color-mix(in srgb, var(--mc-accent) 14%, transparent);
    }
    .combo-menu li.note {
      color: var(--mc-text-secondary);
      font-size: 12px;
      cursor: default;
      background: transparent;
    }
  `;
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
  function options(value, items) {
    return items.map(
      ([v, label]) => window.McPanel.html`<option value=${v} .selected=${v === value}>
        ${label}
      </option>`
    );
  }

  // src/shared/band-desk.ts
  var STORAGE_KEY = "mc-registration-session";
  var PLAYER_CODE = /^[0-9]{4}$/;
  var MAX_CHOICES = 50;
  var FAILURES = {
    no_answer: "The station did not answer. Lift the band, place it again and check its code.",
    band_removed: "Not written: the band was lifted too soon. Place it again.",
    band_write_failed: "The band could not be written. Try again, or use another band.",
    no_event: "Not written: the station has no active event. Set one in Game Master.",
    bad_request: "Not written: the station refused the code.",
    pdn_removed: "The band is written, but the PDN was unplugged. Plug it in and write again.",
    pdn_write_failed: "The band is written, but the PDN did not take the player. Check it is on its Pairing Code screen and write again."
  };
  var PDN_FAILURES = {
    no_answer: "The station did not answer. Unplug the PDN and plug it in again.",
    band_removed: "Not written: a band was placed meanwhile, or the station needs newer firmware.",
    pdn_removed: "Not written: the PDN was unplugged. Plug it in again.",
    pdn_write_failed: "The PDN did not take the player. Check it is on its Pairing Code screen, then unplug it and plug it in again."
  };
  var CLEAR_FAILURES = {
    band_removed: "Not cleared: the band was lifted too soon. Place it again.",
    band_write_failed: "The band could not be cleared. Lift it, place it again and check its code.",
    bad_request: "Not cleared: the station needs newer firmware to clear bands."
  };
  function assignBlocker(session, withBand) {
    if (!session) return "Start a session under Band station first.";
    if (!session.station) return "Pick a station under Band station first.";
    if (session.presence !== "online") return `LDN ${session.station} is not online.`;
    if (session.write?.state === "pending") return "Wait for the current write.";
    const scan = session.scan;
    const band = Boolean(scan?.band_id);
    const pdn = scan?.pdn_state === "no_player";
    if (!withBand && band) return "Lift the band off the reader.";
    if (scan?.unreadable) return "Lift the band and place it again.";
    if (scan?.pdn_state === "has_player") {
      return `The PDN already has player ${scan.pdn_code}. Plug in one with no player.`;
    }
    if (withBand && !band && !pdn) return "Place a band and plug in a PDN.";
    if (withBand && !band) return "Place a band on the reader.";
    if (!pdn) return "Plug in a PDN on its Pairing Code screen.";
    return "";
  }
  var BandDesk = class extends window.McPanel.Base {
    constructor() {
      super();
      this._unsub = null;
      /** Moves on each subscribe, so an answer to an older one is dropped. */
      this._turn = 0;
      this._sync = new StaySynced(() => this._subscribe());
      this.players = [];
      this._state = null;
      this._sessionId = "";
      this._code = "";
      this._query = "";
      this._listOpen = false;
      this._marked = -1;
      this._busy = false;
    }
    static get properties() {
      return {
        ...super.properties,
        players: { attribute: false },
        _state: { state: true },
        _sessionId: { state: true },
        _code: { state: true },
        _query: { state: true },
        _listOpen: { state: true },
        _marked: { state: true },
        _busy: { state: true }
      };
    }
    static get styles() {
      return withLayout(
        super.styles,
        window.McPanel.css`
        :host {
          height: auto;
          overflow: visible;
          background: none;
          margin-bottom: 20px;
        }
        ${comboStyles()}
        select {
          width: auto;
          min-width: 150px;
        }
        .inline .combo {
          flex: 1 1 220px;
        }
        .combo-menu li {
          display: flex;
          justify-content: space-between;
          gap: 12px;
        }
        .combo-menu b {
          font-variant-numeric: tabular-nums;
        }
        .band {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
          gap: 20px;
          align-items: start;
        }
        .now {
          margin: 0;
          font-size: 18px;
          overflow-wrap: anywhere;
        }
        .ok {
          color: var(--mc-color-ok);
        }
        .err {
          color: var(--mc-color-err);
        }
      `
      );
    }
    async _boot() {
      try {
        this._sessionId = localStorage.getItem(STORAGE_KEY) || "";
      } catch {
        this._sessionId = "";
      }
      await this._sync.start(this.hass);
    }
    connectedCallback() {
      super.connectedCallback();
      if (this.hasUpdated) this.requestUpdate("hass", null);
    }
    disconnectedCallback() {
      super.disconnectedCallback();
      this._sync.stop();
      this._turn += 1;
      this._drop();
    }
    /** Leave the subscription. The connection it was on may be gone already. */
    _drop() {
      const unsub = this._unsub;
      this._unsub = null;
      void (async () => unsub?.())().catch(() => {
      });
    }
    _errText(err) {
      return err?.message || String(err);
    }
    async _subscribe() {
      const turn = ++this._turn;
      this._drop();
      try {
        const unsub = await this.hass.connection.subscribeMessage(
          (msg) => {
            if (turn === this._turn) this._show(msg);
          },
          {
            type: "registration/subscribe_stations",
            session_id: this._sessionId || null
          }
        );
        if (turn === this._turn) this._unsub = unsub;
        else unsub();
        if (this._feedbackMsg.startsWith("Stations: ")) this._clearFeedback();
        return true;
      } catch (err) {
        if (turn !== this._turn) return true;
        this._feedback("Stations: " + this._errText(err), "err");
        return false;
      }
    }
    _show(state) {
      const before = this._state?.session?.write;
      const write = state.session?.write;
      this._state = state;
      if (write && !write.auto && before?.state === "pending" && write.state !== "pending" && write.state !== "done") {
        this.offer(write.player_code);
      }
      this.dispatchEvent(new CustomEvent("mc-desk", { detail: state.session }));
    }
    /** Put a code in the box, unless the operator is typing another. */
    offer(code) {
      if (!this._code && !this._query) this._code = code;
    }
    async _open(sessionId) {
      this._sessionId = sessionId;
      this._pick("");
      try {
        localStorage.setItem(STORAGE_KEY, sessionId);
      } catch {
      }
      await this._subscribe();
    }
    /** Run one command; true when it worked. */
    async _run(command, data) {
      this._busy = true;
      try {
        const result = await this.hass.callWS({
          type: `registration/${command}`,
          ...data
        });
        this._clearFeedback();
        return result || {};
      } catch (err) {
        this._feedback(this._errText(err), "err");
        return null;
      } finally {
        this._busy = false;
      }
    }
    async _start() {
      const result = await this._run("start_session", {});
      if (result?.session_id) await this._open(result.session_id);
    }
    async _end(session) {
      if (!window.confirm(`End ${session.label} and free its station?`)) return;
      if (await this._run("end_session", { session_id: session.id })) {
        await this._open("");
      }
    }
    async _assign(session, select) {
      const id = select.value;
      const holder = this._state?.stations.find((s) => s.id === id)?.session_id;
      const inUse = Boolean(holder && holder !== session.id);
      if (inUse) {
        const other = this._state?.sessions.find((s) => s.id === holder)?.label;
        if (!window.confirm(`LDN ${id} is in use by ${other}. Take it?`)) {
          select.value = session.station || "";
          return;
        }
      }
      const done = await this._run("assign_station", {
        session_id: session.id,
        station: id || null,
        take: inUse
      });
      if (!done) select.value = session.station || "";
    }
    async _write(session) {
      const code = this._chosen();
      if (!session.scan || !code) return;
      const done = await this._run("write_band", {
        session_id: session.id,
        scan_id: session.scan.scan_id,
        player_code: code
      });
      if (done) this._pick("");
    }
    async _clear(session) {
      const scan = session.scan;
      if (!scan) return;
      const name = scan.current_event ? this._playerName(scan.player_code) : "";
      const who = name ? `${scan.player_code} (${name})` : scan.player_code;
      if (!window.confirm(
        `Clear player code ${who} from this band? The player stays on the roster.`
      )) {
        return;
      }
      await this._run("clear_band", {
        session_id: session.id,
        scan_id: scan.scan_id
      });
    }
    /** Hold this player's code, or nothing, and close the list. */
    _pick(code) {
      this._code = code;
      this._query = "";
      this._listOpen = false;
      this._marked = -1;
    }
    /** The code to write: the player picked, or four digits typed in full. */
    _chosen() {
      const typed = this._query.trim();
      return this._code || (PLAYER_CODE.test(typed) ? typed : "");
    }
    /** Players with every typed word in their name or code, by name. */
    _choices() {
      const words = this._query.toLowerCase().split(/[\s·]+/).filter(Boolean);
      return this.players.filter((p) => {
        if (!PLAYER_CODE.test(p.pdn_code || "")) return false;
        const text = `${p.name || ""} ${p.pdn_code}`.toLowerCase();
        return words.every((word) => text.includes(word));
      }).sort((a, b) => (a.name || "").localeCompare(b.name || ""));
    }
    _onKey(e, choices) {
      if (e.key === "Escape") {
        this._listOpen = false;
        this._marked = -1;
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const step = e.key === "ArrowDown" ? 1 : -1;
        this._listOpen = true;
        this._marked = Math.max(
          0,
          Math.min(choices.length - 1, this._marked + step)
        );
        void this.updateComplete.then(
          () => this.renderRoot.querySelector(".combo-menu .active")?.scrollIntoView?.({ block: "nearest" })
        );
      } else if (e.key === "Enter" && this._listOpen) {
        const only = choices.length === 1 && !this._chosen() ? choices[0] : null;
        const player = choices[this._marked] || only;
        if (player || !this._chosen()) e.preventDefault();
        if (player) this._pick(player.pdn_code);
      }
    }
    /** Codes are per event, so a name is only sure for the active one. */
    _playerName(code) {
      return this.players.find((p) => p.pdn_code === code)?.name || "";
    }
    _stationName(s) {
      const label = s.label ? ` \xB7 ${s.label}` : "";
      const holder = s.session_id && s.session_id !== this._sessionId ? this._state?.sessions.find((x) => x.id === s.session_id)?.label : "";
      const notes = [s.presence === "online" ? "" : s.presence, holder].filter(Boolean).join(", ");
      return `LDN ${s.id}${label}${notes ? ` (${notes})` : ""}`;
    }
    /** What the operator should do now, or null when a readable band is there. */
    _prompt(session) {
      if (!session.station) {
        return this._state?.stations.length ? "Pick a station." : "No stations have connected yet.";
      }
      if (session.presence !== "online") {
        return `LDN ${session.station} is not online. Check its power. It carries on here when it reconnects.`;
      }
      const scan = session.scan;
      if (!scan) {
        return "Place a band on the reader. If one is already there, lift it and place it again.";
      }
      if (!scan.band_id) return "Place a band on the reader.";
      if (scan.unreadable) {
        return "This band could not be read. Lift it and place it again.";
      }
      return null;
    }
    _pdnText(scan) {
      if (scan.pdn_state === "no_player") return "Ready, no player";
      if (scan.pdn_state === "has_player") {
        return `Already has player ${scan.pdn_code}`;
      }
      return "Not connected";
    }
    _writeStatus(session) {
      const html = window.McPanel.html;
      const write = session.write;
      if (!write) return "";
      const pdnOnly = write.auto || !write.write_band;
      if (write.clear && write.state === "pending") {
        return html`<p class="hint" role="status">
        Clearing the band. Keep it on the reader.
      </p>`;
      }
      if (write.clear && write.state === "done") {
        return html`<p class="ok" role="status">The band is cleared.</p>`;
      }
      if (write.state === "pending") {
        return html`<p class="hint" role="status">
        Writing ${write.player_code}${pdnOnly ? " to the PDN" : ""}.
        ${!write.write_band ? "Keep the PDN plugged in." : write.write_pdn ? "Keep the band on the reader and the PDN plugged in." : "Keep the band on the reader."}
      </p>`;
      }
      if (write.state === "done") {
        return html`<p class="ok" role="status">
        ${write.player_code} written to
        ${pdnOnly ? "the PDN" : write.write_pdn ? "the band and the PDN" : "the band"}.
      </p>`;
      }
      return html`<p class="err" role="alert">
      ${write.error || write.clear && CLEAR_FAILURES[write.state] || pdnOnly && PDN_FAILURES[write.state] || FAILURES[write.state] || `The write ended as "${write.state}".`}
    </p>`;
    }
    _codeForm(session, button) {
      const html = window.McPanel.html;
      const code = this._chosen();
      const name = this._playerName(code);
      const matches = this._listOpen ? this._choices() : [];
      const choices = matches.slice(0, MAX_CHOICES);
      const pending = session.write?.state === "pending";
      const target = !session.scan?.band_id ? "the PDN" : session.scan.pdn_state === "no_player" ? "the band and the PDN" : "the band";
      return html`<form
      @submit=${(e) => {
        e.preventDefault();
        void this._write(session);
      }}
    >
      <label for="code">Player to write</label>
      <div class="inline">
        <div class="combo">
          <input
            id="code"
            type="text"
            role="combobox"
            autocomplete="off"
            aria-autocomplete="list"
            aria-controls="players"
            aria-expanded=${this._listOpen ? "true" : "false"}
            aria-activedescendant=${this._marked >= 0 ? `player-${this._marked}` : ""}
            placeholder="Search by name or code"
            .value=${this._code ? [name, this._code].filter(Boolean).join(" \xB7 ") : this._query}
            @focus=${(e) => e.target.select()}
            @click=${() => {
        this._listOpen = true;
      }}
            @input=${(e) => {
        this._pick("");
        this._query = e.target.value;
        this._listOpen = true;
      }}
            @keydown=${(e) => this._onKey(e, choices)}
            @blur=${() => {
        this._listOpen = false;
        this._marked = -1;
      }}
          />
          ${this._listOpen ? html`<ul
                id="players"
                class="combo-menu"
                role="listbox"
                @mousedown=${(e) => e.preventDefault()}
              >
                ${choices.map(
        (p, i) => html`<li
                    id=${`player-${i}`}
                    role="option"
                    aria-selected=${i === this._marked ? "true" : "false"}
                    class=${i === this._marked ? "active" : ""}
                    @click=${() => this._pick(p.pdn_code)}
                  >
                    <span>${p.name || "No name"}</span><b>${p.pdn_code}</b>
                  </li>`
      )}
                ${matches.length > choices.length ? html`<li class="note">
                      ${matches.length - choices.length} more. Keep typing.
                    </li>` : ""}
                ${matches.length ? "" : html`<li class="note">No active player matches.</li>`}
              </ul>` : ""}
        </div>
        <button
          type="submit"
          class="btn-primary"
          ?disabled=${!code || pending || this._busy}
        >
          ${button}
        </button>
      </div>
      <p class="hint">
        ${code ? name ? `Writes ${name}, player ${code}, to ${target}.` : `No player on the roster has the code ${code}.` : `This only writes ${target}. The server does not link bands to players yet.`}
      </p>
      ${this._writeStatus(session)}
    </form>`;
    }
    /**
     * One layout for every state, so a scan changes what it shows, not the page:
     * the write form keeps its place, focus and typing.
     */
    _bandView(session) {
      const html = window.McPanel.html;
      const prompt = this._prompt(session);
      const pdn = session.presence === "online" ? session.scan : null;
      let info;
      let form = null;
      if (!prompt) {
        const scan = session.scan;
        const onBand = scan.player_code;
        const name = scan.current_event ? this._playerName(onBand) : "";
        info = html`<p class="now">
          ${onBand ? `Player code ${onBand}` : "This band has no player code"}
        </p>
        <dl style="margin-top:12px">
          <dt>Player</dt>
          <dd>${name || "\u2014"}</dd>
          <dt>Event</dt>
          <dd>
            ${!onBand ? "\u2014" : scan.current_event ? "This event" : "Another event"}
          </dd>
          <dt>Band ID</dt>
          <dd>${scan.band_id}</dd>
          <dt>PDN</dt>
          <dd>${this._pdnText(scan)}</dd>
        </dl>
        ${onBand && scan.pdn_state === "absent" ? html`<button
              type="button"
              class="btn-danger"
              style="margin-top:12px"
              ?disabled=${session.write?.state === "pending" || this._busy}
              @click=${() => this._clear(session)}
            >
              Clear band
            </button>` : ""}`;
        form = this._codeForm(
          session,
          scan.pdn_state === "no_player" ? "Write band and PDN" : onBand ? "Replace code" : "Write band"
        );
      } else if (pdn && !pdn.band_id && pdn.pdn_state === "no_player") {
        info = html`<p class="now">The PDN is ready</p>
        <p class="hint">Place a band on the reader, or write the PDN without one.</p>`;
        form = this._codeForm(session, "Write PDN only");
      } else {
        info = html`<p class="now">${prompt}</p>
        ${pdn ? html`<p class="hint">PDN: ${this._pdnText(pdn)}</p>` : ""}
        ${this._writeStatus(session)}`;
      }
      return html`<div class="band">
      <div>${info}</div>
      ${form ?? ""}
    </div>`;
    }
    render() {
      const html = window.McPanel.html;
      const state = this._state;
      if (!state) return this._feedbackTemplate();
      const session = state.session;
      return html`<section class="card" aria-label="Band station">
      <div class="card-top">
        <div class="card-header">Band station</div>
        ${this._feedbackTemplate()}
        ${state.ready && state.sessions.length ? html`<select
              aria-label="Desk session"
              @change=${(e) => void this._open(e.target.value)}
            >
              ${options(session?.id || "", [
        ["", "No session"],
        ...state.sessions.map((s) => [s.id, s.label])
      ])}
            </select>` : ""}
        ${session ? html`<select
                aria-label="Station"
                ?disabled=${this._busy}
                @change=${(e) => void this._assign(session, e.target)}
              >
                ${options(session.station || "", [
        ["", "No station"],
        ...state.stations.map((s) => [
          s.id,
          this._stationName(s)
        ])
      ])}
              </select>
              <button
                type="button"
                class="btn-ghost"
                ?disabled=${this._busy}
                @click=${() => this._end(session)}
              >
                End session
              </button>` : state.ready ? html`<button
                type="button"
                class="btn-primary"
                ?disabled=${this._busy}
                @click=${() => this._start()}
              >
                Start session
              </button>` : ""}
      </div>
      <div class="card-body">
        ${!state.ready ? html`<p class="hint">
              Stations are unavailable because Home Assistant is not connected to
              MQTT.
            </p>` : session ? this._bandView(session) : html`<p class="hint">
                Start a session to read and write bands at this desk.
              </p>`}
      </div>
    </section>`;
    }
  };
  if (!customElements.get("mc-band-desk")) {
    customElements.define("mc-band-desk", BandDesk);
  }

  // src/shared/players.ts
  function playerRole(player) {
    if (!player) return "neither";
    const r = String(player.mode || player.role || "").toLowerCase();
    if (r === "hunter") return "hunter";
    if (r === "bounty") return "bounty";
    if (["unassigned", "gbn", "neither", "other", "custom"].includes(r)) return "neither";
    const team = String(player.team_name || "").toLowerCase();
    if (team.includes("hunter")) return "hunter";
    if (team.includes("bounty")) return "bounty";
    if (player.hunter === 1) return "hunter";
    if (player.hunter === 2) return "bounty";
    return "neither";
  }

  // src/panels/registration-panel.ts
  var PLAYER_NAME_MAX = 32;
  var ROSTER_ERROR = "Could not load roster: ";
  var RegistrationPanel = class extends window.McPanel.Base {
    constructor() {
      super();
      /**
       * This desk's session, as the band station shows it. Not reactive: it changes
       * with every scan, and only `_blockers` shows on this panel.
       */
      this._desk = null;
      this._checkTimer = null;
      this._factionBlurTimer = null;
      this._editPrevAff = {};
      this._sync = new StaySynced(() => this._loadAll());
      this._rosterUnsub = null;
      /** Moves on each roster subscribe, so an answer to an older one is dropped. */
      this._rosterTurn = 0;
      this._roster = [];
      this._postersByPlayer = {};
      this._search = "";
      this._nameStatus = "";
      this._fName = "";
      this._fEmail = "";
      this._highlightName = "";
      this._activeEventId = null;
      this._activeEvent = null;
      this._teams = [];
      this._catalog = emptyCatalog();
      this._fAffByCat = {};
      this._factionOpenId = "";
      this._editId = "";
      this._editTeamId = "";
      this._editActive = true;
      this._blockers = [assignBlocker(null, true), assignBlocker(null, false)];
      this._saving = false;
    }
    static get properties() {
      return {
        ...super.properties,
        _roster: { state: true },
        _postersByPlayer: { state: true },
        _search: { state: true },
        _nameStatus: { state: true },
        _fName: { state: true },
        _fEmail: { state: true },
        _highlightName: { state: true },
        _activeEventId: { state: true },
        _activeEvent: { state: true },
        _teams: { state: true },
        _catalog: { state: true },
        _fAffByCat: { state: true },
        _factionOpenId: { state: true },
        _editId: { state: true },
        _editTeamId: { state: true },
        _editActive: { state: true },
        _blockers: { state: true },
        _saving: { state: true }
      };
    }
    static get styles() {
      return withLayout(
        super.styles,
        window.McPanel.css`
        .wrap {
          max-width: 1700px;
        }
        .layout {
          grid-template-columns: 340px minmax(0, 1fr);
        }
        .side {
          padding: 16px;
        }
        .side .hint {
          margin: 4px 0;
        }
        .event {
          margin-bottom: 16px;
          padding-bottom: 14px;
          border-bottom: 1px solid var(--mc-border-subtle);
        }
        .event b {
          display: block;
          margin-top: 6px;
          font-size: 16px;
        }
        .name-status {
          margin: 4px 0;
          font-size: 13px;
        }
        .name-status.available {
          color: var(--mc-color-ok);
        }
        .name-status.taken {
          color: var(--mc-color-err);
        }
        ${comboStyles()}
        /* Create player across the top, the two assign buttons side by side. */
        .create {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 8px;
          width: 100%;
        }
        .create-main {
          grid-column: 1 / -1;
        }
        .create button {
          width: 100%;
          white-space: nowrap;
        }
        .stats {
          display: grid;
          grid-template-columns: 340px minmax(0, 1fr);
          gap: 20px;
          margin-bottom: 20px;
        }
        .stat-value {
          display: block;
          margin-top: 8px;
          font-size: 40px;
          line-height: 1;
          font-variant-numeric: tabular-nums;
        }
        .meter-labels {
          display: flex;
          justify-content: space-between;
          gap: 12px;
          margin-top: 12px;
          font-size: 14px;
          font-variant-numeric: tabular-nums;
        }
        .meter-labels b {
          font-size: 20px;
        }
        .swatch {
          display: inline-block;
          width: 10px;
          height: 10px;
          margin-right: 6px;
          border-radius: 2px;
        }
        /* Each side drifts through its own colours: bounties blue and green,
           hunters red and orange. */
        .swatch.bounty,
        .seg.bounty {
          background: linear-gradient(90deg, #1e90ff, #00d68f, #1e90ff);
        }
        .swatch.hunter,
        .seg.hunter {
          background: linear-gradient(90deg, #ff3b30, #ff9500, #ff3b30);
        }
        .swatch.bounty,
        .seg.bounty,
        .swatch.hunter,
        .seg.hunter {
          background-size: 200% 100%;
          animation: side-shift 6s linear infinite;
        }
        .seg.hunter,
        .swatch.hunter {
          animation-direction: reverse;
        }
        @keyframes side-shift {
          from {
            background-position: 0% 0;
          }
          to {
            background-position: 200% 0;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .swatch,
          .seg {
            animation: none;
          }
        }
        .meter {
          position: relative;
          display: flex;
          gap: 2px;
          height: 14px;
          margin-top: 8px;
          border-radius: 4px;
          overflow: hidden;
          background: var(--mc-bg-secondary);
        }
        .seg {
          min-width: 0;
          transition: flex-grow 0.4s ease;
        }
        .meter-mid {
          position: absolute;
          top: -3px;
          bottom: -3px;
          left: 50%;
          width: 2px;
          margin-left: -1px;
          background: var(--mc-text-primary);
          opacity: 0.6;
        }
        .roster {
          max-height: calc(100vh - 230px);
          min-height: 240px;
          overflow: auto;
          margin-top: 12px;
        }
        th {
          position: sticky;
          top: 0;
          z-index: 1;
          background: var(--mc-bg-card);
        }
        td.wide {
          white-space: normal;
          min-width: 180px;
        }
        tr.selected {
          background: color-mix(in srgb, var(--mc-accent) 14%, transparent);
        }
        tr.inactive td {
          color: var(--mc-text-secondary);
        }
        .status {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .aff {
          display: inline-block;
          margin: 2px 4px 2px 0;
          padding: 2px 8px;
          border: 1px solid var(--mc-border-input);
          border-radius: 4px;
          font-size: 12px;
          white-space: nowrap;
        }
        .aff span {
          color: var(--mc-text-secondary);
        }
        .poster-thumb {
          width: 56px;
          height: 32px;
          margin-right: 6px;
          object-fit: cover;
          vertical-align: middle;
          background: #000;
        }
        @media (max-width: 1000px) {
          .layout {
            grid-template-columns: minmax(0, 1fr);
          }
          .side {
            position: static;
            max-height: none;
          }
          .stats {
            grid-template-columns: minmax(0, 1fr);
          }
        }
      `
      );
    }
    connectedCallback() {
      super.connectedCallback();
      if (this.hasUpdated) this.requestUpdate("hass", null);
    }
    disconnectedCallback() {
      this._sync.stop();
      this._rosterTurn += 1;
      this._dropRoster();
      if (this._checkTimer) {
        clearTimeout(this._checkTimer);
        this._checkTimer = null;
      }
      super.disconnectedCallback();
    }
    _token() {
      return this.hass?.auth?.data?.access_token || "";
    }
    _formatErr(err) {
      if (err == null) return "unknown error";
      if (typeof err === "string") return err;
      const e = err;
      if (typeof e.error === "object" && e.error?.message) return e.error.message;
      if (typeof e.error === "string") return e.error;
      return e.message || e.code || JSON.stringify(err);
    }
    async _resolveAffiliationsPayload(selected, previous) {
      await this._loadCatalog();
      for (const cat of this._catalog.categories || []) {
        if (!isFactionCategory(cat.name)) continue;
        const typed = (selected[cat.id] || "").trim();
        if (!typed) continue;
        if (findChoiceExact(cat.affiliations || [], typed)) continue;
        if (!this.hass) continue;
        await ensureAffiliationChoice(this.hass, cat.id, typed);
        await this._loadCatalog();
      }
      return buildAffiliationsPayload(
        this._catalog.categories || [],
        selected,
        { previousByCategoryId: previous }
      );
    }
    _formPayload() {
      const payload = {
        name: this._fName.trim()
      };
      const email = this._fEmail.trim();
      if (email) payload.email = email;
      return payload;
    }
    /** Prefill create-mode affiliation dropdowns from HA catalog defaults. */
    _applyCreateDefaults() {
      this._fAffByCat = defaultsByCategoryId(this._catalog.categories || []);
    }
    _clearForm() {
      this._fName = "";
      this._fEmail = "";
      this._nameStatus = "";
      this._editId = "";
      this._editTeamId = "";
      this._editActive = true;
      this._editPrevAff = {};
      this._factionOpenId = "";
      this._applyCreateDefaults();
      if (this._checkTimer) {
        clearTimeout(this._checkTimer);
        this._checkTimer = null;
      }
      if (this._factionBlurTimer) {
        clearTimeout(this._factionBlurTimer);
        this._factionBlurTimer = null;
      }
    }
    _onNameInput(value) {
      this._fName = value.slice(0, PLAYER_NAME_MAX);
      if (this._checkTimer) clearTimeout(this._checkTimer);
      this._checkTimer = setTimeout(() => this._checkName(this._fName), 300);
    }
    _checkName(name) {
      const trimmed = name.trim();
      if (!trimmed) {
        this._nameStatus = "";
        return;
      }
      const needle = trimmed.toLowerCase();
      const editingId = this._editId ? String(this._editId) : "";
      const clash = this._roster.find(
        (p) => (p.name || "").trim().toLowerCase() === needle && (!editingId || String(p.id ?? "") !== editingId)
      );
      this._nameStatus = clash ? "taken" : "available";
    }
    _filteredRoster() {
      const term = this._search.trim().toLowerCase();
      if (!term) return this._roster;
      return this._roster.filter(
        (p) => String(p.id ?? "").toLowerCase().includes(term) || String(p.name ?? "").toLowerCase().includes(term) || String(p.pdn_code ?? "").toLowerCase().includes(term) || String(p.email ?? "").toLowerCase().includes(term)
      );
    }
    _teamOf(p) {
      const name = (p.team_name || "").trim();
      if (name) return name;
      if (p.team_id) return String(p.team_id);
      return "Unassigned";
    }
    _activeOf(p) {
      return p.active === false ? "Inactive" : "Active";
    }
    _formatCreated(value) {
      if (!value) return "";
      try {
        const d = new Date(value);
        if (Number.isNaN(d.getTime())) return value;
        return d.toLocaleString();
      } catch {
        return value;
      }
    }
    _activeLabel() {
      const fromActive = (this._activeEvent?.name || "").trim();
      if (fromActive) return fromActive;
      if (this._activeEventId) {
        return this._activeEventId;
      }
      return "None";
    }
    async _boot() {
      await this._sync.start(this.hass);
    }
    /** True when the roster loaded. What does not load keeps what it had. */
    async _loadAll() {
      const [loaded] = await Promise.all([
        this._followRoster(),
        this._loadActiveEvent(),
        this._loadPosters()
      ]);
      await this._loadTeams();
      await this._loadCatalog();
      return loaded;
    }
    async _loadTeams() {
      try {
        const result = await this.hass.callWS({
          type: "registration/get_teams",
          event_id: this._activeEventId || void 0
        });
        this._teams = result?.teams ?? [];
      } catch (_) {
      }
    }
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
        const eventChanged = Boolean(prevEvent) && Boolean(next.event_id) && String(prevEvent) !== String(next.event_id);
        this._catalog = next;
        if (eventChanged) {
          this._editPrevAff = {};
          if (!this._editId) this._applyCreateDefaults();
        } else if (!this._editId && Object.keys(this._fAffByCat).length === 0) {
          this._applyCreateDefaults();
        }
      } catch (_) {
      }
    }
    async _loadPosters() {
      try {
        const headers = { "cache-control": "no-store" };
        if (this._token()) headers.Authorization = `Bearer ${this._token()}`;
        const q = this._activeEventId ? `?event_id=${encodeURIComponent(this._activeEventId)}` : "";
        const resp = await fetch(`/api/gbn/proxy/api/posters${q}`, {
          headers,
          credentials: "same-origin",
          cache: "no-store"
        });
        if (!resp.ok) return;
        const list = await resp.json();
        if (!Array.isArray(list)) return;
        const map = {};
        for (const p of list) {
          const id = String(p.player_id || "");
          if (id) map[id] = p;
        }
        this._postersByPlayer = map;
      } catch (_) {
      }
    }
    /**
     * Follow the roster Home Assistant refreshes from MCS, so players created or
     * changed anywhere else show here too. Run again on every return to the page.
     */
    async _followRoster() {
      const turn = ++this._rosterTurn;
      this._dropRoster();
      try {
        const unsub = await this.hass.connection.subscribeMessage(
          (msg) => {
            if (turn === this._rosterTurn) this._showRoster(msg);
          },
          { type: "registration/subscribe_roster" }
        );
        if (turn === this._rosterTurn) this._rosterUnsub = unsub;
        else unsub();
        return true;
      } catch (err) {
        if (turn !== this._rosterTurn) return true;
        this._feedback(ROSTER_ERROR + this._formatErr(err), "err");
        return false;
      }
    }
    /** Leave the roster subscription. The connection it was on may be gone already. */
    _dropRoster() {
      const unsub = this._rosterUnsub;
      this._rosterUnsub = null;
      void (async () => unsub?.())().catch(() => {
      });
    }
    _showRoster(result) {
      this._roster = result?.players ?? [];
      if (this._fName.trim()) this._checkName(this._fName);
      if (this._feedbackMsg.startsWith(ROSTER_ERROR)) this._clearFeedback();
    }
    async _loadRoster() {
      try {
        this._showRoster(
          await this.hass.callWS({
            type: "registration/get_roster"
          })
        );
        return true;
      } catch (err) {
        this._feedback(ROSTER_ERROR + this._formatErr(err), "err");
        return false;
      }
    }
    async _loadActiveEvent() {
      try {
        const result = await this.hass.callWS({ type: "registration/get_active_event" });
        this._activeEventId = result?.active_event_id ?? null;
        this._activeEvent = result?.event ?? null;
      } catch (_) {
      }
    }
    _posterCell(player) {
      const html = window.McPanel.html;
      const poster = this._postersByPlayer[String(player.id)] || null;
      if (!poster) {
        return "\u2014";
      }
      const href = poster.poster_url || "";
      const video = poster.video_url || "";
      if (video) {
        return html`<a href=${href} target="_blank" rel="noopener" title="Open poster">
        <video class="poster-thumb" src=${video} muted playsinline></video>
        open
      </a>`;
      }
      return html`<a href=${href} target="_blank" rel="noopener">open</a>`;
    }
    _openFactionMenu(catId) {
      if (this._factionBlurTimer) {
        clearTimeout(this._factionBlurTimer);
        this._factionBlurTimer = null;
      }
      this._factionOpenId = catId;
    }
    _scheduleCloseFactionMenu(catId) {
      if (this._factionBlurTimer) clearTimeout(this._factionBlurTimer);
      this._factionBlurTimer = setTimeout(() => {
        if (this._factionOpenId === catId) this._factionOpenId = "";
        this._factionBlurTimer = null;
      }, 150);
    }
    /** Dropdown (or Faction combobox) for one category — one selection each. */
    _affField(cat, value, onChange) {
      const html = window.McPanel.html;
      const choices = cat.affiliations || [];
      const label = cat.name || "Affiliation";
      if (isFactionCategory(cat.name)) {
        const open = this._factionOpenId === cat.id;
        const filtered = filterChoices(choices, value);
        const exact = findChoiceExact(choices, value);
        const typed = (value || "").trim();
        const showCreateHint = Boolean(typed) && !exact;
        return html`
        <label for=${`aff-${cat.id}`}>${label}</label>
        <div class="combo">
          <input
            id=${`aff-${cat.id}`}
            type="text"
            autocomplete="off"
            role="combobox"
            aria-expanded=${open ? "true" : "false"}
            aria-autocomplete="list"
            placeholder=${choices.length ? "Click to pick or type a new faction\u2026" : "Type a new faction\u2026"}
            .value=${value}
            @focus=${() => this._openFactionMenu(cat.id)}
            @click=${() => this._openFactionMenu(cat.id)}
            @input=${(e) => {
          onChange(e.target.value);
          this._openFactionMenu(cat.id);
        }}
            @keydown=${(e) => {
          if (e.key === "Escape") this._factionOpenId = "";
          if (e.key === "ArrowDown") this._openFactionMenu(cat.id);
        }}
            @blur=${() => this._scheduleCloseFactionMenu(cat.id)}
          />
          ${open ? html`<ul class="combo-menu" role="listbox">
                ${filtered.length === 0 && !showCreateHint ? html`<li class="note">
                      ${choices.length ? "No matching factions" : "No factions yet \u2014 type a name to create one"}
                    </li>` : filtered.map(
          (c) => html`<li
                        role="option"
                        class=${exact?.id === c.id ? "active" : ""}
                        @mousedown=${(e) => {
            e.preventDefault();
            onChange(c.name || "");
            this._factionOpenId = "";
          }}
                      >
                        ${c.name}
                      </li>`
        )}
                ${showCreateHint ? html`<li class="note">
                      Press Create/Save to add "${typed}" as a new faction
                    </li>` : ""}
              </ul>` : ""}
        </div>
      `;
      }
      const active = findChoiceExact(choices, value)?.name || "";
      return html`
      <label for=${`aff-${cat.id}`}>${label}</label>
      ${choices.length === 0 ? html`<p class="hint">No choices yet. Add them in Game Master.</p>` : html`<select
            id=${`aff-${cat.id}`}
            @change=${(e) => {
        onChange(e.target.value);
      }}
          >
            ${options(active, [
        ["", "Select\u2026"],
        ...choices.map((c) => [
          c.name || "",
          c.name || ""
        ])
      ])}
          </select>`}
    `;
    }
    _affiliationChips(affiliations) {
      const html = window.McPanel.html;
      const rows = (affiliations || []).filter(
        (a) => (a.affiliation_name || "").trim()
      );
      if (!rows.length) return "\u2014";
      return html`${rows.map(
        (a) => html`<span class="aff"
        ><span>${(a.category_name || "Category").trim()}</span> ${(a.affiliation_name || "").trim()}</span
      >`
      )}`;
    }
    async _syncNow() {
      try {
        await this.hass.callService("registration", "sync_now", {});
        this._feedback("Syncing\u2026", "ok");
        setTimeout(async () => {
          await this._loadAll();
        }, 800);
      } catch (err) {
        this._feedback("Sync failed: " + this._formatErr(err), "err");
      }
    }
    _beginEdit(p) {
      this._editId = String(p.id ?? "");
      this._fName = (p.name || "").slice(0, PLAYER_NAME_MAX);
      this._fEmail = p.email || "";
      this._editTeamId = p.team_id ? String(p.team_id) : "";
      this._editActive = p.active !== false;
      this._nameStatus = "";
      const map = {};
      const prev = {};
      for (const cat of this._catalog.categories || []) {
        const assigned = playerAssignmentForCategory(p.affiliations, cat);
        map[cat.id] = assigned;
        const match = findChoiceExact(cat.affiliations || [], assigned);
        if (match) prev[cat.id] = match.id;
      }
      this._fAffByCat = map;
      this._editPrevAff = prev;
      this._checkName(this._fName);
    }
    _cancelEdit() {
      this._clearForm();
    }
    async _saveEdit() {
      if (!this._editId) return;
      const name = this._fName.trim();
      if (!name) {
        this._feedback("Enter a name", "warn");
        return;
      }
      if (name.length > PLAYER_NAME_MAX) {
        this._feedback(`Name must be at most ${PLAYER_NAME_MAX} characters`, "warn");
        return;
      }
      this._checkName(name);
      if (this._nameStatus === "taken") {
        this._feedback("Pick an unused name", "warn");
        return;
      }
      const payload = {
        player_id: this._editId,
        name,
        active: this._editActive
      };
      const email = this._fEmail.trim();
      if (email) payload.email = email;
      else payload.clear_email = true;
      if (this._editTeamId) payload.team_id = this._editTeamId;
      else payload.clear_team = true;
      try {
        const affiliations = await this._resolveAffiliationsPayload(
          { ...this._fAffByCat },
          this._editPrevAff
        );
        if (Object.keys(affiliations).length) {
          payload.affiliations = affiliations;
        }
        await this.hass.callService("registration", "update_player", payload);
        this._feedback(`Updated ${name}`, "ok");
        this._clearForm();
        await this.hass.callService("registration", "sync_now", {});
        await this._loadRoster();
        await this._loadCatalog();
        if (!this._editId) this._applyCreateDefaults();
      } catch (err) {
        this._feedback("Update failed: " + this._formatErr(err), "err");
      }
    }
    async _deactivatePlayer(p) {
      const id = String(p.id ?? "");
      if (!id) return;
      const label = p.name || id;
      if (!window.confirm(`Deactivate ${label}? They stay on the roster as inactive.`)) {
        return;
      }
      try {
        await this.hass.callService("registration", "delete_player", {
          player_id: id
        });
        this._feedback(`Deactivated ${label}`, "ok");
        if (this._editId === id) this._cancelEdit();
        await this.hass.callService("registration", "sync_now", {});
        await this._loadRoster();
      } catch (err) {
        this._feedback("Deactivate failed: " + this._formatErr(err), "err");
      }
    }
    /** Create the player; `assign` also writes them to what is on the desk. */
    async _savePlayer(assign = "") {
      if (this._saving) return;
      this._saving = true;
      try {
        await this._createPlayer(assign ? this._desk : null, assign);
      } finally {
        this._saving = false;
      }
    }
    async _createPlayer(desk, target) {
      const payload = this._formPayload();
      if (!payload.name) {
        this._feedback("Enter a name", "warn");
        return;
      }
      if (payload.name.length > PLAYER_NAME_MAX) {
        this._feedback(`Name must be at most ${PLAYER_NAME_MAX} characters`, "warn");
        return;
      }
      this._checkName(payload.name);
      if (this._nameStatus === "taken") {
        this._feedback("Pick an unused name", "warn");
        return;
      }
      if (!this._activeEventId) {
        this._feedback(
          "No active event. Create or set one in Game Master",
          "err"
        );
        return;
      }
      const held = desk?.scan?.current_event ? desk.scan.player_code : "";
      if (held) {
        const holder = this._livePlayers().find((p) => p.pdn_code === held)?.name;
        const who = holder ? `${holder} (${held})` : `player ${held}`;
        if (!window.confirm(`This band is registered to ${who}. Replace it?`)) return;
      }
      try {
        const affiliations = await this._resolveAffiliationsPayload({
          ...this._fAffByCat
        });
        if (Object.keys(affiliations).length) {
          payload.affiliations = affiliations;
        }
        if (desk?.scan) {
          const made = await this.hass.callWS({
            type: "registration/create_and_write",
            session_id: desk.id,
            scan_id: desk.scan.scan_id,
            player: payload,
            write_band: target !== "PDN"
          });
          this._highlightName = made.name;
          this._clearForm();
          const who = `Registered ${made.name} \u2014 PDN ${made.pdn_code || "unknown"}`;
          if (made.error) {
            this._feedback(
              `${who}, but not written to the ${target}: ${made.error}. Write the code from Band station.`,
              "warn"
            );
            const station = this.renderRoot.querySelector("mc-band-desk");
            station?.offer(made.pdn_code);
          } else {
            this._feedback(`${who}. Writing the ${target}.`, "ok");
          }
          await this._loadRoster();
          return;
        }
        await this.hass.callService("registration", "register_player", payload);
        this._highlightName = payload.name;
        this._feedback(`Registered ${payload.name}`, "ok");
        this._clearForm();
        await this.hass.callService("registration", "sync_now", {});
        await this._loadRoster();
        await this._loadCatalog();
        if (!this._editId) this._applyCreateDefaults();
        const match = this._roster.find(
          (p) => (p.name || "").trim().toLowerCase() === this._highlightName.trim().toLowerCase()
        );
        if (match?.pdn_code) {
          this._feedback(
            `Registered ${match.name} \u2014 PDN ${match.pdn_code}`,
            "ok"
          );
        }
      } catch (err) {
        const msg = this._formatErr(err);
        this._feedback("Register failed: " + msg, "err");
      }
    }
    _formCard() {
      const html = window.McPanel.html;
      const cats = this._catalog.categories || [];
      const editing = Boolean(this._editId);
      const [blocker, pdnBlocker] = this._blockers;
      return html`<section class="card side" aria-label="Player form">
      <div class="event">
        <div class="card-header">Active event</div>
        <b>${this._activeLabel()}</b>
        <p class="hint">
          ${this._activeEventId ? "Change it in Game Master." : "Create or set one in Game Master before registering players."}
        </p>
      </div>

      <div class="card-header">${editing ? "Edit player" : "Register player"}</div>
      <label for="f-name">Name</label>
      <input
        id="f-name"
        type="text"
        maxlength=${PLAYER_NAME_MAX}
        autocomplete="off"
        .value=${this._fName}
        @input=${(e) => {
        this._onNameInput(e.target.value);
      }}
      />
      <p class="name-status ${this._nameStatus}" role="status">
        ${this._nameStatus === "available" ? "Name is available" : this._nameStatus === "taken" ? "Name is already in use" : html`<span class="hint">Up to ${PLAYER_NAME_MAX} characters</span>`}
      </p>
      <label for="f-email">Email (optional)</label>
      <input
        id="f-email"
        type="email"
        autocomplete="off"
        .value=${this._fEmail}
        @input=${(e) => {
        this._fEmail = e.target.value;
      }}
      />
      ${editing ? html`<label for="f-team">Team</label>
            <select
              id="f-team"
              @change=${(e) => {
        this._editTeamId = e.target.value;
      }}
            >
              ${options(this._editTeamId, [
        ["", "Unassigned"],
        ...this._teams.map((t) => [
          String(t.id ?? ""),
          t.name || String(t.id ?? "")
        ])
      ])}
            </select>` : ""}
      ${cats.map(
        (cat) => this._affField(cat, this._fAffByCat[cat.id] || "", (v) => {
          this._fAffByCat = { ...this._fAffByCat, [cat.id]: v };
        })
      )}
      ${cats.length === 0 ? html`<p class="hint">
            No affiliation categories yet. Add them in Game Master.
          </p>` : ""}
      ${editing ? html`<label class="check">
            <input
              type="checkbox"
              .checked=${this._editActive}
              @change=${(e) => {
        this._editActive = e.target.checked;
      }}
            />
            Active registration
          </label>` : ""}
      <div class="actions">
        ${editing ? html`<button class="btn-primary" @click=${() => this._saveEdit()}>
                Save player
              </button>
              <button class="btn-ghost" @click=${() => this._cancelEdit()}>
                Cancel
              </button>` : html`<div class="create">
              <button
                class="btn-primary create-main"
                ?disabled=${this._saving}
                @click=${() => this._savePlayer()}
              >
                Create player
              </button>
              <button
                class="btn-secondary"
                title="Create the player and write them to the band and PDN on the band station"
                ?disabled=${this._saving || Boolean(blocker)}
                @click=${() => this._savePlayer("band and PDN")}
              >
                + Band &amp; PDN
              </button>
              <button
                class="btn-secondary"
                title="Create the player and write them to the PDN alone"
                ?disabled=${this._saving || Boolean(pdnBlocker)}
                @click=${() => this._savePlayer("PDN")}
              >
                + PDN only
              </button>
            </div>`}
      </div>
      ${editing ? "" : html`<p class="hint">
            ${blocker && blocker === pdnBlocker ? `To assign: ${blocker}` : !blocker ? "The band and PDN are ready. For the PDN only, lift the band." : pdnBlocker ? `For a band and PDN: ${blocker} For a PDN only: ${pdnBlocker}` : `The PDN is ready. For a band too: ${blocker}`}
          </p>`}
    </section>`;
    }
    _rosterRow(p) {
      const html = window.McPanel.html;
      const active = p.active !== false;
      const name = (p.name || "").trim().toLowerCase();
      const selected = this._editId ? this._editId === String(p.id ?? "") : Boolean(name) && name === this._highlightName.trim().toLowerCase();
      return html`<tr
      class="${selected ? "selected" : ""} ${active ? "" : "inactive"}"
    >
      <td>
        ${p.name ?? ""}
        ${p.email ? html`<div class="nav-note">${p.email}</div>` : ""}
      </td>
      <td>${p.pdn_code ?? "\u2014"}</td>
      <td>${this._teamOf(p)}</td>
      <td class="wide">${this._affiliationChips(p.affiliations)}</td>
      <td>
        <span class="status">
          <span class="dot ${active ? "online" : "unknown"}"></span>
          ${this._activeOf(p)}
        </span>
      </td>
      <td>${this._formatCreated(p.created_at)}</td>
      <td>${this._posterCell(p)}</td>
      <td>
        <div class="inline">
          <button class="btn-ghost" @click=${() => this._beginEdit(p)}>Edit</button>
          <button
            class="btn-danger"
            title="Keeps the player on the roster as inactive"
            ?disabled=${!active}
            @click=${() => this._deactivatePlayer(p)}
          >
            Deactivate
          </button>
        </div>
      </td>
    </tr>`;
    }
    /** Keep the band station's session; redraw only when a blocker changes. */
    _onDesk(desk) {
      this._desk = desk;
      const blockers = [
        assignBlocker(desk, true),
        assignBlocker(desk, false)
      ];
      if (blockers.some((b, i) => b !== this._blockers[i])) this._blockers = blockers;
    }
    /** Active players in the active event (every event when none is set). */
    _livePlayers() {
      const eventId = this._activeEventId ? String(this._activeEventId) : "";
      return this._roster.filter(
        (p) => p.active !== false && (!eventId || !p.event_id || String(p.event_id) === eventId)
      );
    }
    _statsRow() {
      const html = window.McPanel.html;
      const live = this._livePlayers();
      let bounty = 0;
      let hunter = 0;
      for (const p of live) {
        const role = playerRole(p);
        if (role === "bounty") bounty += 1;
        else if (role === "hunter") hunter += 1;
      }
      const sides = bounty + hunter;
      const pct = (n) => sides ? Math.round(n / sides * 100) : 0;
      const gap = Math.abs(bounty - hunter);
      const lead = !sides ? "No bounties or hunters yet" : gap === 0 ? "Even" : `${bounty > hunter ? "Bounties" : "Hunters"} lead by ${gap}`;
      const other = live.length - sides;
      return html`<div class="stats">
      <section class="card">
        <div class="card-header">Players live</div>
        <b class="stat-value">${live.length}</b>
        <p class="hint">
          ${this._activeEventId ? `Active in ${this._activeLabel()}` : "Active, all events"}
        </p>
      </section>
      <section class="card">
        <div class="card-top">
          <div class="card-header">Bounties vs Hunters</div>
          <span class="hint">${lead}${other ? ` \xB7 ${other} without a side` : ""}</span>
        </div>
        <div class="meter-labels">
          <span><span class="swatch bounty"></span>Bounties <b>${bounty}</b> · ${pct(bounty)}%</span>
          <span>${pct(hunter)}% · <b>${hunter}</b> Hunters<span class="swatch hunter" style="margin:0 0 0 6px"></span></span>
        </div>
        <div
          class="meter"
          role="img"
          aria-label=${`Bounties ${bounty} (${pct(bounty)}%), Hunters ${hunter} (${pct(hunter)}%)`}
        >
          ${sides ? html`<div class="seg bounty" style="flex-grow:${bounty}" title=${`Bounties: ${bounty} (${pct(bounty)}%)`}></div>
                <div class="seg hunter" style="flex-grow:${hunter}" title=${`Hunters: ${hunter} (${pct(hunter)}%)`}></div>` : ""}
          <div class="meter-mid"></div>
        </div>
      </section>
    </div>`;
    }
    render() {
      const html = window.McPanel.html;
      const count = this._roster.length;
      const filtered = this._filteredRoster();
      const loadFailed = !this.hass || this._feedbackKind === "err" && this._feedbackMsg.startsWith(ROSTER_ERROR);
      return html`
      <div class="wrap">
        <header class="page-header">
          <h1>Registration</h1>
          <div class="header-actions">
            ${this._feedbackTemplate()}
            <button class="btn btn-secondary" @click=${() => this._syncNow()}>
              Sync Now
            </button>
          </div>
        </header>
        ${this._statsRow()}
        <mc-band-desk
          .hass=${this.hass}
          .players=${this._livePlayers()}
          @mc-desk=${(e) => this._onDesk(e.detail)}
        ></mc-band-desk>
        <div class="layout">
          ${this._formCard()}
          <main class="main">
            <section class="card">
              <div class="card-top">
                <div class="card-header">Players</div>
                <span class="hint">
                  ${this._search.trim() ? `${filtered.length} of ${count}` : `${count} registered`}
                </span>
              </div>
              <div class="card-body">
                <input
                  id="search"
                  type="search"
                  placeholder="Search by name, PDN or email"
                  aria-label="Search players"
                  .value=${this._search}
                  @input=${(e) => {
        this._search = e.target.value;
      }}
                />
                ${filtered.length === 0 ? html`<p class="empty">
                      ${loadFailed && count === 0 ? "Could not load the roster." : count === 0 ? "No players yet. Register the first one on the left." : "No players match your search."}
                    </p>` : html`<div class="roster">
                      <table>
                        <thead>
                          <tr>
                            <th>Player</th>
                            <th>PDN</th>
                            <th>Team</th>
                            <th>Affiliations</th>
                            <th>Status</th>
                            <th>Created</th>
                            <th>Poster</th>
                            <th></th>
                          </tr>
                        </thead>
                        <tbody>
                          ${filtered.map((p) => this._rosterRow(p))}
                        </tbody>
                      </table>
                    </div>`}
              </div>
            </section>
          </main>
        </div>
      </div>
    `;
    }
  };
  customElements.define("registration-panel", RegistrationPanel);
})();
