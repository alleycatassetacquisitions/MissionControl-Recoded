/// <reference path="../mc-panel/globals.d.ts" />
/**
 * Data Node Nexus panel — FDNs, RDNs and their Broadcast Groups.
 *
 * Sidebar picks one thing; the main area shows it. Commands (page / LED /
 * haptic) go to FDNs only.
 *
 * Design contract:
 *  - Extends McPanelBase from shared_libraries/mc-panel.js.
 *  - ALL reads/writes go through hass.callWS / hass.callService.
 *    Zero direct fetch() to MCS or any LAN IP.
 *  - Broadcast Group Controller owns Area and group membership. This panel
 *    edits them only through its services, and works without it.
 *
 * Websocket:
 *  - data_node_nexus/get_devices → `devices` (FDNs) and `rdns`
 *  - registration/get_roster → player roster (Registration SoR)
 *  - broadcast_group_controller/list_devices | list_areas | list_broadcast_groups
 */

type Presence = { device_id: string; presence?: string };
type Fdn = Presence & {
  firmware?: string;
  ip?: string;
  rssi?: number;
  uptime?: number;
  free_heap?: number;
};
/** RdnStatus field names — see Apps/Data_Node_Nexus/docs/rdn_status.proto. */
type RdnTelemetry = {
  mac?: string;
  firmware?: string;
  uptime_s?: number;
  boot_count?: number;
  role?: string;
  wired?: boolean;
  has_route?: boolean;
  depth?: number;
  parent_id?: number;
  parent_rssi?: number;
  child_count?: number;
  path?: number[];
  frozen?: boolean;
  pinned_parent?: number;
  route_epoch?: number;
  parent_losses?: number;
  loss_causes?: Record<string, number>;
  join_failures?: number;
  broker_sessions?: number;
  free_heap?: number;
  parent_gap_ms?: number;
  loop_stall_ms?: number;
  registry_size?: number;
  records?: Record<string, number>;
  load?: {
    devices_heard?: number;
    devices_by_signal?: number[];
    field_frames_rx?: number;
    field_frames_tx?: number;
    field_tx_failed?: number;
    relay_bytes_up?: number;
    relay_bytes_down?: number;
    uplink_dropped?: number;
  };
};
type Rdn = Presence & {
  telemetry?: RdnTelemetry | null;
  last_report_at?: string | null;
};
type Player = { id?: string; name?: string; role?: string; neocorp?: string };
type Placement = {
  kind: string;
  device_id: string;
  presence?: string;
  area_id?: string;
  broadcast_group_id?: string;
};
type Area = { area_id: string; name?: string };
type Group = { broadcast_group_id: string; name?: string };
/** MQTT kinds this panel manages. */
type Kind = "dnn" | "rdn";
type NavTarget =
  | { type: "overview" }
  | { type: "all"; kind: Kind }
  | { type: "device"; kind: Kind; id: string }
  | { type: "group"; id: string };

const POLL_MS = 5000;
const NEW_GROUP = ":new";
const KIND_LABEL: Record<Kind, string> = { dnn: "FDN", rdn: "RDN" };
/** Group ids become an MQTT topic segment. */
const GROUP_ID = /^[A-Za-z0-9_-]+$/;

class DnnPanel extends window.McPanel.Base {
  static get properties() {
    return {
      ...super.properties,
      _fdns: { state: true },
      _rdns: { state: true },
      _players: { state: true },
      _placements: { state: true },
      _areas: { state: true },
      _groups: { state: true },
      _groupsReady: { state: true },
      _sel: { state: true },
      _search: { state: true },
      _action: { state: true },
      _areaDraft: { state: true },
      _groupDraft: { state: true },
      _newGroup: { state: true },
      _addMember: { state: true },
      _pageMessage: { state: true },
      _pageAudience: { state: true },
      _pagePlayer: { state: true },
      _pageRole: { state: true },
      _pageNeocorp: { state: true },
      _pageDuration: { state: true },
      _pageScroll: { state: true },
      _ledState: { state: true },
      _ledEffect: { state: true },
      _ledBrightness: { state: true },
      _ledColor: { state: true },
      _hapticPattern: { state: true },
      _hapticIntensity: { state: true },
      _hapticDuration: { state: true },
      _hapticRepeat: { state: true },
    };
  }

  declare _fdns: Fdn[];
  declare _rdns: Rdn[];
  declare _players: Player[];
  declare _placements: Placement[];
  declare _areas: Area[];
  declare _groups: Group[];
  declare _groupsReady: boolean;
  declare _sel: NavTarget;
  declare _search: string;
  declare _action: string;
  declare _areaDraft: string;
  declare _groupDraft: string;
  declare _newGroup: string;
  declare _addMember: string;
  declare _pageMessage: string;
  declare _pageAudience: string;
  declare _pagePlayer: string;
  declare _pageRole: string;
  declare _pageNeocorp: string;
  declare _pageDuration: number;
  declare _pageScroll: boolean;
  declare _ledState: boolean;
  declare _ledEffect: string;
  declare _ledBrightness: number;
  declare _ledColor: string;
  declare _hapticPattern: string;
  declare _hapticIntensity: number;
  declare _hapticDuration: number;
  declare _hapticRepeat: number;
  _timer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    super();
    this._fdns = [];
    this._rdns = [];
    this._players = [];
    this._placements = [];
    this._areas = [];
    this._groups = [];
    this._groupsReady = false;
    this._sel = { type: "overview" };
    this._search = "";
    this._action = "page";
    this._areaDraft = "";
    this._groupDraft = "";
    this._newGroup = "";
    this._addMember = "";
    this._pageMessage = "";
    this._pageAudience = "all";
    this._pagePlayer = "";
    this._pageRole = "";
    this._pageNeocorp = "";
    this._pageDuration = 10;
    this._pageScroll = false;
    this._ledState = true;
    this._ledEffect = "solid";
    this._ledBrightness = 255;
    this._ledColor = "#ff0000";
    this._hapticPattern = "short";
    this._hapticIntensity = 255;
    this._hapticDuration = 100;
    this._hapticRepeat = 1;
  }

  static get styles() {
    const base = super.styles;
    const baseArr = Array.isArray(base) ? base : base ? [base] : [];
    return [
      ...baseArr,
      window.McPanel.css`
        .wrap {
          max-width: 1400px;
        }
        .layout {
          display: grid;
          grid-template-columns: 270px minmax(0, 1fr);
          gap: 20px;
          align-items: start;
        }
        .side {
          position: sticky;
          top: 16px;
          max-height: calc(100vh - 32px);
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
        .nav:focus-visible,
        .tab:focus-visible,
        .link:focus-visible {
          outline: 2px solid var(--mc-accent);
          outline-offset: -2px;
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
        .main {
          display: flex;
          flex-direction: column;
          gap: 16px;
          min-width: 0;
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
        }
        .title .hint {
          margin-left: auto;
        }
        .cols {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(290px, 1fr));
          gap: 16px;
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
        .form {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
          gap: 4px 16px;
          align-items: end;
        }
        .form .wide {
          grid-column: 1 / -1;
        }
        .form input[type="color"] {
          height: 37px;
          padding: 3px;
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
        .check input {
          width: auto;
        }
        .member {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 6px 0;
          border-bottom: 1px solid var(--mc-border-subtle);
        }
        .member:last-child {
          border-bottom: 0;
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
        button:disabled {
          opacity: 0.45;
          cursor: not-allowed;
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
      `,
    ];
  }

  // --- Data ---------------------------------------------------------------

  _formatErr(err: unknown): string {
    if (err == null) return "unknown error";
    if (typeof err === "string") return err;
    return (err as { message?: string }).message || String(err);
  }

  override async _boot() {
    this._stopPolling();
    this._timer = setInterval(() => void this._loadDevices(), POLL_MS);
    await this._refresh();
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this._stopPolling();
  }

  _stopPolling() {
    if (this._timer) clearInterval(this._timer);
    this._timer = null;
  }

  async _refresh() {
    await Promise.all([
      this._loadDevices(),
      this._loadRoster(),
      this._loadPlacement(),
    ]);
  }

  async _loadDevices() {
    try {
      const result = await this.hass!.callWS<{ devices?: Fdn[]; rdns?: Rdn[] }>({
        type: "data_node_nexus/get_devices",
      });
      this._fdns = result?.devices || [];
      this._rdns = result?.rdns || [];
    } catch (err) {
      this._feedback("Devices: " + this._formatErr(err), "err");
    }
  }

  async _loadRoster() {
    try {
      const result = await this.hass!.callWS<{ players?: Player[] }>({
        type: "registration/get_roster",
      });
      this._players = result?.players || [];
    } catch (err) {
      this._feedback("Roster: " + this._formatErr(err), "err");
    }
  }

  async _loadPlacement() {
    const ws = <T,>(command: string) =>
      this.hass!.callWS<T>({ type: `broadcast_group_controller/${command}` });
    try {
      const [devices, areas, groups] = await Promise.all([
        ws<{ devices?: Placement[] }>("list_devices"),
        ws<{ areas?: Area[] }>("list_areas"),
        ws<{ broadcast_groups?: Group[] }>("list_broadcast_groups"),
      ]);
      const s = this._sel;
      const before =
        s.type === "device" ? this._placement(s.kind, s.id) : undefined;
      const untouched =
        this._areaDraft === (before?.area_id || "") &&
        this._groupDraft === (before?.broadcast_group_id || "");
      this._placements = devices?.devices || [];
      if (s.type === "device" && untouched) {
        const after = this._placement(s.kind, s.id);
        this._areaDraft = after?.area_id || "";
        this._groupDraft = after?.broadcast_group_id || "";
      }
      this._areas = areas?.areas || [];
      this._groups = groups?.broadcast_groups || [];
      this._groupsReady = true;
    } catch (err) {
      this._groupsReady = false;
      this._feedback("Broadcast Groups: " + this._formatErr(err), "warn");
    }
  }

  // --- Lookups ------------------------------------------------------------

  _devicesOf(kind: Kind): Presence[] {
    return kind === "dnn" ? this._fdns : this._rdns;
  }

  _placement(kind: string, id: string): Placement | undefined {
    return this._placements.find((p) => p.kind === kind && p.device_id === id);
  }

  _groupOf(kind: Kind, id: string): string {
    return this._placement(kind, id)?.broadcast_group_id || "";
  }

  _groupName(id: string): string {
    const name = this._groups.find((g) => g.broadcast_group_id === id)?.name;
    return name || id;
  }

  _members(kind: string, group: string): Placement[] {
    return this._placements.filter(
      (p) => p.kind === kind && p.broadcast_group_id === group
    );
  }

  /** Live presence; the placement list is only read on load and after edits. */
  _presence(kind: Kind, id: string): string {
    return (
      this._devicesOf(kind).find((d) => d.device_id === id)?.presence ||
      "unknown"
    );
  }

  _online(kind: Kind): number {
    return this._devicesOf(kind).filter((d) => d.presence === "online").length;
  }

  _select(sel: NavTarget) {
    this._sel = sel;
    this._newGroup = "";
    this._addMember = "";
    if (sel.type === "device") {
      const p = this._placement(sel.kind, sel.id);
      this._areaDraft = p?.area_id || "";
      this._groupDraft = p?.broadcast_group_id || "";
    }
  }

  // --- Commands -----------------------------------------------------------

  /** MQTT target for the current selection. */
  _target(): Record<string, unknown> {
    const s = this._sel;
    if (s.type === "device") return { device_id: s.id };
    if (s.type === "group") return { broadcast_group_id: s.id };
    return { target: "all" };
  }

  async _command(service: string, data: Record<string, unknown>, done: string) {
    try {
      await this.hass!.callService("data_node_nexus", service, data);
      this._feedback(done, "ok");
    } catch (err) {
      this._feedback("Failed: " + this._formatErr(err), "err");
    }
  }

  async _sendPage() {
    const message = this._pageMessage.trim();
    if (!message) return this._feedback("Type a message first", "warn");
    let target = this._target();
    if (this._sel.type === "all" && this._pageAudience === "player") {
      if (!this._pagePlayer) return this._feedback("Select a player", "warn");
      target = { player_id: this._pagePlayer };
    } else if (this._sel.type === "all" && this._pageAudience === "filter") {
      if (!this._pageRole && !this._pageNeocorp) {
        return this._feedback("Pick a role or a NeoCorp", "warn");
      }
      target = {};
      if (this._pageRole) target.role = this._pageRole;
      if (this._pageNeocorp) target.neocorp = this._pageNeocorp;
    }
    await this._command(
      "page",
      {
        message,
        duration: this._pageDuration || 10,
        scroll: this._pageScroll,
        ...target,
      },
      "Page sent"
    );
  }

  _sendLed() {
    const rgb = parseInt(this._ledColor.slice(1), 16);
    return this._command(
      "set_led",
      {
        ...this._target(),
        state: this._ledState,
        effect: this._ledEffect,
        brightness: this._ledBrightness,
        r: (rgb >> 16) & 255,
        g: (rgb >> 8) & 255,
        b: rgb & 255,
      },
      "LED command sent"
    );
  }

  _sendHaptic() {
    return this._command(
      "trigger_haptic",
      {
        ...this._target(),
        pattern: this._hapticPattern,
        intensity: this._hapticIntensity,
        duration_ms: this._hapticDuration || 100,
        repeat: this._hapticRepeat || 1,
      },
      "Haptic command sent"
    );
  }

  _placementService(
    service: string,
    kind: Kind,
    id: string,
    data: Record<string, unknown> = {}
  ) {
    return this.hass!.callService("broadcast_group_controller", service, {
      kind,
      device_id: id,
      ...data,
    });
  }

  _assignGroup(kind: Kind, id: string, group: string) {
    return group
      ? this._placementService("set_broadcast_group", kind, id, {
          broadcast_group_id: group,
        })
      : this._placementService("clear_broadcast_group", kind, id);
  }

  async _savePlacement(kind: Kind, id: string) {
    const isNew = this._groupDraft === NEW_GROUP;
    const group = isNew ? this._newGroup.trim() : this._groupDraft;
    if (isNew && !GROUP_ID.test(group)) {
      return this._feedback(
        "Group names use letters, numbers, - and _ only",
        "warn"
      );
    }
    const current = this._placement(kind, id);
    try {
      if (this._areaDraft !== (current?.area_id || "")) {
        await this._placementService("set_area", kind, id, {
          area_id: this._areaDraft,
        });
      }
      if (group !== (current?.broadcast_group_id || "")) {
        await this._assignGroup(kind, id, group);
      }
      this._feedback("Saved", "ok");
      this._groupDraft = group;
      this._newGroup = "";
    } catch (err) {
      this._feedback("Save failed: " + this._formatErr(err), "err");
    }
    await this._loadPlacement();
  }

  async _setMember(kind: Kind, id: string, group: string) {
    try {
      await this._assignGroup(kind, id, group);
      this._feedback(
        `${KIND_LABEL[kind]} ${id} ${group ? "added" : "removed"}`,
        "ok"
      );
      this._addMember = "";
    } catch (err) {
      this._feedback("Failed: " + this._formatErr(err), "err");
    }
    await this._loadPlacement();
  }

  // --- Formatting ---------------------------------------------------------

  _uptime(seconds?: number): string {
    if (seconds == null) return "—";
    const d = Math.floor(seconds / 86400);
    const h = Math.floor((seconds % 86400) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    if (d) return `${d}d ${h}h`;
    return h ? `${h}h ${m}m` : `${m}m ${seconds % 60}s`;
  }

  _bytes(n?: number): string {
    if (n == null) return "—";
    if (n < 1024) return `${n} B`;
    return n < 1048576
      ? `${(n / 1024).toFixed(1)} KB`
      : `${(n / 1048576).toFixed(1)} MB`;
  }

  _uplink(t: RdnTelemetry): string {
    if (t.has_route == null) return "—";
    if (!t.has_route) return "No route";
    if (t.wired) return "Ethernet";
    return `Mesh, ${t.depth} ${t.depth === 1 ? "hop" : "hops"}`;
  }

  _parent(t: RdnTelemetry): string {
    if (!t.parent_id) return "None";
    const id = String(t.parent_id).padStart(2, "0");
    return t.parent_rssi ? `RDN ${id} (${t.parent_rssi} dBm)` : `RDN ${id}`;
  }

  /** A replayed retained report carries no arrival time, so say so. */
  _lastReport(rdn: Rdn): string {
    if (!rdn.telemetry) return "No report yet";
    if (!rdn.last_report_at) return "Stored report, time unknown";
    return `Last report ${new Date(rdn.last_report_at).toLocaleTimeString()}`;
  }

  // --- Building blocks ----------------------------------------------------

  _options(value: string, options: Array<[string, string]>) {
    return options.map(
      ([v, label]) =>
        window.McPanel.html`<option value=${v} .selected=${v === value}>
          ${label}
        </option>`
    );
  }

  _facts(title: string, rows: Array<[string, unknown]>) {
    const html = window.McPanel.html;
    return html`<section class="card">
      <div class="card-header">${title}</div>
      <div class="card-body">
        <dl>
          ${rows.map(
            ([k, v]) =>
              html`<dt>${k}</dt>
                <dd>${v == null || v === "" ? "—" : String(v)}</dd>`
          )}
        </dl>
      </div>
    </section>`;
  }

  _heading(name: string, presence = "", note = "") {
    const html = window.McPanel.html;
    return html`<div class="title">
      ${presence ? html`<span class="dot ${presence}"></span>` : ""}
      <h2>${name}</h2>
      ${presence ? html`<span class="nav-note">${presence}</span>` : ""}
      ${note ? html`<span class="hint">${note}</span>` : ""}
    </div>`;
  }

  // --- Sidebar ------------------------------------------------------------

  _nav(
    name: string,
    sel: NavTarget,
    opts: { presence?: string; note?: string } = {}
  ) {
    const html = window.McPanel.html;
    const active = JSON.stringify(sel) === JSON.stringify(this._sel);
    return html`<button
      type="button"
      class="nav ${active ? "active" : ""}"
      aria-current=${active ? "true" : "false"}
      @click=${() => this._select(sel)}
    >
      ${opts.presence
        ? html`<span class="dot ${opts.presence}" title=${opts.presence}></span>`
        : ""}
      <span class="nav-name">${name}</span>
      <span class="nav-note">${opts.note || ""}</span>
    </button>`;
  }

  _sidebar() {
    const html = window.McPanel.html;
    const find = this._search.trim().toLowerCase();
    const matches = (...text: string[]) =>
      !find || text.some((t) => t.toLowerCase().includes(find));
    const deviceSection = (kind: Kind) => {
      const label = KIND_LABEL[kind];
      const all = this._devicesOf(kind);
      const shown = all.filter((d) =>
        matches(
          `${label} ${d.device_id}`,
          this._groupName(this._groupOf(kind, d.device_id))
        )
      );
      return html`<div class="side-title">
          <span>${label}s</span
          ><span>${this._online(kind)} of ${all.length} online</span>
        </div>
        ${all.length && !find
          ? this._nav(`All ${label}s`, { type: "all", kind })
          : ""}
        ${shown.map((d) =>
          this._nav(
            `${label} ${d.device_id}`,
            { type: "device", kind, id: d.device_id },
            {
              presence: d.presence || "unknown",
              note: this._groupName(this._groupOf(kind, d.device_id)),
            }
          )
        )}
        ${shown.length
          ? ""
          : html`<p class="hint" style="margin:4px 8px">
              ${all.length ? "No match" : "None connected yet"}
            </p>`}`;
    };
    const groups = this._groups.filter((g) =>
      matches(g.broadcast_group_id, g.name || "")
    );
    return html`<nav class="card side" aria-label="Devices and groups">
      <input
        type="search"
        placeholder="Search devices and groups"
        aria-label="Search devices and groups"
        .value=${this._search}
        @input=${(e: Event) => {
          this._search = (e.target as HTMLInputElement).value;
        }}
      />
      ${find
        ? ""
        : html`<div style="margin-top:8px">
            ${this._nav("Overview", { type: "overview" })}
          </div>`}
      ${deviceSection("dnn")} ${deviceSection("rdn")}
      <div class="side-title"><span>Broadcast Groups</span></div>
      ${groups.map((g) => {
        const id = g.broadcast_group_id;
        const count =
          this._members("dnn", id).length + this._members("rdn", id).length;
        return this._nav(
          this._groupName(id),
          { type: "group", id },
          { note: `${count} ${count === 1 ? "device" : "devices"}` }
        );
      })}
      ${groups.length
        ? ""
        : html`<p class="hint" style="margin:4px 8px">
            ${!this._groupsReady
              ? "Unavailable"
              : find
                ? "No match"
                : "None yet. Select a device to create one."}
          </p>`}
    </nav>`;
  }

  // --- Main views ---------------------------------------------------------

  _overview() {
    const html = window.McPanel.html;
    const down = (["dnn", "rdn"] as Kind[]).flatMap((kind) =>
      this._devicesOf(kind)
        .filter((d) => d.presence !== "online")
        .map((d) => ({ kind, id: d.device_id, presence: d.presence }))
    );
    const tile = (kind: Kind) =>
      html`<button
        type="button"
        class="card tile"
        @click=${() => this._select({ type: "all", kind })}
      >
        ${KIND_LABEL[kind]}s online
        <b>${this._online(kind)} / ${this._devicesOf(kind).length}</b>
      </button>`;
    return html`${this._heading("Overview")}
      <div class="tiles">
        ${tile("dnn")} ${tile("rdn")}
        <div class="card tile" style="cursor:default">
          Broadcast Groups<b>${this._groups.length}</b>
        </div>
      </div>
      <section class="card">
        <div class="card-header">Needs attention</div>
        <div class="card-body">
          ${down.length
            ? down.map((d) =>
                this._memberRow(d.kind, d.id, d.presence || "unknown")
              )
            : html`<span class="hint">
                ${this._fdns.length + this._rdns.length
                  ? "Every known device is online."
                  : "No devices yet. They appear here when they first connect."}
              </span>`}
        </div>
      </section>`;
  }

  _memberRow(kind: Kind, id: string, note = "", onRemove?: () => void) {
    const html = window.McPanel.html;
    return html`<div class="member">
      <span class="dot ${this._presence(kind, id)}"></span>
      <button
        type="button"
        class="link"
        @click=${() => this._select({ type: "device", kind, id })}
      >
        ${KIND_LABEL[kind]} ${id}
      </button>
      ${note ? html`<span class="nav-note">${note}</span>` : ""}
      ${onRemove
        ? html`<button
            type="button"
            class="btn-ghost"
            aria-label=${`Remove ${KIND_LABEL[kind]} ${id} from group`}
            @click=${onRemove}
          >
            Remove
          </button>`
        : ""}
    </div>`;
  }

  _placementCard(kind: Kind, id: string) {
    const html = window.McPanel.html;
    if (!this._groupsReady) {
      return html`<section class="card">
        <div class="card-header">Area and group</div>
        <div class="card-body hint">
          Broadcast Group Controller is not available.
        </div>
      </section>`;
    }
    const saved = this._placement(kind, id);
    const changed =
      this._areaDraft !== (saved?.area_id || "") ||
      this._groupDraft !== (saved?.broadcast_group_id || "");
    return html`<section class="card">
      <div class="card-header">Area and group</div>
      <div class="card-body">
        <label for="area">Area</label>
        <select
          id="area"
          @change=${(e: Event) => {
            this._areaDraft = (e.target as HTMLSelectElement).value;
          }}
        >
          ${this._options(this._areaDraft, [
            ["", "No area"],
            ...this._areas.map((a): [string, string] => [
              a.area_id,
              a.name || a.area_id,
            ]),
          ])}
        </select>
        <label for="group">Broadcast Group</label>
        <select
          id="group"
          @change=${(e: Event) => {
            this._groupDraft = (e.target as HTMLSelectElement).value;
          }}
        >
          ${this._options(this._groupDraft, [
            ["", "No group"],
            ...this._groups.map((g): [string, string] => [
              g.broadcast_group_id,
              this._groupName(g.broadcast_group_id),
            ]),
            [NEW_GROUP, "New group…"],
          ])}
        </select>
        ${this._groupDraft === NEW_GROUP
          ? html`<label for="new-group">New group name</label>
              <input
                id="new-group"
                type="text"
                autocomplete="off"
                placeholder="e.g. lobby"
                .value=${this._newGroup}
                @input=${(e: Event) => {
                  this._newGroup = (e.target as HTMLInputElement).value;
                }}
              />`
          : ""}
        <div class="row">
          <button
            type="button"
            class="btn-primary"
            ?disabled=${!changed}
            @click=${() => this._savePlacement(kind, id)}
          >
            Save
          </button>
        </div>
      </div>
    </section>`;
  }

  _fdnView(fdn: Fdn) {
    const html = window.McPanel.html;
    return html`${this._heading(
        `FDN ${fdn.device_id}`,
        fdn.presence || "unknown"
      )}
      <div class="cols">
        ${this._facts("Device", [
          ["Firmware", fdn.firmware],
          ["IP address", fdn.ip],
          ["Signal", fdn.rssi == null ? null : `${fdn.rssi} dBm`],
          ["Uptime", this._uptime(fdn.uptime)],
          ["Free memory", this._bytes(fdn.free_heap)],
        ])}
        ${this._placementCard("dnn", fdn.device_id)}
      </div>
      ${this._controls()}`;
  }

  _rdnView(rdn: Rdn) {
    const html = window.McPanel.html;
    const t = rdn.telemetry;
    const id = rdn.device_id;
    const head = this._heading(
      `RDN ${id}`,
      rdn.presence || "unknown",
      this._lastReport(rdn)
    );
    if (!t) {
      return html`${head}
        <div class="cols">
          <section class="card">
            <div class="card-header">Status</div>
            <div class="card-body hint">
              This RDN has connected but has not sent a readable status report.
            </div>
          </section>
          ${this._placementCard("rdn", id)}
        </div>`;
    }
    const [strong, fair, weak] = t.load?.devices_by_signal || [];
    const causes = t.loss_causes || {};
    return html`${head}
      ${rdn.presence === "online"
        ? ""
        : html`<p class="hint" style="margin:0">
            Not online. These are the last known values.
          </p>`}
      <div class="cols">
        ${this._facts("Connection", [
          ["Role", t.role],
          ["Uplink", this._uplink(t)],
          ["Parent", this._parent(t)],
          ["Path from root", t.path?.join(" → ")],
          ["RDNs below it", t.child_count],
          [
            "Pinned parent",
            t.pinned_parent ? `RDN ${t.pinned_parent}` : "None",
          ],
          ["Tree frozen", t.frozen ? "Yes" : "No"],
        ])}
        ${this._facts("Health", [
          ["Uptime", this._uptime(t.uptime_s)],
          ["Boots", t.boot_count],
          ["Free memory", this._bytes(t.free_heap)],
          ["Longest loop stall", `${t.loop_stall_ms ?? "—"} ms`],
          ["Longest parent gap", `${t.parent_gap_ms ?? "—"} ms`],
          ["Firmware", t.firmware],
          ["MAC", t.mac?.match(/../g)?.join(":")],
        ])}
        ${this._facts("Stability since boot", [
          ["Parent losses", t.parent_losses],
          ["Link dropped", causes.link],
          ["Parent went silent", causes.silence],
          ["Parent lost its route", causes.route],
          ["Loop avoided", causes.loop],
          ["Failed joins", t.join_failures],
          ["Broker sessions", t.broker_sessions],
        ])}
        ${this._facts("Field traffic", [
          ["Devices heard (last 60 s)", t.load?.devices_heard],
          [
            "Strong / fair / weak",
            strong == null ? null : `${strong} / ${fair ?? 0} / ${weak ?? 0}`,
          ],
          ["Frames received", t.load?.field_frames_rx],
          ["Frames sent", t.load?.field_frames_tx],
          ["Sends not acknowledged", t.load?.field_tx_failed],
          ["Relayed up", this._bytes(t.load?.relay_bytes_up)],
          ["Relayed down", this._bytes(t.load?.relay_bytes_down)],
        ])}
        ${this._facts("PDN records", [
          ["PDNs in registry", t.registry_size],
          ["Forwarded", t.records?.forwarded],
          ["Dropped, unknown sender", t.records?.dropped_unknown_sender],
          ["Dropped, offline", t.records?.dropped_offline],
          ["Dropped, queue full", t.load?.uplink_dropped],
        ])}
        ${this._placementCard("rdn", id)}
      </div>`;
  }

  _rdnTable() {
    const html = window.McPanel.html;
    return html`${this._heading("All RDNs")}
      <section class="card scroll">
        <table>
          <thead>
            <tr>
              <th>RDN</th>
              <th>Role</th>
              <th>Uplink</th>
              <th>Parent</th>
              <th>Devices heard</th>
              <th>Parent losses</th>
              <th>Uptime</th>
              <th>Firmware</th>
            </tr>
          </thead>
          <tbody>
            ${this._rdns.map((r) => {
              const t = r.telemetry || {};
              return html`<tr>
                <td>
                  <button
                    type="button"
                    class="link"
                    @click=${() =>
                      this._select({
                        type: "device",
                        kind: "rdn",
                        id: r.device_id,
                      })}
                  >
                    <span class="dot ${r.presence || "unknown"}"></span>RDN
                    ${r.device_id}
                  </button>
                </td>
                <td>${t.role ?? "—"}</td>
                <td>${this._uplink(t)}</td>
                <td>${r.telemetry ? this._parent(t) : "—"}</td>
                <td>${t.load?.devices_heard ?? "—"}</td>
                <td>${t.parent_losses ?? "—"}</td>
                <td>${this._uptime(t.uptime_s)}</td>
                <td>${t.firmware ?? "—"}</td>
              </tr>`;
            })}
          </tbody>
        </table>
      </section>`;
  }

  _groupView(group: string) {
    const html = window.McPanel.html;
    const list = (kind: Kind) => {
      const members = this._members(kind, group);
      return html`<section class="card">
        <div class="card-header">${KIND_LABEL[kind]}s (${members.length})</div>
        <div class="card-body">
          ${members.length
            ? members.map((m) =>
                this._memberRow(
                  kind,
                  m.device_id,
                  "",
                  () => void this._setMember(kind, m.device_id, "")
                )
              )
            : html`<span class="hint">None in this group</span>`}
        </div>
      </section>`;
    };
    const candidates = (["dnn", "rdn"] as Kind[]).flatMap((kind) =>
      this._devicesOf(kind)
        .filter((d) => this._groupOf(kind, d.device_id) !== group)
        .map((d): [string, string] => {
          const now = this._groupOf(kind, d.device_id);
          return [
            `${kind}:${d.device_id}`,
            `${KIND_LABEL[kind]} ${d.device_id}` +
              (now ? ` (moves from ${this._groupName(now)})` : ""),
          ];
        })
    );
    const tvs = this._members("tv", group).length;
    return html`${this._heading(
        this._groupName(group),
        "",
        tvs ? `Also has ${tvs} AlleycatTV ${tvs === 1 ? "screen" : "screens"}` : ""
      )}
      <div class="cols">${list("dnn")} ${list("rdn")}</div>
      <section class="card">
        <div class="card-header">Add a device</div>
        <div class="card-body">
          <div class="row" style="margin-top:0">
            <select
              aria-label="Device to add"
              @change=${(e: Event) => {
                this._addMember = (e.target as HTMLSelectElement).value;
              }}
            >
              ${this._options(this._addMember, [
                ["", candidates.length ? "Select a device" : "No devices to add"],
                ...candidates,
              ])}
            </select>
            <button
              type="button"
              class="btn-primary"
              ?disabled=${!this._addMember}
              @click=${() => {
                const at = this._addMember.indexOf(":");
                void this._setMember(
                  this._addMember.slice(0, at) as Kind,
                  this._addMember.slice(at + 1),
                  group
                );
              }}
            >
              Add
            </button>
          </div>
          <p class="hint">
            RDN firmware does not act on groups yet, so for RDNs this only
            organises them here.
          </p>
        </div>
      </section>
      <section class="card">
        <div class="card-header">Page the FDNs in this group</div>
        <div class="card-body">${this._pageForm()}</div>
      </section>`;
  }

  // --- FDN controls -------------------------------------------------------

  _controls() {
    const html = window.McPanel.html;
    const tabs: Array<[string, string]> = [
      ["page", "Page"],
      ["led", "LED"],
      ["haptic", "Haptic"],
    ];
    return html`<section class="card">
      <div class="tabs" role="tablist">
        ${tabs.map(
          ([key, label]) =>
            html`<button
              type="button"
              role="tab"
              aria-selected=${this._action === key ? "true" : "false"}
              class="tab ${this._action === key ? "active" : ""}"
              @click=${() => {
                this._action = key;
              }}
            >
              ${label}
            </button>`
        )}
      </div>
      <div class="card-body">
        ${this._action === "led"
          ? this._ledForm()
          : this._action === "haptic"
            ? this._hapticForm()
            : this._pageForm()}
      </div>
    </section>`;
  }

  _number(
    label: string,
    value: number,
    min: number,
    max: number,
    set: (n: number) => void
  ) {
    const html = window.McPanel.html;
    return html`<div>
      <label for=${label}>${label}</label>
      <input
        id=${label}
        type="number"
        min=${min}
        max=${max}
        .value=${String(value)}
        @change=${(e: Event) => {
          const input = e.target as HTMLInputElement;
          const n = Math.min(max, Math.max(min, Number(input.value) || min));
          input.value = String(n);
          set(n);
        }}
      />
    </div>`;
  }

  _choice(
    label: string,
    value: string,
    options: Array<[string, string]>,
    set: (v: string) => void
  ) {
    const html = window.McPanel.html;
    return html`<div>
      <label for=${label}>${label}</label>
      <select
        id=${label}
        @change=${(e: Event) => set((e.target as HTMLSelectElement).value)}
      >
        ${this._options(value, options)}
      </select>
    </div>`;
  }

  _pageForm() {
    const html = window.McPanel.html;
    const toAll = this._sel.type === "all";
    return html`<div class="form">
        ${toAll
          ? this._choice(
              "Send to",
              this._pageAudience,
              [
                ["all", "Every FDN"],
                ["player", "One player"],
                ["filter", "Role or NeoCorp"],
              ],
              (v) => {
                this._pageAudience = v;
              }
            )
          : ""}
        ${toAll && this._pageAudience === "player"
          ? this._choice(
              "Player",
              this._pagePlayer,
              [
                ["", "Select a player"],
                ...this._players.map((p): [string, string] => [
                  p.id || "",
                  [p.name || p.id, p.role, p.neocorp].filter(Boolean).join(", "),
                ]),
              ],
              (v) => {
                this._pagePlayer = v;
              }
            )
          : ""}
        ${toAll && this._pageAudience === "filter"
          ? html`${this._choice(
              "Role",
              this._pageRole,
              [
                ["", "Any"],
                ["hunter", "Hunter"],
                ["bounty", "Bounty"],
              ],
              (v) => {
                this._pageRole = v;
              }
            )}
            ${this._choice(
              "NeoCorp",
              this._pageNeocorp,
              [
                ["", "Any"],
                ["freelancer", "Freelancer"],
                ["helix", "Helix"],
                ["endline", "Endline"],
                ["reboot", "Reboot"],
              ],
              (v) => {
                this._pageNeocorp = v;
              }
            )}`
          : ""}
        <div class="wide">
          <label for="message">Message</label>
          <textarea
            id="message"
            rows="3"
            .value=${this._pageMessage}
            @input=${(e: Event) => {
              this._pageMessage = (e.target as HTMLTextAreaElement).value;
            }}
          ></textarea>
        </div>
        ${this._number("Show for (seconds)", this._pageDuration, 1, 60, (n) => {
          this._pageDuration = n;
        })}
        <label class="check">
          <input
            type="checkbox"
            .checked=${this._pageScroll}
            @change=${(e: Event) => {
              this._pageScroll = (e.target as HTMLInputElement).checked;
            }}
          />
          Scroll long text
        </label>
      </div>
      <div class="row">
        <button
          type="button"
          class="btn-primary"
          @click=${() => this._sendPage()}
        >
          Send page
        </button>
      </div>`;
  }

  _ledForm() {
    const html = window.McPanel.html;
    return html`<div class="form">
        <label class="check">
          <input
            type="checkbox"
            .checked=${this._ledState}
            @change=${(e: Event) => {
              this._ledState = (e.target as HTMLInputElement).checked;
            }}
          />
          LED on
        </label>
        <div>
          <label for="color">Color</label>
          <input
            id="color"
            type="color"
            .value=${this._ledColor}
            @input=${(e: Event) => {
              this._ledColor = (e.target as HTMLInputElement).value;
            }}
          />
        </div>
        ${this._choice(
          "Effect",
          this._ledEffect,
          [
            ["solid", "Solid"],
            ["blink", "Blink"],
            ["pulse", "Pulse"],
            ["rainbow", "Rainbow"],
          ],
          (v) => {
            this._ledEffect = v;
          }
        )}
        ${this._number("Brightness (0–255)", this._ledBrightness, 0, 255, (n) => {
          this._ledBrightness = n;
        })}
      </div>
      <div class="row">
        <button type="button" class="btn-primary" @click=${() => this._sendLed()}>
          Set LED
        </button>
      </div>`;
  }

  _hapticForm() {
    const html = window.McPanel.html;
    return html`<div class="form">
        ${this._choice(
          "Pattern",
          this._hapticPattern,
          [
            ["short", "Short"],
            ["long", "Long"],
            ["double", "Double"],
            ["sos", "SOS"],
            ["custom", "Custom"],
          ],
          (v) => {
            this._hapticPattern = v;
          }
        )}
        ${this._number("Intensity (0–255)", this._hapticIntensity, 0, 255, (n) => {
          this._hapticIntensity = n;
        })}
        ${this._number("Duration (ms)", this._hapticDuration, 1, 5000, (n) => {
          this._hapticDuration = n;
        })}
        ${this._number("Repeat", this._hapticRepeat, 1, 20, (n) => {
          this._hapticRepeat = n;
        })}
      </div>
      <div class="row">
        <button
          type="button"
          class="btn-primary"
          @click=${() => this._sendHaptic()}
        >
          Trigger haptic
        </button>
      </div>`;
  }

  _mainView() {
    const html = window.McPanel.html;
    const s = this._sel;
    if (s.type === "overview") return this._overview();
    if (s.type === "group") return this._groupView(s.id);
    if (s.type === "all") {
      return s.kind === "rdn"
        ? this._rdnTable()
        : html`${this._heading("All FDNs")} ${this._controls()}`;
    }
    const rdn =
      s.kind === "rdn" && this._rdns.find((d) => d.device_id === s.id);
    if (rdn) return this._rdnView(rdn);
    const fdn =
      s.kind === "dnn" && this._fdns.find((d) => d.device_id === s.id);
    if (fdn) return this._fdnView(fdn);
    return html`${this._heading(`${KIND_LABEL[s.kind]} ${s.id}`)}
      <p class="hint">
        This device is not connected. It was removed, or has not been seen since
        Home Assistant restarted.
      </p>`;
  }

  override render() {
    const html = window.McPanel.html;
    return html`
      <div class="wrap">
        <header class="page-header">
          <h1>Data Node Nexus</h1>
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
}

customElements.define("dnn-panel", DnnPanel);
