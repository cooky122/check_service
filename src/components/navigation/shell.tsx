import { ArrowLeftRight, ArrowUpRight, Armchair, BarChart3, ChevronDown, ChevronRight, ClipboardList,
  House, LayoutDashboard, PlusSquare, ShieldCheck, UserRound, UsersRound, Wrench, type LucideIcon } from 'lucide-react'
import { Fragment, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import sejongEmblem from '@/assets/sejong-university-emblem.png'
import { departments, roleLabels, staffUsers, users } from '@/data/campus'
import { useSession } from '@/stores/campus'
import type { Role } from '@/types/domain'
import { Modal } from '@/components/ui/dialog'
import { apiConfig } from '@/services/api/contracts'
import { ServerOutlet } from './server-outlet'

interface NavItem { path: string; label: string; icon: LucideIcon }
const routes: Record<Role, NavItem[]> = {
  student: [
    { path: 'home', label: '홈', icon: House },
    { path: 'report', label: '신고', icon: PlusSquare },
    { path: 'history', label: '신고 내역', icon: ClipboardList },
    { path: 'profile', label: '마이페이지', icon: UserRound },
  ],
  staff: [
    { path: 'home', label: '대시보드', icon: LayoutDashboard },
    { path: 'cases', label: '신고 관리', icon: ClipboardList },
    { path: 'seats', label: '좌석 관리', icon: Armchair },
    { path: 'profile', label: '마이페이지', icon: UserRound },
  ],
  admin: [
    { path: 'home', label: '대시보드', icon: LayoutDashboard },
    { path: 'cases', label: '신고 관리', icon: ClipboardList },
    { path: 'assignments', label: '담당자 배정', icon: UsersRound },
    { path: 'analytics', label: '운영 분석', icon: BarChart3 },
    { path: 'profile', label: '마이페이지', icon: UserRound },
  ],
}

export function Brand({ role }: { role: Role }) {
  return <Link to={`/${role}/home`} className="brand" aria-label="세종신문고 홈">
    <img className="brand-mark" src={sejongEmblem} alt="" />
    <span><strong>세종신문고</strong><small>교내 통합 신고</small></span>
  </Link>
}

export function Shell({ role }: { role: Role }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [showRoles, setShowRoles] = useState(false)
  const { studentId, staffId, setRole, setAccount } = useSession()
  const current = users.find((user) => user.id === (role === 'student' ? studentId : role === 'staff' ? staffId : 'admin-1'))
  const [, , path] = location.pathname.split('/')
  const active = routes[role].find((item) => item.path === path) ?? routes[role][0]

  useEffect(() => { setRole(role) }, [role, setRole])
  useEffect(() => { window.scrollTo(0, 0) }, [location.pathname])

  function closeRoles() {
    setShowRoles(false)
    if (params.has('roles')) {
      const next = new URLSearchParams(params)
      next.delete('roles')
      setParams(next, { replace: true })
    }
  }

  function selectRole(next: Role, accountId?: string) {
    if (accountId && next === 'staff') setAccount(next, accountId)
    setShowRoles(false)
    setRole(next)
    navigate(`/${next}/home`)
  }

  const navLinks = routes[role].map(({ path, label, icon: Icon }) => (
    <NavLink key={path} to={`/${role}/${path}`} end={path === 'home'}
      className={({ isActive }) => `nav-item ${isActive || (location.pathname === '/' && path === 'home') ? 'selected' : ''}`}>
      <Icon size={19} strokeWidth={1.85} /><span>{label}</span>
    </NavLink>
  ))

  return <div className="app-shell">
    <a className="skip-link" href="#main-content">본문으로 이동</a>
    <aside className="sidebar">
      <Brand role={role} />
      <div className="side-menu"><p>{roleLabels[role]} 메뉴</p><nav aria-label="주 메뉴">{navLinks}</nav></div>
      <div className="side-footer">
        <button type="button" className="switch-link" onClick={() => setShowRoles(true)}><ArrowLeftRight size={17} />역할 전환<ChevronRight size={15} /></button>
        <Link className="side-account" to={`/${role}/profile`}>
          <span className="avatar">{current?.name.slice(0, 1)}</span>
          <span><strong>{current?.name}</strong><small>{current?.department ? departments[current.department] : `${roleLabels[role]} 계정`}</small></span>
          <ArrowUpRight size={16} />
        </Link>
      </div>
    </aside>
    <div className="app-body">
      <header className="topbar">
        <div className="mobile-brand"><Brand role={role} /></div>
        <div className="breadcrumb"><Link to={`/${role}/home`}>캠퍼스</Link><ChevronRight size={14} /><span>{active.label}</span></div>
        <div className="header-actions">
          <span className="demo-chip"><i />{apiConfig.useMock ? '시연 모드' : '서버 시연'}</span>
          <button className="role-button" type="button" onClick={() => setShowRoles(true)}><UserRound size={16} />{roleLabels[role]} 화면<ChevronDown size={14} /></button>
        </div>
      </header>
      <main id="main-content" className="app-content">
        {apiConfig.useMock ? <Outlet /> : current && <ServerOutlet key={current.id} userId={current.id} />}
      </main>
    </div>
    <nav className="bottom-nav" aria-label="하단 메뉴">{navLinks.map((link) => <Fragment key={link.key}>{link}</Fragment>)}</nav>
    <Modal open={showRoles || params.get('roles') === '1'} onOpenChange={(open) => !open && closeRoles()}
      title="역할 선택" description="시연할 화면과 담당 부서를 선택하세요." sheet>
      <div className="role-list">
        <button type="button" onClick={() => selectRole('student')}><span className="icon-tile mint"><UserRound size={20} /></span>
          <span><strong>학생</strong><small>좌석 조회, 신고 접수 및 진행 확인</small></span><ChevronRight size={17} /></button>
        <div className="role-staff"><div><span className="icon-tile amber"><Wrench size={20} /></span>
          <span><strong>담당자</strong><small>배정된 신고 확인 및 처리</small></span></div>
          <div className="staff-role-options">{staffUsers.map((user) => <button type="button" key={user.id} onClick={() => selectRole('staff', user.id)}>
            {user.department && departments[user.department]}<ChevronRight size={13} />
          </button>)}</div>
        </div>
        <button type="button" onClick={() => selectRole('admin')}><span className="icon-tile blue"><ShieldCheck size={20} /></span>
          <span><strong>관리자</strong><small>신고 배정 및 운영 통계 확인</small></span><ChevronRight size={17} /></button>
      </div>
    </Modal>
  </div>
}
