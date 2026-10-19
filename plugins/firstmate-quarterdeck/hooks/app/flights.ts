// quarterdeck flights: the flight dots of the lanes. A crew taken into the drawing makes them (ingest), the frame timer of
// the poll moves them, and the Rasters are repainted in place (paintKeys).
import type { EngineInterface as Host } from 'claude-code'
import type { Crew, Mode } from '../types.js'
import { diffMessages } from '../model/crew.js'
import { plan } from '../view/plan.js'
import { boxRows } from '../model/box.js'
import { Flight, flightPath, paintTriplets, scheduleRelays, toBase64 } from '../view/anim.js'
import { PANE } from './panes.js'
import { session } from './session.js'

const MAX_FLIGHTS = 6 // a burst shows its newest flights only

// The plan of the drawing: the crew in the layout the pane has now (its width and rows and the box height). The flights and the
// drawing both take it, so a flight walks the lanes that are drawn.
export function planOf(crew: Crew, now: number, mode: Mode) {
  return plan(crew, { mode, now, cols: session.paneCols, rows: session.paneRows, box: boxRows(session.saved.box) })
}

export function paint(key: string, rows: string[], colours?: number[][]) {
  return toBase64(paintTriplets(rows, key, session.flights, session.theme.lane.rgb, colours))
}

function rowsOf(key: string) {
  if (!session.lastPlan) return null
  return key === 'lanes' ? session.lastPlan.lanes : null
}

// Repaint the named Rasters in place. A denied blit (not mounted yet, resized) is skipped: the next frame or drawing repaints.
export async function paintKeys($: Host, keys: Set<string>) {
  for (const key of keys) {
    const rows = rowsOf(key)
    if (rows) await $.ui.blit({ requestId: PANE, key, cells: paint(key, rows, session.lastPlan!.graph?.colours(session.theme)), columns: [...rows[0]!].length, rows: rows.length })
  }
}

export function stopFlights() {
  session.frameTimer?.cancel()
  session.frameTimer = undefined
  session.flights = []
  session.frames = 0
}

// Take a new crew into the drawing: diff it against the last one, plan the layout and make the flights.
// The caller redraws and starts the frame timer.
// Both the live poll and the demo come through here, so they share one drawing path.
export function ingest(next: Crew, now: number, viewMode: Mode) {
  const d = diffMessages(session.crew, next, now)
  session.crew = next
  session.shown = { crew: next, log: d.log, now, mode: viewMode }
  session.lastPlan = planOf(next, now, viewMode)
  // The layout may have changed: a flight moves to its hop's new cells, and one whose hop is not drawn any more is dropped.
  session.flights = session.flights.map((f) => f.follow(session.lastPlan!)).filter((f): f is Flight => f !== null)
  // One flight per hop and direction (d.flights is newest first), and at most MAX_FLIGHTS alive, the newest winning.
  const seen = new Set<string>()
  const fresh: Flight[] = []
  for (const m of d.flights) {
    const path = flightPath(session.lastPlan, m)
    const id = path && path.id + '|' + m.dir
    if (path && !seen.has(id!)) {
      seen.add(id!)
      fresh.push(new Flight(path, m, session.theme))
    }
  }
  session.flights = [...fresh, ...session.flights].slice(0, MAX_FLIGHTS)
  scheduleRelays(session.flights, new Set(fresh)) // a relay waits for the flight before it
}
