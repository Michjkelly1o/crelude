/**
 * Light theme semantic colors as resolved hex values for contexts that cannot read
 * CSS variables (e.g. @react-pdf/renderer). Keep in sync with `app/globals.css` `:root`
 * and primitive values in `docs/tokens.json`.
 */
export const lightSemantic = {
  background: '#fbfbf9', // --background (stone-25)
  foreground: '#292524', // --foreground / --primary (stone-800)
  mutedForeground: '#6a7282', // --muted-foreground (caption body)
  muted: '#f4f4f1', // --muted (stone-100)
  border: '#e7e5e4', // --border (stone-200)
  card: '#ffffff', // --card
} as const

export type LightSemantic = typeof lightSemantic
