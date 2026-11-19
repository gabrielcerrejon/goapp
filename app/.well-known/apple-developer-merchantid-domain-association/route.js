import fs from 'fs';
import path from 'path';

export const dynamic = 'force-static';

export async function GET() {
  try {
    const filePath = path.join(process.cwd(), 'public', '.well-known', 'apple-developer-merchantid-domain-association');
    if (!fs.existsSync(filePath)) {
      return new Response('Not found', { status: 404 });
    }
    const content = fs.readFileSync(filePath, 'utf8');
    return new Response(content, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=86400',
      },
    });
  } catch (err) {
    return new Response('Error loading domain association file', { status: 500 });
  }
}
