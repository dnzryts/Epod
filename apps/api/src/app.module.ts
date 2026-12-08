import { DynamicModule, Global, Module } from '@nestjs/common';
import { AuthModule } from './auth/auth.module.js';
import { APP_CONFIG, type AppConfig, loadConfig } from './config.js';
import { DbModule } from './db/db.module.js';
import { DepotsModule } from './depots/depots.module.js';
import { HealthController } from './health.controller.js';
import { TripsModule } from './trips/trips.module.js';

@Global()
@Module({})
class ConfigModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: ConfigModule,
      providers: [{ provide: APP_CONFIG, useValue: config }],
      exports: [APP_CONFIG],
    };
  }
}

@Module({})
export class AppModule {
  static forRoot(config: AppConfig = loadConfig()): DynamicModule {
    return {
      module: AppModule,
      imports: [ConfigModule.forRoot(config), DbModule, AuthModule, TripsModule, DepotsModule],
      controllers: [HealthController],
    };
  }
}
