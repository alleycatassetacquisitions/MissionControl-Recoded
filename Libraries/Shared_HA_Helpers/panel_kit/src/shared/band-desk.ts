/// <reference path="../mc-panel/globals.d.ts" />
/**
 * Band desk — one operator's registration station, inside the Registration panel.
 *
 * Shows the band on the station's reader and the PDN on its cable as they change,
 * writes a player to them, and clears a band. The desk session lives in Home Assistant;
 * this browser only remembers which one it is showing, so a reload returns to it.
 *
 * Websocket (all in Registration):
 *  - registration/subscribe_stations → stations, sessions and this desk's band
 *  - registration/start_session | end_session | assign_station | write_band | clear_band
 *  - registration/create_and_write is the Registration panel's, beside this desk
 */

import { comboStyles } from "./combo";
import { options, withLayout } from "./layout";
import { StaySynced } from "./stay-synced";

type Scan = {
  scan_id: number;
  band_id: string;
  player_code: string;
  current_event: boolean;
  unreadable: boolean;
  /** "absent", "no_player" or "has_player". Absent also means not ready yet. */
  pdn_state: string;
  pdn_mac: string;
  pdn_code: string;
};
type Station = {
  id: string;
  label?: string;
  presence?: string;
  session_id?: string | null;
};
type Session = { id: string; label: string; station: string | null };
export type DeskSession = Session & {
  presence: string | null;
  scan: Scan | null;
  write: {
    scan_id: number;
    player_code: string;
    /** False when there was no band: only the PDN gets the player. */
    write_band: boolean;
    write_pdn: boolean;
    /** Started by Registration itself, from a band registered in this event. */
    auto: boolean;
    /** Takes the code off the band; player_code is empty. */
    clear: boolean;
    state: string;
    error: string;
  } | null;
};
type State = {
  ready: boolean;
  stations: Station[];
  sessions: Session[];
  session: DeskSession | null;
};
export type DeskPlayer = {
  name?: string;
  pdn_code?: string;
  active?: boolean;
  event_id?: string | null;
};

const STORAGE_KEY = "mc-registration-session";
const PLAYER_CODE = /^[0-9]{4}$/;
/** Choices listed at once; typing narrows them. */
const MAX_CHOICES = 50;

/** What each write state means to the operator. */
const FAILURES: Record<string, string> = {
  no_answer: "The station did not answer. Lift the band, place it again and check its code.",
  band_removed: "Not written: the band was lifted too soon. Place it again.",
  band_write_failed: "The band could not be written. Try again, or use another band.",
  no_event:
    "Not written: the station has no active event. Set one in Game Master.",
  bad_request: "Not written: the station refused the code.",
  pdn_removed:
    "The band is written, but the PDN was unplugged. Plug it in and write again.",
  pdn_write_failed:
    "The band is written, but the PDN did not take the player. Check it is on its Pairing Code screen and write again.",
};

/** The same, when only the PDN was to be written. */
const PDN_FAILURES: Record<string, string> = {
  no_answer: "The station did not answer. Unplug the PDN and plug it in again.",
  band_removed:
    "Not written: a band was placed meanwhile, or the station needs newer firmware.",
  pdn_removed: "Not written: the PDN was unplugged. Plug it in again.",
  pdn_write_failed:
    "The PDN did not take the player. Check it is on its Pairing Code screen, then unplug it and plug it in again.",
};

/** The same, when the band was to be cleared. */
const CLEAR_FAILURES: Record<string, string> = {
  band_removed: "Not cleared: the band was lifted too soon. Place it again.",
  band_write_failed: "The band could not be cleared. Lift it, place it again and check its code.",
  bad_request: "Not cleared: the station needs newer firmware to clear bands.",
};

/**
 * Why a new player cannot go on this desk's PDN now, with its band or without one;
 * empty when it can.
 */
export function assignBlocker(
  session: DeskSession | null,
  withBand: boolean
): string {
  if (!session) return "Start a session under Band station first.";
  if (!session.station) return "Pick a station under Band station first.";
  if (session.presence !== "online") return `LDN ${session.station} is not online.`;
  if (session.write?.state === "pending") return "Wait for the current write.";
  const scan = session.scan;
  const band = Boolean(scan?.band_id);
  const pdn = scan?.pdn_state === "no_player";
  // The station writes any band that is there.
  if (!withBand && band) return "Lift the band off the reader.";
  if (scan?.unreadable) return "Lift the band and place it again.";
  if (scan?.pdn_state === "has_player") {
    return `The PDN already has player ${scan.pdn_code}. Plug in one with no player.`;
  }
  if (withBand && !band && !pdn) return "Place a band and plug in a PDN.";
  if (withBand && !band) return "Place a band on the reader.";
  if (!pdn) return "Plug in a PDN on its Pairing Code screen.";
  return "";
}

class BandDesk extends window.McPanel.Base {
  static get properties() {
    return {
      ...super.properties,
      players: { attribute: false },
      _state: { state: true },
      _sessionId: { state: true },
      _code: { state: true },
      _query: { state: true },
      _listOpen: { state: true },
      _marked: { state: true },
      _busy: { state: true },
    };
  }

  declare players: DeskPlayer[];
  declare _state: State | null;
  declare _sessionId: string;
  /** The code of the player picked from the list; empty while typing. */
  declare _code: string;
  declare _query: string;
  declare _listOpen: boolean;
  /** The choice the arrow keys are on; -1 for none. */
  declare _marked: number;
  declare _busy: boolean;
  private _unsub: (() => void) | null = null;
  /** Moves on each subscribe, so an answer to an older one is dropped. */
  private _turn = 0;
  private _sync = new StaySynced(() => this._subscribe());

  constructor() {
    super();
    this.players = [];
    this._state = null;
    this._sessionId = "";
    this._code = "";
    this._query = "";
    this._listOpen = false;
    this._marked = -1;
    this._busy = false;
  }

  static get styles() {
    return withLayout(
      super.styles,
      window.McPanel.css`
        :host {
          height: auto;
          overflow: visible;
          background: none;
          margin-bottom: 20px;
        }
        ${comboStyles()}
        select {
          width: auto;
          min-width: 150px;
        }
        .inline .combo {
          flex: 1 1 220px;
        }
        .combo-menu li {
          display: flex;
          justify-content: space-between;
          gap: 12px;
        }
        .combo-menu b {
          font-variant-numeric: tabular-nums;
        }
        .band {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
          gap: 20px;
          align-items: start;
        }
        .now {
          margin: 0;
          font-size: 18px;
          overflow-wrap: anywhere;
        }
        .ok {
          color: var(--mc-color-ok);
        }
        .err {
          color: var(--mc-color-err);
        }
      `
    );
  }

  override async _boot() {
    try {
      this._sessionId = localStorage.getItem(STORAGE_KEY) || "";
    } catch {
      this._sessionId = "";
    }
    await this._sync.start(this.hass);
  }

  override connectedCallback() {
    super.connectedCallback();
    // Put back on the page: boot now, not at the next change of hass.
    if (this.hasUpdated) this.requestUpdate("hass", null);
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this._sync.stop();
    this._turn += 1;
    this._drop();
  }

  /** Leave the subscription. The connection it was on may be gone already. */
  _drop() {
    const unsub = this._unsub;
    this._unsub = null;
    void (async () => unsub?.())().catch(() => {});
  }

  _errText(err: unknown): string {
    return (err as { message?: string })?.message || String(err);
  }

  async _subscribe(): Promise<boolean> {
    const turn = ++this._turn;
    this._drop();
    try {
      const unsub = await this.hass!.connection.subscribeMessage(
        (msg) => {
          if (turn === this._turn) this._show(msg as State);
        },
        {
          type: "registration/subscribe_stations",
          session_id: this._sessionId || null,
        }
      );
      if (turn === this._turn) this._unsub = unsub;
      else unsub();
      if (this._feedbackMsg.startsWith("Stations: ")) this._clearFeedback();
      return true;
    } catch (err) {
      // An older try: the newer one answers for both.
      if (turn !== this._turn) return true;
      this._feedback("Stations: " + this._errText(err), "err");
      return false;
    }
  }

  _show(state: State) {
    const before = this._state?.session?.write;
    const write = state.session?.write;
    this._state = state;
    // A failed write leaves its code in the box, ready to send again.
    if (
      write &&
      !write.auto &&
      before?.state === "pending" &&
      write.state !== "pending" &&
      write.state !== "done"
    ) {
      this.offer(write.player_code);
    }
    this.dispatchEvent(new CustomEvent("mc-desk", { detail: state.session }));
  }

  /** Put a code in the box, unless the operator is typing another. */
  offer(code: string) {
    if (!this._code && !this._query) this._code = code;
  }

  async _open(sessionId: string) {
    this._sessionId = sessionId;
    this._pick("");
    try {
      localStorage.setItem(STORAGE_KEY, sessionId);
    } catch {
      // Private browsing: the session is just not remembered.
    }
    await this._subscribe();
  }

  /** Run one command; true when it worked. */
  async _run(
    command: string,
    data: Record<string, unknown>
  ): Promise<{ session_id?: string } | null> {
    this._busy = true;
    try {
      const result = await this.hass!.callWS<{ session_id?: string } | null>({
        type: `registration/${command}`,
        ...data,
      });
      this._clearFeedback();
      return result || {};
    } catch (err) {
      this._feedback(this._errText(err), "err");
      return null;
    } finally {
      this._busy = false;
    }
  }

  async _start() {
    const result = await this._run("start_session", {});
    if (result?.session_id) await this._open(result.session_id);
  }

  async _end(session: DeskSession) {
    if (!window.confirm(`End ${session.label} and free its station?`)) return;
    if (await this._run("end_session", { session_id: session.id })) {
      await this._open("");
    }
  }

  async _assign(session: DeskSession, select: HTMLSelectElement) {
    const id = select.value;
    const holder = this._state?.stations.find((s) => s.id === id)?.session_id;
    const inUse = Boolean(holder && holder !== session.id);
    if (inUse) {
      const other = this._state?.sessions.find((s) => s.id === holder)?.label;
      if (!window.confirm(`LDN ${id} is in use by ${other}. Take it?`)) {
        select.value = session.station || "";
        return;
      }
    }
    const done = await this._run("assign_station", {
      session_id: session.id,
      station: id || null,
      take: inUse,
    });
    if (!done) select.value = session.station || "";
  }

  async _write(session: DeskSession) {
    const code = this._chosen();
    if (!session.scan || !code) return;
    const done = await this._run("write_band", {
      session_id: session.id,
      scan_id: session.scan.scan_id,
      player_code: code,
    });
    if (done) this._pick("");
  }

  async _clear(session: DeskSession) {
    const scan = session.scan;
    if (!scan) return;
    const name = scan.current_event ? this._playerName(scan.player_code) : "";
    const who = name ? `${scan.player_code} (${name})` : scan.player_code;
    if (
      !window.confirm(
        `Clear player code ${who} from this band? The player stays on the roster.`
      )
    ) {
      return;
    }
    await this._run("clear_band", {
      session_id: session.id,
      scan_id: scan.scan_id,
    });
  }

  /** Hold this player's code, or nothing, and close the list. */
  _pick(code: string) {
    this._code = code;
    this._query = "";
    this._listOpen = false;
    this._marked = -1;
  }

  /** The code to write: the player picked, or four digits typed in full. */
  _chosen(): string {
    const typed = this._query.trim();
    return this._code || (PLAYER_CODE.test(typed) ? typed : "");
  }

  /** Players with every typed word in their name or code, by name. */
  _choices(): DeskPlayer[] {
    const words = this._query.toLowerCase().split(/[\s·]+/).filter(Boolean);
    return this.players
      .filter((p) => {
        if (!PLAYER_CODE.test(p.pdn_code || "")) return false;
        const text = `${p.name || ""} ${p.pdn_code}`.toLowerCase();
        return words.every((word) => text.includes(word));
      })
      .sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  }

  _onKey(e: KeyboardEvent, choices: DeskPlayer[]) {
    if (e.key === "Escape") {
      this._listOpen = false;
      this._marked = -1;
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      this._listOpen = true;
      this._marked = Math.max(
        0,
        Math.min(choices.length - 1, this._marked + step)
      );
      void this.updateComplete.then(() =>
        this.renderRoot
          .querySelector(".combo-menu .active")
          ?.scrollIntoView?.({ block: "nearest" })
      );
    } else if (e.key === "Enter" && this._listOpen) {
      // Enter picks first; only a player already chosen is written.
      const only = choices.length === 1 && !this._chosen() ? choices[0] : null;
      const player = choices[this._marked] || only;
      if (player || !this._chosen()) e.preventDefault();
      if (player) this._pick(player.pdn_code!);
    }
  }

  /** Codes are per event, so a name is only sure for the active one. */
  _playerName(code: string): string {
    return this.players.find((p) => p.pdn_code === code)?.name || "";
  }

  _stationName(s: Station): string {
    const label = s.label ? ` · ${s.label}` : "";
    const holder =
      s.session_id && s.session_id !== this._sessionId
        ? this._state?.sessions.find((x) => x.id === s.session_id)?.label
        : "";
    const notes = [s.presence === "online" ? "" : s.presence, holder]
      .filter(Boolean)
      .join(", ");
    return `LDN ${s.id}${label}${notes ? ` (${notes})` : ""}`;
  }

  /** What the operator should do now, or null when a readable band is there. */
  _prompt(session: DeskSession): string | null {
    if (!session.station) {
      return this._state?.stations.length
        ? "Pick a station."
        : "No stations have connected yet.";
    }
    if (session.presence !== "online") {
      return `LDN ${session.station} is not online. Check its power. It carries on here when it reconnects.`;
    }
    const scan = session.scan;
    if (!scan) {
      return "Place a band on the reader. If one is already there, lift it and place it again.";
    }
    if (!scan.band_id) return "Place a band on the reader.";
    if (scan.unreadable) {
      return "This band could not be read. Lift it and place it again.";
    }
    return null;
  }

  _pdnText(scan: Scan): string {
    if (scan.pdn_state === "no_player") return "Ready, no player";
    if (scan.pdn_state === "has_player") {
      return `Already has player ${scan.pdn_code}`;
    }
    return "Not connected";
  }

  _writeStatus(session: DeskSession) {
    const html = window.McPanel.html;
    const write = session.write;
    if (!write) return "";
    // Registration only starts a write for a band that already has the code.
    const pdnOnly = write.auto || !write.write_band;
    if (write.clear && write.state === "pending") {
      return html`<p class="hint" role="status">
        Clearing the band. Keep it on the reader.
      </p>`;
    }
    if (write.clear && write.state === "done") {
      return html`<p class="ok" role="status">The band is cleared.</p>`;
    }
    if (write.state === "pending") {
      return html`<p class="hint" role="status">
        Writing ${write.player_code}${pdnOnly ? " to the PDN" : ""}.
        ${!write.write_band
          ? "Keep the PDN plugged in."
          : write.write_pdn
            ? "Keep the band on the reader and the PDN plugged in."
            : "Keep the band on the reader."}
      </p>`;
    }
    if (write.state === "done") {
      return html`<p class="ok" role="status">
        ${write.player_code} written to
        ${pdnOnly
          ? "the PDN"
          : write.write_pdn
            ? "the band and the PDN"
            : "the band"}.
      </p>`;
    }
    return html`<p class="err" role="alert">
      ${write.error ||
      (write.clear && CLEAR_FAILURES[write.state]) ||
      (pdnOnly && PDN_FAILURES[write.state]) ||
      FAILURES[write.state] ||
      `The write ended as "${write.state}".`}
    </p>`;
  }

  _codeForm(session: DeskSession, button: string) {
    const html = window.McPanel.html;
    const code = this._chosen();
    const name = this._playerName(code);
    const matches = this._listOpen ? this._choices() : [];
    const choices = matches.slice(0, MAX_CHOICES);
    const pending = session.write?.state === "pending";
    const target = !session.scan?.band_id
      ? "the PDN"
      : session.scan.pdn_state === "no_player"
        ? "the band and the PDN"
        : "the band";
    return html`<form
      @submit=${(e: Event) => {
        e.preventDefault();
        void this._write(session);
      }}
    >
      <label for="code">Player to write</label>
      <div class="inline">
        <div class="combo">
          <input
            id="code"
            type="text"
            role="combobox"
            autocomplete="off"
            aria-autocomplete="list"
            aria-controls="players"
            aria-expanded=${this._listOpen ? "true" : "false"}
            aria-activedescendant=${this._marked >= 0
              ? `player-${this._marked}`
              : ""}
            placeholder="Search by name or code"
            .value=${this._code
              ? [name, this._code].filter(Boolean).join(" · ")
              : this._query}
            @focus=${(e: Event) => (e.target as HTMLInputElement).select()}
            @click=${() => {
              this._listOpen = true;
            }}
            @input=${(e: Event) => {
              this._pick("");
              this._query = (e.target as HTMLInputElement).value;
              this._listOpen = true;
            }}
            @keydown=${(e: KeyboardEvent) => this._onKey(e, choices)}
            @blur=${() => {
              this._listOpen = false;
              this._marked = -1;
            }}
          />
          ${this._listOpen
            ? html`<ul
                id="players"
                class="combo-menu"
                role="listbox"
                @mousedown=${(e: Event) => e.preventDefault()}
              >
                ${choices.map(
                  (p, i) => html`<li
                    id=${`player-${i}`}
                    role="option"
                    aria-selected=${i === this._marked ? "true" : "false"}
                    class=${i === this._marked ? "active" : ""}
                    @click=${() => this._pick(p.pdn_code!)}
                  >
                    <span>${p.name || "No name"}</span><b>${p.pdn_code}</b>
                  </li>`
                )}
                ${matches.length > choices.length
                  ? html`<li class="note">
                      ${matches.length - choices.length} more. Keep typing.
                    </li>`
                  : ""}
                ${matches.length
                  ? ""
                  : html`<li class="note">No active player matches.</li>`}
              </ul>`
            : ""}
        </div>
        <button
          type="submit"
          class="btn-primary"
          ?disabled=${!code || pending || this._busy}
        >
          ${button}
        </button>
      </div>
      <p class="hint">
        ${code
          ? name
            ? `Writes ${name}, player ${code}, to ${target}.`
            : `No player on the roster has the code ${code}.`
          : `This only writes ${target}. The server does not link bands to players yet.`}
      </p>
      ${this._writeStatus(session)}
    </form>`;
  }

  /**
   * One layout for every state, so a scan changes what it shows, not the page:
   * the write form keeps its place, focus and typing.
   */
  _bandView(session: DeskSession) {
    const html = window.McPanel.html;
    const prompt = this._prompt(session);
    const pdn = session.presence === "online" ? session.scan : null;
    let info;
    let form = null;
    if (!prompt) {
      const scan = session.scan!;
      const onBand = scan.player_code;
      const name = scan.current_event ? this._playerName(onBand) : "";
      info = html`<p class="now">
          ${onBand ? `Player code ${onBand}` : "This band has no player code"}
        </p>
        <dl style="margin-top:12px">
          <dt>Player</dt>
          <dd>${name || "—"}</dd>
          <dt>Event</dt>
          <dd>
            ${!onBand ? "—" : scan.current_event ? "This event" : "Another event"}
          </dd>
          <dt>Band ID</dt>
          <dd>${scan.band_id}</dd>
          <dt>PDN</dt>
          <dd>${this._pdnText(scan)}</dd>
        </dl>
        ${onBand && scan.pdn_state === "absent"
          ? html`<button
              type="button"
              class="btn-danger"
              style="margin-top:12px"
              ?disabled=${session.write?.state === "pending" || this._busy}
              @click=${() => this._clear(session)}
            >
              Clear band
            </button>`
          : ""}`;
      form = this._codeForm(
        session,
        scan.pdn_state === "no_player"
          ? "Write band and PDN"
          : onBand
            ? "Replace code"
            : "Write band"
      );
    } else if (pdn && !pdn.band_id && pdn.pdn_state === "no_player") {
      info = html`<p class="now">The PDN is ready</p>
        <p class="hint">Place a band on the reader, or write the PDN without one.</p>`;
      form = this._codeForm(session, "Write PDN only");
    } else {
      info = html`<p class="now">${prompt}</p>
        ${pdn ? html`<p class="hint">PDN: ${this._pdnText(pdn)}</p>` : ""}
        ${this._writeStatus(session)}`;
    }
    return html`<div class="band">
      <div>${info}</div>
      ${form ?? ""}
    </div>`;
  }

  override render() {
    const html = window.McPanel.html;
    const state = this._state;
    if (!state) return this._feedbackTemplate();
    const session = state.session;
    return html`<section class="card" aria-label="Band station">
      <div class="card-top">
        <div class="card-header">Band station</div>
        ${this._feedbackTemplate()}
        ${state.ready && state.sessions.length
          ? html`<select
              aria-label="Desk session"
              @change=${(e: Event) =>
                void this._open((e.target as HTMLSelectElement).value)}
            >
              ${options(session?.id || "", [
                ["", "No session"],
                ...state.sessions.map((s): [string, string] => [s.id, s.label]),
              ])}
            </select>`
          : ""}
        ${session
          ? html`<select
                aria-label="Station"
                ?disabled=${this._busy}
                @change=${(e: Event) =>
                  void this._assign(session, e.target as HTMLSelectElement)}
              >
                ${options(session.station || "", [
                  ["", "No station"],
                  ...state.stations.map((s): [string, string] => [
                    s.id,
                    this._stationName(s),
                  ]),
                ])}
              </select>
              <button
                type="button"
                class="btn-ghost"
                ?disabled=${this._busy}
                @click=${() => this._end(session)}
              >
                End session
              </button>`
          : state.ready
            ? html`<button
                type="button"
                class="btn-primary"
                ?disabled=${this._busy}
                @click=${() => this._start()}
              >
                Start session
              </button>`
            : ""}
      </div>
      <div class="card-body">
        ${!state.ready
          ? html`<p class="hint">
              Stations are unavailable because Home Assistant is not connected to
              MQTT.
            </p>`
          : session
            ? this._bandView(session)
            : html`<p class="hint">
                Start a session to read and write bands at this desk.
              </p>`}
      </div>
    </section>`;
  }
}

if (!customElements.get("mc-band-desk")) {
  customElements.define("mc-band-desk", BandDesk);
}
