import { NextResponse } from 'next/server';
import { adminDB, isFirebaseAdminConfigured } from '@/lib/firebase/admin';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';
import { verifyCalendarFeedSignature } from '@/lib/calendar/icsAuth';
import { buildIcsCalendarFeed } from '@/lib/calendar/twoWaySync';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const uid = String(searchParams.get('uid') || '').trim();
    const sig = String(searchParams.get('sig') || '').trim();

    if (!uid || !verifyCalendarFeedSignature(uid, sig)) {
      return new NextResponse('Enlace de suscripción inválido o no autorizado.', {
        status: 403,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }

    let tasks = [];
    if (isDevMode() || !isFirebaseAdminConfigured()) {
      tasks = devAdapter.getCollectionArray(`tasks_${uid}`);
    } else {
      const snap = await adminDB
        .collection('users')
        .doc(uid)
        .collection('tasks')
        .limit(100)
        .get();
      tasks = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }

    const icsBody = buildIcsCalendarFeed(tasks, 'You Got This · Agenda');
    return new NextResponse(icsBody, {
      status: 200,
      headers: {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': 'inline; filename="yougotthis.ics"',
        'Cache-Control': 'no-store, private',
      },
    });
  } catch (err) {
    return new NextResponse(err?.message || 'Error generando feed .ics', {
      status: 500,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}
