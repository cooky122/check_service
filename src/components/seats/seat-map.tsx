import { Armchair, Check, CircleAlert, Clock3, DoorOpen, Search, UserRound, X } from 'lucide-react'
import { seatLabels } from '@/data/options'
import type { Seat, SeatStatus } from '@/types/domain'
import { seatCounts } from '@/utils/format'
import { Badge } from '@/components/common/shared'

const statusIcons = { available: Check, occupied: UserRound, away: Clock3, reported: CircleAlert, checking: Search, unavailable: X }
const shades: Record<SeatStatus, string> = {
  available: 'green', occupied: 'neutral', away: 'orange', reported: 'red', checking: 'blue', unavailable: 'neutral',
}

export function SeatBadge({ status }: { status: SeatStatus }) {
  return <Badge tone={shades[status]} dot>{seatLabels[status]}</Badge>
}

export function SeatMap({ seats, onSelect }: { seats: Seat[]; onSelect: (seat: Seat) => void }) {
  const counts = seatCounts(seats)
  return <section className="card panel seat-panel">
    <div className="seat-panel-header">
      <div><h2 className="inline-heading"><Armchair size={22} />좌석 배치도</h2><p className="muted">좌석을 누르면 현재 상태를 확인할 수 있어요.</p></div>
      <div className="seat-counters">
        <span>전체 <b>{counts.total}석</b></span><span>이용 가능 <b>{counts.available}석</b></span>
        <span>사용 중 <b>{counts.occupied}석</b></span><span>확인 중 <b>{counts.checking}석</b></span>
      </div>
    </div>
    <div className="seat-legend">
      {(Object.keys(seatLabels) as SeatStatus[]).map((status) => {
        const Icon = statusIcons[status]
        return <span key={status}><i className={`seat-status-${status}`}><Icon size={13} /></i>{seatLabels[status]}</span>
      })}
    </div>
    <div className="seat-floor">
      <div className="seat-wall">창가</div>
      <div className="seat-grid">
        {seats.map((seat, index) => {
          const Icon = statusIcons[seat.status]
          const column = index % 8
          return <button type="button" className={`seat-button seat-status-${seat.status}`} key={seat.id}
            style={{ gridColumn: column + (column < 4 ? 1 : 2), gridRow: Math.floor(index / 8) + 1 }}
            aria-label={`${seat.number}번 좌석 · ${seatLabels[seat.status]}`} onClick={() => onSelect(seat)}>
            <Icon size={14} aria-hidden="true" /><span>{String(seat.number).padStart(2, '0')}</span>
          </button>
        })}
      </div>
      <div className="seat-entry"><DoorOpen size={17} />출입구</div>
    </div>
  </section>
}
