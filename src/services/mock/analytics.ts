import { facilityTypes, terminalStatuses } from '@/data/options'
import { buildings, rooms } from '@/data/campus'
import type { Analytics, CountPoint, MockState } from '@/types/domain'
import { buildingName, sameDay } from '@/utils/format'

export function buildAnalytics({ cases, reports }: Pick<MockState, 'cases' | 'reports'>, now = new Date()): Analytics {
  const seatReports = reports.filter((report) => report.category === 'SEAT_REPORT')
  const facilityReports = reports.filter((report) => report.category === 'FACILITY_REPORT')
  const buildingIds = [...new Set([...buildings.map((building) => building.id), ...facilityReports.map((report) => report.location.buildingId)])]
  const closed = cases.filter((item) => terminalStatuses.includes(item.status))
  const closedMinutes = closed.map((item) => (Date.parse(item.logs.at(-1)!.date) - Date.parse(item.createdAt)) / 60000)
  const merged = cases.reduce((sum, item) => sum + Math.max(0, item.reportIds.length - 1), 0)
  const daily = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(now)
    date.setDate(date.getDate() - 6 + index)
    return {
      name: `${date.getMonth() + 1}/${date.getDate()}`,
      seat: seatReports.filter((report) => sameDay(new Date(report.createdAt), date)).length,
      facility: facilityReports.filter((report) => sameDay(new Date(report.createdAt), date)).length,
    }
  })
  const hourly = Array.from({ length: 8 }, (_, index) => ({
    name: `${String(index * 3).padStart(2, '0')}–${String(index * 3 + 3).padStart(2, '0')}시`,
    count: reports.filter((report) => Math.floor(new Date(report.createdAt).getHours() / 3) === index).length,
  }))
  const peak = hourly.map((entry, index) => ({
    name: entry.name, count: seatReports.filter((report) => Math.floor(new Date(report.createdAt).getHours() / 3) === index).length,
  })).reduce((best, current) => current.count > best.count ? current : best)
  const repeated = new Map<string, { name: string; caseIds: Set<string> }>()
  for (const report of facilityReports) {
    const name = `${buildingName(report.location.buildingId)} ${report.location.floor} ${facilityTypes.find((type) => type.id === report.reportType)?.label ?? report.reportType}`
    const key = `${report.location.buildingId}/${report.location.floor}/${report.reportType}`
    const entry = repeated.get(key) ?? { name, caseIds: new Set<string>() }
    entry.caseIds.add(report.caseId)
    repeated.set(key, entry)
  }
  const repeatInsights = [...repeated.values()].filter((entry) => entry.caseIds.size >= 2).sort((a, b) => b.caseIds.size - a.caseIds.size).slice(0, 3)
  const insights = repeatInsights.map((entry) => `${entry.name}에서 별도 처리 업무가 ${entry.caseIds.size}건 발생했습니다. 반복 점검 일정을 검토해 보세요.`)
  if (peak.count) insights.unshift(`${peak.name}에 학술정보원 자리 신고가 ${peak.count}건으로 가장 많습니다. 이 시간대에 확인 인력을 우선 배치해 보세요.`)
  return {
    total: reports.length, seat: seatReports.length, facility: facilityReports.length,
    merged, reduction: reports.length ? Math.round(100 * merged / reports.length) : 0,
    averageMinutes: closedMinutes.length ? Math.round(closedMinutes.reduce((a, b) => a + b, 0) / closedMinutes.length) : 0,
    completion: cases.length ? Math.round(100 * closed.length / cases.length) : 0,
    releasedSeats: cases.filter((item) => item.result?.releasedSeat).length,
    repaired: cases.filter((item) => item.category === 'FACILITY_REPORT' && item.status === 'completed' && item.result?.outcome === '수리 완료').length,
    daily, hourly, insights,
    categories: [{ name: '학술정보원 자리 신고', count: seatReports.length }, { name: '기타 고장 신고', count: facilityReports.length }],
    buildings: buildingIds.map((id) => ({ name: buildingName(id), count: facilityReports.filter((report) => report.location.buildingId === id).length })),
    rooms: rooms.map((entry) => ({ name: entry.name, count: seatReports.filter((report) => report.details.roomId === entry.id).length })),
    facilityTypes: facilityTypes.map((type) => ({ name: type.label, count: facilityReports.filter((report) => report.reportType === type.id).length })),
    workload: [{ name: '통합 전', count: reports.length }, { name: '통합 후', count: cases.length }],
  }
}
