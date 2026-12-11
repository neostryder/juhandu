import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import https from "node:https";
import { createConnection } from "node:net";
import type { AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";
import { isPrivateHost, isPrivateName } from "../src/util/network.ts";
import { fetchText } from "../src/sources/fetcher.ts";
import { resolveSource } from "../src/sources/resolve.ts";

test("private and reserved hosts are recognized, public ones are not", () => {
  for (const h of ["localhost", "app.localhost", "127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.1", "192.168.1.5", "169.254.169.254", "100.64.0.1", "0.0.0.0", "[::1]", "::ffff:127.0.0.1", "fd12::1", "fe80::1", "nas", "printer.local", "db.internal", "2130706433"]) {
    assert.equal(isPrivateHost(new URL(h.includes(":") && !h.startsWith("[") ? `http://[${h}]/` : `http://${h}/`).hostname), true, h);
  }
  for (const h of ["example.com", "8.8.8.8", "172.32.0.1", "100.128.0.1", "2606:4700::1111"]) {
    assert.equal(isPrivateHost(new URL(h.includes(":") ? `http://[${h}]/` : `http://${h}/`).hostname), false, h);
  }
});

const redirect = (to: string) => new Response(null, { status: 302, headers: { location: to } });

test("a public address cannot redirect a fetch onto a private one", async () => {
  const seen: string[] = [];
  const fake = async (url: string) => {
    seen.push(url);
    return redirect("http://169.254.169.254/latest/meta-data/");
  };
  await assert.rejects(() => fetchText("https://example.com/feed", {}, fake), /private/);
  assert.deepEqual(seen, ["https://example.com/feed"]);
});

test("redirects between public addresses are followed and report the final address", async () => {
  const fake = async (url: string) => (url === "https://example.com/a" ? redirect("https://example.org/b") : new Response("ok", { status: 200 }));
  const result = await fetchText("https://example.com/a", {}, fake);
  assert.equal(result.finalUrl, "https://example.org/b");
  assert.equal(result.body, "ok");
});

test("an address the reader typed on a private network still works", async () => {
  const fake = async () => new Response("ok", { status: 200 });
  assert.equal((await fetchText("http://192.168.1.5:8080/feed", {}, fake)).body, "ok");
});

test("autodiscovery on a public page skips feed links that point at a private address", async () => {
  const page = '<html><head><link rel="alternate" type="application/rss+xml" href="http://127.0.0.1:9000/feed"></head></html>';
  const asked: string[] = [];
  const fake = async (url: string) => {
    asked.push(url);
    return url === "https://example.com/" ? new Response(page, { status: 200 }) : new Response("", { status: 404 });
  };
  await assert.rejects(() => resolveSource("https://example.com/", fake), /No feed found/);
  assert.equal(
    asked.some((u) => u.includes("127.0.0.1")),
    false,
  );
});

test("a name that resolves to a private address counts as private", async () => {
  const table: Record<string, string[]> = { "10.0.0.1.nip.io": ["10.0.0.1"], "rebind.example": ["93.184.216.34", "169.254.169.254"], "ok.example": ["93.184.216.34"], "v6.example": ["fd00::1"] };
  const resolve = async (host: string) => {
    const found = table[host];
    if (!found) throw new Error("ENOTFOUND");
    return found;
  };
  assert.equal(await isPrivateName("10.0.0.1.nip.io", resolve), true);
  assert.equal(await isPrivateName("rebind.example", resolve), true, "one private address among several is enough");
  assert.equal(await isPrivateName("v6.example", resolve), true);
  assert.equal(await isPrivateName("ok.example", resolve), false);
  assert.equal(await isPrivateName("missing.example", resolve), false);
  assert.equal(await isPrivateName("localhost", resolve), true, "a reserved name never needs a lookup");
  assert.equal(await isPrivateName("8.8.8.8", async () => ["127.0.0.1"]), false, "a literal address is judged as written");
  assert.equal(await isPrivateName("ok.example", undefined), false);
});

test("a redirect to a name that resolves to a private address is stopped, and a private start may follow it", async () => {
  const resolve = async (host: string) => (host === "internal.example.com" ? ["10.1.1.1"] : ["93.184.216.34"]);
  const fake = async (url: string) => (url.startsWith("https://start.") ? redirect("https://internal.example.com/feed") : new Response("ok", { status: 200 }));
  await assert.rejects(() => fetchText("https://start.example.com/feed", {}, fake, undefined, {}, resolve), /private/);
  const fromPrivate = await fetchText("https://start.example.com/feed", {}, fake, undefined, {}, async () => ["192.168.0.5"]);
  assert.equal(fromPrivate.status, 200);
});

test("the connection on each hop uses the addresses from the first lookup", async (t) => {
  const lookups: string[] = [];
  const resolve = async (host: string) => {
    const addresses = lookups.includes(host) ? ["127.0.0.1"] : ["192.0.2.4", "2001:db8::4"];
    lookups.push(host);
    return addresses;
  };
  const checked: { host: string; addresses: string[] }[] = [];
  const names: string[] = [];
  const seen: (string | undefined)[][] = [];
  const server = http.createServer((req, res) => {
    seen.push([req.headers.host, req.headers.authorization]);
    if (req.url === "/start") {
      res.writeHead(302, { location: "https://redirect.example/feed" }).end();
    } else {
      res.writeHead(200, { "content-encoding": "gzip", etag: '"fixture"' }).end(gzipSync("feed"));
    }
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => server.close());
  const port = (server.address() as AddressInfo).port;

  const dial = ({ host, lookup }: http.ClientRequestArgs) => {
    assert.ok(host && lookup);
    return createConnection({
      host, port, autoSelectFamily: true,
      lookup: (name, options, callback) => lookup(name, options, (error, addresses) => {
        if (error) return callback(error, "");
        assert.ok(Array.isArray(addresses));
        checked.push({ host: name, addresses: addresses.map(({ address }) => address) });
        callback(null, [{ address: "127.0.0.1", family: 4 }]);
      }),
    });
  };
  t.mock.method(http.Agent.prototype, "createConnection", dial);
  t.mock.method(https.Agent.prototype, "createConnection", (options: https.RequestOptions) => {
    names.push(options.servername ?? "");
    return dial(options);
  });

  const result = await fetchText("http://first.example/start", {}, fetch, undefined, { authorization: "Basic fixture" }, resolve);
  assert.equal(result.finalUrl, "https://redirect.example/feed");
  assert.equal(result.body, "feed");
  assert.equal(result.etag, '"fixture"');
  assert.deepEqual(lookups, ["first.example", "redirect.example"]);
  assert.deepEqual(checked, [
    { host: "first.example", addresses: ["192.0.2.4", "2001:db8::4"] },
    { host: "redirect.example", addresses: ["192.0.2.4", "2001:db8::4"] },
  ]);
  assert.deepEqual(names, ["redirect.example"]);
  assert.deepEqual(seen, [["first.example", "Basic fixture"], ["redirect.example", undefined]]);
});

test("a directly added private feed can redirect to a private host", async (t) => {
  const hosts: (string | undefined)[] = [];
  const server = http.createServer((req, res) => {
    hosts.push(req.headers.host);
    if (req.url === "/start") {
      res.writeHead(302, { location: `http://other.local:${(server.address() as AddressInfo).port}/feed` }).end();
    } else {
      res.writeHead(200).end("feed");
    }
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  t.after(() => server.close());
  const port = (server.address() as AddressInfo).port;
  const result = await fetchText(`http://feed.local:${port}/start`, {}, fetch, undefined, {}, async () => ["127.0.0.1"]);
  assert.equal(result.body, "feed");
  assert.equal(result.privateAddress, true);
  assert.deepEqual(hosts, [`feed.local:${port}`, `other.local:${port}`]);
});

test("a failed lookup stops before connecting", async (t) => {
  const connect = t.mock.method(http.Agent.prototype, "createConnection", ({ host, lookup }: http.ClientRequestArgs) => {
    assert.ok(host && lookup);
    return createConnection({ host, port: 80, lookup });
  });
  const failure = Object.assign(new Error("Name not found"), { code: "ENOTFOUND" });
  await assert.rejects(
    () => fetchText("http://missing.example/feed", {}, fetch, undefined, {}, async () => { throw failure; }),
    { message: "fetch failed", cause: failure },
  );
  assert.equal(connect.mock.callCount(), 1);
});
