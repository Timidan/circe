import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'
import { color } from '@/lib/theme'

export default function RootLayout() {
  return (
    <AppProviders>
      <Stack screenOptions={{ contentStyle: { backgroundColor: color.night }, headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        {/* An asset opens over whatever screen it was tapped on and closes back to it. */}
        <Stack.Screen name="asset" options={{ animation: 'slide_from_bottom', presentation: 'modal' }} />
      </Stack>
      <StatusBar style="light" />
    </AppProviders>
  )
}
