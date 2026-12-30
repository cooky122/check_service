import { buildings, legacyBuildingNames, libraryBuilding } from '@/data/campus'
import type { Location, Seat } from '@/types/domain'

export const dateTime = (value: string) =>
  new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(value))
export const displayDate = (date: Date) => new Intl.DateTimeFormat('ko-KR', {
  month: 'long', day: 'numeric', weekday: 'long',
}).format(date)
export const time = (value: string) =>
  new Intl.DateTimeFormat('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(value))
export const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString()
export const buildingName = (id: string) => id === libraryBuilding.id ? libraryBuilding.name :
  buildings.find((building) => building.id === id)?.name ?? legacyBuildingNames[id] ?? id
export const locationLabel = (location: Location) => [buildingName(location.buildingId), location.floor, location.detail].join(' · ')
export const normalize = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '')
export const seatCounts = (seats: Seat[]) => ({
  total: seats.length,
  available: seats.filter((seat) => seat.status === 'available').length,
  occupied: seats.filter((seat) => seat.status === 'occupied' || seat.status === 'away').length,
  checking: seats.filter((seat) => seat.status === 'checking' || seat.status === 'reported').length,
})
export const newId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
