import { Hono } from 'hono'
import { streamSSE } from 'hono/streaming'
import type { CrewPayload, Feed } from '../feed.js'

// The first event is the current crew, then one event for each change. `crew` is the whole state, so a client that
// reconnects replaces what it holds with the first event and needs no replay.
const streamCrew = (feed: Feed) => (c: Parameters<typeof streamSSE>[0]) =>
  streamSSE(c, async (stream) => {
    let queue = Promise.resolve() // writes stay in order
    const send = (p: CrewPayload) => {
      queue = queue.then(() => stream.writeSSE({ event: 'crew', data: JSON.stringify(p) })).catch(() => undefined)
    }
    const stop = await feed.subscribe(send)
    // A client that left while the first read ran has already aborted, and onAbort would never fire for it.
    if (!stream.aborted) await new Promise<void>((resolve) => stream.onAbort(resolve))
    stop()
  })

export const crewRoutes = (feed: Feed) =>
  new Hono().get('/', async (c) => c.json(await feed.current())).get('/stream', streamCrew(feed))
