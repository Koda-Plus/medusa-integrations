import { STATS_CACHE_MS } from "../../modules/bunny/lib/constants"
import { pickPullZone } from "../../modules/bunny/lib/account"
import type { OverviewResponse } from "../../modules/bunny/lib/contract"
import { isBunnyError } from "../../modules/bunny/lib/errors"
import { cached, type BunnyRuntime } from "./runtime"

const DAYS = 30

type AccountAnswer = NonNullable<OverviewResponse["account"]> & { optimizer: boolean }

/** Storage use and 30 days of traffic. A refusal is part of the answer: the files work without the API key. */
export function loadAccount(rt: BunnyRuntime, fresh = false): Promise<AccountAnswer | null> {
  const account = rt.account
  if (!account) return Promise.resolve(null)
  return cached(rt, "traffic", STATS_CACHE_MS, fresh, async () => {
    const answer: AccountAnswer = { traffic: null, zoneBytes: null, zoneFiles: null, monthCharges: null, error: null, optimizer: false }
    try {
      const zone = await account.zone()
      answer.zoneBytes = zone.bytes
      answer.zoneFiles = zone.files
      const pull = pickPullZone(zone, rt.o)
      if (pull) {
        answer.optimizer = pull.optimizer
        answer.monthCharges = pull.monthCharges
        const to = new Date()
        answer.traffic = await account.traffic(pull.id, new Date(to.getTime() - (DAYS - 1) * 86_400_000), to)
      } else {
        answer.error = { code: "no_pull_zone", message: "No pull zone of this storage zone serves the CDN address" }
      }
    } catch (e) {
      const message = rt.svc.mask(e instanceof Error ? e.message : e)
      rt.svc.getLogger().warn(`[bunny] Statistics: ${message}`)
      answer.error = { code: isBunnyError(e) ? e.code : "bunny_error", message }
    }
    return answer
  })
}

/** The option wins; without it Bunny is asked, when there is a key to ask with. */
export async function optimizerOn(rt: BunnyRuntime): Promise<boolean> {
  if (rt.o.optimizer !== null) return rt.o.optimizer
  return (await loadAccount(rt))?.optimizer ?? false
}
