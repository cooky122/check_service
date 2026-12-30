import { mockApi } from '@/services/mock/api'
import { attachmentStorage } from '@/services/mock/attachments'
import { apiConfig } from './contracts'
import { deletePendingServerPhoto, httpApi, readServerPhoto, serverUserId, uploadServerPhoto } from './http'

export const api = apiConfig.useMock ? mockApi : httpApi
export const readAttachment = apiConfig.useMock ? attachmentStorage.read : readServerPhoto

export async function withAttachments<T>(files: File[], action: (entries: Awaited<ReturnType<typeof api.postAttachment>>[]) => Promise<T>) {
  const entries: Awaited<ReturnType<typeof api.postAttachment>>[] = []
  const actorId = apiConfig.useMock ? undefined : serverUserId()
  try {
    for (const file of files) entries.push(await (actorId ? uploadServerPhoto(file, actorId) : mockApi.postAttachment(file)))
    return await action(entries)
  } catch (error) {
    await Promise.allSettled(entries.map((entry) => actorId ?
      deletePendingServerPhoto(entry.id, actorId) : attachmentStorage.remove(entry.id)))
    throw error
  }
}
