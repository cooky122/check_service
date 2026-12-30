import { buildings, libraryBuilding, rooms, staffUsers, users } from '@/data/campus'
import { facilityOutcomes, facilityTypes, seatOutcomes, seatTypes, statusLabels, terminalStatuses } from '@/data/options'
import { makeSeed } from '@/data/seed'
import { analyzeReport, findDuplicate } from '@/services/ai/analysis'
import type { CampusApi } from '@/services/api/contracts'
import { useMockCampus as useCampus } from '@/stores/campus'
import type { Attachment, Case, CaseLog, CaseStatus, MockState, Report, SeatReport, SeatStatus } from '@/types/domain'
import { newId } from '@/utils/format'
import { buildAnalytics } from './analytics'
import { attachmentStorage, maxPhotos } from './attachments'

const delay = (ms = 220) => new Promise<void>((resolve) => setTimeout(resolve, ms))
const log = (status: CaseStatus, date: string, title = statusLabels[status], note?: string): CaseLog =>
  ({ id: newId(), date, status, title, note })
const attachmentMap = (state: MockState, entries: Attachment[]) =>
  ({ ...state.attachments, ...Object.fromEntries(entries.map((attachment) => [attachment.id, attachment])) })

function matchCase(state: MockState, id: string) {
  const item = state.cases.find((entry) => entry.id === id)
  if (!item) throw new Error('처리 업무를 찾을 수 없습니다.')
  return item
}
function linkedSeat(state: MockState, item: Case): SeatReport | undefined {
  const report = state.reports.find((entry) => entry.caseId === item.id && entry.category === 'SEAT_REPORT')
  return report?.category === 'SEAT_REPORT' ? report.details : undefined
}

function syncCaseSeat(state: MockState, details: SeatReport | undefined, status: SeatStatus, now: string, force = false) {
  return state.seats.map((seat) => {
    if (seat.id !== details?.seatId || (!force && ['available', 'unavailable'].includes(seat.status))) return seat
    return { ...seat, status, updatedAt: now }
  })
}

const transitions: Partial<Record<CaseStatus, CaseStatus[]>> = {
  assigned: ['checking'],
  checking: ['in_progress', 'completed', 'no_action', 'follow_up', 'transferred'],
  in_progress: ['in_progress', 'completed', 'no_action', 'follow_up', 'transferred'],
  follow_up: ['checking'],
}

export const mockApi: CampusApi = {
  async getBuildings() { await delay(); return buildings },
  async getLocations(id) {
    await delay()
    return id === libraryBuilding.id ? libraryBuilding.floors : buildings.find((building) => building.id === id)?.floors ?? []
  },
  async getRooms() { await delay(); return rooms },
  async getSeats(id) { await delay(); return useCampus.getState().seats.filter((seat) => seat.roomId === id) },
  async postReport(draft, entries = []) {
    await delay(720)
    const state = useCampus.getState()
    if (!users.some((user) => user.id === draft.userId && user.role === 'student')) throw new Error('학생 계정을 선택해 주세요.')
    const attachments = attachmentMap(state, entries)
    if (draft.attachmentIds.length > maxPhotos || draft.attachmentIds.some((id) => !attachments[id])) {
      throw new Error('첨부 사진을 다시 확인해 주세요.')
    }
    if (draft.category === 'FACILITY_REPORT') {
      const building = buildings.find((entry) => entry.id === draft.location.buildingId)
      if (!building?.floors.some((entry) => entry.floor === draft.location.floor) || !draft.location.detail.trim() ||
        !facilityTypes.some((entry) => entry.id === draft.reportType) || !draft.attachmentIds.length) {
        throw new Error('장소, 고장 종류 및 현장 사진을 확인해 주세요.')
      }
    } else {
      const { seatId, roomId, seatNumber } = draft.details
      const seat = state.seats.find((entry) => entry.id === seatId)
      const room = rooms.find((entry) => entry.id === seat?.roomId)
      if (!seat || !room || room.id !== roomId || seat.number !== seatNumber ||
        !seatTypes.some((type) => type === draft.reportType)) throw new Error('좌석과 신고 유형을 확인해 주세요.')
      draft = { ...draft, location: { buildingId: 'library', floor: room.floor, detail: `${room.name} ${seat.number}번 좌석` } }
    }

    const now = new Date().toISOString()
    const analysis = analyzeReport(draft)
    const duplicate = findDuplicate(draft, analysis, state.cases, state.reports)
    const report: Report = { ...draft, id: newId(), caseId: duplicate?.id ?? newId(), createdAt: now, source: 'local' }
    const recommended = staffUsers.find((user) => user.department === analysis.department)
    const task: Case = duplicate ? {
      ...duplicate, reportIds: [...duplicate.reportIds, report.id],
      analysis: { ...duplicate.analysis, immediate: duplicate.analysis.immediate || analysis.immediate, image: duplicate.analysis.image ?? analysis.image },
      logs: [...duplicate.logs, log(duplicate.status, now, 'AI 분석 및 중복 신고 통합')],
    } : {
      id: report.caseId, category: draft.category, reportIds: [report.id], location: draft.location, createdAt: now,
      status: recommended ? 'assigned' : 'analyzed', analysis,
      assignment: recommended?.department ? {
        staffId: recommended.id, department: recommended.department, assignedAt: now, assignedBy: 'mock-routing',
      } : undefined,
      logs: [
        log('received', now),
        log('analyzed', now, 'AI 분석 및 중복 확인'),
        ...(recommended ? [log('assigned', now, '담당자 배정', '시연용 자동 배정')] : []),
      ],
    }
    const seats = draft.category === 'SEAT_REPORT' && task.status !== 'checking' && task.status !== 'in_progress'
      ? syncCaseSeat(state, draft.details, 'reported', now) : state.seats
    useCampus.setState({
      seats, attachments, reports: [report, ...state.reports],
      cases: duplicate ? state.cases.map((item) => item.id === task.id ? task : item) : [task, ...state.cases],
    })
    return { report, task, merged: !!duplicate }
  },
  async getMyReports(userId) { await delay(); return useCampus.getState().reports.filter((report) => report.userId === userId) },
  async getReport(id, userId) { await delay(); return useCampus.getState().reports.find((report) => report.id === id && report.userId === userId) },
  async getCases(staffId) {
    await delay()
    return useCampus.getState().cases.filter((item) => !staffId || item.assignment?.staffId === staffId)
  },
  async getCase(id) { await delay(); return useCampus.getState().cases.find((item) => item.id === id) },
  async patchCaseStatus(id, update, entries = []) {
    await delay()
    const state = useCampus.getState()
    const item = matchCase(state, id)
    const isAdmin = users.some((user) => user.id === update.actorId && user.role === 'admin')
    if (!isAdmin && item.assignment?.staffId !== update.actorId) throw new Error('배정된 업무만 처리할 수 있습니다.')
    if (!transitions[item.status]?.includes(update.status)) throw new Error('현재 상태에서 이 단계로 변경할 수 없습니다.')
    const now = new Date().toISOString()
    const attachments = attachmentMap(state, entries)
    const details = linkedSeat(state, item)
    const { seatStatus, ...resultInput } = update.result ?? {
      outcome: '', note: '', attachmentIds: [], seatStatus: undefined,
    }
    const outcomes = item.category === 'SEAT_REPORT' ? seatOutcomes : facilityOutcomes
    if (update.status !== 'checking' && (!update.result || !outcomes.some((option) =>
      option.label === resultInput.outcome && option.status === update.status && option.seatStatus === seatStatus))) {
      throw new Error('처리 상태와 일치하는 현장 결과를 선택해 주세요.')
    }
    if (resultInput.attachmentIds.length > maxPhotos || resultInput.attachmentIds.some((entry) => !attachments[entry])) {
      throw new Error('처리 사진을 다시 확인해 주세요.')
    }
    const seat = state.seats.find((entry) => entry.id === details?.seatId)
    const nextStatus = seatStatus ?? (update.status === 'checking' ? 'checking' :
      terminalStatuses.includes(update.status) && seat && ['checking', 'reported'].includes(seat.status) ? 'occupied' : undefined)
    const result = update.result ? {
      ...resultInput, date: now, releasedSeat: seatStatus === 'available' && !!seat && seat.status !== 'available',
    } : item.result
    const assignment = update.status === 'transferred' ? undefined : item.assignment
    const task = {
      ...item, assignment, status: update.status, result,
      logs: [...item.logs, log(update.status, now, update.status === 'checking' ? '현장 확인 시작' : statusLabels[update.status], resultInput.outcome || undefined)],
    }
    useCampus.setState({
      attachments,
      cases: state.cases.map((entry) => entry.id === id ? task : entry),
      seats: nextStatus ? syncCaseSeat(state, details, nextStatus, now, !!seatStatus) : state.seats,
    })
    return task
  },
  async patchAssignment(id, staffId, adminId) {
    await delay()
    const state = useCampus.getState()
    const item = matchCase(state, id)
    if (!users.some((user) => user.id === adminId && user.role === 'admin')) throw new Error('관리자 계정이 필요합니다.')
    if (terminalStatuses.includes(item.status)) throw new Error('종료된 업무는 다시 배정할 수 없습니다.')
    const staff = staffUsers.find((user) => user.id === staffId)
    if (!staff?.department) throw new Error('담당자를 선택해 주세요.')
    const now = new Date().toISOString()
    const status = ['analyzed', 'received', 'transferred'].includes(item.status) ? 'assigned' : item.status
    const task: Case = {
      ...item, status, assignment: { staffId, department: staff.department, assignedAt: now, assignedBy: adminId },
      logs: [...item.logs, log(status, now, item.assignment ? '담당자 변경' : '담당자 배정')],
    }
    useCampus.setState({ cases: state.cases.map((entry) => entry.id === id ? task : entry) })
    return task
  },
  async patchSeatStatus(id, status, actorId) {
    await delay()
    if (!users.some((user) => user.id === actorId && (user.department === 'library' || user.role === 'admin'))) {
      throw new Error('학술정보원 담당자 또는 관리자 권한이 필요합니다.')
    }
    const state = useCampus.getState()
    const seat = state.seats.find((entry) => entry.id === id)
    if (!seat) throw new Error('좌석을 찾을 수 없습니다.')
    const updated = { ...seat, status, updatedAt: new Date().toISOString() }
    useCampus.setState({ seats: state.seats.map((entry) => entry.id === id ? updated : entry) })
    return updated
  },
  async postAttachment(file) { await delay(90); return attachmentStorage.write(file) },
  async getAnalytics() { await delay(); return buildAnalytics(useCampus.getState()) },
  async resetDemo() { await delay(350); await attachmentStorage.clear(); useCampus.setState(makeSeed()) },
}
