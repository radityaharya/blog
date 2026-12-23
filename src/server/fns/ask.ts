import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { askEnabled, askState, saveAsk, setAskEnabled } from '../ask'
import { adminOnly } from '../auth'

export const getAskEnabled = createServerFn({ method: 'GET' }).handler(askEnabled)

export const adminAskState = createServerFn({ method: 'GET' }).middleware([adminOnly]).handler(askState)

export const adminSaveAsk = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(
    z.object({
      provider: z.enum(['cloudflare', 'openai']),
      cfModel: z.string().trim().max(200),
      url: z.union([z.literal(''), z.url().max(300)]),
      model: z.string().trim().max(200),
      key: z.string().trim().max(500),
      notes: z.string().max(5000),
      dailyLimit: z.number().int().min(1).max(5000),
    }),
  )
  .handler(async ({ data }) => {
    await saveAsk(data)
    return { ok: true }
  })

export const adminSetAskEnabled = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(z.object({ enabled: z.boolean() }))
  .handler(async ({ data }) => {
    await setAskEnabled(data.enabled)
    return { ok: true }
  })
