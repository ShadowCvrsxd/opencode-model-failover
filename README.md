# opencode-model-failover

> **Automatic model failover for OpenCode v2.4.3+** — rescues *in-flight* requests on quota/rate-limit by switching models mid-request. No manual config swapping.

[![OpenCode](https://img.shields.io/badge/OpenCode-2.4.3+-blue?logo=opencode)](https://opencode.ai)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

## Why

OpenCode retries the **same model** on 429/quota errors. When your provider hits limits, the request dies. This plugin intercepts the retry hook, switches to the next model in a predefined chain, and lets OpenCode continue the **current request** on the new model — zero context lost.

## Install

```bash
# Drop into your OpenCode config (auto-discovered)
cp model-failover.js ~/.config/opencode/plugins/
cp model-failover-core.mjs ~/.config/opencode/
# optional: tests
cp model-failover-core.test.mjs ~/.config/opencode/
```

Restart OpenCode. Plugin loads automatically — no config edits needed.

## Fallback Chain

| Order | Provider | Model |
|-------|----------|-------|
| 1 (primary) | `opencode` | `hy4-flash-free` |
| 2 | `omniroute` | `nvidia/nvidia/nemotron-3-ultra-550b-a55b` |
| 3 | `omniroute` | `gemini/gemini-3.5-flash-lite` |

Edit `CHAIN` in `model-failover-core.mjs` to customise.

## How It Works

```
User request → Agent (any) → Provider returns 429/402/quota
                    ↓
            retry hook fires
                    ↓
         decide(event) → quota-like?
                    ↓
              switchModel(next)
                    ↓
         OpenCode re-prepares context
                    ↓
            Request continues on new model
```

- **Per-request**: each agent/request fails over independently
- **Quota-only**: auth errors (401/403), timeouts, network errors — untouched
- **Hard cap**: `MAX_ATTEMPT = 4` (3 switches max per request)
- **Zero config**: drop files, restart, done

## Verify

```bash
# Syntax check
node --check ~/.config/opencode/plugins/model-failover.js

# Unit tests (8 cases)
node --test ~/.config/opencode/model-failover-core.test.mjs

# Live provider health
curl -s http://localhost:20128/v1/models  # omniroute
```

Logs show `loading plugin … model-failover.js` on startup.

## Architecture

```
model-failover-core.mjs   # Pure logic: CHAIN, MAX_ATTEMPT, isQuotaLike, decide()
model-failover-core.test.mjs  # 8 node:test cases (RED→GREEN)
plugins/model-failover.js # V2 plugin: async setup, retry hook, switchModel, dispose()
```

- **Runtime**: OpenCode provides `@opencode/plugin` — no npm install
- **Hook contract**: mutates `event.decision` (core reads it, ignores return value)
- **Cleanup**: `setup` returns `() => registration.dispose()` — no duplicate hooks on reload

## Requirements

- OpenCode v2.4.3+ (SHA `4e517ca`)
- Providers configured in `opencode.jsonc`: `opencode`, `omniroute` (tested), `openrouter` (optional)

## License

MIT — do whatever, just don't blame me when the model hallucinates.
