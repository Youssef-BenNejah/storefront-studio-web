const blockedPlatforms = [
  "myshopify.com",
  "wixsite.com",
  "square.site",
  "webflow.io",
  "wordpress.com",
  "lovable.app",
  "vercel.app",
  "netlify.app",
];

export function validateDomain(value: string) {
  const domain = value
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/$/, "")
    // both names are served; the store is the one without www
    .replace(/^www\.(?=[^.]+\.)/, "");
  if (!domain) return { valid: false, message: "Enter the domain you purchased." };
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(domain))
    return { valid: false, message: "Use a domain name, not an IP address." };
  if (blockedPlatforms.some((platform) => domain === platform || domain.endsWith(`.${platform}`)))
    return {
      valid: false,
      message: "Please use your own purchased domain, not a platform subdomain.",
    };
  if (
    domain.split(".").length < 2 ||
    !/^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain)
  )
    return { valid: false, message: "Enter a valid domain such as roseparfum.com." };
  return {
    valid: true,
    message: domain.endsWith(".tn")
      ? ".tn domains need a Tunisian owner. Make sure the registrar account is in your name."
      : "Domain format valid, ready to connect.",
    domain,
  };
}

/** The two records an owner adds. The real address comes from the server (`useDnsSetup`). */
export const dnsRecords = [
  { type: "A", host: "@", value: "YOUR_SERVER_IP" },
  { type: "A", host: "www", value: "YOUR_SERVER_IP" },
];
