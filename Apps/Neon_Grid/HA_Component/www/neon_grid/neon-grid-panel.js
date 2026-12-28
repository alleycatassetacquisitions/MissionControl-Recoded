"use strict";
(() => {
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
  function withLayout(base, own2) {
    return [base, layoutStyles, own2 ?? []].flat(2);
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
  function options(value2, items) {
    return items.map(
      ([v, label]) => window.McPanel.html`<option value=${v} .selected=${v === value2}>
        ${label}
      </option>`
    );
  }

  // src/panels/neon-grid-panel.ts
  var MODES = [
    ["manual", "Manual", "Neon Grid leaves every light alone"],
    ["off", "Off", "All lights off"],
    ["standby", "Standby", "Low light while nothing is happening"],
    ["normal", "Normal", "Regular animation"],
    ["poster", "Poster", "Reacts to new posters"],
    ["game", "Game", "Reacts to the game and to new posters"]
  ];
  var modeName = (id) => MODES.find(([m]) => m === id)?.[1] || id;
  var LOOK_MODES = MODES.slice(2);
  var toHex = (c) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
  var toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  var slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  var value = (e) => e.target.value;
  var checked = (e) => e.target.checked;
  var UNUSABLE = ["unavailable", "unknown"];
  var own = window.McPanel.css`
  .modes {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 12px;
  }
  .mode {
    text-align: left;
    color: inherit;
    font: inherit;
    cursor: pointer;
  }
  .mode b {
    display: block;
    margin-bottom: 4px;
    font-size: 16px;
  }
  .mode.active {
    border-color: var(--mc-accent);
    background: color-mix(in srgb, var(--mc-accent) 16%, var(--mc-bg-card));
  }
  .mode:focus-visible {
    outline: 2px solid var(--mc-accent);
  }
  .swatch {
    flex: none;
    width: 14px;
    height: 14px;
    border-radius: 3px;
    border: 1px solid var(--mc-border-input);
  }
`;
  var NeonGridPanel = class extends window.McPanel.Base {
    static get properties() {
      return {
        ...super.properties,
        _s: { state: true },
        _sel: { state: true },
        _draft: { state: true },
        _busy: { state: true },
        _error: { state: true }
      };
    }
    constructor() {
      super();
      this._s = null;
      this._sel = { type: "overview" };
      this._draft = null;
      this._busy = false;
      this._error = "";
    }
    static get styles() {
      return withLayout(super.styles, own);
    }
    // --- Data -----------------------------------------------------------------
    async _boot() {
      await this._run(() => this._ws("get_state"));
    }
    _ws(command, data = {}) {
      return this.hass.callWS({ type: `neon_grid/${command}`, ...data });
    }
    _err(err) {
      const msg = err?.message || String(err);
      return /unknown.command|not set up/i.test(msg) ? "Add the Neon Grid integration (Settings \u2192 Devices & services), then restart Home Assistant" : msg;
    }
    /** Run something that answers with the new state, and report how it went. */
    async _run(work, done = "") {
      this._busy = true;
      try {
        this._s = await work();
        this._error = "";
        if (done) this._feedback(done, "ok");
        return true;
      } catch (err) {
        const msg = this._err(err);
        if (!this._s) this._error = msg;
        this._feedback(msg, "err");
        return false;
      } finally {
        this._busy = false;
      }
    }
    async _service(domain, name, data, done = "") {
      try {
        await this.hass.callService(domain, name, data);
        if (done) this._feedback(done, "ok");
      } catch (err) {
        this._feedback(this._err(err), "err");
      }
    }
    /** Current mode, live: another panel or automation may have changed it. */
    _mode() {
      const live = this.hass?.states?.[this._s.mode_entity]?.state;
      return live && !UNUSABLE.includes(live) ? live : this._s.mode;
    }
    _state(entity) {
      const st = entity ? this.hass?.states?.[entity] : void 0;
      return st && !UNUSABLE.includes(st.state) ? st : void 0;
    }
    _online(strip) {
      return strip.segments.some((e) => this._state(e));
    }
    // --- Selection and drafts ----------------------------------------------------
    _saved() {
      const s = this._s;
      const sel = this._sel;
      if (sel.type === "look") return s.looks[sel.id] || null;
      if (sel.type === "curtain") {
        const { answering: _a, ...settings } = s.curtain;
        return settings;
      }
      if (sel.type === "cue") {
        const cue = s.cues.find((c) => c.id === sel.id);
        if (!cue) return null;
        const { id: _i, builtin: _b, ...rest } = cue;
        return rest;
      }
      return null;
    }
    _changed() {
      return !!this._draft && JSON.stringify(this._draft) !== JSON.stringify(this._saved());
    }
    _select(sel) {
      if (this._changed() && !window.confirm("Discard your unsaved changes?")) return;
      this._sel = sel;
      this._draft = structuredClone(this._saved());
    }
    _edit(patch) {
      this._draft = { ...this._draft, ...patch };
    }
    async _save(command, data) {
      if (await this._run(() => this._ws(command, data), "Saved")) {
        this._draft = structuredClone(this._saved());
      }
    }
    // --- Actions -------------------------------------------------------------------
    async _addCue() {
      const name = window.prompt("Name of the new cue, such as Match won")?.trim();
      if (!name) return;
      const id = slug(name);
      if (!id || this._s.cues.some((c) => c.id === id)) {
        this._feedback(id ? "There is already a cue with that name" : "Use letters or numbers", "err");
        return;
      }
      const base = this._s.cues[0];
      const cue = {
        name,
        modes: ["game"],
        seconds: base.seconds,
        curtain: true,
        look: base.look
      };
      if (await this._run(() => this._ws("save_cue", { cue_id: id, cue }), "Added")) {
        this._select({ type: "cue", id });
      }
    }
    async _deleteCue(id, name) {
      if (!window.confirm(`Delete the cue ${name}? Apps that play it will get an error.`)) return;
      if (await this._run(() => this._ws("delete_cue", { cue_id: id }), "Deleted")) {
        this._sel = { type: "overview" };
        this._draft = null;
      }
    }
    async _findCurtain() {
      this._busy = true;
      this._feedback("Searching\u2026", "warn");
      try {
        const { ip } = await this.hass.callWS({ type: "neon_grid/find_curtain" });
        if (ip) {
          this._edit({ ip });
          this._feedback(`Found at ${ip}. Save to use it.`, "ok");
        } else {
          this._feedback("No curtain answered. Turn on LAN Control in the Govee Home app.", "warn");
        }
      } catch (err) {
        this._feedback(this._err(err), "err");
      } finally {
        this._busy = false;
      }
    }
    // --- Shared bits -----------------------------------------------------------------
    _range(label, current, onChange) {
      return window.McPanel.html`<div>
      <label>${label} ${current}%</label>
      <input
        type="range"
        min="1"
        max="100"
        aria-label=${label}
        .value=${String(current)}
        @change=${(e) => onChange(Number(value(e)))}
      />
    </div>`;
    }
    _check(label, on, onChange) {
      return window.McPanel.html`<label class="check">
      <input
        type="checkbox"
        .checked=${on}
        @change=${(e) => onChange(checked(e))}
      />
      ${label}
    </label>`;
    }
    /** A select that still shows a saved value no controller offers right now. */
    _pick(label, current, none, items, set) {
      const html = window.McPanel.html;
      const list = [["", none]];
      if (current && !items.includes(current)) list.push([current, `${current} (not found)`]);
      items.forEach((i) => list.push([i, i]));
      return html`<div>
      <label>${label}</label>
      <select aria-label=${label} @change=${(e) => set(value(e))}>
        ${options(current, list)}
      </select>
    </div>`;
    }
    _lookFields(look, set) {
      const html = window.McPanel.html;
      const s = this._s;
      return html`<div class="form">
        ${this._pick("WLED preset", look.preset, "None", s.presets, (preset) => set({ preset }))}
        ${this._pick("Effect", look.effect, "Keep current", s.effects, (effect) => set({ effect }))}
        ${this._pick(
        "Palette",
        look.palette,
        "Use the color",
        s.palettes,
        (palette) => set({ palette })
      )}
        <div>
          <label>Color</label>
          <input
            type="color"
            aria-label="Color"
            .value=${toHex(look.color)}
            @change=${(e) => set({ color: toRgb(value(e)) })}
          />
        </div>
        ${this._range("Brightness", look.brightness, (brightness) => set({ brightness }))}
      </div>
      <p class="hint">
        ${look.preset ? "Strips that have this preset use it, with its own brightness. The others use the settings beside it." : s.effects.length ? "A preset made in WLED can hold more colors and speed. Strips without this effect only get the color." : "Effects, palettes and presets are listed once a WLED controller is online."}
      </p>`;
    }
    _saveRow(onSave, extra = "") {
      return window.McPanel.html`<div class="actions">
      <button
        type="button"
        class="btn-primary"
        ?disabled=${this._busy || !this._changed()}
        @click=${onSave}
      >
        Save
      </button>
      ${extra}
    </div>`;
    }
    // --- Views --------------------------------------------------------------------------
    _nav(name, sel, opts = {}) {
      const active = JSON.stringify(sel) === JSON.stringify(this._sel);
      return nav(name, active, () => this._select(sel), opts);
    }
    _sidebar() {
      const html = window.McPanel.html;
      const s = this._s;
      const mode = this._mode();
      const areas = [
        ...s.areas.map((a) => [a.area_id, a.name]),
        ["", "No area"]
      ];
      return html`<nav class="card side" aria-label="Lights and settings">
      ${this._nav("Overview", { type: "overview" })}
      ${this._nav("Curtain", { type: "curtain" }, { note: s.curtain.enabled ? "" : "Off" })}
      <div class="side-title"><span>Modes</span></div>
      ${LOOK_MODES.map(
        ([id, name]) => this._nav(name, { type: "look", id }, { note: id === mode ? "Now" : "" })
      )}
      <div class="side-title"><span>Cues</span></div>
      ${s.cues.map((c) => this._nav(c.name, { type: "cue", id: c.id }))}
      <button type="button" class="btn-link btn" @click=${() => this._addCue()}>Add cue</button>
      ${areas.map(([id, name]) => {
        const here = s.strips.filter(
          (d) => (s.areas.some((a) => a.area_id === d.area_id) ? d.area_id : "") === id
        );
        return here.length ? html`<div class="side-title">
                <span>${name}</span>
                <span>${here.filter((d) => this._online(d)).length} of ${here.length} online</span>
              </div>
              ${here.map(
          (d) => this._nav(
            d.name,
            { type: "strip", id: d.device_id },
            {
              presence: this._online(d) ? "online" : "offline",
              note: d.follow ? "" : "Own control"
            }
          )
        )}` : "";
      })}
    </nav>`;
    }
    _overview() {
      const html = window.McPanel.html;
      const s = this._s;
      const mode = this._mode();
      const online = s.strips.filter((d) => this._online(d)).length;
      const live = this._state(s.posters_entity);
      const curtain = !s.curtain.enabled ? "Off" : s.curtain.answering === false ? "Not answering" : "On";
      return html`${heading("Overview")}
      <div class="modes" role="group" aria-label="Mode">
        ${MODES.map(
        ([id, name, note]) => html`<button
            type="button"
            class="card mode ${id === mode ? "active" : ""}"
            aria-pressed=${id === mode ? "true" : "false"}
            @click=${() => void this._service("neon_grid", "set_mode", { mode: id }, `${name} mode`)}
          >
            <b>${name}</b><span class="hint">${note}</span>
          </button>`
      )}
      </div>
      <section class="card">
        ${this._range(
        "Brightness of all lights",
        s.brightness,
        (brightness) => void this._run(() => this._ws("set_brightness", { brightness }))
      )}
      </section>
      <div class="tiles">
        <div class="card tile">Strips online<b>${online} / ${s.strips.length}</b></div>
        <div class="card tile">Posters<b>${live ? live.state : "Unknown"}</b></div>
        <button
          type="button"
          class="card tile"
          @click=${() => this._select({ type: "curtain" })}
        >
          Curtain<b>${curtain}</b>
        </button>
      </div>
      ${s.strips.length ? "" : html`<p class="hint">
            No WLED controllers yet. Home Assistant finds them on the network: add them in
            <a href="/config/integrations/dashboard">Devices &amp; services</a>, then Refresh.
          </p>`}`;
    }
    _lookView(id) {
      const html = window.McPanel.html;
      const look = this._draft;
      const mode = this._mode();
      return html`${heading(`${modeName(id)} mode`, "", MODES.find(([m]) => m === id)?.[2])}
      <section class="card">
        <div class="card-header">Strips</div>
        <div class="card-body">
          ${this._lookFields(look, (patch) => this._edit(patch))}
          ${this._saveRow(
        () => void this._save("save_look", { mode: id, look }),
        mode === id ? html`<span class="hint">This mode is on, so saving changes the lights now.</span>` : html`<button
                  type="button"
                  class="btn-ghost"
                  @click=${() => void this._service("neon_grid", "set_mode", { mode: id }, `${modeName(id)} mode`)}
                >
                  Switch to this mode
                </button>`
      )}
        </div>
      </section>
      <p class="hint">
        Curtain in this mode:
        ${id === "standby" ? "a few lit bulbs in the middle." : id === "normal" ? "a full twinkling rainbow." : "a rainbow that grows with every poster."}
      </p>`;
    }
    _cueView(id) {
      const html = window.McPanel.html;
      const cue = this._draft;
      const builtin = this._s.cues.find((c) => c.id === id)?.builtin;
      const trigger = {
        poster_created: "Plays when a poster is created in Galactic Bounty Network.",
        game_live: "Plays when scoring is switched on in Game Master.",
        game_over: "Plays when scoring is switched off in Game Master."
      };
      const toggle = (mode, on) => this._edit({
        modes: LOOK_MODES.map(([m]) => m).filter(
          (m) => m === mode ? on : cue.modes.includes(m)
        )
      });
      const manual = this._mode() === "manual";
      return html`${heading(cue.name, "", `Cue ID: ${id}`)}
      <p class="hint" style="margin:0">
        ${trigger[id] || "Plays when another app or an automation asks for it."} The lights go back
        to the current mode afterwards.
      </p>
      <section class="card">
        <div class="card-header">Strips</div>
        <div class="card-body">
          ${this._lookFields(cue.look, (patch) => this._edit({ look: { ...cue.look, ...patch } }))}
        </div>
      </section>
      <section class="card">
        <div class="card-header">When it plays</div>
        <div class="card-body">
          <div class="form">
            <div>
              <label for="cue-name">Name</label>
              <input
                id="cue-name"
                maxlength="60"
                .value=${cue.name}
                @input=${(e) => this._edit({ name: value(e) })}
              />
            </div>
            <div>
              <label for="cue-seconds">Seconds on strips</label>
              <input
                id="cue-seconds"
                type="number"
                min="1"
                max="120"
                .value=${String(cue.seconds)}
                @change=${(e) => this._edit({ seconds: Number(value(e)) })}
              />
            </div>
          </div>
          <label>Modes that use it</label>
          <div class="actions" style="margin-top:0">
            ${LOOK_MODES.map(
        ([m, name]) => this._check(name, cue.modes.includes(m), (on) => toggle(m, on))
      )}
          </div>
          ${this._check(
        "Rings on the curtain in the same color",
        cue.curtain,
        (curtain) => this._edit({ curtain })
      )}
        </div>
        ${this._saveRow(
        () => void this._save("save_cue", { cue_id: id, cue }),
        html`<button
              type="button"
              class="btn-ghost"
              ?disabled=${manual || this._changed()}
              @click=${() => void this._service("neon_grid", "play_cue", { cue: id, force: true }, "Playing")}
            >
              Test
            </button>
            ${manual ? html`<span class="hint">To test, pick a mode other than Manual.</span>` : this._changed() ? html`<span class="hint">Save before testing.</span>` : ""}
            ${builtin ? "" : html`<button
                  type="button"
                  class="btn-danger"
                  @click=${() => void this._deleteCue(id, cue.name)}
                >
                  Delete
                </button>`}`
      )}
      </section>`;
    }
    _curtainView() {
      const html = window.McPanel.html;
      const s = this._s;
      const c = this._draft;
      return html`${heading("Curtain", "", "Govee H70B1")}
      ${s.curtain.answering === false ? html`<p class="feedback err" role="alert">
            The curtain stopped answering. If it looks frozen, unplug it for 10 seconds.
          </p>` : ""}
      <section class="card">
        <div class="card-header">Settings</div>
        <div class="card-body">
          ${this._check(
        "Neon Grid controls the curtain",
        c.enabled,
        (enabled) => this._edit({ enabled })
      )}
          <p class="hint">
            Turn off anything else that draws on it first, such as the old curtain script.
          </p>
          <div class="form">
            <div>
              <label for="ip">IP address</label>
              <div class="inline">
                <input
                  id="ip"
                  .value=${c.ip}
                  @input=${(e) => this._edit({ ip: value(e).trim() })}
                />
                <button
                  type="button"
                  class="btn-ghost"
                  ?disabled=${this._busy}
                  @click=${() => this._findCurtain()}
                >
                  Find
                </button>
              </div>
            </div>
            <div>
              <label for="full">Posters to light every bulb</label>
              <input
                id="full"
                type="number"
                min="1"
                .value=${String(c.full_at)}
                @change=${(e) => this._edit({ full_at: Number(value(e)) })}
              />
            </div>
            ${this._range("Brightness", c.brightness, (brightness) => this._edit({ brightness }))}
          </div>
          ${this._check(
        "Play the New Year countdown at midnight on December 31",
        c.midnight_show,
        (midnight_show) => this._edit({ midnight_show })
      )}
          ${c.enabled && !c.ip ? html`<p class="hint">Enter or find the IP address first.</p>` : ""}
          ${this._saveRow(
        () => void this._save("save_curtain", { curtain: c }),
        html`<button
              type="button"
              class="btn-ghost"
              ?disabled=${!s.curtain.enabled || !s.curtain.ip}
              @click=${() => void this._service(
          "neon_grid",
          "rehearse_midnight",
          {},
          "Countdown starts in a few seconds"
        )}
            >
              Rehearse countdown
            </button>`
      )}
        </div>
      </section>
      <p class="hint">
        ${s.posters_known ? "The poster count comes from Galactic Bounty Network." : "No poster count yet. Check that the Galactic Bounty Network integration is running."}
        Changes reach the curtain within a few seconds, because it freezes when driven too fast.
      </p>`;
    }
    _stripView(id) {
      const html = window.McPanel.html;
      const strip = this._s.strips.find((d) => d.device_id === id);
      if (!strip) return html`<p class="hint">This controller is no longer known.</p>`;
      const online = this._online(strip);
      const main = this._state(strip.main);
      const segments = strip.segments.map((e) => this._state(e)).filter((x) => !!x);
      const first = segments[0]?.attributes || {};
      const dimmer = (main || segments[0])?.attributes.brightness;
      const on = main ? main.state === "on" : segments.some((x) => x.state === "on");
      const whole = main ? strip.main : strip.segments;
      const preset = this._state(strip.preset) || this.hass?.states?.[strip.preset || ""];
      const palette = this._state(strip.palettes[0]);
      const list = (v) => Array.isArray(v) ? v : [];
      const presets = list(preset?.attributes.options);
      const light = (data, target = strip.segments) => void this._service("light", "turn_on", { entity_id: target, ...data });
      const choose = (entity, option) => option && void this._service("select", "select_option", { entity_id: entity, option });
      return html`${heading(strip.name, online ? "online" : "offline")}
      <section class="card">
        ${this._check(
        "Follow Neon Grid modes and cues",
        strip.follow,
        (follow) => void this._run(() => this._ws("set_follow", { device_id: id, follow }))
      )}
        <p class="hint" style="margin-bottom:0">
          ${strip.follow ? "What you set below lasts until the next mode change or cue." : "This strip keeps whatever you set below."}
        </p>
      </section>
      <section class="card">
        <div class="card-top">
          <div class="card-header">Control now</div>
          <button
            type="button"
            class="btn-ghost"
            ?disabled=${!online}
            @click=${() => void this._service("light", on ? "turn_off" : "turn_on", { entity_id: whole })}
          >
            ${on ? "Turn off" : "Turn on"}
          </button>
        </div>
        ${online ? html`<div class="card-body form">
              ${this._range(
        "Brightness",
        Math.max(1, Math.round((dimmer ?? 255) / 255 * 100)),
        (v) => light({ brightness_pct: v }, whole)
      )}
              <div>
                <label>Color</label>
                <input
                  type="color"
                  aria-label="Color"
                  .value=${toHex(first.rgb_color || [255, 255, 255])}
                  @change=${(e) => light({ rgb_color: toRgb(value(e)) })}
                />
              </div>
              ${this._pick(
        "Effect",
        first.effect || "",
        "Select an effect",
        list(first.effect_list),
        (effect) => effect && light({ effect })
      )}
              ${this._pick(
        "Palette",
        palette?.state || "",
        "Select a palette",
        list(palette?.attributes.options),
        (v) => choose(strip.palettes, v)
      )}
              ${presets.length ? this._pick(
        "WLED preset",
        this._state(strip.preset)?.state || "",
        "Select a preset",
        presets,
        (v) => choose(strip.preset, v)
      ) : ""}
            </div>` : html`<p class="hint">Not reachable. Check its power and Wi-Fi.</p>`}
      </section>
      <p class="hint">
        ${strip.segments.length > 1 ? `${strip.segments.length} segments. ` : ""}
        <a href=${`/config/devices/device/${id}`}>Name, Area and segments in Home Assistant</a>
      </p>`;
    }
    _mainView() {
      const sel = this._sel;
      if (sel.type === "overview") return this._overview();
      if (sel.type === "strip") return this._stripView(sel.id);
      if (!this._draft) return window.McPanel.html`<p class="hint">This is no longer here.</p>`;
      if (sel.type === "curtain") return this._curtainView();
      if (sel.type === "look") return this._lookView(sel.id);
      return this._cueView(sel.id);
    }
    render() {
      const html = window.McPanel.html;
      return html`
      <div class="wrap">
        <header class="page-header">
          <h1>Neon Grid</h1>
          <div class="header-actions">
            ${this._feedbackTemplate()}
            <button
              class="btn btn-secondary"
              ?disabled=${this._busy}
              @click=${() => this._run(() => this._ws("get_state"), "Refreshed")}
            >
              Refresh
            </button>
          </div>
        </header>
        ${this._s ? html`<div class="layout">
              ${this._sidebar()}
              <main class="main">${this._mainView()}</main>
            </div>` : html`<p class="empty">${this._error || "Loading\u2026"}</p>`}
      </div>
    `;
    }
  };
  customElements.define("neon-grid-panel", NeonGridPanel);
})();
