// Element tables for the tests that draw a pane without the host: each element is a plain { type, props, children } node.
import type { Props, SettingsUi, Ui } from '../../hooks/types.js'
import type { SettingsOpts } from '../../hooks/view/settings-pane.js'

const node = (type: string) => (p: Props) => ({ type, props: p, children: p.children })
export const drawTable: Ui = { Box: node('Box'), Text: node('Text'), Raster: (p: Props) => ({ type: 'Raster', props: p }) }
// With a Button that shows its label as its child.
export const buttonTable: SettingsUi = { ...drawTable, Button: (p: Props) => ({ type: 'Button', props: p, children: [p.label] }) }
// With a Button that has no child.
export const bareButtonTable: SettingsUi = { ...drawTable, Button: (p: Props) => ({ type: 'Button', props: p }) }

// The props of settingsPane with the saved and picked preset on default, 50 columns and no-op presses.
export const settingsProps = (over: Partial<SettingsOpts> = {}): SettingsOpts => ({ saved: 'default', picked: 'default', cols: 50, press: () => {}, ...over })
