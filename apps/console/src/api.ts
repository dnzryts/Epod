import type { DepotDto, LoginResponse, MeResponse, TripDetailDto, TripDto } from '@epod/shared';

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';
const TOKEN_KEY = 'epod.token';

export const tokenStore = {
  get: () => sessionStorage.getItem(TOKEN_KEY),
  set: (t: string) => sessionStorage.setItem(TOKEN_KEY, t),
  clear: () => sessionStorage.removeItem(TOKEN_KEY),
};

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const token = tokenStore.get();
  const res = await fetch(BASE_URL + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => undefined);
  if (!res.ok) throw new Error(data?.message ?? `Request failed (${res.status})`);
  return data as T;
}

export const api = {
  login: (email: string, password: string) => request<LoginResponse>('POST', '/auth/login', { email, password }),
  selectTenant: (selectionToken: string, tenantId: string) =>
    request<LoginResponse>('POST', '/auth/select-tenant', { selectionToken, tenantId }),
  me: () => request<MeResponse>('GET', '/me'),
  trips: () => request<TripDto[]>('GET', '/trips'),
  trip: (id: string) => request<TripDetailDto>('GET', `/trips/${id}`),
  depots: () => request<DepotDto[]>('GET', '/depots'),
};
