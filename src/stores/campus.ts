import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { makeSeed } from '@/data/seed'
import { apiConfig } from '@/services/api/contracts'
import type { MockState, Role } from '@/types/domain'

export const useMockCampus = create<MockState>()(persist(() => makeSeed(), {
  name: 'campuscare-data-v1',
  version: 1,
  migrate: (persisted) => {
    const state = persisted as MockState
    const localCaseIds = new Set(state.reports.filter((report) => report.source === 'local').map((report) => report.caseId))
    const demoLocations = new Map(makeSeed().cases.filter((item) => item.category === 'FACILITY_REPORT' &&
      !localCaseIds.has(item.id)).map((item) => [item.id, item.location]))
    return {
      ...state,
      cases: state.cases.map((item) => {
        const location = demoLocations.get(item.id)
        return location ? { ...item, location } : item
      }),
      reports: state.reports.map((report) => {
        const location = demoLocations.get(report.caseId)
        return location ? { ...report, location } : report
      }),
    }
  },
}))

export const emptyCampus: MockState = { cases: [], reports: [], seats: [], attachments: {}, openSeatIds: [] }
export const useServerCampus = create<MockState>()(() => emptyCampus)
export const useCampus = apiConfig.useMock ? useMockCampus : useServerCampus

interface Session {
  role: Role
  studentId: string
  staffId: string
  setRole: (role: Role) => void
  setAccount: (role: 'student' | 'staff', id: string) => void
}

export const useSession = create<Session>()(persist((set) => ({
  role: 'student',
  studentId: 'student-1',
  staffId: 'staff-library',
  setRole: (role) => set({ role }),
  setAccount: (role, id) => set(role === 'student' ? { studentId: id } : { staffId: id }),
}), { name: 'campuscare-session-v1' }))
