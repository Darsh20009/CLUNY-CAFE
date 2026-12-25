---
name: Render build configuration
description: Render service settings can differ from the repository's render.yaml.
---

Inspect the active Render service configuration before assuming a `render.yaml` edit controls the next deployment.

**Why:** The service's API reported `npm install && npm run build` while the repository declared `npm ci`; the dashboard-managed command was active.

**How to apply:** Read the service's current build and start commands through Render's API or dashboard, update the active setting, then trigger and verify the deployment.
