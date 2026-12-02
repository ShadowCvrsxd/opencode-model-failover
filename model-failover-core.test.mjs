import test from "node:test"
import assert from "node:assert/strict"
import { CHAIN, MAX_ATTEMPT, decide, isQuotaLike } from "./model-failover-core.mjs"

const primary = CHAIN[0]

test("429 on primary switches to the next model in the chain", () => {
  const result = decide({
    model: primary,
    error: { type: "provider.rate-limit", status: 429, message: "rate limit" },
    attempt: 1,
    decision: { retry: false },
  })
  assert.equal(result.decision.retry, true)
  assert.deepEqual(result.nextModel, CHAIN[1])
  assert.ok(result.decision.delay >= 0 && result.decision.delay <= 2000)
})

test("provider.quota is made retryable even though core would veto it", () => {
  const result = decide({
    model: primary,
    error: { type: "provider.quota", message: "free limit reached" },
    attempt: 1,
    decision: { retry: false },
  })
  assert.equal(result.decision.retry, true)
  assert.deepEqual(result.nextModel, CHAIN[1])
})

test("402 key_quota_exceeded message is classified as quota exhaustion", () => {
  const result = decide({
    model: primary,
    error: { type: "provider.unknown", status: 402, message: "This API key has reached its spend limit. key_quota_exceeded" },
    attempt: 1,
    decision: { retry: false },
  })
  assert.equal(isQuotaLike({ status: 402, message: "key_quota_exceeded" }), true)
  assert.deepEqual(result.nextModel, CHAIN[1])
})

test("auth failures are not switched", () => {
  const event = { model: primary, error: { type: "provider.auth", status: 401, message: "invalid api key" }, attempt: 1, decision: { retry: false } }
  assert.equal(isQuotaLike(event.error), false)
  assert.deepEqual(decide(event), {})
})

test("attempt at the hard cap is vetoed", () => {
  const result = decide({
    model: primary,
    error: { type: "provider.rate-limit", status: 429 },
    attempt: MAX_ATTEMPT,
    decision: { retry: false },
  })
  assert.deepEqual(result, { decision: { retry: false } })
})

test("chain advances on each retry and reaches the last model", () => {
  const seen = []
  for (const [i, model] of CHAIN.entries()) {
    const attempt = i + 2
    const result = decide({ model, error: { status: 429 }, attempt, decision: { retry: false } })
    seen.push(result.nextModel ?? null)
  }
  assert.deepEqual(seen, [...CHAIN.slice(1), null])
})

test("last model in chain has no next candidate", () => {
  const result = decide({
    model: CHAIN.at(-1),
    error: { type: "provider.rate-limit", status: 429 },
    attempt: 2,
    decision: { retry: false },
  })
  assert.deepEqual(result, { decision: { retry: false } })
})

test("non-quota transient keeps the core decision untouched", () => {
  const event = { model: primary, error: { type: "provider.timeout", message: "upstream timeout" }, attempt: 1, decision: { retry: true, delay: 500 } }
  assert.deepEqual(decide(event), {})
})
