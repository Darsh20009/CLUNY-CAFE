import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { applyBrandColors } from "./lib/brand";
import { installRiyalSymbol } from "./lib/riyal-symbol";

// Preserve browser storage: IndexedDB and localStorage contain offline menu,
// pending orders, and crash-recovery snapshots. Never clear them during startup.

// ── Kiosk zoom-lock safety net ──────────────────────────────────────────────
// This is a POS/kiosk app, not a content site — pinch-zoom must never be
// possible. The <meta viewport user-scalable=no> tag and the CSS
// touch-action rule cover almost all cases, but some Android WebViews still
// let a fast multi-touch (a resting hand, two accidental taps) slip through
// and zoom the page out. When that happens there is no visible "reset zoom"
// control on Android, so the whole POS UI stays stuck shrunk into a corner
// until someone force-reloads the tab — this is the exact "screen shrinks"
// bug that kept recurring regardless of any print-flow fix, because it has
// nothing to do with printing at all.
// Fix: actively watch the live zoom level via the visualViewport API and
// force it back to 1 the instant it drifts, on every device (not just
// Android) as defense in depth.
if (window.visualViewport) {
  const resetZoomIfDrifted = () => {
    const vv = window.visualViewport!;
    if (Math.abs(vv.scale - 1) > 0.01) {
      const meta = document.querySelector('meta[name="viewport"]');
      if (meta) {
        const content = meta.getAttribute('content') || '';
        // Toggling the content attribute forces WebKit/Chromium to
        // re-apply the viewport constraints immediately.
        meta.setAttribute('content', content + ',');
        requestAnimationFrame(() => meta.setAttribute('content', content));
      }
    }
  };
  window.visualViewport.addEventListener('resize', resetZoomIfDrifted);
  window.visualViewport.addEventListener('scroll', resetZoomIfDrifted);
}

// Apply brand colors from the central brand config to CSS variables
applyBrandColors();

// Install global Saudi Riyal symbol replacement (renders new SAR glyph everywhere)
installRiyalSymbol();

// Start offline sync engine (auto-sync every 15s, detects online/offline)
import("./lib/sync-engine").then(({ SyncEngine }) => {
  SyncEngine.startAutoSync(15_000);
}).catch(() => {});

createRoot(document.getElementById("root")!).render(<App />);

if (import.meta.env.DEV && 'serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations()
    .then((registrations) => registrations.forEach((registration) => registration.unregister()))
    .catch(() => {});
}

// Register Service Worker for PWA
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  // Capture whether a SW was already controlling this page BEFORE we register.
  // If null → first install (no reload needed).
  // If non-null → there was an old SW → any controller change means a real update.
  const hadController = !!navigator.serviceWorker.controller;

  navigator.serviceWorker.register('/sw.js').then((registration) => {
    console.log('ServiceWorker registration successful');

    registration.addEventListener('updatefound', () => {
      const newWorker = registration.installing;
      if (newWorker) {
        newWorker.addEventListener('statechange', () => {
          // Only show "update available" banner if this is a real update
          // (an old SW was already running), not a first-time install.
          if (
            newWorker.state === 'activated' &&
            navigator.serviceWorker.controller &&
            hadController
          ) {
            window.dispatchEvent(new CustomEvent('sw-update-available'));
          }
        });
      }
    });

    // Check for SW updates every 30 minutes
    setInterval(() => {
      registration.update();
    }, 30 * 60 * 1000);
  }).catch(registrationError => {
    console.log('SW registration failed: ', registrationError);
  });

  // Do not interrupt an active checkout when a new service worker takes control.
  // The update notifier lets staff reload at a safe moment.
  let updateNoticeSent = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!updateNoticeSent && hadController) {
      updateNoticeSent = true;
      window.dispatchEvent(new CustomEvent('sw-update-available'));
    }
  });
}

// ── Deploy-detection heartbeat (independent of the service worker) ─────────
// sw.js only re-installs when ITS OWN file bytes change — an ordinary code
// deploy (new POS/print fixes etc.) only changes the hashed JS/CSS bundle,
// which never touches sw.js. That means the SW's controllerchange reload
// above does NOT fire for most deploys. A POS tablet that stays open for
// days would then silently keep running the OLD bundle forever, even though
// the fix was shipped — this is a known trust-breaking failure mode for
// always-on devices. The heartbeat compares a build ID from a small,
// no-cache version file instead of parsing HTML, and tells staff when the
// running bundle is stale. It never reloads during an active sale.
if (import.meta.env.PROD) {
  const currentBuildId = import.meta.env.VITE_BUILD_ID || "unknown";
  let checkInFlight = false;
  let notifiedBuildId: string | null = null;
  const checkForNewDeploy = async () => {
    if (checkInFlight) return;
    checkInFlight = true;
    try {
      const res = await fetch(`/version.json?check=${Date.now()}`, {
        cache: "no-store",
        headers: { Accept: "application/json" },
      });
      if (!res.ok) return;
      const latest = await res.json() as { version?: unknown };
      const latestBuildId = typeof latest.version === "string" ? latest.version : null;
      if (
        latestBuildId &&
        latestBuildId !== currentBuildId &&
        latestBuildId !== notifiedBuildId
      ) {
        notifiedBuildId = latestBuildId;
        window.dispatchEvent(new CustomEvent("sw-update-available", {
          detail: { currentVersion: currentBuildId, availableVersion: latestBuildId },
        }));
      }
    } catch {
      // Offline or request failed — try again on the next tick.
    } finally {
      checkInFlight = false;
    }
  };

  // Check on resume and occasionally while the app stays open. This does not
  // reload automatically, so it cannot interrupt checkout or an active POS sale.
  void checkForNewDeploy();
  setInterval(checkForNewDeploy, 5 * 60 * 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkForNewDeploy();
  });
}
