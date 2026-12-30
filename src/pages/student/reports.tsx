import { ArrowRight, CheckCircle2, ChevronRight, ClipboardList, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Badge, CategoryIcon, CategoryTabs, DateLine, Empty, LocationLine, PageTitle, ReportCategoryCard, SourceBadge, StatusBadge, reportTitle } from '@/components/common/shared'
import { AttachmentGallery } from '@/components/photos/photos'
import { Timeline, studentTimeline } from '@/components/reports/timeline'
import { Button } from '@/components/ui/button'
import { categoryLabels } from '@/data/options'
import { useCampus, useSession } from '@/stores/campus'
import type { Category } from '@/types/domain'
import { dateTime, locationLabel } from '@/utils/format'

export function ReportSelection() {
  return <div className="page-medium">
    <PageTitle title="신고하기" description="교내에서 발견한 문제의 유형을 선택해 주세요." />
    <div className="report-grid"><ReportCategoryCard category="SEAT_REPORT" /><ReportCategoryCard category="FACILITY_REPORT" /></div>
  </div>
}

export function ReportSuccess() {
  const [params] = useSearchParams()
  const id = params.get('id')
  const merged = params.get('merged') === '1'
  const studentId = useSession((state) => state.studentId)
  const { reports, cases } = useCampus()
  const report = reports.find((entry) => entry.id === id && entry.userId === studentId)
  const task = cases.find((entry) => entry.id === report?.caseId)
  return <div className="page-narrow">
    <div className="card success-card">
      <span className="success-icon"><CheckCircle2 size={36} /></span>
      <h1>신고가 접수되었습니다</h1>
      <p>{merged && report ? '유사한 신고를 확인해 기존 처리 업무에 연결했습니다.' : '신고 내역에서 담당자 확인과 조치 결과를 볼 수 있어요.'}</p>
      {report && task && <div className="form-summary"><CategoryIcon category={report.category} /><div>
        <strong>{reportTitle(report)}</strong><span>{locationLabel(report.location)}</span></div><StatusBadge status={task.status} /></div>}
      <div className="form-actions">
        <Button asChild variant="outline"><Link to="/student/home">홈으로</Link></Button>
        <Button asChild className="grow"><Link to={report ? `/student/history/${report.id}` : '/student/history'}>신고 내역 보기<ArrowRight size={17} /></Link></Button>
      </div>
    </div>
  </div>
}

export function History() {
  const studentId = useSession((state) => state.studentId)
  const { reports, cases } = useCampus()
  const [category, setCategory] = useState<Category | 'all'>('all')
  const mine = reports.filter((report) => report.userId === studentId && (category === 'all' || report.category === category))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  return <>
    <PageTitle title="신고 내역" description="내가 접수한 신고의 진행 상황과 처리 결과를 확인하세요."
      action={<Button asChild><Link to="/student/report"><ClipboardList size={17} />신고하기</Link></Button>} />
    <CategoryTabs value={category} onChange={setCategory} />
    <div className="card-list">{mine.map((report) => {
      const item = cases.find((entry) => entry.id === report.caseId)
      if (!item) return null
      return <Link key={report.id} className="card list-card" to={`/student/history/${report.id}`}>
        <div className="list-title"><CategoryIcon category={report.category} /><div><small>{categoryLabels[report.category]}</small><h2>{reportTitle(report)}</h2></div>
          <StatusBadge status={item.status} /><ChevronRight size={17} /></div>
        <div className="meta-wrap"><LocationLine>{locationLabel(report.location)}</LocationLine><DateLine>{dateTime(report.createdAt)}</DateLine><SourceBadge source={report.source} /></div>
        <p className="muted">시연용 AI 분류 · {item.analysis.reportType}</p>
        {item.result && <div className="notice"><CheckCircle2 size={16} />{item.result.outcome}</div>}
      </Link>
    })}</div>
    {!mine.length && <Empty title="해당하는 신고가 없습니다." description="다른 카테고리를 선택하거나 새 신고를 접수할 수 있어요." />}
  </>
}

export function HistoryDetail() {
  const { id } = useParams()
  const studentId = useSession((state) => state.studentId)
  const { reports, cases } = useCampus()
  const report = reports.find((entry) => entry.id === id && entry.userId === studentId)
  const item = cases.find((entry) => entry.id === report?.caseId)
  if (!report || !item) return <><PageTitle title="신고 상세" back="/student/history" /><Empty title="신고를 찾을 수 없습니다." /></>
  return <div className="page-narrow">
    <PageTitle title={reportTitle(report)} description={categoryLabels[report.category]} back="/student/history" action={<StatusBadge status={item.status} />} />
    <section className="card panel stack">
      <h2>신고 내용</h2>
      <div className="meta-wrap"><LocationLine>{locationLabel(report.location)}</LocationLine><DateLine>{dateTime(report.createdAt)}</DateLine><SourceBadge source={report.source} /></div>
      {report.category === 'SEAT_REPORT' && report.details.observedAbsence && <p>관찰한 자리 비움 시간 · {report.details.observedAbsence}</p>}
      {report.description && <p className="preserve">{report.description}</p>}
      {report.attachmentIds.length > 0 && <AttachmentGallery ids={report.attachmentIds} />}
      <div className="notice"><Sparkles size={18} /><div><strong>시연용 AI 분류 · {item.analysis.reportType}</strong>
        {item.analysis.image && report.attachmentIds.length > 0 && <p>{item.analysis.image.summary}</p>}
        </div></div>
    </section>
    {item.result && <section className="card panel stack">
      <div className="section-heading"><h2>처리 결과</h2><Badge tone="green">{item.result.outcome}</Badge></div>
      {item.result.note && <p className="preserve">{item.result.note}</p>}
      {item.result.storageLocation && <p>물품 보관 장소 · {item.result.storageLocation}</p>}
      {item.result.attachmentIds.length > 0 && <AttachmentGallery ids={item.result.attachmentIds} />}
    </section>}
    <section className="card panel stack"><h2>처리 타임라인</h2><Timeline logs={studentTimeline(item, report)} /></section>
  </div>
}
