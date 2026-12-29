/*! RR Badge (https://github.com/ru5iru/rr-badge), MIT License, Copyright (c) 2026 RR. Vendored unchanged so it runs under the app CSP and offline. */
(function (window, document) {
  "use strict";

  if (window.__RR_BADGE_INITIALIZED__) return;
  window.__RR_BADGE_INITIALIZED__ = true;

  var defaults = {
    name: "RR.",
    text: "Built by",
    url: "https://rusiru.cc",
    position: "bottom-right",
    theme: "auto",
    dismissible: true,
    rememberDismissal: false,
    storageKey: "rr-badge-dismissed",
    showInIframe: false,
    zIndex: 1000000,
    target: "_blank",
    label: "Built by RR",
    colors: {},
    offsetX: 12,
    offsetY: 12,
    borderRadius: 7,
    shadow: true
  };

  var supplied = window.RRBadgeConfig || {};
  var config = Object.assign({}, defaults, supplied);

  if (window.self !== window.top && !config.showInIframe) return;
  if (["bottom-right", "bottom-left", "top-right", "top-left"].indexOf(config.position) === -1) config.position = "bottom-right";
  if (["auto", "dark", "light"].indexOf(config.theme) === -1) config.theme = "auto";

  function dimension(value, fallback, maximum) {
    if (typeof value !== "number" || !isFinite(value)) return fallback;
    return Math.max(0, Math.min(maximum, value));
  }

  function wasDismissed() {
    if (!config.rememberDismissal) return false;
    try {
      return window.localStorage.getItem(config.storageKey) === "1";
    } catch (error) {
      return false;
    }
  }

  function rememberDismissal() {
    if (!config.rememberDismissal) return;
    try {
      window.localStorage.setItem(config.storageKey, "1");
    } catch (error) {
      // Storage may be disabled. Dismissal still applies to this page.
    }
  }

  if (wasDismissed()) return;

  function mount() {
    if (!document.body || document.getElementById("rr-badge-host")) return;

    var host = document.createElement("div");
    host.id = "rr-badge-host";
    host.setAttribute("data-rr-badge", "true");
    host.style.position = "fixed";
    host.style[config.position.indexOf("top-") === 0 ? "top" : "bottom"] = dimension(config.offsetY, 12, 500) + "px";
    host.style[config.position.indexOf("-left") !== -1 ? "left" : "right"] = dimension(config.offsetX, 12, 500) + "px";
    host.style.zIndex = String(Number(config.zIndex) || defaults.zIndex);
    host.style.lineHeight = "normal";

    var shadow = host.attachShadow({ mode: "open" });
    var style = document.createElement("style");
    style.textContent = `
      :host { all: initial; }
      *, *::before, *::after { box-sizing: border-box; }
      .badge {
        display: flex;
        align-items: center;
        height: 24px;
        overflow: hidden;
        border: 1px solid var(--border);
        border-radius: 7px;
        background: var(--background);
        color: var(--foreground);
        box-shadow: 0 4px 16px rgba(0,0,0,.18);
        font: 12px/1.2 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        -webkit-font-smoothing: antialiased;
        transition: box-shadow .18s ease, transform .18s ease;
      }
      .badge:hover { box-shadow: 0 6px 20px rgba(0,0,0,.24); transform: translateY(-1px); }
      .badge.no-shadow, .badge.no-shadow:hover { box-shadow: none; }
      .badge.dark {
        --background: #1b1b1b;
        --foreground: #d4d4d4;
        --border: rgba(255,255,255,.10);
        --muted: rgba(255,255,255,.16);
        --hover: rgba(255,255,255,.09);
        --brand: #fff;
      }
      .badge.light {
        --background: #fff;
        --foreground: #444;
        --border: rgba(0,0,0,.12);
        --muted: rgba(0,0,0,.13);
        --hover: rgba(0,0,0,.06);
        --brand: #111;
      }
      @media (prefers-color-scheme: light) {
        .badge.auto {
          --background: #fff; --foreground: #444; --border: rgba(0,0,0,.12);
          --muted: rgba(0,0,0,.13); --hover: rgba(0,0,0,.06); --brand: #111;
        }
      }
      @media (prefers-color-scheme: dark) {
        .badge.auto {
          --background: #1b1b1b; --foreground: #d4d4d4; --border: rgba(255,255,255,.10);
          --muted: rgba(255,255,255,.16); --hover: rgba(255,255,255,.09); --brand: #fff;
        }
      }
      .link {
        display: inline-flex; align-items: center; gap: 4px;
        height: 100%; padding: 0 10px;
        color: inherit; text-decoration: none; white-space: nowrap;
      }
      .link:hover { color: var(--brand); }
      .brand { color: var(--brand); font-weight: 700; letter-spacing: -.02em; }
      .divider { width: 1px; height: 16px; background: var(--muted); }
      .close {
        display: grid; place-items: center; width: 22px; height: 100%; padding: 0;
        border: 0; background: transparent; color: inherit; cursor: pointer;
        font: 18px/1 system-ui, sans-serif;
      }
      .close:hover { background: var(--hover); color: var(--brand); }
      .link:focus-visible, .close:focus-visible {
        outline: 2px solid #818cf8; outline-offset: -3px; border-radius: 3px;
      }
      @media (prefers-reduced-motion: no-preference) {
        .badge { animation: rr-badge-enter .25s ease-out both; }
        @keyframes rr-badge-enter {
          from { opacity: 0; transform: translateY(7px); }
          to { opacity: 1; transform: translateY(0); }
        }
      }
    `;

    var badge = document.createElement("div");
    badge.className = "badge " + config.theme + (config.shadow === false ? " no-shadow" : "");
    badge.style.borderRadius = dimension(config.borderRadius, 7, 12) + "px";
    var colorProperties = {
      background: "--background", text: "--foreground", brand: "--brand",
      border: "--border", divider: "--muted", hover: "--hover"
    };
    var colors = config.colors && typeof config.colors === "object" ? config.colors : {};
    Object.keys(colorProperties).forEach(function (key) {
      var color = colors[key];
      if (typeof color === "string" && window.CSS && window.CSS.supports("color", color)) {
        badge.style.setProperty(colorProperties[key], color);
      }
    });
    badge.setAttribute("role", "group");
    badge.setAttribute("aria-label", "Website attribution");

    var link = document.createElement("a");
    link.className = "link";
    link.href = String(config.url);
    link.target = String(config.target);
    if (link.target === "_blank") link.rel = "noopener noreferrer";
    link.setAttribute("aria-label", String(config.label));

    var intro = document.createElement("span");
    intro.textContent = String(config.text);

    var brand = document.createElement("span");
    brand.className = "brand";
    brand.textContent = String(config.name);

    link.appendChild(intro);
    link.appendChild(brand);
    badge.appendChild(link);

    if (config.dismissible) {
      var divider = document.createElement("span");
      divider.className = "divider";
      divider.setAttribute("aria-hidden", "true");

      var close = document.createElement("button");
      close.className = "close";
      close.type = "button";
      var icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      icon.setAttribute("width", "12");
      icon.setAttribute("height", "12");
      icon.setAttribute("viewBox", "0 0 12 12");
      icon.setAttribute("aria-hidden", "true");
      icon.setAttribute("focusable", "false");
      var cross = document.createElementNS("http://www.w3.org/2000/svg", "path");
      cross.setAttribute("d", "M3 3l6 6M9 3l-6 6");
      cross.setAttribute("fill", "none");
      cross.setAttribute("stroke", "currentColor");
      cross.setAttribute("stroke-width", "1.25");
      cross.setAttribute("stroke-linecap", "round");
      icon.appendChild(cross);
      close.appendChild(icon);
      close.setAttribute("aria-label", "Dismiss badge");
      close.addEventListener("click", function () {
        rememberDismissal();
        host.remove();
      });

      badge.appendChild(divider);
      badge.appendChild(close);
    }

    shadow.appendChild(style);
    shadow.appendChild(badge);
    document.body.appendChild(host);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount, { once: true });
  } else {
    mount();
  }
})(window, document);
