import type { Attachment } from '@/types/domain'
import { newId } from '@/utils/format'

const objectStore = 'photos'
const allowed = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/heic', 'image/heif'])
export const maxPhotos = 3
const maxSize = 15 * 1024 * 1024

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('campuscare-attachments', 1)
    request.onupgradeneeded = () => request.result.createObjectStore(objectStore)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(new Error('기기의 사진 저장 공간을 열 수 없습니다.'))
  })
}

async function transaction<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) {
  const database = await openDatabase()
  try {
    return await new Promise<T>((resolve, reject) => {
      const operation = database.transaction(objectStore, mode)
      const request = action(operation.objectStore(objectStore))
      operation.oncomplete = () => resolve(request.result)
      operation.onerror = operation.onabort = () => reject(new Error('사진을 저장하거나 읽을 수 없습니다. 기기 저장 공간을 확인해 주세요.'))
    })
  } finally {
    database.close()
  }
}

export async function preparePhoto(file: File): Promise<File> {
  if (!allowed.has(file.type)) throw new Error('JPG, PNG 등 지원되는 이미지 파일을 선택해 주세요.')
  if (file.size > maxSize) throw new Error('사진은 한 장당 15MB까지 첨부할 수 있습니다.')
  const preview = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = preview
    await image.decode().catch(() => { throw new Error('이 기기에서 열 수 없는 이미지입니다. JPG 또는 PNG로 다시 선택해 주세요.') })
    const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('이 기기에서 사진을 준비할 수 없습니다.')
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.84))
    if (!blob) throw new Error('사진 변환에 실패했습니다. 다시 선택해 주세요.')
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' })
  } finally {
    URL.revokeObjectURL(preview)
  }
}

export const attachmentStorage = {
  async write(file: File): Promise<Attachment> {
    const id = newId()
    await transaction('readwrite', (store) => store.put(file, id))
    return { id, fileName: file.name, localPath: `idb:${id}`, source: 'local' }
  },
  async read(id: string): Promise<Blob | undefined> {
    return transaction('readonly', (store) => store.get(id))
  },
  remove: (id: string) => transaction('readwrite', (store) => store.delete(id)),
  clear: () => transaction('readwrite', (store) => store.clear()),
}
