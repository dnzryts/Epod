import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { loadConfig } from './config.js';

async function bootstrap() {
  const config = loadConfig();
  const app = await NestFactory.create(AppModule.forRoot(config));
  app.enableCors(); // TODO: restrict to console origins per environment
  app.enableShutdownHooks();
  await app.listen(config.port);
  console.log(`Epod API listening on http://localhost:${config.port}`);
}

bootstrap();
