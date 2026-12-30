import { useState } from 'react'
import { toast } from 'sonner'
import { PageTitle } from '@/components/common/shared'
import { SeatBadge, SeatMap } from '@/components/seats/seat-map'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/dialog'
import { rooms, staffUsers } from '@/data/campus'
import { seatLabels } from '@/data/options'
import { api } from '@/services/api'
import { useCampus, useSession } from '@/stores/campus'
import type { SeatStatus } from '@/types/domain'
import { dateTime } from '@/utils/format'

export function StaffSeats() {
  const staffId = useSession((state) => state.staffId)
  const seats = useCampus((state) => state.seats)
  const [roomId, setRoomId] = useState(rooms[0].id)
  const [selectedId, setSelectedId] = useState<string>()
  const [status, setStatus] = useState<SeatStatus>('available')
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const active = seats.find((entry) => entry.id === selectedId)
  const canEdit = staffUsers.some((entry) => entry.id === staffId && entry.department === 'library')
  const requiresConfirmation = status === 'available' && active?.status !== 'available'

  async function save() {
    if (!active || busy || !canEdit || (requiresConfirmation && !confirmed)) return
    setBusy(true)
    try { await api.patchSeatStatus(active.id, status, staffId); toast.success('좌석 상태가 갱신되었습니다.'); setSelectedId(undefined) }
    catch (error) { toast.error((error as Error).message) }
    finally { setBusy(false) }
  }
  return <>
    <PageTitle title="좌석 관리" description={canEdit ? '현장 확인에 따라 학술정보원 좌석 상태를 갱신하세요.' : '열람실별 좌석 상태를 조회할 수 있습니다. 상태 변경은 학술정보원 담당자가 처리합니다.'} />
    <div className="tabs" aria-label="열람실">{rooms.map((room) => <button type="button" key={room.id}
      aria-pressed={roomId === room.id} onClick={() => setRoomId(room.id)}>{room.floor} {room.name}</button>)}</div>
    <SeatMap seats={seats.filter((entry) => entry.roomId === roomId)} onSelect={(seat) => { setStatus(seat.status); setConfirmed(false); setSelectedId(seat.id) }} />
    <Modal open={!!active} onOpenChange={(open) => !open && !busy && setSelectedId(undefined)} title={`${active?.number ?? ''}번 좌석`}
      description={rooms.find((room) => room.id === active?.roomId)?.name ?? ''} sheet>
      {active && <div className="stack">
        <dl className="details-list"><div><dt>현재 상태</dt><dd><SeatBadge status={active.status} /></dd></div>
          <div><dt>마지막 갱신</dt><dd>{dateTime(active.updatedAt)}</dd></div></dl>
        {canEdit && <>
          <label className="field">변경할 좌석 상태<select value={status} onChange={(event) => { setStatus(event.target.value as SeatStatus); setConfirmed(false) }}>
            {Object.entries(seatLabels).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
          </select></label>
          {requiresConfirmation && <label className="option-row"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
            현장에서 실제로 이용 가능한 좌석임을 확인했습니다.</label>}
          <Button disabled={busy || status === active.status || (requiresConfirmation && !confirmed)} onClick={save}>좌석 상태 저장</Button>
        </>}
      </div>}
    </Modal>
  </>
}
