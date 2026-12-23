import { canAccessDepartment, requireCapability } from '../auth/permissions';
import type { Department, User } from '../types/models';
import { nextId, readDb, writeDb } from './storage';

export async function listDepartments(actor: User): Promise<Department[]> {
  const db = await readDb();
  if (actor.role === 'super_admin') return db.departments;
  return db.departments.filter((d) => canAccessDepartment(actor, d.id));
}

export async function createDepartment(
  actor: User,
  input: { code: string; name: string },
): Promise<Department> {
  requireCapability(actor, 'manage_departments');
  const code = input.code.trim().toUpperCase();
  const name = input.name.trim();
  if (!code || !name) throw new Error('Department code and name are required.');

  return writeDb((db) => {
    if (db.departments.some((d) => d.code.toUpperCase() === code)) {
      throw new Error(`Department code "${code}" already exists.`);
    }
    const dept: Department = { id: nextId('dept'), code, name };
    db.departments.push(dept);
    return dept;
  });
}

export async function updateDepartment(
  actor: User,
  id: string,
  input: { code: string; name: string },
): Promise<Department> {
  requireCapability(actor, 'manage_departments');
  const code = input.code.trim().toUpperCase();
  const name = input.name.trim();
  if (!code || !name) throw new Error('Department code and name are required.');

  return writeDb((db) => {
    const dept = db.departments.find((d) => d.id === id);
    if (!dept) throw new Error('Department not found.');
    if (db.departments.some((d) => d.id !== id && d.code.toUpperCase() === code)) {
      throw new Error(`Department code "${code}" already exists.`);
    }
    dept.code = code;
    dept.name = name;
    return { ...dept };
  });
}

export async function deleteDepartment(actor: User, id: string): Promise<void> {
  requireCapability(actor, 'manage_departments');
  return writeDb((db) => {
    const hasStudents = db.students.some((s) => s.departmentId === id);
    const hasTeachers = db.teachers.some((t) => t.departmentId === id);
    if (hasStudents || hasTeachers) {
      throw new Error('Cannot delete a department that still has students or teachers.');
    }
    db.departments = db.departments.filter((d) => d.id !== id);
    db.sections = db.sections.filter((s) => s.departmentId !== id);
    db.subjects = db.subjects.filter((s) => s.departmentId !== id);
  });
}
