import type { MiddlewareHandler } from 'hono'

// Tailscale Serve sets `Tailscale-User-Login` and replaces any value a client sends. The header is only trustworthy because
// the server listens on 127.0.0.1 alone, so no other machine reaches it without passing through Tailscale Serve.
// That holds for other machines only. A page in the operator's own browser can reach 127.0.0.1 by DNS rebinding and set the header itself,
// so `hostGuard` (guard.ts) checks `Host` as well.
// Exact match only: no trimming, no case folding, no pattern.
// `devLogin` stands in for a missing header so a plain local browser can view the app. A present header still decides.
export function gate(allowlist: readonly string[], devLogin?: string): MiddlewareHandler {
  const allowed = new Set(allowlist)
  return async (c, next) => {
    const login = c.req.header('Tailscale-User-Login') ?? devLogin
    if (login === undefined || !allowed.has(login)) return c.text('Forbidden', 403)
    await next()
  }
}
