// A station as the crew view model builds it.
import type { State, Station } from '../../hooks/types.js'

export const st = (id: string, state: State = 'idle'): Station => ({ id, kind: 'ship', name: id, state, age: '1m', last: 'ok' })
