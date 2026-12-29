/// <reference path="../mc-panel/globals.d.ts" />
/**
 * Registration panel — player roster via MCS.
 *
 * Design contract:
 *  - Extends McPanelBase from shared_libraries/mc-panel.js.
 *  - ALL data reads and writes go through hass.callWS / hass.callService.
 *    Zero direct fetch() calls to MCS or any LAN IP.
 *
 * Websocket:
 *  - registration/get_roster
 *  - registration/get_active_event  (read-only; event management is in Game Master)
 *  - registration/get_teams
 *  - game_master/get_affiliation_catalog (read-only; catalog CRUD lives in Game Master)
 *
 * HA services:
 *  - registration.sync_now
 *  - registration.register_player (name + email + affiliations)
 *  - registration.update_player / delete_player (soft-deactivate)
 *
 * Reading and writing bands is its own component: ../shared/band-desk.
 *
 * Event management (create / edit / set-active) lives on Game Master so
 * registration-desk staff cannot mis-click set-active.
 *
 * Affiliations: dropdowns (one selection per category). Faction allows
 * create-on-type via Game Master. Roster table still shows tag chips.
 * Categories/choices/defaults are managed in Game Master (HA-only defaults).
 */

import { StaySynced } from "../shared/stay-synced";
import {
  AffCatalog,
  AffCategory,
  PlayerAffiliation,
  buildAffiliationsPayload,
  defaultsByCategoryId,
  emptyCatalog,
  ensureAffiliationChoice,
  filterChoices,
  findChoiceExact,
  isFactionCategory,
  playerAssignmentForCategory,
} from "../shared/affiliations";
import { assignBlocker, type DeskSession } from "../shared/band-desk";
import { comboStyles } from "../shared/combo";
import { options, withLayout } from "../shared/layout";
import { playerRole } from "../shared/players";

const PLAYER_NAME_MAX = 32;

type RegPlayer = {
  id?: string | number;
  name?: string;
  pdn_code?: string;
  mode?: string;
  role?: string;
  created_at?: string;
  email?: string;
  team_id?: string | null;
  team_name?: string;
  active?: boolean;
  event_id?: string | null;
  affiliations?: PlayerAffiliation[];
  neocorp?: string;
  faction?: string;
};

type RegEvent = {
  id?: string;
  name?: string;
  venue_name?: string | null;
  created_at?: string;
};

type RegTeam = {
  id?: string;
  event_id?: string;
  name?: string;
};

type RegPoster = {
  player_id?: string;
  poster_url?: string;
  video_url?: string;
};

const ROSTER_ERROR = "Could not load roster: ";

class RegistrationPanel extends window.McPanel.Base {
  static get properties() {
    return {
      ...super.properties,
      _roster: { state: true },
      _postersByPlayer: { state: true },
      _search: { state: true },
      _nameStatus: { state: true },
      _fName: { state: true },
      _fEmail: { state: true },
      _highlightName: { state: true },
      _activeEventId: { state: true },
      _activeEvent: { state: true },
      _teams: { state: true },
      _catalog: { state: true },
      _fAffByCat: { state: true },
      _factionOpenId: { state: true },
      _editId: { state: true },
      _editTeamId: { state: true },
      _editActive: { state: true },
      _blockers: { state: true },
      _saving: { state: true },
    };
  }

  declare _roster: RegPlayer[];
  declare _postersByPlayer: Record<string, RegPoster>;
  declare _search: string;
  declare _nameStatus: "" | "available" | "taken";
  declare _fName: string;
  declare _fEmail: string;
  declare _highlightName: string;
  declare _activeEventId: string | null;
  declare _activeEvent: RegEvent | null;
  declare _teams: RegTeam[];
  declare _catalog: AffCatalog;
  declare _fAffByCat: Record<string, string>;
  declare _factionOpenId: string;
  declare _editId: string;
  declare _editTeamId: string;
  declare _editActive: boolean;
  /**
   * This desk's session, as the band station shows it. Not reactive: it changes
   * with every scan, and only `_blockers` shows on this panel.
   */
  private _desk: DeskSession | null = null;
  /** Why a new player cannot be written now: with a band, and to a PDN alone. */
  declare _blockers: [string, string];
  declare _saving: boolean;

  private _checkTimer: ReturnType<typeof setTimeout> | null = null;
  private _factionBlurTimer: ReturnType<typeof setTimeout> | null = null;
  private _editPrevAff: Record<string, string> = {};
  private _sync = new StaySynced(() => this._loadAll());
  private _rosterUnsub: (() => void) | null = null;
  /** Moves on each roster subscribe, so an answer to an older one is dropped. */
  private _rosterTurn = 0;

  constructor() {
    super();
    this._roster = [];
    this._postersByPlayer = {};
    this._search = "";
    this._nameStatus = "";
    this._fName = "";
    this._fEmail = "";
    this._highlightName = "";
    this._activeEventId = null;
    this._activeEvent = null;
    this._teams = [];
    this._catalog = emptyCatalog();
    this._fAffByCat = {};
    this._factionOpenId = "";
    this._editId = "";
    this._editTeamId = "";
    this._editActive = true;
    this._blockers = [assignBlocker(null, true), assignBlocker(null, false)];
    this._saving = false;
  }

  static get styles() {
    return withLayout(
      super.styles,
      window.McPanel.css`
        .wrap {
          max-width: 1700px;
        }
        .layout {
          grid-template-columns: 340px minmax(0, 1fr);
        }
        .side {
          padding: 16px;
        }
        .side .hint {
          margin: 4px 0;
        }
        .event {
          margin-bottom: 16px;
          padding-bottom: 14px;
          border-bottom: 1px solid var(--mc-border-subtle);
        }
        .event b {
          display: block;
          margin-top: 6px;
          font-size: 16px;
        }
        .name-status {
          margin: 4px 0;
          font-size: 13px;
        }
        .name-status.available {
          color: var(--mc-color-ok);
        }
        .name-status.taken {
          color: var(--mc-color-err);
        }
        ${comboStyles()}
        /* Create player across the top, the two assign buttons side by side. */
        .create {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 8px;
          width: 100%;
        }
        .create-main {
          grid-column: 1 / -1;
        }
        .create button {
          width: 100%;
          white-space: nowrap;
        }
        .stats {
          display: grid;
          grid-template-columns: 340px minmax(0, 1fr);
          gap: 20px;
          margin-bottom: 20px;
        }
        .stat-value {
          display: block;
          margin-top: 8px;
          font-size: 40px;
          line-height: 1;
          font-variant-numeric: tabular-nums;
        }
        .meter-labels {
          display: flex;
          justify-content: space-between;
          gap: 12px;
          margin-top: 12px;
          font-size: 14px;
          font-variant-numeric: tabular-nums;
        }
        .meter-labels b {
          font-size: 20px;
        }
        .swatch {
          display: inline-block;
          width: 10px;
          height: 10px;
          margin-right: 6px;
          border-radius: 2px;
        }
        /* Each side drifts through its own colours: bounties blue and green,
           hunters red and orange. */
        .swatch.bounty,
        .seg.bounty {
          background: linear-gradient(90deg, #1e90ff, #00d68f, #1e90ff);
        }
        .swatch.hunter,
        .seg.hunter {
          background: linear-gradient(90deg, #ff3b30, #ff9500, #ff3b30);
        }
        .swatch.bounty,
        .seg.bounty,
        .swatch.hunter,
        .seg.hunter {
          background-size: 200% 100%;
          animation: side-shift 6s linear infinite;
        }
        .seg.hunter,
        .swatch.hunter {
          animation-direction: reverse;
        }
        @keyframes side-shift {
          from {
            background-position: 0% 0;
          }
          to {
            background-position: 200% 0;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .swatch,
          .seg {
            animation: none;
          }
        }
        .meter {
          position: relative;
          display: flex;
          gap: 2px;
          height: 14px;
          margin-top: 8px;
          border-radius: 4px;
          overflow: hidden;
          background: var(--mc-bg-secondary);
        }
        .seg {
          min-width: 0;
          transition: flex-grow 0.4s ease;
        }
        .meter-mid {
          position: absolute;
          top: -3px;
          bottom: -3px;
          left: 50%;
          width: 2px;
          margin-left: -1px;
          background: var(--mc-text-primary);
          opacity: 0.6;
        }
        .roster {
          max-height: calc(100vh - 230px);
          min-height: 240px;
          overflow: auto;
          margin-top: 12px;
        }
        th {
          position: sticky;
          top: 0;
          z-index: 1;
          background: var(--mc-bg-card);
        }
        td.wide {
          white-space: normal;
          min-width: 180px;
        }
        tr.selected {
          background: color-mix(in srgb, var(--mc-accent) 14%, transparent);
        }
        tr.inactive td {
          color: var(--mc-text-secondary);
        }
        .status {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .aff {
          display: inline-block;
          margin: 2px 4px 2px 0;
          padding: 2px 8px;
          border: 1px solid var(--mc-border-input);
          border-radius: 4px;
          font-size: 12px;
          white-space: nowrap;
        }
        .aff span {
          color: var(--mc-text-secondary);
        }
        .poster-thumb {
          width: 56px;
          height: 32px;
          margin-right: 6px;
          object-fit: cover;
          vertical-align: middle;
          background: #000;
        }
        @media (max-width: 1000px) {
          .layout {
            grid-template-columns: minmax(0, 1fr);
          }
          .side {
            position: static;
            max-height: none;
          }
          .stats {
            grid-template-columns: minmax(0, 1fr);
          }
        }
      `
    );
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // Put back on the page: boot now, not at the next change of hass.
    if (this.hasUpdated) this.requestUpdate("hass", null);
  }

  override disconnectedCallback(): void {
    this._sync.stop();
    this._rosterTurn += 1;
    this._dropRoster();
    if (this._checkTimer) {
      clearTimeout(this._checkTimer);
      this._checkTimer = null;
    }
    super.disconnectedCallback();
  }

  _token(): string {
    return (
      (this.hass as { auth?: { data?: { access_token?: string } } } | null)
        ?.auth?.data?.access_token || ""
    );
  }

  _formatErr(err: unknown): string {
    if (err == null) return "unknown error";
    if (typeof err === "string") return err;
    const e = err as {
      message?: string;
      error?: string | { message?: string };
      code?: string;
    };
    if (typeof e.error === "object" && e.error?.message) return e.error.message;
    if (typeof e.error === "string") return e.error;
    return e.message || e.code || JSON.stringify(err);
  }

  async _resolveAffiliationsPayload(
    selected: Record<string, string>,
    previous?: Record<string, string>
  ): Promise<Record<string, string | null>> {
    await this._loadCatalog();
    // Faction only: create missing typed choices via Game Master.
    for (const cat of this._catalog.categories || []) {
      if (!isFactionCategory(cat.name)) continue;
      const typed = (selected[cat.id] || "").trim();
      if (!typed) continue;
      if (findChoiceExact(cat.affiliations || [], typed)) continue;
      if (!this.hass) continue;
      await ensureAffiliationChoice(this.hass, cat.id, typed);
      await this._loadCatalog();
    }
    return buildAffiliationsPayload(
      this._catalog.categories || [],
      selected,
      { previousByCategoryId: previous }
    );
  }

  _formPayload() {
    const payload: {
      name: string;
      email?: string;
      affiliations?: Record<string, string | null>;
    } = {
      name: this._fName.trim(),
    };
    const email = this._fEmail.trim();
    if (email) payload.email = email;
    return payload;
  }

  /** Prefill create-mode affiliation dropdowns from HA catalog defaults. */
  _applyCreateDefaults() {
    this._fAffByCat = defaultsByCategoryId(this._catalog.categories || []);
  }

  _clearForm() {
    this._fName = "";
    this._fEmail = "";
    this._nameStatus = "";
    this._editId = "";
    this._editTeamId = "";
    this._editActive = true;
    this._editPrevAff = {};
    this._factionOpenId = "";
    this._applyCreateDefaults();
    if (this._checkTimer) {
      clearTimeout(this._checkTimer);
      this._checkTimer = null;
    }
    if (this._factionBlurTimer) {
      clearTimeout(this._factionBlurTimer);
      this._factionBlurTimer = null;
    }
  }

  _onNameInput(value: string) {
    this._fName = value.slice(0, PLAYER_NAME_MAX);
    if (this._checkTimer) clearTimeout(this._checkTimer);
    this._checkTimer = setTimeout(() => this._checkName(this._fName), 300);
  }

  _checkName(name: string) {
    const trimmed = name.trim();
    if (!trimmed) {
      this._nameStatus = "";
      return;
    }
    const needle = trimmed.toLowerCase();
    const editingId = this._editId ? String(this._editId) : "";
    const clash = this._roster.find(
      (p) =>
        (p.name || "").trim().toLowerCase() === needle &&
        (!editingId || String(p.id ?? "") !== editingId)
    );
    this._nameStatus = clash ? "taken" : "available";
  }

  _filteredRoster(): RegPlayer[] {
    const term = this._search.trim().toLowerCase();
    if (!term) return this._roster;
    return this._roster.filter(
      (p) =>
        String(p.id ?? "")
          .toLowerCase()
          .includes(term) ||
        String(p.name ?? "")
          .toLowerCase()
          .includes(term) ||
        String(p.pdn_code ?? "")
          .toLowerCase()
          .includes(term) ||
        String(p.email ?? "")
          .toLowerCase()
          .includes(term)
    );
  }

  _teamOf(p: RegPlayer): string {
    const name = (p.team_name || "").trim();
    if (name) return name;
    if (p.team_id) return String(p.team_id);
    return "Unassigned";
  }

  _activeOf(p: RegPlayer): string {
    return p.active === false ? "Inactive" : "Active";
  }

  _formatCreated(value?: string): string {
    if (!value) return "";
    try {
      const d = new Date(value);
      if (Number.isNaN(d.getTime())) return value;
      return d.toLocaleString();
    } catch {
      return value;
    }
  }

  _activeLabel(): string {
    const fromActive = (this._activeEvent?.name || "").trim();
    if (fromActive) return fromActive;
    if (this._activeEventId) {
      return this._activeEventId;
    }
    return "None";
  }

  override async _boot() {
    await this._sync.start(this.hass);
  }

  /** True when the roster loaded. What does not load keeps what it had. */
  async _loadAll(): Promise<boolean> {
    const [loaded] = await Promise.all([
      this._followRoster(),
      this._loadActiveEvent(),
      this._loadPosters(),
    ]);
    await this._loadTeams();
    await this._loadCatalog();
    return loaded;
  }

  async _loadTeams() {
    try {
      const result = await this.hass!.callWS<{
        teams?: RegTeam[];
        event_id?: string | null;
      }>({
        type: "registration/get_teams",
        event_id: this._activeEventId || undefined,
      });
      this._teams = result?.teams ?? [];
    } catch (_) {
      // Keep the teams already shown.
    }
  }

  async _loadCatalog() {
    const prevEvent = this._catalog?.event_id || null;
    try {
      const result = await this.hass!.callWS<AffCatalog>({
        type: "game_master/get_affiliation_catalog",
      });
      const next: AffCatalog = {
        event_id: result?.event_id ?? null,
        categories: result?.categories ?? [],
      };
      const eventChanged =
        Boolean(prevEvent) &&
        Boolean(next.event_id) &&
        String(prevEvent) !== String(next.event_id);
      this._catalog = next;
      if (eventChanged) {
        this._editPrevAff = {};
        if (!this._editId) this._applyCreateDefaults();
      } else if (!this._editId && Object.keys(this._fAffByCat).length === 0) {
        this._applyCreateDefaults();
      }
    } catch (_) {
      // Keep the categories already shown; someone may be filling in the form.
    }
  }

  async _loadPosters() {
    try {
      const headers: Record<string, string> = { "cache-control": "no-store" };
      if (this._token()) headers.Authorization = `Bearer ${this._token()}`;
      const q = this._activeEventId
        ? `?event_id=${encodeURIComponent(this._activeEventId)}`
        : "";
      const resp = await fetch(`/api/gbn/proxy/api/posters${q}`, {
        headers,
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!resp.ok) return;
      const list = await resp.json();
      if (!Array.isArray(list)) return;
      const map: Record<string, RegPoster> = {};
      for (const p of list) {
        const id = String(p.player_id || "");
        if (id) map[id] = p;
      }
      this._postersByPlayer = map;
    } catch (_) {
      // GBN may not be installed yet — roster still works without posters.
    }
  }

  /**
   * Follow the roster Home Assistant refreshes from MCS, so players created or
   * changed anywhere else show here too. Run again on every return to the page.
   */
  async _followRoster(): Promise<boolean> {
    const turn = ++this._rosterTurn;
    this._dropRoster();
    try {
      const unsub = await this.hass!.connection.subscribeMessage(
        (msg) => {
          if (turn === this._rosterTurn) this._showRoster(msg as { players?: RegPlayer[] });
        },
        { type: "registration/subscribe_roster" }
      );
      if (turn === this._rosterTurn) this._rosterUnsub = unsub;
      else unsub();
      return true;
    } catch (err) {
      // An older try: the newer one answers for both.
      if (turn !== this._rosterTurn) return true;
      this._feedback(ROSTER_ERROR + this._formatErr(err), "err");
      return false;
    }
  }

  /** Leave the roster subscription. The connection it was on may be gone already. */
  _dropRoster() {
    const unsub = this._rosterUnsub;
    this._rosterUnsub = null;
    void (async () => unsub?.())().catch(() => {});
  }

  _showRoster(result: { players?: RegPlayer[] } | null) {
    this._roster = result?.players ?? [];
    if (this._fName.trim()) this._checkName(this._fName);
    if (this._feedbackMsg.startsWith(ROSTER_ERROR)) this._clearFeedback();
  }

  async _loadRoster(): Promise<boolean> {
    try {
      this._showRoster(
        await this.hass!.callWS<{ players?: RegPlayer[] }>({
          type: "registration/get_roster",
        })
      );
      return true;
    } catch (err) {
      this._feedback(ROSTER_ERROR + this._formatErr(err), "err");
      return false;
    }
  }

  async _loadActiveEvent() {
    try {
      const result = await this.hass!.callWS<{
        active_event_id?: string | null;
        event?: RegEvent | null;
      }>({ type: "registration/get_active_event" });
      this._activeEventId = result?.active_event_id ?? null;
      this._activeEvent = result?.event ?? null;
    } catch (_) {
      // Keep the event already shown.
    }
  }

  _posterCell(player: RegPlayer) {
    const html = window.McPanel.html;
    const poster = this._postersByPlayer[String(player.id)] || null;
    if (!poster) {
      return "—";
    }
    const href = poster.poster_url || "";
    const video = poster.video_url || "";
    if (video) {
      return html`<a href=${href} target="_blank" rel="noopener" title="Open poster">
        <video class="poster-thumb" src=${video} muted playsinline></video>
        open
      </a>`;
    }
    return html`<a href=${href} target="_blank" rel="noopener">open</a>`;
  }

  _openFactionMenu(catId: string) {
    if (this._factionBlurTimer) {
      clearTimeout(this._factionBlurTimer);
      this._factionBlurTimer = null;
    }
    this._factionOpenId = catId;
  }

  _scheduleCloseFactionMenu(catId: string) {
    if (this._factionBlurTimer) clearTimeout(this._factionBlurTimer);
    this._factionBlurTimer = setTimeout(() => {
      if (this._factionOpenId === catId) this._factionOpenId = "";
      this._factionBlurTimer = null;
    }, 150);
  }

  /** Dropdown (or Faction combobox) for one category — one selection each. */
  _affField(
    cat: AffCategory,
    value: string,
    onChange: (v: string) => void
  ) {
    const html = window.McPanel.html;
    const choices = cat.affiliations || [];
    const label = cat.name || "Affiliation";
    if (isFactionCategory(cat.name)) {
      const open = this._factionOpenId === cat.id;
      const filtered = filterChoices(choices, value);
      const exact = findChoiceExact(choices, value);
      const typed = (value || "").trim();
      const showCreateHint = Boolean(typed) && !exact;
      return html`
        <label for=${`aff-${cat.id}`}>${label}</label>
        <div class="combo">
          <input
            id=${`aff-${cat.id}`}
            type="text"
            autocomplete="off"
            role="combobox"
            aria-expanded=${open ? "true" : "false"}
            aria-autocomplete="list"
            placeholder=${choices.length
              ? "Click to pick or type a new faction…"
              : "Type a new faction…"}
            .value=${value}
            @focus=${() => this._openFactionMenu(cat.id)}
            @click=${() => this._openFactionMenu(cat.id)}
            @input=${(e: Event) => {
              onChange((e.target as HTMLInputElement).value);
              this._openFactionMenu(cat.id);
            }}
            @keydown=${(e: KeyboardEvent) => {
              if (e.key === "Escape") this._factionOpenId = "";
              if (e.key === "ArrowDown") this._openFactionMenu(cat.id);
            }}
            @blur=${() => this._scheduleCloseFactionMenu(cat.id)}
          />
          ${open
            ? html`<ul class="combo-menu" role="listbox">
                ${filtered.length === 0 && !showCreateHint
                  ? html`<li class="note">
                      ${choices.length
                        ? "No matching factions"
                        : "No factions yet — type a name to create one"}
                    </li>`
                  : filtered.map(
                      (c) => html`<li
                        role="option"
                        class=${exact?.id === c.id ? "active" : ""}
                        @mousedown=${(e: Event) => {
                          e.preventDefault();
                          onChange(c.name || "");
                          this._factionOpenId = "";
                        }}
                      >
                        ${c.name}
                      </li>`
                    )}
                ${showCreateHint
                  ? html`<li class="note">
                      Press Create/Save to add "${typed}" as a new faction
                    </li>`
                  : ""}
              </ul>`
            : ""}
        </div>
      `;
    }
    const active = findChoiceExact(choices, value)?.name || "";
    return html`
      <label for=${`aff-${cat.id}`}>${label}</label>
      ${choices.length === 0
        ? html`<p class="hint">No choices yet. Add them in Game Master.</p>`
        : html`<select
            id=${`aff-${cat.id}`}
            @change=${(e: Event) => {
              onChange((e.target as HTMLSelectElement).value);
            }}
          >
            ${options(active, [
              ["", "Select…"],
              ...choices.map((c): [string, string] => [
                c.name || "",
                c.name || "",
              ]),
            ])}
          </select>`}
    `;
  }

  _affiliationChips(affiliations: PlayerAffiliation[] | undefined) {
    const html = window.McPanel.html;
    const rows = (affiliations || []).filter((a) =>
      (a.affiliation_name || "").trim()
    );
    if (!rows.length) return "—";
    return html`${rows.map(
      (a) => html`<span class="aff"
        ><span>${(a.category_name || "Category").trim()}</span> ${(
          a.affiliation_name || ""
        ).trim()}</span
      >`
    )}`;
  }

  async _syncNow() {
    try {
      await this.hass!.callService("registration", "sync_now", {});
      this._feedback("Syncing…", "ok");
      setTimeout(async () => {
        await this._loadAll();
      }, 800);
    } catch (err) {
      this._feedback("Sync failed: " + this._formatErr(err), "err");
    }
  }

  _beginEdit(p: RegPlayer) {
    this._editId = String(p.id ?? "");
    this._fName = (p.name || "").slice(0, PLAYER_NAME_MAX);
    this._fEmail = p.email || "";
    this._editTeamId = p.team_id ? String(p.team_id) : "";
    this._editActive = p.active !== false;
    this._nameStatus = "";
    const map: Record<string, string> = {};
    const prev: Record<string, string> = {};
    for (const cat of this._catalog.categories || []) {
      const assigned = playerAssignmentForCategory(p.affiliations, cat);
      map[cat.id] = assigned;
      const match = findChoiceExact(cat.affiliations || [], assigned);
      if (match) prev[cat.id] = match.id;
    }
    this._fAffByCat = map;
    this._editPrevAff = prev;
    this._checkName(this._fName);
  }

  _cancelEdit() {
    this._clearForm();
  }

  async _saveEdit() {
    if (!this._editId) return;
    const name = this._fName.trim();
    if (!name) {
      this._feedback("Enter a name", "warn");
      return;
    }
    if (name.length > PLAYER_NAME_MAX) {
      this._feedback(`Name must be at most ${PLAYER_NAME_MAX} characters`, "warn");
      return;
    }
    this._checkName(name);
    if (this._nameStatus === "taken") {
      this._feedback("Pick an unused name", "warn");
      return;
    }
    const payload: Record<string, unknown> = {
      player_id: this._editId,
      name,
      active: this._editActive,
    };
    const email = this._fEmail.trim();
    if (email) payload.email = email;
    else payload.clear_email = true;
    if (this._editTeamId) payload.team_id = this._editTeamId;
    else payload.clear_team = true;
    try {
      const affiliations = await this._resolveAffiliationsPayload(
        { ...this._fAffByCat },
        this._editPrevAff
      );
      if (Object.keys(affiliations).length) {
        payload.affiliations = affiliations;
      }
      await this.hass!.callService("registration", "update_player", payload);
      this._feedback(`Updated ${name}`, "ok");
      this._clearForm();
      await this.hass!.callService("registration", "sync_now", {});
      await this._loadRoster();
      await this._loadCatalog();
      if (!this._editId) this._applyCreateDefaults();
    } catch (err) {
      this._feedback("Update failed: " + this._formatErr(err), "err");
    }
  }

  async _deactivatePlayer(p: RegPlayer) {
    const id = String(p.id ?? "");
    if (!id) return;
    const label = p.name || id;
    if (!window.confirm(`Deactivate ${label}? They stay on the roster as inactive.`)) {
      return;
    }
    try {
      await this.hass!.callService("registration", "delete_player", {
        player_id: id,
      });
      this._feedback(`Deactivated ${label}`, "ok");
      if (this._editId === id) this._cancelEdit();
      await this.hass!.callService("registration", "sync_now", {});
      await this._loadRoster();
    } catch (err) {
      this._feedback("Deactivate failed: " + this._formatErr(err), "err");
    }
  }

  /** Create the player; `assign` also writes them to what is on the desk. */
  async _savePlayer(assign: "" | "PDN" | "band and PDN" = "") {
    if (this._saving) return;
    this._saving = true;
    try {
      await this._createPlayer(assign ? this._desk : null, assign);
    } finally {
      this._saving = false;
    }
  }

  async _createPlayer(desk: DeskSession | null, target: string) {
    const payload = this._formPayload();
    if (!payload.name) {
      this._feedback("Enter a name", "warn");
      return;
    }
    if (payload.name.length > PLAYER_NAME_MAX) {
      this._feedback(`Name must be at most ${PLAYER_NAME_MAX} characters`, "warn");
      return;
    }
    this._checkName(payload.name);
    if (this._nameStatus === "taken") {
      this._feedback("Pick an unused name", "warn");
      return;
    }
    if (!this._activeEventId) {
      this._feedback(
        "No active event. Create or set one in Game Master",
        "err"
      );
      return;
    }
    const held = desk?.scan?.current_event ? desk.scan.player_code : "";
    if (held) {
      const holder = this._livePlayers().find((p) => p.pdn_code === held)?.name;
      const who = holder ? `${holder} (${held})` : `player ${held}`;
      if (!window.confirm(`This band is registered to ${who}. Replace it?`)) return;
    }
    try {
      const affiliations = await this._resolveAffiliationsPayload({
        ...this._fAffByCat,
      });
      if (Object.keys(affiliations).length) {
        payload.affiliations = affiliations;
      }
      if (desk?.scan) {
        const made = await this.hass!.callWS<{
          name: string;
          pdn_code: string;
          error: string;
        }>({
          type: "registration/create_and_write",
          session_id: desk.id,
          scan_id: desk.scan.scan_id,
          player: payload,
          write_band: target !== "PDN",
        });
        this._highlightName = made.name;
        this._clearForm();
        const who = `Registered ${made.name} — PDN ${made.pdn_code || "unknown"}`;
        if (made.error) {
          this._feedback(
            `${who}, but not written to the ${target}: ${made.error}. Write the code from Band station.`,
            "warn"
          );
          const station = this.renderRoot.querySelector("mc-band-desk") as
            | (Element & { offer(code: string): void })
            | null;
          station?.offer(made.pdn_code);
        } else {
          this._feedback(`${who}. Writing the ${target}.`, "ok");
        }
        await this._loadRoster();
        return;
      }
      await this.hass!.callService("registration", "register_player", payload);
      this._highlightName = payload.name;
      this._feedback(`Registered ${payload.name}`, "ok");
      this._clearForm();
      await this.hass!.callService("registration", "sync_now", {});
      await this._loadRoster();
      await this._loadCatalog();
      if (!this._editId) this._applyCreateDefaults();
      const match = this._roster.find(
        (p) =>
          (p.name || "").trim().toLowerCase() ===
          this._highlightName.trim().toLowerCase()
      );
      if (match?.pdn_code) {
        this._feedback(
          `Registered ${match.name} — PDN ${match.pdn_code}`,
          "ok"
        );
      }
    } catch (err) {
      const msg = this._formatErr(err);
      this._feedback("Register failed: " + msg, "err");
    }
  }

  _formCard() {
    const html = window.McPanel.html;
    const cats = this._catalog.categories || [];
    const editing = Boolean(this._editId);
    const [blocker, pdnBlocker] = this._blockers;
    return html`<section class="card side" aria-label="Player form">
      <div class="event">
        <div class="card-header">Active event</div>
        <b>${this._activeLabel()}</b>
        <p class="hint">
          ${this._activeEventId
            ? "Change it in Game Master."
            : "Create or set one in Game Master before registering players."}
        </p>
      </div>

      <div class="card-header">${editing ? "Edit player" : "Register player"}</div>
      <label for="f-name">Name</label>
      <input
        id="f-name"
        type="text"
        maxlength=${PLAYER_NAME_MAX}
        autocomplete="off"
        .value=${this._fName}
        @input=${(e: Event) => {
          this._onNameInput((e.target as HTMLInputElement).value);
        }}
      />
      <p class="name-status ${this._nameStatus}" role="status">
        ${this._nameStatus === "available"
          ? "Name is available"
          : this._nameStatus === "taken"
            ? "Name is already in use"
            : html`<span class="hint">Up to ${PLAYER_NAME_MAX} characters</span>`}
      </p>
      <label for="f-email">Email (optional)</label>
      <input
        id="f-email"
        type="email"
        autocomplete="off"
        .value=${this._fEmail}
        @input=${(e: Event) => {
          this._fEmail = (e.target as HTMLInputElement).value;
        }}
      />
      ${editing
        ? html`<label for="f-team">Team</label>
            <select
              id="f-team"
              @change=${(e: Event) => {
                this._editTeamId = (e.target as HTMLSelectElement).value;
              }}
            >
              ${options(this._editTeamId, [
                ["", "Unassigned"],
                ...this._teams.map((t): [string, string] => [
                  String(t.id ?? ""),
                  t.name || String(t.id ?? ""),
                ]),
              ])}
            </select>`
        : ""}
      ${cats.map((cat) =>
        this._affField(cat, this._fAffByCat[cat.id] || "", (v) => {
          this._fAffByCat = { ...this._fAffByCat, [cat.id]: v };
        })
      )}
      ${cats.length === 0
        ? html`<p class="hint">
            No affiliation categories yet. Add them in Game Master.
          </p>`
        : ""}
      ${editing
        ? html`<label class="check">
            <input
              type="checkbox"
              .checked=${this._editActive}
              @change=${(e: Event) => {
                this._editActive = (e.target as HTMLInputElement).checked;
              }}
            />
            Active registration
          </label>`
        : ""}
      <div class="actions">
        ${editing
          ? html`<button class="btn-primary" @click=${() => this._saveEdit()}>
                Save player
              </button>
              <button class="btn-ghost" @click=${() => this._cancelEdit()}>
                Cancel
              </button>`
          : html`<div class="create">
              <button
                class="btn-primary create-main"
                ?disabled=${this._saving}
                @click=${() => this._savePlayer()}
              >
                Create player
              </button>
              <button
                class="btn-secondary"
                title="Create the player and write them to the band and PDN on the band station"
                ?disabled=${this._saving || Boolean(blocker)}
                @click=${() => this._savePlayer("band and PDN")}
              >
                + Band &amp; PDN
              </button>
              <button
                class="btn-secondary"
                title="Create the player and write them to the PDN alone"
                ?disabled=${this._saving || Boolean(pdnBlocker)}
                @click=${() => this._savePlayer("PDN")}
              >
                + PDN only
              </button>
            </div>`}
      </div>
      ${editing
        ? ""
        : html`<p class="hint">
            ${blocker && blocker === pdnBlocker
              ? `To assign: ${blocker}`
              : !blocker
                ? "The band and PDN are ready. For the PDN only, lift the band."
                : pdnBlocker
                  ? `For a band and PDN: ${blocker} For a PDN only: ${pdnBlocker}`
                  : `The PDN is ready. For a band too: ${blocker}`}
          </p>`}
    </section>`;
  }

  _rosterRow(p: RegPlayer) {
    const html = window.McPanel.html;
    const active = p.active !== false;
    const name = (p.name || "").trim().toLowerCase();
    const selected = this._editId
      ? this._editId === String(p.id ?? "")
      : Boolean(name) && name === this._highlightName.trim().toLowerCase();
    return html`<tr
      class="${selected ? "selected" : ""} ${active ? "" : "inactive"}"
    >
      <td>
        ${p.name ?? ""}
        ${p.email ? html`<div class="nav-note">${p.email}</div>` : ""}
      </td>
      <td>${p.pdn_code ?? "—"}</td>
      <td>${this._teamOf(p)}</td>
      <td class="wide">${this._affiliationChips(p.affiliations)}</td>
      <td>
        <span class="status">
          <span class="dot ${active ? "online" : "unknown"}"></span>
          ${this._activeOf(p)}
        </span>
      </td>
      <td>${this._formatCreated(p.created_at)}</td>
      <td>${this._posterCell(p)}</td>
      <td>
        <div class="inline">
          <button class="btn-ghost" @click=${() => this._beginEdit(p)}>Edit</button>
          <button
            class="btn-danger"
            title="Keeps the player on the roster as inactive"
            ?disabled=${!active}
            @click=${() => this._deactivatePlayer(p)}
          >
            Deactivate
          </button>
        </div>
      </td>
    </tr>`;
  }

  /** Keep the band station's session; redraw only when a blocker changes. */
  _onDesk(desk: DeskSession | null) {
    this._desk = desk;
    const blockers: [string, string] = [
      assignBlocker(desk, true),
      assignBlocker(desk, false),
    ];
    // Redraw the panel only when what it shows changes, not on every scan.
    if (blockers.some((b, i) => b !== this._blockers[i])) this._blockers = blockers;
  }

  /** Active players in the active event (every event when none is set). */
  _livePlayers() {
    const eventId = this._activeEventId ? String(this._activeEventId) : "";
    return this._roster.filter(
      (p) => p.active !== false && (!eventId || !p.event_id || String(p.event_id) === eventId)
    );
  }

  _statsRow() {
    const html = window.McPanel.html;
    const live = this._livePlayers();
    let bounty = 0;
    let hunter = 0;
    for (const p of live) {
      const role = playerRole(p);
      if (role === "bounty") bounty += 1;
      else if (role === "hunter") hunter += 1;
    }
    const sides = bounty + hunter;
    const pct = (n: number) => (sides ? Math.round((n / sides) * 100) : 0);
    const gap = Math.abs(bounty - hunter);
    const lead = !sides
      ? "No bounties or hunters yet"
      : gap === 0
        ? "Even"
        : `${bounty > hunter ? "Bounties" : "Hunters"} lead by ${gap}`;
    const other = live.length - sides;
    return html`<div class="stats">
      <section class="card">
        <div class="card-header">Players live</div>
        <b class="stat-value">${live.length}</b>
        <p class="hint">
          ${this._activeEventId ? `Active in ${this._activeLabel()}` : "Active, all events"}
        </p>
      </section>
      <section class="card">
        <div class="card-top">
          <div class="card-header">Bounties vs Hunters</div>
          <span class="hint">${lead}${other ? ` · ${other} without a side` : ""}</span>
        </div>
        <div class="meter-labels">
          <span><span class="swatch bounty"></span>Bounties <b>${bounty}</b> · ${pct(bounty)}%</span>
          <span>${pct(hunter)}% · <b>${hunter}</b> Hunters<span class="swatch hunter" style="margin:0 0 0 6px"></span></span>
        </div>
        <div
          class="meter"
          role="img"
          aria-label=${`Bounties ${bounty} (${pct(bounty)}%), Hunters ${hunter} (${pct(hunter)}%)`}
        >
          ${sides
            ? html`<div class="seg bounty" style="flex-grow:${bounty}" title=${`Bounties: ${bounty} (${pct(bounty)}%)`}></div>
                <div class="seg hunter" style="flex-grow:${hunter}" title=${`Hunters: ${hunter} (${pct(hunter)}%)`}></div>`
            : ""}
          <div class="meter-mid"></div>
        </div>
      </section>
    </div>`;
  }

  override render() {
    const html = window.McPanel.html;
    const count = this._roster.length;
    const filtered = this._filteredRoster();
    const loadFailed =
      !this.hass ||
      (this._feedbackKind === "err" &&
        this._feedbackMsg.startsWith(ROSTER_ERROR));

    return html`
      <div class="wrap">
        <header class="page-header">
          <h1>Registration</h1>
          <div class="header-actions">
            ${this._feedbackTemplate()}
            <button class="btn btn-secondary" @click=${() => this._syncNow()}>
              Sync Now
            </button>
          </div>
        </header>
        ${this._statsRow()}
        <mc-band-desk
          .hass=${this.hass}
          .players=${this._livePlayers()}
          @mc-desk=${(e: CustomEvent<DeskSession | null>) => this._onDesk(e.detail)}
        ></mc-band-desk>
        <div class="layout">
          ${this._formCard()}
          <main class="main">
            <section class="card">
              <div class="card-top">
                <div class="card-header">Players</div>
                <span class="hint">
                  ${this._search.trim()
                    ? `${filtered.length} of ${count}`
                    : `${count} registered`}
                </span>
              </div>
              <div class="card-body">
                <input
                  id="search"
                  type="search"
                  placeholder="Search by name, PDN or email"
                  aria-label="Search players"
                  .value=${this._search}
                  @input=${(e: Event) => {
                    this._search = (e.target as HTMLInputElement).value;
                  }}
                />
                ${filtered.length === 0
                  ? html`<p class="empty">
                      ${loadFailed && count === 0
                        ? "Could not load the roster."
                        : count === 0
                          ? "No players yet. Register the first one on the left."
                          : "No players match your search."}
                    </p>`
                  : html`<div class="roster">
                      <table>
                        <thead>
                          <tr>
                            <th>Player</th>
                            <th>PDN</th>
                            <th>Team</th>
                            <th>Affiliations</th>
                            <th>Status</th>
                            <th>Created</th>
                            <th>Poster</th>
                            <th></th>
                          </tr>
                        </thead>
                        <tbody>
                          ${filtered.map((p) => this._rosterRow(p))}
                        </tbody>
                      </table>
                    </div>`}
              </div>
            </section>
          </main>
        </div>
      </div>
    `;
  }
}

customElements.define("registration-panel", RegistrationPanel);
