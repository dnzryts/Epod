import { Module } from '@nestjs/common';
import { DepotsController } from './depots.controller.js';

@Module({ controllers: [DepotsController] })
export class DepotsModule {}
