import { Check, Circle } from 'lucide-react'
import type { Case, CaseLog, Report } from '@/types/domain'
import { time } from '@/utils/format'

export function studentTimeline(item: Case, report: Report): CaseLog[] {
  const tail = item.logs.filter((log) => log.date >= report.createdAt && log.status !== 'received')
  const earlier = item.logs.filter((log) => log.date < report.createdAt)
  const previousProgress = earlier.at(-1)
  return [
    { id: report.id, date: report.createdAt, status: 'received', title: '신고 접수' },
    ...(previousProgress ? [{
      id: `${report.id}-previous`, date: report.createdAt, status: previousProgress.status,
      title: report.source === 'demo' ? '기존 업무에 신고 연결' : '기존 처리 업무의 진행 상황 연결',
    }] : []),
    ...tail.map(({ note: _note, ...entry }) => entry),
  ]
}

export function Timeline({ logs }: { logs: CaseLog[] }) {
  return <ol className="timeline">
    {logs.map((entry, index) => <li key={entry.id}>
      <span className={`timeline-point ${index === logs.length - 1 ? 'current' : ''}`}>{index === logs.length - 1 ? <Circle size={10} fill="currentColor" /> : <Check size={13} />}</span>
      <div><strong>{entry.title}</strong>{entry.note && <p>{entry.note}</p>}</div>
      <time dateTime={entry.date} title={new Date(entry.date).toLocaleString('ko-KR')}>{time(entry.date)}</time>
    </li>)}
  </ol>
}
