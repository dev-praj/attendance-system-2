import type { Role, TeachingAssignment, User } from '../types/models';

export type PermissionAction =
  | 'manage_departments'
  | 'manage_admins'
  | 'manage_settings'
  | 'view_audit_log'
  | 'manage_academics'
  | 'manage_teachers'
  | 'manage_students'
  | 'register_face'
  | 'mark_attendance'
  | 'edit_submitted_attendance'
  | 'view_reports'
  | 'view_own_attendance';

const ROLE_CAPABILITIES: Record<Role, readonly PermissionAction[]> = {
  super_admin: [
    'manage_departments',
    'manage_admins',
    'manage_settings',
    'view_audit_log',
    'manage_academics',
    'manage_teachers',
    'manage_students',
    'register_face',
    'mark_attendance',
    'edit_submitted_attendance',
    'view_reports',
  ],
  admin: [
    'manage_academics',
    'manage_teachers',
    'manage_students',
    'register_face',
    'mark_attendance',
    'edit_submitted_attendance',
    'view_reports',
  ],
  teacher: [
    'mark_attendance',
    'view_reports',
  ],
  student: [
    'view_own_attendance',
  ],
};

export const ROLE_HOME: Record<Role, string> = {
  super_admin: '/super-admin',
  admin: '/admin',
  teacher: '/teacher',
  student: '/student',
};

export const ROLE_LABEL: Record<Role, string> = {
  super_admin: 'Super Admin',
  admin: 'Department Admin',
  teacher: 'Teacher',
  student: 'Student',
};

export class PermissionError extends Error {
  constructor(message = 'You do not have permission to perform this action.') {
    super(message);
    this.name = 'PermissionError';
  }
}

export function can(user: User | null | undefined, action: PermissionAction): boolean {
  if (!user) return false;
  return ROLE_CAPABILITIES[user.role].includes(action);
}

export function requireCapability(user: User | null | undefined, action: PermissionAction): asserts user is User {
  if (!can(user, action)) {
    throw new PermissionError(`Role "${user?.role ?? 'anonymous'}" cannot perform "${action}".`);
  }
}

export function canAccessRoute(user: User | null | undefined, allowedRoles: readonly Role[]): boolean {
  if (!user) return false;
  return allowedRoles.includes(user.role);
}

export function canAccessDepartment(user: User, departmentId: string): boolean {
  if (user.role === 'super_admin') return true;
  if (user.role === 'admin' || user.role === 'teacher') {
    return user.departmentId === departmentId;
  }
  return false;
}

export function assertDepartmentScope(user: User, departmentId: string): void {
  if (!canAccessDepartment(user, departmentId)) {
    throw new PermissionError('Access denied: resource belongs to another department.');
  }
}

export function canAccessAssignment(user: User, assignment: TeachingAssignment): boolean {
  if (user.role === 'super_admin') return true;
  if (user.role === 'admin') return user.departmentId === assignment.departmentId;
  if (user.role === 'teacher') return user.teacherId === assignment.teacherId;
  return false;
}

export function assertAssignmentScope(user: User, assignment: TeachingAssignment): void {
  if (!canAccessAssignment(user, assignment)) {
    throw new PermissionError('Access denied: you are not assigned to this class.');
  }
}

export function canEditSessionRecord(user: User, sessionStatus: 'open' | 'submitted', departmentId: string, assignment?: TeachingAssignment): boolean {
  if (sessionStatus === 'open') {
    if (!can(user, 'mark_attendance')) return false;
    if (user.role === 'teacher') {
      return assignment ? assignment.teacherId === user.teacherId : false;
    }
    return canAccessDepartment(user, departmentId);
  }
  // Once submitted, teacher cannot edit; only super_admin and own-dept admin can edit with a reason.
  if (!can(user, 'edit_submitted_attendance')) return false;
  return canAccessDepartment(user, departmentId);
}
