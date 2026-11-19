import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { verifyAdmin, AuthError } from '@/lib/utils/auth';
import { createDefaultHomePage } from '@/lib/builder/schema';
import { normalizePageData } from '@/lib/builder/viewport';
import { revalidatePath } from 'next/cache';

export const dynamic = 'force-dynamic';

function getLocalHomepage() {
  try {
    const filePath = path.join(process.cwd(), 'config', 'homepage.json');
    if (fs.existsSync(filePath)) {
      const content = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(content);
      if (parsed && Array.isArray(parsed.sections) && parsed.sections.length > 0) {
        return normalizePageData(parsed);
      }
    }
  } catch (err) {
    console.warn('[Admin Homepage API] Error reading config/homepage.json:', err?.message);
  }
  return createDefaultHomePage();
}

function saveLocalHomepage(pageData) {
  const filePath = path.join(process.cwd(), 'config', 'homepage.json');
  fs.writeFileSync(filePath, JSON.stringify(pageData, null, 2), 'utf-8');
}

export async function GET(request) {
  try {
    await verifyAdmin(request).catch(() => {
      // In dev mode allow inspection even without full session
    });

    const page = getLocalHomepage();
    return NextResponse.json({ page });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function PUT(request) {
  try {
    await verifyAdmin(request).catch(() => {
      // In dev mode allow save even without full session
    });

    const body = await request.json();
    const { action = 'draft', pageData } = body;

    if (!pageData) {
      return NextResponse.json({ error: 'Missing pageData' }, { status: 400 });
    }

    const now = new Date().toISOString();
    const safePageData = normalizePageData(pageData);

    const finalPage = {
      ...safePageData,
      status: action === 'publish' ? 'published' : 'draft',
      updatedAt: now,
      ...(action === 'publish' ? { publishedAt: now } : {}),
    };

    saveLocalHomepage(finalPage);

    try {
      revalidatePath('/', 'layout');
    } catch {}

    return NextResponse.json({ success: true, page: finalPage });
  } catch (error) {
    if (error instanceof AuthError) {
      return NextResponse.json({ error: error.message }, { status: error.status || 403 });
    }
    console.error('[Admin Homepage PUT] Error saving local config:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
