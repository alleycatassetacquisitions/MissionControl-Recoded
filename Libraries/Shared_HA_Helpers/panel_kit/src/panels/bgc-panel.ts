/// <reference path="../mc-panel/globals.d.ts" />
/**
 * Broadcast Group Controller panel — Area placement + Broadcast Group membership.
 *
 * Sidebar picks a device or a group; the main area edits it.
 * Extends McPanelBase. Reads via websocket; writes via hass.callService only.
 */

import { heading, nav, options, withLayout } from "../shared/layout";

type BgcDevice = {
  kind: string;
  device_id: string;
  presence?: string;
  broadcast_group_id?: string;
  area_id?: string;
};

type BgcArea = { area_id: string; name?: string };

type BgcGroup = { broadcast_group_id: string; name?: string };

type NavTarget =
  | { type: "overview" }
  | { type: "device"; kind: string; id: string }
  | { type: "group"; id: string };

/** Sidebar sections, in order. Kinds match SUPPORTED_KINDS in const.py. */
const KINDS: Array<[string, string]> = [
  ["tv", "AlleycatTV screens"],
  ["dnn", "FDNs"],
  ["rdn", "RDNs"],
  ["ldn", "LDNs"],
];
const deviceName = (kind: string, id: string) =>
  kind === "tv" ? id : `${kind === "dnn" ? "FDN" : kind.toUpperCase()} ${id}`;

class BroadcastGroupControllerPanel extends window.McPanel.Base {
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
      _addMember: { state: true },
    };
  }

  declare _devices: BgcDevice[];
  declare _areas: BgcArea[];
  declare _groups: BgcGroup[];
  declare _sel: NavTarget;
  declare _search: string;
  declare _areaDraft: string;
  declare _groupDraft: string;
  declare _addMember: string;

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

  _formatErr(err: unknown): string {
    if (err == null) return "unknown error";
    if (typeof err === "string") return err;
    const e = err as { message?: string; error?: string };
    if (e.message) return e.message;
    if (e.error) return e.error;
    try {
      return JSON.stringify(err);
    } catch (_) {
      return String(err);
    }
  }

  // --- Data ---------------------------------------------------------------

  override async _boot() {
    await this._load();
  }

  async _refresh() {
    if (await this._load()) this._feedback("Refreshed", "ok");
  }

  /** Reload everything. Returns false when a problem was reported. */
  async _load(): Promise<boolean> {
    if (!this.hass) return false;
    try {
      const [devRes, areaRes] = await Promise.all([
        this.hass.callWS<{ devices?: BgcDevice[] }>({
          type: "broadcast_group_controller/list_devices",
        }),
        this.hass.callWS<{ areas?: BgcArea[] }>({
          type: "broadcast_group_controller/list_areas",
        }),
      ]);
      const untouched = !this._changed();
      this._devices = Array.isArray(devRes?.devices) ? devRes.devices : [];
      this._areas = Array.isArray(areaRes?.areas) ? areaRes.areas : [];
      if (untouched) this._seedDrafts();
    } catch (err) {
      const msg = this._formatErr(err);
      this._feedback(
        /unknown_command|not found/i.test(msg)
          ? "Add Broadcast Group Controller integration (Settings → Devices & services)"
          : msg,
        "err"
      );
      return false;
    }

    // Groups are optional so an older BGC (pre list_broadcast_groups) still loads.
    try {
      const groupRes = await this.hass.callWS<{
        broadcast_groups?: BgcGroup[];
      }>({
        type: "broadcast_group_controller/list_broadcast_groups",
      });
      this._groups = Array.isArray(groupRes?.broadcast_groups)
        ? groupRes.broadcast_groups
        : [];
      return true;
    } catch (err) {
      this._groups = [];
      const msg = this._formatErr(err);
      this._feedback(
        /unknown_command/i.test(msg)
          ? "Redeploy broadcast_group_controller + restart HA for the group list"
          : `Groups unavailable: ${msg}`,
        "warn"
      );
      return false;
    }
  }

  // --- Lookups ------------------------------------------------------------

  _device(kind: string, id: string): BgcDevice | undefined {
    return this._devices.find((d) => d.kind === kind && d.device_id === id);
  }

  _selectedDevice(): BgcDevice | undefined {
    const s = this._sel;
    return s.type === "device" ? this._device(s.kind, s.id) : undefined;
  }

  _groupName(id: string): string {
    const name = this._groups.find((g) => g.broadcast_group_id === id)?.name;
    return name || id;
  }

  /** Known groups plus any still assigned to a device. */
  _groupIds(): string[] {
    const ids = new Set([
      ...this._groups.map((g) => (g.broadcast_group_id || "").trim()),
      ...this._devices.map((d) => (d.broadcast_group_id || "").trim()),
    ]);
    ids.delete("");
    return [...ids].sort((a, b) => a.localeCompare(b));
  }

  _members(group: string): BgcDevice[] {
    return this._devices.filter((d) => d.broadcast_group_id === group);
  }

  _changed(): boolean {
    const d = this._selectedDevice();
    return (
      !!d &&
      (this._areaDraft !== (d.area_id || "") ||
        this._groupDraft !== (d.broadcast_group_id || ""))
    );
  }

  _seedDrafts() {
    const d = this._selectedDevice();
    this._areaDraft = d?.area_id || "";
    this._groupDraft = d?.broadcast_group_id || "";
  }

  _select(sel: NavTarget) {
    this._sel = sel;
    this._addMember = "";
    this._seedDrafts();
  }

  // --- Actions ------------------------------------------------------------

  _call(service: string, d: BgcDevice, data: Record<string, unknown> = {}) {
    return this.hass!.callService("broadcast_group_controller", service, {
      kind: d.kind,
      device_id: d.device_id,
      ...data,
    });
  }

  _assignGroup(d: BgcDevice, group: string) {
    return group
      ? this._call("set_broadcast_group", d, { broadcast_group_id: group })
      : this._call("clear_broadcast_group", d);
  }

  async _save(d: BgcDevice) {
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

  async _setMember(d: BgcDevice, group: string) {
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

  async _forceRepublish(d: BgcDevice) {
    try {
      const result = await this.hass!.callWS<{
        acked?: boolean | null;
        ack_supported?: boolean;
        broadcast_group_id?: string;
        detail?: string;
      }>({
        type: "broadcast_group_controller/force_republish_membership",
        kind: d.kind,
        device_id: d.device_id,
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

  async _removeDevice(d: BgcDevice) {
    const label = deviceName(d.kind, d.device_id);
    if (
      !window.confirm(
        `Remove ${label} from the fabric?\n\nThis deletes the HA device and clears retained MQTT so the name can be reused or retired.`
      )
    ) {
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

  _nav(name: string, sel: NavTarget, opts: { presence?: string; note?: string } = {}) {
    const active = JSON.stringify(sel) === JSON.stringify(this._sel);
    return nav(name, active, () => this._select(sel), opts);
  }

  _sidebar() {
    const html = window.McPanel.html;
    const find = this._search.trim().toLowerCase();
    const matches = (...text: string[]) =>
      !find || text.some((t) => t.toLowerCase().includes(find));
    const groups = this._groupIds().filter((id) => matches(id, this._groupName(id)));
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
      ${KINDS.map(([kind, label]) => {
        const all = this._devices.filter((d) => d.kind === kind);
        const shown = all.filter((d) =>
          matches(
            deviceName(kind, d.device_id),
            this._groupName(d.broadcast_group_id || "")
          )
        );
        const online = all.filter((d) => d.presence === "online").length;
        return html`<div class="side-title">
            <span>${label}</span><span>${online} of ${all.length} online</span>
          </div>
          ${shown.map((d) =>
            this._nav(
              deviceName(kind, d.device_id),
              { type: "device", kind, id: d.device_id },
              {
                presence: d.presence || "unknown",
                note: this._groupName(d.broadcast_group_id || ""),
              }
            )
          )}
          ${shown.length
            ? ""
            : html`<p class="hint">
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
      ${groups.length
        ? ""
        : html`<p class="hint">
            ${find ? "No match" : "None yet. Create one in AlleycatTV Content, then Refresh."}
          </p>`}
    </nav>`;
  }

  _row(d: BgcDevice, note: string, onRemove?: () => void) {
    const html = window.McPanel.html;
    const name = deviceName(d.kind, d.device_id);
    return html`<div class="member">
      <span class="dot ${d.presence || "unknown"}"></span>
      <button
        type="button"
        class="link"
        @click=${() =>
          this._select({ type: "device", kind: d.kind, id: d.device_id })}
      >
        ${name}
      </button>
      ${note ? html`<span class="nav-note">${note}</span>` : ""}
      ${onRemove
        ? html`<button
            type="button"
            class="btn-ghost"
            aria-label=${`Remove ${name} from group`}
            @click=${onRemove}
          >
            Remove
          </button>`
        : ""}
    </div>`;
  }

  _overview() {
    const html = window.McPanel.html;
    // RDN and LDN firmware ignores groups, so one without a group needs nothing.
    const unassigned = this._devices.filter(
      (d) => !["rdn", "ldn"].includes(d.kind) && !d.broadcast_group_id
    );
    const offline = this._devices.filter((d) => d.presence !== "online");
    const list = (title: string, rows: BgcDevice[], note: string, none: string) =>
      html`<section class="card">
        <div class="card-header">${title}</div>
        <div class="card-body">
          ${rows.length
            ? html`<p class="hint">${note}</p>
                ${rows.map((d) => this._row(d, d.presence || "unknown"))}`
            : html`<span class="hint">${none}</span>`}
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
          this._devices.length
            ? "Every screen and FDN has a group."
            : "No devices yet. They appear here when they first connect."
        )}
        ${list(
          "Offline",
          offline,
          "Select a device to remove it if it is no longer used.",
          "Nothing is offline."
        )}
      </div>`;
  }

  _deviceView(d: BgcDevice) {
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
              @change=${(e: Event) => {
                this._areaDraft = (e.target as HTMLSelectElement).value;
              }}
            >
              ${options(this._areaDraft, [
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
              ${options(this._groupDraft, [
                ["", "No group"],
                ...this._groupIds().map((id): [string, string] => {
                  const name = this._groupName(id);
                  return [id, name === id ? id : `${name} (${id})`];
                }),
              ])}
            </select>
            ${this._groupIds().length
              ? ""
              : html`<p class="hint">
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
              ${canResend
                ? ""
                : online
                  ? "It needs a saved group first."
                  : "It has to be online first."}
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

  _groupView(group: string) {
    const html = window.McPanel.html;
    const members = this._members(group);
    const candidates = this._devices.filter((d) => d.broadcast_group_id !== group);
    const key = (d: BgcDevice) => `${d.kind}:${d.device_id}`;
    return html`${heading(this._groupName(group), "", `Group ID: ${group}`)}
      <section class="card">
        <div class="card-header">Devices (${members.length})</div>
        <div class="card-body">
          ${members.length
            ? members.map((d) =>
                this._row(d, d.presence || "unknown", () => void this._setMember(d, ""))
              )
            : html`<span class="hint">None in this group</span>`}
        </div>
      </section>
      <section class="card">
        <div class="card-header">Add a device</div>
        <div class="card-body inline">
          <select
            aria-label="Device to add"
            @change=${(e: Event) => {
              this._addMember = (e.target as HTMLSelectElement).value;
            }}
          >
            ${options(this._addMember, [
              ["", candidates.length ? "Select a device" : "No devices to add"],
              ...candidates.map((d): [string, string] => [
                key(d),
                deviceName(d.kind, d.device_id) +
                  (d.broadcast_group_id
                    ? ` (moves from ${this._groupName(d.broadcast_group_id)})`
                    : ""),
              ]),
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

  override render() {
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
}

customElements.define(
  "broadcast-group-controller-panel",
  BroadcastGroupControllerPanel
);
