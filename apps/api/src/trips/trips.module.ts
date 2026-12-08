import { Module } from '@nestjs/common';
import { TripsController } from './trips.controller.js';

@Module({ controllers: [TripsController] })
export class TripsModule {}
