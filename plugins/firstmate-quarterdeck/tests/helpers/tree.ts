// Walkers over a rendered element tree.
export const walk = (n: any, out: any[] = []): any[] => (typeof n === 'string' ? out : (out.push(n), (n.children ?? []).forEach((c: any) => walk(c, out)), out))
export const textOf = (n: any): string => (typeof n === 'string' ? n : (n.children ?? []).map(textOf).join(''))
