import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';

// `supertest/types` is not resolvable as a subpath under ESM resolution, so the
// server type is derived from supertest's own call signature instead.
type App = Parameters<typeof request>[0];

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('serves GET /health with security headers', async () => {
    const response = await request(app.getHttpServer())
      .get('/health')
      .set('Sec-Fetch-Site', 'cross-site')
      .expect(200)
      .expect('X-Content-Type-Options', 'nosniff')
      .expect({ status: 'ok' });
    expect(response.headers).not.toHaveProperty('x-powered-by');
  });

  it('rejects cross-site writes before routing', () => {
    return request(app.getHttpServer())
      .post('/')
      .set('Sec-Fetch-Site', 'cross-site')
      .expect(403)
      .expect('X-Content-Type-Options', 'nosniff');
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Hello World!');
  });
});
