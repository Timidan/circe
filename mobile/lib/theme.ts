import { TextStyle } from 'react-native'

// circe's look, the same tokens as the web app's globals.css: true black, white type, one violet for what is yours
// or selected, green and red for moves only. Surfaces are flat: a box is a step lighter than the page.
export const color = {
  night: '#000000',
  pitch: '#0f0f0f',
  raised: '#1a1a1a',
  line: '#222222',
  edge: '#5e5e5e',
  chalk: '#ffffff',
  soft: '#9b9b9b',
  volt: '#a97bff',
  ink: '#000000',
  up: '#35d98a',
  down: '#ff6b6b',
  solA: '#9945ff',
  solB: '#14f195',
  // The tab track: a tint of white, so it shows on the page and inside a card alike.
  track: 'rgba(255,255,255,0.08)',
} as const

/** The page's side gutter. */
export const gutter = 16

// Geist for reading, titles and scores; Geist Mono for prices, tickers and hashes. Both are built into the APK
// (app.json, expo-font). Nothing is set heavier than 600.
const sans = (size: number, weight: '400' | '500' | '600' = '400', tone: string = color.chalk): TextStyle => ({
  color: tone,
  fontFamily: 'Geist',
  fontSize: size,
  fontWeight: weight,
})

export const type = {
  /** Scores and titles: regular weight, tight tracking, large and quiet. */
  display: (size: number): TextStyle => ({ ...sans(size), letterSpacing: size * -0.04, lineHeight: size * 1.08 }),
  body: sans(16),
  strong: sans(16, '500'),
  small: sans(13, '400', color.soft),
  label: sans(15, '500'),
  /** Prices, changes, tickers and hashes. */
  mono: (size: number, weight: '400' | '500' | '600' = '400', tone: string = color.chalk): TextStyle => ({
    color: tone,
    fontFamily: 'GeistMono',
    fontSize: size,
    fontVariant: ['tabular-nums'],
    fontWeight: weight,
    letterSpacing: size * -0.02,
  }),
  sans,
}
