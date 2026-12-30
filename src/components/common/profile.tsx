import { ArrowLeftRight, RotateCcw, ShieldCheck, UserRound } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { departments, roleLabels, users } from '@/data/campus'
import { useSession } from '@/stores/campus'
import { api } from '@/services/api'
import { apiConfig } from '@/services/api/contracts'
import type { Role } from '@/types/domain'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/dialog'
import { PageTitle } from './shared'

export function Profile({ role }: { role: Role }) {
  const session = useSession()
  const accounts = users.filter((user) => user.role === role)
  const id = role === 'student' ? session.studentId : role === 'staff' ? session.staffId : 'admin-1'
  const account = accounts.find((user) => user.id === id)
  const [reset, setReset] = useState(false)
  const [busy, setBusy] = useState(false)
  async function resetData() {
    setBusy(true)
    try { await api.resetDemo(); setReset(false); toast.success('시연 데이터를 초기 상태로 복원했습니다.') }
    catch (error) { toast.error((error as Error).message) }
    finally { setBusy(false) }
  }
  return <div className="page-narrow">
    <PageTitle title="마이페이지" description="현재 역할과 시연 계정을 확인하세요." />
    <section className="card panel stack">
      <div className="profile-intro"><span className="icon-tile mint"><UserRound size={23} /></span><div><h2>{account?.name}</h2><p>{account?.department ? departments[account.department] : roleLabels[role]}</p></div></div>
      {role !== 'admin' && <label className="field">시연 계정
        <select value={id} onChange={(event) => session.setAccount(role, event.target.value)}>
          {accounts.map((user) => <option key={user.id} value={user.id}>{user.name}{user.department ? ` · ${departments[user.department]}` : ''}</option>)}
        </select>
      </label>}
      <Button asChild variant="outline"><Link to="/?roles=1"><ArrowLeftRight size={18} />역할 전환</Link></Button>
    </section>
    <section className="card panel stack">
      <h2 className="inline-heading"><ShieldCheck size={20} />{apiConfig.useMock ? '기기 내 저장' : '서버 저장'}</h2>
      <p className="muted">{apiConfig.useMock ? '작성한 신고와 처리 내역, 첨부 사진은 현재 브라우저에 저장됩니다.'
        : '신고, 처리 내역, 첨부 사진은 연결된 서버에 저장됩니다.'}</p>
      {role === 'admin' && <Button variant="danger" onClick={() => setReset(true)}><RotateCcw size={17} />시연 데이터 초기화</Button>}
    </section>
    <Modal open={reset} onOpenChange={(open) => !busy && setReset(open)} title="시연 데이터를 초기화할까요?"
      description={apiConfig.useMock ? '이 기기에서 등록한 신고, 첨부 사진, 처리 변경 사항이 삭제되고 초기 데이터가 복원됩니다.'
        : '서버에 저장된 모든 계정의 신고, 첨부 사진, 처리 변경 사항이 삭제되고 초기 데이터가 복원됩니다.'}>
      <div className="dialog-actions"><Button variant="outline" disabled={busy} onClick={() => setReset(false)}>취소</Button>
        <Button variant="danger" disabled={busy} onClick={resetData}>{busy ? '초기화 중…' : '초기화'}</Button></div>
    </Modal>
  </div>
}
