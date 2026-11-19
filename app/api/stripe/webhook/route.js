import {
  POST as handleWebhooksPost,
  GET as handleWebhooksGet,
  HEAD as handleWebhooksHead,
} from '../webhooks/route';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request) {
  return handleWebhooksPost(request);
}

export async function GET(request) {
  return handleWebhooksGet(request);
}

export async function HEAD(request) {
  return handleWebhooksHead(request);
}
