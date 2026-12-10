import { useMutation, useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, Text, TextInput, View } from 'react-native'
import { Icon } from '@/components/icons'
import { Screen } from '@/components/shell'
import { Button, Segments } from '@/components/ui'
import { api, LeagueRef, LeagueRules } from '@/lib/api'
import { ordinal } from '@/lib/format'
import { useLeague, useMe, useOpenRound } from '@/lib/queries'
import { color, type } from '@/lib/theme'

export const FORMAT: Record<LeagueRules['format'], string> = {
  classic: 'Classic',
  h2h: 'Head to head',
  survivor: 'Survivor',
}
const FORMAT_DOES: Record<LeagueRules['format'], string> = {
  classic: 'Most points over the season wins.',
  h2h: 'A match against one player each week: 3 for a win, 1 for a draw.',
  survivor: 'Your captain must finish in the top half of its list, or you lose a life.',
}

export const field = [
  type.body,
  {
    backgroundColor: 'transparent',
    borderColor: color.edge,
    borderRadius: 12,
    borderWidth: 1,
    height: 48,
    paddingHorizontal: 12,
  },
]

/** One of your leagues: its name, its format, and where you stand in it once the table has loaded. */
function LeagueLine({ league }: { league: LeagueRef }) {
  const detail = useLeague(league.code).data
  const you = detail?.table.find((r) => r.you)
  const standing = !detail
    ? ''
    : detail.league.rules.format === 'survivor' && you
      ? you.alive
        ? `In, ${you.lives_left} ${you.lives_left === 1 ? 'life' : 'lives'}`
        : 'Out'
      : you?.round != null
        ? `${ordinal(you.place)} of ${detail.table.length}`
        : `${detail.members} ${detail.members === 1 ? 'player' : 'players'}`
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.navigate(`/league/${league.code}`)}
      style={({ pressed }) => ({
        alignItems: 'center',
        backgroundColor: pressed ? color.pitch : 'transparent',
        borderTopColor: color.line,
        borderTopWidth: 1,
        flexDirection: 'row',
        gap: 12,
        marginHorizontal: -16,
        minHeight: 64,
        paddingHorizontal: 16,
      })}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={type.sans(16, '500')}>
          {league.name}
        </Text>
        <Text style={type.small}>{FORMAT[league.rules.format as LeagueRules['format']] ?? ''}</Text>
      </View>
      <Text style={[type.sans(15, '400', color.soft), { fontVariant: ['tabular-nums'] }]}>{standing}</Text>
      <Icon name="right" size={20} tone={color.soft} />
    </Pressable>
  )
}

/** The table everyone plays on: a saved five joins it. In, it opens the week being played; not in, it opens Pick. */
function PublicTable() {
  const week = useOpenRound().data
  if (!week) return null
  const id = week.round.id
  const inIt = !!week.me?.squad
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.navigate(inIt ? (id > 1 ? `/week/${id - 1}` : '/') : '/pick')}
      style={({ pressed }) => ({
        alignItems: 'center',
        backgroundColor: pressed ? color.pitch : 'transparent',
        borderTopColor: color.line,
        borderTopWidth: 1,
        flexDirection: 'row',
        gap: 12,
        marginHorizontal: -16,
        minHeight: 64,
        paddingHorizontal: 16,
      })}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={type.sans(16, '500')}>Public table</Text>
        <Text style={type.small}>Everyone, every week</Text>
      </View>
      <Text style={type.sans(15, '400', inIt ? color.soft : color.volt)}>
        {inIt ? `In week ${id}` : 'Pick your five to join'}
      </Text>
      <Icon name="right" size={20} tone={color.soft} />
    </Pressable>
  )
}

/** Your leagues, and the two ways into one: start your own, or join with a friend's code. */
export function LeaguesScreen() {
  const me = useMe()
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [format, setFormat] = useState<LeagueRules['format']>('classic')
  const [seeker, setSeeker] = useState(false)
  const [code, setCode] = useState('')
  const opened = async (to: string) => {
    await queryClient.invalidateQueries()
    router.navigate(`/league/${to}`)
  }
  const start = useMutation({
    mutationFn: () => api<{ code: string }>('/api/leagues', { name: name.trim(), rules: { format, seeker } }),
    onSuccess: (league) => {
      setName('')
      return opened(league.code)
    },
  })
  const join = useMutation({
    mutationFn: () => api(`/api/leagues/${code.trim().toUpperCase()}/join`, {}),
    onSuccess: () => {
      const to = code.trim().toUpperCase()
      setCode('')
      return opened(to)
    },
  })
  const player = me.data?.player
  const leagues = me.data?.leagues ?? []

  return (
    <Screen refreshing={me.isRefetching} onRefresh={() => void me.refetch()}>
      <Text style={[type.display(40), { marginBottom: 16, marginTop: 12 }]}>Leagues</Text>
      <PublicTable />
      <View style={{ borderTopColor: color.line, borderTopWidth: 1, marginBottom: 32, marginHorizontal: -16 }} />
      {!me.data ? (
        me.isError ? (
          <View style={{ gap: 16 }}>
            <Text accessibilityRole="alert" style={type.body}>
              {me.error.message}
            </Text>
            <Button kind="secondary" title="Try again" onPress={() => void me.refetch()} />
          </View>
        ) : (
          <Text style={type.sans(15, '400', color.soft)}>Loading your leagues</Text>
        )
      ) : !player ? (
        <View style={{ gap: 16 }}>
          <Text style={[type.sans(16, '400', color.soft), { lineHeight: 23 }]}>
            A league is a table of your own with friends. Pick your five first: that puts you on the public table and
            gives you the nickname a league shows.
          </Text>
          <Button title="Pick your five" onPress={() => router.navigate('/pick')} />
        </View>
      ) : (
        <>
          {leagues.map((l) => (
            <LeagueLine key={l.code} league={l} />
          ))}
          {leagues.length ? (
            <View style={{ borderTopColor: color.line, borderTopWidth: 1, marginHorizontal: -16 }} />
          ) : null}

          <Text style={[type.sans(22, '500'), { marginTop: leagues.length ? 32 : 0 }]}>Start a league</Text>
          <TextInput
            underlineColorAndroid="transparent"
            accessibilityLabel="League name"
            maxLength={40}
            onChangeText={(v) => {
              setName(v)
              if (start.isError) start.reset()
            }}
            placeholder="League name"
            placeholderTextColor="rgba(155,155,155,0.6)"
            style={[field, { marginBottom: 12, marginTop: 12 }]}
            value={name}
          />
          <Segments
            label="Format"
            tabs={(Object.keys(FORMAT) as LeagueRules['format'][]).map((id) => ({ id, label: FORMAT[id] }))}
            chosen={format}
            onChoose={setFormat}
          />
          <Text style={[type.sans(14, '400', color.soft), { lineHeight: 20, marginTop: 10 }]}>
            {FORMAT_DOES[format]}
          </Text>
          {/* One Seeker phone, one seat: every member's wallet must hold a Seeker Genesis Token. */}
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: seeker }}
            onPress={() => setSeeker((v) => !v)}
            style={{ alignItems: 'center', flexDirection: 'row', gap: 12, marginTop: 12, minHeight: 48 }}
          >
            <View
              style={{
                alignItems: 'center',
                backgroundColor: seeker ? color.volt : 'transparent',
                borderColor: seeker ? color.volt : color.edge,
                borderRadius: 6,
                borderWidth: 2,
                height: 24,
                justifyContent: 'center',
                width: 24,
              }}
            >
              {seeker ? <Icon name="check" size={14} tone={color.ink} /> : null}
            </View>
            <Text style={[type.sans(15, '400'), { flex: 1 }]}>
              Seeker owners only
              <Text style={{ color: color.soft }}>: each wallet must hold a Seeker Genesis Token</Text>
            </Text>
          </Pressable>
          {start.isError ? (
            <Text accessibilityRole="alert" style={[type.sans(15, '500', color.down), { marginTop: 12 }]}>
              {start.error.message}
            </Text>
          ) : null}
          <Button
            disabled={start.isPending || name.trim().length < 2}
            title={start.isPending ? 'Starting' : 'Start league'}
            onPress={() => start.mutate()}
            style={{ marginTop: 16 }}
          />

          <Text style={[type.sans(22, '500'), { marginTop: 36 }]}>Join with a code</Text>
          <View style={{ flexDirection: 'row', gap: 12, marginTop: 12 }}>
            <TextInput
              underlineColorAndroid="transparent"
              accessibilityLabel="League code"
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={8}
              onChangeText={(v) => {
                setCode(v)
                if (join.isError) join.reset()
              }}
              placeholder="JVST3E"
              placeholderTextColor="rgba(155,155,155,0.6)"
              style={[
                type.mono(16),
                {
                  backgroundColor: 'transparent',
                  borderColor: color.edge,
                  borderRadius: 12,
                  borderWidth: 1,
                  flex: 1,
                  height: 48,
                  paddingHorizontal: 12,
                },
              ]}
              value={code}
            />
            <Button
              kind="secondary"
              disabled={join.isPending || code.trim().length < 4}
              title={join.isPending ? 'Joining' : 'Join'}
              onPress={() => join.mutate()}
            />
          </View>
          {join.isError ? (
            <Text accessibilityRole="alert" style={[type.sans(15, '500', color.down), { marginTop: 12 }]}>
              {join.error.message}
            </Text>
          ) : null}
        </>
      )}
    </Screen>
  )
}
