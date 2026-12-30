import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { api, withAttachments } from '@/services/api'
import { useSession } from '@/stores/campus'
import type { ReportDraft } from '@/types/domain'

type WithoutSession<T> = T extends ReportDraft ? Omit<T, 'userId' | 'attachmentIds'> : never

export function useSubmitReport() {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const active = useRef(false)
  useEffect(() => {
    active.current = true
    return () => { active.current = false }
  }, [])
  async function submit(photos: File[], input: WithoutSession<ReportDraft>) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    const userId = useSession.getState().studentId
    try {
      const { report, merged } = await withAttachments(photos, (entries) => api.postReport({
        ...input, userId, attachmentIds: entries.map((attachment) => attachment.id),
      }, entries))
      if (active.current) navigate(`/student/report/success?id=${encodeURIComponent(report.id)}${merged ? '&merged=1' : ''}`, { replace: true })
    } catch (error) {
      toast.error((error as Error).message)
    } finally {
      pending.current = false
      if (active.current) setBusy(false)
    }
  }
  return { busy, submit }
}
