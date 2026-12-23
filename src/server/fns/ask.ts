import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { askEnabled, askState, listAskModels, saveAsk, setAskEnabled } from '../ask'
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

/** POST, so the key never ends up in a URL. */
export const adminAskModels = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(z.object({ provider: z.enum(['cloudflare', 'openai']), url: z.string().trim().max(300), key: z.string().trim().max(500) }))
  .handler(({ data }) => listAskModels(data))

export const adminSetAskEnabled = createServerFn({ method: 'POST' })
  .middleware([adminOnly])
  .validator(z.object({ enabled: z.boolean() }))
  .handler(async ({ data }) => {
    await setAskEnabled(data.enabled)
    return { ok: true }
  })
