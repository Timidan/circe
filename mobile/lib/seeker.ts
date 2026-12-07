import { getPrimarySkrDomain } from '@solana-mobile/skr-domain'
import { hasSeekerGenesisToken } from '@solana-mobile/skr-genesis-token'
import { Address, createSolanaRpc } from '@solana/kit'
import { useQuery } from '@tanstack/react-query'

// What a wallet says about its Seeker: its .skr name and whether it holds a Seeker Genesis Token. Both live on
// mainnet whatever network the game seals on, and both are read-only: nothing is signed or sent.
const mainnet = createSolanaRpc('https://api.mainnet-beta.solana.com')
const HOUR = 60 * 60 * 1000

/** The wallet's primary .skr name, or null. Left out quietly if mainnet does not answer. */
export function useSkrName(address: string | undefined) {
  return useQuery({
    enabled: !!address,
    queryFn: () => getPrimarySkrDomain(mainnet, address as Address),
    queryKey: ['skr-name', address],
    retry: false,
    // Names rarely change; the public RPC should not be asked on every screen.
    staleTime: HOUR,
  }).data
}

/** Whether the wallet holds a Seeker Genesis Token: true, false, or undefined while unknown. */
export function useGenesisToken(address: string | undefined) {
  return useQuery({
    enabled: !!address,
    queryFn: () => hasSeekerGenesisToken(mainnet, address as Address),
    queryKey: ['genesis-token', address],
    retry: false,
    staleTime: HOUR,
  }).data
}
