// ponytail: only the 3 models from omo.jsonc.bak.nemotron, no cooldown map or health probes.
// Ceiling: 2 switches per request (first retry is attempt 2) — the whole chain gets one try.
// Upgrade path: per-model cooldown + health probing if a provider stays down for long stretches.
export const CHAIN = [
  { providerID: "opencode", id: "hy4-flash-free" },
  { providerID: "omniroute", id: "nvidia/nvidia/nemotron-3-ultra-550b-a55b" },
  { providerID: "omniroute", id: "gemini/gemini-3.5-flash-lite" },
]

export const MAX_ATTEMPT = 4

const QUOTA_TYPES = new Set([
  "provider.rate-limit",
  "provider.quota",
  "provider.free-limit",
  "provider.budget-limit",
  "provider.model-budget-limit",
  "provider.go-limit",
])

const QUOTA_TEXT = /quota|rate.?limit|spend limit|usage limit|exhausted|key_quota_exceeded|insufficient/i

export const isQuotaLike = (error) => {
  if (error?.type === "provider.auth" || error?.status === 401 || error?.status === 403) return false
  if (QUOTA_TYPES.has(error?.type)) return true
  if (error?.status === 429 || error?.status === 402) return true
  return QUOTA_TEXT.test(`${error?.message ?? ""} ${error?.response?.body ?? ""}`)
}

const sameModel = (a, b) => a?.providerID === b?.providerID && a?.id === b?.id

export const decide = (event) => {
  if (!isQuotaLike(event.error)) return {}
  if ((event.attempt ?? 1) >= MAX_ATTEMPT) return { decision: { retry: false } }

  const index = CHAIN.findIndex((model) => sameModel(model, event.model))
  const next = CHAIN[index < 0 ? 1 : index + 1]
  if (!next) return { decision: { retry: false } }

  const raw = Number(event.error?.retryAfterMs)
  const delay = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 2000) : 250
  return { decision: { retry: true, delay }, nextModel: next }
}
