import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { Empty } from '@/components/common/shared'
import { Profile } from '@/components/common/profile'
import { StudentLayout } from '@/layouts/StudentLayout'
import { StaffLayout } from '@/layouts/StaffLayout'
import { AdminLayout } from '@/layouts/AdminLayout'
import { StudentHome } from '@/pages/student/home'
import { History, HistoryDetail, ReportSelection, ReportSuccess } from '@/pages/student/reports'
import { RoomPage, RoomSelection } from '@/features/seat-report/seat-report'
import { FacilityForm } from '@/features/facility-report/facility-report'
import { CaseList } from '@/features/case-management/case-list'
import { CaseDetail } from '@/features/case-management/case-detail'
import { StaffHome } from '@/pages/staff/home'
import { StaffSeats } from '@/pages/staff/seats'

const AdminHome = lazy(() => import('@/pages/admin/admin').then((module) => ({ default: module.AdminHome })))
const AdminAssignments = lazy(() => import('@/pages/admin/admin').then((module) => ({ default: module.AdminAssignments })))
const AdminAnalytics = lazy(() => import('@/pages/admin/admin').then((module) => ({ default: module.AdminAnalytics })))

export default function App() {
  return <BrowserRouter>
    <Suspense fallback={<div className="route-loading" role="status">화면을 불러오는 중입니다.</div>}>
      <Routes>
        <Route element={<StudentLayout />}>
          <Route path="/" element={<StudentHome />} />
          <Route path="/student/home" element={<StudentHome />} />
          <Route path="/student/report" element={<ReportSelection />} />
          <Route path="/student/report/seat" element={<RoomSelection />} />
          <Route path="/student/report/seat/:roomId" element={<RoomPage />} />
          <Route path="/student/report/facility" element={<FacilityForm />} />
          <Route path="/student/report/success" element={<ReportSuccess />} />
          <Route path="/student/history" element={<History />} />
          <Route path="/student/history/:id" element={<HistoryDetail />} />
          <Route path="/student/profile" element={<Profile role="student" />} />
          <Route path="*" element={<Empty title="페이지를 찾을 수 없습니다." description="메뉴에서 원하는 화면으로 이동해 주세요." />} />
        </Route>
        <Route element={<StaffLayout />}>
          <Route path="/staff/home" element={<StaffHome />} />
          <Route path="/staff/cases" element={<CaseList role="staff" />} />
          <Route path="/staff/cases/:id" element={<CaseDetail role="staff" />} />
          <Route path="/staff/seats" element={<StaffSeats />} />
          <Route path="/staff/profile" element={<Profile role="staff" />} />
        </Route>
        <Route element={<AdminLayout />}>
          <Route path="/admin/home" element={<AdminHome />} />
          <Route path="/admin/cases" element={<CaseList role="admin" />} />
          <Route path="/admin/cases/:id" element={<CaseDetail role="admin" />} />
          <Route path="/admin/assignments" element={<AdminAssignments />} />
          <Route path="/admin/analytics" element={<AdminAnalytics />} />
          <Route path="/admin/profile" element={<Profile role="admin" />} />
        </Route>
      </Routes>
    </Suspense>
  </BrowserRouter>
}
