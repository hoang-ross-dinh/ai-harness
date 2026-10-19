// CIELAB distance of two colours (rgb numbers) as a person sees them: with normal vision, or with protanopia or
// deuteranopia simulated (Machado 2009, severity 1).
const CVD = {
  normal: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
}
const lab = (rgb: number, view: keyof typeof CVD) => {
  const lin = [16, 8, 0].map((s) => (((rgb >> s) & 255) / 255) ** 2.2)
  const [r, g, b] = CVD[view].map((row) => row[0]! * lin[0]! + row[1]! * lin[1]! + row[2]! * lin[2]!)
  const xyz = [0.4124 * r! + 0.3576 * g! + 0.1805 * b!, 0.2126 * r! + 0.7152 * g! + 0.0722 * b!, 0.0193 * r! + 0.1192 * g! + 0.9505 * b!]
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  const [fx, fy, fz] = [xyz[0]! / 0.95047, xyz[1]!, xyz[2]! / 1.08883].map(f)
  return [116 * fy! - 16, 500 * (fx! - fy!), 200 * (fy! - fz!)]
}
export const dE = (a: number, b: number, view: keyof typeof CVD = 'normal') => Math.hypot(...lab(a, view).map((v, i) => v - lab(b, view)[i]!))
export const VIEWS = Object.keys(CVD) as (keyof typeof CVD)[]
