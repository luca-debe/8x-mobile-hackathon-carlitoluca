import { useFonts } from 'expo-font'
import {
  InstrumentSerif_400Regular,
  InstrumentSerif_400Regular_Italic,
} from '@expo-google-fonts/instrument-serif'
import {
  InstrumentSans_400Regular,
  InstrumentSans_500Medium,
  InstrumentSans_600SemiBold,
  InstrumentSans_700Bold,
} from '@expo-google-fonts/instrument-sans'
import { DMMono_400Regular, DMMono_500Medium } from '@expo-google-fonts/dm-mono'

/**
 * Three voices, and no more.
 *
 * - **Serif** (Instrument Serif) — the human voice. The greeting, the one
 *   headline per surface. Endurance running has an editorial print tradition
 *   and borrowing it is what stops this looking like every other tracker.
 * - **Sans** (Instrument Sans) — the interface voice. Same foundry as the
 *   serif, so the pairing is designed rather than assembled.
 * - **Mono** (DM Mono) — the instrument voice. Every number, every uppercase
 *   label. Times, distances and countdowns are readouts, so they get tabular
 *   glyphs and the visual authority that goes with them.
 *
 * With real font files loaded, weight is selected by family name. `fontWeight`
 * is never set alongside `fontFamily` — that asks the OS to synthesize a
 * weight it already has, and the result is a smeared fake bold.
 */
export const font = {
  serif: 'InstrumentSerif_400Regular',
  serifItalic: 'InstrumentSerif_400Regular_Italic',
  sans: 'InstrumentSans_400Regular',
  sansMedium: 'InstrumentSans_500Medium',
  sansSemibold: 'InstrumentSans_600SemiBold',
  sansBold: 'InstrumentSans_700Bold',
  mono: 'DMMono_400Regular',
  monoMedium: 'DMMono_500Medium',
} as const

/** Resolves once the typefaces are on the device. Gate the UI on it. */
export function useAppFonts(): boolean {
  const [loaded, error] = useFonts({
    InstrumentSerif_400Regular,
    InstrumentSerif_400Regular_Italic,
    InstrumentSans_400Regular,
    InstrumentSans_500Medium,
    InstrumentSans_600SemiBold,
    InstrumentSans_700Bold,
    DMMono_400Regular,
    DMMono_500Medium,
  })
  // A font that fails to fetch must not leave the app on a blank screen —
  // render on the system fallback instead.
  return loaded || error !== null
}
