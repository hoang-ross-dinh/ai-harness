// The test environment has setTimeout; the host's lib set does not name it.
declare function setTimeout(fn: (...args: any[]) => void, ms?: number): unknown
