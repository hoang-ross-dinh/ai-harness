// The settings and their allowed values. Pure and free of Node imports, so the server and the web part share one table.
// The names and defaults follow the Quarterdeck pane, so the two views of one fleet read the same.
export const CHOICES = {
  preset: ['default', 'high-contrast', 'colour-blind', 'monochrome'],
  time: ['relative', 'clock', 'dynamic'],
  box: ['3', '4', '5', '6', '8', '10', '12', '15'], // message rows
  blink: ['off', '1s', '2s', '3s', '5s'], // how long a receiver blinks
  speed: ['250', '500', '1000'], // milliseconds of one blink step
  style: ['reverse', 'pulse', 'bold', 'dim'],
  refresh: ['1s', '2s', '5s', '10s'],
  mode: ['collapse', 'cap'],
} as const

export type SettingKey = keyof typeof CHOICES
export type Settings = { [K in SettingKey]: (typeof CHOICES)[K][number] }

export const DEFAULTS: Settings = { preset: 'default', time: 'dynamic', box: '5', blink: '2s', speed: '500', style: 'pulse', refresh: '2s', mode: 'collapse' }
export const KEYS = Object.keys(CHOICES) as SettingKey[]

// The poll interval of a refresh choice. Only the server's poll uses it.
export const REFRESH_MS: Record<Settings['refresh'], number> = { '1s': 1000, '2s': 2000, '5s': 5000, '10s': 10000 }

export const isChoice = <K extends SettingKey>(key: K, v: unknown): v is Settings[K] => typeof v === 'string' && (CHOICES[key] as readonly string[]).includes(v)

// Checks a partial update. Returns the valid part, or the reason it is refused. A value is never coerced:
// `5` (a number) is refused where `"5"` is the choice, so a stored value always equals one of the listed choices.
export function parseUpdate(body: unknown): { ok: true; values: Partial<Settings> } | { ok: false; error: string } {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return { ok: false, error: 'expected a JSON object' }
  const values: Record<string, string> = {}
  for (const [k, v] of Object.entries(body)) {
    if (!Object.hasOwn(CHOICES, k)) return { ok: false, error: `unknown setting "${k}"` }
    if (!isChoice(k as SettingKey, v)) return { ok: false, error: `"${k}" must be one of ${CHOICES[k as SettingKey].join(', ')}` }
    values[k] = v as string
  }
  return { ok: true, values: values as Partial<Settings> }
}
