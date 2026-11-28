import { Controller, Get } from '@nestjs/common';
import { ActivityService } from './activity.service.js';
import type { ActivityDto } from './dto/activity.dto.js';

@Controller('activity')
export class ActivityController {
  constructor(private readonly activity: ActivityService) {}

  @Get()
  getActivity(): Promise<ActivityDto> {
    return this.activity.getActivity();
  }
}
