import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Analytics, CountPoint } from '@/types/domain'

const chartInk = 'var(--chart-ink)'
const chartSecondary = 'var(--chart-secondary)'
const chartGrid = 'var(--chart-grid)'
const axis = { fill: chartSecondary, fontSize: 11 }

function CountChart({ title, data, horizontal }: { title: string; data: CountPoint[]; horizontal?: boolean }) {
  return <section className="card panel chart-card">
    <h2>{title}</h2>
    <ResponsiveContainer width="100%" height={horizontal ? Math.max(220, data.length * 29) : 220} minWidth={0}>
      <BarChart data={data} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
        <CartesianGrid stroke={chartGrid} strokeDasharray="3 3" horizontal={!horizontal} vertical={!!horizontal} />
        {horizontal ? <XAxis type="number" allowDecimals={false} tick={axis} /> : <XAxis dataKey="name" interval={0} tick={axis} tickLine={false} />}
        {horizontal ? <YAxis type="category" width={113} dataKey="name" tick={axis} tickLine={false} /> : <YAxis width={27} allowDecimals={false} tick={axis} tickLine={false} />}
        <Tooltip formatter={(value) => [`${value}건`, '신고']} />
        <Bar dataKey="count" fill={chartInk} radius={horizontal ? [0, 5, 5, 0] : [5, 5, 0, 0]} maxBarSize={30} />
      </BarChart>
    </ResponsiveContainer>
  </section>
}

export function AnalyticsCharts({ data }: { data: Analytics }) {
  return <div className="chart-grid">
    <section className="card panel chart-card"><h2>최근 7일 일별 신고</h2>
      <ResponsiveContainer width="100%" height={235} minWidth={0}>
        <LineChart data={data.daily} margin={{ top: 12, right: 15, left: 0 }}>
          <CartesianGrid stroke={chartGrid} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="name" tick={axis} tickLine={false} /><YAxis width={27} allowDecimals={false} tick={axis} tickLine={false} />
          <Tooltip /><Legend />
          <Line name="자리 신고" dataKey="seat" stroke={chartInk} strokeWidth={2.5} />
          <Line name="고장 신고" dataKey="facility" stroke={chartSecondary} strokeWidth={2.5} strokeDasharray="6 4" />
        </LineChart>
      </ResponsiveContainer>
    </section>
    <section className="card panel chart-card"><h2>신고 카테고리 비율</h2>
      <ResponsiveContainer width="100%" height={235} minWidth={0}>
        <PieChart><Pie data={data.categories} dataKey="count" nameKey="name" innerRadius={45} outerRadius={75} paddingAngle={2}>
          {data.categories.map((point, index) => <Cell key={point.name} fill={index ? chartSecondary : chartInk} />)}
        </Pie><Tooltip formatter={(value) => `${value}건`} /><Legend /></PieChart>
      </ResponsiveContainer>
    </section>
    <CountChart title="건물별 고장 신고" data={data.buildings} horizontal />
    <CountChart title="열람실별 자리 신고" data={data.rooms} />
    <CountChart title="시간대별 신고량" data={data.hourly} horizontal />
    <CountChart title="고장 유형별 신고" data={data.facilityTypes} horizontal />
    <CountChart title="통합 전후 처리 업무" data={data.workload} />
  </div>
}
