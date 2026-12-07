import AsyncStorage from '@react-native-async-storage/async-storage'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import * as Notifications from 'expo-notifications'
import { router } from 'expo-router'
import { useEffect } from 'react'
import { OpenRound } from '@/lib/api'
import { when } from '@/lib/format'

// Deadline reminders, made on the phone itself: no push service and nothing sent to a server. The phone is told when
// the week closes and rings a day before and two hours before, unless a five is already in for that week.

const KEY = 'reminders'
const CHANNEL = 'deadline'
const WEEK = 604_800
/** How long before a deadline each reminder rings, in seconds, and how it says so. */
const BEFORE: [number, string][] = [
  [86_400, 'tomorrow'],
  [7200, 'in 2 hours'],
]

// A reminder that arrives while circe is open is shown like any other.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
})

/** Whether reminders are on for this phone. Off until the player turns them on. */
export function useReminders() {
  const queryClient = useQueryClient()
  const on =
    useQuery({ queryFn: async () => (await AsyncStorage.getItem(KEY)) === 'on', queryKey: [KEY] }).data ?? false
  /** Turn them on (asking Android for leave to notify) or off. Returns false when the player said no to Android. */
  async function set(next: boolean): Promise<boolean> {
    if (next && !(await Notifications.requestPermissionsAsync()).granted) return false
    await AsyncStorage.setItem(KEY, next ? 'on' : 'off')
    if (!next) await Notifications.cancelAllScheduledNotificationsAsync()
    await queryClient.invalidateQueries({ queryKey: [KEY] })
    return true
  }
  return { on, set }
}

/**
 * Set the phone's reminders from what the server just said about the week taking picks. Called whenever that week is
 * read, so a saved five silences its own week at once. The week after is always set, from the same weekly clock, so a
 * player who never opens the app again still hears about the next deadline.
 */
export async function syncReminders(week: OpenRound) {
  if ((await AsyncStorage.getItem(KEY)) !== 'on') return
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    importance: Notifications.AndroidImportance.DEFAULT,
    name: 'Deadline reminders',
  })
  await Notifications.cancelAllScheduledNotificationsAsync()
  const weeks = [
    ...(week.me?.squad ? [] : [{ deadline: week.round.deadline, id: week.round.id }]),
    { deadline: week.round.deadline + WEEK, id: week.round.id + 1 },
  ]
  for (const w of weeks)
    for (const [before, words] of BEFORE) {
      const at = (w.deadline - before) * 1000
      if (at <= Date.now()) continue
      // ponytail: Android may ring these up to an hour late, since circe does not ask for the exact-alarm permission.
      // Ask for it only if players miss deadlines because of it.
      await Notifications.scheduleNotificationAsync({
        content: { body: `Picks close ${when(w.deadline)}. Pick your five.`, title: `Week ${w.id} closes ${words}` },
        identifier: `deadline-${w.id}-${before}`,
        trigger: { channelId: CHANNEL, date: at, type: Notifications.SchedulableTriggerInputTypes.DATE },
      })
    }
}

/** A tap on a reminder opens the pick screen. Mounted once, with the tabs. */
export function useReminderTaps() {
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener(() => router.navigate('/pick'))
    return () => sub.remove()
  }, [])
}
