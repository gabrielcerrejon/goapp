import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { createDefaultHomePage } from '@/lib/builder/schema';
import { normalizePageData } from '@/lib/builder/viewport';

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
    console.warn('[GET /api/homepage] Notice reading config/homepage.json:', err?.message);
  }
  return createDefaultHomePage();
}

export async function GET() {
  try {
    const page = getLocalHomepage();
    return NextResponse.json(
      { page },
      {
        headers: {
          'Cache-Control': 'public, max-age=0, s-maxage=0, must-revalidate',
        },
      }
    );
  } catch (error) {
    console.warn('[GET /api/homepage] Fallback to default homepage:', error?.message);
    return NextResponse.json({ page: createDefaultHomePage() });
  }
}
