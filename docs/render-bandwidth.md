# Render build and bandwidth check

## Build configuration

- Render installs the exact dependency versions from `package-lock.json` with `npm ci --include=dev`.
- `.node-version`, `package.json`, and the lockfile target Node.js 20.20.x. Render currently selects 20.20.0 from `.node-version`.
- `.npmrc` makes npm replace the lockfile's registry host with the active registry. This lets Render fetch locked tarballs from the public npm registry instead of a Replit-only package host.
- `build.sh` does not install packages. If Vite or esbuild is missing, it exits with a direct instruction to run the clean install first.

## Image transfer savings

The clean production build on 2026-12-24 reused 233 generated WebP variants:

| Measurement | Result |
| --- | ---: |
| Raster source images processed | 92.4 MiB |
| Optimized WebP variants | 5.4 MiB |
| Reduction in this image set | 94% |

This is the optimized image library size, not the site's monthly outbound bandwidth. One representative image was 2,225,815 bytes as PNG and 161,154 bytes as WebP. The server negotiates WebP when the browser supports it and retains the original image URL and original format for browsers that do not.

The production bundle now also uses those generated WebP files for static image imports, which Vite had previously emitted as large PNG/JPEG files:

| Imported asset | Before | After |
| --- | ---: | ---: |
| Customer logo | 565.51 kB PNG | 15.43 kB WebP |
| Menu banner 1 | 306.88 kB PNG | 14.12 kB WebP |
| Menu banner 2 | 345.09 kB PNG | 19.56 kB WebP |
| Campaign image | 433.25 kB JPEG | 127.31 kB WebP |

These are bundle asset sizes before HTTP transfer; gzip applies to text assets, not already-compressed WebP images. Product URLs stored in the database remain unchanged.

Product-card images in the customer menu, table menu, and kiosk now load lazily and decode asynchronously. The top menu banner remains eager so it can appear immediately. Existing static response compression and caching remain enabled.

Some uploads have identical file contents under different URLs. They were not deleted or renamed because existing menu, order, and staff records may reference those URLs.

## Measure the 1 GB monthly goal

Render owns the authoritative transfer counters; the application cannot enforce a reliable hard 1 GB monthly cap by itself. Responses, WebSocket traffic, and other public outbound traffic count, while inbound requests do not. A limit imposed inside the app would require blocking requests and still would not govern all traffic measured by Render.

To measure actual use:

1. In the Render Dashboard, open the `cluny-cafe` service and select **Metrics**.
2. Check the **Outbound Bandwidth** graph under **Network Metrics** for the service's recent usage.
3. Check the workspace **Billing** page for total monthly usage. Compare the Cluny service graph with the 1 GB monthly target and record the value at month end.
4. Recheck after releasing image or traffic changes; the WebP build-size reduction does not predict visitor count, API response volume, WebSocket activity, or cache behavior.

Render documentation:

- [Outbound bandwidth and monthly usage](https://render.com/docs/outbound-bandwidth)
- [Service metrics](https://render.com/docs/service-metrics)

The user-reported Render Outbound Bandwidth display was `0/9`. The screenshot context did not identify the time range or confirm that this is the workspace's month-to-date billing total, so treat it as the current graph reading, not proof of the full month's usage. To confirm the monthly total, check the workspace Billing page and record the Cluny service's month-to-date outbound usage there. A hard cap or billing limit requires a host/account-level control and is outside this application-only change.
