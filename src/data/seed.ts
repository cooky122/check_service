import { rooms, staffUsers } from '@/data/campus'
import { facilityTypes, seatTypes, statusLabels } from '@/data/options'
import { analyzeReport } from '@/services/ai/analysis'
import type { Case, CaseStatus, MockState, Report, ReportDraft, Seat, SeatStatus } from '@/types/domain'

import catalog from '../../backend/app/catalog.json'

const facilityExamples = catalog.sampleFacilities
const states: CaseStatus[] = ['checking', 'assigned', 'completed', 'completed', 'in_progress', 'analyzed',
  'no_action', 'follow_up', 'transferred', 'completed', 'completed', 'assigned']

export const demoPhotoId = 'demo-outlet-photo'

export function makeSeed(now = new Date()): MockState {
  const timestamp = (days: number, minutes: number) => {
    const date = new Date(now)
    date.setDate(date.getDate() - days)
    if (days) date.setHours(14 + days % 4, 20, 0, 0)
    return new Date(date.getTime() - minutes * 60_000).toISOString()
  }
  const seats: Seat[] = rooms.flatMap((room, index) => Array.from({ length: 50 }, (_, i) => {
    const number = i + 1
    const order = (number * 19 + index * 7) % 50
    const availability = [18, 29, 22][index]
    const status: SeatStatus = (index === 1 && number === 24) ? 'reported' :
      order < availability ? 'available' : order >= 48 ? 'unavailable' : order % 7 === 2 ? 'away' : 'occupied'
    return { id: `${room.id}-${number}`, roomId: room.id, number, status, updatedAt: timestamp(0, i % 17) }
  }))

  const cases: Case[] = []
  const reports: Report[] = []
  for (const category of ['SEAT_REPORT', 'FACILITY_REPORT'] as const) {
    for (let index = 0; index < 12; index++) {
      const isSeat = category === 'SEAT_REPORT'
      const room = rooms[(index + 1) % rooms.length]
      const seat = index === 0 && isSeat ? seats.find((entry) => entry.id === 'room-2-24')! :
        seats.filter((entry) => entry.roomId === room.id && entry.status === 'occupied')[index % 10]
      const [buildingId, floor, detail, facilityType, description, facilityId] = facilityExamples[index]
      const location = isSeat ? { buildingId: 'library', floor: room.floor, detail: `${room.name} ${seat.number}번 좌석` }
        : { buildingId, floor, detail }
      const draft: ReportDraft = isSeat ? {
        category, userId: 'student-2', reportType: seatTypes[index < 3 ? 0 : index % 3], location,
        details: { roomId: room.id, seatId: seat.id, seatNumber: seat.number, observedAbsence: '1시간 이상' },
        description: index % 3 === 0 ? '가방만 있고 자리를 비운 상태입니다.' : '', attachmentIds: [],
      } : {
        category, userId: 'student-2', reportType: facilityType, location, description,
        details: { facilityId }, attachmentIds: [0, 10].includes(index) ? [demoPhotoId] : [],
      }
      const analysis = analyzeReport(draft)
      const id = `demo-${isSeat ? 'seat' : 'facility'}-${index + 1}`
      const recentRepair = !isSeat && index === 3
      const createdAt = timestamp(index < 3 || recentRepair ? 0 : (index - 3) % 6 + 1, recentRepair ? 39 : 45 + index * 3)
      const offset = (minutes: number) => new Date(Date.parse(createdAt) + minutes * 60_000).toISOString()
      const staff = staffUsers.find((entry) => entry.department === analysis.department)!
      const status = index === 0 ? 'assigned' : states[index]
      const count = index < 2 ? 3 : index < 10 ? 2 : 1
      const reportIds = Array.from({ length: count }, (_, member) => {
        const reportId = `${id}-report-${member + 1}`
        const mainUser = isSeat ? [0, 2, 7].includes(index) : [0, 3, 5].includes(index)
        reports.push({
          ...draft, id: reportId, caseId: id, source: 'demo', createdAt: offset(member * 2),
          userId: `student-${member === 0 && mainUser ? 1 : (member + index) % 3 + 2}`,
        })
        return reportId
      })
      const logs: Case['logs'] = [
        { id: `${id}-received`, date: createdAt, status: 'received', title: '신고 접수' },
        { id: `${id}-analyzed`, date: offset(1), status: 'analyzed', title: count > 1 ? 'AI 분석 및 중복 신고 통합' : 'AI 분석 완료' },
      ]
      const assignment = status === 'analyzed' ? undefined : {
        staffId: staff.id, department: analysis.department, assignedAt: offset(5), assignedBy: 'admin-1',
      }
      if (assignment) logs.push({ id: `${id}-assigned`, date: offset(5), status: 'assigned', title: '담당자 배정' })
      if (status !== 'assigned' && status !== 'analyzed') {
        logs.push({ id: `${id}-checking`, date: offset(10), status: 'checking', title: '현장 확인 시작' })
        logs.push({ id: `${id}-result`, date: offset(30), status, title: statusLabels[status] })
      }
      const completed = status === 'completed' || status === 'no_action'
      cases.push({
        id, category, reportIds, location, status, createdAt, analysis, assignment, logs,
        result: completed ? {
          outcome: status === 'no_action' ? '조치 불필요' : isSeat ? '좌석 이용 가능 확인' : '수리 완료',
          note: status === 'no_action' ? '현장 확인 결과 정상적으로 이용 중입니다.' : isSeat ? '현장 확인 후 이용 가능한 상태로 변경했습니다.' : '시설 점검 및 수리를 마쳤습니다.',
          attachmentIds: [], date: offset(30), releasedSeat: isSeat && status === 'completed',
        } : undefined,
      })
    }
  }
  return {
    cases, reports, seats,
    attachments: { [demoPhotoId]: { id: demoPhotoId, fileName: '시연용 강의실 콘센트.png', localPath: `${import.meta.env.BASE_URL}demo-outlet.png`, source: 'demo' } },
  }
}

