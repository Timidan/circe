import AsyncStorage from '@react-native-async-storage/async-storage'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import * as Notifications from 'expo-notifications'
import { router } from 'expo-router'
import { useEffect } from 'react'
import { OpenRound } from '@/lib/api'
import { planNotifications } from '@/lib/reminder-plan'

// Local reminders, made on the phone itself: no push service and nothing sent to a server.
// 1. Deadline reminders: a day before and two hours before picks close, silenced once your five are in.
// 2. Live week check-ins: halfway through the scoring week and 6 hours before final prices lock.

const KEY = 'reminders'
const CHECKIN_KEY = 'checkins'
const CHANNEL = 'deadline'

// A reminder that arrives while circe is open is shown like any other.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
})

/** Whether deadline reminders and live-week check-ins are on for this phone. Both off until turned on. */
export function useReminders() {
  const queryClient = useQueryClient()
  const on =
    useQuery({ queryFn: async () => (await AsyncStorage.getItem(KEY)) === 'on', queryKey: [KEY] }).data ?? false
  const checkins =
    useQuery({ queryFn: async () => (await AsyncStorage.getItem(CHECKIN_KEY)) === 'on', queryKey: [CHECKIN_KEY] })
      .data ?? false

  async function toggleKey(storageKey: string, next: boolean): Promise<boolean> {
    if (next && !(await Notifications.requestPermissionsAsync()).granted) return false
    await AsyncStorage.setItem(storageKey, next ? 'on' : 'off')
    const otherKey = storageKey === KEY ? CHECKIN_KEY : KEY
    const otherOn = (await AsyncStorage.getItem(otherKey)) === 'on'
    if (!next && !otherOn) await Notifications.cancelAllScheduledNotificationsAsync()
    await queryClient.invalidateQueries({ queryKey: [storageKey] })
    return true
  }

  return {
    checkins,
    on,
    set: (next: boolean) => toggleKey(KEY, next),
    setCheckins: (next: boolean) => toggleKey(CHECKIN_KEY, next),
  }
}

/**
 * Set the phone's reminders from what the server just said about the week taking picks. Called whenever that week is
 * read, so a saved five silences its own week at once.
 */
export async function syncReminders(week: OpenRound) {
  const [deadlines, checkins] = await Promise.all([
    AsyncStorage.getItem(KEY).then((v) => v === 'on'),
    AsyncStorage.getItem(CHECKIN_KEY).then((v) => v === 'on'),
  ])
  if (!deadlines && !checkins) return
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    importance: Notifications.AndroidImportance.DEFAULT,
    name: 'Reminders',
  })
  await Notifications.cancelAllScheduledNotificationsAsync()
  const planned = planNotifications(week, { checkins, deadlines }, Date.now())
  for (const item of planned) {
    // ponytail: Android may ring these up to an hour late, since circe does not ask for the exact-alarm permission.
    // Ask for it only if players miss deadlines because of it.
    await Notifications.scheduleNotificationAsync({
      content: { body: item.body, data: { route: item.route }, title: item.title },
      identifier: item.id,
      trigger: { channelId: CHANNEL, date: item.at, type: Notifications.SchedulableTriggerInputTypes.DATE },
    })
  }
}

/** A tap on a reminder opens Pick or the live Week screen. Mounted once, with the tabs. */
export function useReminderTaps() {
  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const route = response.notification.request.content.data?.route
      if (typeof route === 'string' && /^\/week\/\d+$/.test(route)) {
        router.navigate(route as `/week/${number}`)
      } else {
        router.navigate('/pick')
      }
    })
    return () => sub.remove()
  }, [])
}
