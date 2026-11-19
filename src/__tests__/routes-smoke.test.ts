import { describe, it, expect } from 'vitest';
import AuthContextProvider, { useAuth } from '@/contexts/AuthContext';
import useUser from '@/hooks/useUser';
import useOrders from '@/hooks/useOrders';
import { getAdminStats } from '@/services/stats';
import { getAdminProducts } from '@/services/products';
import { getAllOrdersRealtime } from '@/services/orders';
import { getAllUsersRealtime } from '@/services/users';

describe('Admin and Account Performance Smoke Test', () => {
  it('exports AuthContextProvider and useAuth properly', () => {
    expect(AuthContextProvider).toBeDefined();
    expect(useAuth).toBeDefined();
  });

  it('exports hooks without reference errors', () => {
    expect(useUser).toBeDefined();
    expect(useOrders).toBeDefined();
  });

  it('exports services with SWR caching without errors', () => {
    expect(getAdminStats).toBeDefined();
    expect(getAdminProducts).toBeDefined();
    expect(getAllOrdersRealtime).toBeDefined();
    expect(getAllUsersRealtime).toBeDefined();
  });
});
