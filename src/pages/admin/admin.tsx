import { Armchair, ArrowRight, BarChart3, BookOpen, CheckCircle2, Clock3, GitMerge, Inbox, Lightbulb, Percent, UsersRound, Wrench } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AnalyticsCharts } from '@/components/charts/analytics-charts'
import { CategoryTabs, Empty, LocationLine, PageTitle, SectionTitle, StatusBadge } from '@/components/common/shared'
import { Kpi } from '@/components/common/kpi'
import { Button } from '@/components/ui/button'
import { departments } from '@/data/campus'
import { terminalStatuses } from '@/data/options'
import { useAnalytics } from '@/features/analytics/use-analytics'
import { AssignmentControl } from '@/features/case-management/case-detail'
import { CaseCard } from '@/features/case-management/case-list'
import { useCampus } from '@/stores/campus'
import type { Analytics, Category } from '@/types/domain'
import { locationLabel } from '@/utils/format'

function AnalyticsKpis({ data }: { data: Analytics }) {
  return <div className="kpi-grid">
    <Kpi label="전체 신고" value={data.total} unit="건" icon={Inbox} />
    <Kpi label="자리 신고" value={data.seat} unit="건" icon={BookOpen} />
    <Kpi label="고장 신고" value={data.facility} unit="건" icon={Wrench} />
    <Kpi label="AI 중복 통합" value={data.merged} unit="건" icon={GitMerge} />
    <Kpi label="중복 신고 감소율" value={data.reduction} unit="%" icon={Percent} />
    <Kpi label="평균 처리 시간" value={data.averageMinutes} unit="분" icon={Clock3} />
    <Kpi label="처리 완료율" value={data.completion} unit="%" icon={CheckCircle2} />
    <Kpi label="확보된 좌석" value={data.releasedSeats} unit="석" icon={Armchair} />
    <Kpi label="수리 완료 시설 신고" value={data.repaired} unit="건" icon={Wrench} />
  </div>
}

export function AdminHome() {
  const { data, error } = useAnalytics()
  const cases = useCampus((state) => state.cases)
  const unassigned = cases.filter((item) => !item.assignment && !terminalStatuses.includes(item.status))
  return <>
    <PageTitle title="운영 대시보드" description="전체 신고 흐름과 운영 현황을 확인하세요."
      action={<Button asChild variant="outline"><Link to="/admin/analytics"><BarChart3 size={17} />운영 분석</Link></Button>} />
    {data ? <AnalyticsKpis data={data} /> : <Empty title={error || '운영 현황을 집계하고 있습니다.'} />}
    <section className="home-section"><SectionTitle title={`담당자 배정 대기 · ${unassigned.length}건`} action="담당자 배정" href="/admin/assignments" />
      {unassigned.length ? <div className="case-grid">{unassigned.slice(0, 4).map((item) => <CaseCard key={item.id} item={item} role="admin" />)}</div> :
        <Empty title="배정을 기다리는 업무가 없습니다." />}</section>
  </>
}

export function AdminAssignments() {
  const cases = useCampus((state) => state.cases)
  const [category, setCategory] = useState<Category | 'all'>('all')
  const [unassignedOnly, setUnassignedOnly] = useState(true)
  const list = cases.filter((item) => !terminalStatuses.includes(item.status) && (category === 'all' || item.category === category) &&
    (!unassignedOnly || !item.assignment)).sort((a, b) => Number(!!a.assignment) - Number(!!b.assignment) || b.createdAt.localeCompare(a.createdAt))
  return <>
    <PageTitle title="담당자 배정" description="추천 부서를 확인하고 담당자를 배정하거나 변경하세요." />
    <CategoryTabs value={category} onChange={setCategory} />
    <label className="option-row inline-option"><input type="checkbox" checked={unassignedOnly} onChange={(event) => setUnassignedOnly(event.target.checked)} />미배정 업무만 보기</label>
    <div className="case-grid">{list.map((item) => <section className="card panel stack" key={item.id}>
      <div className="section-heading"><h2>{item.analysis.reportType}</h2><StatusBadge status={item.status} /></div>
      <LocationLine>{locationLabel(item.location)}</LocationLine>
      <div className="notice"><UsersRound size={18} />추천 부서 · {departments[item.analysis.department]}</div>
      <AssignmentControl key={`${item.id}-${item.assignment?.staffId}`} item={item} />
      <Link className="text-link" to={`/admin/cases/${item.id}`}>업무 상세 보기<ArrowRight size={16} /></Link>
    </section>)}</div>
    {!list.length && <Empty title="조건에 맞는 배정 업무가 없습니다." />}
  </>
}

export function AdminAnalytics() {
  const { data, error } = useAnalytics()
  return <>
    <PageTitle title="운영 분석" description="신고 추이와 반복적으로 발생하는 시설 문제를 살펴보세요." />
    {data ? <div className="stack">
      <AnalyticsKpis data={data} />
      <section className="card panel stack"><h2 className="inline-heading"><Lightbulb size={21} />운영 개선 인사이트</h2>
        <ul className="insights">{data.insights.map((insight) => <li key={insight}>{insight}</li>)}</ul></section>
      <AnalyticsCharts data={data} />
    </div> : <Empty title={error || '운영 데이터를 집계하고 있습니다.'} />}
  </>
}
