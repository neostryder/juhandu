import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import type { LookupFunction } from "node:net";

/** True when a host name or address points at this machine or a private network, so a public page should not be able to steer a fetch there. Name lookups are not resolved here: only literal addresses and reserved names are caught. See checkHost for the check that also resolves a name. */
export function isPrivateHost(rawHost: string): boolean {
  const host = rawHost.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!host) return true;
  const family = isIP(host);
  if (family === 4) return privateV4(host.split(".").map(Number) as [number, number, number, number]);
  if (family === 6) return privateV6(host);
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".lan") || host.endsWith(".home.arpa")) return true;
  return !host.includes(".");
}

function privateV4([a, b]: [number, number, number, number]): boolean {
  return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224;
}

function privateV6(host: string): boolean {
  if (host === "::" || host === "::1") return true;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(host);
  if (mapped) return privateV4((mapped[1] as string).split(".").map(Number) as [number, number, number, number]);
  const mappedHex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(host);
  if (mappedHex) {
    const hi = parseInt(mappedHex[1] as string, 16);
    const lo = parseInt(mappedHex[2] as string, 16);
    return privateV4([hi >> 8, hi & 255, lo >> 8, lo & 255]);
  }
  const first = parseInt(host.split(":")[0] || "0", 16);
  return (first & 0xfe00) === 0xfc00 || (first & 0xffc0) === 0xfe80;
}

/** Looks a host name up and answers every address it has. */
export type HostResolver = (host: string) => Promise<string[]>;

export const resolveHost: HostResolver = async (host) => (await lookup(host, { all: true })).map((a) => a.address);

export async function isPrivateName(rawHost: string, resolve: HostResolver | undefined): Promise<boolean> {
  return (await checkHost(rawHost, resolve, false)).isPrivate;
}

/** The request must use the DNS answers that determined whether the destination is private. */
export async function checkHost(rawHost: string, resolve: HostResolver | undefined, allowPrivate: boolean): Promise<{ isPrivate: boolean; lookup?: LookupFunction }> {
  const isPrivate = isPrivateHost(rawHost);
  const host = rawHost.toLowerCase().replace(/^\[|\]$/g, "");
  if (!resolve || isIP(host) || (isPrivate && !allowPrivate)) return { isPrivate };
  try {
    const addresses = (await resolve(host)).map((address) => ({ address, family: isIP(address) }));
    if (addresses.length === 0 || addresses.some(({ family }) => family === 0)) {
      throw Object.assign(new Error("No usable addresses found for " + host), { code: "ENOTFOUND" });
    }
    return {
      isPrivate: isPrivate || addresses.some(({ address }) => isPrivateHost(address)),
      lookup: (_host, options, callback) => {
        const first = addresses[0]!;
        if (options.all) callback(null, addresses);
        else callback(null, first.address, first.family);
      },
    };
  } catch (error) {
    const cause = error instanceof Error ? error : new Error("Host lookup failed");
    return { isPrivate, lookup: (_host, _options, callback) => callback(cause, "") };
  }
}
