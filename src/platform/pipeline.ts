import type { Store } from "@/types/store";
import { dnsRecords } from "@/lib/domain/validators";

export interface PipeCtx {
  store: Store;
  log: (line: string) => void;
  sub: (line: string) => void;
  delayMode: () => boolean;
  /** Resolves when the user clicks "Skip wait (demo)". */
  skipWait: () => Promise<void>;
  onDelayNotice: () => void;
}
export interface PipeStep {
  id: string;
  label: (s: Store) => string;
  run: (c: PipeCtx) => Promise<void>;
}

const wait = (ms: number) =>
  new Promise<void>((r) => window.setTimeout(r, ms * (0.85 + Math.random() * 0.35)));
const hex = (n: number) =>
  Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join("");

// Each step is an async function returning a promise so a real service can replace the timers later.
export const pipeline: PipeStep[] = [
  {
    id: "validate",
    label: () => "Validating your configuration",
    run: async (c) => {
      c.log(
        `config.validate store="${c.store.identity.name}" lang=${c.store.identity.language} ok`,
      );
      await wait(500);
      c.log("config.validate design tokens=48 sections=13 ok");
      await wait(450);
    },
  },
  {
    id: "workspace",
    label: () => "Creating your store workspace",
    run: async (c) => {
      c.log(`tenant.create id=${c.store.id} region=eu-west-3`);
      await wait(650);
      c.log("tenant.storage provisioned (localStorage adapter)");
      await wait(450);
    },
  },
  {
    id: "design",
    label: () => "Applying your design system (palette, fonts, components)",
    run: async (c) => {
      c.log(
        `design.tokens primary=${c.store.design.palette.primary} radius=${c.store.design.shape.radius}px`,
      );
      await wait(600);
      c.log(
        `design.fonts ${c.store.design.typography.headingFont} + ${c.store.design.typography.bodyFont} bundled`,
      );
      await wait(650);
    },
  },
  {
    id: "pages",
    label: () => "Generating homepage and page layouts",
    run: async (c) => {
      c.log(
        `layout.render sections=${c.store.design.sections.filter((s) => s.enabled).length} header=${c.store.design.components.nav}`,
      );
      await wait(800);
      c.log(`layout.pages ${c.store.settings.pages.length + 5} routes generated`);
      await wait(700);
    },
  },
  {
    id: "catalog",
    label: (s) =>
      `Importing demo catalog (${s.catalog.products.length} products, ${s.catalog.categories.length} categories)`,
    run: async (c) => {
      c.log(
        `catalog.import products=${c.store.catalog.products.length} categories=${c.store.catalog.categories.length}`,
      );
      await wait(750);
      c.log("catalog.art generated 3 views per product");
      await wait(650);
    },
  },
  {
    id: "admin-ui",
    label: () => "Creating your admin dashboard",
    run: async (c) => {
      c.log("admin.build modules=overview,orders,products,customers,appearance,domain,settings");
      await wait(750);
      c.log("admin.seed 90 days of analytics history");
      await wait(650);
    },
  },
  {
    id: "account",
    label: () => "Creating your admin account",
    run: async (c) => {
      c.log(`auth.user create email=${c.store.admin.email} role=owner`);
      await wait(500);
      c.log("auth.password pbkdf2 salted hash stored");
      await wait(450);
    },
  },
  {
    id: "dns",
    label: (s) => `Connecting your domain ${s.domain.name}`,
    run: async (c) => {
      const d = c.store.domain.name;
      const a = dnsRecords[0]!;
      const cn = dnsRecords[1]!;
      c.sub(`Adding A record ${a.host} → ${a.value} ✓`);
      c.log(`dns.record add A ${d} → ${a.value}`);
      await wait(600);
      c.sub(`Adding CNAME ${cn.host} → ${cn.value} ✓`);
      c.log(`dns.record add CNAME www.${d} → ${cn.value}`);
      await wait(600);
      if (c.delayMode()) {
        c.sub("Waiting for DNS propagation… (checking 1/4)");
        c.log(`dns.resolve ${d} A → NXDOMAIN (propagating)`);
        c.onDelayNotice();
        await c.skipWait();
        c.sub("Delay skipped (demo)");
      }
      for (let i = 1; i <= 4; i += 1) {
        c.sub(`Waiting for DNS propagation… (checking ${i}/4)`);
        c.log(`dns.resolve ${d} A → ${i < 3 && !c.delayMode() ? "pending" : "76.76.21.21"}`);
        await wait(420);
      }
      c.sub("DNS verified ✓");
      c.log(`dns.verify ${d} ok ttl=300`);
    },
  },
  {
    id: "tls",
    label: () => "Issuing HTTPS certificate (Let's Encrypt)",
    run: async (c) => {
      c.log(`tls.order ${c.store.domain.name} www.${c.store.domain.name}`);
      await wait(700);
      c.log(`tls.issue CN=${c.store.domain.name} issuer=R11 ok`);
      await wait(600);
      c.log(`tls.install serial=${hex(16)} expires=90d`);
      await wait(300);
    },
  },
  {
    id: "redirects",
    label: () => "Configuring redirects (www → apex, http → https)",
    run: async (c) => {
      c.log(`edge.redirect www.${c.store.domain.name} → ${c.store.domain.name} 301`);
      await wait(450);
      c.log("edge.redirect http → https 308");
      await wait(450);
    },
  },
  {
    id: "health",
    label: () => "Running final health checks (homepage, cart, checkout, admin)",
    run: async (c) => {
      for (const p of ["/", "/cart", "/checkout", "/admin"]) {
        c.log(`health.check GET ${p} 200 ${20 + Math.floor(Math.random() * 40)}ms`);
        await wait(280);
      }
    },
  },
  {
    id: "live",
    label: () => "Your store is live 🎉",
    run: async (c) => {
      c.log(`deploy.live https://${c.store.domain.name} status=healthy`);
      await wait(500);
    },
  },
];
