// Whether comments work in a home. They do when the home keeps its tasks in beads and its own firstmate copy has the comment command:
// that command is the only way the Bridge touches a comment, so a home without it has no comment box.
import { stat } from 'node:fs/promises'

export const COMMENT_SCRIPT = 'bin/fm-bridge-comments.sh'
export const commentScript = (home: string) => `${home}/${COMMENT_SCRIPT}`

export type CommentsOff = 'not-beads' | 'no-script'
export const OFF_TEXT: Record<CommentsOff, string> = { 'not-beads': 'This home does not use beads, so it has no comments.', 'no-script': 'This home has no comment command, so it has no comments.' }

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
