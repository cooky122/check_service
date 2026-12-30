import { ArrowRight, Armchair, BookOpen, CheckCircle2, Info } from 'lucide-react'
import { useState } from 'react'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { z } from 'zod'
import { rooms } from '@/data/campus'
import { absenceOptions, seatTypes, terminalStatuses } from '@/data/options'
import { useCampus } from '@/stores/campus'
import { dateTime } from '@/utils/format'
import { PageTitle, Empty } from '@/components/common/shared'
import { RoomCard } from '@/components/seats/room-card'
import { SeatBadge, SeatMap } from '@/components/seats/seat-map'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/dialog'
import { PhotoPicker } from '@/components/photos/photos'
import { useSubmitReport } from '@/hooks/use-submit-report'
import type { Room, Seat } from '@/types/domain'

const schema = z.object({
  reportType: z.string().refine((value) => seatTypes.some((type) => type === value), '신고 유형을 선택해 주세요.'),
  observedAbsence: z.string(),
  description: z.string().trim().max(500, '상세 내용은 500자까지 입력할 수 있습니다.'),
  photos: z.array(z.instanceof(File)).max(3),
})
type SeatInput = z.infer<typeof schema>

export function RoomSelection() {
  const seats = useCampus((state) => state.seats)
  return <>
    <PageTitle title="학술정보원 자리 신고" description="열람실과 좌석을 선택해 이용 상태를 확인하세요." back="/student/report" />
    <div className="room-grid">{rooms.map((room) => <RoomCard key={room.id} room={room} seats={seats.filter((seat) => seat.roomId === room.id)} full />)}</div>
  </>
}

export function RoomPage() {
  const { roomId } = useParams()
  const [params, setParams] = useSearchParams()
  const [selected, setSelected] = useState<string>()
  const { seats, reports, cases, openSeatIds } = useCampus()
  const room = rooms.find((entry) => entry.id === roomId)
  const visible = seats.filter((seat) => seat.roomId === roomId)
  const details = visible.find((seat) => seat.id === selected)
  const formSeat = visible.find((seat) => String(seat.number) === params.get('seat'))
  const openReport = details && (openSeatIds?.includes(details.id) ?? reports.some((report) =>
    report.category === 'SEAT_REPORT' && report.details.seatId === details.id &&
    cases.some((item) => item.id === report.caseId && !terminalStatuses.includes(item.status))))
  if (!room) return <Empty title="열람실을 찾을 수 없습니다." />
  if (formSeat) return <SeatForm key={formSeat.id} room={room} seat={formSeat} />
  return <>
    <PageTitle title={room.name} description={`학술정보원 ${room.floor} · 좌석을 선택해 주세요.`} back="/student/report/seat" />
    <div className="tabs room-tabs" aria-label="열람실 이동">{rooms.map((entry) =>
      <Link key={entry.id} aria-current={entry.id === room.id ? 'page' : undefined} to={`/student/report/seat/${entry.id}`}
        onClick={() => setSelected(undefined)}>{entry.floor} {entry.name}</Link>)}</div>
    <SeatMap seats={visible} onSelect={(seat) => setSelected(seat.id)} />
    <Modal open={!!details} onOpenChange={(open) => !open && setSelected(undefined)} title={`${details?.number ?? ''}번 좌석`}
      description={`학술정보원 ${room.floor} · ${room.name}`} sheet>
      {details && <>
        <dl className="details-list">
          <div><dt>현재 이용 상태</dt><dd><SeatBadge status={details.status} /></dd></div>
          <div><dt>마지막 갱신</dt><dd>{dateTime(details.updatedAt)}</dd></div>
          <div><dt>진행 중인 신고</dt><dd>{openReport ? '접수된 신고 있음' : '없음'}</dd></div>
        </dl>
        <Button className="full" onClick={() => { setSelected(undefined); setParams({ seat: String(details.number) }) }}>좌석 신고하기<ArrowRight size={17} /></Button>
      </>}
    </Modal>
  </>
}

function SeatForm({ room, seat }: { room: Room; seat: Seat }) {
  const { control, register, handleSubmit, formState: { errors } } = useForm<SeatInput>({
    resolver: zodResolver(schema), defaultValues: { reportType: '', observedAbsence: '알 수 없음', description: '', photos: [] },
  })
  const { submit, busy } = useSubmitReport()
  const location = { buildingId: 'library', floor: room.floor, detail: `${room.name} ${seat.number}번 좌석` }
  return <div className="page-narrow">
    <PageTitle title="자리 신고 작성" description="좌석에서 발견한 이용 문제를 알려주세요." back={`/student/report/seat/${room.id}`} />
    <div className="card panel context-card"><span className="icon-tile mint"><Armchair size={22} /></span>
      <span><strong>{room.name} {seat.number}번 좌석</strong><small><BookOpen size={14} />학술정보원 {room.floor}</small></span><SeatBadge status={seat.status} />
    </div>
    <form className="card panel stack" onSubmit={handleSubmit(({ photos, ...values }) => submit(photos, {
      category: 'SEAT_REPORT', reportType: values.reportType, description: values.description, location,
      details: { seatId: seat.id, roomId: room.id, seatNumber: seat.number, observedAbsence: values.observedAbsence },
    }))}>
      <fieldset className="fieldset">
        <legend>신고 유형 <small>필수</small></legend>
        <div className="option-stack">{seatTypes.map((type) => <label key={type} className="option-row">
          <input type="radio" value={type} {...register('reportType')} /><span>{type}</span>
        </label>)}</div>
        {errors.reportType && <p role="alert" className="field-error">{errors.reportType.message}</p>}
      </fieldset>
      <label className="field">관찰한 자리 비움 시간 <small>선택</small>
        <select {...register('observedAbsence')}>{absenceOptions.map((option) => <option key={option}>{option}</option>)}</select>
      </label>
      <div className="notice"><Info size={17} /><span>자리 비움 시간은 관찰 내용으로 기록됩니다. 좌석 상태는 담당자가 현장을 확인한 뒤 변경합니다.</span></div>
      <label className="field">상세 내용 <small>선택</small><textarea rows={3} maxLength={500} placeholder="예시 · 가방만 있고 한 시간째 자리를 비웠어요." {...register('description')} /></label>
      <Controller control={control} name="photos" render={({ field }) => <PhotoPicker files={field.value} onChange={field.onChange} disabled={busy} />} />
      <Button type="submit" className="full" disabled={busy}><CheckCircle2 size={18} />{busy ? 'AI 분류 및 중복 신고 확인 중…' : '신고 제출하기'}</Button>
    </form>
  </div>
}
