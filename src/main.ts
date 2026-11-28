import { ConfigService } from '@nestjs/config';
import { createApp } from './bootstrap.js';

async function bootstrap() {
  const app = await createApp();
  app.enableShutdownHooks();
  await app.listen(app.get(ConfigService).getOrThrow<number>('PORT'));
}
await bootstrap();
