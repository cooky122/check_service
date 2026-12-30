import { Check, CircleAlert, Play, Search, Sparkles } from 'lucide-react'
import { useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Badge, DateLine, Empty, LocationLine, PageTitle, PriorityBadge, SourceBadge, StatusBadge, reportTitle } from '@/components/common/shared'
import { AttachmentGallery, PhotoPicker } from '@/components/photos/photos'
import { Timeline } from '@/components/reports/timeline'
import { Button } from '@/components/ui/button'
import { departments, staffUsers } from '@/data/campus'
import { categoryLabels, facilityOutcomes, seatOutcomes, terminalStatuses } from '@/data/options'
import { calculatePriority, caseSummary } from '@/services/ai/analysis'
import { api, withAttachments } from '@/services/api'
import { useCampus, useSession } from '@/stores/campus'
import type { Case } from '@/types/domain'
import { dateTime, locationLabel } from '@/utils/format'

export function AssignmentControl({ item }: { item: Case }) {
  const [selected, setSelected] = useState(item.assignment?.staffId ?? '')
  const [busy, setBusy] = useState(false)
  async function save() {
    setBusy(true)
    try { await api.patchAssignment(item.id, selected, 'admin-1'); toast.success('담당자를 배정했습니다.') }
    catch (error) { toast.error((error as Error).message) }
    finally { setBusy(false) }
  }
  if (terminalStatuses.includes(item.status)) return null
  return <div className="assignment-control">
    <label className="field">담당자 선택<select value={selected} disabled={busy} onChange={(event) => setSelected(event.target.value)}>
      <option value="">선택해 주세요</option>
      {staffUsers.map((staff) => <option value={staff.id} key={staff.id}>{staff.name} · {staff.department && departments[staff.department]}</option>)}
    </select></label>
    <Button type="button" disabled={busy || !selected || selected === item.assignment?.staffId} onClick={save}>{busy ? '배정 중…' : '배정 저장'}</Button>
  </div>
}

function CaseActions({ item, actorId }: { item: Case; actorId: string }) {
  const isSeat = item.category === 'SEAT_REPORT'
  const outcomes = isSeat ? seatOutcomes : facilityOutcomes
  const [outcome, setOutcome] = useState('')
  const [notes, setNotes] = useState('')
  const [storageLocation, setStorageLocation] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const choice = outcomes.find((entry) => entry.label === outcome)
  const needsConfirm = choice?.seatStatus === 'available'
  const canStart = ['assigned', 'follow_up'].includes(item.status)
  const canSave = ['checking', 'in_progress'].includes(item.status)

  async function run(start: boolean) {
    if (pending.current || (!start && (!choice || (needsConfirm && !confirmed)))) return
    pending.current = true
    setBusy(true)
    try {
      if (start) await api.patchCaseStatus(item.id, { status: 'checking', actorId })
      else if (choice) {
        await withAttachments(files, (attachments) => api.patchCaseStatus(item.id, {
          status: choice.status, actorId, result: {
            outcome: choice.label, note: notes.trim(), seatStatus: choice.seatStatus,
            storageLocation: isSeat ? storageLocation.trim() || undefined : undefined,
            attachmentIds: attachments.map((entry) => entry.id),
          },
        }, attachments))
      }
      setOutcome(''); setNotes(''); setStorageLocation(''); setFiles([]); setConfirmed(false)
      toast.success(start ? '현장 확인을 시작했습니다.' : '처리 결과를 학생 신고 내역에 반영했습니다.')
    } catch (error) { toast.error((error as Error).message) }
    finally { pending.current = false; setBusy(false) }
  }

  if (!canStart && !canSave) return null
  return <section className="card panel stack">
    <h2 className="inline-heading"><Search size={20} />현장 확인 및 처리</h2>
    {canStart && <Button disabled={busy} onClick={() => void run(true)}><Play size={17} />{busy ? '반영 중…' : '현장 확인 시작'}</Button>}
    {canSave && <form className="stack" onSubmit={(event) => { event.preventDefault(); void run(false) }}>
      <label className="field">현장 확인 결과 <small>필수</small><select required value={outcome} onChange={(event) => { setOutcome(event.target.value); setConfirmed(false) }}>
        <option value="">처리 결과를 선택하세요</option>{outcomes.map((entry) => <option key={entry.label}>{entry.label}</option>)}
      </select></label>
      {needsConfirm && <label className="option-row"><input type="checkbox" required checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
        현장에서 실제로 이용 가능한 좌석임을 확인했습니다.</label>}
      {isSeat && <label className="field">물품 보관 장소 <small>선택</small><input value={storageLocation} maxLength={120}
        onChange={(event) => setStorageLocation(event.target.value)} placeholder="보관 장소를 입력하세요" /></label>}
      <label className="field">처리 메모 <small>선택</small><textarea rows={3} maxLength={500} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="학생에게 안내할 현장 확인 및 조치 내용을 입력하세요." /></label>
      <PhotoPicker files={files} onChange={setFiles} disabled={busy} />
      <Button type="submit" disabled={busy || !choice || (needsConfirm && !confirmed)}><Check size={17} />{busy ? '반영 중…' : '처리 결과 저장'}</Button>
    </form>}
  </section>
}

export function CaseDetail({ role }: { role: 'staff' | 'admin' }) {
  const { id } = useParams()
  const { cases, reports, seats } = useCampus()
  const staffId = useSession((state) => state.staffId)
  const item = cases.find((entry) => entry.id === id && (role === 'admin' || entry.assignment?.staffId === staffId))
  if (!item) return <><PageTitle title="신고 상세" back={`/${role}/cases`} /><Empty title="처리 업무를 찾을 수 없습니다." /></>
  const visible = reports.filter((report) => report.caseId === item.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const staff = staffUsers.find((entry) => entry.id === item.assignment?.staffId)
  const priority = calculatePriority(item, reports, seats)
  const actorId = role === 'admin' ? 'admin-1' : staffId
  return <div className="case-detail">
    <PageTitle title={item.analysis.reportType} description={categoryLabels[item.category]} back={`/${role}/cases`} action={<StatusBadge status={item.status} />} />
    <div className="detail-grid"><div className="stack">
      <section className="card panel stack">
        <div className="meta-wrap"><LocationLine>{locationLabel(item.location)}</LocationLine><DateLine>{dateTime(item.createdAt)}</DateLine></div>
        <div className="notice"><Sparkles size={19} /><div><strong>시연용 AI 통합 요약</strong><p>{caseSummary(item)}</p>
          {item.analysis.image && <p>{item.analysis.image.summary}</p>}</div></div>
        <div className="details-list"><div><span>추천 부서</span><strong>{departments[item.analysis.department]}</strong></div>
          <div><span>현재 담당자</span><strong>{staff ? `${staff.name} · ${staff.department && departments[staff.department]}` : '미배정'}</strong></div></div>
        {role === 'admin' && <AssignmentControl key={`${item.id}-${item.assignment?.staffId}`} item={item} />}
      </section>
      <CaseActions key={item.id} item={item} actorId={actorId} />
      {item.result && <section className="card panel stack"><div className="section-heading"><h2>최근 처리 결과</h2><StatusBadge status={item.status} /></div>
        <strong>{item.result.outcome}</strong>{item.result.note && <p className="preserve">{item.result.note}</p>}
        {item.result.storageLocation && <p>물품 보관 장소 · {item.result.storageLocation}</p>}
        {item.result.attachmentIds.length > 0 && <AttachmentGallery ids={item.result.attachmentIds} />}
      </section>}
      <section className="card panel stack">
        <h2>연결된 개별 신고 <span className="muted">{visible.length}건</span></h2>
        {visible.map((report) => <article className="original-report stack-small" key={report.id}>
          <div className="section-heading"><strong>{reportTitle(report)}</strong><SourceBadge source={report.source} /></div>
          <DateLine>{dateTime(report.createdAt)}</DateLine>
          {report.category === 'SEAT_REPORT' && report.details.observedAbsence && <p className="muted">관찰한 자리 비움 시간 · {report.details.observedAbsence}</p>}
          {report.category === 'FACILITY_REPORT' && report.details.facilityId && <p className="muted">시설 식별 정보 · {report.details.facilityId}</p>}
          {report.description && <p className="preserve">{report.description}</p>}
          {report.attachmentIds.length > 0 && <AttachmentGallery ids={report.attachmentIds} />}
        </article>)}
      </section>
    </div><div className="stack">
      <section className="card panel stack">
        <div className="section-heading"><h2>확인 우선순위</h2><PriorityBadge level={priority.level} score={priority.score} /></div>
        {item.analysis.immediate && <div className="notice notice-warn"><CircleAlert size={17} />위험 의심 · 담당자 즉시 확인 필요</div>}
        <div className="priority-list">{priority.criteria.map((entry) => <div key={entry.label}><div>
          <strong>{entry.label}</strong><Badge>{entry.weight}%</Badge></div><p>{entry.detail} · {Math.round(entry.score)}점</p>
          <div className="progress-bar"><span style={{ width: `${entry.score}%` }} /></div></div>)}</div>
      </section>
      <section className="card panel stack"><h2>처리 이력</h2><Timeline logs={item.logs} /></section>
    </div></div>
  </div>
}
