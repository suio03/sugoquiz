import { createServerFn } from '@tanstack/react-start'

// The bank is imported inside the handlers so that it never reaches the browser bundle.
export const getArchiveList = createServerFn({ method: 'GET' }).handler(async () => (await import('../server/archive')).list())
export const getArchiveDay = createServerFn({ method: 'GET' })
  .validator((n: number) => n)
  .handler(async ({ data }) => (await import('../server/archive')).day(data))
