import { request as httpRequest } from "node:http";
import type { IncomingHttpHeaders, IncomingMessage, OutgoingHttpHeaders } from "node:http";
import { request as httpsRequest } from "node:https";
import type { LookupFunction } from "node:net";
import { checkHost, resolveHost } from "../util/network.ts";
import type { HostResolver } from "../util/network.ts";

export const USER_AGENT = "Juhandu/0.0 feed reader";
const MAX_BYTES = 10 * 1024 * 1024;

export interface ConditionalState {
  etag?: string | null;
  lastModified?: string | null;
}

export interface FetchResult {
  status: number;
  notModified: boolean;
  body: string;
  etag: string | null;
  lastModified: string | null;
  finalUrl: string;
  privateAddress: boolean;
  contentType: string;
  /** Seconds the server asked us to wait before the next request, from Retry-After, when present. */
  retryAfter: number | null;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/** A caller-supplied fetch can use a resolver stub without sending the name to DNS. */
export function resolverFor(fetchImpl: FetchLike): HostResolver | undefined {
  return fetchImpl === fetch ? resolveHost : undefined;
}

export function assertHttpUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`Not a valid URL: ${raw}`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error(`Only http and https URLs are allowed: ${raw}`);
  return url;
}

interface DispatchController {
  abort: (error: Error) => void;
  pause: () => void;
  resume: () => void;
  rawHeaders?: string[];
}

interface FetchHandler {
  onRequestStart(controller: DispatchController): void;
  onResponseStart(controller: DispatchController, status: number, headers: IncomingHttpHeaders, statusText?: string): void;
  onResponseData(controller: DispatchController, chunk: Buffer): void;
  onResponseEnd(): void;
  onResponseError(controller: DispatchController, error: Error): void;
}

interface LegacyFetchHandler {
  onConnect(abort: (error?: Error) => void): void;
  onHeaders(status: number, headers: Buffer[], resume: () => void, statusText?: string): boolean;
  onData(chunk: Buffer): boolean;
  onComplete(trailers: Buffer[]): void;
  onError(error: Error): void;
}

function pinnedFetch(target: URL, init: RequestInit, lookup: LookupFunction | undefined): Promise<Response> {
  // Fetch still handles decoding and request validation. Each hop gets its own direct socket so an agent or proxy cannot bypass the pinned lookup.
  const dispatcher = {
    dispatch({ path, headers }: { path: string; headers: OutgoingHttpHeaders | string[] }, handler: FetchHandler | LegacyFetchHandler) {
      const modern = "onRequestStart" in handler;
      const send = target.protocol === "https:" ? httpsRequest : httpRequest;
      const outgoing = Array.isArray(headers) ? [...headers, "host", target.host] : headers;
      const request = send(target, { path, headers: outgoing, lookup, agent: false });
      let incoming: IncomingMessage | undefined;
      let failed = false;
      const controller: DispatchController = {
        abort: (error) => { request.destroy(error); },
        pause: () => { incoming?.pause(); },
        resume: () => { incoming?.resume(); },
      };
      const fail = (error: Error) => {
        if (failed) return;
        failed = true;
        if (modern) handler.onResponseError(controller, error);
        else handler.onError(error);
      };
      request.once("error", fail);
      if (modern) handler.onRequestStart(controller);
      else handler.onConnect((error) => { request.destroy(error); });
      request.once("upgrade", (_response, socket) => {
        socket.destroy();
        fail(new Error("Unexpected HTTP upgrade"));
      });
      request.once("response", (response) => {
        incoming = response;
        if (modern) {
          controller.rawHeaders = response.rawHeaders;
          handler.onResponseStart(controller, response.statusCode!, response.headers, response.statusMessage);
          response.on("data", (chunk: Buffer) => handler.onResponseData(controller, chunk));
          response.once("end", () => handler.onResponseEnd());
        } else {
          const rawHeaders = response.rawHeaders.map((header) => Buffer.from(header, "latin1"));
          if (handler.onHeaders(response.statusCode!, rawHeaders, controller.resume, response.statusMessage) === false) response.pause();
          response.on("data", (chunk: Buffer) => {
            if (handler.onData(chunk) === false) response.pause();
          });
          response.once("end", () => handler.onComplete([]));
        }
        response.once("error", fail);
      });
      request.end();
      return true;
    },
  };
  const options = { ...init, dispatcher };
  return fetch(target, options);
}

async function readCapped(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel();
      throw new Error("Response is larger than the 10 MB limit");
    }
    chunks.push(value);
  }
  return new TextDecoder("utf-8").decode(Buffer.concat(chunks));
}

/** One polite conditional GET. Sends If-None-Match and If-Modified-Since when known; a 304 returns notModified. */
export async function fetchText(url: string, state: ConditionalState = {}, fetchImpl: FetchLike = fetch, timeoutMs = 20_000, loginHeaders: Record<string, string> = {}, resolve: HostResolver | undefined = resolverFor(fetchImpl), allowPrivateStart = true): Promise<FetchResult> {
  let target = assertHttpUrl(url);
  const headers: Record<string, string> = {
    "user-agent": USER_AGENT,
    accept: "application/atom+xml, application/rss+xml, application/feed+json, application/xml;q=0.9, text/xml;q=0.9, text/html;q=0.5, */*;q=0.1",
    "accept-encoding": "gzip, deflate",
  };
  if (state.etag) headers["if-none-match"] = state.etag;
  if (state.lastModified) headers["if-modified-since"] = state.lastModified;
  const signal = AbortSignal.timeout(timeoutMs);
  const hasLogin = Object.keys(loginHeaders).length > 0;
  // Redirects are followed by hand. Login headers go only to the origin they were given for, so a feed cannot bounce a cookie or password to another site, and a public address cannot redirect the fetch onto this machine or a private network.
  const origin = target.origin;
  const realFetch = fetchImpl === fetch;
  let allowPrivate = allowPrivateStart;
  let targetUrl = url;
  let response: Response;
  let privateAddress: boolean;
  for (let hops = 0; ; hops++) {
    const checked = await checkHost(target.hostname, resolve, allowPrivate);
    privateAddress = checked.isPrivate;
    if (privateAddress && !allowPrivate) throw new Error("A public address redirected to a private one, so the fetch was stopped");
    if (hops === 0) allowPrivate = privateAddress;
    const init: RequestInit = { headers: hasLogin && target.origin === origin ? { ...headers, ...loginHeaders } : headers, redirect: "manual", signal };
    response = realFetch ? await pinnedFetch(target, init, checked.lookup) : await fetchImpl(targetUrl, init);
    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && response.status !== 304 && location) {
      await response.body?.cancel();
      if (hops >= 5) throw new Error("Too many redirects");
      target = assertHttpUrl(new URL(location, target).toString());
      targetUrl = target.toString();
      continue;
    }
    break;
  }
  const retry = Number(response.headers.get("retry-after"));
  const base = {
    status: response.status,
    etag: response.headers.get("etag"),
    lastModified: response.headers.get("last-modified"),
    finalUrl: targetUrl,
    privateAddress,
    contentType: response.headers.get("content-type") ?? "",
    retryAfter: Number.isFinite(retry) && retry > 0 ? retry : null,
  };
  if (response.status === 304) return { ...base, notModified: true, body: "" };
  if (!response.ok) {
    await response.body?.cancel();
    return { ...base, notModified: false, body: "" };
  }
  return { ...base, notModified: false, body: await readCapped(response) };
}
