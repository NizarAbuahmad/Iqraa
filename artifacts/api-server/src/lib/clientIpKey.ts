import { isIPv6 } from "node:net";

/**
 * The bucket an IP address rate-limits under.
 *
 * An IPv4 address is one subscriber, so it is used as it is. An IPv6 subscriber
 * is not one address: a home or school line is handed a whole /64 (2^64
 * addresses) and can source a request from any of them. Keyed on the full
 * address, every request from such a line lands in a fresh bucket, and a
 * per-IP ceiling bounds nothing — which is exactly what the class-code limits
 * (`/auth/redeem`, `/auth/join`, `/take`) are for. So IPv6 collapses to its
 * /64 prefix: the first four groups.
 *
 * An IPv4-mapped IPv6 address (`::ffff:1.2.3.4`, which is how a dual-stack
 * socket reports an IPv4 peer) is that IPv4 address.
 *
 * Pure, no imports beyond `node:net`, so it is testable without a database —
 * see rateLimit.ts for why that matters here.
 */
export function clientIpKey(ip: string | undefined): string {
  if (!ip) return "unknown";
  // Zone ids (`fe80::1%eth0`) are local to a host and never reach a public API.
  const bare = ip.split("%")[0]!;
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(bare);
  if (mapped) return mapped[1]!;
  if (!isIPv6(bare)) return bare;

  const [head, tail] = bare.split("::") as [string, string | undefined];
  const headGroups = head === "" ? [] : head.split(":");
  const tailGroups = tail === undefined || tail === "" ? [] : tail.split(":");
  const missing = tail === undefined ? 0 : 8 - headGroups.length - tailGroups.length;
  const groups = [...headGroups, ...Array<string>(Math.max(0, missing)).fill("0"), ...tailGroups];
  // A trailing embedded IPv4 (`::1.2.3.4`) is two groups' worth; the prefix we
  // keep is the first four, which that never reaches.
  const prefix = groups.slice(0, 4).map(g => g.toLowerCase().padStart(4, "0"));
  return `${prefix.join(":")}/64`;
}
