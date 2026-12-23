import type {
  AttendanceRecord,
  AttendanceStatus,
  AuditLog,
  DemoDatabase,
  Department,
  Section,
  Session,
  Student,
  Subject,
  SubjectAllotment,
  Teacher,
  TeachingAssignment,
  TimetableDay,
  TimetableSlot,
  User,
} from '../types/models';

const FIRST_NAMES = [
  'Aarav', 'Aditi', 'Akash', 'Ananya', 'Arjun', 'Bhavana', 'Chetan', 'Deepika',
  'Dev', 'Divya', 'Gaurav', 'Harsha', 'Isha', 'Karan', 'Kavya', 'Kiran',
  'Lakshmi', 'Manish', 'Megha', 'Nikhil', 'Nisha', 'Pooja', 'Pranav', 'Priya',
  'Rahul', 'Riya', 'Rohan', 'Sanya', 'Siddharth', 'Sneha', 'Tanvi', 'Varun',
  'Vedant', 'Vidya', 'Yash', 'Zoya',
];

const LAST_NAMES = [
  'Sharma', 'Verma', 'Nair', 'Iyer', 'Kulkarni', 'Patel', 'Reddy', 'Rao',
  'Bhat', 'Shetty', 'Gowda', 'Menon', 'Deshmukh', 'Joshi', 'Hegde', 'Gupta',
  'Kamat', 'Pai', 'Das', 'Kumar',
];

function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function getRecentWeekdays(count: number, endDate: Date): string[] {
  const days: string[] = [];
  const cursor = new Date(endDate);
  cursor.setDate(cursor.getDate() - 1); // end at yesterday so "today" is fresh for taking attendance
  while (days.length < count) {
    const day = cursor.getDay();
    if (day !== 0 && day !== 6) {
      days.push(cursor.toISOString().slice(0, 10));
    }
    cursor.setDate(cursor.getDate() - 1);
  }
  return days.reverse();
}

export function buildSeedDatabase(): DemoDatabase {
  const rand = createRng(20261223);

  const departments: Department[] = [
    { id: 'dept-cse', code: 'CSE', name: 'Computer Science & Engineering' },
    { id: 'dept-ece', code: 'ECE', name: 'Electronics & Communication Engineering' },
    { id: 'dept-me', code: 'ME', name: 'Mechanical Engineering' },
  ];

  const sections: Section[] = [
    { id: 'sec-cse-a', departmentId: 'dept-cse', name: '5A', semester: 5 },
    { id: 'sec-cse-b', departmentId: 'dept-cse', name: '5B', semester: 5 },
    { id: 'sec-ece-a', departmentId: 'dept-ece', name: '5A', semester: 5 },
    { id: 'sec-ece-b', departmentId: 'dept-ece', name: '5B', semester: 5 },
    { id: 'sec-me-a', departmentId: 'dept-me', name: '5A', semester: 5 },
    { id: 'sec-me-b', departmentId: 'dept-me', name: '5B', semester: 5 },
  ];

  const subjects: Subject[] = [
    { id: 'sub-cs501', departmentId: 'dept-cse', code: 'CS501', name: 'Operating Systems', credits: 4 },
    { id: 'sub-cs502', departmentId: 'dept-cse', code: 'CS502', name: 'Computer Networks', credits: 4 },
    { id: 'sub-cs503', departmentId: 'dept-cse', code: 'CS503', name: 'Database Management Systems', credits: 3 },
    { id: 'sub-ec501', departmentId: 'dept-ece', code: 'EC501', name: 'Digital Signal Processing', credits: 4 },
    { id: 'sub-ec502', departmentId: 'dept-ece', code: 'EC502', name: 'Embedded Systems', credits: 4 },
    { id: 'sub-ec503', departmentId: 'dept-ece', code: 'EC503', name: 'VLSI Design', credits: 3 },
    { id: 'sub-me501', departmentId: 'dept-me', code: 'ME501', name: 'Heat & Mass Transfer', credits: 4 },
    { id: 'sub-me502', departmentId: 'dept-me', code: 'ME502', name: 'Machine Design', credits: 4 },
    { id: 'sub-me503', departmentId: 'dept-me', code: 'ME503', name: 'Manufacturing Technology', credits: 3 },
  ];

  const teachers: Teacher[] = [
    { id: 'tch-1', employeeId: 'FAC101', name: 'Prof. Vikram Rao', email: 'vikram.rao@college.edu', departmentId: 'dept-cse', designation: 'Associate Professor' },
    { id: 'tch-2', employeeId: 'FAC102', name: 'Dr. Meera Nair', email: 'meera.nair@college.edu', departmentId: 'dept-cse', designation: 'Professor' },
    { id: 'tch-3', employeeId: 'FAC103', name: 'Prof. Karthik Iyer', email: 'karthik.iyer@college.edu', departmentId: 'dept-cse', designation: 'Assistant Professor' },
    { id: 'tch-4', employeeId: 'FAC104', name: 'Dr. Ananya Kulkarni', email: 'ananya.k@college.edu', departmentId: 'dept-cse', designation: 'Associate Professor' },
    { id: 'tch-5', employeeId: 'FAC201', name: 'Dr. Suresh Menon', email: 'suresh.menon@college.edu', departmentId: 'dept-ece', designation: 'Professor' },
    { id: 'tch-6', employeeId: 'FAC202', name: 'Prof. Divya Hegde', email: 'divya.hegde@college.edu', departmentId: 'dept-ece', designation: 'Assistant Professor' },
    { id: 'tch-7', employeeId: 'FAC203', name: 'Prof. Rohan Deshmukh', email: 'rohan.d@college.edu', departmentId: 'dept-ece', designation: 'Associate Professor' },
    { id: 'tch-8', employeeId: 'FAC301', name: 'Dr. Pradeep Joshi', email: 'pradeep.joshi@college.edu', departmentId: 'dept-me', designation: 'Professor' },
    { id: 'tch-9', employeeId: 'FAC302', name: 'Prof. Kavita Shetty', email: 'kavita.shetty@college.edu', departmentId: 'dept-me', designation: 'Associate Professor' },
    { id: 'tch-10', employeeId: 'FAC303', name: 'Prof. Arjun Verma', email: 'arjun.verma@college.edu', departmentId: 'dept-me', designation: 'Assistant Professor' },
  ];

  const students: Student[] = [];
  const deptUsnPrefix: Record<string, string> = {
    'dept-cse': '1MS22CS',
    'dept-ece': '1MS22EC',
    'dept-me': '1MS22ME',
  };
  const deptCounters: Record<string, number> = { 'dept-cse': 0, 'dept-ece': 0, 'dept-me': 0 };

  for (const sec of sections) {
    for (let i = 0; i < 30; i++) {
      deptCounters[sec.departmentId] += 1;
      const num = String(deptCounters[sec.departmentId]).padStart(3, '0');
      const usn = `${deptUsnPrefix[sec.departmentId]}${num}`;
      const idx = students.length;
      const firstName = idx === 0 ? 'Aarav' : FIRST_NAMES[(idx * 7 + i) % FIRST_NAMES.length];
      const lastName = idx === 0 ? 'Sharma' : LAST_NAMES[(idx * 3 + i) % LAST_NAMES.length];
      const name = `${firstName} ${lastName}`;
      const faceRegistered = i % 7 !== 0; // ~85% registered
      students.push({
        id: `stu-${sec.id}-${i + 1}`,
        usn,
        name,
        email: `${usn.toLowerCase()}@student.college.edu`,
        departmentId: sec.departmentId,
        sectionId: sec.id,
        semester: sec.semester,
        faceRegistered,
        faceSamplesCount: faceRegistered ? 5 : 0,
        faceRegisteredAt: faceRegistered ? '2026-11-10T10:15:00.000Z' : undefined,
      });
    }
  }

  const todayWeekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date().getDay()];
  const allWeekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
  const ensuredDay = todayWeekday === 'Sun' || todayWeekday === 'Sat' ? 'Mon' : todayWeekday;

  const assignments: TeachingAssignment[] = [
    // CSE 5A
    { id: 'asg-1', departmentId: 'dept-cse', teacherId: 'tch-1', subjectId: 'sub-cs501', sectionId: 'sec-cse-a', scheduleDays: [ensuredDay, 'Mon', 'Thu'], scheduleTime: '09:00' },
    { id: 'asg-2', departmentId: 'dept-cse', teacherId: 'tch-2', subjectId: 'sub-cs502', sectionId: 'sec-cse-a', scheduleDays: [ensuredDay, 'Tue', 'Fri'], scheduleTime: '10:00' },
    { id: 'asg-3', departmentId: 'dept-cse', teacherId: 'tch-1', subjectId: 'sub-cs503', sectionId: 'sec-cse-a', scheduleDays: [ensuredDay, 'Wed', 'Fri'], scheduleTime: '11:15' },
    // CSE 5B
    { id: 'asg-4', departmentId: 'dept-cse', teacherId: 'tch-1', subjectId: 'sub-cs501', sectionId: 'sec-cse-b', scheduleDays: [ensuredDay, 'Tue', 'Thu'], scheduleTime: '14:00' },
    { id: 'asg-5', departmentId: 'dept-cse', teacherId: 'tch-3', subjectId: 'sub-cs502', sectionId: 'sec-cse-b', scheduleDays: ['Mon', 'Wed', 'Fri'], scheduleTime: '09:00' },
    { id: 'asg-6', departmentId: 'dept-cse', teacherId: 'tch-4', subjectId: 'sub-cs503', sectionId: 'sec-cse-b', scheduleDays: ['Tue', 'Thu', 'Fri'], scheduleTime: '10:00' },
    // ECE 5A
    { id: 'asg-7', departmentId: 'dept-ece', teacherId: 'tch-5', subjectId: 'sub-ec501', sectionId: 'sec-ece-a', scheduleDays: [ensuredDay, 'Mon', 'Wed'], scheduleTime: '09:00' },
    { id: 'asg-8', departmentId: 'dept-ece', teacherId: 'tch-6', subjectId: 'sub-ec502', sectionId: 'sec-ece-a', scheduleDays: ['Tue', 'Thu', 'Fri'], scheduleTime: '10:00' },
    { id: 'asg-9', departmentId: 'dept-ece', teacherId: 'tch-7', subjectId: 'sub-ec503', sectionId: 'sec-ece-a', scheduleDays: ['Mon', 'Wed', 'Fri'], scheduleTime: '11:15' },
    // ECE 5B
    { id: 'asg-10', departmentId: 'dept-ece', teacherId: 'tch-5', subjectId: 'sub-ec501', sectionId: 'sec-ece-b', scheduleDays: ['Tue', 'Thu', 'Fri'], scheduleTime: '11:15' },
    { id: 'asg-11', departmentId: 'dept-ece', teacherId: 'tch-6', subjectId: 'sub-ec502', sectionId: 'sec-ece-b', scheduleDays: ['Mon', 'Wed', 'Fri'], scheduleTime: '14:00' },
    { id: 'asg-12', departmentId: 'dept-ece', teacherId: 'tch-7', subjectId: 'sub-ec503', sectionId: 'sec-ece-b', scheduleDays: ['Tue', 'Thu', 'Fri'], scheduleTime: '15:00' },
    // ME 5A
    { id: 'asg-13', departmentId: 'dept-me', teacherId: 'tch-8', subjectId: 'sub-me501', sectionId: 'sec-me-a', scheduleDays: [ensuredDay, 'Mon', 'Wed'], scheduleTime: '09:00' },
    { id: 'asg-14', departmentId: 'dept-me', teacherId: 'tch-9', subjectId: 'sub-me502', sectionId: 'sec-me-a', scheduleDays: ['Tue', 'Thu', 'Fri'], scheduleTime: '10:00' },
    { id: 'asg-15', departmentId: 'dept-me', teacherId: 'tch-10', subjectId: 'sub-me503', sectionId: 'sec-me-a', scheduleDays: ['Mon', 'Wed', 'Fri'], scheduleTime: '11:15' },
    // ME 5B
    { id: 'asg-16', departmentId: 'dept-me', teacherId: 'tch-8', subjectId: 'sub-me501', sectionId: 'sec-me-b', scheduleDays: ['Tue', 'Thu', 'Fri'], scheduleTime: '14:00' },
    { id: 'asg-17', departmentId: 'dept-me', teacherId: 'tch-9', subjectId: 'sub-me502', sectionId: 'sec-me-b', scheduleDays: ['Mon', 'Wed', 'Fri'], scheduleTime: '15:00' },
    { id: 'asg-18', departmentId: 'dept-me', teacherId: 'tch-10', subjectId: 'sub-me503', sectionId: 'sec-me-b', scheduleDays: ['Tue', 'Thu', 'Fri'], scheduleTime: '09:00' },
  ].map((a) => ({
    ...a,
    scheduleDays: Array.from(new Set(a.scheduleDays)).filter((d) => allWeekdays.includes(d)),
  }));

  // Assign each student a baseline attendance propensity so some sit cleanly below 75%
  const studentReliability = new Map<string, number>();
  students.forEach((s, idx) => {
    if (idx === 0) {
      studentReliability.set(s.id, 0.78); // Aarav Sharma: mixed across subjects (below 75% in CS501)
    } else if (idx % 6 === 5) {
      studentReliability.set(s.id, 0.61); // Low-attendance cohort (~16% of students)
    } else {
      studentReliability.set(s.id, 0.84 + (idx % 5) * 0.03);
    }
  });

  const weekdays = getRecentWeekdays(20, new Date()); // 4 weeks (20 weekdays)
  const sessions: Session[] = [];
  const records: AttendanceRecord[] = [];

  for (const asg of assignments) {
    const secStudents = students.filter((s) => s.sectionId === asg.sectionId);
    // 12 sessions spread across the 20 weekdays (3 per week)
    const sessionDates = weekdays.filter((_, idx) => idx % 5 !== 4 && (idx % 3 !== 2 || idx % 2 === 0)).slice(0, 12);

    sessionDates.forEach((date, sIdx) => {
      const sessionId = `ses-${asg.id}-${sIdx + 1}`;
      sessions.push({
        id: sessionId,
        assignmentId: asg.id,
        departmentId: asg.departmentId,
        sectionId: asg.sectionId,
        subjectId: asg.subjectId,
        teacherId: asg.teacherId,
        date,
        startTime: asg.scheduleTime,
        durationMinutes: 50,
        status: 'submitted',
        createdByUserId: `usr-${asg.teacherId}`,
        submittedAt: `${date}T16:30:00.000Z`,
      });

      for (const stu of secStudents) {
        let baseProb = studentReliability.get(stu.id) ?? 0.85;
        // Make demo student (stu-sec-cse-a-1) specifically ~67% in CS501 so low-subject warning shows
        if (stu.id === 'stu-sec-cse-a-1' && asg.subjectId === 'sub-cs501') {
          baseProb = 0.64;
        }
        const roll = rand();
        let status: AttendanceStatus;
        let minutesInClass: number;

        if (roll < baseProb) {
          status = 'present';
          minutesInClass = 42 + Math.floor(rand() * 9); // 42-50 mins
        } else if (roll < baseProb + 0.04) {
          status = 'unrecognised';
          minutesInClass = 15 + Math.floor(rand() * 18);
        } else {
          status = 'absent';
          minutesInClass = rand() < 0.25 ? 10 + Math.floor(rand() * 20) : 0;
        }

        records.push({
          id: `rec-${sessionId}-${stu.id}`,
          sessionId,
          studentId: stu.id,
          status,
          minutesInClass,
          source: 'auto',
        });
      }
    });
  }

  const users: User[] = [
    {
      id: 'usr-super',
      role: 'super_admin',
      name: 'Dr. Rajeshwari N.',
      email: 'dean.academics@college.edu',
    },
    {
      id: 'usr-admin-cse',
      role: 'admin',
      name: 'Dr. Madhukar Bhat',
      email: 'hod.cse@college.edu',
      departmentId: 'dept-cse',
    },
    {
      id: 'usr-admin-ece',
      role: 'admin',
      name: 'Dr. Shalini Rao',
      email: 'hod.ece@college.edu',
      departmentId: 'dept-ece',
    },
    {
      id: 'usr-admin-me',
      role: 'admin',
      name: 'Dr. Harish Gowda',
      email: 'hod.me@college.edu',
      departmentId: 'dept-me',
    },
    ...teachers.map((t) => ({
      id: `usr-${t.id}`,
      role: 'teacher' as const,
      name: t.name,
      email: t.email,
      departmentId: t.departmentId,
      teacherId: t.id,
    })),
    {
      id: 'usr-stu-1',
      role: 'student',
      name: students[0].name,
      email: students[0].email,
      departmentId: students[0].departmentId,
      studentId: students[0].id,
    },
    {
      id: 'usr-stu-2',
      role: 'student',
      name: students[60].name,
      email: students[60].email,
      departmentId: students[60].departmentId,
      studentId: students[60].id,
    },
  ];

  const sampleSession = sessions[0];
  const sampleStudent = students[0];
  const sampleRecord = records.find((r) => r.sessionId === sampleSession.id && r.studentId === sampleStudent.id);

  const auditLogs: AuditLog[] = [
    {
      id: 'aud-1',
      sessionId: sampleSession.id,
      recordId: sampleRecord?.id ?? 'rec-sample-1',
      studentUsn: sampleStudent.usn,
      studentName: sampleStudent.name,
      departmentId: 'dept-cse',
      oldValue: 'absent (0m)',
      newValue: 'present (46m)',
      reason: 'Student attended approved inter-college hackathon with duty leave letter.',
      actorUserId: 'usr-admin-cse',
      actorName: 'Dr. Madhukar Bhat',
      actorRole: 'admin',
      timestamp: `${weekdays[10]}T11:20:00.000Z`,
    },
    {
      id: 'aud-2',
      sessionId: sessions[40]?.id ?? sampleSession.id,
      recordId: 'rec-sample-2',
      studentUsn: '1MS22EC004',
      studentName: students.find((s) => s.usn === '1MS22EC004')?.name ?? 'ECE Student',
      departmentId: 'dept-ece',
      oldValue: 'unrecognised (22m)',
      newValue: 'present (45m)',
      reason: 'Verified physical lab logbook after camera occlusion.',
      actorUserId: 'usr-admin-ece',
      actorName: 'Dr. Shalini Rao',
      actorRole: 'admin',
      timestamp: `${weekdays[14]}T15:05:00.000Z`,
    },
    {
      id: 'aud-3',
      sessionId: sessions[80]?.id ?? sampleSession.id,
      recordId: 'rec-sample-3',
      studentUsn: '1MS22ME012',
      studentName: students.find((s) => s.usn === '1MS22ME012')?.name ?? 'ME Student',
      departmentId: 'dept-me',
      oldValue: 'absent (12m)',
      newValue: 'present (44m)',
      reason: 'Medical certificate submitted to HOD office.',
      actorUserId: 'usr-super',
      actorName: 'Dr. Rajeshwari N.',
      actorRole: 'super_admin',
      timestamp: `${weekdays[17]}T09:40:00.000Z`,
    },
  ];

  const subjectAllotments: SubjectAllotment[] = [];
  for (const stu of students) {
    if (!stu.sectionId) continue;
    const secAssignments = assignments.filter((a) => a.sectionId === stu.sectionId);
    for (const asg of secAssignments) {
      subjectAllotments.push({
        id: `sall-${stu.id}-${asg.subjectId}`,
        departmentId: stu.departmentId,
        studentId: stu.id,
        subjectId: asg.subjectId,
        teacherId: asg.teacherId,
        sectionId: stu.sectionId,
        updatedAt: '2026-11-15T09:00:00.000Z',
      });
    }
  }

  const endTimeFor = (start: string): string => {
    const [h, m] = start.split(':').map(Number);
    const total = h * 60 + m + 50;
    const eh = String(Math.floor(total / 60)).padStart(2, '0');
    const em = String(total % 60).padStart(2, '0');
    return `${eh}:${em}`;
  };

  const deptRoomPrefix: Record<string, string> = {
    'dept-cse': 'CS',
    'dept-ece': 'EC',
    'dept-me': 'ME',
  };

  const timetable: TimetableSlot[] = [];
  for (const asg of assignments) {
    const sec = sections.find((s) => s.id === asg.sectionId);
    const roomNum = sec?.name.endsWith('B') ? '302' : '301';
    const room = `${deptRoomPrefix[asg.departmentId] ?? 'CR'}-${roomNum}`;
    for (const day of asg.scheduleDays) {
      if (
        day === 'Mon' ||
        day === 'Tue' ||
        day === 'Wed' ||
        day === 'Thu' ||
        day === 'Fri' ||
        day === 'Sat'
      ) {
        timetable.push({
          id: `tt-${asg.id}-${day}`,
          departmentId: asg.departmentId,
          sectionId: asg.sectionId,
          day: day as TimetableDay,
          startTime: asg.scheduleTime,
          endTime: endTimeFor(asg.scheduleTime),
          subjectId: asg.subjectId,
          teacherId: asg.teacherId,
          room,
        });
      }
    }
  }

  return {
    version: 1,
    departments,
    sections,
    subjects,
    users,
    students,
    teachers,
    assignments,
    subjectAllotments,
    timetable,
    sessions,
    records,
    auditLogs,
    settings: {
      minAttendancePct: 75,
      minPresentMinutes: 40,
    },
  };
}
