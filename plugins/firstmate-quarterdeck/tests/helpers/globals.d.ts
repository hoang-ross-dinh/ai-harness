// The test environment has setTimeout and console; the host's lib set does not name them.
declare function setTimeout(fn: (...args: any[]) => void, ms?: number): unknown
declare const console: { log(...args: unknown[]): void }
