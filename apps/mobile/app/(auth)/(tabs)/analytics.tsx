import Navbar from '@/components/common/navbar'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ScrollView, View, Text, Spinner } from 'tamagui'
import { LineChart, BarChart } from 'react-native-gifted-charts'
import {
  AlertCircle,
  Thermometer,
  Droplets,
  Sun,
  Activity,
  ArrowUp,
  ArrowDown,
  RefreshCw,
} from '@tamagui/lucide-icons'
import { RefreshControl } from 'react-native'
import { useQuery } from '@tanstack/react-query'
import { client } from '@/lib/api/client'
import { useDesks } from '@/lib/providers/desks-provider'

// App accent color - matches the default-green from tamagui config
const accentColor = '#00A949'

// Environment chart colors
const tempColor = '#00A949' // Green for temperature
const humidityColor = '#3B82F6' // Blue for humidity
const lightColor = '#F59E0B' // Amber for light level

// Desk chart colors
const standColor = '#00A949' // Green for standing
const sitColor = '#6366F1' // Indigo for sitting

// Formatters
function formatTemperature(temp: number | null): string {
  if (temp === null) return '--°C'
  return `${temp.toFixed(1)}°C`
}

function formatHumidity(humidity: number | null): string {
  if (humidity === null) return '--%'
  return `${humidity.toFixed(1)}%`
}

function formatLightLevel(light: number | null): string {
  if (light === null) return '--'
  if (light >= 1000) return `${(light / 1000).toFixed(1)}K`
  return `${Math.round(light)}`
}

function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  const mins = minutes % 60
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`
}

// Loading state
function LoadingSkeleton() {
  return (
    <View flex={1} alignItems="center" justifyContent="center" paddingVertical="$10">
      <Spinner size="large" color={accentColor} />
      <Text marginTop="$3" color="$gray11">
        Loading analytics...
      </Text>
    </View>
  )
}

// Empty/error state
function EmptyState({ message }: { message: string }) {
  return (
    <View
      flex={1}
      alignItems="center"
      justifyContent="center"
      paddingVertical="$10"
      paddingHorizontal="$4"
    >
      <AlertCircle size={48} color="$gray9" strokeWidth={1.5} />
      <Text fontSize={18} fontWeight="600" marginTop="$3" textAlign="center">
        No data available
      </Text>
      <Text fontSize={14} color="$gray11" marginTop="$2" textAlign="center">
        {message}
      </Text>
    </View>
  )
}

export default function Analytics() {
  const insets = useSafeAreaInsets()
  const { selectedDeskId, desk } = useDesks()

  // Fetch environment analytics
  const {
    data: envData,
    isLoading: envLoading,
    isFetching: envFetching,
    error: envError,
    refetch: refetchEnv,
  } = useQuery({
    queryKey: ['environment-analytics'],
    queryFn: async () => {
      const response = await client.api.analytics.environment.$get({
        query: { hours: '168' }, // Last 7 days
      })
      if (!response.ok) throw new Error('Failed to fetch environment data')
      return response.json()
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
  })

  // Fetch desk analytics for selected desk
  const {
    data: deskData,
    isLoading: deskLoading,
    isFetching: deskFetching,
    refetch: refetchDesk,
  } = useQuery({
    queryKey: ['desk-analytics', selectedDeskId],
    queryFn: async () => {
      if (!selectedDeskId) return null
      const response = await client.api.analytics.desk[':deskId'].$get({
        param: { deskId: selectedDeskId },
        query: { days: 7 },
      })
      if (!response.ok) throw new Error('Failed to fetch desk analytics')
      return response.json()
    },
    enabled: !!selectedDeskId,
    staleTime: 5 * 60 * 1000,
  })

  const isLoading = envLoading || deskLoading
  const isFetching = envFetching || deskFetching
  const refetch = () => {
    refetchEnv()
    refetchDesk()
  }

  // Transform environment data for charts - get daily max values for last 7 days
  const getChartData = (dataKey: 'temperature' | 'humidity' | 'light') => {
    if (!envData?.series?.length) return []

    const dayData = new Map<string, number>()
    const now = new Date()
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)

    // Get max value per day
    envData.series.forEach((point: any) => {
      const date = new Date(point.at)
      if (date >= sevenDaysAgo) {
        const dateKey = date.toDateString()
        const value = point[dataKey]
        if (value !== null && !isNaN(value)) {
          const existing = dayData.get(dateKey)
          if (!existing || value > existing) {
            dayData.set(dateKey, value)
          }
        }
      }
    })

    // Build array for last 7 days
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    const result = []
    for (let i = 6; i >= 0; i--) {
      const date = new Date(now.getTime() - i * 24 * 60 * 60 * 1000)
      const dateKey = date.toDateString()
      const value = dayData.get(dateKey)
      result.push({
        value: value ? Math.round(value) : 0,
        label: dayNames[date.getDay()],
      })
    }
    return result
  }

  // Get current (latest) environment values
  const getCurrentValue = (dataKey: 'temperature' | 'humidity' | 'light'): number | null => {
    if (!envData?.series?.length) return null
    const latest = envData.series[envData.series.length - 1]
    return latest[dataKey]
  }

  // Transform desk data for bar chart
  const getDeskBarData = () => {
    if (!deskData?.daily?.length) return []
    return deskData.daily.map((day: any) => ({
      value: day.standMinutes,
      label: day.dayOfWeek,
      frontColor: standColor,
      topLabelComponent: () => (
        <Text fontSize={10} color="$gray11" marginBottom={2}>
          {day.standMinutes > 0 ? formatMinutes(day.standMinutes) : ''}
        </Text>
      ),
    }))
  }

  const temperatureData = getChartData('temperature')
  const humidityData = getChartData('humidity')
  const lightData = getChartData('light')

  const currentTemp = getCurrentValue('temperature')
  const currentHumidity = getCurrentValue('humidity')
  const currentLight = getCurrentValue('light')

  if (isLoading) {
    return (
      <View flex={1} paddingTop={insets.top}>
        <Navbar title="Analytics" />
        <LoadingSkeleton />
      </View>
    )
  }

  if (envError) {
    return (
      <View flex={1} paddingTop={insets.top}>
        <Navbar title="Analytics" />
        <ScrollView
          refreshControl={
            <RefreshControl
              refreshing={isFetching}
              onRefresh={() => refetch()}
              tintColor={accentColor}
            />
          }
        >
          <EmptyState message="Failed to load analytics. Pull down to retry." />
        </ScrollView>
      </View>
    )
  }

  // Check if we have any environment or desk data
  const hasEnvData =
    temperatureData.some((d) => d.value > 0) ||
    humidityData.some((d) => d.value > 0) ||
    lightData.some((d) => d.value > 0)
  const hasDeskData =
    deskData && (deskData.currentWeek?.standMinutes > 0 || deskData.currentWeek?.sitMinutes > 0)

  if (!hasEnvData && !hasDeskData) {
    return (
      <View flex={1} paddingTop={insets.top}>
        <Navbar title="Analytics" />
        <ScrollView
          refreshControl={
            <RefreshControl
              refreshing={isFetching}
              onRefresh={() => refetch()}
              tintColor={accentColor}
            />
          }
        >
          <EmptyState message="No analytics data recorded yet. Data will appear once your desk and office sensors start sending readings." />
        </ScrollView>
      </View>
    )
  }

  const deskBarData = getDeskBarData()

  return (
    <View flex={1} paddingTop={insets.top}>
      <Navbar title="Analytics" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        marginTop="$2"
        contentContainerStyle={{ paddingBottom: 100 }}
        refreshControl={
          <RefreshControl
            refreshing={isFetching}
            onRefresh={() => refetch()}
            tintColor={accentColor}
          />
        }
      >
        {/* Desk Usage Section */}
        {deskData && (
          <>
            <View
              flexDirection="row"
              alignItems="center"
              gap="$2"
              marginTop="$6"
              paddingHorizontal="$3.5"
            >
              <ArrowUp strokeWidth={1.5} size={20} />
              <Text fontSize={18} fontWeight="600">
                {desk?.name || 'Your Desk'}
              </Text>
            </View>

            <View gap="$3" paddingHorizontal="$3.5" marginTop="$4" marginBottom="$4">
              {/* Weekly Stats Cards */}
              <View flexDirection="row" gap="$3">
                {/* Standing Time */}
                <View
                  flex={1}
                  backgroundColor="white"
                  padding="$3.5"
                  borderRadius="$4"
                  shadowColor="gray"
                  shadowOffset={{ width: 0, height: 2 }}
                  shadowOpacity={0.15}
                  shadowRadius={3.84}
                >
                  <View flexDirection="row" alignItems="center" gap="$2" marginBottom="$2">
                    <ArrowUp strokeWidth={1.5} size={16} color={standColor} />
                    <Text fontSize={12} fontWeight="600" color="$gray11">
                      Standing
                    </Text>
                  </View>
                  <Text fontSize={22} fontWeight="bold">
                    {formatMinutes(deskData.currentWeek?.standMinutes || 0)}
                  </Text>
                  <Text fontSize={11} color="$gray10" marginTop="$1">
                    This week
                  </Text>
                </View>

                {/* Sitting Time */}
                <View
                  flex={1}
                  backgroundColor="white"
                  padding="$3.5"
                  borderRadius="$4"
                  shadowColor="gray"
                  shadowOffset={{ width: 0, height: 2 }}
                  shadowOpacity={0.15}
                  shadowRadius={3.84}
                >
                  <View flexDirection="row" alignItems="center" gap="$2" marginBottom="$2">
                    <ArrowDown strokeWidth={1.5} size={16} color={sitColor} />
                    <Text fontSize={12} fontWeight="600" color="$gray11">
                      Sitting
                    </Text>
                  </View>
                  <Text fontSize={22} fontWeight="bold">
                    {formatMinutes(deskData.currentWeek?.sitMinutes || 0)}
                  </Text>
                  <Text fontSize={11} color="$gray10" marginTop="$1">
                    This week
                  </Text>
                </View>
              </View>

              {/* Adjustments Card */}
              <View
                backgroundColor="white"
                padding="$3.5"
                borderRadius="$4"
                shadowColor="gray"
                shadowOffset={{ width: 0, height: 2 }}
                shadowOpacity={0.15}
                shadowRadius={3.84}
              >
                <View flexDirection="row" alignItems="center" gap="$2" marginBottom="$2">
                  <RefreshCw strokeWidth={1.5} size={16} color={accentColor} />
                  <Text fontSize={12} fontWeight="600" color="$gray11">
                    Position Adjustments
                  </Text>
                </View>
                <View flexDirection="row" alignItems="baseline" gap="$2">
                  <Text fontSize={22} fontWeight="bold">
                    {deskData.currentWeek?.adjustments || 0}
                  </Text>
                  <Text fontSize={13} color="$gray11">
                    this week
                  </Text>
                  {deskData.previousWeek?.adjustments > 0 && (
                    <Text fontSize={12} color="$gray10">
                      (prev: {deskData.previousWeek.adjustments})
                    </Text>
                  )}
                </View>
              </View>

              {/* Daily Standing Chart */}
              {deskBarData.length > 0 && (
                <View
                  backgroundColor="white"
                  padding="$3.5"
                  borderRadius="$4"
                  shadowColor="gray"
                  shadowOffset={{ width: 0, height: 2 }}
                  shadowOpacity={0.15}
                  shadowRadius={3.84}
                >
                  <Text fontSize={14} fontWeight="600" marginBottom="$3">
                    Daily Standing Time
                  </Text>
                  <View width="100%">
                    <BarChart
                      data={deskBarData}
                      height={100}
                      barWidth={28}
                      spacing={16}
                      frontColor={standColor}
                      barBorderRadius={4}
                      hideRules
                      xAxisThickness={0}
                      yAxisThickness={0}
                      noOfSections={4}
                      maxValue={Math.max(120, ...deskBarData.map((d: any) => d.value))}
                      isAnimated
                      animationDuration={600}
                    />
                  </View>
                </View>
              )}
            </View>
          </>
        )}

        {/* Environment Header */}
        <View
          flexDirection="row"
          alignItems="center"
          gap="$2"
          marginTop="$4"
          paddingHorizontal="$3.5"
        >
          <Activity strokeWidth={1.5} size={20} />
          <Text fontSize={18} fontWeight="600">
            Office Environment
          </Text>
        </View>

        <View gap="$3" paddingHorizontal="$3.5" marginTop="$4" marginBottom="$4">
          {/* Temperature Chart */}
          <View
            backgroundColor="white"
            padding="$3.5"
            borderRadius="$4"
            shadowColor="gray"
            shadowOffset={{ width: 0, height: 2 }}
            shadowOpacity={0.15}
            shadowRadius={3.84}
          >
            <View alignItems="flex-start" gap="$3">
              <View alignItems="flex-start">
                <View flexDirection="row" alignItems="center" gap="$2" marginBottom="$2">
                  <Thermometer strokeWidth={1.5} size={18} color={tempColor} />
                  <Text fontSize={14} fontWeight="600">
                    Temperature
                  </Text>
                </View>
                <Text fontSize={24} fontWeight="bold">
                  {formatTemperature(currentTemp)}
                </Text>
              </View>
              <View width="100%">
                <LineChart
                  data={temperatureData}
                  height={80}
                  color={tempColor}
                  thickness={2}
                  hideDataPoints={false}
                  dataPointsColor={tempColor}
                  dataPointsRadius={4}
                  curved
                  curvature={0.2}
                  hideRules
                  xAxisThickness={0}
                  yAxisThickness={0}
                  yAxisTextStyle={{ color: '#9CA3AF', fontSize: 10 }}
                  noOfSections={4}
                  maxValue={Math.max(30, ...temperatureData.map((d) => d.value))}
                  isAnimated
                  animationDuration={600}
                  startFillColor={`${tempColor}30`}
                  endFillColor={`${tempColor}05`}
                  areaChart
                  startOpacity={0.3}
                  endOpacity={0.05}
                />
              </View>
            </View>
          </View>

          {/* Humidity Chart */}
          <View
            backgroundColor="white"
            padding="$3.5"
            borderRadius="$4"
            shadowColor="gray"
            shadowOffset={{ width: 0, height: 2 }}
            shadowOpacity={0.15}
            shadowRadius={3.84}
          >
            <View alignItems="flex-start" gap="$3">
              <View alignItems="flex-start">
                <View flexDirection="row" alignItems="center" gap="$2" marginBottom="$2">
                  <Droplets strokeWidth={1.5} size={18} color={humidityColor} />
                  <Text fontSize={14} fontWeight="600">
                    Humidity
                  </Text>
                </View>
                <Text fontSize={24} fontWeight="bold">
                  {formatHumidity(currentHumidity)}
                </Text>
              </View>
              <View width="100%">
                <LineChart
                  data={humidityData}
                  height={80}
                  color={humidityColor}
                  thickness={2}
                  hideDataPoints={false}
                  dataPointsColor={humidityColor}
                  dataPointsRadius={4}
                  curved
                  curvature={0.2}
                  hideRules
                  xAxisThickness={0}
                  yAxisThickness={0}
                  yAxisTextStyle={{ color: '#9CA3AF', fontSize: 10 }}
                  noOfSections={4}
                  maxValue={Math.max(70, ...humidityData.map((d) => d.value))}
                  isAnimated
                  animationDuration={600}
                  startFillColor={`${humidityColor}30`}
                  endFillColor={`${humidityColor}05`}
                  areaChart
                  startOpacity={0.3}
                  endOpacity={0.05}
                />
              </View>
            </View>
          </View>

          {/* Light Level Chart */}
          <View
            backgroundColor="white"
            padding="$3.5"
            borderRadius="$4"
            shadowColor="gray"
            shadowOffset={{ width: 0, height: 2 }}
            shadowOpacity={0.15}
            shadowRadius={3.84}
          >
            <View alignItems="flex-start" gap="$3">
              <View alignItems="flex-start">
                <View flexDirection="row" alignItems="center" gap="$2" marginBottom="$2">
                  <Sun strokeWidth={1.5} size={18} color={lightColor} />
                  <Text fontSize={14} fontWeight="600">
                    Light Level
                  </Text>
                </View>
                <Text fontSize={24} fontWeight="bold">
                  {formatLightLevel(currentLight)}
                </Text>
              </View>
              <View width="100%">
                <LineChart
                  data={lightData}
                  height={80}
                  color={lightColor}
                  thickness={2}
                  hideDataPoints={false}
                  dataPointsColor={lightColor}
                  dataPointsRadius={4}
                  curved
                  curvature={0.2}
                  hideRules
                  xAxisThickness={0}
                  yAxisThickness={0}
                  yAxisTextStyle={{ color: '#9CA3AF', fontSize: 10 }}
                  noOfSections={4}
                  maxValue={Math.max(100, ...lightData.map((d) => d.value))}
                  yAxisExtraHeight={10}
                  isAnimated
                  animationDuration={600}
                  startFillColor={`${lightColor}30`}
                  endFillColor={`${lightColor}05`}
                  areaChart
                  startOpacity={0.3}
                  endOpacity={0.05}
                />
              </View>
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  )
}
