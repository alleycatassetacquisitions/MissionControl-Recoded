"use strict";
(() => {
  // src/shared/affiliations.ts
  var KNOWN_NEOCORP_SLUGS = /* @__PURE__ */ new Set([
    "reboot",
    "helix",
    "endline",
    "freelancer"
  ]);
  function emptyCatalog() {
    return { event_id: null, categories: [] };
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
  function neocorpSlugFromName(name) {
    const raw = (name || "").trim();
    if (!raw) return "";
    const lower = raw.toLowerCase();
    if (KNOWN_NEOCORP_SLUGS.has(lower)) return lower;
    const first = lower.split(/\s+/)[0] || "";
    if (KNOWN_NEOCORP_SLUGS.has(first)) return first;
    return lower;
  }
  function isAllegianceCategory(name) {
    const n = (name || "").trim().toLowerCase();
    return n === "allegiance" || n === "neocorp";
  }
  function isFactionCategory(name) {
    return (name || "").trim().toLowerCase() === "faction";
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

  // src/panels/gbn-panel.ts
  var ACCENT_OPTIONS = [
    ["blue", "Blue"],
    ["green", "Green"],
    ["red", "Red"],
    ["yellow", "Yellow"],
    ["purple", "Purple"],
    ["gold", "Gold"],
    ["cyan", "Cyan"],
    ["orange", "Orange"],
    ["pink", "Pink"],
    ["white", "White"]
  ];
  var ACCENT_HEX = {
    blue: "#5ec8ff",
    green: "#5eff9a",
    red: "#ff5e6e",
    yellow: "#ffe15e",
    purple: "#b85eff",
    gold: "#ffc857",
    cyan: "#5effef",
    orange: "#ff9a5e",
    pink: "#ff5ec8",
    white: "#e8f4ff"
  };
  function _emptyChrome(extra = {}) {
    return {
      template_id: "",
      headline: "",
      subtitle: "",
      amount_label: "",
      list_label: "",
      list_empty: "",
      accent: "blue",
      ...extra
    };
  }
  var GbnPanel = class extends window.McPanel.Base {
    constructor() {
      super();
      this.legacyPaint = true;
      this._panel = null;
      this._players = [];
      this._playerQuery = "";
      this._playerActive = -1;
      this._selected = null;
      this._serverUrl = null;
      this._stream = null;
      this._recorder = null;
      this._chunks = [];
      this._blob = null;
      this._recordTimer = null;
      this._countdownTimer = null;
      this._captureBusy = false;
      this._existingPoster = null;
      this._page = "welcome";
      this._templates = [];
      this._activeTemplateId = "";
      this._activeChrome = _emptyChrome();
      this._tmplEditId = "";
      this._activeEventId = null;
      this._activeEventName = "";
      this._eventMedia = [];
      this._catalog = emptyCatalog();
      this._affValues = {};
    }
    static get styles() {
      return withLayout(
        super.styles,
        window.McPanel.css`
        .combo {
          position: relative;
        }
        .combo input {
          padding-right: 32px;
        }
        .combo-toggle {
          position: absolute;
          top: 0;
          right: 0;
          width: 32px;
          height: 100%;
          border: 0;
          background: transparent;
          color: var(--mc-text-secondary);
          font: inherit;
          cursor: pointer;
        }
        .combo-list {
          max-height: 50vh;
          overflow-y: auto;
          margin-top: 4px;
          border: 1px solid var(--mc-border-input);
          border-radius: var(--mc-radius-input);
          background: var(--mc-bg-secondary);
        }
        .combo-list .nav.kbd {
          outline: 1px solid var(--mc-accent);
          outline-offset: -1px;
        }
        textarea {
          min-height: 5.5rem;
          resize: vertical;
        }
        .preview {
          margin-top: 12px;
          aspect-ratio: 16 / 9;
          overflow: hidden;
          border: 1px solid var(--mc-border-input);
          border-radius: var(--mc-radius-input);
          background: #000;
        }
        .preview video {
          display: block;
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
        .preview video.hidden {
          display: none;
        }
        #rec-status {
          min-height: 1.3em;
          margin: 8px 0 0;
          font-size: 14px;
          color: var(--mc-accent);
        }
        .event-note.warn {
          color: var(--mc-color-warn);
        }
        .three {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 0 12px;
        }
        #tmpl-preview {
          --tmpl-accent: #5ec8ff;
          min-height: 280px;
          padding: 12px;
          text-align: center;
          border: 2px solid var(--tmpl-accent);
          border-radius: 4px;
          background: #0a0e12;
        }
        .tmpl-preview-headline {
          font-size: 1.35rem;
          font-weight: 700;
          letter-spacing: 0.12em;
          text-transform: uppercase;
          color: var(--tmpl-accent);
        }
        .tmpl-preview-sub {
          margin-top: 0.2rem;
          font-size: 0.75rem;
          letter-spacing: 0.16em;
          text-transform: uppercase;
        }
        .tmpl-preview-photo {
          width: 60%;
          margin: 0.75rem auto;
          aspect-ratio: 3 / 4;
          border: 1px solid color-mix(in srgb, var(--tmpl-accent) 45%, transparent);
          background: linear-gradient(160deg, #1a2430, #0d1218);
        }
        .tmpl-preview-amount-label,
        .tmpl-preview-list-label {
          display: block;
          margin-top: 0.5rem;
          font-size: 0.65rem;
          letter-spacing: 0.14em;
          text-transform: uppercase;
          color: var(--tmpl-accent);
        }
        .tmpl-preview-amount-val {
          font-weight: 600;
          color: #ffe15e;
        }
        .tmpl-preview-list-empty {
          margin-top: 0.25rem;
          font-size: 0.8rem;
          opacity: 0.7;
        }
      `
      );
    }
    set panel(p) {
      this._panel = p;
      this._serverUrl = this._resolveServerUrl();
    }
    disconnectedCallback() {
      super.disconnectedCallback();
      this._teardownCamera();
    }
    _resolveServerUrl() {
      return String(this._serverUrl || "").replace(/\/$/, "");
    }
    async _loadDirectoryUrl() {
      if (window.CoreConfigurator && this.hass) {
        this._serverUrl = await window.CoreConfigurator.getUrl(this.hass, "gbn");
      } else {
        this._serverUrl = "";
      }
    }
    async _boot() {
      await this._loadDirectoryUrl();
      await this._loadActiveEvent();
      await this._loadTemplates();
      await this._loadCatalog();
      await this._loadPlayers();
      await this._loadEventMedia();
      await this._refreshCameras();
    }
    async _loadCatalog() {
      try {
        const result = await this.hass.callWS({
          type: "game_master/get_affiliation_catalog"
        });
        this._catalog = {
          event_id: result?.event_id ?? null,
          categories: result?.categories ?? []
        };
      } catch (_) {
        this._catalog = emptyCatalog();
      }
      this._renderAffFields();
    }
    _renderAffFields() {
      const host = this.shadowRoot?.getElementById("aff-fields");
      if (!host) return;
      const cats = this._catalog.categories || [];
      if (!cats.length) {
        host.innerHTML = `<p class="hint">No affiliation categories for this event yet. Add them in Game Master.</p>`;
        return;
      }
      host.innerHTML = cats.map((cat) => {
        const val = (this._affValues[cat.id] || "").trim();
        const options = (cat.affiliations || []).map((c) => {
          const sel = findChoiceExact([c], val) ? " selected" : "";
          return `<option value="${this._escAttr(c.name)}"${sel}>${this._escHtml(c.name)}</option>`;
        }).join("");
        return `
          <label for="aff-${cat.id}">${this._escHtml(cat.name || "Affiliation")}</label>
          <select id="aff-${cat.id}" class="aff-select" data-cat="${cat.id}">
            <option value="">Unassigned</option>
            ${options}
          </select>`;
      }).join("");
      host.querySelectorAll(".aff-select").forEach((sel) => {
        sel.onchange = () => {
          this._affValues[sel.dataset.cat] = sel.value || "";
        };
      });
    }
    _escHtml(s) {
      return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }
    _escAttr(s) {
      return String(s || "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
    }
    async _syncAffiliationsFromValues() {
      const snaps = [];
      let neocorp = "";
      let faction = "";
      for (const cat of this._catalog.categories || []) {
        const raw = (this._affValues[cat.id] || "").trim();
        if (!raw) continue;
        const match = findChoiceExact(cat.affiliations || [], raw);
        if (!match) continue;
        const typed = match.name;
        snaps.push({ category_name: cat.name, affiliation_name: typed });
        if (isAllegianceCategory(cat.name)) {
          neocorp = neocorpSlugFromName(typed) || typed;
        } else if (isFactionCategory(cat.name)) {
          faction = typed;
        }
      }
      await this._loadCatalog();
      return { snaps, neocorp, faction };
    }
    _errText(err) {
      if (!err) return "unknown error";
      if (typeof err === "string") return err;
      return err.message || err.error || JSON.stringify(err);
    }
    _normNeocorp(v) {
      return neocorpSlugFromName(String(v || "")) || String(v || "").trim();
    }
    _playerRole(player) {
      return playerRole(player);
    }
    _getRole() {
      return this._selected ? this._playerRole(this._selected) : "neither";
    }
    /** Role value sent to GBN API (hunter|bounty only). */
    _apiRole() {
      return this._getRole() === "hunter" ? "hunter" : "bounty";
    }
    async _loadTemplates() {
      try {
        const { ok, body } = await this._api("/api/poster-templates");
        this._templates = ok && Array.isArray(body) ? body : [];
      } catch (_) {
        this._templates = [];
      }
      this._fillTemplateSelect();
    }
    _fillTemplateSelect() {
      const sel = this.shadowRoot?.getElementById("fld-template");
      if (!sel) return;
      const prev = this._activeTemplateId || sel.value;
      sel.innerHTML = `<option value="">Select a template</option>`;
      for (const t of this._templates) {
        const opt = document.createElement("option");
        opt.value = t.id;
        opt.textContent = t.builtin ? `${t.name} (built-in)` : t.name;
        sel.appendChild(opt);
      }
      if (prev && [...sel.options].some((o) => o.value === prev)) {
        sel.value = prev;
      }
    }
    _templateById(id) {
      return this._templates.find((t) => t.id === id) || null;
    }
    _readChromeFromForm() {
      const selId = this.shadowRoot?.getElementById("fld-template")?.value || "";
      return {
        ...this._activeChrome,
        template_id: selId || this._activeChrome.template_id || ""
      };
    }
    _applyChromeToForm(chrome) {
      if (!chrome) return;
      const tid = chrome.template_id != null ? chrome.template_id : this._activeTemplateId;
      this._activeChrome = _emptyChrome({
        template_id: tid || "",
        headline: chrome.headline ?? "",
        subtitle: chrome.subtitle ?? "",
        amount_label: chrome.amount_label ?? "",
        list_label: chrome.list_label ?? "",
        list_empty: chrome.list_empty ?? "",
        accent: chrome.accent || "blue"
      });
      this._activeTemplateId = tid || "";
      const sel = this.shadowRoot?.getElementById("fld-template");
      if (sel && tid != null) sel.value = tid;
      this._updateRoleUi();
    }
    _chromeFromTemplate(tmpl) {
      if (!tmpl) return _emptyChrome();
      return _emptyChrome({
        template_id: tmpl.id,
        headline: tmpl.headline || "",
        subtitle: tmpl.subtitle || "",
        amount_label: tmpl.amount_label || "",
        list_label: tmpl.list_label || "",
        list_empty: tmpl.list_empty || "",
        accent: tmpl.accent || "blue"
      });
    }
    _onTemplateSelected() {
      const id = this.shadowRoot.getElementById("fld-template")?.value || "";
      this._activeTemplateId = id;
      const tmpl = this._templateById(id);
      if (!tmpl) {
        this._activeChrome = _emptyChrome({ template_id: id });
        this._updateRoleUi();
        return;
      }
      this._applyChromeToForm(this._chromeFromTemplate(tmpl));
    }
    _autoSelectTemplateForPlayer() {
      const role = this._getRole();
      if (role === "hunter" || role === "bounty") {
        const tmpl = this._templateById(role);
        if (tmpl) {
          this._applyChromeToForm(this._chromeFromTemplate(tmpl));
        } else if (role === "hunter") {
          this._applyChromeToForm(
            _emptyChrome({
              template_id: "hunter",
              headline: "GUN FOR HIRE",
              amount_label: "RATE",
              list_label: "REASONS TO HIRE",
              list_empty: "Details pending"
            })
          );
        } else {
          this._applyChromeToForm(
            _emptyChrome({
              template_id: "bounty",
              headline: "WANTED",
              subtitle: "DEAD OR ALIVE",
              amount_label: "REWARD",
              list_label: "WANTED FOR",
              list_empty: "Charges pending"
            })
          );
        }
        return;
      }
      this._activeTemplateId = "";
      const sel = this.shadowRoot.getElementById("fld-template");
      if (sel) sel.value = "";
      this._applyChromeToForm(_emptyChrome());
      this._feedback("This player is neither Hunter nor Bounty. Pick a poster template", "warn");
    }
    _mergeTemplateIntoList(tmpl) {
      if (!tmpl || !tmpl.id) return;
      const rest = this._templates.filter((t) => t.id !== tmpl.id);
      this._templates = [...rest, tmpl].sort((a, b) => {
        if (a.builtin !== b.builtin) return a.builtin ? -1 : 1;
        return String(a.name || "").localeCompare(String(b.name || ""));
      });
      this._activeTemplateId = tmpl.id;
      this._fillTemplateSelect();
    }
    _readChromeFromPopup() {
      const root = this.shadowRoot;
      return {
        name: (root.getElementById("tmpl-name")?.value || "").trim(),
        headline: (root.getElementById("tmpl-headline")?.value || "").trim(),
        subtitle: (root.getElementById("tmpl-subtitle")?.value || "").trim(),
        amount_label: (root.getElementById("tmpl-amount-label")?.value || "").trim(),
        list_label: (root.getElementById("tmpl-list-label")?.value || "").trim(),
        list_empty: (root.getElementById("tmpl-list-empty")?.value || "").trim(),
        accent: root.getElementById("tmpl-accent")?.value || "blue"
      };
    }
    _fillPopupTemplateSelect() {
      const sel = this.shadowRoot?.getElementById("tmpl-edit-select");
      if (!sel) return;
      const prev = this._tmplEditId;
      sel.innerHTML = `<option value="">New template</option>`;
      for (const t of this._templates) {
        const opt = document.createElement("option");
        opt.value = t.id;
        opt.textContent = t.builtin ? `${t.name} (built-in)` : t.name;
        sel.appendChild(opt);
      }
      if (prev && [...sel.options].some((o) => o.value === prev)) {
        sel.value = prev;
      } else {
        sel.value = "";
      }
    }
    _loadTemplateIntoPopup(id) {
      const root = this.shadowRoot;
      this._tmplEditId = id || "";
      const tmpl = id ? this._templateById(id) : null;
      const set = (elId, val) => {
        const el = root.getElementById(elId);
        if (el) el.value = val ?? "";
      };
      if (tmpl) {
        set("tmpl-name", tmpl.name || "");
        set("tmpl-headline", tmpl.headline || "");
        set("tmpl-subtitle", tmpl.subtitle || "");
        set("tmpl-amount-label", tmpl.amount_label || "");
        set("tmpl-list-label", tmpl.list_label || "");
        set("tmpl-list-empty", tmpl.list_empty || "");
        set("tmpl-accent", tmpl.accent || "blue");
      } else {
        set("tmpl-name", "");
        set("tmpl-headline", "");
        set("tmpl-subtitle", "");
        set("tmpl-amount-label", "REWARD");
        set("tmpl-list-label", "WANTED FOR");
        set("tmpl-list-empty", "Charges pending");
        set("tmpl-accent", "blue");
      }
      const sel = root.getElementById("tmpl-edit-select");
      if (sel) sel.value = this._tmplEditId;
      this._syncPopupBuiltinUi();
      this._updateTemplatePreview();
    }
    _syncPopupBuiltinUi() {
      const root = this.shadowRoot;
      const tmpl = this._templateById(this._tmplEditId);
      const builtin = !!(tmpl && tmpl.builtin);
      const isNew = !this._tmplEditId;
      const btnSave = root.getElementById("btn-tmpl-save");
      const btnDup = root.getElementById("btn-tmpl-duplicate");
      const btnDel = root.getElementById("btn-tmpl-delete");
      const note = root.getElementById("tmpl-builtin-note");
      if (btnSave) {
        btnSave.disabled = builtin;
        btnSave.textContent = isNew ? "Create template" : "Save changes";
      }
      if (btnDup) btnDup.hidden = isNew;
      if (btnDel) {
        btnDel.hidden = isNew || builtin;
        btnDel.disabled = builtin;
      }
      if (note) {
        note.hidden = !builtin;
        note.textContent = builtin ? "Built-in templates cannot be changed or deleted. Duplicate this one to make your own version." : "";
      }
    }
    _updateTemplatePreview() {
      const root = this.shadowRoot;
      const preview = root?.getElementById("tmpl-preview");
      if (!preview) return;
      const chrome = this._readChromeFromPopup();
      const accent = ACCENT_HEX[chrome.accent] || ACCENT_HEX.blue;
      const headline = chrome.headline || "HEADLINE";
      const subtitle = chrome.subtitle || "";
      const amountLabel = chrome.amount_label || "REWARD";
      const listLabel = chrome.list_label || "WANTED FOR";
      const listEmpty = chrome.list_empty || "Charges pending";
      preview.style.setProperty("--tmpl-accent", accent);
      preview.innerHTML = `
      <div class="tmpl-preview-inner">
        <div class="tmpl-preview-headline">${this._esc(headline)}</div>
        ${subtitle ? `<div class="tmpl-preview-sub">${this._esc(subtitle)}</div>` : ""}
        <div class="tmpl-preview-photo"></div>
        <div class="tmpl-preview-amount">
          <span class="tmpl-preview-amount-label">${this._esc(amountLabel)}</span>
          <span class="tmpl-preview-amount-val">\u20A91,000,000</span>
        </div>
        <div class="tmpl-preview-list-label">${this._esc(listLabel)}</div>
        <div class="tmpl-preview-list-empty">${this._esc(listEmpty)}</div>
      </div>
    `;
    }
    _esc(s) {
      return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }
    _openTemplateManager() {
      const root = this.shadowRoot;
      this._fillPopupTemplateSelect();
      const startId = this._activeTemplateId || "";
      this._loadTemplateIntoPopup(startId);
      root.getElementById("template-dialog").hidden = false;
    }
    _closeTemplateManager() {
      const dlg = this.shadowRoot?.getElementById("template-dialog");
      if (dlg) dlg.hidden = true;
    }
    /**
     * POST chrome as a new custom template and select it in the dropdown.
     * @returns {Promise<object|null>} created template or null
     */
    async _createTemplateFromChrome(chrome, name) {
      const headline = (chrome?.headline || "").trim();
      if (!headline) {
        this._feedback("Headline required to save a template", "warn");
        return null;
      }
      const { ok, status, body } = await this._api("/api/poster-templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: (name || headline).trim().slice(0, 80) || "Custom poster",
          headline,
          subtitle: (chrome.subtitle || "").trim(),
          amount_label: (chrome.amount_label || "").trim() || "REWARD",
          list_label: (chrome.list_label || "").trim() || "WANTED FOR",
          list_empty: (chrome.list_empty || "").trim() || "Charges pending",
          accent: chrome.accent || "blue"
        })
      });
      if (!ok || !body || typeof body !== "object" || !body.id) {
        const hint = status === 404 ? " \u2014 GBN server is missing /api/poster-templates (deploy updated app/ to CT 101 and restart gbn)" : "";
        this._feedback(
          `Save template failed (${status}): ${JSON.stringify(body)}${hint}`,
          "err"
        );
        return null;
      }
      this._mergeTemplateIntoList(body);
      this._activeTemplateId = body.id;
      await this._loadTemplates();
      this._applyChromeToForm(this._chromeFromTemplate(body));
      return body;
    }
    async _updateTemplateFromChrome(templateId, chrome, name) {
      const headline = (chrome?.headline || "").trim();
      if (!headline) {
        this._feedback("Headline required to save a template", "warn");
        return null;
      }
      const { ok, status, body } = await this._api(
        `/api/poster-templates/${encodeURIComponent(templateId)}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: (name || headline).trim().slice(0, 80) || "Custom poster",
            headline,
            subtitle: (chrome.subtitle || "").trim(),
            amount_label: (chrome.amount_label || "").trim() || "REWARD",
            list_label: (chrome.list_label || "").trim() || "WANTED FOR",
            list_empty: (chrome.list_empty || "").trim() || "Charges pending",
            accent: chrome.accent || "blue"
          })
        }
      );
      if (!ok || !body || typeof body !== "object" || !body.id) {
        this._feedback(
          `Update template failed (${status}): ${JSON.stringify(body)}`,
          "err"
        );
        return null;
      }
      this._mergeTemplateIntoList(body);
      this._activeTemplateId = body.id;
      await this._loadTemplates();
      this._applyChromeToForm(this._chromeFromTemplate(body));
      return body;
    }
    async _saveTemplateFromPopup() {
      const chrome = this._readChromeFromPopup();
      if (!chrome.headline) {
        return this._feedback("Headline required to save a template", "warn");
      }
      const name = chrome.name || chrome.headline.slice(0, 40) || "Custom poster";
      const existing = this._templateById(this._tmplEditId);
      if (existing?.builtin) {
        return this._feedback("Built-in templates cannot be overwritten \u2014 use Duplicate", "warn");
      }
      try {
        let body;
        if (existing && !existing.builtin) {
          body = await this._updateTemplateFromChrome(existing.id, chrome, name);
        } else {
          body = await this._createTemplateFromChrome(chrome, name);
        }
        if (body) {
          this._feedback(`Template saved: ${body.name}`, "ok");
          this._fillPopupTemplateSelect();
          this._loadTemplateIntoPopup(body.id);
        }
      } catch (err) {
        this._feedback(`Save template failed: ${this._errText(err)}`, "err");
      }
    }
    async _duplicateTemplateFromPopup() {
      const chrome = this._readChromeFromPopup();
      if (!chrome.headline) {
        return this._feedback("Headline required to duplicate a template", "warn");
      }
      const baseName = chrome.name || chrome.headline.slice(0, 40) || "Custom poster";
      const name = `${baseName} copy`.slice(0, 80);
      try {
        const body = await this._createTemplateFromChrome(chrome, name);
        if (body) {
          this._feedback(`Template duplicated: ${body.name}`, "ok");
          this._fillPopupTemplateSelect();
          this._loadTemplateIntoPopup(body.id);
        }
      } catch (err) {
        this._feedback(`Duplicate failed: ${this._errText(err)}`, "err");
      }
    }
    async _deleteTemplateFromPopup() {
      const id = this._tmplEditId;
      const tmpl = this._templateById(id);
      if (!tmpl || tmpl.builtin) {
        return this._feedback("Built-in templates cannot be deleted", "warn");
      }
      if (!window.confirm(`Delete template \u201C${tmpl.name}\u201D? This cannot be undone.`)) {
        return;
      }
      try {
        const { ok, status, body } = await this._api(
          `/api/poster-templates/${encodeURIComponent(id)}`,
          { method: "DELETE" }
        );
        if (!ok) {
          return this._feedback(
            `Delete failed (${status}): ${JSON.stringify(body)}`,
            "err"
          );
        }
        this._templates = this._templates.filter((t) => t.id !== id);
        if (this._activeTemplateId === id) {
          this._activeTemplateId = "";
          this._applyChromeToForm(_emptyChrome());
        }
        this._fillTemplateSelect();
        this._fillPopupTemplateSelect();
        this._loadTemplateIntoPopup("");
        this._feedback(`Deleted template: ${tmpl.name}`, "ok");
      } catch (err) {
        this._feedback(`Delete failed: ${this._errText(err)}`, "err");
      }
    }
    _updateRoleUi() {
      const root = this.shadowRoot;
      const chrome = this._readChromeFromForm();
      const role = this._getRole();
      const listLabel = chrome.list_label || (role === "hunter" ? "REASONS TO HIRE" : "WANTED FOR");
      const amountLabel = chrome.amount_label || (role === "hunter" ? "RATE" : "REWARD");
      const lbl = root.getElementById("lbl-list-field");
      const lblAmount = root.getElementById("lbl-amount-field");
      const crimes = root.getElementById("fld-crimes");
      if (lbl) {
        lbl.textContent = `${listLabel} (one per line)`;
      }
      if (lblAmount) {
        lblAmount.textContent = `${amountLabel} (\u20A9)`;
      }
      if (crimes) {
        crimes.placeholder = role === "hunter" ? "What is your EIS?\nWhat do you want bounties to know about you?\nReviews from past clients." : "What are you wanted for?\nWhat are you known for?\nWhy are you dangerous?";
      }
      const hint = root.getElementById("template-hint");
      if (hint) {
        hint.textContent = role === "neither" ? "Pick the look for this poster." : `Chosen for you because this player is a ${role === "hunter" ? "Hunter" : "Bounty"}.`;
      }
    }
    _posterUrlForPlayer(playerId) {
      const base = this._resolveServerUrl();
      if (!base) return "";
      return `${base}/poster/player/${encodeURIComponent(playerId)}`;
    }
    /** Operator-facing poster link: Core Configurator URL wins over server body. */
    async _livePosterUrl(playerId, fallbackUrl = "") {
      await this._loadDirectoryUrl();
      return this._posterUrlForPlayer(playerId) || fallbackUrl || "";
    }
    async _loadPlayers() {
      if (!this.hass) return;
      try {
        const result = await this.hass.connection.sendMessagePromise({
          type: "registration/get_roster"
        });
        this._players = result.players || [];
        this._renderPlayerList();
        this._feedback(`Loaded ${this._players.length} player(s)`, "ok");
      } catch (err) {
        this._players = [];
        this._renderPlayerList();
        this._feedback(
          `Could not load the roster: ${this._errText(err)}`,
          "warn"
        );
      }
    }
    _playerMatches() {
      const q = this._playerQuery.trim().toLowerCase();
      return this._players.filter(
        (p) => !q || String(p.name || "").toLowerCase().includes(q)
      );
    }
    _renderPlayerList() {
      const root = this.shadowRoot;
      const list = root.getElementById("player-list");
      if (!list) return;
      const input = root.getElementById("player-search");
      const shown = this._playerMatches();
      root.getElementById("player-count").textContent = this._playerQuery.trim() ? `${shown.length} of ${this._players.length}` : String(this._players.length);
      const current = this._page === "player" ? String(this._selected?.id ?? "") : "";
      if (root.activeElement !== input) {
        input.value = current ? this._selected.name || current : "";
      }
      list.innerHTML = shown.length ? shown.map(
        (p, i) => navHtml(`player:${p.id}`, p.name || String(p.id), String(p.id) === current, {
          note: p.neocorp || p.allegiance || ""
        }).replace('class="nav ', `role="option" class="nav ${i === this._playerActive ? "kbd " : ""}`)
      ).join("") : `<p class="hint">${this._players.length ? "No match" : "No players yet. Add them in Registration."}</p>`;
      list.querySelector(".kbd")?.scrollIntoView({ block: "nearest" });
      root.getElementById("nav-pages").innerHTML = navHtml(
        "media",
        "Event media",
        this._page === "media"
      );
    }
    /** Players picker: drop it down to pick, or type to narrow it. */
    _setPlayerListOpen(open) {
      const root = this.shadowRoot;
      root.getElementById("player-list").hidden = !open;
      root.getElementById("player-search").setAttribute("aria-expanded", String(open));
      if (!open) {
        this._playerQuery = "";
        this._playerActive = -1;
      }
      this._renderPlayerList();
    }
    _wirePlayerPicker() {
      const root = this.shadowRoot;
      const input = root.getElementById("player-search");
      const list = root.getElementById("player-list");
      input.onfocus = () => {
        input.select();
        this._setPlayerListOpen(true);
      };
      input.oninput = () => {
        this._playerQuery = input.value;
        this._playerActive = this._playerQuery.trim() ? 0 : -1;
        list.hidden = false;
        input.setAttribute("aria-expanded", "true");
        this._renderPlayerList();
      };
      input.onkeydown = (ev) => {
        const shown = this._playerMatches();
        if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
          ev.preventDefault();
          list.hidden = false;
          const step = ev.key === "ArrowDown" ? 1 : -1;
          this._playerActive = Math.max(0, Math.min(shown.length - 1, this._playerActive + step));
          this._renderPlayerList();
        } else if (ev.key === "Enter") {
          ev.preventDefault();
          const pick = shown[this._playerActive >= 0 ? this._playerActive : 0];
          if (pick && (this._playerActive >= 0 || shown.length === 1)) this._pickPlayer(String(pick.id));
        } else if (ev.key === "Escape") {
          this._setPlayerListOpen(false);
          input.blur();
        }
      };
      list.onmousedown = (ev) => ev.preventDefault();
      const toggle = root.getElementById("player-toggle");
      toggle.onmousedown = (ev) => ev.preventDefault();
      toggle.onclick = () => {
        if (!list.hidden) return this._setPlayerListOpen(false);
        input.focus();
        this._setPlayerListOpen(true);
      };
      root.getElementById("player-combo").addEventListener("focusout", (ev) => {
        if (!ev.currentTarget.contains(ev.relatedTarget)) this._setPlayerListOpen(false);
      });
    }
    _pickPlayer(id) {
      this.shadowRoot.getElementById("player-search").blur();
      this._setPlayerListOpen(false);
      this._selectPlayerById(id);
    }
    _showPage(page) {
      this._page = page;
      for (const p of ["welcome", "player", "media"]) {
        this.shadowRoot.getElementById(`page-${p}`).hidden = p !== page;
      }
      this._renderPlayerList();
    }
    /** Drop the last player's text and clip so neither lands on this poster. */
    _resetPosterForm() {
      const root = this.shadowRoot;
      this._clearCaptureTimers();
      this._captureBusy = false;
      const recorder = this._recorder;
      this._recorder = null;
      if (recorder && recorder.state !== "inactive") {
        try {
          recorder.stop();
        } catch (_) {
        }
      }
      this._clearClip();
      this._existingPoster = null;
      for (const id of ["fld-crimes", "fld-height", "fld-weight", "fld-age", "fld-flavor"]) {
        root.getElementById(id).value = "";
      }
      root.getElementById("fld-bounty").value = "1000000";
      root.getElementById("success-box").hidden = true;
      this._setRecStatus(this._stream ? "Ready" : "");
      this._syncSubmitButton();
    }
    /** Forget the local clip and show the camera view again. */
    _clearClip() {
      const root = this.shadowRoot;
      const review = root.getElementById("review-video");
      if (review.src && review.src.startsWith("blob:")) URL.revokeObjectURL(review.src);
      review.removeAttribute("src");
      review.load();
      review.classList.add("hidden");
      root.getElementById("live-video").classList.remove("hidden");
      root.getElementById("fld-upload").value = "";
      this._blob = null;
      this._chunks = [];
    }
    async _selectPlayerById(id) {
      const player = this._players.find((p) => String(p.id) === id) || null;
      if (!player) return;
      const root = this.shadowRoot;
      this._selected = player;
      this._showPage("player");
      this._resetPosterForm();
      const role = this._getRole();
      root.getElementById("player-title").textContent = player.name || id;
      root.getElementById("player-role").textContent = role === "hunter" ? "Hunter" : role === "bounty" ? "Bounty" : "";
      root.getElementById("fld-name").value = player.name || "";
      const vals = {};
      for (const cat of this._catalog.categories || []) {
        let assigned = playerAssignmentForCategory(player.affiliations, cat);
        if (!assigned && isAllegianceCategory(cat.name)) {
          assigned = player.neocorp || player.allegiance || "";
        }
        if (!assigned && isFactionCategory(cat.name)) {
          assigned = player.faction || "";
        }
        vals[cat.id] = assigned;
      }
      this._affValues = vals;
      this._renderAffFields();
      this._autoSelectTemplateForPlayer();
      await this._loadExistingPoster(String(player.id));
    }
    _isSelected(playerId) {
      return String(this._selected?.id ?? "") === playerId;
    }
    async _loadExistingPoster(playerId) {
      this._existingPoster = null;
      const root = this.shadowRoot;
      try {
        const evQ = this._activeEventId ? `?event_id=${encodeURIComponent(this._activeEventId)}` : "";
        const { ok, status, body } = await this._api(
          `/api/posters/by-player/${encodeURIComponent(playerId)}${evQ}`
        );
        if (!this._isSelected(playerId)) return;
        if (status === 404 || !ok) {
          this._existingPoster = null;
          root.getElementById("success-box").hidden = true;
          this._syncSubmitButton();
          return;
        }
        this._existingPoster = body;
        root.getElementById("fld-bounty").value = body.bounty_amount ?? "";
        root.getElementById("fld-crimes").value = (body.crimes || []).join("\n");
        root.getElementById("fld-height").value = body.stats?.height || "";
        root.getElementById("fld-weight").value = body.stats?.weight || "";
        root.getElementById("fld-age").value = body.stats?.age || "";
        root.getElementById("fld-flavor").value = body.flavor_text || "";
        if (body.template_id || body.headline) {
          this._applyChromeToForm({
            template_id: body.template_id || "",
            headline: body.headline || "",
            subtitle: body.subtitle || "",
            amount_label: body.amount_label || "",
            list_label: body.list_label || "",
            list_empty: body.list_empty || "",
            accent: body.accent || "blue"
          });
        }
        if (this._selected) {
          root.getElementById("fld-name").value = this._selected.name || body.name || "";
          const vals = { ...this._affValues };
          for (const cat of this._catalog.categories || []) {
            let assigned = playerAssignmentForCategory(
              this._selected.affiliations,
              cat
            );
            if (!assigned && Array.isArray(body.affiliations)) {
              const snap = body.affiliations.find(
                (a) => String(a.category_name || "").toLowerCase() === String(cat.name || "").toLowerCase()
              );
              assigned = snap?.affiliation_name || "";
            }
            if (!assigned && isAllegianceCategory(cat.name)) {
              assigned = this._selected.neocorp || body.neocorp || this._selected.allegiance || "";
            }
            if (!assigned && isFactionCategory(cat.name)) {
              assigned = this._selected.faction || body.faction || "";
            }
            vals[cat.id] = assigned;
          }
          this._affValues = vals;
          this._renderAffFields();
        }
        const link = root.getElementById("poster-link");
        const url = await this._livePosterUrl(playerId, body.poster_url);
        if (!this._isSelected(playerId)) return;
        link.href = url;
        link.textContent = url;
        root.getElementById("success-box").hidden = false;
        if (body.video_url || body.has_video) {
          const review = root.getElementById("review-video");
          const live = root.getElementById("live-video");
          if (body.video_url) review.src = body.video_url;
          review.classList.remove("hidden");
          live.classList.add("hidden");
          this._blob = null;
          this._setRecStatus(
            "Saved clip. Record or upload a new one to replace it."
          );
        }
        this._syncSubmitButton();
        this._feedback("Loaded existing poster for this player", "ok");
      } catch (err) {
        this._feedback(`Poster lookup failed: ${this._errText(err)}`, "warn");
      }
    }
    _canKeepExistingVideo() {
      return !!(this._existingPoster && (this._existingPoster.has_video || this._existingPoster.video_url));
    }
    _syncSubmitButton() {
      const btn = this.shadowRoot?.getElementById("btn-submit");
      if (!btn) return;
      const updating = this._canKeepExistingVideo() || !!this._existingPoster;
      btn.textContent = updating ? "Update poster" : "Create poster";
      this.shadowRoot.getElementById("submit-hint").textContent = this._blob ? "Uses the new clip." : this._canKeepExistingVideo() ? "Keeps the saved clip unless you record or upload a new one." : "Needs a clip first.";
    }
    _token() {
      return this.hass?.auth?.data?.access_token || "";
    }
    async _api(path, options = {}) {
      const headers = Object.assign({}, options.headers || {});
      if (this._token()) headers.Authorization = `Bearer ${this._token()}`;
      const resp = await fetch(`/api/gbn/proxy${path}`, {
        ...options,
        headers,
        credentials: "same-origin",
        cache: "no-store"
      });
      const text = await resp.text();
      let body = null;
      try {
        body = text ? JSON.parse(text) : null;
      } catch (_) {
        body = text;
      }
      return { ok: resp.ok, status: resp.status, body };
    }
    async _generateFlavor() {
      const root = this.shadowRoot;
      const name = root.getElementById("fld-name").value.trim();
      const { neocorp } = await this._syncAffiliationsFromValues();
      const role = this._apiRole();
      if (!name) return this._feedback("Enter a name first", "warn");
      try {
        const { ok, status, body } = await this._api("/api/flavor/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, neocorp: neocorp || "freelancer", role })
        });
        if (!ok) {
          return this._feedback(`Generate failed (${status}): ${JSON.stringify(body)}`, "err");
        }
        root.getElementById("fld-bounty").value = body.bounty_amount ?? "";
        root.getElementById("fld-crimes").value = (body.crimes || []).join("\n");
        root.getElementById("fld-height").value = body.stats?.height || "";
        root.getElementById("fld-weight").value = body.stats?.weight || "";
        root.getElementById("fld-age").value = body.stats?.age || "";
        root.getElementById("fld-flavor").value = body.flavor_text || "";
        this._feedback(`Flavor generated (${body.source || "templates"})`, "ok");
      } catch (err) {
        this._feedback(`Generate failed: ${this._errText(err)}`, "err");
      }
    }
    async _loadActiveEvent() {
      if (this.hass) {
        try {
          const result = await this.hass.connection.sendMessagePromise({
            type: "registration/get_active_event"
          });
          const eid = result?.active_event_id || null;
          if (eid) {
            this._activeEventId = eid;
            this._activeEventName = result?.event?.name || "";
            this._paintActiveEvent();
            return;
          }
        } catch (_) {
        }
      }
      try {
        const { ok, body } = await this._api("/api/events/active");
        if (ok && body?.active_event_id) {
          this._activeEventId = body.active_event_id || null;
          this._activeEventName = body.event_name || "";
        } else {
          this._activeEventId = null;
          this._activeEventName = "";
        }
      } catch (_) {
        this._activeEventId = null;
        this._activeEventName = "";
      }
      this._paintActiveEvent();
    }
    _paintActiveEvent() {
      const el = this.shadowRoot?.getElementById("active-event-chip");
      if (!el) return;
      el.textContent = this._activeEventId ? this._activeEventName || this._activeEventId : "None. Set one in Game Master before creating posters.";
      el.className = `event-note ${this._activeEventId ? "" : "warn"}`;
    }
    _formatBytes(n) {
      const bytes = Number(n) || 0;
      if (bytes < 1024) return `${bytes} B`;
      if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
      if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
      return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    }
    async _loadEventMedia() {
      const params = new URLSearchParams();
      if (this._activeEventId) {
        params.set("ensure_event_id", this._activeEventId);
      }
      if (this._activeEventName) {
        params.set("ensure_event_name", this._activeEventName);
      }
      const q = params.toString() ? `?${params.toString()}` : "";
      try {
        const { ok, body, status } = await this._api(`/api/events/media${q}`);
        if (ok && Array.isArray(body)) {
          this._eventMedia = body;
        } else {
          this._eventMedia = [];
          this._feedback(
            `Event media refresh failed (${status || "error"})`,
            "warn"
          );
        }
      } catch (err) {
        this._eventMedia = [];
        this._feedback(
          `Event media refresh failed: ${this._errText(err)}`,
          "warn"
        );
      }
      this._paintEventMedia();
    }
    _paintEventMedia() {
      const body = this.shadowRoot?.getElementById("event-media-body");
      if (!body) return;
      if (!this._eventMedia.length) {
        const hint = this._activeEventId ? "Nothing stored yet. Create a poster to start." : "Nothing stored yet. Set an active event in Game Master first.";
        body.innerHTML = `<tr><td colspan="4"><span class="hint">${hint}</span></td></tr>`;
        return;
      }
      body.innerHTML = "";
      for (const row of this._eventMedia) {
        const tr = document.createElement("tr");
        const name = row.event_name || (row.is_active && this._activeEventName ? this._activeEventName : "") || "";
        const title = name || row.event_id;
        const idLine = name && name !== row.event_id ? `<div class="nav-note">${this._esc(row.event_id)}</div>` : "";
        tr.innerHTML = `
        <td>${this._esc(title)}${row.is_active ? ` <span class="badge">Active</span>` : ""}${idLine}</td>
        <td>${row.clip_count}</td>
        <td>${this._formatBytes(row.bytes_total)}</td>
        <td><div class="inline"></div></td>
      `;
        const actions = tr.querySelector(".inline");
        const btnExport = document.createElement("button");
        btnExport.type = "button";
        btnExport.className = "btn-ghost";
        btnExport.textContent = "Export clips";
        btnExport.onclick = () => this._exportEventClips(row.event_id);
        const btnDel = document.createElement("button");
        btnDel.type = "button";
        btnDel.className = "btn-danger";
        btnDel.textContent = "Delete";
        btnDel.onclick = () => this._deleteEventMedia(row.event_id);
        actions.appendChild(btnExport);
        actions.appendChild(btnDel);
        body.appendChild(tr);
      }
    }
    async _exportEventClips(eventId) {
      if (!eventId) return;
      try {
        this._feedback(`Exporting clips for ${eventId}\u2026`, "ok");
        const headers = {};
        if (this._token()) headers.Authorization = `Bearer ${this._token()}`;
        const resp = await fetch(
          `/api/gbn/proxy/api/events/${encodeURIComponent(eventId)}/clips/export`,
          { headers, credentials: "same-origin", cache: "no-store" }
        );
        if (!resp.ok) {
          const text = await resp.text();
          return this._feedback(`Export failed (${resp.status}): ${text}`, "err");
        }
        const blob = await resp.blob();
        const cd = resp.headers.get("Content-Disposition") || "";
        const match = /filename="?([^";]+)"?/i.exec(cd);
        const filename = match?.[1] || `gbn-clips-${eventId}.zip`;
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);
        this._feedback(`Downloaded ${filename}`, "ok");
      } catch (err) {
        this._feedback(`Export failed: ${this._errText(err)}`, "err");
      }
    }
    async _deleteEventMedia(eventId) {
      if (!eventId) return;
      const ok = window.confirm(
        `Delete all clips and posters for event \u201C${eventId}\u201D? This cannot be undone.`
      );
      if (!ok) return;
      try {
        const { ok: success, status, body } = await this._api(
          `/api/events/${encodeURIComponent(eventId)}/media`,
          { method: "DELETE" }
        );
        if (!success) {
          return this._feedback(
            `Delete failed (${status}): ${JSON.stringify(body)}`,
            "err"
          );
        }
        this._feedback(`Deleted media for ${eventId}`, "ok");
        await this._loadEventMedia();
      } catch (err) {
        this._feedback(`Delete failed: ${this._errText(err)}`, "err");
      }
    }
    _setRecStatus(text) {
      const el = this.shadowRoot.getElementById("rec-status");
      if (el) el.textContent = text || "";
    }
    _clearCaptureTimers() {
      if (this._recordTimer) {
        clearTimeout(this._recordTimer);
        this._recordTimer = null;
      }
      if (this._countdownTimer) {
        clearInterval(this._countdownTimer);
        this._countdownTimer = null;
      }
    }
    _teardownCamera() {
      this._clearCaptureTimers();
      this._captureBusy = false;
      if (this._recorder && this._recorder.state !== "inactive") {
        try {
          this._recorder.stop();
        } catch (_) {
        }
      }
      this._recorder = null;
      if (this._stream) {
        this._stream.getTracks().forEach((t) => t.stop());
        this._stream = null;
      }
      const live = this.shadowRoot?.getElementById("live-video");
      if (live) live.srcObject = null;
    }
    _mediaDevices() {
      return navigator.mediaDevices || window.navigator?.mediaDevices || window.top?.navigator?.mediaDevices || null;
    }
    _cameraBlockedReason() {
      const origin = window.location.origin || "(unknown)";
      const md = this._mediaDevices();
      if (!md?.getUserMedia) {
        return `Camera API unavailable at ${origin}. Browsers hide getUserMedia on plain HTTP. Zen/Firefox: about:config \u2192 set media.devices.insecure.enabled and media.getusermedia.insecure.enabled to true, then restart the browser. Chrome/Edge: chrome://flags/#unsafely-treat-insecure-origin-as-secure \u2192 add ${origin} \u2192 Relaunch. HTTPS is required for \u201CRemember\u201D to stick.`;
      }
      return null;
    }
    _cameraHttpHint() {
      if (window.isSecureContext) return null;
      return "HTTP session: camera can work after Allow, but browsers will not Remember permission until HA is on HTTPS.";
    }
    async _refreshCameras() {
      const sel = this.shadowRoot.getElementById("camera-select");
      const blocked = this._cameraBlockedReason();
      if (blocked) {
        this._feedback(blocked, "err");
        return;
      }
      const md = this._mediaDevices();
      if (!sel || !md?.enumerateDevices) {
        this._feedback("Camera API unavailable in this browser", "err");
        return;
      }
      try {
        const devices = await md.enumerateDevices();
        const cams = devices.filter((d) => d.kind === "videoinput");
        const prev = sel.value;
        sel.innerHTML = "";
        if (!cams.length) {
          sel.innerHTML = `<option value="">No cameras found</option>`;
          return;
        }
        cams.forEach((d, i) => {
          const opt = document.createElement("option");
          opt.value = d.deviceId;
          opt.textContent = d.label || `Camera ${i + 1}`;
          sel.appendChild(opt);
        });
        if (prev) sel.value = prev;
      } catch (err) {
        this._feedback(`Camera list failed: ${this._errText(err)}`, "err");
      }
    }
    async _startCamera() {
      const blocked = this._cameraBlockedReason();
      if (blocked) {
        this._feedback(blocked, "err");
        return;
      }
      const md = this._mediaDevices();
      this._teardownCamera();
      const deviceId = this.shadowRoot.getElementById("camera-select").value;
      const constraints = {
        audio: false,
        video: deviceId ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } } : { width: { ideal: 1280 }, height: { ideal: 720 } }
      };
      try {
        this._stream = await md.getUserMedia(constraints);
        const live = this.shadowRoot.getElementById("live-video");
        const review = this.shadowRoot.getElementById("review-video");
        live.srcObject = this._stream;
        live.classList.remove("hidden");
        review.classList.add("hidden");
        this._blob = null;
        const hint = this._cameraHttpHint();
        this._feedback(hint ? `Camera live. ${hint}` : "Camera live", "ok");
        this._setRecStatus("Ready");
        await this._refreshCameras();
      } catch (err) {
        const hint = this._cameraHttpHint();
        this._feedback(
          `Camera failed: ${this._errText(err)}${hint ? ` \u2014 ${hint}` : ""}`,
          "err"
        );
      }
    }
    _pickMime() {
      const candidates = [
        "video/webm;codecs=vp9",
        "video/webm;codecs=vp8",
        "video/webm"
      ];
      for (const m of candidates) {
        if (window.MediaRecorder && MediaRecorder.isTypeSupported(m)) return m;
      }
      return "";
    }
    async _recordClip() {
      if (this._captureBusy) {
        return this._feedback("Already recording", "warn");
      }
      if (!this._stream) {
        await this._startCamera();
        if (!this._stream) return;
      }
      this._clearCaptureTimers();
      if (this._recorder && this._recorder.state !== "inactive") {
        try {
          this._recorder.stop();
        } catch (_) {
        }
      }
      let secs = Number(this.shadowRoot.getElementById("fld-seconds").value) || 4;
      secs = Math.min(5, Math.max(3, secs));
      this._chunks = [];
      this._blob = null;
      this._captureBusy = true;
      const mime = this._pickMime();
      let recorder;
      try {
        recorder = mime ? new MediaRecorder(this._stream, { mimeType: mime }) : new MediaRecorder(this._stream);
      } catch (err) {
        this._captureBusy = false;
        return this._feedback(`MediaRecorder failed: ${this._errText(err)}`, "err");
      }
      this._recorder = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size) this._chunks.push(ev.data);
      };
      recorder.onstop = () => {
        this._clearCaptureTimers();
        this._captureBusy = false;
        if (this._recorder !== recorder) return;
        this._blob = new Blob(this._chunks, {
          type: recorder.mimeType || "video/webm"
        });
        const review = this.shadowRoot.getElementById("review-video");
        const live = this.shadowRoot.getElementById("live-video");
        if (review.src && review.src.startsWith("blob:")) URL.revokeObjectURL(review.src);
        review.src = URL.createObjectURL(this._blob);
        review.classList.remove("hidden");
        live.classList.add("hidden");
        review.play?.().catch(() => {
        });
        this._setRecStatus(`Captured ${(this._blob.size / 1024).toFixed(0)} KB`);
        this._syncSubmitButton();
        this._feedback("Clip ready. Review it, then create the poster", "ok");
      };
      let left = 3;
      let started = false;
      this._setRecStatus(`Recording in ${left}\u2026`);
      const countdown = setInterval(() => {
        if (this._countdownTimer !== countdown) {
          clearInterval(countdown);
          return;
        }
        left -= 1;
        if (left > 0) {
          this._setRecStatus(`Recording in ${left}\u2026`);
          return;
        }
        clearInterval(countdown);
        if (this._countdownTimer === countdown) this._countdownTimer = null;
        if (started || this._recorder !== recorder) return;
        started = true;
        try {
          recorder.start(200);
        } catch (err) {
          this._captureBusy = false;
          this._feedback(`Record failed: ${this._errText(err)}`, "err");
          return;
        }
        this._setRecStatus(`Recording ${secs}s\u2026`);
        const stopTimer = setTimeout(() => {
          if (this._recordTimer === stopTimer) this._recordTimer = null;
          if (this._recorder === recorder && recorder.state === "recording") {
            try {
              recorder.stop();
            } catch (_) {
            }
          }
        }, secs * 1e3);
        this._recordTimer = stopTimer;
      }, 1e3);
      this._countdownTimer = countdown;
    }
    _retake() {
      this._clearCaptureTimers();
      this._captureBusy = false;
      this._clearClip();
      this._syncSubmitButton();
      this._startCamera();
    }
    _onUpload(ev) {
      const file = ev.target.files && ev.target.files[0];
      if (!file) return;
      this._blob = file;
      const review = this.shadowRoot.getElementById("review-video");
      const live = this.shadowRoot.getElementById("live-video");
      if (review.src && review.src.startsWith("blob:")) URL.revokeObjectURL(review.src);
      review.src = URL.createObjectURL(file);
      review.classList.remove("hidden");
      live.classList.add("hidden");
      this._setRecStatus(`Upload ready: ${file.name} (${(file.size / 1024).toFixed(0)} KB)`);
      this._syncSubmitButton();
      this._feedback("Video ready. Create or update the poster to save it", "ok");
    }
    async _submit() {
      const root = this.shadowRoot;
      const name = root.getElementById("fld-name").value.trim();
      if (!name) return this._feedback("Name required", "warn");
      const keepVideo = !this._blob && this._canKeepExistingVideo();
      if (!this._blob && !keepVideo) {
        return this._feedback("Record or upload a clip first", "warn");
      }
      const crimes = root.getElementById("fld-crimes").value.split(/\n/).map((s) => s.trim()).filter(Boolean);
      const stats = {
        height: root.getElementById("fld-height").value.trim() || `5'10"`,
        weight: root.getElementById("fld-weight").value.trim() || "165 LBS",
        age: root.getElementById("fld-age").value.trim() || "29"
      };
      const bounty = Number(root.getElementById("fld-bounty").value) || 1e6;
      const flavor = root.getElementById("fld-flavor").value.trim();
      const playerId = this._selected?.id != null ? String(this._selected.id) : "";
      if (!playerId) return this._feedback("Select a player from the roster first", "warn");
      if (!this._activeEventId) {
        await this._loadActiveEvent();
        if (!this._activeEventId) {
          return this._feedback(
            "No active event. Set one in Game Master before creating a poster",
            "warn"
          );
        }
      }
      const role = this._apiRole();
      const chrome = this._readChromeFromForm();
      const selectedTmpl = this._templateById(chrome.template_id);
      if (this._getRole() === "neither") {
        if (!chrome.template_id || !selectedTmpl) {
          return this._feedback(
            "Select a poster template first",
            "warn"
          );
        }
      } else if (!chrome.template_id && !chrome.headline) {
        return this._feedback("Select a poster template first", "warn");
      }
      const { snaps, neocorp, faction } = await this._syncAffiliationsFromValues();
      const form = new FormData();
      form.append("name", name);
      form.append("neocorp", neocorp);
      form.append("faction", faction);
      form.append("affiliations", JSON.stringify(snaps));
      form.append("role", role);
      form.append("player_id", playerId);
      form.append("bounty_amount", String(bounty));
      form.append("crimes", JSON.stringify(crimes));
      form.append("stats", JSON.stringify(stats));
      form.append("flavor_text", flavor);
      form.append("template_id", chrome.template_id);
      form.append("headline", chrome.headline);
      form.append("subtitle", chrome.subtitle);
      form.append("amount_label", chrome.amount_label);
      form.append("list_label", chrome.list_label);
      form.append("list_empty", chrome.list_empty);
      form.append("accent", chrome.accent || "blue");
      form.append("event_id", this._activeEventId || "");
      if (this._blob) {
        const safe = name.replace(/\s+/g, "_").toLowerCase();
        const filename = this._blob instanceof File && this._blob.name ? this._blob.name : `${safe}.webm`;
        form.append("video", this._blob, filename);
      }
      try {
        this._feedback(keepVideo ? "Updating poster text\u2026" : "Uploading poster\u2026", "ok");
        const headers = {};
        if (this._token()) headers.Authorization = `Bearer ${this._token()}`;
        const resp = await fetch(`/api/gbn/proxy/api/posters`, {
          method: "POST",
          headers,
          body: form,
          credentials: "same-origin",
          cache: "no-store"
        });
        const body = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          return this._feedback(`Upload failed (${resp.status}): ${JSON.stringify(body)}`, "err");
        }
        if (!this._isSelected(playerId)) {
          this._feedback(`Poster saved for ${name}`, "ok");
          return void await this._loadEventMedia();
        }
        this._existingPoster = body;
        this._blob = null;
        this._syncSubmitButton();
        if (body.video_url) {
          const review = root.getElementById("review-video");
          const live = root.getElementById("live-video");
          review.src = body.video_url;
          review.classList.remove("hidden");
          live.classList.add("hidden");
          this._setRecStatus(
            "Saved clip. Record or upload a new one to replace it."
          );
        }
        const link = root.getElementById("poster-link");
        const url = await this._livePosterUrl(playerId, body.poster_url);
        link.href = url;
        link.textContent = url;
        root.getElementById("success-box").hidden = false;
        this._feedback(
          keepVideo ? `Poster text updated for ${name}` : `Poster saved for ${name}`,
          "ok"
        );
        await this._loadEventMedia();
      } catch (err) {
        this._feedback(`Upload failed: ${this._errText(err)}`, "err");
      }
    }
    async _saveServerUrl() {
      const inp = this.shadowRoot.getElementById("server-url-input");
      const url = (inp?.value || "").trim().replace(/\/$/, "");
      if (!url) return;
      try {
        if (window.CoreConfigurator) {
          await window.CoreConfigurator.setService(this.hass, "gbn", { url });
        } else {
          await this.hass.connection.sendMessagePromise({
            type: "core_configurator/set_service",
            key: "gbn",
            url
          });
        }
        this._serverUrl = url;
        this.shadowRoot.getElementById("server-url-dialog").hidden = true;
        this._feedback(`GBN server saved in Core Configurator: ${url}`, "ok");
      } catch (err) {
        this._feedback(`Save failed: ${this._errText(err)}`, "err");
      }
    }
    _render() {
      this.shadowRoot.innerHTML = `
      <div class="wrap">
        <header class="page-header">
          <h1>Galactic Bounty Network</h1>
          <div class="header-actions">
            <span id="feedback" class="feedback"></span>
            <button type="button" class="btn btn-secondary" id="btn-reload">Refresh</button>
          </div>
        </header>
        <div class="layout">
          <nav class="card side" id="side" aria-label="Players">
            <div class="side-title"><span>Active event</span></div>
            <p class="hint"><span id="active-event-chip" class="event-note">Loading\u2026</span></p>
            <div id="nav-pages"></div>
            <button type="button" class="nav" id="btn-manage-templates">Poster templates</button>
            <button type="button" class="nav" id="btn-server">Server address</button>
            <div class="side-title"><span>Players</span><span id="player-count"></span></div>
            <div class="combo" id="player-combo">
              <input id="player-search" type="text" role="combobox" autocomplete="off" aria-autocomplete="list" aria-controls="player-list" aria-expanded="false" placeholder="Pick or type a player" aria-label="Player" />
              <button type="button" class="combo-toggle" id="player-toggle" tabindex="-1" aria-label="Show all players">\u25BE</button>
              <div id="player-list" class="combo-list" role="listbox" hidden><p class="hint">Loading\u2026</p></div>
            </div>
          </nav>

          <main class="main">
            <div class="page" id="page-welcome">
              <div class="title"><h2>Make a poster</h2></div>
              <section class="card">
                <div class="card-header">How it works</div>
                <ol style="margin:10px 0 0;padding-left:20px;line-height:1.8;font-size:14px">
                  <li>Select a player on the left.</li>
                  <li>Record a short clip, or upload a video.</li>
                  <li>Generate or write the poster text.</li>
                  <li>Create the poster.</li>
                </ol>
              </section>
            </div>

            <div class="page" id="page-player" hidden>
              <div class="title">
                <h2 id="player-title"></h2>
                <span class="nav-note" id="player-role"></span>
              </div>
              <section class="card" id="success-box" hidden>
                <div class="card-header">Poster is live</div>
                <div class="card-body"><a id="poster-link" href="#" target="_blank" rel="noopener"></a></div>
              </section>
              <div class="cols">
                <section class="card">
                  <div class="card-header">1. Clip</div>
                  <div class="card-body">
                    <div class="preview">
                      <video id="live-video" autoplay muted playsinline></video>
                      <video id="review-video" class="hidden" controls playsinline></video>
                    </div>
                    <p id="rec-status" role="status"></p>
                    <div class="actions">
                      <button type="button" class="btn-ghost" id="btn-cam-start">Start camera</button>
                      <button type="button" class="btn-primary" id="btn-record">Record</button>
                      <button type="button" class="btn-ghost" id="btn-retake">Retake</button>
                    </div>
                    <div class="form">
                      <div>
                        <label for="camera-select">Camera</label>
                        <div class="inline">
                          <select id="camera-select"></select>
                          <button type="button" class="btn-ghost" id="btn-cam-refresh" title="Look for cameras again">Rescan</button>
                        </div>
                      </div>
                      <div>
                        <label for="fld-seconds">Length (3\u20135 seconds)</label>
                        <input id="fld-seconds" type="number" min="3" max="5" value="4" />
                      </div>
                    </div>
                    <label for="fld-upload">Or upload a video</label>
                    <input type="file" id="fld-upload" accept="video/*" />
                  </div>
                </section>

                <section class="card">
                  <div class="card-top">
                    <div class="card-header">2. Poster text</div>
                    <button type="button" class="btn-ghost" id="btn-generate">Generate text</button>
                  </div>
                  <div class="card-body">
                    <label for="fld-template">Poster template</label>
                    <select id="fld-template"><option value="">Select a template</option></select>
                    <p class="hint" id="template-hint" style="margin:4px 0 0"></p>
                    <label id="lbl-amount-field" for="fld-bounty">REWARD (\u20A9)</label>
                    <input id="fld-bounty" type="number" min="0" step="10000" value="1000000" />
                    <label id="lbl-list-field" for="fld-crimes">WANTED FOR (one per line)</label>
                    <textarea id="fld-crimes"></textarea>
                    <div class="three">
                      <div><label for="fld-height">Height</label><input id="fld-height" /></div>
                      <div><label for="fld-weight">Weight</label><input id="fld-weight" /></div>
                      <div><label for="fld-age">Age</label><input id="fld-age" /></div>
                    </div>
                    <label for="fld-flavor">Flavor text</label>
                    <textarea id="fld-flavor"></textarea>
                  </div>
                </section>
              </div>
              <section class="card">
                <div class="card-header">3. Name and affiliations</div>
                <div class="card-body">
                  <label for="fld-name">Name on the poster</label>
                  <input id="fld-name" autocomplete="off" />
                  <div id="aff-fields"></div>
                  <div class="row">
                    <button type="button" class="btn-primary" id="btn-submit">Create poster</button>
                    <span class="hint" id="submit-hint"></span>
                  </div>
                </div>
              </section>
            </div>

            <div class="page" id="page-media" hidden>
              <div class="title">
                <h2>Event media</h2>
                <div class="title-actions">
                  <button type="button" class="btn-ghost" id="btn-media-refresh">Refresh media</button>
                </div>
              </div>
              <section class="card scroll">
                <table>
                  <thead><tr><th>Event</th><th>Clips</th><th>Size</th><th></th></tr></thead>
                  <tbody id="event-media-body"></tbody>
                </table>
              </section>
              <p class="hint" style="margin:0">Export downloads a zip of the event's videos. Delete removes its clips and posters.</p>
            </div>
          </main>
        </div>
      </div>

      <div class="backdrop" id="server-url-dialog" hidden>
        <div class="dialog" role="dialog" aria-modal="true" aria-label="Server address">
          <div class="card-header">Server address</div>
          <label for="server-url-input">Galactic Bounty Network URL</label>
          <input id="server-url-input" />
          <p class="hint">Saved in Core Configurator.</p>
          <div class="actions">
            <button type="button" class="btn-primary" id="btn-server-save">Save</button>
            <button type="button" class="btn-ghost" id="btn-server-cancel">Cancel</button>
          </div>
        </div>
      </div>

      <div class="backdrop" id="template-dialog" hidden>
        <div class="dialog wide" role="dialog" aria-modal="true" aria-label="Poster templates">
          <div class="card-header">Poster templates</div>
          <label for="tmpl-edit-select">Template</label>
          <select id="tmpl-edit-select"><option value="">New template</option></select>
          <p class="hint" id="tmpl-builtin-note" hidden></p>
          <div class="cols">
            <div>
              <label for="tmpl-name">Name</label>
              <input id="tmpl-name" placeholder="Custom poster" />
              <label for="tmpl-headline">Headline</label>
              <input id="tmpl-headline" placeholder="e.g. WANTED" />
              <label for="tmpl-subtitle">Subtitle (optional)</label>
              <input id="tmpl-subtitle" placeholder="e.g. DEAD OR ALIVE" />
              <label for="tmpl-amount-label">Amount label</label>
              <input id="tmpl-amount-label" placeholder="e.g. REWARD" />
              <label for="tmpl-list-label">List label</label>
              <input id="tmpl-list-label" placeholder="e.g. WANTED FOR" />
              <label for="tmpl-list-empty">Text when the list is empty</label>
              <input id="tmpl-list-empty" placeholder="e.g. Charges pending" />
              <label for="tmpl-accent">Accent color</label>
              <select id="tmpl-accent">
                ${ACCENT_OPTIONS.map(
        ([slug, label]) => `<option value="${slug}">${label}</option>`
      ).join("")}
              </select>
            </div>
            <div>
              <label>Preview</label>
              <div id="tmpl-preview"></div>
            </div>
          </div>
          <div class="actions">
            <button type="button" class="btn-primary" id="btn-tmpl-save">Create template</button>
            <button type="button" class="btn-ghost" id="btn-tmpl-duplicate" hidden>Duplicate</button>
            <button type="button" class="btn-danger" id="btn-tmpl-delete" hidden>Delete</button>
            <button type="button" class="btn-ghost" id="btn-tmpl-close">Close</button>
          </div>
        </div>
      </div>
    `;
      const root = this.shadowRoot;
      root.getElementById("btn-reload").onclick = async () => {
        await this._loadActiveEvent();
        await this._loadCatalog();
        await this._loadPlayers();
        await this._loadEventMedia();
      };
      this._renderAffFields();
      root.getElementById("btn-generate").onclick = () => this._generateFlavor();
      root.getElementById("btn-cam-refresh").onclick = () => this._refreshCameras();
      root.getElementById("btn-cam-start").onclick = () => this._startCamera();
      root.getElementById("btn-record").onclick = () => this._recordClip();
      root.getElementById("btn-retake").onclick = () => this._retake();
      root.getElementById("btn-submit").onclick = () => this._submit();
      root.getElementById("btn-media-refresh").onclick = async () => {
        await this._loadActiveEvent();
        await this._loadEventMedia();
      };
      root.getElementById("fld-upload").onchange = (ev) => this._onUpload(ev);
      root.getElementById("fld-template").onchange = () => {
        this._onTemplateSelected();
      };
      root.getElementById("btn-manage-templates").onclick = () => this._openTemplateManager();
      root.getElementById("tmpl-edit-select").onchange = () => {
        this._loadTemplateIntoPopup(root.getElementById("tmpl-edit-select").value || "");
      };
      for (const id of [
        "tmpl-name",
        "tmpl-headline",
        "tmpl-subtitle",
        "tmpl-amount-label",
        "tmpl-list-label",
        "tmpl-list-empty",
        "tmpl-accent"
      ]) {
        const el = root.getElementById(id);
        if (!el) continue;
        el.oninput = () => this._updateTemplatePreview();
        el.onchange = () => this._updateTemplatePreview();
      }
      root.getElementById("btn-tmpl-save").onclick = () => this._saveTemplateFromPopup();
      root.getElementById("btn-tmpl-duplicate").onclick = () => this._duplicateTemplateFromPopup();
      root.getElementById("btn-tmpl-delete").onclick = () => this._deleteTemplateFromPopup();
      root.getElementById("btn-tmpl-close").onclick = () => this._closeTemplateManager();
      this._fillTemplateSelect();
      this._paintActiveEvent();
      this._paintEventMedia();
      root.getElementById("side").addEventListener("click", (ev) => {
        const key = ev.target.closest("[data-nav]")?.dataset.nav;
        if (!key) return;
        if (key.startsWith("player:")) this._pickPlayer(key.slice(7));
        else this._showPage(key);
      });
      this._wirePlayerPicker();
      root.getElementById("btn-server").onclick = () => {
        root.getElementById("server-url-input").value = this._serverUrl || "";
        root.getElementById("server-url-dialog").hidden = false;
      };
      root.getElementById("btn-server-save").onclick = () => this._saveServerUrl();
      root.getElementById("btn-server-cancel").onclick = () => {
        root.getElementById("server-url-dialog").hidden = true;
      };
      this._updateRoleUi();
    }
  };
  customElements.define("gbn-panel", GbnPanel);
})();
