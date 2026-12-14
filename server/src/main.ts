import './env.js';
import { NestFactory } from '@nestjs/core';
import { AppModule, ObserveInstrument } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
  });
  const host = process.env.RAILWAY_SERVICE_ID ? '::' : '127.0.0.1';
  await app.listen(Number(process.env.PORT ?? 3001), host);
}
await bootstrap();
