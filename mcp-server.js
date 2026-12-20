import { createInterface } from "node:readline";
import { RESPONSE_LANGUAGES, validateChatPayload } from "./lib/validation.js";

const SERVER_NAME = "guardian-assistant";
const SERVER_VERSION = "0.1.0";
const MAX_LINE_BYTES = 64 * 1024;
const DEFAULT_PROTOCOL_VERSION = "2025-03-26";
const SUPPORTED_PROTOCOL_VERSIONS = new Set([
  "2024-11-05",
  "2025-03-26",
  "2025-06-18",
  "2025-11-25",
]);
const DEFAULT_ENDPOINT = "http://127.0.0.1:3000/api/chat";
const endpoint = new URL(process.env.GUARDIAN_MCP_ENDPOINT ?? DEFAULT_ENDPOINT);

if (
  endpoint.protocol !== "http:" ||
  !["127.0.0.1", "localhost", "[::1]"].includes(endpoint.hostname) ||
  endpoint.pathname !== "/api/chat" ||
  endpoint.username ||
  endpoint.password ||
  endpoint.search ||
  endpoint.hash
) {
  throw new Error("GUARDIAN_MCP_ENDPOINT must be the local Guardian /api/chat endpoint");
}

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

function jsonRpcError(id, code, message) {
  send({ jsonrpc: "2.0", id, error: { code, message } });
}

function toolResult(id, text, isError = false) {
  send({
    jsonrpc: "2.0",
    id,
    result: { content: [{ type: "text", text }], isError },
  });
}

async function callGuardian(argumentsValue) {
  const payload = validateChatPayload({
    messages: [{ role: "user", content: argumentsValue?.message }],
    responseLanguage: argumentsValue?.responseLanguage ?? "auto",
  });
  const headers = { "content-type": "application/json" };
  if (process.env.GUARDIAN_ACCESS_TOKEN) {
    headers.authorization = `Bearer ${process.env.GUARDIAN_ACCESS_TOKEN}`;
  }
  const response = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(180000),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? `Guardian returned HTTP ${response.status}`);
  if (typeof result.answer !== "string" || !result.answer.trim()) {
    throw new Error("Guardian returned an empty answer");
  }
  return result.answer;
}

async function handleMessage(message) {
  if (!message || typeof message !== "object" || message.jsonrpc !== "2.0") {
    jsonRpcError(null, -32600, "Invalid JSON-RPC request");
    return;
  }
  if (typeof message.method !== "string") {
    jsonRpcError(message.id ?? null, -32600, "Request method is required");
    return;
  }
  if (message.id === undefined) return;

  if (message.method === "initialize") {
    const requestedVersion = message.params?.protocolVersion;
    if (typeof requestedVersion !== "string") {
      jsonRpcError(message.id, -32602, "MCP protocolVersion is required");
      return;
    }
    const protocolVersion = SUPPORTED_PROTOCOL_VERSIONS.has(requestedVersion)
      ? requestedVersion
      : DEFAULT_PROTOCOL_VERSION;
    send({
      jsonrpc: "2.0",
      id: message.id,
      result: {
        protocolVersion,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
      },
    });
    return;
  }

  if (message.method === "ping") {
    send({ jsonrpc: "2.0", id: message.id, result: {} });
    return;
  }

  if (message.method === "tools/list") {
    send({
      jsonrpc: "2.0",
      id: message.id,
      result: {
        tools: [
          {
            name: "guardian_chat",
            description:
              "Ask the local Guardian assistant for a response. This tool only sends a prompt to the configured local Guardian chat endpoint; it cannot access files, accounts, or perform external actions.",
            inputSchema: {
              type: "object",
              properties: {
                message: {
                  type: "string",
                  minLength: 1,
                  maxLength: 8000,
                  description: "The question or task to send to Guardian.",
                },
                responseLanguage: {
                  type: "string",
                  enum: Object.keys(RESPONSE_LANGUAGES),
                  default: "auto",
                  description: "Preferred response language.",
                },
              },
              required: ["message"],
              additionalProperties: false,
            },
          },
        ],
      },
    });
    return;
  }

  if (message.method === "tools/call") {
    const { name, arguments: argumentsValue } = message.params ?? {};
    if (name !== "guardian_chat") {
      toolResult(message.id, `Unknown Guardian tool: ${String(name)}`, true);
      return;
    }
    try {
      toolResult(message.id, await callGuardian(argumentsValue));
    } catch (error) {
      toolResult(message.id, error.message, true);
    }
    return;
  }

  jsonRpcError(message.id, -32601, `Method not found: ${message.method}`);
}

const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of input) {
  if (Buffer.byteLength(line, "utf8") > MAX_LINE_BYTES) {
    jsonRpcError(null, -32600, "MCP message exceeds the size limit");
    continue;
  }
  try {
    await handleMessage(JSON.parse(line));
  } catch (error) {
    jsonRpcError(null, -32700, `Invalid JSON-RPC message: ${error.message}`);
  }
}
