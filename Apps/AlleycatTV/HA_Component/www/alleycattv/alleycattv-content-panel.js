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

  // src/panels/alleycattv-content-panel.ts
  var PAGES = [
    ["library", "Videos and photos"],
    ["announcements", "Announcements"],
    ["bumpers", "Transition bumpers"],
    ["devices", "Screen storage"]
  ];
  var AlleycatTVContentPanel = class extends window.McPanel.Base {
    constructor() {
      super();
      this.legacyPaint = true;
      this._zones = [];
      this._playlists = {};
      this._content = [];
      this._devices = [];
      this._bumpers = [];
      this._confirmCb = null;
      this._promptCb = null;
      this._libDrag = null;
      this._cachedGbnUrl = "";
      this._page = "library";
    }
    static get styles() {
      return withLayout(
        super.styles,
        window.McPanel.css`
        .drop {
          margin: 12px 0 0;
          padding: 18px;
          border: 2px dashed var(--mc-border-input);
          border-radius: var(--mc-radius-card);
          color: var(--mc-text-secondary);
          font: inherit;
          font-size: 14px;
          width: 100%;
          background: transparent;
          text-align: center;
          cursor: pointer;
        }
        .drop:hover,
        .over {
          border-color: var(--mc-accent);
        }
        .list {
          max-height: 60vh;
          overflow-y: auto;
          margin-top: 10px;
        }
        .member[draggable="true"] {
          cursor: grab;
        }
        .member.dragging {
          opacity: 0.45;
        }
        .member .btn-ghost,
        .member .btn-danger {
          flex: none;
          padding: 4px 10px;
        }
        .bar-bg {
          height: 6px;
          margin-top: 10px;
          border-radius: 4px;
          overflow: hidden;
          background: var(--mc-border-input);
        }
        .bar {
          width: 0;
          height: 100%;
          background: var(--mc-accent);
          transition: width 0.3s;
        }
        .bar.warn {
          background: var(--mc-color-warn);
        }
        .ends {
          display: flex;
          justify-content: space-between;
          margin: 6px 0 10px;
        }
      `
      );
    }
    set panel(panel) {
      this._panel = panel;
      if (this.shadowRoot && this.shadowRoot.innerHTML) this._loadAll();
    }
    async _boot() {
      await this._loadGbnUrl();
      this._loadAll();
    }
    _gbnUrl() {
      return String(this._cachedGbnUrl || "").replace(/\/$/, "");
    }
    async _loadGbnUrl() {
      try {
        if (window.CoreConfigurator && this.hass) {
          this._cachedGbnUrl = await window.CoreConfigurator.getUrl(this.hass, "gbn");
        }
      } catch (_) {
        this._cachedGbnUrl = "";
      }
    }
    _token() {
      return this.hass?.auth?.data?.access_token || "";
    }
    _headers(json = false) {
      const h = {};
      const token = this._token();
      if (token) h.Authorization = `Bearer ${token}`;
      if (json) h["Content-Type"] = "application/json";
      return h;
    }
    async _api(method, path, body) {
      const headers = { "cache-control": "no-store" };
      if (this._token()) headers.Authorization = `Bearer ${this._token()}`;
      const opts = { method, headers, cache: "no-store", credentials: "same-origin" };
      if (body !== void 0) {
        headers["Content-Type"] = "application/json";
        opts.body = typeof body === "string" ? body : JSON.stringify(body);
      }
      const resp = await fetch(`/api/alleycattv/proxy${path}`, opts);
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data.detail || data.error || data.message || `${resp.status} ${resp.statusText}`);
      }
      return data;
    }
    async _reloadPlaylist(groupId) {
      if (!groupId || !this.hass) return;
      try {
        await this.hass.callService("alleycattv", "reload_playlist", {
          broadcast_group_id: groupId
        });
      } catch (err) {
        this._toast(`reload_playlist: ${err.message || err}`, "err");
      }
    }
    _groupId(g) {
      return g?.broadcast_group_id || g?.zone_id || "";
    }
    /** Run a UI action; anything it throws is shown instead of lost. */
    async _run(action) {
      try {
        await action();
      } catch (err) {
        this._toast(err.message || String(err), "err");
      }
    }
    async _loadAll() {
      const errors = [];
      let zones = [];
      let playlists = {};
      let content = [];
      try {
        const z = await this._api("GET", "/api/broadcast_groups/");
        zones = Array.isArray(z) ? z : [];
      } catch (err) {
        errors.push(`broadcast_groups: ${err.message}`);
      }
      try {
        const pl = await this._api("GET", "/api/playlists");
        playlists = pl && typeof pl === "object" && !Array.isArray(pl) ? pl : {};
      } catch (err) {
        errors.push(`playlists: ${err.message}`);
      }
      try {
        const c = await this._api("GET", "/api/content/");
        content = Array.isArray(c) ? c : [];
      } catch (err) {
        errors.push(`content: ${err.message}`);
      }
      let devices = [];
      try {
        const d = await this._api("GET", "/api/devices/");
        devices = Array.isArray(d) ? d : [];
      } catch (_) {
      }
      let bumpers = [];
      try {
        const b = await this._api("GET", "/api/content/bumpers");
        bumpers = Array.isArray(b) ? b : [];
      } catch (_) {
      }
      this._zones = zones;
      this._playlists = playlists;
      this._content = content;
      this._devices = devices;
      this._bumpers = bumpers;
      this._paint();
      this._paintBumpers();
      this._paintDevices();
      if (errors.length) {
        this._toast(`Load failed: ${errors.join("; ")}`, "err");
      }
      return !errors.length;
    }
    _toast(msg, type) {
      this._feedback(msg, type);
    }
    _isAnnounce(f) {
      if (f.media_type === "rtsp") return false;
      return !!f.entry_id || f.subdir === "announcements";
    }
    _isLibrary(f) {
      return f.subdir === "videos" || f.subdir === "photos";
    }
    async _uploadFile(file, subdir, zoneId, onProgress) {
      const start = await fetch("/api/alleycattv/uploads", {
        method: "POST",
        headers: this._headers(true),
        body: JSON.stringify({
          filename: file.name,
          subdir,
          size_bytes: file.size,
          zone_id: zoneId || null
        })
      });
      const info = await start.json().catch(() => ({}));
      if (!start.ok) throw new Error(info.detail || "upload start failed");
      const chunkSize = info.chunk_size || 4 * 1024 * 1024;
      const uploadId = info.upload_id;
      let offset = 0;
      let index = 0;
      try {
        while (offset < file.size) {
          const chunk = file.slice(offset, offset + chunkSize);
          const buf = await chunk.arrayBuffer();
          let attempt = 0;
          while (true) {
            const resp = await fetch(`/api/alleycattv/uploads/${uploadId}/chunks/${index}`, {
              method: "PUT",
              headers: { Authorization: `Bearer ${this._token()}` },
              body: buf
            });
            if (resp.ok) break;
            attempt += 1;
            if (attempt >= 3) throw new Error(`chunk ${index} failed`);
          }
          offset += chunkSize;
          index += 1;
          if (onProgress) onProgress(Math.min(offset / file.size, 1), file.name);
        }
        const done = await fetch(`/api/alleycattv/uploads/${uploadId}/complete`, {
          method: "POST",
          headers: this._headers()
        });
        if (!done.ok) {
          const err = await done.json().catch(() => ({}));
          throw new Error(err.detail || "complete failed");
        }
      } catch (err) {
        await fetch(`/api/alleycattv/uploads/${uploadId}`, {
          method: "DELETE",
          headers: this._headers()
        }).catch(() => {
        });
        throw err;
      }
    }
    _subdirForFile(file) {
      const ext = (file.name.split(".").pop() || "").toLowerCase();
      return ["jpg", "jpeg", "png", "webp"].includes(ext) ? "photos" : "videos";
    }
    async _handleFiles(files, zoneId, announce) {
      const list = [...files];
      if (!list.length) return;
      const root = this.shadowRoot;
      const prog = root.getElementById("upload-prog");
      const bar = root.getElementById("upload-bar");
      const lbl = root.getElementById("upload-lbl");
      let failed = 0;
      prog.hidden = false;
      for (let i = 0; i < list.length; i++) {
        const file = list[i];
        lbl.textContent = `Uploading ${i + 1} of ${list.length}: ${file.name}`;
        try {
          await this._uploadFile(
            file,
            announce ? "announcements" : this._subdirForFile(file),
            announce ? null : zoneId,
            (pct) => {
              bar.style.width = `${Math.round((i + pct) / list.length * 100)}%`;
            }
          );
        } catch (err) {
          failed += 1;
          this._toast(`${file.name}: ${err.message}`, "err");
        }
      }
      prog.hidden = true;
      bar.style.width = "0";
      if (!failed) this._toast(`Uploaded ${list.length} file(s)`, "ok");
      await this._loadAll();
    }
    _confirm(message, action = "Delete") {
      return new Promise((resolve) => {
        this._confirmCb = resolve;
        this.shadowRoot.getElementById("confirm-message").textContent = message;
        this.shadowRoot.getElementById("confirm-ok").textContent = action;
        this.shadowRoot.getElementById("confirm-backdrop").hidden = false;
      });
    }
    _promptUrl(title) {
      return new Promise((resolve) => {
        this._promptCb = resolve;
        this.shadowRoot.getElementById("prompt-title").textContent = title;
        this.shadowRoot.getElementById("prompt-label").value = "";
        this.shadowRoot.getElementById("prompt-url").value = "";
        this.shadowRoot.getElementById("prompt-duration").value = "30";
        this.shadowRoot.getElementById("prompt-backdrop").hidden = false;
      });
    }
    _show(page) {
      this._page = page;
      this._paint();
    }
    _fmtSize(b) {
      return b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${(b / 1024).toFixed(0)} KB`;
    }
    _playlist(z) {
      return this._playlists[this._groupId(z)] || this._playlists[z.zone_id] || { items: [], mode: "manual", photo_interval: 5 };
    }
    /** Repaint the sidebar and every page from loaded state. */
    _paint() {
      const root = this.shadowRoot;
      const announces = this._content.filter((f) => this._isAnnounce(f));
      const lib = this._content.filter((f) => this._isLibrary(f));
      const group = this._page.startsWith("group:") ? this._zones.find((z) => `group:${this._groupId(z)}` === this._page) : null;
      if (this._page.startsWith("group:") && !group) this._page = "library";
      const counts = {
        library: lib.length,
        announcements: announces.length,
        bumpers: this._bumpers.length,
        devices: this._devices.length
      };
      root.getElementById("nav-pages").innerHTML = PAGES.map(
        ([key, label]) => navHtml(key, label, this._page === key, { note: String(counts[key]) })
      ).join("");
      root.getElementById("nav-groups").innerHTML = this._zones.length ? this._zones.map((z) => {
        const gid = this._groupId(z);
        const n = (this._playlist(z).items || []).length;
        return navHtml(`group:${gid}`, z.name || gid, this._page === `group:${gid}`, {
          note: `${n} ${n === 1 ? "item" : "items"}`
        });
      }).join("") : `<p class="hint">None yet. Create one below.</p>`;
      for (const [key] of PAGES) {
        root.getElementById(`page-${key}`).hidden = this._page !== key;
      }
      const groupPage = root.getElementById("page-group");
      groupPage.hidden = !group;
      const find = groupPage.querySelector(".find")?.value || "";
      const scroll = [...groupPage.querySelectorAll(".list")].map((l) => l.scrollTop);
      groupPage.innerHTML = "";
      if (group) {
        this._paintGroup(groupPage, group, lib);
        const search = groupPage.querySelector(".find");
        search.value = find;
        search.dispatchEvent(new Event("input"));
        groupPage.querySelectorAll(".list").forEach((l, i) => {
          l.scrollTop = scroll[i] || 0;
        });
      }
      root.getElementById("announce-list").innerHTML = announces.length ? announces.map((f) => `
          <div class="member">
            <span class="grow">${this._esc(f.filename)}</span>
            <button type="button" class="btn-danger del" data-kind="announce" data-entry="${this._esc(f.entry_id || "")}" data-filename="${this._esc(f.filename)}">Delete</button>
          </div>`).join("") : `<span class="hint">No announcements yet.</span>`;
      root.getElementById("library").innerHTML = lib.length ? lib.map((f) => `
          <div class="member">
            <span class="grow">${this._esc(f.filename)}</span>
            <span class="nav-note">${this._esc(f.media_type)} \xB7 ${this._fmtSize(f.size_bytes || 0)}</span>
            <button type="button" class="btn-danger del" data-kind="lib" data-subdir="${this._esc(f.subdir)}" data-filename="${this._esc(f.filename)}">Delete</button>
          </div>`).join("") : `<span class="hint">No videos or photos yet.</span>`;
    }
    /** One broadcast group: its playlist beside the library to add from. */
    _paintGroup(page, z, lib) {
      const gid = this._groupId(z);
      const pl = this._playlist(z);
      const items = pl.items || [];
      const bumperOpts = [
        `<option value="">None (blank screen)</option>`,
        ...this._bumpers.map(
          (b) => `<option value="${this._esc(b.url)}" ${pl.bumper_url === b.url ? "selected" : ""}>${this._esc(b.filename)}</option>`
        )
      ].join("");
      page.innerHTML = `
      <div class="title"><h2>${this._esc(z.name || gid)}</h2><span class="hint">Group ID: ${this._esc(gid)}</span></div>
      <section class="card">
        <div class="card-header">Playback settings</div>
        <div class="card-body">
          <div class="form">
            <div><label for="mode">Order</label><select id="mode">
              <option value="manual" ${pl.mode === "auto" ? "" : "selected"}>As listed</option>
              <option value="auto" ${pl.mode === "auto" ? "selected" : ""}>Shuffle</option>
            </select></div>
            <div><label for="photo">Videos between photos</label><input id="photo" type="number" min="0" max="99" value="${pl.photo_interval ?? 5}" /></div>
            <div><label for="bumper">Transition bumper</label><select id="bumper">${bumperOpts}</select></div>
          </div>
          <div class="actions"><button type="button" class="btn-primary save">Save settings</button></div>
        </div>
      </section>
      <div class="cols">
        <section class="card playlist">
          <div class="card-header">Playlist (${items.length})</div>
          <div class="card-body">
            <div class="list">${items.length ? items.map((it, idx) => `
              <div class="member" draggable="true" data-idx="${idx}">
                <span class="nav-note">${idx + 1}</span>
                <span class="grow">${this._esc(it.filename || it.url)}</span>
                <span class="nav-note">${this._esc(it.media_type)}</span>
                <button type="button" class="btn-ghost up" aria-label="Move up" title="Move up" ${idx ? "" : "disabled"}>\u2191</button>
                <button type="button" class="btn-ghost down" aria-label="Move down" title="Move down" ${idx < items.length - 1 ? "" : "disabled"}>\u2193</button>
                <button type="button" class="btn-ghost remove">Remove</button>
              </div>`).join("") : `<span class="hint">Nothing in this playlist yet. Add from the library, or upload below.</span>`}
            </div>
            <button type="button" class="drop">Drop files here, or click to upload to this group</button>
            <input class="files" type="file" multiple hidden accept="video/*,image/*,.mp4,.mkv,.mov,.avi,.webm,.jpg,.jpeg,.png,.webp" />
            <div class="actions">
              <button type="button" class="btn-ghost score">+ Scoreboard URL</button>
              <button type="button" class="btn-ghost posters">+ Poster cycle</button>
            </div>
          </div>
        </section>
        <section class="card">
          <div class="card-header">Add from library</div>
          <div class="card-body">
            <input type="search" class="find" placeholder="Search the library" aria-label="Search the library" />
            <div class="list">${lib.length ? lib.map((f, i) => `
              <div class="member lib-item" draggable="true" data-lib-idx="${i}">
                <span class="grow">${this._esc(f.filename)}</span>
                <span class="nav-note">${this._esc(f.media_type)}</span>
                <button type="button" class="btn-ghost add">Add</button>
              </div>`).join("") : `<span class="hint">No videos or photos yet.</span>`}
            </div>
          </div>
        </section>
      </div>`;
      const on = (sel, fn) => page.querySelector(sel).addEventListener("click", () => this._run(fn));
      on(".save", () => this._saveSettings(gid, page));
      on(".score", () => this._addScoreboard(gid));
      on(".posters", () => this._addPosterCycle(gid));
      const fileInput = page.querySelector(".files");
      page.querySelector(".drop").addEventListener("click", () => fileInput.click());
      fileInput.addEventListener("change", (e) => this._handleFiles(e.target.files, gid, false));
      page.querySelector(".find").addEventListener("input", (e) => {
        const q = e.target.value.trim().toLowerCase();
        page.querySelectorAll(".lib-item").forEach((el) => {
          el.hidden = !lib[el.dataset.libIdx].filename.toLowerCase().includes(q);
        });
      });
      page.querySelectorAll(".lib-item").forEach((el) => {
        const f = lib[el.dataset.libIdx];
        el.querySelector(".add").addEventListener(
          "click",
          () => this._run(() => this._addLibraryToPlaylist(gid, f))
        );
        el.addEventListener("dragstart", (e) => {
          this._libDrag = f;
          el.classList.add("dragging");
          e.dataTransfer.effectAllowed = "copy";
          e.dataTransfer.setData("text/plain", f.filename);
        });
        el.addEventListener("dragend", () => {
          el.classList.remove("dragging");
          this._libDrag = null;
        });
      });
      const card = page.querySelector(".playlist");
      card.addEventListener("dragover", (e) => {
        if (this._libDrag || this._hasFileDrag(e)) {
          e.preventDefault();
          e.dataTransfer.dropEffect = "copy";
          card.classList.add("over");
        }
      });
      card.addEventListener("dragleave", () => card.classList.remove("over"));
      card.addEventListener("drop", (e) => {
        card.classList.remove("over");
        const f = this._libDrag;
        this._libDrag = null;
        if (f) {
          e.preventDefault();
          this._run(() => this._addLibraryToPlaylist(gid, f));
        } else if (e.dataTransfer.files?.length) {
          e.preventDefault();
          this._handleFiles(e.dataTransfer.files, gid, false);
        }
      });
      this._bindPlaylistRows(card, gid);
    }
    _hasFileDrag(e) {
      return [...e.dataTransfer?.types || []].includes("Files");
    }
    async _addLibraryToPlaylist(zoneId, file) {
      if (!file?.filename) return;
      const mediaType = file.media_type === "photo" || file.subdir === "photos" ? "photo" : "video";
      const pl = await this._api("GET", `/api/playlists/${encodeURIComponent(zoneId)}`);
      const items = [...pl.items || []];
      const item = { filename: file.filename, media_type: mediaType };
      if (mediaType === "photo") item.photo_duration = 10;
      items.push(item);
      await this._api("PUT", `/api/playlists/${encodeURIComponent(zoneId)}`, {
        ...pl,
        broadcast_group_id: zoneId,
        zone_id: zoneId,
        items
      });
      this._toast(`Added ${file.filename} to ${zoneId}`, "ok");
      await this._loadAll();
      await this._reloadPlaylist(zoneId);
    }
    _bindPlaylistRows(card, zoneId) {
      let from = null;
      card.querySelectorAll("[data-idx]").forEach((el) => {
        const idx = parseInt(el.dataset.idx, 10);
        const on = (sel, fn) => el.querySelector(sel).addEventListener("click", () => this._run(fn));
        on(".up", () => this._moveItem(zoneId, idx, idx - 1));
        on(".down", () => this._moveItem(zoneId, idx, idx + 1));
        on(".remove", () => this._removeItem(zoneId, idx));
        el.addEventListener("dragstart", () => {
          from = idx;
        });
        el.addEventListener("dragend", () => {
          from = null;
        });
        el.addEventListener("dragover", (e) => {
          if (from != null) e.preventDefault();
        });
        el.addEventListener("drop", (e) => {
          if (from == null) return;
          e.preventDefault();
          e.stopPropagation();
          const start = from;
          if (start !== idx) this._run(() => this._moveItem(zoneId, start, idx));
        });
      });
    }
    async _moveItem(zoneId, from, to) {
      const pl = await this._api("GET", `/api/playlists/${encodeURIComponent(zoneId)}`);
      const items = pl.items || [];
      const [moved] = items.splice(from, 1);
      items.splice(to, 0, moved);
      await this._api("PUT", `/api/playlists/${encodeURIComponent(zoneId)}`, { ...pl, broadcast_group_id: zoneId, zone_id: zoneId, items });
      await this._loadAll();
      await this._reloadPlaylist(zoneId);
    }
    async _saveSettings(zoneId, page) {
      const mode = page.querySelector("#mode").value;
      const photoInterval = parseInt(page.querySelector("#photo").value, 10) || 0;
      const bumperUrl = page.querySelector("#bumper").value || "";
      const pl = await this._api("GET", `/api/playlists/${encodeURIComponent(zoneId)}`);
      await this._api("PUT", `/api/playlists/${encodeURIComponent(zoneId)}`, {
        ...pl,
        broadcast_group_id: zoneId,
        zone_id: zoneId,
        mode,
        photo_interval: photoInterval,
        bumper_url: bumperUrl
      });
      this._toast("Settings saved", "ok");
      await this._loadAll();
      await this._reloadPlaylist(zoneId);
    }
    async _addScoreboard(zoneId) {
      const data = await this._promptUrl("Add scoreboard URL");
      if (!data) return;
      const pl = await this._api("GET", `/api/playlists/${encodeURIComponent(zoneId)}`);
      const items = pl.items || [];
      items.push({ filename: data.label, media_type: "webpage", url: data.url, duration: data.duration });
      await this._api("PUT", `/api/playlists/${encodeURIComponent(zoneId)}`, { ...pl, broadcast_group_id: zoneId, zone_id: zoneId, items });
      await this._loadAll();
      await this._reloadPlaylist(zoneId);
    }
    async _addPosterCycle(zoneId) {
      try {
        if (window.CoreConfigurator && this.hass) {
          this._cachedGbnUrl = await window.CoreConfigurator.getUrl(this.hass, "gbn");
        }
      } catch (_) {
      }
      const gbn = this._gbnUrl();
      if (!gbn) {
        this._toast("Set Galactic Bounty Network URL in Core Configurator first", "err");
        return;
      }
      const cycleUrl = `${gbn}/poster-cycle`;
      const duration = 86400;
      const pl = await this._api("GET", `/api/playlists/${encodeURIComponent(zoneId)}`);
      const items = [...pl.items || []];
      const existing = items.findIndex(
        (it) => it.media_type === "webpage" && String(it.url || "").replace(/\/$/, "") === cycleUrl
      );
      if (existing >= 0) {
        items[existing] = {
          ...items[existing],
          filename: "GBN Poster Cycle",
          media_type: "webpage",
          url: cycleUrl,
          duration
        };
      } else {
        items.push({
          filename: "GBN Poster Cycle",
          media_type: "webpage",
          url: cycleUrl,
          duration
        });
      }
      await this._api("PUT", `/api/playlists/${encodeURIComponent(zoneId)}`, {
        ...pl,
        broadcast_group_id: zoneId,
        zone_id: zoneId,
        items
      });
      this._toast(
        "Poster cycle added. Posters rotate every 30 seconds for up to 24 hours in this slot",
        "ok"
      );
      await this._loadAll();
      await this._reloadPlaylist(zoneId);
    }
    async _removeItem(zoneId, idx) {
      const pl = await this._api("GET", `/api/playlists/${encodeURIComponent(zoneId)}`);
      const items = pl.items || [];
      items.splice(idx, 1);
      await this._api("PUT", `/api/playlists/${encodeURIComponent(zoneId)}`, { ...pl, broadcast_group_id: zoneId, zone_id: zoneId, items });
      await this._loadAll();
      await this._reloadPlaylist(zoneId);
    }
    async _createZone() {
      const id = this.shadowRoot.getElementById("nz-id").value.trim();
      const name = this.shadowRoot.getElementById("nz-name").value.trim();
      if (!id) return this._toast("Enter a group ID", "err");
      try {
        await this._api("POST", "/api/broadcast_groups/", {
          broadcast_group_id: id,
          name: name || id
        });
        this._openNewGroup(false);
        this._page = `group:${id}`;
        if (await this._loadAll()) this._toast(`Created ${name || id}`, "ok");
      } catch (err) {
        this._toast(err.message, "err");
      }
    }
    _bind() {
      const root = this.shadowRoot;
      root.getElementById("side").addEventListener("click", (e) => {
        const btn = e.target.closest("[data-nav]");
        if (btn) this._show(btn.dataset.nav);
      });
      root.getElementById("btn-refresh").addEventListener("click", async () => {
        if (await this._loadAll()) this._toast("Refreshed", "ok");
      });
      root.getElementById("btn-refresh-devices").addEventListener("click", () => this._reloadDevices());
      this._bindDrop("announce", (files) => this._handleFiles(files, null, true));
      this._bindDrop("lib", (files) => this._handleFiles(files, null, false));
      this._bindDrop("bumper", (files) => this._uploadBumpers(files));
      root.getElementById("btn-ann-url").addEventListener("click", async () => {
        const data = await this._promptUrl("Add scoreboard to announcements");
        if (!data) return;
        try {
          await this._api("POST", "/api/content/announcements/url", data);
          await this._loadAll();
        } catch (err) {
          this._toast(err.message, "err");
        }
      });
      const form = root.getElementById("new-zone-form");
      root.getElementById("add-zone").addEventListener("click", () => this._openNewGroup(form.hidden));
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        this._createZone();
      });
      root.getElementById("nz-cancel").addEventListener("click", () => this._openNewGroup(false));
      root.getElementById("confirm-ok").addEventListener("click", () => {
        root.getElementById("confirm-backdrop").hidden = true;
        this._confirmCb?.(true);
        this._confirmCb = null;
      });
      root.getElementById("confirm-cancel").addEventListener("click", () => {
        root.getElementById("confirm-backdrop").hidden = true;
        this._confirmCb?.(false);
        this._confirmCb = null;
      });
      const closePrompt = (value) => {
        root.getElementById("prompt-backdrop").hidden = true;
        this._promptCb?.(value);
        this._promptCb = null;
      };
      root.getElementById("prompt-ok").addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const label = root.getElementById("prompt-label").value.trim();
        const url = root.getElementById("prompt-url").value.trim();
        const duration = parseInt(root.getElementById("prompt-duration").value, 10) || 30;
        if (!label || !url) return this._toast("Name and URL required", "err");
        closePrompt({ label, url, duration });
      });
      root.getElementById("prompt-cancel").addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        closePrompt(null);
      });
      root.getElementById("prompt-backdrop").addEventListener("click", (e) => {
        if (e.target.id === "prompt-backdrop") closePrompt(null);
      });
      root.getElementById("confirm-backdrop").addEventListener("click", (e) => {
        if (e.target.id !== "confirm-backdrop") return;
        root.getElementById("confirm-backdrop").hidden = true;
        this._confirmCb?.(false);
        this._confirmCb = null;
      });
      root.getElementById("main").addEventListener("click", (e) => {
        const btn = e.target.closest(".del");
        if (btn) this._run(() => this._deleteContent(btn));
      });
    }
    _openNewGroup(open) {
      const root = this.shadowRoot;
      const form = root.getElementById("new-zone-form");
      form.hidden = !open;
      root.getElementById("add-zone").setAttribute("aria-expanded", String(open));
      if (open) root.getElementById("nz-id").focus();
      else form.reset();
    }
    /** Click-to-browse and drag-and-drop for a "<name>-drop" / "<name>-files" pair. */
    _bindDrop(name, onFiles) {
      const drop = this.shadowRoot.getElementById(`${name}-drop`);
      const input = this.shadowRoot.getElementById(`${name}-files`);
      drop.addEventListener("click", () => input.click());
      input.addEventListener("change", async () => {
        await onFiles([...input.files]);
        input.value = "";
      });
      drop.addEventListener("dragover", (e) => {
        if (!this._hasFileDrag(e)) return;
        e.preventDefault();
        drop.classList.add("over");
      });
      drop.addEventListener("dragleave", () => drop.classList.remove("over"));
      drop.addEventListener("drop", (e) => {
        drop.classList.remove("over");
        if (!e.dataTransfer.files?.length) return;
        e.preventDefault();
        onFiles([...e.dataTransfer.files]);
      });
    }
    async _uploadBumpers(files) {
      for (const file of files) {
        const fd = new FormData();
        fd.append("file", file);
        try {
          const resp = await fetch("/api/alleycattv/proxy/api/content/bumpers/upload", {
            method: "POST",
            headers: this._headers(),
            body: fd,
            credentials: "same-origin"
          });
          if (!resp.ok) {
            const d = await resp.json().catch(() => ({}));
            throw new Error(d.detail || resp.statusText);
          }
          this._toast(`Uploaded ${file.name}`, "ok");
        } catch (err) {
          this._toast(`${file.name}: ${err.message}`, "err");
        }
      }
      await this._reloadBumpers();
    }
    async _deleteContent(btn) {
      const { kind, entry, filename, subdir } = btn.dataset;
      if (kind === "announce") {
        if (!await this._confirm("Delete this announcement?")) return;
        if (entry) {
          await this._api("DELETE", `/api/content/announcements/url/${encodeURIComponent(entry)}`);
        } else {
          await this._api("POST", "/api/content/announcements/delete-file", { filename });
        }
      } else {
        let msg = `Delete "${filename}"?`;
        try {
          const usage = await this._api("POST", "/api/content/usage-check", { subdir, filename });
          if (usage.zones?.length) msg = `"${filename}" is used in: ${usage.zones.join(", ")}.
Delete anyway?`;
        } catch (_) {
        }
        if (!await this._confirm(msg)) return;
        await this._api("POST", "/api/content/delete-file", { subdir, filename });
      }
      this._toast(`Deleted ${filename}`, "ok");
      await this._loadAll();
    }
    // ── Bumpers ───────────────────────────────────────────────────────────────
    _paintBumpers() {
      const el = this.shadowRoot.getElementById("bumpers-list");
      if (!el) return;
      const bumpers = this._bumpers || [];
      if (!bumpers.length) {
        el.innerHTML = `<span class="hint">No bumpers yet.</span>`;
        return;
      }
      el.innerHTML = bumpers.map((f) => `
      <div class="member">
        <span class="grow">${this._esc(f.filename)}</span>
        <span class="nav-note">${this._fmtSize(f.size_bytes || 0)}</span>
        <button type="button" class="btn-ghost btn-copy-url" data-url="${this._esc(f.url)}" title="Copy URL for Pi config">Copy URL</button>
        <button type="button" class="btn-danger bumper-del" data-filename="${this._esc(f.filename)}">Delete</button>
      </div>`).join("");
      el.querySelectorAll(".btn-copy-url").forEach((btn) => {
        btn.addEventListener("click", () => {
          navigator.clipboard.writeText(btn.dataset.url).then(() => {
            btn.textContent = "Copied!";
            setTimeout(() => {
              btn.textContent = "Copy URL";
            }, 1800);
          });
        });
      });
      el.querySelectorAll(".bumper-del").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (!await this._confirm(`Delete bumper "${btn.dataset.filename}"?`)) return;
          try {
            await this._api("DELETE", `/api/content/bumpers/${encodeURIComponent(btn.dataset.filename)}`);
            this._toast(`Deleted ${btn.dataset.filename}`, "ok");
          } catch (err) {
            this._toast(`Delete failed: ${err.message}`, "err");
          }
          await this._reloadBumpers();
        });
      });
    }
    async _reloadBumpers() {
      try {
        const b = await this._api("GET", "/api/content/bumpers");
        this._bumpers = Array.isArray(b) ? b : [];
      } catch (_) {
        this._bumpers = [];
      }
      this._paint();
      this._paintBumpers();
    }
    // ── Devices (cache management) ────────────────────────────────────────────
    _fmtBytes(bytes) {
      if (bytes == null || bytes < 0) return "\u2014";
      const gb = bytes / 1024 ** 3;
      if (gb >= 1) return `${gb.toFixed(1)} GB`;
      const mb = bytes / 1024 ** 2;
      return `${mb.toFixed(0)} MB`;
    }
    _paintDevices() {
      const el = this.shadowRoot.getElementById("devices-list");
      if (!el) return;
      if (!this._devices || this._devices.length === 0) {
        el.innerHTML = `<section class="card"><span class="hint">No screens have reported storage yet. They report every 30 seconds once caching is enabled and the player is running.</span></section>`;
        return;
      }
      el.innerHTML = this._devices.map((dev) => {
        const piId = this._esc(dev.pi_id || "unknown");
        const freeB = Number(dev.free_bytes ?? dev.disk_free ?? 0) || 0;
        const maxB = Number(dev.cache_max_bytes ?? 0) || 0;
        const cacheB = (dev.files || []).reduce((s, f) => s + (f.size_bytes || 0), 0);
        const pct = maxB > 0 ? Math.min(100, Math.round(cacheB / maxB * 100)) : 0;
        const files = (dev.files || []).map((f) => `
        <div class="member">
          <span class="grow">${this._esc(f.filename)}</span>
          <span class="nav-note">${this._fmtBytes(f.size_bytes)}</span>
          <button type="button" class="btn-ghost dev-del"
            data-pi="${piId}"
            data-subdir="${this._esc(f.subdir)}"
            data-filename="${this._esc(f.filename)}">Remove</button>
        </div>`).join("") || `<span class="hint">Nothing stored.</span>`;
        return `
        <section class="card">
          <div class="card-top">
            <div class="card-header">${piId}</div>
            <button type="button" class="btn-ghost dev-sync" data-pi="${piId}">Sync now</button>
            <button type="button" class="btn-danger dev-purge" data-pi="${piId}">Purge all</button>
          </div>
          <div class="bar-bg"><div class="bar ${pct > 85 ? "warn" : ""}" style="width:${pct}%"></div></div>
          <div class="ends hint">
            <span>${this._fmtBytes(cacheB)} of ${this._fmtBytes(maxB)} used</span>
            <span>${this._fmtBytes(freeB)} free on disk</span>
          </div>
          ${files}
        </section>`;
      }).join("");
      el.querySelectorAll(".dev-del").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const { pi, subdir, filename } = btn.dataset;
          if (!await this._confirm(`Remove ${filename} from ${pi}? It streams from the server until it is stored again.`, "Remove")) return;
          await this._deleteDeviceFile(pi, subdir, filename);
        });
      });
      el.querySelectorAll(".dev-purge").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (!await this._confirm(`Remove every stored file from ${btn.dataset.pi}?`, "Purge all")) return;
          await this._purgeDevice(btn.dataset.pi);
        });
      });
      el.querySelectorAll(".dev-sync").forEach((btn) => {
        btn.addEventListener("click", () => this._syncDevice(btn.dataset.pi));
      });
    }
    async _deleteDeviceFile(piId, subdir, filename) {
      try {
        await this.hass.callService("alleycattv", "cache_delete", { pi_id: piId, subdir, filename });
        this._toast(`Deleted ${filename} from ${piId}`, "ok");
      } catch (err) {
        this._toast(`Delete failed: ${err.message || err}`, "err");
      }
      await this._reloadDevices();
    }
    async _purgeDevice(piId) {
      try {
        await this.hass.callService("alleycattv", "cache_purge", { pi_id: piId });
        this._toast(`Cache purge sent to ${piId}`, "ok");
      } catch (err) {
        this._toast(`Purge failed: ${err.message || err}`, "err");
      }
      setTimeout(() => this._reloadDevices(), 3e3);
    }
    async _syncDevice(piId) {
      try {
        await this.hass.callService("alleycattv", "cache_sync", { pi_id: piId });
        this._toast(`Cache sync sent to ${piId}`, "ok");
      } catch (err) {
        this._toast(`Sync failed: ${err.message || err}`, "err");
      }
    }
    async _reloadDevices() {
      try {
        const d = await this._api("GET", "/api/devices/");
        this._devices = Array.isArray(d) ? d : [];
      } catch (_) {
        this._devices = [];
      }
      this._paint();
      this._paintDevices();
    }
    _render() {
      const media = "video/*,image/*,.mp4,.mkv,.mov,.avi,.webm,.jpg,.jpeg,.png,.webp";
      this.shadowRoot.innerHTML = `
      <div class="wrap">
        <header class="page-header">
          <h1>AlleycatTV Content</h1>
          <div class="header-actions">
            <span id="feedback" class="feedback"></span>
            <button type="button" class="btn btn-secondary" id="btn-refresh">Refresh</button>
          </div>
        </header>
        <div class="layout">
          <nav class="card side" id="side" aria-label="Playlists and library">
            <div class="side-title"><span>Playlists by group</span></div>
            <div id="nav-groups"><p class="hint">Loading\u2026</p></div>
            <button type="button" class="nav" id="add-zone" aria-expanded="false">+ New group</button>
            <form id="new-zone-form" style="margin:6px 8px 10px" hidden>
              <label for="nz-id">Group ID</label>
              <input id="nz-id" type="text" autocomplete="off" placeholder="e.g. lobby" />
              <label for="nz-name">Display name (optional)</label>
              <input id="nz-name" type="text" autocomplete="off" />
              <div class="actions">
                <button class="btn-primary" type="submit">Create</button>
                <button class="btn-ghost" id="nz-cancel" type="button">Cancel</button>
              </div>
            </form>
            <div class="side-title"><span>Library</span></div>
            <div id="nav-pages"></div>
          </nav>
          <main class="main" id="main">
            <section class="card" id="upload-prog" hidden>
              <span id="upload-lbl"></span>
              <div class="bar-bg"><div class="bar" id="upload-bar"></div></div>
            </section>
            <div class="page" id="page-group" hidden></div>

            <div class="page" id="page-library" hidden>
              <div class="title"><h2>Videos and photos</h2></div>
              <section class="card">
                <p class="hint" style="margin:0">Files here are not played until you add them to a group's playlist.</p>
                <button type="button" class="drop" id="lib-drop">Drop videos or photos here, or click to upload</button>
                <input id="lib-files" type="file" multiple hidden accept="${media}" />
              </section>
              <section class="card" id="library"></section>
            </div>

            <div class="page" id="page-announcements" hidden>
              <div class="title"><h2>Announcements</h2></div>
              <section class="card">
                <p class="hint" style="margin:0">Used to interrupt a playlist from the AlleycatTV panel.</p>
                <button type="button" class="drop" id="announce-drop">Drop videos or photos here, or click to upload</button>
                <input id="announce-files" type="file" multiple hidden accept="${media}" />
                <div class="actions">
                  <button class="btn-ghost" id="btn-ann-url" type="button">+ Scoreboard URL</button>
                </div>
              </section>
              <section class="card" id="announce-list"></section>
            </div>

            <div class="page" id="page-bumpers" hidden>
              <div class="title"><h2>Transition bumpers</h2></div>
              <section class="card">
                <p class="hint" style="margin:0">Short clips, images or GIFs shown between playlist items. Pick one in a group's playback settings, or copy its URL into a Pi's ALLEYCATV_BUMPER setting.</p>
                <button type="button" class="drop" id="bumper-drop">Drop a video, image or GIF here, or click to upload</button>
                <input id="bumper-files" type="file" multiple hidden accept="${media},.gif" />
              </section>
              <section class="card" id="bumpers-list"></section>
            </div>

            <div class="page" id="page-devices" hidden>
              <div class="title">
                <h2>Screen storage</h2>
                <div class="title-actions">
                  <button class="btn-ghost" id="btn-refresh-devices" type="button">Refresh screens</button>
                </div>
              </div>
              <p class="hint" style="margin:0">Files stored on a screen play locally instead of streaming over the network.</p>
              <div class="page" id="devices-list"></div>
            </div>
          </main>
        </div>
      </div>
      <div id="confirm-backdrop" class="backdrop" hidden>
        <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="confirm-message">
          <p id="confirm-message" style="margin:0;white-space:pre-line"></p>
          <div class="actions">
            <button class="btn-danger" id="confirm-ok" type="button">Delete</button>
            <button class="btn-ghost" id="confirm-cancel" type="button">Cancel</button>
          </div>
        </div>
      </div>
      <div id="prompt-backdrop" class="backdrop" hidden>
        <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="prompt-title">
          <div class="card-header" id="prompt-title">Add URL</div>
          <label for="prompt-label">Display name</label>
          <input id="prompt-label" type="text" />
          <label for="prompt-url">URL</label>
          <input id="prompt-url" type="url" />
          <label for="prompt-duration">Show for (seconds)</label>
          <input id="prompt-duration" type="number" min="1" value="30" />
          <div class="actions">
            <button class="btn-primary" id="prompt-ok" type="button">Add</button>
            <button class="btn-ghost" id="prompt-cancel" type="button">Cancel</button>
          </div>
        </div>
      </div>
    `;
      this._bind();
    }
  };
  customElements.define("alleycattv-content-panel", AlleycatTVContentPanel);
})();
