import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth/AuthContext';
import { ROLE_HOME } from './auth/permissions';
import { AppShell } from './components/layout/AppShell';
import { ProtectedRoute } from './components/layout/ProtectedRoute';
import { LoginPage } from './pages/LoginPage';
import { RolePasswordLoginPage } from './pages/RolePasswordLoginPage';
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { ClassAllotmentPage } from './pages/admin/ClassAllotmentPage';
import { SubjectAllotmentPage } from './pages/admin/SubjectAllotmentPage';
import { TeachingAssignmentsPage } from './pages/admin/TeachingAssignmentsPage';
import { TimetablePage } from './pages/admin/TimetablePage';
import { StudentCalendarPage } from './pages/student/StudentCalendarPage';
import { StudentDashboardPage } from './pages/student/StudentDashboardPage';
import { StudentHistoryPage } from './pages/student/StudentHistoryPage';
import { StudentProfilePage } from './pages/student/StudentProfilePage';
import { AcademicsPage } from './pages/super-admin/AcademicsPage';
import { AdminsPage } from './pages/super-admin/AdminsPage';
import { AttendancePage } from './pages/super-admin/AttendancePage';
import { AuditLogPage } from './pages/super-admin/AuditLogPage';
import { DepartmentsPage } from './pages/super-admin/DepartmentsPage';
import { ReportsPage } from './pages/super-admin/ReportsPage';
import { SettingsPage } from './pages/super-admin/SettingsPage';
import { StudentsPage } from './pages/super-admin/StudentsPage';
import { SuperAdminDashboard } from './pages/super-admin/SuperAdminDashboard';
import { TeachersPage } from './pages/super-admin/TeachersPage';
import { LowAttendancePage } from './pages/teacher/LowAttendancePage';
import { TakeAttendancePage } from './pages/teacher/TakeAttendancePage';
import { TeacherClassesPage } from './pages/teacher/TeacherClassesPage';
import { TeacherSessionsPage } from './pages/teacher/TeacherSessionsPage';
import { TeacherStudentsPage } from './pages/teacher/TeacherStudentsPage';

function RoleHomeRedirect() {
  const { user, authLoading } = useAuth();
  if (authLoading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={ROLE_HOME[user.role]} replace />;
}

function AdminScopedStudents() {
  const { user } = useAuth();
  return <StudentsPage scopedDepartmentId={user?.departmentId} />;
}

function AdminScopedTeachers() {
  const { user } = useAuth();
  return <TeachersPage scopedDepartmentId={user?.departmentId} />;
}

function AdminScopedAttendance() {
  const { user } = useAuth();
  return <AttendancePage scopedDepartmentId={user?.departmentId} />;
}

function AdminScopedReports() {
  const { user } = useAuth();
  return <ReportsPage scopedDepartmentId={user?.departmentId} />;
}

function AdminScopedSubjectAllotment() {
  const { user } = useAuth();
  return <SubjectAllotmentPage scopedDepartmentId={user?.departmentId} />;
}

function AdminScopedTimetable() {
  const { user } = useAuth();
  return <TimetablePage scopedDepartmentId={user?.departmentId} />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/login/student" element={<RolePasswordLoginPage role="student" />} />
      <Route path="/login/teacher" element={<RolePasswordLoginPage role="teacher" />} />
      <Route path="/login/admin" element={<RolePasswordLoginPage role="admin" />} />
      <Route path="/login/super-admin" element={<RolePasswordLoginPage role="super_admin" />} />

      <Route element={<AppShell />}>
        {/* Super Admin Routes */}
        <Route
          path="/super-admin"
          element={
            <ProtectedRoute allowedRoles={['super_admin']}>
              <SuperAdminDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/super-admin/departments"
          element={
            <ProtectedRoute allowedRoles={['super_admin']}>
              <DepartmentsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/super-admin/admins"
          element={
            <ProtectedRoute allowedRoles={['super_admin']}>
              <AdminsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/super-admin/teachers"
          element={
            <ProtectedRoute allowedRoles={['super_admin']}>
              <TeachersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/super-admin/students"
          element={
            <ProtectedRoute allowedRoles={['super_admin']}>
              <StudentsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/super-admin/academics"
          element={
            <ProtectedRoute allowedRoles={['super_admin']}>
              <AcademicsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/super-admin/subject-allotment"
          element={
            <ProtectedRoute allowedRoles={['super_admin']}>
              <SubjectAllotmentPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/super-admin/timetable"
          element={
            <ProtectedRoute allowedRoles={['super_admin']}>
              <TimetablePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/super-admin/attendance"
          element={
            <ProtectedRoute allowedRoles={['super_admin']}>
              <AttendancePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/super-admin/reports"
          element={
            <ProtectedRoute allowedRoles={['super_admin']}>
              <ReportsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/super-admin/audit-log"
          element={
            <ProtectedRoute allowedRoles={['super_admin']}>
              <AuditLogPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/super-admin/settings"
          element={
            <ProtectedRoute allowedRoles={['super_admin']}>
              <SettingsPage />
            </ProtectedRoute>
          }
        />

        {/* Department Admin Routes */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/students"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminScopedStudents />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/teachers"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminScopedTeachers />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/sections"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <ClassAllotmentPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/subject-allotment"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminScopedSubjectAllotment />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/assignments"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <TeachingAssignmentsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/timetable"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminScopedTimetable />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/attendance"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminScopedAttendance />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/reports"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminScopedReports />
            </ProtectedRoute>
          }
        />

        {/* Teacher Routes */}
        <Route
          path="/teacher"
          element={
            <ProtectedRoute allowedRoles={['teacher']}>
              <TeacherClassesPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/teacher/take-attendance"
          element={
            <ProtectedRoute allowedRoles={['teacher']}>
              <TakeAttendancePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/teacher/take-attendance/:assignmentId"
          element={
            <ProtectedRoute allowedRoles={['teacher']}>
              <TakeAttendancePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/teacher/sessions"
          element={
            <ProtectedRoute allowedRoles={['teacher']}>
              <TeacherSessionsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/teacher/students"
          element={
            <ProtectedRoute allowedRoles={['teacher']}>
              <TeacherStudentsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/teacher/low-attendance"
          element={
            <ProtectedRoute allowedRoles={['teacher']}>
              <LowAttendancePage />
            </ProtectedRoute>
          }
        />

        {/* Student Routes */}
        <Route
          path="/student"
          element={
            <ProtectedRoute allowedRoles={['student']}>
              <StudentDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/student/calendar"
          element={
            <ProtectedRoute allowedRoles={['student']}>
              <StudentCalendarPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/student/history"
          element={
            <ProtectedRoute allowedRoles={['student']}>
              <StudentHistoryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/student/profile"
          element={
            <ProtectedRoute allowedRoles={['student']}>
              <StudentProfilePage />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<RoleHomeRedirect />} />
      </Route>
    </Routes>
  );
}
