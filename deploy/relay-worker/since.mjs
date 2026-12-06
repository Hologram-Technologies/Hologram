// What `since` asks of the relay (ntfy's forms). Its own module, so Node can test it without the Workers runtime.
/** When `since` starts, in ms, or a message id to start after: all, a duration (10m, 12h, 30s), unix seconds, or an id. */
export function sinceOf(text, now = Date.now()) {
  const value = String(text ?? "all");
  if (value === "all") return { time: 0 };
  const span = /^(\d{1,9})([smhd])$/.exec(value);
  if (span) return { time: now - Number(span[1]) * { s: 1e3, m: 6e4, h: 3.6e6, d: 8.64e7 }[span[2]] };
  if (/^\d{9,11}$/.test(value)) return { time: Number(value) * 1000 };
  if (/^[A-Za-z0-9]{1,24}$/.test(value)) return { after: value };
  return null;
}
