import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import test from "node:test";

test("MCP server exposes a bounded chat tool and forwards to local Guardian", async (t) => {
  let receivedPayload;
  const apiServer = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    receivedPayload = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ answer: "Halo dari Guardian." }));
  });
  await new Promise((resolve) => apiServer.listen(0, "127.0.0.1", resolve));
  const endpoint = `http://127.0.0.1:${apiServer.address().port}/api/chat`;
  const child = spawn(
    process.execPath,
    [fileURLToPath(new URL("../mcp-server.js", import.meta.url))],
    {
      env: { ...process.env, GUARDIAN_MCP_ENDPOINT: endpoint },
      stdio: ["pipe", "pipe", "pipe"],
    },
  );
  const responses = createInterface({ input: child.stdout, crlfDelay: Infinity })[
    Symbol.asyncIterator
  ]();
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = once(child, "exit");
      child.kill();
      await exited;
    }
    await new Promise((resolve, reject) =>
      apiServer.close((error) => (error ? reject(error) : resolve())),
    );
  });

  async function exchange(message) {
    child.stdin.write(`${JSON.stringify(message)}\n`);
    let timeout;
    try {
      const result = await Promise.race([
        responses.next(),
        new Promise((_, reject) => {
          timeout = setTimeout(() => reject(new Error("Timed out waiting for MCP response")), 5000);
          timeout.unref();
        }),
      ]);
      assert.equal(result.done, false);
      return JSON.parse(result.value);
    } finally {
      clearTimeout(timeout);
    }
  }

  const initialized = await exchange({
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: { protocolVersion: "2025-03-26" },
  });
  assert.equal(initialized.result.serverInfo.name, "guardian-assistant");
  child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`);

  const listed = await exchange({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  assert.deepEqual(
    listed.result.tools.map((tool) => tool.name),
    ["guardian_chat"],
  );

  const called = await exchange({
    jsonrpc: "2.0",
    id: 3,
    method: "tools/call",
    params: {
      name: "guardian_chat",
      arguments: { message: "Tolong jawab dalam bahasa Indonesia", responseLanguage: "id" },
    },
  });
  assert.equal(called.result.content[0].text, "Halo dari Guardian.");
  assert.deepEqual(receivedPayload, {
    messages: [{ role: "user", content: "Tolong jawab dalam bahasa Indonesia" }],
    context: "",
    responseLanguage: "id",
  });
});
