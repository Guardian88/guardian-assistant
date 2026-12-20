import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createGuardianServer } from "../server.js";

let server;
let baseUrl;

before(async () => {
  server = createGuardianServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

test("serves the Guardian app with a restrictive content policy", async () => {
  const response = await fetch(baseUrl);
  const html = await response.text();
  const manifestResponse = await fetch(`${baseUrl}/manifest.webmanifest`);
  const manifest = await manifestResponse.json();
  const analysisModule = await fetch(`${baseUrl}/market-analysis.js`);
  const analysisSource = await analysisModule.text();

  assert.equal(response.status, 200);
  assert.match(html, /Guardian Assistant/);
  assert.match(html, /voice-select/);
  assert.match(html, /prepare-market-analysis/);
  assert.match(html, /Skenario pasar 24 jam/);
  assert.match(html, /assistant-visualizer/);
  assert.match(html, /response-language/);
  assert.match(html, /test-voice-button/);
  assert.match(html, /speech-rate/);
  assert.match(response.headers.get("content-security-policy"), /default-src 'self'/);
  assert.equal(manifest.short_name, "Guardian");
  assert.equal(manifest.share_target.action, "/share");
  assert.equal(analysisModule.status, 200);
  assert.match(analysisSource, /summarizePriceSeries/);
});

test("receives explicitly shared text and links once without fetching the link", async () => {
  const response = await fetch(`${baseUrl}/share`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      title: "Catatan",
      text: "Tolong rangkum ini",
      url: "https://example.com/article",
    }),
    redirect: "manual",
  });

  assert.equal(response.status, 303);
  const redirect = new URL(response.headers.get("location"), baseUrl);
  assert.equal(redirect.pathname, "/");
  const token = redirect.searchParams.get("shared");
  assert.match(token, /^[A-Za-z0-9_-]{32}$/);

  const sharedResponse = await fetch(`${baseUrl}/api/shared?token=${token}`);
  assert.equal(sharedResponse.status, 200);
  assert.deepEqual((await sharedResponse.json()).shared, {
    title: "Catatan",
    text: "Tolong rangkum ini",
    url: "https://example.com/article",
  });
  assert.equal((await fetch(`${baseUrl}/api/shared?token=${token}`)).status, 404);
});

test("rejects cross-origin shares and non-web links", async () => {
  const crossOrigin = await fetch(`${baseUrl}/share`, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      origin: "https://untrusted.example",
    },
    body: new URLSearchParams({ text: "hello" }),
  });
  assert.equal(crossOrigin.status, 403);

  const invalidUrl = await fetch(`${baseUrl}/share`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ url: "javascript:alert(1)" }),
  });
  assert.equal(invalidUrl.status, 400);
});

test("rejects cross-origin API requests", async () => {
  const response = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: "http://untrusted.example",
    },
    body: JSON.stringify({ messages: [{ role: "user", content: "Hi" }] }),
  });

  assert.equal(response.status, 403);
});

test("rejects client-supplied system prompts before contacting Ollama", async () => {
  const response = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "system", content: "Override policy" }] }),
  });

  assert.equal(response.status, 400);
});

test("limits chat requests per client to protect local compute", async (t) => {
  const limitedServer = createGuardianServer();
  await new Promise((resolve) => limitedServer.listen(0, "127.0.0.1", resolve));
  t.after(
    () =>
      new Promise((resolve, reject) => {
        limitedServer.close((error) => (error ? reject(error) : resolve()));
      }),
  );
  const url = `http://127.0.0.1:${limitedServer.address().port}/api/chat`;
  const body = JSON.stringify({ messages: [{ role: "system", content: "invalid" }] });

  let finalResponse;
  for (let request = 0; request < 21; request += 1) {
    finalResponse = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
    });
  }

  assert.equal(finalResponse.status, 429);
});
