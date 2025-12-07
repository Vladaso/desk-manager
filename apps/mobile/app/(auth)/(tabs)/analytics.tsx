import Navbar from '@/components/common/navbar'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ScrollView, View, Text } from 'tamagui'
import { BarChart, LineChart, PieChart } from 'react-native-gifted-charts'
import {
  TrendingUp,
  TrendingDown,
  Clock,
  Activity,
  BarChart3,
  PieChart as PieChartIcon,
} from '@tamagui/lucide-icons'

// App color - matches the default-green from config
const accentColor = '#00A949'

export default function Analytics() {
  const insets = useSafeAreaInsets()

  // Weekly standing time data (hours)
  const weeklyData = [
    { value: 2.5, label: 'Mon' },
    { value: 4.2, label: 'Tue' },
    { value: 3.8, label: 'Wed' },
    { value: 5.1, label: 'Thu' },
    { value: 3.2, label: 'Fri' },
    { value: 1.5, label: 'Sat' },
    { value: 2.0, label: 'Sun' },
  ]

  // Monthly trend data
  const monthlyTrendData = [
    { value: 18 },
    { value: 22 },
    { value: 19 },
    { value: 28 },
    { value: 25 },
    { value: 32 },
    { value: 30 },
    { value: 35 },
  ]

  // Sitting vs Standing distribution
  const pieData = [
    { value: 65, color: accentColor },
    { value: 35, color: '#E5E7EB' },
  ]

  // Daily activity breakdown
  const activityData = [
    { value: 3.5, color: accentColor, label: 'Morning' },
    { value: 2.0, color: '#6B7280', label: 'Afternoon' },
    { value: 1.5, color: '#D1D5DB', label: 'Evening' },
  ]

  return (
    <View flex={1} paddingTop={insets.top}>
      <Navbar title="Analytics" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        marginTop={'$2'}
        contentContainerStyle={{ paddingBottom: 100 }}
      >
        {/* Stats Overview */}
        <View
          flexDirection={'row'}
          alignItems={'center'}
          gap={'$2'}
          marginTop={'$4'}
          paddingHorizontal={'$3.5'}
          width={'100%'}
        >
          {/* This Week */}
          <View
            flex={1}
            backgroundColor={'white'}
            borderRadius={'$4'}
            padding={'$3'}
            shadowColor={'gray'}
            shadowOffset={{ width: 0, height: 2 }}
            shadowOpacity={0.15}
            shadowRadius={3.84}
          >
            <View flexDirection={'row'} alignItems={'center'} gap={'$2'} marginBottom={'$2'}>
              <Clock strokeWidth={1.5} size={18} color={'$colorSubtle'} />
              <Text fontSize={12} color={'$colorSubtle'}>
                This Week
              </Text>
            </View>
            <Text fontSize={28} fontWeight={'bold'}>
              22.3h
            </Text>
            <View flexDirection={'row'} alignItems={'center'} gap={'$1'} marginTop={'$1'}>
              <TrendingUp strokeWidth={1.5} size={14} color={accentColor} />
              <Text fontSize={12} color={accentColor} fontWeight={'500'}>
                +12% from last week
              </Text>
            </View>
          </View>

          {/* Adjustments */}
          <View
            flex={1}
            backgroundColor={'white'}
            borderRadius={'$4'}
            padding={'$3'}
            shadowColor={'gray'}
            shadowOffset={{ width: 0, height: 2 }}
            shadowOpacity={0.15}
            shadowRadius={3.84}
          >
            <View flexDirection={'row'} alignItems={'center'} gap={'$2'} marginBottom={'$2'}>
              <Activity strokeWidth={1.5} size={18} color={'$colorSubtle'} />
              <Text fontSize={12} color={'$colorSubtle'}>
                Adjustments
              </Text>
            </View>
            <Text fontSize={28} fontWeight={'bold'}>
              156
            </Text>
            <View flexDirection={'row'} alignItems={'center'} gap={'$1'} marginTop={'$1'}>
              <TrendingDown strokeWidth={1.5} size={14} color={'#EF4444'} />
              <Text fontSize={12} color={'#EF4444'} fontWeight={'500'}>
                -3% from last week
              </Text>
            </View>
          </View>
        </View>

        {/* Weekly Standing Time Section */}
        <View
          flexDirection={'row'}
          alignItems={'center'}
          gap={'$2'}
          marginTop={'$4'}
          paddingHorizontal={'$3.5'}
        >
          <BarChart3 strokeWidth={1.5} size={24} />
          <Text fontSize={18} fontWeight={'600'}>
            Weekly Standing Time
          </Text>
        </View>

        <View paddingHorizontal={'$3.5'}>
          <View
            backgroundColor={'white'}
            padding={'$3.5'}
            borderRadius={'$4'}
            marginTop={'$3'}
            shadowColor={'gray'}
            shadowOffset={{ width: 0, height: 2 }}
            shadowOpacity={0.15}
            shadowRadius={3.84}
          >
            <Text fontSize={14} color={'$colorSubtle'} marginBottom={'$3'}>
              Hours per day
            </Text>
            <BarChart
              data={weeklyData}
              barWidth={28}
              spacing={16}
              roundedTop
              roundedBottom
              hideRules
              xAxisThickness={0}
              yAxisThickness={0}
              yAxisTextStyle={{ color: '#9CA3AF', fontSize: 10 }}
              xAxisLabelTextStyle={{ color: '#6B7280', fontSize: 11 }}
              noOfSections={4}
              maxValue={6}
              isAnimated
              animationDuration={400}
              barBorderRadius={4}
              frontColor={accentColor}
            />
          </View>
        </View>

        {/* Monthly Trend Section */}
        <View
          flexDirection={'row'}
          alignItems={'center'}
          gap={'$2'}
          marginTop={'$4'}
          paddingHorizontal={'$3.5'}
        >
          <TrendingUp strokeWidth={1.5} size={24} />
          <Text fontSize={18} fontWeight={'600'}>
            Monthly Trend
          </Text>
        </View>

        <View paddingHorizontal={'$3.5'}>
          <View
            backgroundColor={'white'}
            padding={'$3.5'}
            borderRadius={'$4'}
            marginTop={'$3'}
            shadowColor={'gray'}
            shadowOffset={{ width: 0, height: 2 }}
            shadowOpacity={0.15}
            shadowRadius={3.84}
          >
            <Text fontSize={14} color={'$colorSubtle'} marginBottom={'$3'}>
              Total hours per week (last 8 weeks)
            </Text>
            <LineChart
              data={monthlyTrendData}
              color={accentColor}
              thickness={2}
              hideDataPoints={false}
              dataPointsColor={accentColor}
              dataPointsRadius={4}
              curved
              curvature={0.2}
              hideRules
              xAxisThickness={0}
              yAxisThickness={0}
              yAxisTextStyle={{ color: '#9CA3AF', fontSize: 10 }}
              noOfSections={4}
              maxValue={40}
              isAnimated
              animationDuration={600}
              startFillColor={`${accentColor}30`}
              endFillColor={`${accentColor}05`}
              areaChart
              startOpacity={0.3}
              endOpacity={0.05}
            />
          </View>
        </View>

        {/* Distribution Section */}
        <View
          flexDirection={'row'}
          alignItems={'center'}
          gap={'$2'}
          marginTop={'$4'}
          paddingHorizontal={'$3.5'}
        >
          <PieChartIcon strokeWidth={1.5} size={24} />
          <Text fontSize={18} fontWeight={'600'}>
            Distribution
          </Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          marginTop={'$3'}
          paddingHorizontal={'$3.5'}
          contentContainerStyle={{ gap: 12 }}
        >
          {/* Position Split */}
          <View
            backgroundColor={'white'}
            padding={'$3.5'}
            borderRadius={'$4'}
            width={180}
            shadowColor={'gray'}
            shadowOffset={{ width: 0, height: 2 }}
            shadowOpacity={0.15}
            shadowRadius={3.84}
          >
            <Text fontSize={14} fontWeight={'600'} marginBottom={'$3'}>
              Position Split
            </Text>
            <View alignItems={'center'}>
              <PieChart
                data={pieData}
                donut
                radius={50}
                innerRadius={32}
                innerCircleColor={'#fff'}
                centerLabelComponent={() => (
                  <View alignItems={'center'}>
                    <Text fontSize={18} fontWeight={'bold'}>
                      65%
                    </Text>
                  </View>
                )}
              />
            </View>
            <View marginTop={'$3'} gap={'$2'}>
              <View flexDirection={'row'} alignItems={'center'} gap={'$2'}>
                <View width={10} height={10} borderRadius={5} backgroundColor={accentColor} />
                <Text fontSize={12} color={'$colorSubtle'}>
                  Standing (65%)
                </Text>
              </View>
              <View flexDirection={'row'} alignItems={'center'} gap={'$2'}>
                <View width={10} height={10} borderRadius={5} backgroundColor={'#E5E7EB'} />
                <Text fontSize={12} color={'$colorSubtle'}>
                  Sitting (35%)
                </Text>
              </View>
            </View>
          </View>

          {/* Daily Activity */}
          <View
            backgroundColor={'white'}
            padding={'$3.5'}
            borderRadius={'$4'}
            width={180}
            shadowColor={'gray'}
            shadowOffset={{ width: 0, height: 2 }}
            shadowOpacity={0.15}
            shadowRadius={3.84}
          >
            <Text fontSize={14} fontWeight={'600'} marginBottom={'$3'}>
              Daily Activity
            </Text>
            <View alignItems={'center'}>
              <PieChart
                data={activityData}
                donut
                radius={50}
                innerRadius={32}
                innerCircleColor={'#fff'}
                centerLabelComponent={() => (
                  <View alignItems={'center'}>
                    <Text fontSize={18} fontWeight={'bold'}>
                      7h
                    </Text>
                  </View>
                )}
              />
            </View>
            <View marginTop={'$3'} gap={'$2'}>
              {activityData.map((item, index) => (
                <View key={index.toString()} flexDirection={'row'} alignItems={'center'} gap={'$2'}>
                  <View width={10} height={10} borderRadius={5} backgroundColor={item.color} />
                  <Text fontSize={12} color={'$colorSubtle'}>
                    {item.label}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        </ScrollView>
      </ScrollView>
    </View>
  )
}
