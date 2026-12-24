/// <reference path="../mc-panel/globals.d.ts" />
/**
 * Game Master panel — event management + gameplay controls via MCS → Central.
 *
 * Game Master owns event create / edit / set-active (Phase 1c).  Registration
 * is read-only for the active event (roster-gating only).
 *
 * Websocket:
 *  - game_master/get_events           (Phase 1c — moved from registration)
 *  - game_master/get_game_state
 *  - game_master/set_scoring, set_delayed_scores
 *  - game_master/get_affiliation_catalog
 *
 * HA services:
 *  - game_master.create_event / update_event / set_active_event
 *  - game_master.create_affiliation_category / rename_affiliation_category
 *  - game_master.create_affiliation / rename_affiliation
 *  - game_master.set_default_affiliation
 */

import { AffCatalog, AffCategory, emptyCatalog } from "../shared/affiliations";
import { heading, nav, options, withLayout } from "../shared/layout";

type GmEvent = {
  id?: string;
  name?: string;
  venue_name?: string | null;
  created_at?: string;
};

type GmScoring = {
  enabled?: boolean;
  started_at?: string | null;
};

type GmState = {
  active_event?: GmEvent | null;
  scoring?: GmScoring | null;
  accepting_delayed_scores?: boolean | null;
  server_time_utc?: string;
};

type NavTarget =
  | { type: "live" }
  | { type: "new-event" }
  | { type: "event"; id: string }
  | { type: "new-category" }
  | { type: "category"; id: string };

class GameMasterPanel extends window.McPanel.Base {
  static get properties() {
    return {
      ...super.properties,
      _state: { state: true },
      _busy: { state: true },
      _sel: { state: true },
      // Events
      _events: { state: true },
      _eventsReady: { state: true },
      _eventsDetail: { state: true },
      _evCreateName: { state: true },
      _evCreateVenue: { state: true },
      _evCreateSetActive: { state: true },
      _evEditName: { state: true },
      _evEditVenue: { state: true },
      // Affiliation catalog
      _catalog: { state: true },
      _catCreateName: { state: true },
      _choiceDrafts: { state: true },
      _renameCatName: { state: true },
      _renameChoiceKey: { state: true },
      _renameChoiceName: { state: true },
    };
  }

  declare _state: GmState | null;
  declare _busy: boolean;
  declare _sel: NavTarget;
  // Events
  declare _events: GmEvent[];
  declare _eventsReady: boolean;
  declare _eventsDetail: string;
  declare _evCreateName: string;
  declare _evCreateVenue: string;
  declare _evCreateSetActive: boolean;
  declare _evEditName: string;
  declare _evEditVenue: string;
  // Affiliation catalog
  declare _catalog: AffCatalog;
  declare _catCreateName: string;
  declare _choiceDrafts: Record<string, string>;
  declare _renameCatName: string;
  declare _renameChoiceKey: string;
  declare _renameChoiceName: string;

  constructor() {
    super();
    this._state = null;
    this._busy = false;
    this._sel = { type: "live" };
    this._events = [];
    this._eventsReady = false;
    this._eventsDetail = "";
    this._evCreateName = "";
    this._evCreateVenue = "";
    this._evCreateSetActive = true;
    this._evEditName = "";
    this._evEditVenue = "";
    this._catalog = emptyCatalog();
    this._catCreateName = "";
    this._renameCatName = "";
    this._choiceDrafts = {};
    this._renameChoiceKey = "";
    this._renameChoiceName = "";
  }

  static get styles() {
    return withLayout(
      super.styles,
      window.McPanel.css`
        .active-name {
          margin-top: 4px;
          font-size: 20px;
          color: var(--mc-accent);
          overflow-wrap: anywhere;
        }
        .toggle {
          display: flex;
          align-items: center;
          gap: 16px;
          padding: 12px 0;
          border-bottom: 1px solid var(--mc-border-subtle);
        }
        .toggle:last-child {
          border-bottom: 0;
        }
        .toggle .hint {
          display: block;
          margin-top: 4px;
        }
        .switch {
          position: relative;
          flex: none;
          width: 48px;
          height: 28px;
          margin: 0;
        }
        .switch input {
          position: absolute;
          opacity: 0;
        }
        .slider {
          position: absolute;
          inset: 0;
          cursor: pointer;
          background: var(--disabled-color, #3a4a52);
          border-radius: 28px;
          transition: 0.2s;
        }
        .slider::before {
          content: "";
          position: absolute;
          left: 3px;
          top: 3px;
          width: 22px;
          height: 22px;
          background: #fff;
          border-radius: 50%;
          transition: 0.2s;
        }
        .switch input:checked + .slider {
          background: var(--mc-accent);
        }
        .switch input:checked + .slider::before {
          transform: translateX(20px);
        }
        .switch input:focus-visible + .slider {
          outline: 2px solid var(--mc-accent);
          outline-offset: 2px;
        }
        .switch input:disabled + .slider {
          opacity: 0.45;
          cursor: not-allowed;
        }
      `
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

  override async _boot() {
    await this._refresh();
  }

  /** Pass quiet after an action so its own message is not replaced. */
  async _refresh(quiet = false) {
    this._busy = true;
    try {
      const result = await this.hass!.callWS<GmState>({
        type: "game_master/get_game_state",
      });
      this._state = result || {};
      if (!quiet) this._feedback("Game state refreshed", "ok");
    } catch (err) {
      this._state = null;
      this._feedback("Could not load game state: " + this._formatErr(err), "err");
    } finally {
      this._busy = false;
    }
    await Promise.all([this._loadEvents(), this._loadCatalog()]);
  }

  _select(sel: NavTarget) {
    this._sel = sel;
    this._cancelRenames();
    if (sel.type === "event") {
      const ev = this._events.find((e) => String(e.id) === sel.id);
      this._evEditName = ev?.name || "";
      this._evEditVenue = ev?.venue_name || "";
    } else if (sel.type === "category") {
      const cat = this._catalog.categories.find((c) => String(c.id) === sel.id);
      this._renameCatName = cat?.name || "";
    }
  }

  // -------------------------------------------------------------------------
  // Events
  // -------------------------------------------------------------------------

  async _loadEvents() {
    try {
      const result = await this.hass!.callWS<{
        ready?: boolean;
        events?: GmEvent[];
        detail?: string | null;
      }>({ type: "game_master/get_events" });
      this._events = result?.events ?? [];
      this._eventsReady = Boolean(result?.ready);
      this._eventsDetail = result?.detail || "";
    } catch (err) {
      this._events = [];
      this._eventsReady = false;
      this._eventsDetail = this._formatErr(err);
    }
  }

  async _createEvent() {
    const name = this._evCreateName.trim();
    const venue = this._evCreateVenue.trim();
    const setActive = this._evCreateSetActive;
    if (!name) {
      this._feedback("Enter an event name", "warn");
      return;
    }
    this._busy = true;
    try {
      await this.hass!.callService("game_master", "create_event", {
        name,
        venue_name: venue,
        set_active: setActive,
      });
      this._feedback(
        setActive ? `Created and activated "${name}"` : `Created event "${name}"`,
        "ok"
      );
      this._evCreateName = "";
      this._evCreateVenue = "";
      const known = new Set(this._events.map((e) => String(e.id)));
      await this._refresh(true);
      const created = this._events.find((e) => !known.has(String(e.id)));
      this._select(
        created ? { type: "event", id: String(created.id) } : { type: "live" }
      );
    } catch (err) {
      this._feedback("Create event failed: " + this._formatErr(err), "err");
    } finally {
      this._busy = false;
    }
  }

  async _updateEvent(eventId: string) {
    const payload: {
      event_id: string;
      name?: string;
      venue_name?: string;
    } = { event_id: eventId };
    if (this._evEditName.trim()) payload.name = this._evEditName.trim();
    payload.venue_name = this._evEditVenue.trim() || "";
    this._busy = true;
    try {
      await this.hass!.callService("game_master", "update_event", payload);
      this._feedback("Event updated", "ok");
      await this._refresh(true);
    } catch (err) {
      this._feedback("Update event failed: " + this._formatErr(err), "err");
    } finally {
      this._busy = false;
    }
  }

  async _setActiveEvent(eventId: string) {
    this._busy = true;
    try {
      await this.hass!.callService("game_master", "set_active_event", {
        event_id: eventId,
      });
      this._feedback("Active event changed", "ok");
      await this._refresh(true);
    } catch (err) {
      this._feedback("Set active failed: " + this._formatErr(err), "err");
    } finally {
      this._busy = false;
    }
  }

  _text(
    label: string,
    value: string,
    set: (v: string) => void,
    onEnter?: () => void,
    placeholder = ""
  ) {
    const html = window.McPanel.html;
    return html`<label for=${label}>${label}</label>
      <input
        id=${label}
        type="text"
        autocomplete="off"
        placeholder=${placeholder}
        ?disabled=${this._busy}
        .value=${value}
        @input=${(e: Event) => set((e.target as HTMLInputElement).value)}
        @keydown=${(e: KeyboardEvent) => {
          if (e.key === "Enter") onEnter?.();
        }}
      />`;
  }

  _newEventView() {
    const html = window.McPanel.html;
    return html`${heading("New event")}
      <section class="card">
        <div class="card-header">Event details</div>
        <div class="card-body">
          ${this._text("Name", this._evCreateName, (v) => {
            this._evCreateName = v;
          })}
          ${this._text("Venue (optional)", this._evCreateVenue, (v) => {
            this._evCreateVenue = v;
          })}
          <label class="check" style="margin-top:8px">
            <input
              type="checkbox"
              .checked=${this._evCreateSetActive}
              ?disabled=${this._busy}
              @change=${(e: Event) => {
                this._evCreateSetActive = (e.target as HTMLInputElement).checked;
              }}
            />
            Make this the active event
          </label>
          <div class="row">
            <button
              class="btn-primary"
              ?disabled=${this._busy}
              @click=${() => this._createEvent()}
            >
              Create event
            </button>
          </div>
        </div>
      </section>`;
  }

  _eventView(ev: GmEvent) {
    const html = window.McPanel.html;
    const id = String(ev.id ?? "");
    const isActive = id === String(this._state?.active_event?.id || "");
    return html`${heading(ev.name || id, "", isActive ? "Active event" : "")}
      <div class="cols">
        <section class="card">
          <div class="card-header">Event details</div>
          <div class="card-body">
            ${this._text("Name", this._evEditName, (v) => {
              this._evEditName = v;
            })}
            ${this._text("Venue", this._evEditVenue, (v) => {
              this._evEditVenue = v;
            })}
            <div class="row">
              <button
                class="btn-primary"
                ?disabled=${this._busy}
                @click=${() => this._updateEvent(id)}
              >
                Save event
              </button>
            </div>
          </div>
        </section>
        <section class="card">
          <div class="card-header">Active event</div>
          <div class="card-body">
            <p class="hint">
              ${isActive
                ? "Players register and score in this event."
                : "Switching moves registration, scoring and posters to this event, and loads its affiliations."}
            </p>
            <button
              class="btn-primary"
              ?disabled=${this._busy || isActive}
              @click=${() => this._setActiveEvent(id)}
            >
              ${isActive ? "This event is active" : "Set active"}
            </button>
          </div>
        </section>
      </div>`;
  }

  // -------------------------------------------------------------------------
  // Affiliation catalog
  // -------------------------------------------------------------------------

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
      if (
        prevEvent &&
        next.event_id &&
        String(prevEvent) !== String(next.event_id)
      ) {
        this._choiceDrafts = {};
        this._cancelRenames();
      }
      this._catalog = next;
      const s = this._sel;
      if (s.type === "category" && !next.categories.some((c) => String(c.id) === s.id)) {
        this._sel = { type: "live" };
      }
    } catch (err) {
      this._catalog = emptyCatalog();
      this._feedback(
        "Could not load affiliation catalog: " + this._formatErr(err),
        "err"
      );
    }
  }

  _cancelRenames() {
    this._renameChoiceKey = "";
    this._renameChoiceName = "";
  }

  async _createCategory() {
    const name = this._catCreateName.trim();
    if (!name) {
      this._feedback("Enter a category name", "warn");
      return;
    }
    this._busy = true;
    try {
      await this.hass!.callService("game_master", "create_affiliation_category", {
        name,
      });
      this._catCreateName = "";
      await this._loadCatalog();
      this._feedback(`Created category ${name}`, "ok");
      const created = this._catalog.categories.find((c) => c.name === name);
      if (created) this._select({ type: "category", id: String(created.id) });
    } catch (err) {
      this._feedback("Create category failed: " + this._formatErr(err), "err");
    } finally {
      this._busy = false;
    }
  }

  async _saveCategoryRename(categoryId: string) {
    const name = this._renameCatName.trim();
    if (!name) {
      this._feedback("Enter a category name", "warn");
      return;
    }
    this._busy = true;
    try {
      await this.hass!.callService("game_master", "rename_affiliation_category", {
        category_id: categoryId,
        name,
      });
      await this._loadCatalog();
      this._feedback(`Renamed category to ${name}`, "ok");
    } catch (err) {
      this._feedback("Rename category failed: " + this._formatErr(err), "err");
    } finally {
      this._busy = false;
    }
  }

  async _createChoice(categoryId: string) {
    const name = (this._choiceDrafts[categoryId] || "").trim();
    if (!name) {
      this._feedback("Enter a choice name", "warn");
      return;
    }
    this._busy = true;
    try {
      await this.hass!.callService("game_master", "create_affiliation", {
        category_id: categoryId,
        name,
      });
      this._choiceDrafts = { ...this._choiceDrafts, [categoryId]: "" };
      await this._loadCatalog();
      this._feedback(`Created ${name}`, "ok");
    } catch (err) {
      this._feedback("Create affiliation failed: " + this._formatErr(err), "err");
    } finally {
      this._busy = false;
    }
  }

  async _saveChoiceRename(categoryId: string, affiliationId: string) {
    const name = this._renameChoiceName.trim();
    if (!name) {
      this._feedback("Enter a choice name", "warn");
      return;
    }
    this._busy = true;
    try {
      await this.hass!.callService("game_master", "rename_affiliation", {
        category_id: categoryId,
        affiliation_id: affiliationId,
        name,
      });
      this._cancelRenames();
      await this._loadCatalog();
      this._feedback(`Renamed to ${name}`, "ok");
    } catch (err) {
      this._feedback("Rename affiliation failed: " + this._formatErr(err), "err");
    } finally {
      this._busy = false;
    }
  }

  async _setDefault(categoryId: string, affiliationId: string) {
    this._busy = true;
    try {
      await this.hass!.callService("game_master", "set_default_affiliation", {
        category_id: categoryId,
        affiliation_id: affiliationId,
      });
      await this._loadCatalog();
      this._feedback(
        affiliationId ? "Default affiliation saved" : "Default affiliation cleared",
        "ok"
      );
    } catch (err) {
      this._feedback("Set default failed: " + this._formatErr(err), "err");
    } finally {
      this._busy = false;
    }
  }

  _newCategoryView() {
    const html = window.McPanel.html;
    const hasActive = Boolean(this._state?.active_event?.id);
    return html`${heading("New category")}
      <section class="card">
        <div class="card-header">Affiliation category</div>
        <div class="card-body">
          <p class="hint">
            Categories group the choices players pick at registration, such as an
            allegiance or a faction. They belong to the active event.
          </p>
          ${hasActive
            ? html`${this._text(
                  "Name",
                  this._catCreateName,
                  (v) => {
                    this._catCreateName = v;
                  },
                  () => void this._createCategory(),
                  "e.g. Allegiance"
                )}
                <div class="row">
                  <button
                    class="btn-primary"
                    ?disabled=${this._busy}
                    @click=${() => this._createCategory()}
                  >
                    Add category
                  </button>
                </div>`
            : html`<p class="hint">Set an active event first.</p>`}
        </div>
      </section>`;
  }

  _choiceRow(catId: string, choice: { id: string; name?: string }, isDefault: boolean) {
    const html = window.McPanel.html;
    const choiceId = String(choice.id);
    const key = `${catId}:${choiceId}`;
    if (this._renameChoiceKey === key) {
      return html`<div class="member">
        <input
          type="text"
          aria-label="New name"
          .value=${this._renameChoiceName}
          @input=${(e: Event) => {
            this._renameChoiceName = (e.target as HTMLInputElement).value;
          }}
          @keydown=${(e: KeyboardEvent) => {
            if (e.key === "Enter") void this._saveChoiceRename(catId, choiceId);
            if (e.key === "Escape") this._cancelRenames();
          }}
        />
        <button
          class="btn-primary"
          ?disabled=${this._busy}
          @click=${() => this._saveChoiceRename(catId, choiceId)}
        >
          Save
        </button>
        <button class="btn-ghost" @click=${() => this._cancelRenames()}>
          Cancel
        </button>
      </div>`;
    }
    return html`<div class="member">
      <span class="grow">${choice.name}</span>
      ${isDefault ? html`<span class="nav-note">Default</span>` : ""}
      <button
        class="btn-ghost"
        aria-label=${`Rename ${choice.name}`}
        ?disabled=${this._busy}
        @click=${() => {
          this._renameChoiceKey = key;
          this._renameChoiceName = choice.name || "";
        }}
      >
        Rename
      </button>
    </div>`;
  }

  _categoryView(cat: AffCategory) {
    const html = window.McPanel.html;
    const catId = String(cat.id);
    const choices = cat.affiliations || [];
    const defaultId = String(cat.default_affiliation_id || "");
    return html`${heading(cat.name || catId)}
      <section class="card">
        <div class="card-header">Choices (${choices.length})</div>
        <div class="card-body">
          ${choices.length
            ? choices.map((c) =>
                this._choiceRow(catId, c, defaultId === String(c.id))
              )
            : html`<span class="hint">No choices yet. Add the first one below.</span>`}
          <div class="inline" style="margin-top:14px">
            <input
              type="text"
              aria-label="New choice"
              placeholder="New choice, e.g. Helix Industries"
              .value=${this._choiceDrafts[catId] || ""}
              ?disabled=${this._busy}
              @input=${(e: Event) => {
                this._choiceDrafts = {
                  ...this._choiceDrafts,
                  [catId]: (e.target as HTMLInputElement).value,
                };
              }}
              @keydown=${(e: KeyboardEvent) => {
                if (e.key === "Enter") void this._createChoice(catId);
              }}
            />
            <button
              class="btn-primary"
              ?disabled=${this._busy}
              @click=${() => this._createChoice(catId)}
            >
              Add choice
            </button>
          </div>
        </div>
      </section>
      <div class="cols">
        <section class="card">
          <div class="card-header">Default for new players</div>
          <div class="card-body">
            <p class="hint">Filled in for you when registering a player.</p>
            <select
              aria-label="Default for new players"
              ?disabled=${this._busy || !choices.length}
              @change=${(e: Event) => {
                void this._setDefault(catId, (e.target as HTMLSelectElement).value);
              }}
            >
              ${options(defaultId, [
                ["", "None"],
                ...choices.map((c): [string, string] => [
                  String(c.id),
                  c.name || String(c.id),
                ]),
              ])}
            </select>
          </div>
        </section>
        <section class="card">
          <div class="card-header">Rename category</div>
          <div class="card-body inline">
            <input
              type="text"
              aria-label="Category name"
              ?disabled=${this._busy}
              .value=${this._renameCatName}
              @input=${(e: Event) => {
                this._renameCatName = (e.target as HTMLInputElement).value;
              }}
              @keydown=${(e: KeyboardEvent) => {
                if (e.key === "Enter") void this._saveCategoryRename(catId);
              }}
            />
            <button
              class="btn-ghost"
              ?disabled=${this._busy || this._renameCatName.trim() === (cat.name || "")}
              @click=${() => this._saveCategoryRename(catId)}
            >
              Rename
            </button>
          </div>
        </section>
      </div>`;
  }

  // -------------------------------------------------------------------------
  // Scoring toggles
  // -------------------------------------------------------------------------

  async _setScoring(enabled: boolean) {
    this._busy = true;
    try {
      await this.hass!.callWS({
        type: "game_master/set_scoring",
        enabled,
      });
      this._feedback(enabled ? "Game live, scoring on" : "Scoring off", "ok");
      await this._refresh(true);
    } catch (err) {
      this._feedback("Scoring update failed: " + this._formatErr(err), "err");
      this._busy = false;
    }
  }

  async _setDelayed(enabled: boolean) {
    this._busy = true;
    try {
      await this.hass!.callWS({
        type: "game_master/set_delayed_scores",
        enabled,
      });
      this._feedback(
        enabled ? "Delayed scores accepted" : "Delayed scores blocked",
        "ok"
      );
      await this._refresh(true);
    } catch (err) {
      this._feedback("Delayed scores update failed: " + this._formatErr(err), "err");
      this._busy = false;
    }
  }

  _formatTime(value?: string | null): string {
    if (!value) return "";
    try {
      const d = new Date(value);
      if (Number.isNaN(d.getTime())) return value;
      return d.toLocaleString();
    } catch {
      return value;
    }
  }

  _toggle(
    title: string,
    copy: string,
    on: boolean,
    enabled: boolean,
    set: (on: boolean) => void
  ) {
    const html = window.McPanel.html;
    return html`<div class="toggle">
      <div class="grow">
        ${title}
        <span class="hint">${copy}</span>
      </div>
      <span class="nav-note">${on ? "On" : "Off"}</span>
      <label class="switch">
        <input
          type="checkbox"
          aria-label=${title}
          .checked=${on}
          ?disabled=${!enabled}
          @change=${(e: Event) => {
            const input = e.target as HTMLInputElement;
            const wanted = input.checked;
            // Show the confirmed state; it moves once the server accepts.
            input.checked = on;
            set(wanted);
          }}
        />
        <span class="slider"></span>
      </label>
    </div>`;
  }

  _liveView() {
    const html = window.McPanel.html;
    const state = this._state;
    const ev = state?.active_event;
    const scoringOn = Boolean(state?.scoring?.enabled);
    const canToggle = Boolean(ev?.id) && !this._busy;
    return html`${heading(
        "Live game",
        "",
        state?.server_time_utc
          ? `Server time ${this._formatTime(state.server_time_utc)}`
          : ""
      )}
      <section class="card">
        <div class="card-header">Active event</div>
        <div class="card-body">
          ${ev?.id
            ? html`<div class="active-name">${(ev.name || "").trim() || ev.id}</div>
                <p class="hint">
                  ${[
                    (ev.venue_name || "").trim(),
                    scoringOn && state?.scoring?.started_at
                      ? `Scoring since ${this._formatTime(state.scoring.started_at)}`
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <button
                  class="btn-ghost"
                  @click=${() => this._select({ type: "event", id: String(ev.id) })}
                >
                  View event
                </button>`
            : html`<p class="hint">
                  No active event. Pick one on the left and set it active, or
                  create a new one.
                </p>
                <button
                  class="btn-primary"
                  @click=${() => this._select({ type: "new-event" })}
                >
                  New event
                </button>`}
        </div>
      </section>
      <section class="card">
        <div class="card-header">Gameplay</div>
        <div class="card-body">
          ${this._toggle(
            "Game live",
            "Turns scoring on or off for the active event.",
            scoringOn,
            canToggle,
            (on) => void this._setScoring(on)
          )}
          ${this._toggle(
            "Accept delayed scores",
            "When off, matches from closed scoring periods are saved as delayed_scores_disabled.",
            Boolean(state?.accepting_delayed_scores),
            canToggle,
            (on) => void this._setDelayed(on)
          )}
        </div>
      </section>
      <section class="card">
        <div class="card-header">Coming later</div>
        <div class="card-body hint">
          Hours of operation and special events are waiting on Central.
        </div>
      </section>`;
  }

  _nav(name: string, sel: NavTarget, note = "") {
    const active = JSON.stringify(sel) === JSON.stringify(this._sel);
    return nav(name, active, () => this._select(sel), { note });
  }

  _sidebar() {
    const html = window.McPanel.html;
    const activeId = String(this._state?.active_event?.id || "");
    const cats = this._catalog.categories || [];
    return html`<nav class="card side" aria-label="Game Master">
      ${this._nav(
        "Live game",
        { type: "live" },
        this._state?.scoring?.enabled ? "Scoring on" : "Scoring off"
      )}
      <div class="side-title"><span>Events</span></div>
      ${this._events.map((ev) => {
        const id = String(ev.id ?? "");
        return this._nav(
          ev.name || id,
          { type: "event", id },
          id === activeId ? "Active" : ""
        );
      })}
      ${!this._eventsReady && this._eventsDetail
        ? html`<p class="hint">${this._eventsDetail}</p>`
        : ""}
      ${this._nav("+ New event", { type: "new-event" })}
      <div class="side-title"><span>Affiliations</span></div>
      ${cats.map((cat) => {
        const n = (cat.affiliations || []).length;
        return this._nav(
          cat.name || String(cat.id),
          { type: "category", id: String(cat.id) },
          `${n} ${n === 1 ? "choice" : "choices"}`
        );
      })}
      ${this._nav("+ New category", { type: "new-category" })}
    </nav>`;
  }

  _mainView() {
    const s = this._sel;
    if (s.type === "new-event") return this._newEventView();
    if (s.type === "new-category") return this._newCategoryView();
    if (s.type === "event") {
      const ev = this._events.find((e) => String(e.id) === s.id);
      if (ev) return this._eventView(ev);
      return window.McPanel.html`${heading("Event")}
        <p class="hint">This event is not in the current event list. Try Refresh.</p>`;
    }
    if (s.type === "category") {
      const cat = this._catalog.categories.find((c) => String(c.id) === s.id);
      if (cat) return this._categoryView(cat);
    }
    return this._liveView();
  }

  override render() {
    const html = window.McPanel.html;
    return html`
      <div class="wrap">
        <header class="page-header">
          <h1>Game Master</h1>
          <div class="header-actions">
            ${this._feedbackTemplate()}
            <button
              class="btn btn-secondary"
              ?disabled=${this._busy}
              @click=${() => this._refresh()}
            >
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

customElements.define("game-master-panel", GameMasterPanel);
