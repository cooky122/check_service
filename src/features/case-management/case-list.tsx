import { ChevronRight, Filter, Layers3, Siren } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, CategoryIcon, CategoryTabs, DateLine, Empty, LocationLine, PageTitle, PriorityBadge, StatusBadge } from '@/components/common/shared'
import { PhotoThumbnail } from '@/components/photos/photos'
import { buildings, departments, staffUsers, users } from '@/data/campus'
import { categoryLabels, priorityLabels, statusLabels } from '@/data/options'
import { calculatePriority, caseSummary } from '@/services/ai/analysis'
import { useCampus, useSession } from '@/stores/campus'
import type { Case, Category } from '@/types/domain'
import { buildingName, dateTime, locationLabel } from '@/utils/format'

export function CaseCard({ item, role }: { item: Case; role: 'staff' | 'admin' }) {
  const { reports, seats } = useCampus()
  const priority = calculatePriority(item, reports, seats)
  const originals = reports.filter((report) => report.caseId === item.id)
  const photo = originals.flatMap((report) => report.attachmentIds)[0]
  const staff = users.find((user) => user.id === item.assignment?.staffId)
  return <Link to={`/${role}/cases/${item.id}`} className="card list-card case-card">
    <div className="list-title">
      <CategoryIcon category={item.category} />
      <div><small>{categoryLabels[item.category]}</small><h2>{item.analysis.reportType}</h2></div>
      <StatusBadge status={item.status} /><ChevronRight size={17} />
    </div>
    <div className="case-card-body"><div className="stack-small">
      <LocationLine>{locationLabel(item.location)}</LocationLine>
      <p className="muted">{caseSummary(item)}</p>
      <div className="meta-wrap"><DateLine>{dateTime(item.createdAt)}</DateLine><span className="meta-line"><Layers3 size={15} />신고 {item.reportIds.length}건</span>
        {role === 'admin' && <span className="meta-line">{staff?.name ?? '미배정'}</span>}</div>
    </div>{photo && <PhotoThumbnail id={photo} />}</div>
    <div className="case-card-footer"><PriorityBadge level={priority.level} score={priority.score} />
      {item.analysis.immediate && <Badge tone="red"><Siren size={13} />즉시 확인</Badge>}
      {originals.some((report) => report.source === 'local') && <Badge tone="green">새 신고 포함</Badge>}
    </div>
  </Link>
}

export function CaseList({ role }: { role: 'staff' | 'admin' }) {
  const { cases, reports, seats } = useCampus()
  const staffId = useSession((state) => state.staffId)
  const staff = staffUsers.find((entry) => entry.id === staffId)
  const [category, setCategory] = useState<Category | 'all'>('all')
  const [filters, setFilters] = useState({ status: '', priority: '', building: '', type: '', assignee: '' })
  const visible = cases.filter((entry) => role === 'admin' || entry.assignment?.staffId === staffId)
  const buildingIds = [...new Set([...buildings.map((building) => building.id), ...visible.map((item) => item.location.buildingId)])]
  const types = [...new Set(visible.filter((entry) => category === 'all' || entry.category === category).map((entry) => entry.analysis.reportType))].sort()
  const results = visible.map((item) => ({ item, priority: calculatePriority(item, reports, seats) })).filter(({ item, priority }) =>
    (category === 'all' || item.category === category) && (!filters.status || item.status === filters.status) &&
    (!filters.priority || priority.level === filters.priority) && (!filters.building || item.location.buildingId === filters.building) &&
    (!filters.type || item.analysis.reportType === filters.type) &&
    (!filters.assignee || (item.assignment?.staffId ?? 'unassigned') === filters.assignee)
  ).sort((a, b) => Number(b.item.analysis.immediate) - Number(a.item.analysis.immediate) || b.priority.score - a.priority.score ||
    b.item.createdAt.localeCompare(a.item.createdAt))
  const filterFields = [
    { key: 'status', label: '처리 상태', options: Object.entries(statusLabels) },
    { key: 'priority', label: '우선순위', options: Object.entries(priorityLabels) },
    { key: 'building', label: '신고 장소', options: buildingIds.map((id) => [id, buildingName(id)]) },
    { key: 'type', label: '신고 유형', options: types.map((type) => [type, type]) },
    { key: 'assignee', label: '담당자', options: [['unassigned', '미배정'], ...staffUsers.map((entry) => [entry.id, entry.name])] },
  ] as const
  return <>
    <PageTitle title="신고 관리" description={role === 'admin' ? '교내의 모든 신고와 통합 처리 업무를 확인하세요.' :
      `${staff?.department ? departments[staff.department] : '담당자'} 계정에 배정된 업무를 확인하세요.`} />
    <CategoryTabs value={category} onChange={(value) => { setCategory(value); setFilters({ ...filters, type: '' }) }} />
    <section className="card panel filter-panel" aria-label="신고 필터">
      <h2 className="inline-heading"><Filter size={18} />필터</h2>
      <div className="filter-grid">{filterFields.map(({ key, label, options }) => <label className="field" key={key}>{label}
        <select value={filters[key]} onChange={(event) => setFilters({ ...filters, [key]: event.target.value })}>
          <option value="">전체</option>{options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select></label>)}</div>
    </section>
    <div className="results-count">처리 업무 <strong>{results.length}건</strong></div>
    {results.length ? <div className="case-grid">{results.map(({ item }) => <CaseCard key={item.id} item={item} role={role} />)}</div> :
      <Empty title="조건에 맞는 신고가 없습니다." description="다른 카테고리나 필터로 확인해 주세요." />}
  </>
}
