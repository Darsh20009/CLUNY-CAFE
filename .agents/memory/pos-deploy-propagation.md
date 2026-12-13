---
name: POS deploy propagation gap
description: Always-on POS/kiosk browser tabs can keep running an old JS bundle indefinitely after a deploy, even though the service worker "looks" like it auto-updates.
---

## The problem
A cashier/POS tablet can keep a tab open for days and miss ordinary deployments. Service-worker `controllerchange` only covers deployments that change the worker itself. Parsing HTML every couple of minutes is also brittle and can trigger unwanted reloads.

**Why this matters:** staff should get a clear signal that a new build exists, but an automatic reload can interrupt checkout or an active sale.

## How to apply
- Keep an independent deploy check: fetch a small `/version.json` with `cache: 'no-store'`, compare its build ID with the ID embedded in the running bundle, and check both periodically and when the tab becomes visible.
- When the version differs, show the short build ID and let staff choose when to reload. Do not automatically reload active POS sessions.
- Bump the service-worker cache version when the cache strategy changes; delete only app-owned Cache Storage entries. Preserve cookies, local storage, IndexedDB, and offline orders.
- When debugging a stale device, verify that it received the new build ID rather than relying on deploy status alone.
