-- CampusAttend — Supabase PostgreSQL Schema
-- Run this entire script in: Supabase Dashboard -> SQL Editor -> New Query
-- Contains zero trial/demo data (only the default system_settings row).

-- 1. Core tables
create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.sections (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments(id) on delete cascade,
  name text not null,
  semester integer not null check (semester between 1 and 8),
  created_at timestamptz not null default now(),
  unique (department_id, name)
);

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments(id) on delete cascade,
  code text not null unique,
  name text not null,
  credits integer not null check (credits between 1 and 10),
  created_at timestamptz not null default now()
);

create table if not exists public.teachers (
  id uuid primary key default gen_random_uuid(),
  employee_id text not null unique,
  name text not null,
  email text not null unique,
  department_id uuid not null references public.departments(id) on delete restrict,
  designation text not null default 'Assistant Professor',
  created_at timestamptz not null default now()
);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  usn text not null unique,
  name text not null,
  email text not null unique,
  department_id uuid not null references public.departments(id) on delete restrict,
  section_id uuid references public.sections(id) on delete set null,
  semester integer not null check (semester between 1 and 8) default 1,
  face_registered boolean not null default false,
  face_samples_count integer not null default 0,
  face_registered_at timestamptz,
  created_at timestamptz not null default now()
);

-- Profile table linked 1-to-1 with Supabase Auth (auth.users)
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('super_admin', 'admin', 'teacher', 'student')),
  name text not null,
  email text not null unique,
  department_id uuid references public.departments(id) on delete set null,
  teacher_id uuid references public.teachers(id) on delete set null,
  student_id uuid references public.students(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.teaching_assignments (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments(id) on delete cascade,
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  section_id uuid not null references public.sections(id) on delete cascade,
  schedule_days text[] not null default array['Mon', 'Wed', 'Fri']::text[],
  schedule_time text not null default '09:00',
  created_at timestamptz not null default now(),
  unique (teacher_id, subject_id, section_id)
);

create table if not exists public.subject_allotments (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  section_id uuid references public.sections(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (student_id, subject_id)
);

create table if not exists public.timetable_slots (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments(id) on delete cascade,
  section_id uuid not null references public.sections(id) on delete cascade,
  day text not null check (day in ('Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat')),
  start_time text not null,
  end_time text not null,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  room text not null default 'TBD',
  created_at timestamptz not null default now()
);

create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.teaching_assignments(id) on delete cascade,
  department_id uuid not null references public.departments(id) on delete cascade,
  section_id uuid not null references public.sections(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  date date not null,
  start_time text not null,
  duration_minutes integer not null default 50,
  status text not null check (status in ('open', 'submitted')) default 'open',
  created_by_user_id uuid references public.users(id) on delete set null,
  submitted_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  status text not null check (status in ('present', 'absent', 'unrecognised')) default 'absent',
  minutes_in_class integer not null default 0 check (minutes_in_class between 0 and 180),
  source text not null check (source in ('auto', 'manual')) default 'auto',
  last_edited_by text,
  last_edited_at timestamptz,
  unique (session_id, student_id)
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  record_id uuid not null references public.attendance_records(id) on delete cascade,
  student_usn text not null,
  student_name text not null,
  department_id uuid not null references public.departments(id) on delete cascade,
  old_value text not null,
  new_value text not null,
  reason text not null,
  actor_user_id uuid references public.users(id) on delete set null,
  actor_name text not null,
  actor_role text not null check (actor_role in ('super_admin', 'admin', 'teacher', 'student')),
  timestamp timestamptz not null default now()
);

create table if not exists public.system_settings (
  id integer primary key check (id = 1),
  min_attendance_pct integer not null default 75 check (min_attendance_pct between 1 and 100),
  min_present_minutes integer not null default 40 check (min_present_minutes between 1 and 180),
  updated_at timestamptz not null default now()
);

insert into public.system_settings (id, min_attendance_pct, min_present_minutes)
values (1, 75, 40)
on conflict (id) do nothing;

-- 2. Helpful indexes
create index if not exists idx_students_dept on public.students(department_id);
create index if not exists idx_students_section on public.students(section_id);
create index if not exists idx_teachers_dept on public.teachers(department_id);
create index if not exists idx_sessions_date on public.sessions(date desc);
create index if not exists idx_sessions_dept on public.sessions(department_id);
create index if not exists idx_sessions_teacher on public.sessions(teacher_id);
create index if not exists idx_records_session on public.attendance_records(session_id);
create index if not exists idx_records_student on public.attendance_records(student_id);
create index if not exists idx_allotments_dept on public.subject_allotments(department_id);
create index if not exists idx_timetable_section on public.timetable_slots(section_id);

-- 3. Secure email -> role lookup for the common login page
-- Returns ONLY the role name (or null) so unauthenticated visitors never see user lists.
create or replace function public.lookup_email_role(p_email text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
begin
  select role into v_role
  from public.users
  where lower(email) = lower(trim(p_email))
  limit 1;

  return v_role;
end;
$$;

grant execute on function public.lookup_email_role(text) to anon, authenticated;

-- 4. RLS Helper functions
create or replace function public.current_user_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.users where id = auth.uid();
$$;

create or replace function public.current_user_department_id()
returns uuid language sql stable security definer set search_path = public as $$
  select department_id from public.users where id = auth.uid();
$$;

create or replace function public.current_user_teacher_id()
returns uuid language sql stable security definer set search_path = public as $$
  select teacher_id from public.users where id = auth.uid();
$$;

create or replace function public.current_user_student_id()
returns uuid language sql stable security definer set search_path = public as $$
  select student_id from public.users where id = auth.uid();
$$;

-- 5. Enable Row Level Security
alter table public.departments enable row level security;
alter table public.sections enable row level security;
alter table public.subjects enable row level security;
alter table public.teachers enable row level security;
alter table public.students enable row level security;
alter table public.users enable row level security;
alter table public.teaching_assignments enable row level security;
alter table public.subject_allotments enable row level security;
alter table public.timetable_slots enable row level security;
alter table public.sessions enable row level security;
alter table public.attendance_records enable row level security;
alter table public.audit_logs enable row level security;
alter table public.system_settings enable row level security;

-- Users policies
create policy "Users can read own profile"
  on public.users for select to authenticated
  using (id = auth.uid() or public.current_user_role() = 'super_admin');

create policy "Super admin manages users"
  on public.users for all to authenticated
  using (public.current_user_role() = 'super_admin')
  with check (public.current_user_role() = 'super_admin');

-- Departments policies
create policy "Authenticated users read scoped departments"
  on public.departments for select to authenticated
  using (
    public.current_user_role() = 'super_admin'
    or id = public.current_user_department_id()
  );

create policy "Super admin manages departments"
  on public.departments for all to authenticated
  using (public.current_user_role() = 'super_admin')
  with check (public.current_user_role() = 'super_admin');

-- Sections policies
create policy "Read scoped sections"
  on public.sections for select to authenticated
  using (
    public.current_user_role() = 'super_admin'
    or department_id = public.current_user_department_id()
  );

create policy "Admins manage scoped sections"
  on public.sections for all to authenticated
  using (
    public.current_user_role() = 'super_admin'
    or (public.current_user_role() = 'admin' and department_id = public.current_user_department_id())
  )
  with check (
    public.current_user_role() = 'super_admin'
    or (public.current_user_role() = 'admin' and department_id = public.current_user_department_id())
  );

-- Subjects policies
create policy "Read scoped subjects"
  on public.subjects for select to authenticated
  using (
    public.current_user_role() = 'super_admin'
    or department_id = public.current_user_department_id()
  );

create policy "Admins manage scoped subjects"
  on public.subjects for all to authenticated
  using (
    public.current_user_role() = 'super_admin'
    or (public.current_user_role() = 'admin' and department_id = public.current_user_department_id())
  )
  with check (
    public.current_user_role() = 'super_admin'
    or (public.current_user_role() = 'admin' and department_id = public.current_user_department_id())
  );

-- Teachers policies
create policy "Read scoped teachers"
  on public.teachers for select to authenticated
  using (
    public.current_user_role() = 'super_admin'
    or (public.current_user_role() = 'admin' and department_id = public.current_user_department_id())
    or id = public.current_user_teacher_id()
  );

create policy "Admins manage scoped teachers"
  on public.teachers for all to authenticated
  using (
    public.current_user_role() = 'super_admin'
    or (public.current_user_role() = 'admin' and department_id = public.current_user_department_id())
  )
  with check (
    public.current_user_role() = 'super_admin'
    or (public.current_user_role() = 'admin' and department_id = public.current_user_department_id())
  );

-- Students policies
create policy "Read scoped students"
  on public.students for select to authenticated
  using (
    public.current_user_role() = 'super_admin'
    or (public.current_user_role() = 'admin' and department_id = public.current_user_department_id())
    or (public.current_user_role() = 'teacher' and section_id in (
      select section_id from public.teaching_assignments where teacher_id = public.current_user_teacher_id()
    ))
    or id = public.current_user_student_id()
  );

create policy "Admins manage scoped students"
  on public.students for all to authenticated
  using (
    public.current_user_role() = 'super_admin'
    or (public.current_user_role() = 'admin' and department_id = public.current_user_department_id())
  )
  with check (
    public.current_user_role() = 'super_admin'
    or (public.current_user_role() = 'admin' and department_id = public.current_user_department_id())
  );

-- Teaching assignments policies
create policy "Read scoped assignments"
  on public.teaching_assignments for select to authenticated
  using (
    public.current_user_role() = 'super_admin'
    or (public.current_user_role() = 'admin' and department_id = public.current_user_department_id())
    or teacher_id = public.current_user_teacher_id()
    or (public.current_user_role() = 'student' and section_id in (
      select section_id from public.students where id = public.current_user_student_id()
    ))
  );

create policy "Admins manage scoped assignments"
  on public.teaching_assignments for all to authenticated
  using (
    public.current_user_role() = 'super_admin'
    or (public.current_user_role() = 'admin' and department_id = public.current_user_department_id())
  )
  with check (
    public.current_user_role() = 'super_admin'
    or (public.current_user_role() = 'admin' and department_id = public.current_user_department_id())
  );

-- Subject allotments policies
create policy "Read scoped subject allotments"
  on public.subject_allotments for select to authenticated
  using (
    public.current_user_role() = 'super_admin'
    or (public.current_user_role() = 'admin' and department_id = public.current_user_department_id())
    or teacher_id = public.current_user_teacher_id()
    or student_id = public.current_user_student_id()
  );

create policy "Admins manage scoped subject allotments"
  on public.subject_allotments for all to authenticated
  using (
    public.current_user_role() = 'super_admin'
    or (public.current_user_role() = 'admin' and department_id = public.current_user_department_id())
  )
  with check (
    public.current_user_role() = 'super_admin'
    or (public.current_user_role() = 'admin' and department_id = public.current_user_department_id())
  );

-- Timetable policies
create policy "Read scoped timetable"
  on public.timetable_slots for select to authenticated
  using (
    public.current_user_role() = 'super_admin'
    or (public.current_user_role() = 'admin' and department_id = public.current_user_department_id())
    or teacher_id = public.current_user_teacher_id()
    or (public.current_user_role() = 'student' and section_id in (
      select section_id from public.students where id = public.current_user_student_id()
    ))
  );

create policy "Admins manage scoped timetable"
  on public.timetable_slots for all to authenticated
  using (
    public.current_user_role() = 'super_admin'
    or (public.current_user_role() = 'admin' and department_id = public.current_user_department_id())
  )
  with check (
    public.current_user_role() = 'super_admin'
    or (public.current_user_role() = 'admin' and department_id = public.current_user_department_id())
  );

-- Sessions policies
create policy "Read scoped sessions"
  on public.sessions for select to authenticated
  using (
    public.current_user_role() = 'super_admin'
    or (public.current_user_role() = 'admin' and department_id = public.current_user_department_id())
    or teacher_id = public.current_user_teacher_id()
    or (public.current_user_role() = 'student' and section_id in (
      select section_id from public.students where id = public.current_user_student_id()
    ))
  );

create policy "Write scoped sessions"
  on public.sessions for insert to authenticated
  with check (
    public.current_user_role() = 'super_admin'
    or (public.current_user_role() = 'admin' and department_id = public.current_user_department_id())
    or (public.current_user_role() = 'teacher' and teacher_id = public.current_user_teacher_id())
  );

create policy "Update open or admin sessions"
  on public.sessions for update to authenticated
  using (
    public.current_user_role() = 'super_admin'
    or (public.current_user_role() = 'admin' and department_id = public.current_user_department_id())
    or (public.current_user_role() = 'teacher' and teacher_id = public.current_user_teacher_id() and status = 'open')
  );

-- Attendance records policies
create policy "Read scoped attendance records"
  on public.attendance_records for select to authenticated
  using (
    public.current_user_role() = 'super_admin'
    or student_id = public.current_user_student_id()
    or session_id in (
      select id from public.sessions where
        (public.current_user_role() = 'admin' and department_id = public.current_user_department_id())
        or (public.current_user_role() = 'teacher' and teacher_id = public.current_user_teacher_id())
    )
  );

create policy "Insert scoped attendance records"
  on public.attendance_records for insert to authenticated
  with check (
    public.current_user_role() = 'super_admin'
    or session_id in (
      select id from public.sessions where
        (public.current_user_role() = 'admin' and department_id = public.current_user_department_id())
        or (public.current_user_role() = 'teacher' and teacher_id = public.current_user_teacher_id() and status = 'open')
    )
  );

create policy "Update open or admin attendance records"
  on public.attendance_records for update to authenticated
  using (
    public.current_user_role() = 'super_admin'
    or session_id in (
      select id from public.sessions where
        (public.current_user_role() = 'admin' and department_id = public.current_user_department_id())
        or (public.current_user_role() = 'teacher' and teacher_id = public.current_user_teacher_id() and status = 'open')
    )
  );

-- Audit logs policies (super_admin reads, admins/super_admin insert)
create policy "Super admin reads audit logs"
  on public.audit_logs for select to authenticated
  using (public.current_user_role() = 'super_admin');

create policy "Admins insert audit logs"
  on public.audit_logs for insert to authenticated
  with check (
    public.current_user_role() = 'super_admin'
    or (public.current_user_role() = 'admin' and department_id = public.current_user_department_id())
  );

-- System settings policies
create policy "All authenticated read settings"
  on public.system_settings for select to authenticated
  using (true);

create policy "Super admin updates settings"
  on public.system_settings for update to authenticated
  using (public.current_user_role() = 'super_admin')
  with check (public.current_user_role() = 'super_admin');

-- =============================================================================
-- BOOTSTRAP YOUR FIRST ACCOUNTS (NO TRIAL DATA)
-- 1. In Supabase Dashboard -> Authentication -> Users -> Add User (email + password).
-- 2. Copy the created user's UUID and run:
--
-- insert into public.users (id, role, name, email)
-- values ('PASTE-AUTH-USER-UUID', 'super_admin', 'Principal / Dean', 'admin@yourcollege.edu');
--
-- For a department admin:
--   insert into public.users (id, role, name, email, department_id)
--   values ('UUID', 'admin', 'HOD Name', 'hod@yourcollege.edu', 'DEPT-UUID');
--
-- For a teacher:
--   insert into public.users (id, role, name, email, department_id, teacher_id)
--   values ('UUID', 'teacher', 'Teacher Name', 'teacher@yourcollege.edu', 'DEPT-UUID', 'TEACHER-UUID');
--
-- For a student:
--   insert into public.users (id, role, name, email, department_id, student_id)
--   values ('UUID', 'student', 'Student Name', 'student@yourcollege.edu', 'DEPT-UUID', 'STUDENT-UUID');
-- =============================================================================
