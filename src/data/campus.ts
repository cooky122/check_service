import type { Building, Department, Room, User } from '@/types/domain'

import catalog from '../../backend/app/catalog.json'

export const rooms: Room[] = catalog.rooms

function facilityBuilding(id: string, name: string, basements: number, stories: number): Building {
  return {
    id, name,
    floors: [
      ...Array.from({ length: basements }, (_, index) => ({
        floor: `지하 ${basements - index}층`, places: catalog.facilityPlaces,
      })),
      ...Array.from({ length: stories }, (_, index) => ({
        floor: `${index + 1}층`, places: catalog.facilityPlaces,
      })),
    ],
  }
}

export const buildings: Building[] = catalog.buildings.map(({ id, name, basements, stories }) =>
  facilityBuilding(id, name, basements, stories))

export const libraryBuilding: Building = {
  id: 'library', name: '학술정보원',
  floors: rooms.map(({ floor, name }) => ({ floor, places: [name, ...catalog.libraryPlaces] })),
}

export const legacyBuildingNames: Readonly<Partial<Record<string, string>>> = catalog.legacyBuildingNames
export const departments: Record<Department, string> = catalog.departments
export const users = catalog.users as User[]

export const staffUsers = users.filter((user) => user.role === 'staff')
export const roleLabels = { student: '학생', staff: '담당자', admin: '관리자' } as const
export const campusEmergency = {
  label: import.meta.env.VITE_CAMPUS_EMERGENCY_LABEL || '학교 비상 연락망',
  phone: (import.meta.env.VITE_CAMPUS_EMERGENCY_PHONE || '').replace(/[^0-9+]/g, ''),
}
