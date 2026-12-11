import express, { type Express } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const STAFF_PATHS = ['/employee', '/manager', '/kitchen', '/pos', '/cashier', '/admin', '/owner', '/executive', '/0'];

export function isStaffPath(url: string): boolean {
  const pathname = url.split('?')[0];
  return STAFF_PATHS.some(p => pathname === p || pathname.startsWith(p + '/'));
}

export function injectStaffManifest(html: string): string {
  return html
    .replace(
      /href="\/manifest\.json[^"]*" id="main-manifest"/,
      'href="/employee-manifest.json" id="main-manifest"'
    )
    .replace(
      /<meta name="apple-mobile-web-app-title" content="[^"]*">/,
      '<meta name="apple-mobile-web-app-title" content="CLUNY">'
    )
    .replace(
      /<meta name="application-name" content="[^"]*">/,
      '<meta name="application-name" content="CLUNY SYSTEMS">'
    )
    .replace(
      /href="\/apple-touch-icon\.png[^"]*"/g,
      'href="/employee-logo-512.png"'
    )
    .replace(
      /href="\/logo\.png"(?= media=")/g,
      'href="/employee-logo-512.png"'
    );
}

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

export function serveStatic(app: Express) {
  const distPath = process.env.VERCEL
    ? path.resolve(process.cwd(), "dist", "public")
    : path.resolve(__dirname, "..", "dist", "public");

  if (!fs.existsSync(distPath)) {
    throw new Error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`,
    );
  }

  // Never cache HTML; cache hashed assets for a year.
  const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

  app.use(
    express.static(distPath, {
      setHeaders: (res, filePath) => {
        const normalized = filePath.replace(/\\/g, "/");

        if (normalized.endsWith(".html")) {
          res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
          res.setHeader("Pragma", "no-cache");
          res.setHeader("Expires", "0");
          return;
        }

        if (normalized.includes("/assets/")) {
          res.setHeader(
            "Cache-Control",
            `public, max-age=${ONE_YEAR_SECONDS}, immutable`,
          );
          return;
        }

        res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
      },
    }),
  );

  app.use("*", (req, res) => {
    res.set({
      "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
      "Pragma": "no-cache",
      "Expires": "0",
      "Surrogate-Control": "no-store"
    });
    const indexPath = path.resolve(distPath, "index.html");
    if (isStaffPath(req.originalUrl)) {
      try {
        let html = fs.readFileSync(indexPath, "utf-8");
        html = injectStaffManifest(html);
        res.set("Content-Type", "text/html").end(html);
      } catch {
        res.sendFile(indexPath);
      }
    } else {
      res.sendFile(indexPath);
    }
  });
}
