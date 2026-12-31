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
  var ESC = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  };
  var esc = (s) => s.replace(/[&<>"']/g, (c) => ESC[c]);
  function navHtml(key, name, active, opts = {}) {
    return `<button type="button" class="nav ${active ? "active" : ""}"
      aria-current="${active}" data-nav="${esc(key)}">
    ${opts.presence ? `<span class="dot ${esc(opts.presence)}"></span>` : ""}
    <span class="nav-name" title="${esc(name)}">${esc(name)}</span>
    <span class="nav-note">${esc(opts.note || "")}</span>
  </button>`;
  }

  // src/panels/bug-buster-panel.ts
  var BugBusterPanel = class extends window.McPanel.Base {
    constructor() {
      super();
      this.legacyPaint = true;
      this._panel = null;
      this._hosts = [];
      this._selected = null;
      this._mqtt = [];
      this._mqttPaused = false;
      this._mqttHideReports = false;
      this._mqttSeq = 0;
      this._mqttFilter = "";
      this._mqttTopic = "mc/#";
      this._mqttCount = 0;
      this._mqttWindow = [];
      this._polledAt = null;
      this._proxmoxError = null;
      this._proxmoxErrorKind = null;
      this._proxmoxUrl = "";
      this._proxmoxNode = "";
      this._inventory = {};
      this._health = [];
      this._deviceLogs = [];
      this._logsPage = 1;
      this._logsPerPage = 20;
      this._logsError = null;
      this._logsLoading = false;
      this._unsubs = [];
      this._termUnsub = null;
      this._term = null;
      this._fit = null;
      this._termConnected = false;
      this._termVmid = null;
      this._resizeObs = null;
      this._page = "overview";
    }
    static get styles() {
      return withLayout(
        super.styles,
        window.McPanel.css`
        /* Pages that hold a live log or console fill the window. */
        .fill {
          display: flex;
          flex-direction: column;
          box-sizing: border-box;
          height: calc(100vh - 170px);
          min-height: 340px;
        }
        #mqtt-log {
          flex: 1;
          min-height: 0;
          margin-top: 12px;
          overflow: auto;
          overscroll-behavior: contain;
          font-size: 13px;
        }
        .mqtt-row {
          border-bottom: 1px solid var(--mc-border-subtle);
        }
        .mqtt-row summary {
          cursor: pointer;
        }
        .mqtt-row summary:hover {
          background: color-mix(in srgb, var(--mc-accent) 8%, transparent);
        }
        .mqtt-row summary:focus-visible {
          outline: 1px solid var(--mc-accent);
          outline-offset: -1px;
        }
        /* The info strip: one line per message. */
        .strip {
          display: flex;
          align-items: baseline;
          gap: 10px;
          padding: 7px 6px;
          list-style: none;
        }
        .strip::-webkit-details-marker {
          display: none;
        }
        .strip::before {
          content: "▸";
          color: var(--mc-text-secondary);
        }
        .mqtt-row[open] > .strip::before {
          content: "▾";
        }
        .strip .ts,
        .strip .kind {
          flex: none;
          color: var(--mc-text-secondary);
        }
        .strip .topic {
          flex: 0 1 auto;
          max-width: 45%;
          color: var(--mc-accent);
        }
        .strip .facts {
          flex: 1 1 0;
          min-width: 0;
        }
        .strip .topic,
        .strip .facts {
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .strip .flag {
          flex: none;
          color: var(--mc-magenta);
        }
        .mqtt-body {
          padding: 2px 6px 12px 26px;
        }
        .mqtt-body .warn {
          margin-bottom: 6px;
          color: var(--mc-magenta);
          overflow-wrap: anywhere;
        }
        .mqtt-body .payload {
          margin: 0;
          font: inherit;
          white-space: pre-wrap;
          overflow-wrap: anywhere;
        }
        .fields {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(min(250px, 100%), 1fr));
          gap: 3px 24px;
        }
        .field {
          display: flex;
          justify-content: space-between;
          gap: 12px;
        }
        .field.long {
          grid-column: 1 / -1;
          justify-content: flex-start;
        }
        .field .name,
        .node > summary {
          color: var(--mc-text-secondary);
        }
        .field .value {
          min-width: 0;
          white-space: pre-wrap;
          overflow-wrap: anywhere;
        }
        .node {
          margin-top: 6px;
        }
        .node > summary {
          padding: 3px 0;
        }
        .node > summary b {
          color: var(--mc-accent);
          font-weight: normal;
        }
        .node > .inner {
          margin-left: 5px;
          padding: 2px 0 2px 14px;
          border-left: 1px solid var(--mc-border-input);
        }
        @media (max-width: 700px) {
          .strip {
            flex-wrap: wrap;
            gap: 2px 10px;
          }
          .strip .topic {
            max-width: 100%;
          }
          .strip .facts {
            flex-basis: 100%;
          }
        }
        #mqtt-filter {
          flex: 1;
          width: auto;
          min-width: 160px;
        }
        .preset.is-active {
          background: color-mix(in srgb, var(--mc-accent) 18%, transparent);
        }
        #xterm {
          flex: 1;
          min-height: 0;
          box-sizing: border-box;
          padding: 8px;
          overflow: hidden;
          border: 1px solid var(--mc-border-input);
          border-radius: var(--mc-radius-card);
          background: #070b14;
        }
        td.mono {
          font-family: "Share Tech Mono", ui-monospace, monospace;
        }
      `
      );
    }
    set panel(p) {
      this._panel = p;
    }
    disconnectedCallback() {
      super.disconnectedCallback();
      this._teardown();
    }
    async _boot() {
      this._bind();
      await this._loadHosts();
      await this._loadMqtt();
      await this._loadHealth();
      await this._loadDeviceLogs();
      await this._subscribe();
    }
    _teardown() {
      for (const unsub of this._unsubs) {
        try {
          unsub();
        } catch (_) {
        }
      }
      this._unsubs = [];
      this._closeTerm(true);
      if (this._resizeObs) {
        this._resizeObs.disconnect();
        this._resizeObs = null;
      }
    }
    async _ws(type, extra = {}) {
      return this.hass.connection.sendMessagePromise({ type, ...extra });
    }
    async _loadHosts() {
      try {
        const res = await this._ws("bug_buster/list_hosts");
        this._hosts = res.hosts || [];
        this._polledAt = res.polled_at;
        this._proxmoxError = res.proxmox_error;
        this._proxmoxErrorKind = res.proxmox_error_kind || (this._proxmoxError ? "other" : null);
        this._mqttCount = res.mqtt_count || this._mqttCount;
        if (res.proxmox_url) this._proxmoxUrl = res.proxmox_url;
        if (res.proxmox_node != null) this._proxmoxNode = res.proxmox_node;
        if (res.inventory) this._inventory = res.inventory;
        if (Array.isArray(res.health)) this._health = res.health;
        this._paintHosts();
        this._paintHealth();
        this._paintHeader();
      } catch (err) {
        this._proxmoxError = err.message || String(err);
        this._proxmoxErrorKind = "other";
        this._paintHosts();
        this._paintHeader();
      }
    }
    async _loadHealth() {
      try {
        const res = await this._ws("bug_buster/health");
        this._health = res.health || [];
        this._paintHealth();
      } catch (err) {
        console.warn("[Bug Buster] health failed", err);
      }
    }
    async _loadDeviceLogs(page) {
      if (page != null) this._logsPage = Math.max(1, Number(page) || 1);
      this._logsLoading = true;
      this._paintDeviceLogs();
      try {
        const res = await this._ws("bug_buster/device_logs", {
          page: this._logsPage,
          per_page: this._logsPerPage
        });
        this._deviceLogs = Array.isArray(res.device_logs) ? res.device_logs : [];
        const pag = res.pagination || {};
        if (pag.page != null) this._logsPage = Number(pag.page) || this._logsPage;
        if (pag.per_page != null) this._logsPerPage = Number(pag.per_page) || this._logsPerPage;
        this._logsError = res.error || null;
      } catch (err) {
        this._deviceLogs = [];
        this._logsError = err.message || String(err);
        console.warn("[Bug Buster] device_logs failed", err);
      } finally {
        this._logsLoading = false;
        this._paintDeviceLogs();
      }
    }
    async _loadMqtt() {
      try {
        const res = await this._ws("bug_buster/mqtt_snapshot");
        this._mqtt = (res.messages || []).map((m) => ({ ...m, seq: ++this._mqttSeq }));
        this._mqttCount = res.received || this._mqtt.length;
        if (res.topic) this._mqttTopic = res.topic;
        this._paintMqtt(true);
        this._paintHeader();
      } catch (err) {
        console.warn("[Bug Buster] mqtt snapshot failed", err);
      }
    }
    async _subscribe() {
      if (!this.hass) return;
      try {
        this._unsubs.push(await this.hass.connection.subscribeEvents((ev) => {
          const d = ev.data || {};
          this._hosts = d.hosts || [];
          this._polledAt = d.polled_at;
          this._proxmoxError = d.proxmox_error || null;
          this._proxmoxErrorKind = d.proxmox_error_kind || (this._proxmoxError ? "other" : null);
          if (d.inventory) this._inventory = d.inventory;
          this._paintHosts();
          this._paintHeader();
        }, "bug_buster_hosts_update"));
      } catch (err) {
        console.warn("[Bug Buster] hosts subscribe failed", err);
      }
      try {
        this._unsubs.push(await this.hass.connection.subscribeMessage((item) => {
          if (!item || !item.topic) return;
          this._mqttCount += 1;
          this._mqttWindow.push(Date.now());
          if (!this._mqttPaused) {
            item.seq = ++this._mqttSeq;
            this._mqtt.push(item);
            this._trimMqtt(item.report);
            this._appendMqtt(item);
          }
          this._paintHeader();
        }, { type: "bug_buster/mqtt_subscribe" }));
      } catch (err) {
        console.warn("[Bug Buster] mqtt subscribe failed", err);
      }
    }
    _bind() {
      const root = this.shadowRoot;
      const on = (id, fn) => root.getElementById(id).addEventListener("click", fn);
      root.getElementById("side").addEventListener("click", (ev) => {
        const key = ev.target.closest("[data-nav]")?.dataset.nav;
        if (!key) return;
        if (key.startsWith("guest:")) this._selectHost(key.slice(6));
        else this._showPage(key);
      });
      on("btn-refresh", async () => {
        await Promise.all([this._loadHosts(), this._loadHealth(), this._loadDeviceLogs()]);
      });
      on("mqtt-pause", (ev) => {
        this._mqttPaused = !this._mqttPaused;
        ev.currentTarget.textContent = this._mqttPaused ? "Resume" : "Pause";
      });
      on("mqtt-reports", (ev) => {
        this._mqttHideReports = !this._mqttHideReports;
        ev.currentTarget.classList.toggle("is-active", this._mqttHideReports);
        ev.currentTarget.setAttribute("aria-pressed", String(this._mqttHideReports));
        this._paintMqtt(true);
      });
      on("mqtt-expand", () => this._setMqttOpen(true));
      on("mqtt-collapse", () => this._setMqttOpen(false));
      root.getElementById("mqtt-log").addEventListener("toggle", (ev) => this._onMqttToggle(ev), true);
      on("mqtt-clear", () => {
        this._mqtt = [];
        this._paintMqtt(true);
      });
      root.getElementById("mqtt-filter").addEventListener("input", (ev) => {
        this._mqttFilter = ev.target.value.trim();
        this._syncMqttPresetButtons();
        this._paintMqtt(true);
      });
      on("mqtt-presets", (ev) => {
        const btn = ev.target.closest("[data-mqtt-prefix]");
        if (btn) this._setMqttFilter(btn.dataset.mqttPrefix);
      });
      on("term-connect", () => this._connectTerm());
      on("term-disconnect", () => this._closeTerm());
      on("logs-prev", () => {
        if (this._logsPage > 1) this._loadDeviceLogs(this._logsPage - 1);
      });
      on("logs-next", () => {
        if (this._deviceLogs.length >= this._logsPerPage) {
          this._loadDeviceLogs(this._logsPage + 1);
        }
      });
    }
    _showPage(page) {
      this._page = page;
      const root = this.shadowRoot;
      for (const p of ["overview", "mqtt", "logs", "guest"]) {
        root.getElementById(`page-${p}`).hidden = p !== page;
      }
      this._paintNav();
      if (page === "mqtt") {
        const log = root.getElementById("mqtt-log");
        log.scrollTop = log.scrollHeight;
      }
      if (page === "guest") this._syncTermLabels();
    }
    _paintNav() {
      const root = this.shadowRoot;
      const page = this._page;
      const bad = this._health.filter((h) => !h.ok).length;
      root.getElementById("nav-pages").innerHTML = navHtml("overview", "Overview", page === "overview", {
        note: bad ? `${bad} not responding` : ""
      }) + navHtml("mqtt", "MQTT messages", page === "mqtt") + navHtml("logs", "Device crash logs", page === "logs");
      const online = this._hosts.filter((h) => h.online).length;
      root.getElementById("host-count").textContent = `${online} of ${this._hosts.length} online`;
      root.getElementById("nav-guests").innerHTML = this._hosts.length ? this._hosts.map(
        (h) => navHtml(
          `guest:${h.vmid}`,
          h.name || String(h.vmid),
          page === "guest" && Number(h.vmid) === Number(this._selected),
          {
            presence: h.online ? "online" : "offline",
            note: `${h.kind === "qemu" ? "VM" : "CT"} ${h.vmid}`
          }
        )
      ).join("") : `<p class="hint">${this._proxmoxError || this._polledAt ? "None available. See Overview." : "Waiting for Proxmox\u2026"}</p>`;
    }
    _syncTermLabels() {
      const root = this.shadowRoot;
      const host = this._hostByVmid(this._selected);
      root.getElementById("term-host").textContent = host?.name || "Guest";
      root.getElementById("term-dot").className = `dot ${host?.online ? "online" : "offline"}`;
      root.getElementById("term-meta").textContent = host ? [host.kind === "qemu" ? "VM" : "Container", host.vmid, host.node && `on ${host.node}`, host.status].filter(Boolean).join(" ") : "";
      root.getElementById("term-connect").disabled = !host?.online || this._termConnected;
      root.getElementById("term-disconnect").disabled = !this._termConnected;
    }
    _paintHealth() {
      const el = this.shadowRoot.getElementById("health-list");
      el.innerHTML = this._health.length ? this._health.map((h) => {
        const status = h.status != null ? `HTTP ${h.status}` : h.error || "\u2014";
        const url = h.url ? this._esc(h.url) : "";
        return `<div class="member">
            <span class="dot ${h.ok ? "online" : "offline"}"></span>
            <span class="grow">${this._esc(h.key)}
              <div class="nav-note">${url ? `<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>` : "Not set in Core Configurator"}</div>
            </span>
            <span class="nav-note" style="white-space:normal">${this._esc(status)}</span>
          </div>`;
      }).join("") : `<span class="hint">No health reports yet.</span>`;
      this._paintNav();
    }
    _paintDeviceLogs() {
      const root = this.shadowRoot;
      root.getElementById("logs-meta").textContent = this._logsLoading ? "Loading\u2026" : `Page ${this._logsPage}`;
      root.getElementById("logs-prev").disabled = this._logsLoading || this._logsPage <= 1;
      root.getElementById("logs-next").disabled = this._logsLoading || this._deviceLogs.length < this._logsPerPage;
      let html;
      if (this._logsError) {
        html = `<div class="empty error"><strong>Device logs unavailable</strong><p>${this._esc(this._logsError)}</p></div>`;
      } else if (this._logsLoading && !this._deviceLogs.length) {
        html = `<p class="empty">Loading device logs\u2026</p>`;
      } else if (!this._deviceLogs.length) {
        html = `<p class="empty">No device crash logs yet.</p>`;
      } else {
        html = `
      <table>
        <thead>
          <tr>
            <th>Received</th>
            <th>MAC</th>
            <th>Crash #</th>
            <th>Reset reason</th>
            <th>Uptime</th>
            <th>Firmware</th>
            <th>Task</th>
          </tr>
        </thead>
        <tbody>
          ${this._deviceLogs.map((row) => this._logRow(row)).join("")}
        </tbody>
      </table>`;
      }
      root.getElementById("logs-list").innerHTML = html;
    }
    _logRow(row) {
      const received = this._fmtWhen(row.received_at);
      const uptime = this._fmtUptimeMs(row.uptime_ms);
      return `<tr>
      <td>${this._esc(received)}</td>
      <td class="mono">${this._esc(row.device_mac || "\u2014")}</td>
      <td>${this._esc(row.crash_number ?? "\u2014")}</td>
      <td>${this._esc(row.reset_reason ?? "\u2014")}</td>
      <td>${this._esc(uptime)}</td>
      <td>${this._esc(row.software_version || "\u2014")}</td>
      <td>${this._esc(row.task_name || "\u2014")}</td>
    </tr>`;
    }
    _fmtWhen(iso) {
      if (!iso) return "\u2014";
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return String(iso);
      return d.toLocaleString();
    }
    _fmtUptimeMs(ms) {
      const n = Number(ms);
      if (!Number.isFinite(n) || n < 0) return "\u2014";
      if (n < 1e3) return `${Math.round(n)} ms`;
      return this._fmtUptime(n / 1e3);
    }
    _hostByVmid(vmid) {
      return this._hosts.find((h) => Number(h.vmid) === Number(vmid));
    }
    _selectHost(vmid) {
      const next = Number(vmid);
      const hadSession = this._termConnected || Boolean(this._termUnsub) || Boolean(this._term);
      const switchingAway = hadSession && this._termVmid != null && Number(this._termVmid) !== next;
      this._selected = next;
      this._showPage("guest");
      if (switchingAway) {
        void this._closeTerm(true).then(() => {
          this._feedback("Previous console closed. Click Connect to open this one", "warn");
        });
      }
    }
    async _ensureXterm() {
      if (window.Terminal) return;
      await this._loadScript("/local/bug_buster/vendor/xterm.js");
      await this._loadScript("/local/bug_buster/vendor/xterm-addon-fit.js");
    }
    _loadScript(src) {
      return new Promise((resolve, reject) => {
        const existing = document.querySelector(`script[data-bug_buster="${src}"]`);
        if (existing) {
          existing.addEventListener("load", () => resolve());
          if (existing.dataset.loaded === "1") resolve();
          return;
        }
        const s = document.createElement("script");
        s.src = src;
        s.dataset.bug_buster = src;
        s.onload = () => {
          s.dataset.loaded = "1";
          resolve();
        };
        s.onerror = () => reject(new Error(`Failed to load ${src}`));
        document.head.appendChild(s);
      });
    }
    async _connectTerm() {
      if (!this._selected) {
        this._feedback("Select a guest first", "warn");
        return;
      }
      const host = this._hostByVmid(this._selected);
      if (!host) {
        this._feedback("Unknown host", "warn");
        return;
      }
      if (!host.online) {
        this._feedback("This guest is offline", "warn");
        return;
      }
      await this._closeTerm(true);
      try {
        await this._ensureXterm();
      } catch (err) {
        this._feedback(`xterm failed to load: ${err.message}`, "err");
        return;
      }
      const Term = window.Terminal?.Terminal || window.Terminal;
      if (!Term) {
        this._feedback("xterm.js did not load", "err");
        return;
      }
      const hold = this.shadowRoot.getElementById("xterm");
      if (!hold) {
        this._feedback("Console mount missing", "err");
        return;
      }
      hold.innerHTML = "";
      const term = new Term({
        cursorBlink: true,
        fontFamily: '"Share Tech Mono", ui-monospace, monospace',
        fontSize: 14,
        theme: {
          background: "#070b14",
          foreground: "#b8f5d0",
          cursor: "#00e5ff",
          selectionBackground: "rgba(0, 229, 255, 0.25)"
        }
      });
      const FitCtor = window.FitAddon?.FitAddon || window.FitAddon;
      const fit = FitCtor ? new FitCtor() : null;
      if (fit) term.loadAddon(fit);
      term.open(hold);
      this._term = term;
      this._fit = fit;
      this._fitNow();
      if (this._resizeObs) this._resizeObs.disconnect();
      this._resizeObs = new ResizeObserver(() => this._fitNow());
      this._resizeObs.observe(hold);
      const cols = term.cols || 80;
      const rows = term.rows || 24;
      try {
        this._termUnsub = await this.hass.connection.subscribeMessage(
          (ev) => this._onTermEvent(ev),
          { type: "bug_buster/term_open", vmid: host.vmid, node: host.node, kind: host.kind || "lxc", cols, rows }
        );
        this._termConnected = true;
        this._termVmid = host.vmid;
        term.onData((data) => {
          if (!this._termConnected) return;
          this.hass.connection.sendMessage({ type: "bug_buster/term_data", data });
        });
        this._setTermState("Connected");
        this._feedback(`Console opened on ${host.name}`, "ok");
      } catch (err) {
        this._feedback(`Console failed: ${err.message}`, "err");
        this._setTermState("Disconnected");
      }
    }
    _fitNow() {
      if (!this._term || !this.shadowRoot.getElementById("xterm").clientHeight) return;
      try {
        this._fit?.fit();
      } catch (_) {
      }
      if (this._termConnected) {
        this.hass.connection.sendMessage({
          type: "bug_buster/term_resize",
          cols: this._term.cols,
          rows: this._term.rows
        });
      }
    }
    _onTermEvent(ev) {
      if (!ev) return;
      if (ev.closed) {
        this._termConnected = false;
        this._setTermState("Disconnected");
        this._feedback("Console closed", "warn");
        return;
      }
      if (ev.data_b64 && this._term) {
        try {
          const bin = Uint8Array.from(atob(ev.data_b64), (c) => c.charCodeAt(0));
          this._term.write(bin);
        } catch (_) {
          this._term.write(ev.data_b64);
        }
      }
    }
    async _closeTerm(silent = false) {
      if (this._termUnsub) {
        try {
          this._termUnsub();
        } catch (_) {
        }
        this._termUnsub = null;
      }
      if (this.hass) {
        try {
          await this._ws("bug_buster/term_close");
        } catch (_) {
        }
      }
      this._termConnected = false;
      this._termVmid = null;
      if (this._term) {
        try {
          this._term.dispose();
        } catch (_) {
        }
        this._term = null;
      }
      this._fit = null;
      const hold = this.shadowRoot?.getElementById("xterm");
      if (hold) hold.innerHTML = "";
      this._setTermState("Disconnected");
      if (!silent) this._feedback("Console disconnected", "ok");
    }
    _setTermState(text) {
      const el = this.shadowRoot?.getElementById("term-state");
      if (!el) return;
      el.textContent = text;
      this._syncTermLabels();
    }
    _paintHeader() {
      const root = this.shadowRoot;
      const when = this._polledAt ? `Last checked ${new Date(this._polledAt * 1e3).toLocaleTimeString()}` : "Not checked yet";
      root.getElementById("poll-meta").textContent = when;
      const cutoff = Date.now() - 5e3;
      this._mqttWindow = this._mqttWindow.filter((t) => t > cutoff);
      const rate = `${(this._mqttWindow.length / 5).toFixed(1)} per second`;
      root.getElementById("mqtt-meta").textContent = `${this._mqttTopic} \xB7 ${this._mqttCount} received \xB7 ${rate}`;
    }
    _emptyFleet() {
      if (this._proxmoxErrorKind === "auth") {
        const host = this._esc((this._proxmoxUrl || "").replace(/^https?:\/\//, "") || "this address");
        return `<div class="empty error">
        <strong>Proxmox rejected the API token</strong>
        <p>The hypervisor at ${host} is up. Set <code>token_id</code> and <code>token_secret</code> on the Proxmox card in <strong>Core Configurator</strong> (id looks like <code>hass@pve!missioncontrol</code>).</p>
        <p>Create the token in Proxmox: Datacenter \u2192 Permissions \u2192 API Tokens. Paste the same secret into HA Core Proxmox VE for monitoring.</p>
      </div>`;
      }
      if (this._proxmoxError) {
        return `<div class="empty error">
        <strong>Could not list guests</strong>
        <p>${this._esc(this._proxmoxError)}</p>
      </div>`;
      }
      if (!this._polledAt) {
        return `<p class="empty">Waiting for Proxmox guest list\u2026</p>`;
      }
      const counts = this._inventory || {};
      const parts = Object.keys(counts).sort().map((k) => `${k}: ${counts[k]}`);
      const seen = parts.length ? parts.join(", ") : "no cluster resources";
      return `<div class="empty error">
      <strong>Proxmox is up, but no guests are visible</strong>
      <p>The token reached ${this._esc((this._proxmoxUrl || "").replace(/^https?:\/\//, "") || "Proxmox")} and got a reply (${this._esc(seen)}).</p>
      <p>If Privilege Separation is enabled on the token, grant <code>PVEAuditor</code> (or higher) on <code>/</code>, then refresh.</p>
    </div>`;
    }
    _paintHosts() {
      const online = this._hosts.filter((h) => h.online).length;
      this.shadowRoot.getElementById("proxmox-state").innerHTML = this._hosts.length ? `<dl>
          <dt>Address</dt><dd>${this._esc((this._proxmoxUrl || "").replace(/^https?:\/\//, "") || "\u2014")}</dd>
          <dt>Guests online</dt><dd>${online} of ${this._hosts.length}</dd>
        </dl>
        ${this._proxmoxError ? `<p class="hint">Last check failed: ${this._esc(this._proxmoxError)}</p>` : `<p class="hint">Select a guest on the left to open its console.</p>`}` : this._emptyFleet();
      this._paintNav();
      this._syncTermLabels();
    }
    _setMqttFilter(prefix) {
      this._mqttFilter = String(prefix || "");
      this.shadowRoot.getElementById("mqtt-filter").value = this._mqttFilter;
      this._syncMqttPresetButtons();
      this._paintMqtt(true);
    }
    _syncMqttPresetButtons() {
      this.shadowRoot.querySelectorAll("[data-mqtt-prefix]").forEach((btn) => {
        const active = this._mqttFilter === btn.dataset.mqttPrefix;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", String(active));
      });
    }
    // Status reports have their own limit, so they cannot push other messages out.
    // The limits match the buffers in bug_buster/const.py.
    _trimMqtt(report) {
      const same = this._mqtt.filter((m) => Boolean(m.report) === Boolean(report));
      if (same.length <= (report ? 100 : 200)) return;
      const oldest = same.find((m) => !m.open) || same[0];
      this._mqtt.splice(this._mqtt.indexOf(oldest), 1);
      this.shadowRoot.getElementById("mqtt-log").querySelector(`[data-seq="${oldest.seq}"]`)?.remove();
    }
    _mqttMatch(item) {
      if (this._mqttHideReports && item.report) return false;
      if (!this._mqttFilter) return true;
      const q = this._mqttFilter.toLowerCase();
      const topic = String(item.topic || "").toLowerCase();
      if (q.endsWith("/") || q.includes("/")) {
        return topic.startsWith(q) || topic.includes(q);
      }
      return topic.includes(q) || String(item.message || "").toLowerCase().includes(q) || String(item.text || "").toLowerCase().includes(q);
    }
    _paintMqtt(rebuild) {
      if (!rebuild) return;
      const rows = this._mqtt.filter((m) => this._mqttMatch(m));
      const log = this.shadowRoot.getElementById("mqtt-log");
      log.innerHTML = rows.length ? rows.map((m) => this._mqttRow(m)).join("") : `<p class="empty">${this._mqtt.length ? "No messages match this filter." : "No MQTT messages yet."}</p>`;
      log.scrollTop = log.scrollHeight;
    }
    _appendMqtt(item) {
      if (!this._mqttMatch(item)) return;
      const log = this.shadowRoot.getElementById("mqtt-log");
      log.querySelector(".empty")?.remove();
      const following = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
      log.insertAdjacentHTML("beforeend", this._mqttRow(item));
      if (following) log.scrollTop = log.scrollHeight;
    }
    _mqttRow(item) {
      const ts = item.ts ? new Date(item.ts * 1e3).toLocaleTimeString() : "";
      const kind = item.kind || "text";
      const label = [item.message || kind, item.retain ? "retained" : ""].filter(Boolean).join(", ");
      const flag = item.error ? "Not decoded" : item.unknown?.length ? `${item.unknown.length} unknown` : "";
      return `<details class="mqtt-row ${kind}" data-seq="${item.seq}"${item.open ? " open" : ""}>
      <summary class="strip">
        <span class="ts">${this._esc(ts)}</span>
        <span class="topic" title="${this._esc(item.topic)}">${this._esc(item.topic)}</span>
        <span class="facts">${this._esc(this._mqttFacts(item))}</span>
        ${flag ? `<span class="flag">${this._esc(flag)}</span>` : ""}
        <span class="kind">${this._esc(label)}</span>
      </summary>
      <div class="mqtt-body">${item.open ? this._mqttBody(item) : ""}</div>
    </details>`;
    }
    // The payload as an object or list, or null when it is not structured.
    _mqttData(item) {
      if (item.kind !== "protobuf" && item.kind !== "json") return null;
      try {
        const data = JSON.parse(item.text);
        return data && typeof data === "object" ? data : null;
      } catch (_) {
        return null;
      }
    }
    // What the info strip says about a message without opening it.
    _mqttFacts(item) {
      const data = this._mqttData(item);
      if (!data) return String(item.text || (item.kind === "empty" ? "Empty (clears a retained message)" : "")).split("\n")[0];
      if (item.message === "RdnStatus") {
        const facts = [data.role];
        if (data.parent_id) facts.push(`parent ${String(data.parent_id).padStart(2, "0")}`, `${data.parent_rssi} dBm`);
        if (!data.has_route) facts.push("no route");
        facts.push(`${data.child_count} joined`, `up ${this._fmtUptime(data.uptime_s)}`);
        return facts.join(" \xB7 ");
      }
      if (Array.isArray(data)) return `${data.length} items`;
      const set = Object.entries(data).filter(([, v]) => v !== null && v !== "" && v !== 0 && v !== false && typeof v !== "object");
      return set.length ? set.slice(0, 4).map(([k, v]) => `${k}: ${v}`).join(" \xB7 ") : "No values set";
    }
    _mqttBody(item) {
      const warnings = [];
      if (item.error) warnings.push(`Could not decode as ${item.message}: ${item.error}`);
      if (item.unknown?.length) {
        warnings.push(`Fields not in Mission Control's schema: ${item.unknown.join("; ")}`);
      }
      const data = this._mqttData(item);
      const cut = item.hex && item.hex.length / 2 < item.size ? `first ${item.hex.length / 2} of ${item.size} bytes` : `${item.size} bytes`;
      return warnings.map((w) => `<div class="warn">${this._esc(w)}</div>`).join("") + (data ? this._mqttTree(item, data, "") : `<pre class="payload">${this._esc(item.text || "")}</pre>`) + (item.hex ? this._mqttNode(
        item,
        "hex",
        "Raw hex",
        cut,
        `<pre class="payload">${this._esc(item.hex)}</pre>`,
        !data
      ) : "");
    }
    // Plain values as a grid, then each object or list as its own collapsible part.
    _mqttTree(item, data, path) {
      const entries = Object.entries(data);
      const isList = (v) => Array.isArray(v) && v.length > 0 && v.every((x) => x === null || typeof x !== "object");
      const nested = (v) => v !== null && typeof v === "object" && Object.keys(v).length > 0 && !isList(v);
      const plain = entries.filter(([, v]) => !nested(v)).map(([k, v]) => {
        const shown = v === null ? "not sent" : isList(v) ? v.join(", ") : typeof v === "object" ? "empty" : v === "" ? "empty" : String(v);
        return `<div class="field${shown.length > 28 ? " long" : ""}"><span class="name">${this._esc(k)}</span><span class="value">${this._esc(shown)}</span></div>`;
      }).join("");
      return (plain ? `<div class="fields">${plain}</div>` : "") + entries.map(([k, v], i) => {
        if (!nested(v)) return "";
        const size = Object.keys(v).length;
        const note = Array.isArray(v) ? `${size} item${size === 1 ? "" : "s"}` : `${size} field${size === 1 ? "" : "s"}`;
        const at = `${path}.${i}`;
        return this._mqttNode(item, at, k, note, this._mqttTree(item, v, at));
      }).join("");
    }
    _mqttNode(item, path, name, note, inner, open = false) {
      const isOpen = item.nodes?.[path] ?? open;
      return `<details class="node" data-path="${path}"${isOpen ? " open" : ""}>
      <summary><b>${this._esc(name)}</b> ${this._esc(note)}</summary>
      <div class="inner">${inner}</div>
    </details>`;
    }
    // Remember what is open, so filtering does not close it. Bodies are built on first open.
    _onMqttToggle(ev) {
      const el = ev.target;
      const seq = Number(el.closest(".mqtt-row")?.dataset.seq);
      const item = this._mqtt.find((m) => m.seq === seq);
      if (!item) return;
      if (el.dataset.path) {
        (item.nodes ||= {})[el.dataset.path] = el.open;
        return;
      }
      item.open = el.open;
      const body = el.querySelector(".mqtt-body");
      if (el.open && !body.childElementCount) body.innerHTML = this._mqttBody(item);
    }
    _setMqttOpen(open) {
      for (const item of this._mqtt) {
        if (this._mqttMatch(item)) item.open = open;
      }
      const log = this.shadowRoot.getElementById("mqtt-log");
      const top = log.scrollTop;
      this._paintMqtt(true);
      log.scrollTop = open ? top : log.scrollHeight;
    }
    _fmtUptime(sec) {
      let s = Math.max(0, Number(sec) || 0);
      const d = Math.floor(s / 86400);
      s -= d * 86400;
      const h = Math.floor(s / 3600);
      s -= h * 3600;
      const m = Math.floor(s / 60);
      if (d) return `${d}d ${h}h`;
      if (h) return `${h}h ${m}m`;
      return `${m}m`;
    }
    _esc(s) {
      return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
    }
    _render() {
      const presets = [
        ["", "All"],
        ["mc/tv/", "AlleycatTV"],
        ["mc/dnn/", "FDN"],
        ["mc/rdn/", "RDN"],
        ["mc/ldn/", "LDN"]
      ];
      this.shadowRoot.innerHTML = `
      <style>@import url("/local/bug_buster/vendor/xterm.css");</style>
      <div class="wrap">
        <header class="page-header">
          <h1>Bug Buster</h1>
          <div class="header-actions">
            <span id="feedback" class="feedback"></span>
            <button type="button" class="btn btn-secondary" id="btn-refresh">Refresh</button>
          </div>
        </header>
        <div class="layout">
          <nav class="card side" id="side" aria-label="Tools and guests">
            <div id="nav-pages"></div>
            <div class="side-title"><span>Consoles</span><span id="host-count"></span></div>
            <div id="nav-guests"></div>
          </nav>
          <main class="main">
            <div class="page" id="page-overview">
              <div class="title"><h2>Overview</h2></div>
              <div class="cols">
                <section class="card">
                  <div class="card-header">Companion services</div>
                  <div class="card-body" id="health-list"></div>
                </section>
                <section class="card">
                  <div class="card-top">
                    <div class="card-header">Proxmox</div>
                    <span class="nav-note" id="poll-meta"></span>
                  </div>
                  <div class="card-body" id="proxmox-state"><span class="hint">Waiting for the Proxmox guest list\u2026</span></div>
                </section>
              </div>
              <p class="hint" style="margin:0">Addresses and tokens are set in Core Configurator. For CPU, memory and uptime, use Home Assistant's Proxmox VE integration.</p>
            </div>

            <div class="page" id="page-mqtt" hidden>
              <div class="title"><h2>MQTT messages</h2><span class="hint" id="mqtt-meta"></span></div>
              <section class="card fill">
                <div class="card-top">
                  <div id="mqtt-presets" class="actions" style="margin:0">
                    ${presets.map(
        ([prefix, label]) => `<button type="button" class="btn-ghost preset ${prefix ? "" : "is-active"}" data-mqtt-prefix="${prefix}" aria-pressed="${!prefix}">${label}</button>`
      ).join("")}
                  </div>
                  <input id="mqtt-filter" type="search" placeholder="Filter by topic or text" aria-label="Filter messages" />
                  <button type="button" class="btn-ghost preset" id="mqtt-reports" aria-pressed="false">Hide status reports</button>
                  <button type="button" class="btn-ghost" id="mqtt-expand">Expand all</button>
                  <button type="button" class="btn-ghost" id="mqtt-collapse">Collapse all</button>
                  <button type="button" class="btn-ghost" id="mqtt-pause">Pause</button>
                  <button type="button" class="btn-ghost" id="mqtt-clear">Clear</button>
                </div>
                <div id="mqtt-log"><p class="empty">No MQTT messages yet.</p></div>
              </section>
            </div>

            <div class="page" id="page-logs" hidden>
              <div class="title">
                <h2>Device crash logs</h2>
                <div class="title-actions">
                  <span class="nav-note" id="logs-meta">Page 1</span>
                  <button type="button" class="btn-ghost" id="logs-prev">Previous</button>
                  <button type="button" class="btn-ghost" id="logs-next">Next</button>
                </div>
              </div>
              <section class="card scroll" id="logs-list"></section>
            </div>

            <div class="page" id="page-guest" hidden>
              <div class="title">
                <span class="dot" id="term-dot"></span>
                <h2 id="term-host">Guest</h2>
                <span class="nav-note" id="term-meta"></span>
                <div class="title-actions">
                  <span class="nav-note" id="term-state">Disconnected</span>
                  <button type="button" class="btn-primary" id="term-connect">Connect</button>
                  <button type="button" class="btn-ghost" id="term-disconnect">Disconnect</button>
                </div>
              </div>
              <div class="fill"><div id="xterm"></div></div>
            </div>
          </main>
        </div>
      </div>
    `;
      this._paintNav();
    }
  };
  if (!customElements.get("bug-buster-panel")) {
    customElements.define("bug-buster-panel", BugBusterPanel);
  }
})();
