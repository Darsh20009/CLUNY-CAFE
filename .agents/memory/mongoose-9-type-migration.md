---
name: Mongoose 9 type migration
description: TypeScript compatibility implications of upgrading this app from Mongoose 8 to 9.
---

Mongoose 9 changes schema and query typings enough to expose broad compatibility gaps in the app's older model interfaces and query filters, including assumptions about the virtual `id` property. A running development server does not mean the TypeScript check passes.

**Why:** Updating the MongoDB driver to a version allowed by Replit's package security policy required the Mongoose major upgrade; the change exposed many app-level TypeScript errors.

**How to apply:** Before changing Mongoose's major version again, run the project type check and plan a dedicated schema/query migration rather than treating the change as a routine dependency refresh.
