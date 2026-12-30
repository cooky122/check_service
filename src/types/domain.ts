export type Role = 'student' | 'staff' | 'admin'
export type Category = 'SEAT_REPORT' | 'FACILITY_REPORT'
export type Source = 'demo' | 'local'
export type Department = 'library' | 'facilities' | 'equipment' | 'network'
export type SeatStatus = 'available' | 'occupied' | 'away' | 'reported' | 'checking' | 'unavailable'
export type CaseStatus = 'received' | 'analyzed' | 'assigned' | 'checking' | 'in_progress' | 'completed' | 'no_action' | 'follow_up' | 'transferred'
export type Priority = 'high' | 'medium' | 'low'

export interface User { id: string; role: Role; name: string; department?: Department }
export interface Building { id: string; name: string; floors: { floor: string; places: string[] }[] }
export interface Location { buildingId: string; floor: string; detail: string }
export interface Room { id: string; name: string; floor: string }
export interface Seat { id: string; roomId: string; number: number; status: SeatStatus; updatedAt: string }
export interface Attachment { id: string; fileName: string; localPath: string; source: Source }
export interface SeatReport { roomId: string; seatId: string; seatNumber: number; observedAbsence?: string }
export interface FacilityReport { facilityId?: string }

interface ReportBase {
  id: string
  userId: string
  reportType: string
  location: Location
  description: string
  attachmentIds: string[]
  createdAt: string
  caseId: string
  source: Source
}

export type Report = ReportBase & (
  | { category: 'SEAT_REPORT'; details: SeatReport }
  | { category: 'FACILITY_REPORT'; details: FacilityReport }
)
type DraftFields = 'id' | 'createdAt' | 'caseId' | 'source'
export type ReportDraft = Omit<Extract<Report, { category: 'SEAT_REPORT' }>, DraftFields> |
  Omit<Extract<Report, { category: 'FACILITY_REPORT' }>, DraftFields>

export interface ImageAnalysis { simulated: true; summary: string }
export interface AIAnalysis {
  reportType: string
  keywords: string[]
  department: Department
  immediate: boolean
  image?: ImageAnalysis
}
export interface CaseLog { id: string; date: string; status: CaseStatus; title: string; note?: string }
export interface Assignment { staffId: string; department: Department; assignedAt: string; assignedBy: string }
export interface CaseResult {
  outcome: string
  note: string
  storageLocation?: string
  attachmentIds: string[]
  date: string
  releasedSeat: boolean
}
export interface Case {
  id: string
  category: Category
  reportIds: string[]
  location: Location
  createdAt: string
  status: CaseStatus
  analysis: AIAnalysis
  assignment?: Assignment
  logs: CaseLog[]
  result?: CaseResult
}
export interface CaseStatusUpdate {
  status: CaseStatus
  actorId: string
  result?: Omit<CaseResult, 'date' | 'releasedSeat'> & { seatStatus?: SeatStatus }
}
export interface CountPoint { name: string; count: number }
export interface DailyPoint { name: string; seat: number; facility: number }
export interface Analytics {
  total: number; seat: number; facility: number; merged: number; reduction: number
  averageMinutes: number; completion: number; releasedSeats: number; repaired: number
  daily: DailyPoint[]; categories: CountPoint[]; buildings: CountPoint[]; rooms: CountPoint[]
  hourly: CountPoint[]; facilityTypes: CountPoint[]; workload: CountPoint[]; insights: string[]
}
export interface MockState {
  reports: Report[]
  cases: Case[]
  seats: Seat[]
  attachments: Record<string, Attachment>
  openSeatIds?: string[]
}
