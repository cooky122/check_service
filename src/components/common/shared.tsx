import { ArrowLeft, ArrowRight, ArrowUpDown, BookOpen, CalendarDays, ChevronRight, CircleHelp, ClipboardList, Clock3, DoorOpen, Droplets, Fan, Lamp, MapPin, Monitor, Plug, Wifi, Wrench, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { categoryLabels, facilityTypes, priorityLabels, statusLabels } from '@/data/options'
import type { CaseStatus, Category, Priority, Report } from '@/types/domain'

export const categoryIcons: Record<Category, LucideIcon> = { SEAT_REPORT: BookOpen, FACILITY_REPORT: Wrench }
export const facilityIcons: Record<string, LucideIcon> = {
  lighting: Lamp, outlet: Plug, climate: Fan, plumbing: Droplets, furniture: ClipboardList,
  door: DoorOpen, elevator: ArrowUpDown, equipment: Monitor, network: Wifi, other: Wrench,
}
export const categoryTheme = (category: Category) => category === 'SEAT_REPORT' ? 'mint' : 'amber'
export const reportTitle = (report: Report) => report.category === 'SEAT_REPORT' ? report.reportType :
  facilityTypes.find((option) => option.id === report.reportType)?.label ?? report.reportType

export function CategoryIcon({ category, size = 20 }: { category: Category; size?: number }) {
  const Icon = categoryIcons[category]
  return <span className={`icon-tile ${categoryTheme(category)}`}><Icon size={size} strokeWidth={1.75} /></span>
}

export function Badge({ children, tone = 'neutral', dot = false }: { children: ReactNode; tone?: string; dot?: boolean }) {
  return <span className={`badge tone-${tone}`}>{dot && <i aria-hidden="true" />}{children}</span>
}
export function StatusBadge({ status }: { status: CaseStatus }) {
  const tone = ['completed', 'no_action'].includes(status) ? 'green' : ['checking', 'assigned'].includes(status) ? 'blue' :
    ['in_progress', 'follow_up', 'transferred'].includes(status) ? 'orange' : 'neutral'
  return <Badge tone={tone} dot>{statusLabels[status]}</Badge>
}
export function PriorityBadge({ level, score }: { level: Priority; score?: number }) {
  return <Badge tone={level === 'high' ? 'red' : level === 'medium' ? 'orange' : 'neutral'} dot>
    {priorityLabels[level]}{score !== undefined && ` · ${score}점`}
  </Badge>
}
export function SourceBadge({ source }: { source: Report['source'] }) {
  return <Badge tone={source === 'local' ? 'green' : 'neutral'}>{source === 'local' ? '새 신고' : '시연 데이터'}</Badge>
}

export function PageTitle({ title, description, back, action }: { title: string; description?: string; back?: string; action?: ReactNode }) {
  return <div className="page-title">
    <div>
      {back && <Link className="back-link" to={back}><ArrowLeft size={17} />뒤로 가기</Link>}
      <h1>{title}</h1>
      {description && <p>{description}</p>}
    </div>
    {action}
  </div>
}
export function SectionTitle({ title, action, href }: { title: string; action?: string; href?: string }) {
  return <div className="section-heading"><h2>{title}</h2>{href && action && <Link to={href}>{action}<ChevronRight size={16} /></Link>}</div>
}
export function Empty({ title, description }: { title: string; description?: string }) {
  return <div className="empty card"><CircleHelp size={24} /><strong>{title}</strong>{description && <p>{description}</p>}</div>
}
export function CategoryTabs({ value, onChange }: { value: Category | 'all'; onChange: (value: Category | 'all') => void }) {
  const items = [['all', '전체'], ...Object.entries(categoryLabels)] as [Category | 'all', string][]
  return <div className="tabs" aria-label="신고 카테고리">
    {items.map(([id, label]) => <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)}>{label}</button>)}
  </div>
}
export function LocationLine({ children }: { children: ReactNode }) {
  return <span className="meta-line"><MapPin size={15} />{children}</span>
}
export function DateLine({ children }: { children: ReactNode }) {
  return <span className="meta-line"><Clock3 size={15} />{children}</span>
}
export function ReportCategoryCard({ category, compact = false }: { category: Category; compact?: boolean }) {
  const isSeat = category === 'SEAT_REPORT'
  const label = categoryLabels[category]
  return <Link className={`card report-category ${compact ? 'compact' : ''}`} to={`/student/report/${isSeat ? 'seat' : 'facility'}`}>
    <CategoryIcon category={category} size={compact ? 22 : 25} />
    <span className="category-copy"><strong>{label}</strong><small>{isSeat ? '장시간 자리 비움, 짐을 이용한 자리 점유' : '강의실, 화장실 등 교내 시설의 고장·파손'}</small></span>
    <span className="category-arrow"><ArrowRight size={19} /></span>
  </Link>
}
export function DateChip({ children }: { children: ReactNode }) {
  return <span className="date-chip"><CalendarDays size={16} />{children}</span>
}
