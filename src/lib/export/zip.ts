import JSZip from "jszip";
import type { Store } from "@/types/store";
import { dnsRecords } from "@/lib/domain/validators";

export interface ExportOptions {
  includeCredentials: boolean;
  includeAdmin: boolean;
}
export interface ExportResult {
  blob: Blob;
  fileName: string;
  files: string[];
  standalone: boolean;
}

/** Strip anything secret from the config that ships inside the ZIP. */
export function exportConfig(store: Store) {
  return { ...store, admin: { ...store.admin, initialPasswordPlain: "" }, status: "live" as const };
}

export const dnsSetupMarkdown = (store: Store) => `# DNS setup for ${store.domain.name}

Add these records at your registrar (${store.domain.registrar ?? "your DNS provider"}):

| Type | Host | Value |
| ---- | ---- | ----- |
${dnsRecords.map((r) => `| ${r.type} | ${r.host} | IP address of your host |`).join("\n")}

DNS changes can take a few minutes up to 48 hours to propagate. Once the records resolve, your host issues an HTTPS certificate automatically.

Recommended redirects: www → ${store.domain.name} (301) and http → https.
`;

export const readme = (store: Store, standalone: boolean) => `# ${store.identity.name}

This folder is a complete static copy of your Storefront Studio website.

## Run it locally
\`\`\`
npx serve .
\`\`\`
Do not open index.html straight from the file system: the site loads \`store.config.json\` over HTTP.

## Deploy
Upload this folder to any static host.
- **Netlify**: drag the folder onto app.netlify.com/drop. \`_redirects\` is included.
- **Vercel**: \`vercel --prod\` inside this folder. \`vercel.json\` is included.
- **GitHub Pages / Cloudflare Pages**: publish the folder. \`CNAME\` is included for ${store.domain.name}.

Then follow DNS-SETUP.md to point ${store.domain.name} at your host.

## What is inside
- \`index.html\` and \`assets/\`: the storefront${standalone ? " and admin dashboard" : ""}.
- \`store.config.json\`: your whole store (design, catalog, orders). Edit it to change content.
- The admin dashboard is at \`/#/admin\`. Orders and edits are stored in the visitor's browser (this export has no server).
${standalone ? "" : "\n> The standalone build was not found when exporting. Run `bun run build:standalone` in the project and export again to include the site files.\n"}
## Notes
Everything is simulated: payments, emails and DNS. Add a backend before taking real orders.
`;

async function fetchBytes(url: string) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url} ${r.status}`);
  return r.arrayBuffer();
}

export async function buildZip(store: Store, opts: ExportOptions): Promise<ExportResult> {
  const zip = new JSZip();
  const names: string[] = [];
  const add = (name: string, data: string | ArrayBuffer) => {
    zip.file(name, data);
    names.push(name);
  };
  let standalone = false;
  try {
    const manifest = (await (await fetch("/standalone/manifest.json")).json()) as {
      files: string[];
    };
    for (const f of manifest.files) {
      if (
        !opts.includeAdmin &&
        /^assets\/(AdminApp|Overview|Orders|Products|Catalog|Settings|Appearance|shared)-/.test(f)
      )
        continue;
      add(f, await fetchBytes(`/standalone/${f}`));
    }
    standalone = manifest.files.includes("index.html");
  } catch {
    standalone = false;
  }
  add("store.config.json", JSON.stringify(exportConfig(store), null, 2));
  add("CNAME", `${store.domain.name}\n`);
  add(
    "_redirects",
    `/* /index.html 200\nhttp://www.${store.domain.name}/* https://${store.domain.name}/:splat 301!\nhttps://www.${store.domain.name}/* https://${store.domain.name}/:splat 301!\n`,
  );
  add(
    "vercel.json",
    JSON.stringify(
      {
        cleanUrls: true,
        trailingSlash: false,
        redirects: [
          {
            source: "/:path*",
            has: [{ type: "host", value: `www.${store.domain.name}` }],
            destination: `https://${store.domain.name}/:path*`,
            permanent: true,
          },
        ],
      },
      null,
      2,
    ),
  );
  add("robots.txt", `User-agent: *\nAllow: /\nSitemap: https://${store.domain.name}/sitemap.xml\n`);
  add(
    "sitemap.xml",
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${["", ...store.catalog.products.filter((p) => p.status === "active").map((p) => `#/products/${p.slug}`)].map((p) => `  <url><loc>https://${store.domain.name}/${p}</loc></url>`).join("\n")}\n</urlset>\n`,
  );
  add("DNS-SETUP.md", dnsSetupMarkdown(store));
  add("README.md", readme(store, standalone));
  if (opts.includeCredentials)
    add(
      "ADMIN-CREDENTIALS.txt",
      `Store: ${store.identity.name}\nAdmin: https://${store.domain.name}/#/admin\nEmail: ${store.admin.email}\nPassword: ${store.admin.initialPasswordPlain || "(not available. Use the password you chose)"}\n\nKeep this file private and change the password after first login.\n`,
    );
  const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE" });
  return {
    blob,
    fileName: `${store.domain.name.replace(/[^a-z0-9.-]/gi, "-")}-site.zip`,
    files: names,
    standalone,
  };
}
