import { ArrowUpRight, BookOpen } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Room, Seat } from '@/types/domain'
import { seatCounts } from '@/utils/format'

export function RoomCard({ room, seats, full = false }: { room: Room; seats: Seat[]; full?: boolean }) {
  const counts = seatCounts(seats)
  const rate = counts.total ? Math.round(counts.available / counts.total * 100) : 0
  return <Link className={`card room-card ${full ? 'room-card-full' : ''}`} to={`/student/report/seat/${room.id}`}>
    <div className="room-heading">
      <span className="icon-tile mint"><BookOpen size={19} strokeWidth={1.8} /></span>
      <div><strong>{room.name}</strong><small>학술정보원 {room.floor}</small></div>
      <ArrowUpRight className="room-arrow" size={17} />
    </div>
    <div className="room-value"><span><b>{counts.available}</b> <small>/ {counts.total}석</small></span><span className="room-available">이용 가능</span></div>
    <div className="progress-bar" role="progressbar" aria-valuenow={rate} aria-label={`${room.name} 이용 가능 좌석 비율`}><span style={{ width: `${rate}%` }} /></div>
    {full && <div className="room-extra"><span>사용 중 <b>{counts.occupied}</b></span><span>확인 중 <b>{counts.checking}</b></span></div>}
  </Link>
}
