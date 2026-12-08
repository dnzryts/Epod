import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { create } from 'zustand';
import type { TenantChoice } from '@epod/shared';

const KEY = 'epod.session';

interface Session {
  token: string | null;
  tenant: TenantChoice | null;
  ready: boolean;
  load: () => Promise<void>;
  signIn: (token: string, tenant: TenantChoice) => Promise<void>;
  signOut: () => Promise<void>;
}

// SecureStore is native-only; the web build (used for quick checks) keeps the session in memory.
const store = {
  get: () => (Platform.OS === 'web' ? Promise.resolve(null) : SecureStore.getItemAsync(KEY)),
  set: (v: string) => (Platform.OS === 'web' ? Promise.resolve() : SecureStore.setItemAsync(KEY, v)),
  clear: () => (Platform.OS === 'web' ? Promise.resolve() : SecureStore.deleteItemAsync(KEY)),
};

export const useSession = create<Session>((set) => ({
  token: null,
  tenant: null,
  ready: false,
  load: async () => {
    const raw = await store.get();
    const saved = raw ? (JSON.parse(raw) as Pick<Session, 'token' | 'tenant'>) : null;
    set({ token: saved?.token ?? null, tenant: saved?.tenant ?? null, ready: true });
  },
  signIn: async (token, tenant) => {
    await store.set(JSON.stringify({ token, tenant }));
    set({ token, tenant });
  },
  signOut: async () => {
    await store.clear();
    set({ token: null, tenant: null });
  },
}));
