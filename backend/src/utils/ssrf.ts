import { lookup, Resolver } from "node:dns/promises";
import net from "node:net";

const blockedIpv4 = new net.BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved and broadcast
] as const) {
  blockedIpv4.addSubnet(address, prefix, "ipv4");
}

// Only global unicast IPv6 is allowed. This excludes loopback, unspecified,
// link-local, unique-local, multicast and IPv4-mapped addresses.
const globalIpv6 = new net.BlockList();
globalIpv6.addSubnet("2000::", 3, "ipv6");

// Ranges inside 2000::/3 that are reserved or can embed an IPv4 address.
const blockedIpv6 = new net.BlockList();
blockedIpv6.addSubnet("2001::", 23, "ipv6"); // IETF protocols, including Teredo
blockedIpv6.addSubnet("2001:db8::", 32, "ipv6"); // documentation
blockedIpv6.addSubnet("2002::", 16, "ipv6"); // 6to4
blockedIpv6.addSubnet("3fff::", 20, "ipv6"); // documentation

// IPv6-only networks reach IPv4 servers through this prefix (RFC 6052, NAT64). The last
// 32 bits hold the real IPv4 address, which decides whether it is allowed.
const nat64 = new net.BlockList();
nat64.addSubnet("64:ff9b::", 96, "ipv6");

function embeddedIpv4(ip: string): string {
  // URL normalises every notation to "64:ff9b::", then up to two groups of hex digits.
  const groups = new URL(`http://[${ip}]`).hostname.slice("[64:ff9b::".length, -1).split(":");
  const [high, low] = [groups.at(-2), groups.at(-1)].map((group) => parseInt(group || "0", 16));
  return [high >> 8, high & 255, low >> 8, low & 255].join(".");
}

export function isBlockedIp(ip: string): boolean {
  if (net.isIPv4(ip)) return blockedIpv4.check(ip, "ipv4");
  if (net.isIPv6(ip) && !ip.includes("%")) {
    if (nat64.check(ip, "ipv6")) return blockedIpv4.check(embeddedIpv4(ip), "ipv4");
    return !globalIpv6.check(ip, "ipv6") || blockedIpv6.check(ip, "ipv6");
  }
  return true;
}

/** URL.hostname keeps the brackets on IPv6 literals; DNS and sockets reject them. */
export function hostnameForConnect(parsed: URL): string {
  return parsed.hostname.replace(/^\[|\]$/g, "");
}

/**
 * Returns a lookup function that always answers with the address already checked,
 * which prevents DNS rebinding. Node asks for a list (`all: true`) when it
 * auto-selects the address family, which is the default since Node 20.
 */
export function createPinnedLookup(ip: string, family: number): net.LookupFunction {
  return (_hostname, options, callback) => {
    if (options.all) {
      callback(null, [{ address: ip, family }]);
    } else {
      callback(null, ip, family);
    }
  };
}

const DNS_TIMEOUT_MS = 10_000;

/**
 * Resolves a hostname without dns.lookup, which runs on Node's small shared thread
 * pool: a few hosts with unresponsive DNS would stall every other delivery.
 * Some machines (seen on Windows) don't expose their DNS servers to Node's resolver,
 * so it is refused immediately; only then is dns.lookup used.
 * IPv4 addresses come first because the caller connects to the first one.
 */
export async function resolveHost(
  hostname: string,
  { timeoutMs = DNS_TIMEOUT_MS, servers }: { timeoutMs?: number; servers?: string[] } = {},
): Promise<Array<{ address: string; family: number }>> {
  const literal = net.isIP(hostname);
  if (literal) return [{ address: hostname, family: literal }];

  const resolver = new Resolver();
  if (servers) resolver.setServers(servers);
  const timer = setTimeout(() => resolver.cancel(), timeoutMs);
  try {
    const [v4, v6] = await Promise.allSettled([
      resolver.resolve4(hostname),
      resolver.resolve6(hostname),
    ]);
    if (v4.status === "rejected" && v6.status === "rejected") {
      if (v4.reason?.code === "ECONNREFUSED" && v6.reason?.code === "ECONNREFUSED") {
        return await systemLookup(hostname, timeoutMs);
      }
      throw new Error(`DNS lookup failed for ${hostname}`, { cause: v4.reason });
    }
    return [
      ...(v4.status === "fulfilled" ? v4.value : []).map((address) => ({ address, family: 4 })),
      ...(v6.status === "fulfilled" ? v6.value : []).map((address) => ({ address, family: 6 })),
    ];
  } finally {
    clearTimeout(timer);
  }
}

async function systemLookup(hostname: string, timeoutMs: number) {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(
      () => reject(new Error(`DNS lookup timed out for ${hostname}`)),
      timeoutMs,
    );
  });
  try {
    return await Promise.race([lookup(hostname, { all: true }), timeout]);
  } finally {
    clearTimeout(timer);
  }
}
