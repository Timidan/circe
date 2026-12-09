import { ReactNode } from 'react'
import { Linking, Pressable, Text, View } from 'react-native'
import { Icon, SolanaMark } from '@/components/icons'
import { Countdown } from '@/components/ui'
import { explorerUrl, networkOf, RoundDetail } from '@/lib/api'
import { short, when } from '@/lib/format'
import { color, type } from '@/lib/theme'

// A week from its deadline to its sealed result, in the order it happens. The two steps written to Solana carry their
// real transaction, so the chain is something a player can open, not a line of small print.

type State = 'done' | 'now' | 'next'

/** A step's mark. Its state is also said in words on the row; the shape only repeats it. */
function Mark({ state }: { state: State }) {
  return (
    <View
      style={{
        alignItems: 'center',
        backgroundColor: state === 'done' ? color.chalk : color.night,
        borderColor: state === 'done' ? color.chalk : state === 'now' ? color.volt : color.edge,
        borderRadius: 12,
        borderStyle: state === 'next' ? 'dashed' : 'solid',
        borderWidth: 2,
        height: 24,
        justifyContent: 'center',
        width: 24,
      }}
    >
      {state === 'done' ? <Icon name="check" size={14} tone={color.ink} /> : null}
    </View>
  )
}

/** A transaction on Solana as a link: Solana's mark, the short signature, and the way out to the explorer. */
function Tx({ tx, rpc, pending }: { tx: string | null; rpc: string; pending: boolean }) {
  if (!tx) return <Text style={type.small}>{pending ? 'Sending' : 'Written when this step is reached'}</Text>
  return (
    <Pressable
      accessibilityLabel={`Open transaction ${short(tx, 8, 6)} on Solana Explorer`}
      accessibilityRole="link"
      onPress={() => void Linking.openURL(explorerUrl(tx, rpc))}
      style={{ alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 8, minHeight: 44 }}
    >
      <SolanaMark size={14} />
      <Text style={type.mono(13, '400', color.soft)}>{short(tx, 8, 6)}</Text>
      <Text style={type.sans(13, '500', color.up)}>Confirmed</Text>
      <Icon name="external" size={15} tone={color.soft} />
    </Pressable>
  )
}

export function Timeline({ week }: { week: RoundDetail }) {
  const { round, seal, results_seal: results } = week
  const open = round.status === 'open'
  const live = round.status === 'live'
  const final = round.status === 'final'
  const rpc = seal?.rpc ?? results?.rpc ?? ''
  const network = rpc ? networkOf(rpc) : ''
  const on = `on Solana${network ? ` ${network}` : ''}`
  const count = seal?.squads ?? week.table.length
  const steps: { key: string; state: State; title: string; side?: string; under?: ReactNode }[] = [
    {
      key: 'lock',
      side: when(round.deadline),
      state: open ? 'now' : 'done',
      title: open ? 'Picks close' : 'Picks closed',
      under: open ? (
        <Text style={type.small}>
          In <Countdown until={round.deadline} style={type.mono(13)} />
        </Text>
      ) : (
        <Text style={type.small}>
          {count} {count === 1 ? 'squad' : 'squads'} fixed
        </Text>
      ),
    },
    {
      key: 'seal',
      state: seal?.transaction ? 'done' : 'next',
      title: `Entries sealed ${on}`,
      under: <Tx tx={seal?.transaction ?? null} rpc={rpc} pending={!open && !!seal?.root} />,
    },
    {
      key: 'play',
      state: live ? 'now' : final ? 'done' : 'next',
      title: live ? 'Scoring, live' : final ? 'Scored for 7 days' : 'Scoring for 7 days',
      under: live ? (
        <Text style={type.small}>
          Ends in <Countdown until={round.ends_at} style={type.mono(13)} />
        </Text>
      ) : null,
    },
    { key: 'final', side: when(round.ends_at), state: final ? 'done' : 'next', title: 'Final result' },
    {
      key: 'results',
      state: results?.transaction ? 'done' : 'next',
      title: `Results sealed ${on}`,
      under: <Tx tx={results?.transaction ?? null} rpc={rpc} pending={final && !!results?.root} />,
    },
  ]
  return (
    <View>
      {steps.map((s, i) => (
        <View key={s.key} style={{ flexDirection: 'row', gap: 12, paddingBottom: i < steps.length - 1 ? 16 : 0 }}>
          {/* The line down to the next step, behind the marks. */}
          {i < steps.length - 1 ? (
            <View
              style={{ backgroundColor: color.line, bottom: 0, left: 11, position: 'absolute', top: 24, width: 2 }}
            />
          ) : null}
          <Mark state={s.state} />
          <View style={{ flex: 1 }}>
            <View
              style={{
                alignItems: 'center',
                flexDirection: 'row',
                flexWrap: 'wrap',
                gap: 12,
                justifyContent: 'space-between',
                minHeight: 24,
              }}
            >
              <Text
                accessibilityLabel={s.state === 'now' ? `${s.title}, now` : s.title}
                style={type.sans(15, '500', s.state === 'next' ? color.soft : color.chalk)}
              >
                {s.title}
              </Text>
              {s.side ? <Text style={type.small}>{s.side}</Text> : null}
            </View>
            {s.under}
          </View>
        </View>
      ))}
    </View>
  )
}
