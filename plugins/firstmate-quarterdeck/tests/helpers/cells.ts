// Decoders for the raster a blit carries: base64 of 3 words (char, fg, bg) per cell.
export const cellsOf = (b64: string) => new Uint32Array(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)).buffer)
export const pack = (words: number[]) => btoa(String.fromCharCode(...new Uint8Array(Uint32Array.from(words).buffer)))
export const cell = (b: { cells: string; columns?: number }, r: number, c: number) => {
  const words = cellsOf(b.cells)
  const i = (r * b.columns! + c) * 3
  return { ch: String.fromCodePoint(words[i]!), fg: words[i + 1] }
}
export const glyph = (b: { cells: string; columns?: number }, r: number, c: number) => cell(b, r, c).ch
