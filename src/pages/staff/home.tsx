import { CheckCircle2, ClipboardList, Clock3, Inbox, Layers3, Search } from 'lucide-react'
import { Empty, PageTitle, SectionTitle } from '@/components/common/shared'
import { Kpi } from '@/components/common/kpi'
import { departments, staffUsers } from '@/data/campus'
import { terminalStatuses } from '@/data/options'
import { CaseCard } from '@/features/case-management/case-list'
import { calculatePriority } from '@/services/ai/analysis'
import { useCampus, useSession } from '@/stores/campus'
import { sameDay } from '@/utils/format'

export function StaffHome() {
  const staffId = useSession((state) => state.staffId)
  const { cases, reports, seats } = useCampus()
  const staff = staffUsers.find((entry) => entry.id === staffId)
  const assigned = cases.filter((item) => item.assignment?.staffId === staffId)
  const visible = reports.filter((report) => assigned.some((item) => item.id === report.caseId))
  const today = new Date()
  const open = assigned.filter((item) => !terminalStatuses.includes(item.status))
  const priorities = open.map((item) => ({ item, score: calculatePriority(item, reports, seats).score })).sort((a, b) =>
    Number(b.item.analysis.immediate) - Number(a.item.analysis.immediate) || b.score - a.score || a.item.createdAt.localeCompare(b.item.createdAt))
  return <>
    <PageTitle title={`${staff?.name} 담당자님, 안녕하세요!`} description={`${staff?.department ? departments[staff.department] : '담당 부서'}에 배정된 신고를 확인하세요.`} />
    <div className="kpi-grid">
      <Kpi label="오늘 접수" value={visible.filter((report) => sameDay(new Date(report.createdAt), today)).length} unit="건" icon={Inbox} />
      <Kpi label="미처리 업무" value={open.filter((item) => ['assigned', 'received', 'analyzed', 'follow_up'].includes(item.status)).length} unit="건" icon={Clock3} />
      <Kpi label="현장 확인 중" value={open.filter((item) => item.status === 'checking').length} unit="건" icon={Search} />
      <Kpi label="처리 완료" value={assigned.filter((item) => item.status === 'completed').length} unit="건" icon={CheckCircle2} />
      <Kpi label="AI 중복 통합" value={visible.length - assigned.length} unit="건" icon={Layers3} />
    </div>
    <section className="home-section">
      <SectionTitle title="우선 확인할 신고" action="신고 관리" href="/staff/cases" />
      {priorities.length ? <div className="case-grid">{priorities.slice(0, 4).map(({ item }) => <CaseCard key={item.id} item={item} role="staff" />)}</div> :
        <Empty title="확인할 신고가 없습니다." description="새 업무가 배정되면 신고 관리에 표시됩니다." />}
    </section>
    <section className="home-section">
      <div className="notice"><ClipboardList size={18} />현장 확인을 시작한 뒤 조치 결과를 등록하면 학생 신고 내역에 반영됩니다.</div>
    </section>
  </>
}
