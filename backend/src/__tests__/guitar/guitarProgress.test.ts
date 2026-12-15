import express from 'express';
import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import { mockDeep, mockReset, DeepMockProxy } from 'jest-mock-extended';
import { signToken } from '../../utils/jwt';

const prismaMock: DeepMockProxy<PrismaClient> = mockDeep<PrismaClient>();
jest.mock('../../prisma', () => ({ __esModule: true, default: prismaMock }));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const guitarRouter = require('../../routes/guitar').default;

const USER = '00000000-0000-4000-8000-000000000001';

function makeApp() {
  const app = express();
  app.use('/api/guitar', guitarRouter);
  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ error: { message: err.message } });
  });
  return app;
}

const token = (userId = USER) => `Bearer ${signToken({ userId, roles: ['musician'] })}`;

beforeEach(() => {
  mockReset(prismaMock);
  prismaMock.user.findUnique.mockResolvedValue({ isActive: true } as never);
});

describe('progress', () => {
  it('needs a signed-in user', async () => {
    expect((await request(makeApp()).get('/api/guitar/progress')).status).toBe(401);
  });

  it('lists the user’s values, all or since a time', async () => {
    prismaMock.guitarProgress.findMany.mockResolvedValue([] as never);
    const all = await request(makeApp()).get('/api/guitar/progress').set('Authorization', token());
    expect(all.status).toBe(200);
    expect(prismaMock.guitarProgress.findMany.mock.calls[0]![0]!.where).toEqual({ userId: USER });
    expect(typeof all.body.data.serverTime).toBe('string');

    await request(makeApp()).get('/api/guitar/progress?since=2026-12-15T10:00:00.000Z').set('Authorization', token());
    expect(prismaMock.guitarProgress.findMany.mock.calls[1]![0]!.where).toEqual({
      userId: USER,
      updatedAt: { gt: new Date('2026-12-15T10:00:00.000Z') },
    });
  });

  it('keeps the newer edit of each key', async () => {
    prismaMock.$transaction.mockImplementation(((fn: (tx: unknown) => unknown) => fn(prismaMock)) as never);
    const newer = { userId: USER, key: 'gtr-start-v1', value: 'level1', clientUpdatedAt: new Date('2026-12-15T12:00:00.000Z'), updatedAt: new Date() };
    prismaMock.guitarProgress.findMany.mockResolvedValue([newer] as never);
    prismaMock.guitarProgress.upsert.mockImplementation(((args: { create: Record<string, unknown> }) =>
      Promise.resolve({ ...args.create, updatedAt: new Date() })) as never);

    const res = await request(makeApp())
      .put('/api/guitar/progress')
      .set('Authorization', token())
      .send({
        items: [
          { key: 'gtr-start-v1', value: 'placed', clientUpdatedAt: '2026-12-15T11:00:00.000Z' },
          { key: 'wsm-guitar-course-done', value: ['intro-1'], clientUpdatedAt: '2026-12-15T11:00:00.000Z' },
        ],
      });
    expect(res.status).toBe(200);
    expect(prismaMock.guitarProgress.upsert).toHaveBeenCalledTimes(1);
    expect(prismaMock.guitarProgress.upsert.mock.calls[0]![0]!.where).toEqual({
      userId_key: { userId: USER, key: 'wsm-guitar-course-done' },
    });
    const items = res.body.data.items as { key: string; value: unknown }[];
    expect(items.map((i) => [i.key, i.value])).toEqual([
      ['gtr-start-v1', 'level1'],
      ['wsm-guitar-course-done', ['intro-1']],
    ]);
  });

  it('rejects unknown keys, missing values and empty batches', async () => {
    const put = (b: unknown) => request(makeApp()).put('/api/guitar/progress').set('Authorization', token()).send(b as object);
    const at = '2026-12-15T11:00:00Z';
    expect((await put({ items: [] })).status).toBe(400);
    expect((await put({ items: [{ key: 'gtr-latency-v1', value: 120, clientUpdatedAt: at }] })).status).toBe(400);
    expect((await put({ items: [{ key: 'gtr-start-v1', clientUpdatedAt: at }] })).status).toBe(400);
    expect((await put({ items: [{ key: 'gtr-heard-v1', value: 'x'.repeat(200_001), clientUpdatedAt: at }] })).status).toBe(400);
  });
});
