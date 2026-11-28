import {
  DynamicModule,
  Inject,
  Module,
  OnModuleInit,
  Type,
} from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import {
  HEALTH_INDICATORS,
  type HealthIndicator,
} from '../common/health/health-indicator.js';
import { StatusController } from './status.controller.js';
import { StatusService } from './status.service.js';

const INDICATOR_CLASSES = Symbol('INDICATOR_CLASSES');

@Module({})
export class StatusModule implements OnModuleInit {
  constructor(
    private readonly moduleRef: ModuleRef,
    @Inject(INDICATOR_CLASSES)
    private readonly classes: Type<HealthIndicator>[],
    @Inject(HEALTH_INDICATORS) private readonly indicators: HealthIndicator[],
  ) {}

  /**
   * The indicator classes only need to be provided by some module of the app
   * (e.g. DatabaseModule); StatusModule does not have to import it. They are
   * resolved in onModuleInit, once every module has been instantiated: asking
   * earlier would return a not-yet-constructed instance.
   */
  static forRoot(indicators: Type<HealthIndicator>[]): DynamicModule {
    return {
      module: StatusModule,
      controllers: [StatusController],
      providers: [
        StatusService,
        { provide: INDICATOR_CLASSES, useValue: indicators },
        { provide: HEALTH_INDICATORS, useFactory: () => [] },
      ],
    };
  }

  onModuleInit() {
    this.indicators.push(
      ...this.classes.map((cls) => this.moduleRef.get(cls, { strict: false })),
    );
  }
}
