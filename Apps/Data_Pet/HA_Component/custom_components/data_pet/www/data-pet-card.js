/**
 * DataPet card — status, player pet lookup, ruleset tools, action report.
 *
 * Served by the data_pet integration at /data_pet_static/data-pet-card.js and
 * loaded on every dashboard (no resource step). Add to a dashboard with:
 *   type: custom:data-pet-card
 *
 * Talks only to data_pet/* websocket commands; the integration speaks
 * protobuf to the DataPet server and MCS.
 */
const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

class DataPetCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._state = {
      health: null, healthDetail: "", summary: null, players: [], playersError: "",
      playerId: "", lookup: null, lookupError: "", rulesets: [], copyFrom: "", copyTo: "",
      reload: null, report: null, showReport: false, busy: false, message: "", messageKind: "",
    };
    this._started = false;
  }

  setConfig(config) {
    this._config = config || {};
  }

  set hass(hass) {
    this._hass = hass;
    if (!this._started) {
      this._started = true;
      this._refresh();
    }
  }

  getCardSize() {
    return 6;
  }

  _set(patch) {
    Object.assign(this._state, patch);
    this._render();
  }

  async _ws(type, extra = {}) {
    return this._hass.callWS({ type, ...extra });
  }

  _err(e) {
    return (e && (e.message || e.code)) || String(e);
  }

  async _refresh() {
    this._set({ busy: true });
    const [health, summary, rulesets, players] = await Promise.allSettled([
      this._ws("data_pet/health"),
      this._ws("data_pet/summary"),
      this._ws("data_pet/rulesets"),
      this._ws("data_pet/players"),
    ]);
    const h = health.status === "fulfilled" ? health.value : { online: false, detail: this._err(health.reason) };
    const list = rulesets.status === "fulfilled" ? rulesets.value.rulesets || [] : [];
    this._set({
      busy: false,
      health: h,
      healthDetail: h.detail || "",
      summary: summary.status === "fulfilled" ? summary.value : null,
      rulesets: list,
      copyFrom: this._state.copyFrom || (list.find((r) => r.active) || list[0] || {}).name || "",
      players: players.status === "fulfilled" ? players.value.players || [] : [],
      playersError: players.status === "rejected" ? this._err(players.reason) : "",
    });
  }

  async _lookup(playerId) {
    this._set({ playerId, lookup: null, lookupError: "" });
    if (!playerId) return;
    try {
      this._set({ lookup: await this._ws("data_pet/lookup", { player_id: playerId }) });
    } catch (e) {
      this._set({ lookupError: this._err(e) });
    }
  }

  async _delete() {
    const p = this._state.players.find((x) => x.id === this._state.playerId);
    if (!confirm(`Delete the pet of ${p ? p.name : "this player"}? This cannot be undone.`)) return;
    try {
      await this._ws("data_pet/delete_creature", { player_id: this._state.playerId });
      this._set({ message: "Pet deleted", messageKind: "ok" });
      await this._lookup(this._state.playerId);
      await this._refresh();
    } catch (e) {
      this._set({ message: "Delete failed: " + this._err(e), messageKind: "err" });
    }
  }

  async _copy() {
    const { copyFrom, copyTo } = this._state;
    if (!copyFrom || !copyTo.trim()) {
      this._set({ message: "Pick a ruleset and type the new name", messageKind: "warn" });
      return;
    }
    try {
      const info = await this._ws("data_pet/ruleset_copy", { from_name: copyFrom, to_name: copyTo.trim() });
      this._set({
        copyTo: "",
        message: `Copied ${copyFrom} as ${info.name}. Point the event's data_pet.ruleset setting at it in Game Master.`,
        messageKind: "ok",
      });
      await this._refresh();
    } catch (e) {
      this._set({ message: "Copy failed: " + this._err(e), messageKind: "err" });
    }
  }

  async _reload() {
    try {
      const info = await this._ws("data_pet/ruleset_reload");
      this._set({ reload: info, message: info.errors?.length ? "" : `Reloaded ${info.name} v${info.version}`, messageKind: "ok" });
      await this._refresh();
    } catch (e) {
      this._set({ message: "Reload failed: " + this._err(e), messageKind: "err" });
    }
  }

  async _toggleReport() {
    if (this._state.showReport) {
      this._set({ showReport: false });
      return;
    }
    try {
      this._set({ showReport: true, report: await this._ws("data_pet/report") });
    } catch (e) {
      this._set({ showReport: false, message: "Report failed: " + this._err(e), messageKind: "err" });
    }
  }

  _statusHtml() {
    const { health, healthDetail, summary } = this._state;
    const online = health && health.online;
    const h = (health && health.health) || {};
    const ruleset = h.ruleset || {};
    const reason = h.ruleset_reason === "event" ? "chosen by the event" : "default (event names none or an invalid one)";
    return `
      <div class="row"><span class="dot ${online ? (h.ok ? "ok" : "warn") : "err"}"></span>
        <strong>${online ? (h.ok ? "Online" : "Online, no valid ruleset") : "Offline"}</strong>
        ${online ? "" : `<span class="muted">${esc(healthDetail)}</span>`}</div>
      ${online ? `
        <div class="grid">
          <span>Ruleset</span><span>${esc(ruleset.name || "—")} v${esc(ruleset.version || 0)} <span class="muted">· ${esc(reason)}</span></span>
          <span>Event</span><span>${h.active_event_id ? (h.event_open ? "Open" : "Closed") : "No active event"}</span>
          <span>MCS</span><span>${h.mcs_reachable ? "Reachable" : "Unreachable (using last known event)"}</span>
          <span>Creatures</span><span>${summary ? `${esc(summary.creatures)} <span class="muted">· ${esc(summary.hatched_today)} hatched today</span>` : "—"}</span>
        </div>` : ""}`;
  }

  _lookupHtml() {
    const { players, playersError, playerId, lookup, lookupError } = this._state;
    let body = "";
    if (lookupError) body = `<p class="err">${esc(lookupError)}</p>`;
    else if (lookup && !lookup.has_pet) body = `<p class="muted">No pet yet. It hatches on the player's first plug-in.</p>`;
    else if (lookup && lookup.pet) {
      const c = lookup.pet.creature;
      const stats = (c.stats || []).map((s) => `<span>${esc(s.label)}</span><span>${esc(s.value)} / ${esc(s.max)}</span>`).join("");
      body = `
        <div class="grid">
          <span>Stage</span><span>${esc(c.stage_label)} <span class="muted">(${esc(c.stage_id)})</span></span>
          <span>Mood</span><span>${esc(c.mood_key)}</span>
          <span>Age</span><span>${(Number(c.age_open_minutes) / 60).toFixed(1)} open hours</span>
          <span>Visits</span><span>${esc(lookup.pet.visits)}</span>
          ${stats}
        </div>
        <button class="ghost danger" id="delete">Delete pet</button>`;
    }
    const options = players.map((p) => `<option value="${esc(p.id)}" ${p.id === playerId ? "selected" : ""}>${esc(p.name)}${p.pdn_code ? " · " + esc(p.pdn_code) : ""}</option>`).join("");
    return `
      <h3>Player lookup</h3>
      ${playersError ? `<p class="err">Roster: ${esc(playersError)}</p>` : ""}
      <select id="player"><option value="">Pick a player…</option>${options}</select>
      ${body}`;
  }

  _rulesetsHtml() {
    const { rulesets, copyFrom, copyTo, reload } = this._state;
    const rows = rulesets.map((r) => `
      <li><strong>${esc(r.name)}</strong> v${esc(r.version)} ${r.active ? '<span class="pill">active</span>' : ""}
        ${r.errors && r.errors.length ? `<div class="err small">${r.errors.map(esc).join("<br>")}</div>` : ""}</li>`).join("");
    const opts = rulesets.map((r) => `<option value="${esc(r.name)}" ${r.name === copyFrom ? "selected" : ""}>${esc(r.name)}</option>`).join("");
    const reloadErr = reload && reload.errors && reload.errors.length
      ? `<div class="err small"><strong>${esc(reload.name)}:</strong><br>${reload.errors.map(esc).join("<br>")}</div>` : "";
    return `
      <h3>Rulesets</h3>
      <ul>${rows || '<li class="muted">None found</li>'}</ul>
      <div class="inline">
        <select id="copy-from">${opts}</select>
        <input id="copy-to" placeholder="Copy as… (e.g. neo-2028)" value="${esc(copyTo)}">
        <button id="copy">Copy</button>
      </div>
      <button class="ghost" id="reload">Reload from disk</button>
      ${reloadErr}`;
  }

  _reportHtml() {
    const r = this._state.report;
    if (!this._state.showReport || !r) return "";
    const rows = (r.actions || []).map((a) => `<tr><td>${esc(a.action_id)}</td><td>${esc(a.uses)}</td><td>${esc(a.hits)}</td><td>${esc(a.misses)}</td><td>${esc(a.refused)}</td></tr>`).join("");
    const evo = Object.entries(r.evolutions || {}).map(([k, v]) => `${esc(k)} ×${esc(v)}`).join(", ");
    return `
      <p class="muted">${esc(r.total_actions)} actions · ${esc(r.players)} players · ${Number(r.avg_visits || 0).toFixed(1)} visits per pet</p>
      <table><tr><th>Action</th><th>Uses</th><th>Hits</th><th>Misses</th><th>Refused</th></tr>${rows}</table>
      ${evo ? `<p class="muted small">Stages reached by action: ${evo}</p>` : ""}`;
  }

  _render() {
    const s = this._state;
    this.shadowRoot.innerHTML = `
      <style>
        :host { display: block; }
        ha-card { padding: 16px; }
        h2 { margin: 0 0 10px; font-size: 18px; display: flex; justify-content: space-between; align-items: center; }
        h3 { margin: 16px 0 6px; font-size: 13px; text-transform: uppercase; letter-spacing: .06em; color: var(--secondary-text-color); }
        .row { display: flex; gap: 8px; align-items: center; }
        .dot { width: 10px; height: 10px; border-radius: 50%; background: var(--error-color, #db4437); }
        .dot.ok { background: var(--success-color, #43a047); } .dot.warn { background: var(--warning-color, #ffa600); }
        .grid { display: grid; grid-template-columns: 7em 1fr; gap: 4px 10px; margin: 8px 0; font-size: 14px; }
        .grid > span:nth-child(odd) { color: var(--secondary-text-color); }
        .muted { color: var(--secondary-text-color); } .small { font-size: 12px; }
        .err { color: var(--error-color, #db4437); } .ok { color: var(--success-color, #43a047); }
        .warn { color: var(--warning-color, #ffa600); }
        select, input { width: 100%; box-sizing: border-box; padding: 6px 8px; font: inherit;
          background: var(--secondary-background-color); color: var(--primary-text-color);
          border: 1px solid var(--divider-color); border-radius: 6px; }
        .inline { display: grid; grid-template-columns: 1fr 1fr auto; gap: 6px; margin-top: 6px; }
        button { font: inherit; padding: 6px 12px; border-radius: 6px; cursor: pointer; border: 0;
          background: var(--primary-color); color: var(--text-primary-color, #fff); }
        button.ghost { background: none; border: 1px solid var(--divider-color); color: var(--primary-text-color); margin-top: 8px; }
        button.danger { color: var(--error-color, #db4437); }
        ul { margin: 0; padding-left: 18px; } li { margin: 2px 0; }
        .pill { font-size: 11px; padding: 1px 6px; border-radius: 8px; background: var(--primary-color); color: var(--text-primary-color, #fff); }
        table { width: 100%; border-collapse: collapse; font-size: 13px; }
        th, td { text-align: left; padding: 3px 4px; border-bottom: 1px solid var(--divider-color); }
      </style>
      <ha-card>
        <h2>DataPet <button class="ghost" id="refresh" ${s.busy ? "disabled" : ""}>${s.busy ? "…" : "Refresh"}</button></h2>
        ${this._statusHtml()}
        ${s.message ? `<p class="${esc(s.messageKind)}">${esc(s.message)}</p>` : ""}
        ${this._lookupHtml()}
        ${this._rulesetsHtml()}
        <h3>Balancing</h3>
        <button class="ghost" id="report">${s.showReport ? "Hide" : "Show"} action report</button>
        ${this._reportHtml()}
      </ha-card>`;
    const $ = (id) => this.shadowRoot.getElementById(id);
    $("refresh").onclick = () => this._refresh();
    $("player").onchange = (e) => this._lookup(e.target.value);
    if ($("delete")) $("delete").onclick = () => this._delete();
    $("copy-from").onchange = (e) => { this._state.copyFrom = e.target.value; };
    $("copy-to").oninput = (e) => { this._state.copyTo = e.target.value; };
    $("copy").onclick = () => this._copy();
    $("reload").onclick = () => this._reload();
    $("report").onclick = () => this._toggleReport();
  }
}

if (!customElements.get("data-pet-card")) {
  customElements.define("data-pet-card", DataPetCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "data-pet-card", name: "DataPet", description: "DataPet server status, pet lookup and ruleset tools" });
}
