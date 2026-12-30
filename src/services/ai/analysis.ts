import { facilityTypes, seatTypes, terminalStatuses } from '@/data/options'
import type { AIAnalysis, Case, ImageAnalysis, Report, ReportDraft, Seat } from '@/types/domain'
import { locationLabel, normalize } from '@/utils/format'

export interface ImageAnalysisService {
  analyze(input: { reportType: string; description: string; attachmentIds: string[] }): ImageAnalysis | undefined
}

export const mockImageAnalysis: ImageAnalysisService = {
  analyze: ({ reportType, attachmentIds }) => attachmentIds.length ? {
    simulated: true,
    summary: `시연용 사진 분석 완료 · 입력한 정보에서 ${reportType} 관련 점검이 필요한 신고로 분류했습니다.`,
  } : undefined,
}

export function analyzeReport(draft: ReportDraft): AIAnalysis {
  const description = normalize(draft.description)
  if (draft.category === 'SEAT_REPORT') {
    const multiple = ['옆자리', '여러자리', '자리맡기', '다중', '두자리']
    const absence = ['가방', '짐', '자리비움', '비워둠', '부재']
    const selected = seatTypes.includes(draft.reportType as (typeof seatTypes)[number]) ? draft.reportType : seatTypes[2]
    const keywords = [...multiple, ...absence].filter((word) => description.includes(word))
    const reportType = multiple.some((word) => description.includes(word)) ? seatTypes[1]
      : selected === seatTypes[2] && absence.some((word) => description.includes(word)) ? seatTypes[0] : selected
    return { reportType, keywords, department: 'library', immediate: false }
  }

  const selected = facilityTypes.find((option) => option.id === draft.reportType) ?? facilityTypes[facilityTypes.length - 1]
  const matches = facilityTypes.map((option) => ({
    option, keywords: option.keywords.filter((word) => description.includes(normalize(word))),
  })).sort((a, b) => b.keywords.length - a.keywords.length)
  const type = selected.id === 'other' && matches[0].keywords.length ? matches[0].option : selected
  const keywords = matches.find((match) => match.option === type)?.keywords ?? []
  const immediate = ['불꽃', '연기', '타는냄새', '감전', '침수', '갇혔', '붕괴'].some((word) => description.includes(word))

  return {
    reportType: type.analysis, keywords, department: type.department, immediate,
    image: mockImageAnalysis.analyze({ reportType: type.analysis, description: draft.description, attachmentIds: draft.attachmentIds }),
  }
}

const physicalMarkers = ['왼쪽', '오른쪽', '좌측', '우측', '중앙', '앞쪽', '뒤쪽', '창가', '입구', '출입구', '벽면', '천장', '교탁']
const primaryMarkers = [['왼쪽', '좌측'], ['오른쪽', '우측'], ['앞쪽'], ['뒤쪽'], ['창가'], ['입구', '출입구'], ['중앙'], ['교탁']]
const markerGroups = (description: string) => primaryMarkers.flatMap((group, index) =>
  group.some((word) => description.includes(word)) ? [index] : [])
const oppositeMarkers = [[0, 1], [2, 3], [4, 5]]

function sameFacility(existing: Report, draft: ReportDraft, analysis: AIAnalysis) {
  if (existing.category !== 'FACILITY_REPORT' || draft.category !== 'FACILITY_REPORT') return false
  const a = normalize(draft.details.facilityId ?? '')
  const b = normalize(existing.details.facilityId ?? '')
  if (a && b) return a === b
  const x = normalize(draft.description)
  const y = normalize(existing.description)
  const sharedMarkers = physicalMarkers.filter((word) => x.includes(word) && y.includes(word))
  const xGroups = markerGroups(x)
  const yGroups = markerGroups(y)
  if (oppositeMarkers.some(([a, b]) =>
    (xGroups.includes(a) && yGroups.includes(b)) || (xGroups.includes(b) && yGroups.includes(a)))) return false
  if (xGroups.length && yGroups.length && !xGroups.some((group) => yGroups.includes(group))) return false
  const sameSpecificDetail = x.length >= 8 && x === y && sharedMarkers.length > 0
  const existingKeywords = analyzeReport(existing).keywords
  const similarDescription = xGroups.some((group) => yGroups.includes(group)) &&
    analysis.keywords.some((word) => existingKeywords.includes(word))
  return sameSpecificDetail || similarDescription
}

export function findDuplicate(draft: ReportDraft, analysis: AIAnalysis, cases: Case[], reports: Report[]) {
  return cases.find((item) => {
    if (item.category !== draft.category || terminalStatuses.includes(item.status) || item.analysis.reportType !== analysis.reportType) return false
    const originals = item.reportIds.flatMap((id) => reports.find((report) => report.id === id) ?? [])
    if (draft.category === 'SEAT_REPORT') {
      return originals.some((report) => report.category === 'SEAT_REPORT' && report.details.seatId === draft.details.seatId &&
        report.details.roomId === draft.details.roomId)
    }
    const target = item.location
    return target.buildingId === draft.location.buildingId && target.floor === draft.location.floor &&
      normalize(target.detail) === normalize(draft.location.detail) &&
      originals.some((report) => sameFacility(report, draft, analysis))
  })
}

export const caseSummary = (item: Case) => `${locationLabel(item.location)}에 대한 ${item.analysis.reportType} 신고가 ${item.reportIds.length}건 접수되었습니다.`

export function calculatePriority(item: Case, reports: Report[], seats: Seat[], now = Date.now()) {
  const linked = reports.filter((report) => report.caseId === item.id)
  const independent = new Set(linked.map((report) => report.userId)).size
  const personScore = Math.min(independent / 4, 1) * 100
  const minutes = Math.max(0, (now - Date.parse(item.createdAt)) / 60_000)
  const elapsed = Math.min(minutes / (item.category === 'SEAT_REPORT' ? 180 : 1440), 1) * 100
  const elapsedText = minutes < 60 ? `${Math.floor(minutes)}분` : `${Math.floor(minutes / 60)}시간`
  const seatReport = linked.find((report) => report.category === 'SEAT_REPORT')
  const roomSeats = seatReport ? seats.filter((seat) => seat.roomId === seatReport.details.roomId && seat.status !== 'unavailable') : []
  const congestion = roomSeats.length ? 100 * roomSeats.filter((seat) => seat.status !== 'available').length / roomSeats.length : 0
  const seatNeed = item.analysis.reportType === seatTypes[1] ? 100 : item.analysis.reportType === seatTypes[0] ? 80 : 55
  const type = facilityTypes.find((option) => option.analysis === item.analysis.reportType)
  const criteria = item.category === 'SEAT_REPORT' ? [
    { label: '최초 신고 이후 경과 시간', detail: elapsedText, score: elapsed, weight: 40 },
    { label: '독립된 신고자 수', detail: `${independent}명`, score: personScore, weight: 25 },
    { label: '유형별 확인 필요성', detail: item.analysis.reportType, score: seatNeed, weight: 20 },
    { label: '열람실 혼잡도', detail: `${Math.round(congestion)}%`, score: congestion, weight: 15 },
  ] : [
    { label: '고장 유형별 확인 필요성', detail: item.analysis.reportType, score: type?.need ?? 45, weight: 40 },
    { label: '시설 이용 영향', detail: `${type?.impact ?? 40}점`, score: type?.impact ?? 40, weight: 25 },
    { label: '최초 신고 이후 경과 시간', detail: elapsedText, score: elapsed, weight: 20 },
    { label: '독립된 신고자 수', detail: `${independent}명`, score: personScore, weight: 15 },
  ]
  const score = Math.round(criteria.reduce((sum, entry) => sum + entry.score * entry.weight / 100, 0))
  const level = score >= 68 ? 'high' : score >= 45 ? 'medium' : 'low'
  return { score, level, criteria } as const
}
