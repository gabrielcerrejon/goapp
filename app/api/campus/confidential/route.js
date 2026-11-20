import { NextResponse } from 'next/server';
import { AuthError } from '@/lib/utils/auth';
import { getConfidentialFacultyTasks } from '@/lib/campus/storage';
import { buildCampusCorsHeaders, authenticateCampusRequest } from '@/lib/campus/http';
import {
  CONFIDENTIAL_COOKIE_NAME,
  CONFIDENTIAL_SESSION_TTL_SECONDS,
  verifyConfidentialPassword,
  createConfidentialSessionToken,
  isConfidentialSessionValid,
} from '@/lib/campus/confidentialAuth';

export const dynamic = 'force-dynamic';

export async function OPTIONS(request) {
  return new NextResponse(null, { status: 204, headers: buildCampusCorsHeaders(request) });
}

export async function GET(request) {
  const corsHeaders = buildCampusCorsHeaders(request);
  try {
    const { uid } = await authenticateCampusRequest(request);
    const unlocked = isConfidentialSessionValid(request, uid);
    if (!unlocked) {
      return NextResponse.json(
        {
          ok: true,
          unlocked: false,
          tasks: [],
          summary: { total: 0 },
        },
        { headers: corsHeaders }
      );
    }

    const tasks = await getConfidentialFacultyTasks(uid);
    return NextResponse.json(
      {
        ok: true,
        unlocked: true,
        tasks,
        summary: { total: tasks.length },
      },
      { headers: corsHeaders }
    );
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ ok: false, error: err.message }, { status, headers: corsHeaders });
  }
}

export async function POST(request) {
  const corsHeaders = buildCampusCorsHeaders(request);
  try {
    const body = await request.json().catch(() => ({}));
    const { uid } = await authenticateCampusRequest(request, body);

    if (!verifyConfidentialPassword(body?.password)) {
      return NextResponse.json(
        {
          ok: false,
          unlocked: false,
          error: 'Contraseña incorrecta.',
        },
        { status: 403, headers: corsHeaders }
      );
    }

    const tasks = await getConfidentialFacultyTasks(uid);
    const token = createConfidentialSessionToken(uid);
    const res = NextResponse.json(
      {
        ok: true,
        unlocked: true,
        tasks,
        summary: { total: tasks.length },
      },
      { headers: corsHeaders }
    );

    res.cookies.set(CONFIDENTIAL_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: CONFIDENTIAL_SESSION_TTL_SECONDS,
    });

    return res;
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ ok: false, error: err.message }, { status, headers: corsHeaders });
  }
}

export async function DELETE(request) {
  const corsHeaders = buildCampusCorsHeaders(request);
  try {
    await authenticateCampusRequest(request);
    const res = NextResponse.json(
      {
        ok: true,
        unlocked: false,
        tasks: [],
        summary: { total: 0 },
      },
      { headers: corsHeaders }
    );

    res.cookies.set(CONFIDENTIAL_COOKIE_NAME, '', {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 0,
    });

    return res;
  } catch (err) {
    const status = err instanceof AuthError ? err.status : 500;
    return NextResponse.json({ ok: false, error: err.message }, { status, headers: corsHeaders });
  }
}
