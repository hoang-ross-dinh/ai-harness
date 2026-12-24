import type { MiddlewareHandler } from 'hono'

// The identity gate and the loopback bind do not stop a web page of another origin from posting to 127.0.0.1 when `devLogin` stands in
// for the Tailscale header. This guard covers every request that changes something. A request passes only when all five checks hold:
//  1. `Origin`, when present, has the host of the request.
//  2. `Sec-Fetch-Site`, when present, is same-origin or none.
//  3. A body is JSON, so a plain form post is refused.
//  4. The request has `X-Bridge-Write: 1`. A page of another origin cannot add a custom header without a preflight, and the server
//     answers no preflight with a CORS header, so this check alone stops a cross-origin fetch.
//  5. Without the Tailscale header, the host is a loopback name. This stops DNS rebinding, where the page origin and host match.
export const WRITE_HEADER = 'X-Bridge-Write'
const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]'])
const hostName = (host: string) => host.replace(/:\d+$/, '').toLowerCase()

export function writeGuard(): MiddlewareHandler {
  return async (c, next) => {
    if (c.req.method === 'GET' || c.req.method === 'HEAD') return next()
    const h = (name: string) => c.req.header(name)
    const host = h('Host') ?? ''
    const origin = h('Origin')
    let sameOrigin = true
    if (origin !== undefined) {
      try {
        sameOrigin = new URL(origin).host.toLowerCase() === host.toLowerCase()
      } catch {
        sameOrigin = false // the value `null` of a sandboxed page, or text that is not a URL
      }
    }
    const site = h('Sec-Fetch-Site')
    const type = h('Content-Type')
    const length = h('Content-Length')
    const hasBody = (length !== undefined && length !== '0') || h('Transfer-Encoding') !== undefined
    const jsonOk = !(type !== undefined || hasBody) || /^application\/json\s*(;|$)/i.test(type ?? '')
    const loopbackOk = h('Tailscale-User-Login') !== undefined || LOOPBACK.has(hostName(host))
    const ok = sameOrigin && (site === undefined || site === 'same-origin' || site === 'none') && jsonOk && h(WRITE_HEADER) === '1' && loopbackOk
    return ok ? next() : c.json({ error: { code: 'forbidden', message: 'The request does not come from the Bridge page.' } }, 403)
  }
}
