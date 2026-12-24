// Whether comments work in a home. They do when the home keeps its tasks in beads and its own firstmate copy has the comment command:
// that command is the only way the Bridge touches a comment, so a home without it has no comment box.
import { stat } from 'node:fs/promises'
import { MAIN_HOME } from './homes.js'

export const COMMENT_SCRIPT = 'bin/fm-bridge-comments.sh'
export const commentScript = (home: string) => `${home}/${COMMENT_SCRIPT}`

export type CommentsOff = 'not-beads' | 'no-script'
// What the captain reads when comments are off. Each text names the home, says what is wrong and says what to do, because the
// captain cannot tell from the page alone why a box is missing. The main home is named by its role, since its id is `_main`.
export const homeName = (id: string) => (id === MAIN_HOME ? 'the first mate' : id)
export const offText = (reason: CommentsOff, id: string): string =>
  reason === 'no-script'
    ? `Comments are off for ${homeName(id)}. Its copy of firstmate is too old: ${COMMENT_SCRIPT} is missing or not executable. Update that home, then reload this page.`
    : `Comments are off for ${homeName(id)}. It keeps its tasks in a markdown backlog, and comments need beads. Set backend = "beads" in its .tasks.toml, then reload this page.`

// An executable regular file. `stat` follows a symbolic link, so a linked script counts.
export type CanRun = (path: string) => Promise<boolean>
export const canRun: CanRun = async (path) => {
  try {
    const s = await stat(path)
    return s.isFile() && (s.mode & 0o111) !== 0
  } catch {
    return false
  }
}
