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

  // src/panels/alleycattv-panel.ts
  var AlleycatTVPanel = class extends window.McPanel.Base {
    constructor() {
      super();
      this.legacyPaint = true;
      this._devices = {};
      this._broadcastGroups = {};
      this._selectedBroadcastGroup = null;
      this._eventUnsubscribe = null;
      this._contentFiles = [];
      this._areas = [];
    }
    static get styles() {
      return withLayout(
        super.styles,
        window.McPanel.css`
        #pi-cards {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
          gap: 12px;
        }
        .screen {
          padding: 14px;
          border: 1px solid var(--mc-border-input);
          border-radius: var(--mc-radius-card);
        }
        .screen .inline b {
          flex: 1;
          overflow-wrap: anywhere;
        }
        .screen dl {
          margin-top: 12px;
          font-size: 13px;
        }
        .new-group {
          margin: 6px 8px 10px;
        }
      `
      );
    }
    set panel(p) {
      this._panel = p;
    }
    disconnectedCallback() {
      super.disconnectedCallback();
      if (this._eventUnsubscribe) {
        this._eventUnsubscribe();
        this._eventUnsubscribe = null;
      }
    }
    async _boot() {
      await this._fetchServerBroadcastGroups();
      await this._loadDevices();
      await this._loadAreas();
      await this._subscribeToEvents();
      await this._loadContent();
      this._buildBroadcastGroups();
      this._renderBroadcastGroupList();
    }
    // ── Server API helpers ────────────────────────────────────────────────────
    _token() {
      return this.hass?.auth?.data?.access_token || "";
    }
    async _apiGet(path) {
      const headers = { "cache-control": "no-store" };
      if (this._token()) headers.Authorization = `Bearer ${this._token()}`;
      const resp = await fetch(`/api/alleycattv/proxy${path}`, {
        method: "GET",
        headers,
        cache: "no-store",
        credentials: "same-origin"
      });
      if (!resp.ok) throw new Error(`${resp.status} ${resp.statusText}`);
      return resp.json();
    }
    async _apiPost(path, body) {
      const headers = { "Content-Type": "application/json", "cache-control": "no-store" };
      if (this._token()) headers.Authorization = `Bearer ${this._token()}`;
      const resp = await fetch(`/api/alleycattv/proxy${path}`, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        cache: "no-store",
        credentials: "same-origin"
      });
      if (!resp.ok) throw new Error(`${resp.status} ${resp.statusText}`);
      return resp.json();
    }
    async _apiDelete(path) {
      const headers = { "cache-control": "no-store" };
      if (this._token()) headers.Authorization = `Bearer ${this._token()}`;
      const resp = await fetch(`/api/alleycattv/proxy${path}`, {
        method: "DELETE",
        headers,
        cache: "no-store",
        credentials: "same-origin"
      });
      if (!resp.ok) throw new Error(`${resp.status} ${resp.statusText}`);
      return resp.json();
    }
    // ── Data loading ──────────────────────────────────────────────────────────
    async _loadDevices() {
      if (!this.hass) return;
      try {
        const result = await this.hass.connection.sendMessagePromise({
          type: "alleycattv/get_devices"
        });
        (result.devices || []).forEach((d) => {
          const pi = d.pi_id || d.device_id;
          if (!pi) return;
          this._devices[pi] = {
            ...d,
            pi_id: pi,
            zone: d.broadcast_group_id || d.zone || "",
            broadcast_zone: d.broadcast_group_id || d.broadcast_zone || d.zone || ""
          };
        });
        this._mergeDevicesFromHassStates();
        console.info("[AlleycatTV] Loaded", Object.keys(this._devices).length, "device(s)");
      } catch (err) {
        console.warn("[AlleycatTV] Could not load device list:", err);
      }
    }
    async _loadAreas() {
      if (!this.hass) return;
      try {
        const result = await this.hass.connection.sendMessagePromise({
          type: "broadcast_group_controller/list_areas"
        });
        this._areas = result.areas || [];
      } catch (err) {
        console.warn("[AlleycatTV] Could not load HA Areas:", err);
      }
    }
    async _setPiArea(piId, areaId) {
      try {
        await this.hass.callService("broadcast_group_controller", "set_area", {
          kind: "tv",
          device_id: piId,
          area_id: areaId || ""
        });
        if (this._devices[piId]) this._devices[piId].area_id = areaId;
        this._showFeedback("Area saved", "success");
      } catch (err) {
        this._showFeedback(`Area failed: ${err.message || err}`, "error");
      }
    }
    async _subscribeToEvents() {
      if (!this.hass || this._eventUnsubscribe) return;
      try {
        this._eventUnsubscribe = await this.hass.connection.subscribeEvents(
          (event) => {
            const d = event.data;
            if (!d || !d.pi_id) return;
            this._devices[d.pi_id] = { ...this._devices[d.pi_id], ...d };
            this._buildBroadcastGroups();
            this._renderBroadcastGroupList();
            if (this._selectedBroadcastGroup) this._renderBroadcastGroupDetail(this._selectedBroadcastGroup);
          },
          "alleycattv_device_update"
        );
      } catch (err) {
        console.warn("[AlleycatTV] Could not subscribe to events:", err);
      }
    }
    _mergeDevicesFromHassStates() {
      const states = this.hass?.states;
      if (!states || typeof states !== "object") return;
      Object.values(states).forEach((s) => {
        if (!s?.entity_id || !String(s.entity_id).startsWith("media_player.")) return;
        const pi = s.attributes?.pi_id;
        if (!pi) return;
        const zone = s.attributes?.broadcast_group_id || s.attributes?.broadcast_zone || s.attributes?.zone || "";
        const existing = this._devices[pi] || {};
        this._devices[pi] = {
          ...existing,
          pi_id: pi,
          zone: existing.zone || zone,
          broadcast_zone: existing.broadcast_zone || zone,
          state: existing.state || s.state,
          current_file: existing.current_file || s.attributes?.media_title || s.attributes?.current_file,
          next_file: existing.next_file || s.attributes?.next_file,
          online: existing.online !== void 0 ? existing.online : s.state !== "unavailable",
          area_id: existing.area_id || ""
        };
      });
    }
    _normBroadcastGroup(value) {
      return String(value || "").trim().toLowerCase().replace(/[\s_]+/g, "-");
    }
    _resolveDeviceBroadcastGroupId(device) {
      const raw = String(
        device.broadcast_group_id || device.zone || device.broadcast_zone || ""
      ).trim();
      if (!raw) return "unassigned";
      const server = this._serverBroadcastGroups || {};
      if (server[raw]) return raw;
      const needle = this._normBroadcastGroup(raw);
      const match = Object.values(server).find(
        (z) => this._normBroadcastGroup(z.broadcast_group_id || z.zone_id) === needle || this._normBroadcastGroup(z.name) === needle
      );
      return match ? match.broadcast_group_id || match.zone_id : raw;
    }
    async _fetchServerBroadcastGroups() {
      try {
        const raw = await this._apiGet("/api/broadcast_groups/");
        const groups = Array.isArray(raw) ? raw : [];
        this._serverBroadcastGroups = this._serverBroadcastGroups || {};
        groups.forEach((z) => {
          const id = z?.broadcast_group_id || z?.zone_id;
          if (!id) return;
          this._serverBroadcastGroups[id] = { ...z, zone_id: id, broadcast_group_id: id };
        });
        console.info("[AlleycatTV] Loaded", groups.length, "broadcast group(s)");
      } catch (err) {
        console.warn("[AlleycatTV] Could not fetch broadcast groups:", err);
      }
    }
    async _loadContent() {
      try {
        const resp = await fetch(`/api/alleycattv/proxy/api/content/`, { headers: this._token() ? { Authorization: `Bearer ${this._token()}` } : {}, credentials: "same-origin", cache: "no-store" });
        if (resp.ok) {
          this._contentFiles = await resp.json();
          this._populateFilePicker();
          console.info("[AlleycatTV] Loaded", this._contentFiles.length, "content files");
        }
      } catch (err) {
        console.warn("[AlleycatTV] Could not load content from server:", err);
      }
    }
    _buildBroadcastGroups() {
      const groups = {};
      Object.values(this._serverBroadcastGroups || {}).forEach((z) => {
        const id = z.broadcast_group_id || z.zone_id;
        groups[id] = { zone_id: id, broadcast_group_id: id, name: z.name, pis: [] };
      });
      Object.values(this._devices).forEach((d) => {
        if (!d?.pi_id) return;
        const z = this._resolveDeviceBroadcastGroupId(d);
        if (!groups[z]) groups[z] = { zone_id: z, broadcast_group_id: z, name: z, pis: [] };
        const existing = groups[z].pis.findIndex((p) => p.pi_id === d.pi_id);
        if (existing >= 0) groups[z].pis[existing] = d;
        else groups[z].pis.push(d);
      });
      this._broadcastGroups = groups;
    }
    _missingPiHint(broadcastGroupId) {
      const reports = Object.values(this._devices).filter((d) => d?.pi_id).map((d) => `${d.pi_id} (group: ${d.zone || d.broadcast_zone || "none"})`);
      if (!reports.length) {
        return "No screens have reported in yet. Play and Stop still reach any screen in this group.";
      }
      return `No screens are in "${broadcastGroupId}". Assign them in the Broadcast Groups panel. Reporting now: ${reports.join("; ")}`;
    }
    async _createBroadcastGroup(broadcastGroupId, broadcastGroupName) {
      try {
        await this._apiPost("/api/broadcast_groups/", {
          broadcast_group_id: broadcastGroupId,
          name: broadcastGroupName || broadcastGroupId
        });
        if (!this._serverBroadcastGroups) this._serverBroadcastGroups = {};
        this._serverBroadcastGroups[broadcastGroupId] = {
          zone_id: broadcastGroupId,
          broadcast_group_id: broadcastGroupId,
          name: broadcastGroupName || broadcastGroupId
        };
        this._buildBroadcastGroups();
        this._renderBroadcastGroupList();
        this._showFeedback(`Broadcast group "${broadcastGroupId}" created`, "success");
      } catch (err) {
        this._showFeedback(`Failed to create broadcast group: ${err.message}`, "error");
      }
    }
    async _deleteBroadcastGroup(broadcastGroupId) {
      if (!confirm(`Delete broadcast group "${broadcastGroupId}"? This cannot be undone.`)) return;
      try {
        await this._apiDelete(`/api/broadcast_groups/${encodeURIComponent(broadcastGroupId)}`);
        delete this._serverBroadcastGroups?.[broadcastGroupId];
        delete this._broadcastGroups[broadcastGroupId];
        if (this._selectedBroadcastGroup === broadcastGroupId) {
          this._selectedBroadcastGroup = null;
          this._showSelection();
        }
        this._renderBroadcastGroupList();
        this._showFeedback(`Broadcast group "${broadcastGroupId}" deleted`, "success");
      } catch (err) {
        this._showFeedback(`Failed to delete broadcast group: ${err.message}`, "error");
      }
    }
    // ── Service calls ─────────────────────────────────────────────────────────
    async _callService(service, data) {
      if (!this.hass) return;
      try {
        await this.hass.callService("alleycattv", service, data);
        this._showFeedback(`Sent: ${service.replace(/_/g, " ")}`, "success");
      } catch (err) {
        this._showFeedback(`Failed: ${err.message}`, "error");
      }
    }
    _playBroadcastGroup(broadcast_group_id) {
      this._callService("play_broadcast_group", { broadcast_group_id });
    }
    _stopBroadcastGroup(broadcast_group_id) {
      this._callService("stop_broadcast_group", { broadcast_group_id });
    }
    _interruptBroadcastGroup(broadcast_group_id) {
      const url = this._buildInterruptUrl(this._getSelectedFileUrl(), "file-picker");
      if (!url) return this._showFeedback("Select an announcement first", "warn");
      this._callService("interrupt_broadcast_group", { broadcast_group_id, file_url: url });
    }
    _startBroadcastGroupInterrupt(broadcast_group_id) {
      const base = this._getSelectedFileUrl();
      if (!base) return this._showFeedback("Select an RTSP source first", "warn");
      const url = `${base.split("#")[0]}#acv_hold=1`;
      this._callService("interrupt_broadcast_group", { broadcast_group_id, file_url: url });
    }
    _stopBroadcastGroupInterrupt(broadcast_group_id) {
      this._callService("play_broadcast_group", { broadcast_group_id });
    }
    _interruptPi(pi_id) {
      const url = this._buildInterruptUrl(this._getSelectedFileUrl(), "file-picker");
      if (!url) return this._showFeedback("Select an announcement first", "warn");
      this._callService("interrupt_pi", { pi_id, file_url: url });
    }
    _reloadBroadcastGroupPlaylist(broadcast_group_id) {
      this._callService("reload_playlist", { broadcast_group_id });
    }
    _setBroadcastGroupVolume(broadcast_group_id, volume) {
      this._callService("set_volume_broadcast_group", { broadcast_group_id, volume: parseInt(volume) });
    }
    // ── Content picker helpers ────────────────────────────────────────────────
    _getSelectedFileUrl() {
      const sel = this.shadowRoot.getElementById("file-picker");
      return sel ? sel.value : "";
    }
    _announcementItems() {
      return this._contentFiles.filter(
        (f) => f.media_type === "announcement" || f.media_type === "rtsp" || f.media_type === "webpage" && f.entry_id
      );
    }
    _getAnnouncementByUrl(url) {
      const bare = (url || "").split("#")[0];
      return this._announcementItems().find((f) => this._announcementOptionValue(f) === bare);
    }
    _isRtspSelection(url) {
      const f = this._getAnnouncementByUrl(url);
      if (f?.media_type === "rtsp") return true;
      return /^(rtsp|rtsps):\/\//i.test((url || "").split("#")[0]);
    }
    _isVideoAnnouncementUrl(url) {
      const path = (url || "").split("?")[0].split("#")[0].toLowerCase();
      return /\.(mp4|mkv|avi|mov|webm)$/.test(path);
    }
    _announcementOptionValue(f) {
      return (f.url || "").split("#")[0];
    }
    _announcementOptionLabel(f) {
      if (f.media_type === "rtsp") return `${f.filename || "Live RTSP"} (stream)`;
      return f.filename || f.url || "announcement";
    }
    _getInterruptDurationPicker(pickerId) {
      const sel = this.shadowRoot.getElementById(`${pickerId}-duration`);
      return sel ? sel.value : "30";
    }
    _buildInterruptUrl(baseUrl, pickerId = "file-picker") {
      if (!baseUrl) return "";
      let url = baseUrl.split("#")[0];
      if (this._isRtspSelection(url)) {
        return `${url}#acv_hold=1`;
      }
      const mode = this._getInterruptDurationPicker(pickerId);
      if (this._isVideoAnnouncementUrl(url)) {
        if (mode === "hold") return `${url}#acv_hold=1`;
        return url;
      }
      if (mode === "hold") return `${url}#acv_hold=1`;
      if (mode === "custom") {
        const sec = parseInt(prompt("Display duration (seconds):", "30") || "30", 10);
        return `${url}#acv_duration=${sec > 0 ? sec : 30}`;
      }
      return `${url}#acv_duration=${mode}`;
    }
    _interruptDurationOptions() {
      return `
      <option value="30">30 seconds (default)</option>
      <option value="15">15 seconds</option>
      <option value="60">60 seconds</option>
      <option value="90">90 seconds</option>
      <option value="custom">Custom\u2026</option>
      <option value="hold">Until stopped (Play/Stop)</option>`;
    }
    _populateFilePicker() {
      const announcements = this._announcementItems();
      const options = `<option value="">Select an announcement</option>` + announcements.map(
        (f) => `<option value="${this._esc(this._announcementOptionValue(f))}">${this._esc(this._announcementOptionLabel(f))}</option>`
      ).join("");
      ["file-picker", "file-picker-global"].forEach((id) => {
        const sel = this.shadowRoot.getElementById(id);
        if (sel) sel.innerHTML = options;
      });
      this._syncInterruptUi("file-picker");
      this._syncInterruptUi("file-picker-global");
    }
    /** Live streams get Start / Stop; files get a duration and Play. */
    _syncInterruptUi(pickerId) {
      const root = this.shadowRoot;
      const sel = root.getElementById(pickerId);
      if (!sel) return;
      const isRtsp = this._isRtspSelection(sel.value);
      const show = (id, on) => {
        const el = root.getElementById(id);
        if (el) el.hidden = !on;
      };
      show(`${pickerId}-duration-wrap`, !isRtsp);
      if (pickerId === "file-picker-global") {
        show("bcast-rtsp-volume-wrap", isRtsp);
        show("bcast-start", isRtsp);
        show("bcast-stop", isRtsp);
        show("bcast-interrupt", !isRtsp);
        return;
      }
      show("btn-rtsp-start", isRtsp);
      show("btn-rtsp-stop", isRtsp);
      show("btn-interrupt", !isRtsp);
      root.getElementById("interrupt-hint").textContent = isRtsp ? "The live stream plays until you press Stop broadcasting. The playlist then resumes." : "Photos and scoreboards show for the time above. Videos play in full. \u201CUntil stopped\u201D stays on screen until you press Play or Stop.";
    }
    async _broadcastStartRtsp() {
      const sel = this.shadowRoot.getElementById("file-picker-global");
      const base = sel ? sel.value : "";
      if (!base) return this._showFeedback("Select an RTSP source", "warn");
      const url = `${base.split("#")[0]}#acv_hold=1`;
      const vol = parseInt(this.shadowRoot.getElementById("bcast-rtsp-volume")?.value || "80", 10);
      const zones = Object.keys(this._broadcastGroups);
      if (!zones.length) return this._showFeedback("No broadcast groups available", "warn");
      for (const zid of zones) {
        await this.hass?.callService("alleycattv", "set_volume_broadcast_group", { broadcast_group_id: zid, volume: vol });
        await this.hass?.callService("alleycattv", "interrupt_broadcast_group", { broadcast_group_id: zid, file_url: url });
      }
      this._showFeedback(`Live RTSP started on ${zones.length} broadcast group(s)`, "success");
    }
    async _broadcastStopRtsp() {
      const zones = Object.keys(this._broadcastGroups);
      for (const zid of zones) {
        await this.hass?.callService("alleycattv", "play_broadcast_group", { broadcast_group_id: zid });
      }
      this._showFeedback("Broadcasting stopped, playlists resumed", "success");
    }
    // ── Feedback ──────────────────────────────────────────────────────────────
    _showFeedback(msg, type = "info") {
      this._feedback(msg, { error: "err", warn: "warn" }[type] || "ok");
    }
    // ── Render ────────────────────────────────────────────────────────────────
    _renderBroadcastGroupList() {
      const container = this.shadowRoot.getElementById("zone-list");
      if (!container) return;
      const ids = Object.keys(this._broadcastGroups);
      const rows = ids.map((id) => {
        const g = this._broadcastGroups[id];
        const total = g.pis.length;
        const online = g.pis.filter((p) => p.online !== false).length;
        return navHtml(id, g.name || id, this._selectedBroadcastGroup === id, {
          presence: !total ? "unknown" : online ? "online" : "offline",
          note: total ? `${online} of ${total} online` : "No screens"
        });
      });
      this.shadowRoot.getElementById("all-nav").innerHTML = navHtml(
        "",
        "All groups",
        !this._selectedBroadcastGroup
      );
      container.innerHTML = rows.length ? rows.join("") : `<p class="hint">None yet. Create one below.</p>`;
    }
    _selectGroup(id) {
      this._selectedBroadcastGroup = id || null;
      this._renderBroadcastGroupList();
      this._showSelection();
    }
    /** Show the selected group's page, or the all-groups page. */
    _showSelection() {
      const root = this.shadowRoot;
      const id = this._selectedBroadcastGroup;
      root.getElementById("main-placeholder").hidden = !!id;
      root.getElementById("zone-detail").hidden = !id;
      if (id) this._renderBroadcastGroupDetail(id);
    }
    _renderBroadcastGroupDetail(broadcast_group_id) {
      const root = this.shadowRoot;
      const zone = this._broadcastGroups[broadcast_group_id];
      if (!zone) return;
      const pis = zone.pis || [];
      const online = pis.filter((p) => p.online !== false);
      root.getElementById("zone-title").textContent = this._serverBroadcastGroups?.[broadcast_group_id]?.name || broadcast_group_id;
      const summary = online.find((p) => p.state === "playing") || online[0];
      root.getElementById("now-playing-summary").innerHTML = summary?.current_file ? `<dl>
          <dt>Now playing</dt><dd>${this._esc(summary.current_file)}</dd>
          <dt>Up next</dt><dd>${this._esc(summary.next_file || "\u2014")}</dd>
        </dl>` : `<span class="hint">${!pis.length ? this._esc(this._missingPiHint(broadcast_group_id)) : summary ? "Nothing playing" : "No screens online in this group"}</span>`;
      root.getElementById("screens-card").hidden = !pis.length;
      const cards = root.getElementById("pi-cards");
      cards.innerHTML = pis.map((d) => {
        const id = this._esc(d.pi_id);
        const isOnline = d.online !== false;
        const facts = [["IP address", d.ip], ["Now playing", d.current_file], ["Up next", d.next_file]].filter(([, v]) => v).map(([k, v]) => `<dt>${k}</dt><dd>${this._esc(v)}</dd>`).join("");
        return `
        <div class="screen">
          <div class="inline">
            <span class="dot ${isOnline ? "online" : "offline"}"></span>
            <b>${id}</b>
            <span class="nav-note">${isOnline ? this._esc(d.state || "unknown") : "offline"}</span>
          </div>
          ${facts ? `<dl>${facts}</dl>` : ""}
          <label>Area
            <select class="pi-area-select" data-pi="${id}">
              <option value="">No area</option>
              ${(this._areas || []).map(
          (a) => `<option value="${this._esc(a.area_id)}" ${d.area_id === a.area_id ? "selected" : ""}>${this._esc(a.name)}</option>`
        ).join("")}
            </select>
          </label>
          <div class="actions">
            <button type="button" class="btn-ghost pi-interrupt" data-pi="${id}"
              title="Play the announcement chosen above on this screen only">Announce here</button>
          </div>
        </div>`;
      }).join("");
      cards.querySelectorAll(".pi-interrupt").forEach((btn) => {
        btn.addEventListener("click", () => this._interruptPi(btn.dataset.pi));
      });
      cards.querySelectorAll(".pi-area-select").forEach((sel) => {
        sel.addEventListener("change", () => this._setPiArea(sel.dataset.pi, sel.value));
      });
    }
    _render() {
      this.shadowRoot.innerHTML = `
      <div class="wrap">
        <header class="page-header">
          <h1>AlleycatTV</h1>
          <div class="header-actions">
            <span id="feedback" class="feedback"></span>
            <button type="button" class="btn btn-secondary" id="btn-refresh">Refresh</button>
          </div>
        </header>
        <div class="layout">
          <nav class="card side" id="side" aria-label="Broadcast groups">
            <div id="all-nav"></div>
            <div class="side-title"><span>Broadcast Groups</span></div>
            <div id="zone-list"><p class="hint">Waiting for devices\u2026</p></div>
            <button type="button" class="nav" id="btn-new-zone" aria-expanded="false">+ New group</button>
            <form id="new-zone-form" class="new-group" hidden>
              <label for="new-zone-id">Group ID</label>
              <input id="new-zone-id" type="text" autocomplete="off" placeholder="e.g. lobby" />
              <label for="new-zone-name">Display name (optional)</label>
              <input id="new-zone-name" type="text" autocomplete="off" />
              <div class="actions">
                <button type="submit" class="btn-primary">Create</button>
                <button type="button" class="btn-ghost" id="btn-zone-cancel">Cancel</button>
              </div>
            </form>
          </nav>

          <main class="main">
            <div class="page" id="main-placeholder">
              <div class="title"><h2>All groups</h2></div>
              <section class="card">
                <div class="card-header">Announce everywhere</div>
                <div class="card-body">
                  <p class="hint">Interrupts the playlist on every screen in every group.</p>
                  <div class="form">
                    <div class="wide">
                      <label for="file-picker-global">Announcement</label>
                      <select id="file-picker-global"><option value="">Loading\u2026</option></select>
                    </div>
                    <div id="file-picker-global-duration-wrap">
                      <label for="file-picker-global-duration">Show for</label>
                      <select id="file-picker-global-duration">${this._interruptDurationOptions()}</select>
                    </div>
                    <div id="bcast-rtsp-volume-wrap" hidden>
                      <label for="bcast-rtsp-volume">Volume</label>
                      <div class="inline">
                        <input type="range" id="bcast-rtsp-volume" min="0" max="100" value="80" />
                        <span class="slider-val">80%</span>
                      </div>
                    </div>
                  </div>
                  <div class="actions">
                    <button type="button" class="btn-primary" id="bcast-interrupt">Announce to all groups</button>
                    <button type="button" class="btn-primary" id="bcast-start" hidden>Start broadcasting</button>
                    <button type="button" class="btn-danger" id="bcast-stop" hidden>Stop broadcasting</button>
                  </div>
                </div>
              </section>
              <p class="hint" style="margin:0">Select a group on the left to control only that group.</p>
            </div>

            <div class="page" id="zone-detail" hidden>
              <div class="title">
                <h2 id="zone-title">\u2014</h2>
                <div class="title-actions">
                  <button type="button" class="btn-primary" id="btn-play" title="Resume the playlist">Play</button>
                  <button type="button" class="btn-ghost" id="btn-stop" title="Stop every screen in this group">Stop</button>
                  <button type="button" class="btn-ghost" id="btn-reload" title="Fetch the playlist from the server again">Reload playlist</button>
                </div>
              </div>
              <div class="cols">
                <section class="card">
                  <div class="card-header">Now playing</div>
                  <div class="card-body" id="now-playing-summary"></div>
                </section>
                <section class="card">
                  <div class="card-header">Volume</div>
                  <div class="card-body inline">
                    <input type="range" id="vol-slider" min="0" max="100" value="80" aria-label="Volume" />
                    <span class="slider-val">80%</span>
                    <button type="button" class="btn-ghost" id="btn-vol">Set volume</button>
                  </div>
                </section>
              </div>
              <section class="card">
                <div class="card-header">Announcement</div>
                <div class="card-body">
                  <div class="form">
                    <div class="wide">
                      <label for="file-picker">Announcement</label>
                      <select id="file-picker"><option value="">Loading\u2026</option></select>
                    </div>
                    <div id="file-picker-duration-wrap">
                      <label for="file-picker-duration">Show for</label>
                      <select id="file-picker-duration">${this._interruptDurationOptions()}</select>
                    </div>
                  </div>
                  <p class="hint" id="interrupt-hint"></p>
                  <div class="actions">
                    <button type="button" class="btn-primary" id="btn-interrupt">Announce to this group</button>
                    <button type="button" class="btn-primary" id="btn-rtsp-start" hidden>Start broadcasting</button>
                    <button type="button" class="btn-danger" id="btn-rtsp-stop" hidden>Stop broadcasting</button>
                  </div>
                </div>
              </section>
              <section class="card" id="screens-card">
                <div class="card-header">Screens in this group</div>
                <div class="card-body" id="pi-cards"></div>
              </section>
              <section class="card">
                <div class="card-header">Delete group</div>
                <div class="card-body">
                  <p class="hint">Deletes this group from the content server. This cannot be undone.</p>
                  <button type="button" class="btn-danger" id="btn-delete-zone">Delete group</button>
                </div>
              </section>
            </div>
          </main>
        </div>
      </div>
    `;
      this._attachEventListeners();
      this._renderBroadcastGroupList();
    }
    async _refresh() {
      await this._fetchServerBroadcastGroups();
      await this._loadDevices();
      await this._loadAreas();
      await this._loadContent();
      this._buildBroadcastGroups();
      this._renderBroadcastGroupList();
      this._showSelection();
      this._showFeedback("Refreshed", "success");
    }
    _attachEventListeners() {
      const root = this.shadowRoot;
      root.getElementById("side").addEventListener("click", (e) => {
        const btn = e.target.closest("[data-nav]");
        if (btn) this._selectGroup(btn.dataset.nav);
      });
      root.getElementById("btn-refresh").addEventListener("click", () => this._refresh());
      root.querySelectorAll("input[type=range]").forEach((r) => {
        r.addEventListener("input", () => {
          r.nextElementSibling.textContent = `${r.value}%`;
        });
      });
      root.getElementById("btn-play")?.addEventListener("click", () => {
        if (this._selectedBroadcastGroup) this._playBroadcastGroup(this._selectedBroadcastGroup);
      });
      root.getElementById("btn-stop")?.addEventListener("click", () => {
        if (this._selectedBroadcastGroup) this._stopBroadcastGroup(this._selectedBroadcastGroup);
      });
      root.getElementById("btn-reload")?.addEventListener("click", () => {
        if (this._selectedBroadcastGroup) this._reloadBroadcastGroupPlaylist(this._selectedBroadcastGroup);
      });
      root.getElementById("btn-interrupt")?.addEventListener("click", () => {
        if (this._selectedBroadcastGroup) this._interruptBroadcastGroup(this._selectedBroadcastGroup);
      });
      root.getElementById("btn-rtsp-start")?.addEventListener("click", () => {
        if (this._selectedBroadcastGroup) this._startBroadcastGroupInterrupt(this._selectedBroadcastGroup);
      });
      root.getElementById("btn-rtsp-stop")?.addEventListener("click", () => {
        if (this._selectedBroadcastGroup) this._stopBroadcastGroupInterrupt(this._selectedBroadcastGroup);
      });
      root.getElementById("file-picker")?.addEventListener("change", () => {
        this._syncInterruptUi("file-picker");
      });
      root.getElementById("file-picker-global")?.addEventListener("change", () => {
        this._syncInterruptUi("file-picker-global");
      });
      root.getElementById("btn-vol")?.addEventListener("click", () => {
        const slider = root.getElementById("vol-slider");
        if (this._selectedBroadcastGroup && slider) this._setBroadcastGroupVolume(this._selectedBroadcastGroup, slider.value);
      });
      const form = root.getElementById("new-zone-form");
      const toggle = root.getElementById("btn-new-zone");
      const openForm = (open) => {
        form.hidden = !open;
        toggle.setAttribute("aria-expanded", String(open));
        if (open) root.getElementById("new-zone-id").focus();
        else form.reset();
      };
      toggle.addEventListener("click", () => openForm(form.hidden));
      root.getElementById("btn-zone-cancel").addEventListener("click", () => openForm(false));
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        const id = root.getElementById("new-zone-id").value.trim();
        const name = root.getElementById("new-zone-name").value.trim();
        if (!id) return this._showFeedback("Enter a group ID", "warn");
        openForm(false);
        this._createBroadcastGroup(id, name);
      });
      root.getElementById("btn-delete-zone")?.addEventListener("click", () => {
        if (this._selectedBroadcastGroup) this._deleteBroadcastGroup(this._selectedBroadcastGroup);
      });
      root.getElementById("bcast-interrupt")?.addEventListener("click", () => {
        const sel = root.getElementById("file-picker-global");
        const url = this._buildInterruptUrl(sel ? sel.value : "", "file-picker-global");
        if (!url) return this._showFeedback("Select an announcement first", "warn");
        const ids = Object.keys(this._broadcastGroups);
        Promise.all(
          ids.map(
            (id) => this.hass?.callService("alleycattv", "interrupt_broadcast_group", { broadcast_group_id: id, file_url: url })
          )
        ).then(
          () => this._showFeedback(`Announcement sent to ${ids.length} group(s)`, "success"),
          (err) => this._showFeedback(`Announcement failed: ${err.message || err}`, "error")
        );
      });
      root.getElementById("bcast-start")?.addEventListener("click", () => this._broadcastStartRtsp());
      root.getElementById("bcast-stop")?.addEventListener("click", () => this._broadcastStopRtsp());
    }
  };
  customElements.define("alleycattv-panel", AlleycatTVPanel);
})();
