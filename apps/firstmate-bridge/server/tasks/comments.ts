// The comment runner. The Bridge changes a comment only by running the comment command of a home, `bin/fm-bridge-comments.sh`, and
// never writes a beads graph or a firstmate queue itself. The command prints one JSON object and exits with a code, which this file
// maps to an HTTP status. The comment text goes on stdin: an argument shows in a process list and could look like an option.
import { execFile } from 'node:child_process'
import { childEnv } from '../proc.js'
import { commentScript } from './capability.js'

export const TASK_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/
export const COMMENT_ID = /^c-\d+$/
// The wait for the lock of the command is 20 seconds, so this limit is above it.
const TIMEOUT_MS = 45_000
const MAX_OUTPUT = 4 * 1024 * 1024

export interface CommentResult {
  status: 200 | 400 | 404 | 409 | 502
  body: Record<string, unknown>
}
// A test passes a fake. The default runs the command of the home.
export type RunComments = (home: string, args: string[], text?: string) => Promise<CommentResult>

const fail = (status: CommentResult['status'], code: string, message: string): CommentResult => ({ status, body: { error: { code, message } } })
// The messages of exit 1 and 3 hold folder names of the home, so the page gets a fixed text.
const FAILED = fail(502, 'script-failed', 'The comment command failed. The comments are unchanged.')
const NOT_BEADS = fail(409, 'not-beads', 'Comments are off for this home. The comment command finds no beads graph there.')

const object = (v: unknown): Record<string, unknown> | undefined => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined)

export function mapExit(code: number, stdout: string): CommentResult {
  let json: Record<string, unknown> | undefined
  try {
    json = object(JSON.parse(stdout))
  } catch {
    json = undefined
  }
  if (!json) return FAILED
  if (code === 0) {
    if (json.ok !== true) return FAILED
    const { schema: _schema, ok: _ok, ...data } = json
    return { status: 200, body: data }
  }
  if (code === 3) return NOT_BEADS
  const err = object(json.error)
  const message = typeof err?.message === 'string' ? err.message.slice(0, 500) : 'The comment command refused the request.'
  const text = typeof err?.code === 'string' ? err.code : 'refused'
  if (code === 2) return fail(400, text, message)
  if (code === 4) return fail(404, text, message)
  if (code === 5) return fail(409, text, message)
  return FAILED
}

export const createRunComments = (timeoutMs = TIMEOUT_MS): RunComments => (home, args, text) =>
  new Promise((resolve) => {
    // execFile starts the file itself, with no shell. The environment has no BEADS_DIR: the command picks the graph of the home.
    const child = execFile(commentScript(home), ['--home', home, ...args], { cwd: home, env: childEnv(), timeout: timeoutMs, maxBuffer: MAX_OUTPUT }, (err, stdout) => {
      const code = err === null ? 0 : (err as { code?: unknown }).code
      resolve(typeof code === 'number' ? mapExit(code, stdout) : FAILED)
    })
    child.stdin?.on('error', () => undefined) // the command may exit before it reads its input
    child.stdin?.end(text ?? '')
  })
export const runComments = createRunComments()

export interface Counts {
  open: number
  unsent: number
}
const array = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

// The counts of each task from one `list` answer. A thread is open until it is resolved. A comment is unsent while it is saved.
export function countComments(body: Record<string, unknown>): Record<string, Counts> {
  const out: Record<string, Counts> = {}
  for (const t of array(body.tasks)) {
    const task = object(t)
    if (!task || typeof task.task !== 'string') continue
    const counts: Counts = { open: 0, unsent: 0 }
    for (const th of array(task.threads)) {
      const thread = object(th)
      if (!thread) continue
      if (thread.status !== 'resolved') counts.open++
      for (const c of [thread, ...array(thread.replies)]) if (object(c)?.state === 'saved') counts.unsent++
    }
    out[task.task] = counts
  }
  return out
}
