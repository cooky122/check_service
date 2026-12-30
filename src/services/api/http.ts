import { emptyCampus, useServerCampus } from '@/stores/campus'
import type { MockState } from '@/types/domain'
import { apiConfig, type CampusApi } from './contracts'

interface Snapshot extends MockState { revision: number }
let scope: { userId: string; revision: number } | undefined

export function startCampusSession(userId: string) {
  const session = { userId, revision: -1 }
  scope = session
  useServerCampus.setState(emptyCampus)
  return () => { if (scope === session) scope = undefined }
}

export function serverUserId() {
  if (!scope) throw new Error('서버에서 시연 계정을 불러오는 중입니다.')
  return scope.userId
}

class HttpError extends Error {
  constructor(readonly status: number, message: string) { super(message) }
}

async function request(path: string, init: RequestInit = {}, actorId = serverUserId()) {
  const headers = new Headers(init.headers)
  headers.set('X-Demo-User', actorId)
  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), 15000)
  let response: Response
  try {
    response = await fetch(`${apiConfig.baseUrl.replace(/\/+$/, '')}${path}`, { ...init, headers, signal: controller.signal })
  } catch {
    throw new Error('서버에 연결할 수 없습니다. FastAPI 실행 상태와 API 주소를 확인해 주세요.')
  } finally {
    window.clearTimeout(timer)
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}))
    const message = typeof payload.detail === 'string' ? payload.detail
      : response.status === 422 ? '입력 정보와 첨부 사진을 확인해 주세요.' : '서버에서 요청을 처리하지 못했습니다.'
    throw new HttpError(response.status, message)
  }
  return response
}

async function json<T>(path: string, init?: RequestInit, actorId?: string): Promise<T> {
  const response = await request(path, init, actorId)
  return response.json()
}

async function optional<T>(path: string, actorId?: string): Promise<T | undefined> {
  try { return await json<T>(path, undefined, actorId) }
  catch (error) {
    if (error instanceof HttpError && error.status === 404) return undefined
    throw error
  }
}

function payload(method: 'POST' | 'PATCH', data: unknown): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }
}

export async function refreshCampus(userId: string) {
  const session = scope
  if (session?.userId !== userId) return
  const { revision, ...state } = await json<Snapshot>('/state', undefined, userId)
  if (scope === session && revision > session.revision) {
    session.revision = revision
    useServerCampus.setState(state)
  }
}

async function mutate<T>(path: string, init: RequestInit, actorId = serverUserId()): Promise<T> {
  const response = await request(path, init, actorId)
  const value = response.status === 204 ? undefined : await response.json()
  // The write has already committed. A failed refresh must not trigger photo rollback or a duplicate retry.
  await refreshCampus(actorId).catch(() => undefined)
  return value
}

export async function uploadServerPhoto(file: File, actorId = serverUserId()) {
  const body = new FormData()
  body.append('file', file)
  return json<Awaited<ReturnType<CampusApi['postAttachment']>>>('/attachments', { method: 'POST', body }, actorId)
}

export async function readServerPhoto(id: string) {
  return (await request(`/attachments/${encodeURIComponent(id)}`)).blob()
}

export async function deletePendingServerPhoto(id: string, actorId: string) {
  await request(`/attachments/${encodeURIComponent(id)}`, { method: 'DELETE' }, actorId)
}

export const httpApi: CampusApi = {
  getBuildings: () => json('/buildings'),
  getLocations: (id) => json(`/buildings/${encodeURIComponent(id)}/locations`),
  getRooms: () => json('/rooms'),
  getSeats: (id) => json(`/rooms/${encodeURIComponent(id)}/seats`),
  getMyReports: (userId) => json('/reports/me', undefined, userId),
  getReport: (id, userId) => optional(`/reports/${encodeURIComponent(id)}`, userId),
  getCases: (staffId) => json(staffId ? `/cases?staffId=${encodeURIComponent(staffId)}` : '/cases'),
  getCase: (id) => optional(`/cases/${encodeURIComponent(id)}`),
  postReport: (draft) => mutate('/reports', payload('POST', draft), draft.userId),
  patchCaseStatus: (id, update) => mutate(`/cases/${encodeURIComponent(id)}/status`, payload('PATCH', update), update.actorId),
  patchAssignment: (id, staffId, adminId) =>
    mutate(`/cases/${encodeURIComponent(id)}/assignment`, payload('PATCH', { staffId, adminId }), adminId),
  patchSeatStatus: (id, status, actorId) => mutate(`/seats/${encodeURIComponent(id)}/status`, payload('PATCH', { status, actorId }), actorId),
  postAttachment: uploadServerPhoto,
  getAnalytics: () => json('/analytics'),
  resetDemo: () => mutate('/demo/reset', { method: 'POST' }),
}
