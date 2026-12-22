import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import type { AiUsage } from '#/lib/types'
import { aiUsageState, connectAiUsage, disconnectAiUsage, publicAiUsage, showAiUsage } from '../ai-usage'
import { adminOnly } from '../auth'

export const getAiUsage = createServerFn({ method: 'GET' }).handler(async (): Promise<AiUsage | null> => {
  try {
    return await publicAiUsage()
  } catch {
    return null
  }
})

export const adminAiUsage = createServerFn({ method: 'GET' }).middleware([adminOnly]).handler(aiUsageState)

export const adminConnectAiUsage = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(z.object({ url: z.url().max(300), key: z.string().trim().max(500) }))
  .handler(async ({ data }) => {
    await connectAiUsage(data)
    return { ok: true }
  })

export const adminShowAiUsage = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(z.object({ shown: z.boolean() }))
  .handler(async ({ data }) => {
    await showAiUsage(data.shown)
    return { ok: true }
  })

export const adminDisconnectAiUsage = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .handler(async () => {
    await disconnectAiUsage()
    return { ok: true }
  })
