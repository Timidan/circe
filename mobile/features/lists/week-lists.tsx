import { Slot } from '@/lib/api'

/** Each list's name on a tab. */
export const SLOT_SHORT: Record<Slot, string> = {
  blue: 'Blue chip',
  sol: 'Solana',
  new: 'New',
  stock: 'Stock',
  gold: 'Gold or fund',
}

/** Tokens in these two lists live on Solana and carry its mark. */
export const onSolana = (slot: Slot) => slot === 'sol' || slot === 'new'
