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

  // src/panels/core-configurator-panel.ts
  var NET_TIME_TIMEZONES = [
    { value: "UTC", label: "UTC" },
    { value: "America/New_York", label: "US Eastern (New York)" },
    { value: "America/Chicago", label: "US Central (Chicago)" },
    { value: "America/Denver", label: "US Mountain (Denver)" },
    { value: "America/Phoenix", label: "US Arizona (Phoenix, no DST)" },
    { value: "America/Los_Angeles", label: "US Pacific (Los Angeles)" },
    { value: "America/Anchorage", label: "US Alaska (Anchorage)" },
    { value: "Pacific/Honolulu", label: "US Hawaii (Honolulu)" },
    { value: "America/Toronto", label: "Canada Eastern (Toronto)" },
    { value: "America/Winnipeg", label: "Canada Central (Winnipeg)" },
    { value: "America/Edmonton", label: "Canada Mountain (Edmonton)" },
    { value: "America/Vancouver", label: "Canada Pacific (Vancouver)" },
    { value: "America/Mexico_City", label: "Mexico (Mexico City)" },
    { value: "America/Sao_Paulo", label: "Brazil (S\xE3o Paulo)" },
    { value: "Europe/London", label: "UK (London)" },
    { value: "Europe/Dublin", label: "Ireland (Dublin)" },
    { value: "Europe/Paris", label: "Central Europe (Paris)" },
    { value: "Europe/Berlin", label: "Central Europe (Berlin)" },
    { value: "Europe/Amsterdam", label: "Central Europe (Amsterdam)" },
    { value: "Europe/Madrid", label: "Spain (Madrid)" },
    { value: "Europe/Rome", label: "Italy (Rome)" },
    { value: "Europe/Warsaw", label: "Poland (Warsaw)" },
    { value: "Europe/Athens", label: "Greece (Athens)" },
    { value: "Europe/Moscow", label: "Russia (Moscow)" },
    { value: "Africa/Johannesburg", label: "South Africa (Johannesburg)" },
    { value: "Asia/Dubai", label: "UAE (Dubai)" },
    { value: "Asia/Kolkata", label: "India (Kolkata)" },
    { value: "Asia/Bangkok", label: "Thailand (Bangkok)" },
    { value: "Asia/Singapore", label: "Singapore" },
    { value: "Asia/Hong_Kong", label: "Hong Kong" },
    { value: "Asia/Shanghai", label: "China (Shanghai)" },
    { value: "Asia/Tokyo", label: "Japan (Tokyo)" },
    { value: "Asia/Seoul", label: "Korea (Seoul)" },
    { value: "Australia/Perth", label: "Australia Western (Perth)" },
    { value: "Australia/Adelaide", label: "Australia Central (Adelaide)" },
    { value: "Australia/Sydney", label: "Australia Eastern (Sydney)" },
    { value: "Pacific/Auckland", label: "New Zealand (Auckland)" }
  ];
  var PART_NAMES = {
    ha: "Home Assistant panels and integrations",
    mcs: "Master Control Server",
    alleycattv: "AlleycatTV content server",
    gbn: "Galactic Bounty Network",
    net_time: "Net Time",
    scripts: "Venue installer tools"
  };
  function versionLabel(release = "") {
    const semver = release.match(/^v?(\d+\.\d+\.\d+.*)$/);
    if (semver) return `v${semver[1]}`;
    const build = release.match(/^venue-(\d+)-/);
    if (build) return `Build ${build[1]}`;
    if (release.startsWith("local-")) return "Test build";
    return release ? release.slice(0, 24) : "Unknown version";
  }
  function shortCommit(commit = "") {
    const sha = commit.replace(/-uncommitted$/, "");
    return /^[0-9a-f]{7,40}$/.test(sha) ? sha.slice(0, 7) : "";
  }
  function niceDate(iso = "") {
    const d = new Date(iso);
    if (!iso || Number.isNaN(d.getTime())) return "";
    return d.toLocaleString(void 0, { dateStyle: "medium", timeStyle: "short" });
  }
  function timeAgo(iso = "") {
    const ms = new Date(iso).getTime();
    if (!iso || Number.isNaN(ms)) return "";
    const mins = Math.round((Date.now() - ms) / 6e4);
    const rtf = new Intl.RelativeTimeFormat(void 0, { numeric: "auto" });
    if (Math.abs(mins) < 60) return rtf.format(-mins, "minute");
    const hours = Math.round(mins / 60);
    if (Math.abs(hours) < 48) return rtf.format(-hours, "hour");
    return rtf.format(-Math.round(hours / 24), "day");
  }
  var CoreConfiguratorPanel = class extends window.McPanel.Base {
    constructor() {
      super();
      this._updLoaded = false;
      this._unsub = null;
      this._services = [];
      this._loaded = false;
      this._selKey = "";
      this._netTimeBusy = false;
      this._netTimeOnline = null;
      this._netTimePublic = null;
      this._netTimeDetail = "";
      this._netTimeTimezone = "";
      this._netTimeOfflineOpen = false;
      this._netTimeOfflineDate = "";
      this._netTimeOfflineTime = "";
      this._updateBusy = false;
      this._upd = { phase: "idle", changed: [] };
    }
    static get properties() {
      return {
        ...super.properties,
        _services: { state: true },
        _loaded: { state: true },
        _selKey: { state: true },
        _netTimeBusy: { state: true },
        _netTimeOnline: { state: true },
        _netTimePublic: { state: true },
        _netTimeDetail: { state: true },
        _netTimeTimezone: { state: true },
        _netTimeOfflineOpen: { state: true },
        _netTimeOfflineDate: { state: true },
        _netTimeOfflineTime: { state: true },
        _updateBusy: { state: true },
        _upd: { state: true }
      };
    }
    static get styles() {
      return withLayout(
        super.styles,
        window.McPanel.css`
        .status {
          margin: 14px 0 0;
          font-size: 14px;
          line-height: 1.4;
        }
        .status.ok {
          color: var(--mc-color-ok);
        }
        .status.warn {
          color: var(--mc-color-warn);
        }
        .status.err {
          color: var(--mc-color-err);
        }
        .installed {
          margin: 0 0 12px;
          font-size: 14px;
        }
        .update-box {
          margin-top: 14px;
          padding: 12px 14px;
          border: 1px solid color-mix(in srgb, var(--mc-accent) 40%, transparent);
          border-radius: var(--mc-radius-card);
        }
        .update-title {
          font-size: 16px;
          font-weight: 600;
        }
        .update-box .hint {
          margin: 4px 0 0;
        }
        a.btn-ghost {
          display: inline-block;
          text-decoration: none;
        }
        details.tech {
          margin-top: 8px;
          font-size: 13px;
          color: var(--mc-text-secondary);
        }
        details.tech summary {
          cursor: pointer;
        }
        details.tech code {
          display: block;
          margin-top: 6px;
          white-space: pre-wrap;
          overflow-wrap: anywhere;
        }
        .offline {
          margin-top: 14px;
          padding-top: 14px;
          border-top: 1px solid var(--mc-border-subtle);
        }
      `
      );
    }
    _cc() {
      return typeof window !== "undefined" && window.CoreConfigurator || null;
    }
    async _boot() {
      await this._load();
      const cc = this._cc();
      if (cc?.subscribe) {
        this._unsub = await cc.subscribe(this.hass, () => this._load());
      }
    }
    disconnectedCallback() {
      if (this._unsub) {
        try {
          this._unsub();
        } catch (_) {
        }
        this._unsub = null;
      }
      super.disconnectedCallback();
    }
    async _load() {
      const cc = this._cc();
      try {
        this._services = cc ? await cc.getServices(this.hass) : (await this.hass.connection.sendMessagePromise({
          type: "core_configurator/get_services"
        })).services || [];
        this._loaded = true;
        if (!this._services.some((s) => s.key === this._selKey)) {
          this._selKey = this._services[0]?.key || "";
        }
      } catch (err) {
        this._loaded = true;
        const e = err;
        this._feedback(`Load failed: ${e.message || err}`, "err");
        return;
      }
    }
    async _save(card) {
      const key = card.dataset.key;
      if (!key) return;
      const url = (card.querySelector(".url")?.value || "").trim();
      const extra = {};
      card.querySelectorAll("[data-extra]").forEach((inp) => {
        const el = inp;
        if (el.dataset.kind === "checkbox") {
          extra[el.dataset.extra] = el.checked ? "true" : "false";
        } else {
          extra[el.dataset.extra] = el.value.trim();
        }
      });
      const cc = this._cc();
      try {
        if (cc) {
          await cc.setService(this.hass, key, { url, extra });
        } else {
          await this.hass.connection.sendMessagePromise({
            type: "core_configurator/set_service",
            key,
            url,
            extra
          });
        }
        const label = this._services.find((s) => s.key === key)?.label;
        this._feedback(`Saved ${label || key}`, "ok");
        await this._load();
      } catch (err) {
        const e = err;
        this._feedback(`Save failed: ${e.message || err}`, "err");
      }
    }
    _offlineSyncHint() {
      return "Please set via Offline Sync";
    }
    _seedOfflineDateTime(timeZone) {
      const tz = (timeZone || this._netTimeTimezone || "").trim() || void 0;
      const now = /* @__PURE__ */ new Date();
      const opts = {
        timeZone: tz,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23"
      };
      try {
        const parts = new Intl.DateTimeFormat("en-CA", opts).formatToParts(now);
        const get = (t) => parts.find((p) => p.type === t)?.value || "";
        this._netTimeOfflineDate = `${get("year")}-${get("month")}-${get("day")}`;
        this._netTimeOfflineTime = `${get("hour")}:${get("minute")}`;
      } catch {
        this._netTimeOfflineDate = now.toISOString().slice(0, 10);
        this._netTimeOfflineTime = now.toISOString().slice(11, 16);
      }
    }
    _toggleOfflineSync() {
      this._netTimeOfflineOpen = !this._netTimeOfflineOpen;
      if (this._netTimeOfflineOpen && !this._netTimeOfflineDate) {
        this._seedOfflineDateTime();
      }
    }
    /**
     * Convert wall date+time in an IANA zone to UTC ISO-8601.
     * Iteratively corrects for DST / offset using Intl.
     */
    _wallTimeToUtcIso(date, time, timeZone) {
      const dateBits = date.split("-").map((x) => Number(x));
      const timeBits = (time.length === 5 ? `${time}:00` : time).split(":").map((x) => Number(x));
      const y = dateBits[0];
      const mo = dateBits[1];
      const d = dateBits[2];
      const hh = timeBits[0] || 0;
      const mm = timeBits[1] || 0;
      const ss = timeBits[2] || 0;
      if (!y || !mo || !d) {
        throw new Error("Invalid date");
      }
      const wantUtc = Date.UTC(y, mo - 1, d, hh, mm, ss);
      let guess = wantUtc;
      const tz = timeZone.trim() || "UTC";
      for (let i = 0; i < 4; i++) {
        const parts = new Intl.DateTimeFormat("en-US", {
          timeZone: tz,
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hourCycle: "h23"
        }).formatToParts(new Date(guess));
        const get = (t) => Number(parts.find((p) => p.type === t)?.value || "0");
        const asUtc = Date.UTC(
          get("year"),
          get("month") - 1,
          get("day"),
          get("hour"),
          get("minute"),
          get("second")
        );
        guess += wantUtc - asUtc;
      }
      return new Date(guess).toISOString();
    }
    /** What is installed now; shown as soon as the card opens. */
    async _venueUpdateStatus() {
      if (!this.hass) return;
      try {
        const st = await this.hass.connection.sendMessagePromise({
          type: "core_configurator/update_status"
        });
        if (st.status === "error") return;
        this._upd = {
          ...this._upd,
          installedRelease: st.installed_release || "",
          installedCommit: st.commit || "",
          installedAt: st.last_updated_at || ""
        };
      } catch {
      }
    }
    async _venueUpdateCheck() {
      if (!this.hass || this._updateBusy) return;
      this._updateBusy = true;
      this._upd = { ...this._upd, phase: "checking", error: "" };
      try {
        const r = await this.hass.connection.sendMessagePromise({
          type: "core_configurator/update_check"
        });
        if (r.status !== "up_to_date" && r.status !== "update_available") {
          this._upd = {
            ...this._upd,
            phase: "error",
            errorTitle: "Couldn't check for updates.",
            error: r.detail || "No answer from the update service."
          };
          this._feedback("Could not check for updates", "err");
          return;
        }
        this._upd = {
          phase: r.status,
          installedRelease: r.installed_release || this._upd.installedRelease,
          installedCommit: r.installed_commit || this._upd.installedCommit,
          installedAt: r.last_updated_at || this._upd.installedAt,
          latestRelease: r.latest_release || "",
          latestCommit: r.commit || "",
          latestAt: r.latest_published_at || "",
          changed: r.changed_components || [],
          repoUrl: r.repo_url || ""
        };
        this._feedback(r.status === "up_to_date" ? "You're up to date" : "An update is available", "ok");
      } catch (err) {
        const e = err;
        this._upd = {
          ...this._upd,
          phase: "error",
          errorTitle: "Couldn't check for updates.",
          error: e.message || String(err)
        };
        this._feedback("Could not check for updates", "err");
      } finally {
        this._updateBusy = false;
      }
    }
    async _venueUpdateApply() {
      if (!this.hass || this._updateBusy) return;
      this._updateBusy = true;
      this._upd = { ...this._upd, phase: "applying", error: "" };
      const fail = (msg) => {
        this._upd = { ...this._upd, phase: "error", errorTitle: "The update didn't finish.", error: msg };
        this._feedback("The update did not finish", "err");
      };
      try {
        const started = await this.hass.connection.sendMessagePromise({
          type: "core_configurator/update_apply"
        });
        if (started.status === "error") return fail(started.detail || "The update could not start.");
        const target = this._upd.latestRelease || "";
        let quiet = 0;
        for (let i = 0; i < 100; i++) {
          await new Promise((r) => setTimeout(r, 3e3));
          let st;
          try {
            st = await this.hass.connection.sendMessagePromise({
              type: "core_configurator/update_status"
            });
          } catch {
            continue;
          }
          if (st.apply_running) continue;
          const last = st.last_apply;
          if (last && (last.status === "error" || last.errors?.length)) {
            return fail(last.detail || (last.errors || []).join("; ") || "The update reported an error.");
          }
          if (target && st.installed_release !== target) {
            if (++quiet < 10) continue;
            return fail(
              `The update stopped before it finished, so the venue still records ${versionLabel(st.installed_release)}. Check for updates and install again.`
            );
          }
          this._upd = {
            ...this._upd,
            phase: "installed",
            installedRelease: st.installed_release || target,
            installedCommit: st.commit || this._upd.latestCommit,
            installedAt: st.last_updated_at || "",
            changed: []
          };
          this._feedback("Update installed", "ok");
          return;
        }
        fail("The update is taking longer than expected. It may still finish; check again in a few minutes.");
      } catch (err) {
        const e = err;
        fail(e.message || String(err));
      } finally {
        this._updateBusy = false;
      }
    }
    _installedLine() {
      const u = this._upd;
      if (!u.installedRelease && !u.installedAt) return "";
      const when = niceDate(u.installedAt);
      if ((u.installedRelease || "").startsWith("local-")) {
        return `Test build sent from a computer${when ? `, installed ${when}` : ""}`;
      }
      return `${versionLabel(u.installedRelease)}${when ? `, installed ${when}` : ""}`;
    }
    _changesUrl() {
      const u = this._upd;
      if (!u.repoUrl || !u.latestCommit) return "";
      const from = shortCommit(u.installedCommit);
      return from && !(u.installedRelease || "").startsWith("local-") ? `${u.repoUrl}/compare/${from}...${u.latestCommit}` : `${u.repoUrl}/commit/${u.latestCommit}`;
    }
    _renderVenueUpdateOps() {
      const html = window.McPanel.html;
      if (!this._updLoaded) {
        this._updLoaded = true;
        void this._venueUpdateStatus();
      }
      const u = this._upd;
      const installed = this._installedLine();
      const local = (u.installedRelease || "").startsWith("local-");
      const changesUrl = this._changesUrl();
      const parts = u.changed.map((k) => PART_NAMES[k] || k);
      let body = "";
      if (u.phase === "checking") {
        body = html`<p class="status">Checking for updates…</p>`;
      } else if (u.phase === "up_to_date") {
        body = html`<p class="status ok">✓ You're up to date.</p>`;
      } else if (u.phase === "installed") {
        body = html`<p class="status ok">✓ Update installed. You're on ${versionLabel(u.installedRelease)}.</p>`;
      } else if (u.phase === "applying") {
        body = html`<p class="status">Installing the update… This usually takes a minute or two. You can stay on this page.</p>`;
      } else if (u.phase === "update_available") {
        const released = niceDate(u.latestAt);
        body = html`<div class="update-box">
        <div class="update-title">Update available: ${versionLabel(u.latestRelease)}</div>
        ${released ? html`<p class="hint">Released ${released} (${timeAgo(u.latestAt)})</p>` : ""}
        ${parts.length ? html`<p class="hint">Updates: ${parts.join(", ")}</p>` : ""}
        ${local ? html`<p class="status warn">This venue is running a test build that was sent from a computer. Installing switches it to the official release.</p>` : ""}
        <div class="actions">
          <button type="button" class="btn-primary" ?disabled=${this._updateBusy}
            @click=${() => void this._venueUpdateApply()}>Install update</button>
          ${changesUrl ? html`<a class="btn-ghost" href=${changesUrl} target="_blank" rel="noopener noreferrer">See what changed</a>` : ""}
        </div>
      </div>`;
      } else if (u.phase === "error") {
        body = html`<p class="status err">${u.errorTitle || "Something went wrong."}</p>
        <details class="tech">
          <summary>Show details</summary>
          <code>${u.error}</code>
        </details>`;
      }
      return html`
      <section class="card">
        <div class="card-header">Software update</div>
        <div class="card-body">
          ${installed ? html`<p class="installed"><span class="hint">Installed:</span> ${installed}</p>` : ""}
          <div class="actions" style="margin-top:0">
            <button type="button" class="btn-ghost" ?disabled=${this._updateBusy}
              @click=${() => void this._venueUpdateCheck()}>
              ${u.phase === "checking" ? "Checking\u2026" : "Check for updates"}
            </button>
          </div>
          ${body}
        </div>
      </section>
    `;
    }
    async _netTimeAttemptOnlineSync() {
      if (!this.hass || this._netTimeBusy) return;
      this._netTimeBusy = true;
      this._netTimeDetail = "Attempting online sync\u2026";
      try {
        await this.hass.connection.sendMessagePromise({
          type: "net_time/health"
        });
        this._netTimeOnline = true;
        const status = await this.hass.connection.sendMessagePromise({
          type: "net_time/status"
        });
        this._netTimePublic = status.public_ntp || "unavailable";
        if (status.timezone) this._netTimeTimezone = status.timezone;
        const whenLabel = this._formatNetTimeClock(
          status.iso,
          status.timezone || this._netTimeTimezone
        );
        if (this._netTimePublic === "reachable") {
          this._netTimeDetail = `Online sync OK \xB7 public NTP reachable${status.stratum != null ? ` \xB7 stratum ${status.stratum}` : ""}${whenLabel ? ` \xB7 ${whenLabel}` : ""}`;
          this._feedback("Online sync OK", "ok");
        } else {
          this._netTimeDetail = this._offlineSyncHint();
          this._netTimeOfflineOpen = true;
          this._seedOfflineDateTime(status.timezone || this._netTimeTimezone);
          this._feedback(this._offlineSyncHint(), "err");
        }
      } catch (err) {
        this._netTimeOnline = false;
        this._netTimePublic = null;
        this._netTimeDetail = this._offlineSyncHint();
        this._netTimeOfflineOpen = true;
        this._seedOfflineDateTime();
        const e = err;
        this._feedback(
          `${this._offlineSyncHint()}${e.message ? ` (${e.message})` : ""}`,
          "err"
        );
      } finally {
        this._netTimeBusy = false;
      }
    }
    async _netTimeApplyOfflineSync(card) {
      if (!this.hass || this._netTimeBusy) return;
      const dateEl = card.querySelector(
        "#net-time-offline-date"
      );
      const timeEl = card.querySelector(
        "#net-time-offline-time"
      );
      const tzEl = card.querySelector(
        "#net-time-timezone"
      );
      const date = (dateEl?.value || this._netTimeOfflineDate || "").trim();
      const time = (timeEl?.value || this._netTimeOfflineTime || "").trim();
      const timeZone = (tzEl?.value || this._netTimeTimezone || "UTC").trim();
      if (!date || !time) {
        this._feedback("Choose a date and time for Offline Sync", "err");
        return;
      }
      this._netTimeBusy = true;
      this._netTimeDetail = "Applying Offline Sync\u2026";
      try {
        const iso8601 = this._wallTimeToUtcIso(date, time, timeZone);
        const result = await this.hass.connection.sendMessagePromise({
          type: "net_time/sync",
          iso8601
        });
        this._netTimeOnline = true;
        this._netTimePublic = result.status?.public_ntp || this._netTimePublic;
        if (result.status?.timezone) this._netTimeTimezone = result.status.timezone;
        this._netTimeOfflineDate = date;
        this._netTimeOfflineTime = time;
        const whenLabel = this._formatNetTimeClock(
          result.applied_iso || iso8601,
          this._netTimeTimezone || timeZone
        );
        this._netTimeDetail = `Offline Sync applied \xB7 ${whenLabel || iso8601}`;
        this._feedback("Offline Sync applied", "ok");
      } catch (err) {
        const e = err;
        this._netTimeDetail = e.message || String(err);
        this._feedback(`Offline Sync failed: ${e.message || err}`, "err");
      } finally {
        this._netTimeBusy = false;
      }
    }
    /** Format server ISO (UTC) as local wall time in the configured timezone. */
    _formatNetTimeClock(iso, timeZone) {
      if (!iso) return "";
      const ms = Date.parse(iso);
      if (Number.isNaN(ms)) return iso;
      const tz = (timeZone || "").trim() || "UTC";
      try {
        const local = new Intl.DateTimeFormat("en-US", {
          timeZone: tz,
          year: "numeric",
          month: "short",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: true
        }).format(new Date(ms));
        return `${local} (${tz})`;
      } catch {
        return `${iso} (UTC)`;
      }
    }
    async _netTimeSetTimezone(card) {
      if (!this.hass || this._netTimeBusy) return;
      const select = card.querySelector(
        "#net-time-timezone"
      );
      const timezone = (select?.value || this._netTimeTimezone || "").trim();
      if (!timezone) {
        this._feedback("Choose a timezone from the list", "err");
        return;
      }
      this._netTimeBusy = true;
      this._netTimeDetail = `Setting timezone ${timezone}\u2026`;
      try {
        const result = await this.hass.connection.sendMessagePromise({
          type: "net_time/set_timezone",
          timezone
        });
        this._netTimeTimezone = result.timezone || timezone;
        if (select) select.value = this._netTimeTimezone;
        this._netTimeDetail = `Timezone set to ${this._netTimeTimezone}`;
        this._feedback(`Timezone ${this._netTimeTimezone}`, "ok");
      } catch (err) {
        const e = err;
        this._netTimeDetail = e.message || String(err);
        this._feedback(`Timezone failed: ${e.message || err}`, "err");
      } finally {
        this._netTimeBusy = false;
      }
    }
    _netTimeTimezoneOptions() {
      const html = window.McPanel.html;
      const current = this._netTimeTimezone || "";
      const known = new Set(NET_TIME_TIMEZONES.map((z) => z.value));
      const options = [...NET_TIME_TIMEZONES];
      if (current && !known.has(current)) {
        options.unshift({ value: current, label: `${current} (current)` });
      }
      const selected = current || "America/Chicago";
      return options.map(
        (z) => html`
        <option value=${z.value} ?selected=${z.value === selected}>
          ${z.label}
        </option>
      `
      );
    }
    _renderNetTimeOps() {
      const html = window.McPanel.html;
      const online = this._netTimeOnline;
      const pub = this._netTimePublic;
      const cls = online === false ? "err" : pub === "reachable" ? "ok" : online ? "warn" : "";
      const cardOf = (e) => e.target.closest(".card");
      return html`
      <section class="card">
        <div class="card-header">Venue clock</div>
        <div class="card-body">
          <label for="net-time-timezone">Timezone</label>
          <div class="inline">
            <select id="net-time-timezone">
              ${this._netTimeTimezoneOptions()}
            </select>
            <button
              type="button"
              class="btn-ghost"
              ?disabled=${this._netTimeBusy}
              @click=${(e) => void this._netTimeSetTimezone(cardOf(e))}
            >
              Set timezone
            </button>
          </div>
          <div class="actions">
            <button
              type="button"
              class="btn-primary"
              ?disabled=${this._netTimeBusy}
              @click=${() => void this._netTimeAttemptOnlineSync()}
            >
              Attempt Online Sync
            </button>
            <button
              type="button"
              class="btn-ghost"
              aria-expanded=${this._netTimeOfflineOpen ? "true" : "false"}
              ?disabled=${this._netTimeBusy}
              @click=${() => this._toggleOfflineSync()}
            >
              Offline Sync${this._netTimeOfflineOpen ? "" : "\u2026"}
            </button>
          </div>
          ${this._netTimeOfflineOpen ? html`
                <div class="offline">
                  <p class="hint" style="margin:0">
                    Use this when the internet time servers cannot be reached.
                    Enter the venue's date and time in the timezone above.
                  </p>
                  <div class="form">
                    <div>
                      <label for="net-time-offline-date">Date</label>
                      <input
                        id="net-time-offline-date"
                        type="date"
                        .value=${this._netTimeOfflineDate}
                        @input=${(e) => {
        this._netTimeOfflineDate = e.target.value;
      }}
                      />
                    </div>
                    <div>
                      <label for="net-time-offline-time">Time</label>
                      <input
                        id="net-time-offline-time"
                        type="time"
                        step="1"
                        .value=${this._netTimeOfflineTime}
                        @input=${(e) => {
        this._netTimeOfflineTime = e.target.value;
      }}
                      />
                    </div>
                  </div>
                  <div class="actions">
                    <button
                      type="button"
                      class="btn-primary"
                      ?disabled=${this._netTimeBusy}
                      @click=${(e) => void this._netTimeApplyOfflineSync(cardOf(e))}
                    >
                      Apply Offline Sync
                    </button>
                  </div>
                </div>
              ` : ""}
          <p class="status ${cls}">
            ${this._netTimeDetail || html`<span class="hint"
              >Save the URL and token, then try Online Sync. If that fails, use
              Offline Sync.</span
            >`}
          </p>
        </div>
      </section>
    `;
    }
    _renderExtras(svc) {
      const html = window.McPanel.html;
      return (svc.extra_fields || []).map((f) => {
        const raw = (svc.extra || {})[f.key] || "";
        if (f.type === "checkbox") {
          const checked = String(raw).toLowerCase() === "true";
          return html`
          <label
            class="check"
            for=${`extra-${svc.key}-${f.key}`}
          >
            <input
              id=${`extra-${svc.key}-${f.key}`}
              data-extra=${f.key}
              data-kind="checkbox"
              type="checkbox"
              .checked=${checked}
            />
            ${f.label}
          </label>
        `;
        }
        const inputType = f.sensitive ? "password" : "text";
        return html`
        <label for=${`extra-${svc.key}-${f.key}`}>${f.label}</label>
        <input
          id=${`extra-${svc.key}-${f.key}`}
          data-extra=${f.key}
          type=${inputType}
          .value=${raw}
          placeholder=${f.placeholder || ""}
          autocomplete="off"
        />
      `;
      });
    }
    /**
     * Every service stays in the DOM and only the selected one is shown, so
     * unsaved edits survive switching between services.
     */
    _serviceView(svc) {
      const html = window.McPanel.html;
      const apps = (svc.apps || []).join(", ");
      return html`<div class="page" ?hidden=${svc.key !== this._selKey}>
      ${heading(svc.label, "", svc.url ? "" : "Not set")}
      <section class="card" data-key=${svc.key}>
        <div class="card-header">Connection</div>
        <div class="card-body">
          ${svc.hint ? html`<p class="hint">${svc.hint}</p>` : ""}
          <label for=${`url-${svc.key}`}>URL or IP</label>
          <input
            id=${`url-${svc.key}`}
            class="url"
            type="text"
            autocomplete="off"
            .value=${svc.url || ""}
            placeholder=${svc.placeholder || ""}
          />
          ${this._renderExtras(svc)}
          <div class="row">
            <button
              type="button"
              class="btn-primary"
              @click=${(e) => {
        const card = e.target.closest(
          ".card"
        );
        if (card) void this._save(card);
      }}
            >
              Save
            </button>
            ${apps ? html`<span class="hint">Used by ${apps}</span>` : ""}
          </div>
        </div>
      </section>
      ${svc.key === "net_time" ? this._renderNetTimeOps() : svc.key === "venue_updater" ? this._renderVenueUpdateOps() : ""}
    </div>`;
    }
    render() {
      const html = window.McPanel.html;
      const set = this._services.filter((s) => s.url).length;
      return html`
      <div class="wrap">
        <header class="page-header">
          <h1>Core Configurator</h1>
          <div class="header-actions">
            ${this._feedbackTemplate()}
            <button
              type="button"
              class="btn btn-secondary"
              @click=${() => this._load()}
            >
              Refresh
            </button>
          </div>
        </header>
        <div class="layout">
          <nav class="card side" aria-label="Services">
            <div class="side-title">
              <span>Services</span>
              <span>${set} of ${this._services.length} set</span>
            </div>
            ${this._services.map(
        (svc) => nav(
          svc.label,
          svc.key === this._selKey,
          () => {
            this._selKey = svc.key;
          },
          { note: svc.url ? "" : "Not set" }
        )
      )}
            <p class="hint" style="margin-top:14px">
              Addresses and tokens saved here are used by every Mission Control
              app.
            </p>
          </nav>
          <main class="main">
            ${!this._loaded ? html`<p class="empty">Loading…</p>` : !this._services.length ? html`<p class="empty">
                    No services loaded. Check that Core Configurator is configured.
                  </p>` : this._services.map((svc) => this._serviceView(svc))}
          </main>
        </div>
      </div>
    `;
    }
  };
  customElements.define("core-configurator-panel", CoreConfiguratorPanel);
})();
