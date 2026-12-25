const rupees = new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", minimumFractionDigits: 0, maximumFractionDigits: 2,
});
const dates = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium", timeZone: "Asia/Kolkata",
});

export const formatPrice = (amount: number) => rupees.format(amount);
export const formatDate = (value: string) => dates.format(new Date(value));

export function safeHttps(value: string | null | undefined) {
  if (!value || !/^https:\/\//i.test(value) || /[\s\\\p{Cc}]/u.test(value)) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function mapsLink(value: string | null) {
  const href = safeHttps(value);
  if (!href) return null;
  const { hostname, pathname, port } = new URL(href);
  if (port) return null;
  if (hostname === "maps.app.goo.gl" || hostname === "maps.google.com") return href;
  if (/^(?:www\.)?google\.(?:com|co\.in)$|^goo\.gl$/.test(hostname) && /^\/maps(?:\/|$)/.test(pathname)) return href;
  return null;
}
