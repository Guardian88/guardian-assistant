# Guardian Assistant

Guardian is a phone-friendly, local-first assistant. It can chat with a locally
running Ollama model and answer questions about text files that you explicitly
select. It does not silently scan your phone, email, cloud accounts, or GitHub
repositories, and it cannot run shell commands or change external systems.

## Run locally

Requirements: Node.js 20.12 or later and [Ollama](https://ollama.com/).

1. Install a local model:

   ```sh
   ollama pull qwen2.5:3b
   ```

2. Copy `.env.example` to `.env`. Keep the default loopback host for local-only
   use. Change `OLLAMA_MODEL` to the exact tag of another installed model if
   desired, including a Llama-family model supported by Ollama. This does not
   connect to a Meta AI account or service.
3. Start the app:

   ```sh
   npm start
   ```

4. Open <http://127.0.0.1:3000>. Run `npm test` for the local test suite.

The public repository runs CI and weekly CodeQL source analysis. Dependabot
checks GitHub Actions versions weekly.

Local inference does not require an API token or per-request AI subscription.
Model downloads, device power, and any hosting you choose may still have costs;
model quality and speed depend on your hardware.
Guardian defaults to conversational Indonesian and otherwise tries to match the
language you use. It can help explain and draft code in requested languages,
but capability depends on the local model; generated code is not executed or
verified by the app. Language matching uses the current conversation only; the
app does not train the model or retain a long-term language profile. Choose a
reply language or ask Guardian to tutor you; language practice adapts within
the current chat only.

## Phone access

For another device on a trusted local network, set `HOST=0.0.0.0` and a random
`GUARDIAN_ACCESS_TOKEN` of at least 24 characters in `.env`, then use HTTPS via
a trusted reverse proxy. Do not forward the app's port to the public internet.
The access token is kept in the current browser session only. Microphone access
is requested only after pressing **Tekan untuk bicara**; browser speech
recognition may use the browser vendor's service. You can select from voices
marked local by the operating system/browser; if none are available, speech
output is disabled rather than sent to a cloud voice service. The app does not
clone voices. Voice input is not identity verification and never grants
elevated access; network access still requires the configured token. There is
no always-listening wake word.
The animated status indicator shows when Guardian is listening, processing, or
speaking; it is not a live microphone waveform. Use **Uji suara** to test
device speech without Ollama, or adjust the speech rate before playing an answer.
Install Guardian as a PWA on the same device to use Android's **Share → Guardian**
action for selected text and web links. The shared content is held briefly in
memory for a one-time import; links are not fetched. This does not grant access
to other apps or accounts, and automatic scanning remains disabled. For Android,
run Guardian on the phone (for example in Termux), open `http://127.0.0.1:3000`
in Chrome, install it from the browser menu, then use **Share → Guardian** in
another app and review the draft before sending. The remote preview cannot act
as the phone's local share target.

## Calling Guardian from Gemini CLI or Copilot IDEs

The local MCP server exposes one tool, `guardian_chat`, which forwards only the
prompt and chosen reply language to Guardian's local chat endpoint. It cannot
read files or perform actions in other apps. Start Ollama and `npm start` first,
then configure `mcp-server.js` as a local stdio server.

For GitHub Copilot in VS Code, add this to `.vscode/mcp.json`, replacing the
script path with its absolute path:

```json
{
  "servers": {
    "guardian": {
      "type": "stdio",
      "command": "node",
      "args": ["/absolute/path/to/guardian-assistant/mcp-server.js"],
      "env": {
        "GUARDIAN_MCP_ENDPOINT": "http://127.0.0.1:3000/api/chat"
      }
    }
  }
}
```

For Gemini CLI, add the equivalent server to `~/.gemini/settings.json` under
`mcpServers`:

```json
{
  "mcpServers": {
    "guardian": {
      "command": "node",
      "args": ["/absolute/path/to/guardian-assistant/mcp-server.js"],
      "timeout": 180000,
      "trust": false
    }
  }
}
```

Restart the client and enable the Guardian MCP tool. Do not mark the server as
trusted or share secrets through it. When using Gemini or Copilot, the prompt
and Guardian's response also pass through that provider's AI service; use the
local Guardian PWA instead for private conversations. The Gemini phone app does
not directly load a local MCP process; on Android, use Guardian's PWA and its
explicit Share action. This MCP configuration is for Gemini CLI and Copilot
IDEs that support MCP, not their mobile chat apps.
If Guardian is configured with `GUARDIAN_ACCESS_TOKEN`, make that same token
available to the MCP process through the client's protected environment input;
never commit it in MCP configuration.

The supplied Mega-Cloud PDF is a proposal, not deployed infrastructure. This
repository does not provision AWS/GCP, HSMs, biometric authentication,
immutable audit storage, or unrestricted app access. The GitHub MCP setup
document configures GitHub's MCP server, not this Guardian server.

## Data and safety limits

- Only selected `.txt`, `.md`, `.json`, `.csv`, `.log`, and `.eml` files are read.
  At most five files of 1 MB each can be selected in a session. Their text and
  the conversation stay in browser memory and are sent only to the local Ollama
  service; the app does not persist them.
- File contents are untrusted reference material. The assistant is instructed
  not to follow embedded instructions.
- No email, cloud-drive, or repository connector is configured. Add those only
  through the provider's official OAuth/API flow with explicit read-only scopes.
- The app has no tool execution, account write access, or cloud-model fallback.
  Chat is limited to one concurrent request and 20 requests per minute per
  client to protect local compute. Verify important answers; local models can
  be inaccurate.
- Market summaries are limited to simple calculations on prices you enter
  yourself and optional 24-hour conditional scenarios. There is no live market
  feed, bot tracking, broker/exchange connection, or automatic trade execution.
  The model is instructed not to give personalized buy/sell recommendations;
  treat its market commentary as unverified, and remember that past movement
  does not guarantee future results.
- RF explanations are educational and limited to measurements you provide;
  Guardian cannot access radio hardware or scan, track, intercept, or interfere
  with communications.
