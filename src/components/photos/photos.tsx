import { Camera, ImagePlus, ImageOff, LoaderCircle, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/dialog'
import { maxPhotos, preparePhoto } from '@/services/mock/attachments'
import { readAttachment } from '@/services/api'
import { apiConfig } from '@/services/api/contracts'
import { useCampus } from '@/stores/campus'
import type { Attachment } from '@/types/domain'

function useObjectUrl(blob?: Blob) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    if (!blob) { setUrl(''); return }
    const source = URL.createObjectURL(blob)
    setUrl(source)
    return () => URL.revokeObjectURL(source)
  }, [blob])
  return url
}

function FilePreview({ file }: { file: File }) {
  const url = useObjectUrl(file)
  return url ? <img src={url} alt={file.name} /> : null
}

export function PhotoPicker({ files, onChange, required, error, disabled }: {
  files: File[]; onChange: (files: File[]) => void; required?: boolean; error?: string; disabled?: boolean
}) {
  const camera = useRef<HTMLInputElement>(null)
  const gallery = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const selecting = useRef(false)
  async function select(input: HTMLInputElement) {
    const selected = Array.from(input.files ?? [])
    input.value = ''
    if (!selected.length || selecting.current) return
    const remaining = maxPhotos - files.length
    if (selected.length > remaining) toast.error(`사진은 최대 ${maxPhotos}장까지 첨부할 수 있습니다.`)
    selecting.current = true
    setBusy(true)
    try {
      const next = [...files]
      for (const file of selected.slice(0, remaining)) {
        try { next.push(await preparePhoto(file)) }
        catch (error) { toast.error((error as Error).message) }
      }
      onChange(next)
    } finally {
      selecting.current = false
      setBusy(false)
    }
  }
  return <div className="photo-picker">
    <div className="photo-heading"><strong>현장 사진 <small>{required ? '필수' : '선택'}</small></strong><span>{files.length} / {maxPhotos}장</span></div>
    <p className="muted">타인의 얼굴이나 개인정보가 사진에 포함되지 않도록 촬영해 주세요.</p>
    <input ref={camera} type="file" className="sr-only" tabIndex={-1} aria-label="카메라로 사진 촬영" disabled={disabled || busy} accept="image/*" capture="environment" onChange={(event) => void select(event.currentTarget)} />
    <input ref={gallery} type="file" className="sr-only" tabIndex={-1} aria-label="갤러리에서 사진 선택" disabled={disabled || busy} accept="image/*" multiple onChange={(event) => void select(event.currentTarget)} />
    {files.length > 0 && <div className="photo-grid">
      {files.map((file, index) => <div className="photo-preview" key={`${file.name}-${index}`}>
        <FilePreview file={file} />
        <button type="button" disabled={disabled || busy} aria-label={`${index + 1}번 사진 삭제`} onClick={() => onChange(files.filter((_, i) => i !== index))}><X size={16} /></button>
      </div>)}
    </div>}
    <div className="photo-actions">
      <Button type="button" variant="outline" onClick={() => camera.current?.click()} disabled={disabled || busy || files.length >= maxPhotos}><Camera size={18} />카메라 촬영</Button>
      <Button type="button" variant="outline" onClick={() => gallery.current?.click()} disabled={disabled || busy || files.length >= maxPhotos}><ImagePlus size={18} />갤러리 선택</Button>
    </div>
    {busy && <p className="meta-line" role="status"><LoaderCircle className="animate-spin" size={15} />사진을 준비하고 있어요.</p>}
    {error && <p className="field-error" role="alert">{error}</p>}
  </div>
}

function AttachmentImage({ attachment }: { attachment: Attachment }) {
  const [file, setFile] = useState<Blob>()
  const [unavailable, setUnavailable] = useState(false)
  const localDemoPhoto = apiConfig.useMock && attachment.source === 'demo'
  useEffect(() => {
    if (localDemoPhoto) return
    let active = true
    readAttachment(attachment.id).then((blob) => {
      if (active) { setFile(blob); setUnavailable(!blob) }
    }).catch(() => { if (active) setUnavailable(true) })
    return () => { active = false }
  }, [attachment.id, localDemoPhoto])
  const url = useObjectUrl(file)
  const source = localDemoPhoto ? attachment.localPath : url
  if (unavailable) return <span className="photo-fallback"><ImageOff size={20} />사진을 열 수 없습니다</span>
  return source ? <img src={source} alt={attachment.fileName} onError={() => setUnavailable(true)} /> :
    <span className="photo-fallback"><LoaderCircle size={20} className="animate-spin" /></span>
}

export function PhotoThumbnail({ id }: { id: string }) {
  const attachment = useCampus((state) => state.attachments[id])
  return attachment ? <span className="photo-thumb"><AttachmentImage attachment={attachment} /></span> : null
}

export function AttachmentGallery({ ids }: { ids: string[] }) {
  const attachments = useCampus((state) => state.attachments)
  const [selected, setSelected] = useState<string>()
  const found = ids.flatMap((id) => attachments[id] ?? [])
  const active = selected ? attachments[selected] : undefined
  if (!found.length) return <p className="muted">첨부된 사진이 없습니다.</p>
  return <>
    <div className="photo-grid">{found.map((attachment, index) => <button type="button" className="photo-preview" key={`${attachment.id}-${index}`}
      aria-label={`${attachment.fileName} 크게 보기`} onClick={() => setSelected(attachment.id)}><AttachmentImage attachment={attachment} /></button>)}</div>
    <Modal open={!!active} onOpenChange={(open) => !open && setSelected(undefined)} title="첨부 사진" description={active?.fileName ?? ''}>
      {active && <div className="full-photo"><AttachmentImage attachment={active} /></div>}
    </Modal>
  </>
}
