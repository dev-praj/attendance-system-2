// Supabase Edge Function: create-user
// Securely creates a Supabase Auth user + public.users profile row.
// Only authenticated super_admin accounts are allowed to call this function.
//
// Deploy with:
//   supabase functions deploy create-user

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
      return json({ error: 'Server environment is missing Supabase keys.' }, 500);
    }

    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return json({ error: 'Missing Authorization header.' }, 401);
    }

    // 1. Verify caller identity & role using their own JWT
    const callerClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: callerAuth, error: callerAuthErr } = await callerClient.auth.getUser();
    if (callerAuthErr || !callerAuth.user) {
      return json({ error: 'Unauthorized caller.' }, 401);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: callerProfile, error: callerProfileErr } = await adminClient
      .from('users')
      .select('role, department_id')
      .eq('id', callerAuth.user.id)
      .single();

    if (callerProfileErr || !callerProfile) {
      return json({ error: 'Caller profile not found.' }, 403);
    }

    // 2. Validate payload
    const body = (await req.json()) as {
      name?: string;
      email?: string;
      password?: string;
      role?: string;
      departmentId?: string | null;
      teacherId?: string | null;
      studentId?: string | null;
    };

    const name = body.name?.trim() ?? '';
    const email = body.email?.trim().toLowerCase() ?? '';
    const password = body.password ?? '';
    const role = body.role ?? 'admin';
    const validRoles = ['super_admin', 'admin', 'teacher', 'student'];

    if (!validRoles.includes(role)) {
      return json({ error: 'Invalid role specified.' }, 400);
    }

    // Authorization matrix:
    // - super_admin: can create any role in any department
    // - admin: can create teacher or student ONLY inside their own department
    if (callerProfile.role === 'super_admin') {
      // allowed
    } else if (
      callerProfile.role === 'admin' &&
      (role === 'teacher' || role === 'student') &&
      body.departmentId &&
      body.departmentId === callerProfile.department_id
    ) {
      // allowed
    } else {
      return json({ error: 'You do not have permission to create this login account.' }, 403);
    }

    if (!name || !email || !email.includes('@')) {
      return json({ error: 'Valid name and email are required.' }, 400);
    }
    if (password.length < 6) {
      return json({ error: 'Password must be at least 6 characters.' }, 400);
    }
    if (role === 'admin' && !body.departmentId) {
      return json({ error: 'Department is required for a department admin.' }, 400);
    }

    // 3. Create Supabase Auth user
    const { data: createdAuth, error: createAuthErr } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name, role },
    });

    if (createAuthErr || !createdAuth.user) {
      return json({ error: createAuthErr?.message || 'Failed to create auth user.' }, 400);
    }

    // 4. Insert matching public.users profile row
    const { data: profile, error: insertProfileErr } = await adminClient
      .from('users')
      .insert({
        id: createdAuth.user.id,
        role,
        name,
        email,
        department_id: body.departmentId ?? null,
        teacher_id: body.teacherId ?? null,
        student_id: body.studentId ?? null,
      })
      .select('id, role, name, email, department_id, teacher_id, student_id')
      .single();

    if (insertProfileErr || !profile) {
      // Roll back auth user so no orphan account is left behind
      await adminClient.auth.admin.deleteUser(createdAuth.user.id);
      return json(
        { error: insertProfileErr?.message || 'Failed to create user profile.' },
        400,
      );
    }

    return json({ user: profile }, 201);
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : 'Unexpected server error.' },
      500,
    );
  }
});
