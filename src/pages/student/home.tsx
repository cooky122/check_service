import { ArrowRight, ArrowUpRight, BookOpen, ChevronRight, DoorOpen, Layers3 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { rooms, users } from '@/data/campus'
import { terminalStatuses } from '@/data/options'
import { useCampus, useSession } from '@/stores/campus'
import { displayDate, locationLabel, seatCounts } from '@/utils/format'
import { CategoryIcon, DateChip, ReportCategoryCard, SectionTitle, StatusBadge, reportTitle } from '@/components/common/shared'
import { Button } from '@/components/ui/button'
import type { Seat } from '@/types/domain'
import { RoomCard } from '@/components/seats/room-card'

// function PreviewMap({ seats }: { seats: Seat[] }) {
//   const sample = seats.filter((seat) => seat.roomId === 'room-2').slice(0, 40)
//   return <div className="hero-illustration" aria-hidden="true">
//     <div className="hero-map">
//       <div className="hero-map-top"><span><Layers3 size={14} /> 제2열람실</span><span className="map-live"><i /> 좌석 배치도</span></div>
//       <div className="hero-map-grid">
//         {sample.map((seat) => <span key={seat.id} className={`preview-seat preview-${seat.status}`} />)}
//       </div>
//       <div className="hero-map-bottom"><span><i /> 이용 가능</span><span><i /> 사용 중</span><DoorOpen size={15} /></div>
//     </div>
//     <div className="hero-contour contour-one" /><div className="hero-contour contour-two" />
//   </div>
// }

export function StudentHome() {
  const { seats, reports, cases } = useCampus()
  const studentId = useSession((state) => state.studentId)
  const user = users.find((entry) => entry.id === studentId)
  const counts = seatCounts(seats)
  const mine = reports.filter((report) => report.userId === studentId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .flatMap((report) => {
      const item = cases.find((task) => task.id === report.caseId)
      return item ? [{ report, item }] : []
    })
  const recent = [
    mine.find(({ item }) => !terminalStatuses.includes(item.status)),
    mine.filter(({ item }) => terminalStatuses.includes(item.status))
      .sort((a, b) => (b.item.result?.date ?? b.report.createdAt).localeCompare(a.item.result?.date ?? a.report.createdAt))[0],
  ].filter((entry) => entry !== undefined)

  return <div className="student-home">
    <div className="home-intro">
      <div><h1>안녕하세요, {user?.name}님!</h1><p>학술정보원 좌석과 교내 시설 신고를 한곳에서 확인하세요.</p></div>
      <DateChip>{displayDate(new Date())}</DateChip>
    </div>
    {/* <section className="seat-hero" aria-label="학술정보원 실시간 좌석 현황">
      <div className="hero-copy">
        <div className="hero-eyebrow"><BookOpen size={17} /> 학술정보원 좌석 현황</div>
        <p className="hero-total"><strong>{counts.available}<small>석</small></strong><span>이용 가능</span></p>
        <p className="hero-note">전체 {counts.total}석 · 실시간 현황</p>
        <Button asChild variant="soft"><Link to="/student/report/seat">좌석 배치도 보기 <ArrowRight size={17} /></Link></Button>
      </div>
      <PreviewMap seats={seats} />
    </section>
    <section className="home-section">
      <SectionTitle title="열람실별 좌석 현황" action="전체 보기" href="/student/report/seat" />
      <div className="room-grid">{rooms.map((room) => <RoomCard key={room.id} room={room} seats={seats.filter((seat) => seat.roomId === room.id)} />)}</div>
    </section>*/}
    <div className="home-lower">
      <section className="home-section">
        <SectionTitle title="빠른 신고" />
        <div className="quick-list"><ReportCategoryCard compact category="SEAT_REPORT" /><ReportCategoryCard compact category="FACILITY_REPORT" /></div>
      </section>
      <section className="home-section">
        <SectionTitle title="최근 신고 내역" action="전체 내역" href="/student/history" />
        <div className="card recent-list">
          {recent.length ? recent.map(({ report, item }) => <Link key={report.id} to={`/student/history/${report.id}`} className="recent-row">
            <CategoryIcon category={report.category} size={17} />
            <span className="recent-copy"><strong>{reportTitle(report)}</strong><small>{locationLabel(report.location)}</small></span>
            <StatusBadge status={item.status} /><ChevronRight className="recent-arrow" size={15} />
          </Link>) : <Link to="/student/report" className="recent-row">첫 신고 등록하기 <ArrowUpRight size={17} /></Link>}
        </div>
      </section>
    </div>
  </div>
}
