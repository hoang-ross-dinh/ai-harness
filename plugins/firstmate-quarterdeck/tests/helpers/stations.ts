// A station as the crew view model builds it.
export const st = (id: string, state = 'idle') => ({ id, kind: 'ship', name: id, state, age: '1m', last: 'ok' })
