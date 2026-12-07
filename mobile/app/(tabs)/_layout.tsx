import { Tabs } from 'expo-router/js-tabs'
import { TabBar } from '@/components/shell'
import { color } from '@/lib/theme'

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: color.night } }}
      tabBar={(props) => <TabBar {...props} />}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="pick" />
      <Tabs.Screen name="leagues" />
      <Tabs.Screen name="me" />
    </Tabs>
  )
}
