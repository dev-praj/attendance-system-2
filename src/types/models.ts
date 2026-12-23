export type Role = 'super_admin' | 'admin' | 'teacher' | 'student';

export interface Department {
  id: string;
  code: string;
  name: string;
}

export interface Section {
  id: string;
  departmentId: string;
  name: string;
  semester: number;
}

export interface Subject {
  id: string;
  departmentId: string;
  code: string;
  name: string;
  credits: number;
}

export interface User {
  id: string;
  role: Role;
  name: string;
  email: string;
  departmentId?: string;
  teacherId?: string;
  studentId?: string;
}

export interface Student {
  id: string;
  usn: string;
  name: string;
  email: string;
  departmentId: string;
  sectionId: string | null;
  semester: number;
  faceRegistered: boolean;
  faceSamplesCount: number;
  faceRegisteredAt?: string;
}

export interface Teacher {
  id: string;
  employeeId: string;
  name: string;
  email: string;
  departmentId: string;
  designation: string;
}

export interface TeachingAssignment {
  id: string;
  departmentId: string;
  teacherId: string;
  subjectId: string;
  sectionId: string;
  scheduleDays: string[];
  scheduleTime: string;
}

export type SessionStatus = 'open' | 'submitted';

export interface Session {
  id: string;
  assignmentId: string;
  departmentId: string;
  sectionId: string;
  subjectId: string;
  teacherId: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  durationMinutes: number;
  status: SessionStatus;
  createdByUserId: string;
  submittedAt?: string;
}

export type AttendanceStatus = 'present' | 'absent' | 'unrecognised';

export interface AttendanceRecord {
  id: string;
  sessionId: string;
  studentId: string;
  status: AttendanceStatus;
  minutesInClass: number;
  source: 'auto' | 'manual';
  lastEditedBy?: string;
  lastEditedAt?: string;
}

export interface AuditLog {
  id: string;
  sessionId: string;
  recordId: string;
  studentUsn: string;
  studentName: string;
  departmentId: string;
  oldValue: string;
  newValue: string;
  reason: string;
  actorUserId: string;
  actorName: string;
  actorRole: Role;
  timestamp: string;
}

export interface SystemSettings {
  minAttendancePct: number;
  minPresentMinutes: number;
}

export interface SubjectAllotment {
  id: string;
  departmentId: string;
  studentId: string;
  subjectId: string;
  teacherId: string;
  sectionId: string | null;
  updatedAt: string;
}

export type TimetableDay = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat';

export interface TimetableSlot {
  id: string;
  departmentId: string;
  sectionId: string;
  day: TimetableDay;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  subjectId: string;
  teacherId: string;
  room: string;
}

export interface DemoDatabase {
  version: number;
  departments: Department[];
  sections: Section[];
  subjects: Subject[];
  users: User[];
  students: Student[];
  teachers: Teacher[];
  assignments: TeachingAssignment[];
  subjectAllotments: SubjectAllotment[];
  timetable: TimetableSlot[];
  sessions: Session[];
  records: AttendanceRecord[];
  auditLogs: AuditLog[];
  settings: SystemSettings;
}
