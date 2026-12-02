import { Plugin } from "@opencode/plugin"
import { decide } from "../model-failover-core.mjs"

// ponytail: hook mutates event.decision (the return value is ignored by core).
// Ceiling: only quota-like failures switch; auth/transient errors keep OpenCode's own decision.
export default Plugin.define({
  id: "model-failover",
  async setup(ctx) {
    const registration = await ctx.session.hook("retry", async (event) => {
      const result = decide(event)
      if (result.nextModel) {
        try {
          await ctx.session.switchModel({
            sessionID: event.sessionID,
            model: { providerID: result.nextModel.providerID, id: result.nextModel.id },
          })
        } catch {
          event.decision = { retry: false }
          return
        }
      }
      if (result.decision) event.decision = result.decision
    })
    return () => registration.dispose()
  },
})
