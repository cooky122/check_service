import type { Analytics, Attachment, Building, Case, CaseStatusUpdate, Report, ReportDraft, Room, Seat, SeatStatus } from '@/types/domain'

export interface Submission { report: Report; task: Case; merged: boolean }

// Both the browser demo and the FastAPI adapter implement this contract.
export interface CampusApi {
  getBuildings(): Promise<Building[]>
  getLocations(buildingId: string): Promise<Building['floors']>
  getRooms(): Promise<Room[]>
  getSeats(roomId: string): Promise<Seat[]>
  postReport(draft: ReportDraft, attachments?: Attachment[]): Promise<Submission>
  getMyReports(userId: string): Promise<Report[]>
  getReport(id: string, userId: string): Promise<Report | undefined>
  getCases(staffId?: string): Promise<Case[]>
  getCase(id: string): Promise<Case | undefined>
  patchCaseStatus(id: string, update: CaseStatusUpdate, attachments?: Attachment[]): Promise<Case>
  patchAssignment(id: string, staffId: string, adminId: string): Promise<Case>
  patchSeatStatus(id: string, status: SeatStatus, actorId: string): Promise<Seat>
  postAttachment(file: File): Promise<Attachment>
  getAnalytics(): Promise<Analytics>
  resetDemo(): Promise<void>
}

export const apiConfig = {
  useMock: import.meta.env.VITE_USE_MOCK_API !== 'false',
  baseUrl: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000/api',
}
