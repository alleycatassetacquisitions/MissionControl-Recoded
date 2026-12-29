/**
 * Keep a panel's data current when its page comes back.
 *
 * Home Assistant closes the connection of a page that has been hidden for five
 * minutes, or sooner when the browser freezes it, and takes the panel off the page
 * until it is seen again. A panel that loads once then shows old data, or none if
 * that load ran before the connection was back.
 */

import type { HomeAssistant } from "../mc-panel/base";

type Connection = {
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
};

const RETRY_MS = 5000;

export class StaySynced {
  private _stop: (() => void) | null = null;
  private _retry: ReturnType<typeof setTimeout> | null = null;

  /** `load` brings everything up to date; false means it did not work. */
  constructor(private _load: () => Promise<boolean>) {}

  /** Load now, and again on every return. Safe to call again. */
  async start(hass: HomeAssistant | null): Promise<void> {
    this.stop();
    const connection = (hass?.connection ?? {}) as Connection;
    const again = () => void this._run();
    const seen = () => {
      if (!document.hidden) again();
    };
    connection.addEventListener?.("ready", again);
    document.addEventListener("visibilitychange", seen);
    this._stop = () => {
      connection.removeEventListener?.("ready", again);
      document.removeEventListener("visibilitychange", seen);
    };
    await this._run();
  }

  stop(): void {
    this._stop?.();
    this._stop = null;
    if (this._retry) clearTimeout(this._retry);
    this._retry = null;
  }

  private async _run(): Promise<void> {
    if (this._retry) clearTimeout(this._retry);
    this._retry = null;
    const running = this._stop;
    const worked = await this._load();
    // Home Assistant may still be starting, so keep trying while on the page.
    if (!worked && running && running === this._stop && !this._retry) {
      this._retry = setTimeout(() => void this._run(), RETRY_MS);
    }
  }
}
