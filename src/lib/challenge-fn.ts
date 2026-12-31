import { createServerFn } from '@tanstack/react-start'

// Imported inside the handler so that the bank never reaches the browser bundle.
export const getChallenge = createServerFn({ method: 'GET' })
  .validator((id: string) => id)
  .handler(async ({ data }) => {
    const [{ env }, { preview }] = await Promise.all([import('cloudflare:workers'), import('../server/challenge')])
    return preview(env.DB, data)
  })
