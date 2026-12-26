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

  // src/panels/bgc-panel.ts
  var KINDS = [
    ["tv", "AlleycatTV screens"],
    ["dnn", "FDNs"],
    ["rdn", "RDNs"],
    ["ldn", "LDNs"]
  ];
  var deviceName = (kind, id) => kind === "tv" ? id : `${kind === "dnn" ? "FDN" : kind.toUpperCase()} ${id}`;
  var BroadcastGroupControllerPanel = class extends window.McPanel.Base {
    static get properties() {
      return {
        ...super.properties,
        _devices: { state: true },
        _areas: { state: true },
        _groups: { state: true },
        _sel: { state: true },
        _search: { state: true },
        _areaDraft: { state: true },
        _groupDraft: { state: true },
        _addMember: { state: true }
      };
    }
    constructor() {
      super();
      this._devices = [];
      this._areas = [];
      this._groups = [];
      this._sel = { type: "overview" };
      this._search = "";
      this._areaDraft = "";
      this._groupDraft = "";
      this._addMember = "";
    }
    static get styles() {
      return withLayout(super.styles);
    }
    _formatErr(err) {
      if (err == null) return "unknown error";
      if (typeof err === "string") return err;
      const e = err;
      if (e.message) return e.message;
      if (e.error) return e.error;
      try {
        return JSON.stringify(err);
      } catch (_) {
        return String(err);
      }
    }
    // --- Data ---------------------------------------------------------------
    async _boot() {
      await this._load();
    }
    async _refresh() {
      if (await this._load()) this._feedback("Refreshed", "ok");
    }
    /** Reload everything. Returns false when a problem was reported. */
    async _load() {
      if (!this.hass) return false;
      try {
        const [devRes, areaRes] = await Promise.all([
          this.hass.callWS({
            type: "broadcast_group_controller/list_devices"
          }),
          this.hass.callWS({
            type: "broadcast_group_controller/list_areas"
          })
        ]);
        const untouched = !this._changed();
        this._devices = Array.isArray(devRes?.devices) ? devRes.devices : [];
        this._areas = Array.isArray(areaRes?.areas) ? areaRes.areas : [];
        if (untouched) this._seedDrafts();
      } catch (err) {
        const msg = this._formatErr(err);
        this._feedback(
          /unknown_command|not found/i.test(msg) ? "Add Broadcast Group Controller integration (Settings \u2192 Devices & services)" : msg,
          "err"
        );
        return false;
      }
      try {
        const groupRes = await this.hass.callWS({
          type: "broadcast_group_controller/list_broadcast_groups"
        });
        this._groups = Array.isArray(groupRes?.broadcast_groups) ? groupRes.broadcast_groups : [];
        return true;
      } catch (err) {
        this._groups = [];
        const msg = this._formatErr(err);
        this._feedback(
          /unknown_command/i.test(msg) ? "Redeploy broadcast_group_controller + restart HA for the group list" : `Groups unavailable: ${msg}`,
          "warn"
        );
        return false;
      }
    }
    // --- Lookups ------------------------------------------------------------
    _device(kind, id) {
      return this._devices.find((d) => d.kind === kind && d.device_id === id);
    }
    _selectedDevice() {
      const s = this._sel;
      return s.type === "device" ? this._device(s.kind, s.id) : void 0;
    }
    _groupName(id) {
      const name = this._groups.find((g) => g.broadcast_group_id === id)?.name;
      return name || id;
    }
    /** Known groups plus any still assigned to a device. */
    _groupIds() {
      const ids = /* @__PURE__ */ new Set([
        ...this._groups.map((g) => (g.broadcast_group_id || "").trim()),
        ...this._devices.map((d) => (d.broadcast_group_id || "").trim())
      ]);
      ids.delete("");
      return [...ids].sort((a, b) => a.localeCompare(b));
    }
    _members(group) {
      return this._devices.filter((d) => d.broadcast_group_id === group);
    }
    _changed() {
      const d = this._selectedDevice();
      return !!d && (this._areaDraft !== (d.area_id || "") || this._groupDraft !== (d.broadcast_group_id || ""));
    }
    _seedDrafts() {
      const d = this._selectedDevice();
      this._areaDraft = d?.area_id || "";
      this._groupDraft = d?.broadcast_group_id || "";
    }
    _select(sel) {
      this._sel = sel;
      this._addMember = "";
      this._seedDrafts();
    }
    // --- Actions ------------------------------------------------------------
    _call(service, d, data = {}) {
      return this.hass.callService("broadcast_group_controller", service, {
        kind: d.kind,
        device_id: d.device_id,
        ...data
      });
    }
    _assignGroup(d, group) {
      return group ? this._call("set_broadcast_group", d, { broadcast_group_id: group }) : this._call("clear_broadcast_group", d);
    }
    async _save(d) {
      try {
        if (this._areaDraft !== (d.area_id || "")) {
          await this._call("set_area", d, { area_id: this._areaDraft });
        }
        if (this._groupDraft !== (d.broadcast_group_id || "")) {
          await this._assignGroup(d, this._groupDraft);
        }
        this._feedback("Saved", "ok");
      } catch (err) {
        this._feedback("Save failed: " + this._formatErr(err), "err");
      }
      await this._load();
    }
    async _setMember(d, group) {
      try {
        await this._assignGroup(d, group);
        this._addMember = "";
        this._feedback(
          `${deviceName(d.kind, d.device_id)} ${group ? "added" : "removed"}`,
          "ok"
        );
      } catch (err) {
        this._feedback("Failed: " + this._formatErr(err), "err");
      }
      await this._load();
    }
    async _forceRepublish(d) {
      try {
        const result = await this.hass.callWS({
          type: "broadcast_group_controller/force_republish_membership",
          kind: d.kind,
          device_id: d.device_id
        });
        const group = result?.broadcast_group_id || d.broadcast_group_id;
        if (result?.ack_supported === false) {
          this._feedback(`Resent ${group} (this device type does not confirm yet)`, "ok");
        } else if (result?.acked) {
          this._feedback(`Device confirmed ${group}`, "ok");
        } else {
          this._feedback(result?.detail || "Resent, but no confirmation yet", "warn");
        }
        await this._load();
      } catch (err) {
        this._feedback(this._formatErr(err), "err");
      }
    }
    async _removeDevice(d) {
      const label = deviceName(d.kind, d.device_id);
      if (!window.confirm(
        `Remove ${label} from the fabric?

This deletes the HA device and clears retained MQTT so the name can be reused or retired.`
      )) {
        return;
      }
      try {
        await this._call("remove_device", d);
        this._select({ type: "overview" });
        this._feedback(`Removed ${label}`, "ok");
        await this._load();
      } catch (err) {
        this._feedback(this._formatErr(err), "err");
      }
    }
    // --- Views --------------------------------------------------------------
    _nav(name, sel, opts = {}) {
      const active = JSON.stringify(sel) === JSON.stringify(this._sel);
      return nav(name, active, () => this._select(sel), opts);
    }
    _sidebar() {
      const html = window.McPanel.html;
      const find = this._search.trim().toLowerCase();
      const matches = (...text) => !find || text.some((t) => t.toLowerCase().includes(find));
      const groups = this._groupIds().filter((id) => matches(id, this._groupName(id)));
      return html`<nav class="card side" aria-label="Devices and groups">
      <input
        type="search"
        placeholder="Search devices and groups"
        aria-label="Search devices and groups"
        .value=${this._search}
        @input=${(e) => {
        this._search = e.target.value;
      }}
      />
      ${find ? "" : html`<div style="margin-top:8px">
            ${this._nav("Overview", { type: "overview" })}
          </div>`}
      ${KINDS.map(([kind, label]) => {
        const all = this._devices.filter((d) => d.kind === kind);
        const shown = all.filter(
          (d) => matches(
            deviceName(kind, d.device_id),
            this._groupName(d.broadcast_group_id || "")
          )
        );
        const online = all.filter((d) => d.presence === "online").length;
        return html`<div class="side-title">
            <span>${label}</span><span>${online} of ${all.length} online</span>
          </div>
          ${shown.map(
          (d) => this._nav(
            deviceName(kind, d.device_id),
            { type: "device", kind, id: d.device_id },
            {
              presence: d.presence || "unknown",
              note: this._groupName(d.broadcast_group_id || "")
            }
          )
        )}
          ${shown.length ? "" : html`<p class="hint">
                ${all.length ? "No match" : "None connected yet"}
              </p>`}`;
      })}
      <div class="side-title"><span>Broadcast Groups</span></div>
      ${groups.map((id) => {
        const n = this._members(id).length;
        return this._nav(
          this._groupName(id),
          { type: "group", id },
          { note: `${n} ${n === 1 ? "device" : "devices"}` }
        );
      })}
      ${groups.length ? "" : html`<p class="hint">
            ${find ? "No match" : "None yet. Create one in AlleycatTV Content, then Refresh."}
          </p>`}
    </nav>`;
    }
    _row(d, note, onRemove) {
      const html = window.McPanel.html;
      const name = deviceName(d.kind, d.device_id);
      return html`<div class="member">
      <span class="dot ${d.presence || "unknown"}"></span>
      <button
        type="button"
        class="link"
        @click=${() => this._select({ type: "device", kind: d.kind, id: d.device_id })}
      >
        ${name}
      </button>
      ${note ? html`<span class="nav-note">${note}</span>` : ""}
      ${onRemove ? html`<button
            type="button"
            class="btn-ghost"
            aria-label=${`Remove ${name} from group`}
            @click=${onRemove}
          >
            Remove
          </button>` : ""}
    </div>`;
    }
    _overview() {
      const html = window.McPanel.html;
      const unassigned = this._devices.filter(
        (d) => !["rdn", "ldn"].includes(d.kind) && !d.broadcast_group_id
      );
      const offline = this._devices.filter((d) => d.presence !== "online");
      const list = (title, rows, note, none) => html`<section class="card">
        <div class="card-header">${title}</div>
        <div class="card-body">
          ${rows.length ? html`<p class="hint">${note}</p>
                ${rows.map((d) => this._row(d, d.presence || "unknown"))}` : html`<span class="hint">${none}</span>`}
        </div>
      </section>`;
      return html`${heading("Overview")}
      <p class="hint" style="margin:0">
        Give each device an Area (where it is) and a Broadcast Group (which
        commands and playlists it follows).
      </p>
      <div class="tiles">
        <div class="card tile">
          Devices online
          <b>${this._devices.length - offline.length} / ${this._devices.length}</b>
        </div>
        <div class="card tile">Broadcast Groups<b>${this._groupIds().length}</b></div>
      </div>
      <div class="cols">
        ${list(
        "Needs a group",
        unassigned,
        "Select a device to assign it.",
        this._devices.length ? "Every screen and FDN has a group." : "No devices yet. They appear here when they first connect."
      )}
        ${list(
        "Offline",
        offline,
        "Select a device to remove it if it is no longer used.",
        "Nothing is offline."
      )}
      </div>`;
    }
    _deviceView(d) {
      const html = window.McPanel.html;
      const online = d.presence === "online";
      const canResend = online && !!d.broadcast_group_id;
      return html`${heading(deviceName(d.kind, d.device_id), d.presence || "unknown")}
      <div class="cols">
        <section class="card">
          <div class="card-header">Area and group</div>
          <div class="card-body">
            <label for="area">Area</label>
            <select
              id="area"
              @change=${(e) => {
        this._areaDraft = e.target.value;
      }}
            >
              ${options(this._areaDraft, [
        ["", "No area"],
        ...this._areas.map((a) => [
          a.area_id,
          a.name || a.area_id
        ])
      ])}
            </select>
            <label for="group">Broadcast Group</label>
            <select
              id="group"
              @change=${(e) => {
        this._groupDraft = e.target.value;
      }}
            >
              ${options(this._groupDraft, [
        ["", "No group"],
        ...this._groupIds().map((id) => {
          const name = this._groupName(id);
          return [id, name === id ? id : `${name} (${id})`];
        })
      ])}
            </select>
            ${this._groupIds().length ? "" : html`<p class="hint">
                  No groups yet. Create one in AlleycatTV Content, then Refresh.
                </p>`}
            <div class="row">
              <button
                type="button"
                class="btn-primary"
                ?disabled=${!this._changed()}
                @click=${() => this._save(d)}
              >
                Save
              </button>
            </div>
          </div>
        </section>
        <section class="card">
          <div class="card-header">Maintenance</div>
          <div class="card-body">
            <p class="hint">
              If the device is not following its group, send the assignment again.
              ${canResend ? "" : online ? "It needs a saved group first." : "It has to be online first."}
            </p>
            <button
              type="button"
              class="btn-ghost"
              ?disabled=${!canResend}
              @click=${() => this._forceRepublish(d)}
            >
              Resend group
            </button>
            <p class="hint">
              Remove a device that is no longer used, so its name can be reused.
              ${online ? "Power it off first." : ""}
            </p>
            <button
              type="button"
              class="btn-danger"
              ?disabled=${online}
              @click=${() => this._removeDevice(d)}
            >
              Remove from fabric
            </button>
          </div>
        </section>
      </div>`;
    }
    _groupView(group) {
      const html = window.McPanel.html;
      const members = this._members(group);
      const candidates = this._devices.filter((d) => d.broadcast_group_id !== group);
      const key = (d) => `${d.kind}:${d.device_id}`;
      return html`${heading(this._groupName(group), "", `Group ID: ${group}`)}
      <section class="card">
        <div class="card-header">Devices (${members.length})</div>
        <div class="card-body">
          ${members.length ? members.map(
        (d) => this._row(d, d.presence || "unknown", () => void this._setMember(d, ""))
      ) : html`<span class="hint">None in this group</span>`}
        </div>
      </section>
      <section class="card">
        <div class="card-header">Add a device</div>
        <div class="card-body inline">
          <select
            aria-label="Device to add"
            @change=${(e) => {
        this._addMember = e.target.value;
      }}
          >
            ${options(this._addMember, [
        ["", candidates.length ? "Select a device" : "No devices to add"],
        ...candidates.map((d) => [
          key(d),
          deviceName(d.kind, d.device_id) + (d.broadcast_group_id ? ` (moves from ${this._groupName(d.broadcast_group_id)})` : "")
        ])
      ])}
          </select>
          <button
            type="button"
            class="btn-primary"
            ?disabled=${!this._addMember}
            @click=${() => {
        const d = candidates.find((c) => key(c) === this._addMember);
        if (d) void this._setMember(d, group);
      }}
          >
            Add
          </button>
        </div>
      </section>`;
    }
    _mainView() {
      const s = this._sel;
      if (s.type === "group") return this._groupView(s.id);
      if (s.type === "overview") return this._overview();
      const d = this._selectedDevice();
      if (d) return this._deviceView(d);
      return window.McPanel.html`${heading(deviceName(s.kind, s.id))}
      <p class="hint">This device is no longer known. It may have been removed.</p>`;
    }
    render() {
      const html = window.McPanel.html;
      return html`
      <div class="wrap">
        <header class="page-header">
          <h1>Broadcast Groups</h1>
          <div class="header-actions">
            ${this._feedbackTemplate()}
            <button class="btn btn-secondary" @click=${() => this._refresh()}>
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
  customElements.define(
    "broadcast-group-controller-panel",
    BroadcastGroupControllerPanel
  );
})();
