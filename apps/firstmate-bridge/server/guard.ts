import type { MiddlewareHandler } from 'hono'

// The identity gate and the loopback bind do not stop a web page of another origin from reaching 127.0.0.1. With DNS rebinding the page
// origin and the `Host` header match, so the page is same-origin: it can read, and it can set any header, `Tailscale-User-Login` too.
// `hostGuard` therefore checks `Host` on every request, with or without that header. `writeGuard` adds the checks for a request that
// changes something. A request passes it only when all four hold:
//  1. `Origin`, when present, has the host of the request.
//  2. `Sec-Fetch-Site`, when present, is same-origin or none.
//  3. A body is JSON, so a plain form post is refused.
//  4. The request has `X-Bridge-Write: 1`. A page of another origin cannot add a custom header without a preflight, and the server
//     answers no preflight with a CORS header, so this check alone stops a cross-origin fetch.
export const WRITE_HEADER = 'X-Bridge-Write'
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]'])
const hostName = (host: string) => host.replace(/:\d+$/, '').toLowerCase()

// A name other than loopback passes only when it is the configured `tailnetHost`, the name that Tailscale Serve forwards in `Host`.
// The caller lowercases `tailnetHost`. The match is exact, so a name that merely contains it does not pass.
export function hostGuard(tailnetHost?: string): MiddlewareHandler {
  return async (c, next) => {
    const name = hostName(c.req.header('Host') ?? '')
    return LOOPBACK.has(name) || name === tailnetHost ? next() : c.text('Forbidden', 403)
  }
}

export function writeGuard(): MiddlewareHandler {
  return async (c, next) => {
    if (c.req.method === 'GET' || c.req.method === 'HEAD') return next()
    const h = (name: string) => c.req.header(name)
    const origin = h('Origin')
    let sameOrigin = true
    if (origin !== undefined) {
      try {
        sameOrigin = new URL(origin).host.toLowerCase() === (h('Host') ?? '').toLowerCase()
      } catch {
        sameOrigin = false // the value `null` of a sandboxed page, or text that is not a URL
      }
    }
    const site = h('Sec-Fetch-Site')
    const type = h('Content-Type')
    const length = h('Content-Length')
    const hasBody = (length !== undefined && length !== '0') || h('Transfer-Encoding') !== undefined
    const jsonOk = !(type !== undefined || hasBody) || /^application\/json\s*(;|$)/i.test(type ?? '')
    const ok = sameOrigin && (site === undefined || site === 'same-origin' || site === 'none') && jsonOk && h(WRITE_HEADER) === '1'
    return ok ? next() : c.json({ error: { code: 'forbidden', message: 'The request does not come from the Bridge page.' } }, 403)
  }
}
