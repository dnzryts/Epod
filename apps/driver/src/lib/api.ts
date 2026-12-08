import type { LoginResponse, OtpRequestResponse, TripDetailDto, TripDto } from '@epod/shared';
import { useSession } from './session';

// On a phone, set EXPO_PUBLIC_API_URL to your computer's LAN address.
const BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const token = useSession.getState().token;
  const res = await fetch(BASE_URL + path, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 401 && token) await useSession.getState().signOut();
  const data = await res.json().catch(() => undefined);
  if (!res.ok) throw new ApiError(res.status, data?.message ?? `Request failed (${res.status})`);
  return data as T;
}

export const api = {
  requestOtp: (phone: string) => request<OtpRequestResponse>('POST', '/auth/otp/request', { phone }),
  verifyOtp: (phone: string, code: string, tenantId?: string) =>
    request<LoginResponse>('POST', '/auth/otp/verify', { phone, code, tenantId }),
  selectTenant: (selectionToken: string, tenantId: string) =>
    request<LoginResponse>('POST', '/auth/select-tenant', { selectionToken, tenantId }),
  trips: (date?: string) => request<TripDto[]>('GET', `/trips${date ? `?date=${date}` : ''}`),
  trip: (id: string) => request<TripDetailDto>('GET', `/trips/${id}`),
};
