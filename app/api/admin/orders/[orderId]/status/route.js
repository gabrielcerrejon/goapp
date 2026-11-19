import { PUT as handleAdminOrderPut } from '../route';

export async function PUT(request, context) {
  return handleAdminOrderPut(request, context);
}
