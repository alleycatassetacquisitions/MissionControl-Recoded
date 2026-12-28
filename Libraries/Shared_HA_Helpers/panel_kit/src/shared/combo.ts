/// <reference path="../mc-panel/globals.d.ts" />
/** Style of a text box with a list of choices under it. */
export function comboStyles() {
  return window.McPanel.css`
    .combo {
      position: relative;
    }
    .combo-menu {
      position: absolute;
      z-index: 5;
      left: 0;
      right: 0;
      top: calc(100% + 2px);
      max-height: 220px;
      overflow-y: auto;
      margin: 0;
      padding: 4px 0;
      list-style: none;
      background: var(--mc-bg-secondary);
      border: 1px solid var(--mc-border-input);
      border-radius: var(--mc-radius-input);
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35);
    }
    .combo-menu li {
      padding: 8px 12px;
      font-size: 14px;
      cursor: pointer;
    }
    .combo-menu li:hover,
    .combo-menu li.active {
      background: color-mix(in srgb, var(--mc-accent) 14%, transparent);
    }
    .combo-menu li.note {
      color: var(--mc-text-secondary);
      font-size: 12px;
      cursor: default;
      background: transparent;
    }
  `;
}
