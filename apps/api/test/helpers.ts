import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import type { AddressInfo } from 'node:net';
import { AppModule } from '../src/app.module.js';
import { loadConfig } from '../src/config.js';
import { migrate } from '../src/db/migrate.js';
import { seed } from '../src/db/seed.js';

export const ADMIN_URL = process.env.DATABASE_ADMIN_URL ?? 'postgres://epod:epod@localhost:5432/epod';
export const APP_URL = process.env.DATABASE_URL ?? 'postgres://epod_app:epod_app@localhost:5432/epod';

export async function resetDb() {
  await migrate(ADMIN_URL, () => undefined);
  return seed(ADMIN_URL);
}

export async function startApi(): Promise<{ app: INestApplication; url: string }> {
  const app = await NestFactory.create(AppModule.forRoot(loadConfig({ ...process.env, DATABASE_URL: APP_URL })), {
    logger: false,
  });
  await app.listen(0);
  const { port } = app.getHttpServer().address() as AddressInfo;
  return { app, url: `http://127.0.0.1:${port}` };
}

export function client(base: string, token?: string) {
  return async (method: string, path: string, body?: unknown) => {
    const res = await fetch(base + path, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : undefined };
  };
}
