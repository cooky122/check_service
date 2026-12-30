import type { CaseStatus, Category, Department, Priority, SeatStatus } from '@/types/domain'
import catalog from '../../backend/app/catalog.json'

export const categoryLabels: Record<Category, string> = {
  SEAT_REPORT: '학술정보원 자리 신고', FACILITY_REPORT: '기타 고장 신고',
}
export const statusLabels: Record<CaseStatus, string> = catalog.statusLabels
export const seatLabels: Record<SeatStatus, string> = {
  available: '이용 가능', occupied: '사용 중', away: '일시 자리 비움', reported: '신고 접수', checking: '현장 확인 중', unavailable: '이용 불가',
}
export const priorityLabels: Record<Priority, string> = { high: '높음', medium: '보통', low: '낮음' }
export const terminalStatuses = catalog.terminalStatuses as CaseStatus[]

export const seatTypes = catalog.seatTypes
export const absenceOptions = catalog.absenceOptions

type ReportTypeOption = {
  id: string; label: string; analysis: string; department: Department; need: number; impact: number; keywords: string[]
}
export const facilityTypes = catalog.facilityTypes as ReportTypeOption[]

interface OutcomeOption { label: string; status: CaseStatus; seatStatus?: SeatStatus }
export const seatOutcomes = catalog.seatOutcomes as OutcomeOption[]
export const facilityOutcomes = catalog.facilityOutcomes as OutcomeOption[]
