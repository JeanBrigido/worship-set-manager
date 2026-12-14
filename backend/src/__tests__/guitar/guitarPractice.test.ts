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
const OTHER = '00000000-0000-4000-8000-000000000002';
const ENTRY_ID = '22222222-2222-4222-8222-222222222222';

function makeApp() {
  const app = express();
  app.use('/api/guitar', guitarRouter);
  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ error: { message: err.message } });
  });
  return app;
}

const token = (userId = USER) => `Bearer ${signToken({ userId, roles: ['musician'] })}`;

const entryBody = (overrides: Record<string, unknown> = {}) => ({
  kind: 'looper',
  startedAt: '2026-12-14T09:00:00.000Z',
  seconds: 240,
  details: { key: 'A', progression: '1 5 6m 4', bpm: 76 },
  clientUpdatedAt: '2026-12-14T09:04:00.000Z',
  ...overrides,
});

const storedEntry = (overrides: Record<string, unknown> = {}) => ({
  id: ENTRY_ID,
  userId: USER,
  kind: 'looper',
  startedAt: new Date('2026-12-14T09:00:00.000Z'),
  seconds: 240,
  details: {},
  clientUpdatedAt: new Date('2026-12-14T09:04:00.000Z'),
  deletedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

const stat = { box: 2, due: 1797300000000, seen: 4, correct: 3, avgMs: 1800, last: 1797290000000 };

beforeEach(() => {
  mockReset(prismaMock);
  // The auth middleware checks the account is still active.
  prismaMock.user.findUnique.mockResolvedValue({ isActive: true } as never);
});

describe('practice log', () => {
  it('needs a signed-in user', async () => {
    const res = await request(makeApp()).get('/api/guitar/practice');
    expect(res.status).toBe(401);
  });

  it('lists only the user’s live entries on a first sync', async () => {
    prismaMock.guitarPracticeEntry.findMany.mockResolvedValue([storedEntry()] as never);
    const res = await request(makeApp()).get('/api/guitar/practice').set('Authorization', token());
    expect(res.status).toBe(200);
    expect(res.body.data.entries).toHaveLength(1);
    expect(prismaMock.guitarPracticeEntry.findMany.mock.calls[0]![0]!.where).toEqual({ userId: USER, deletedAt: null });
  });

  it('lists changes since a cursor, including deletions', async () => {
    prismaMock.guitarPracticeEntry.findMany.mockResolvedValue([] as never);
    await request(makeApp()).get('/api/guitar/practice?since=2026-12-01T00:00:00.000Z').set('Authorization', token());
    expect(prismaMock.guitarPracticeEntry.findMany.mock.calls[0]![0]!.where).toEqual({
      userId: USER,
      updatedAt: { gt: new Date('2026-12-01T00:00:00.000Z') },
    });
  });

  it('creates an entry with the device id', async () => {
    prismaMock.guitarPracticeEntry.findUnique.mockResolvedValue(null);
    prismaMock.guitarPracticeEntry.upsert.mockResolvedValue(storedEntry() as never);
    const res = await request(makeApp()).put(`/api/guitar/practice/${ENTRY_ID}`).set('Authorization', token()).send(entryBody());
    expect(res.status).toBe(201);
    const args = prismaMock.guitarPracticeEntry.upsert.mock.calls[0]![0]!;
    expect(args.create).toMatchObject({ id: ENTRY_ID, userId: USER, kind: 'looper', seconds: 240 });
  });

  it('keeps the newer copy', async () => {
    prismaMock.guitarPracticeEntry.findUnique.mockResolvedValue(
      storedEntry({ clientUpdatedAt: new Date('2026-12-14T10:00:00.000Z') }) as never,
    );
    const res = await request(makeApp()).put(`/api/guitar/practice/${ENTRY_ID}`).set('Authorization', token()).send(entryBody());
    expect(res.body.data.applied).toBe(false);
    expect(prismaMock.guitarPracticeEntry.upsert).not.toHaveBeenCalled();
  });

  it('won’t touch another user’s entry', async () => {
    prismaMock.guitarPracticeEntry.findUnique.mockResolvedValue(storedEntry({ userId: OTHER }) as never);
    const res = await request(makeApp()).put(`/api/guitar/practice/${ENTRY_ID}`).set('Authorization', token()).send(entryBody());
    expect(res.status).toBe(404);
  });

  it('rejects bad input', async () => {
    const app = makeApp();
    const put = (b: unknown, id = ENTRY_ID) => request(app).put(`/api/guitar/practice/${id}`).set('Authorization', token()).send(b as object);
    expect((await put(entryBody(), 'nope')).status).toBe(400);
    expect((await put(entryBody({ kind: 'karaoke' }))).status).toBe(400);
    expect((await put(entryBody({ seconds: -1 }))).status).toBe(400);
    expect((await put(entryBody({ details: { blob: 'x'.repeat(9000) } }))).status).toBe(400);
  });
});

describe('drill stats', () => {
  it('upserts newer items and skips older ones', async () => {
    prismaMock.$transaction.mockImplementation(((fn: (tx: unknown) => unknown) => fn(prismaMock)) as never);
    prismaMock.guitarDrillStat.findMany.mockResolvedValue([
      { userId: USER, itemId: 'fret:n:0:5', stat, clientUpdatedAt: new Date('2026-12-14T12:00:00.000Z'), updatedAt: new Date() },
    ] as never);
    prismaMock.guitarDrillStat.upsert.mockImplementation(((args: { create: Record<string, unknown> }) =>
      Promise.resolve({ ...args.create, updatedAt: new Date() })) as never);

    const res = await request(makeApp())
      .put('/api/guitar/drill-stats')
      .set('Authorization', token())
      .send({
        stats: [
          { itemId: 'fret:n:0:5', stat, clientUpdatedAt: '2026-12-14T11:00:00.000Z' },
          { itemId: 'fret:n:1:7', stat, clientUpdatedAt: '2026-12-14T11:00:00.000Z' },
        ],
      });
    expect(res.status).toBe(200);
    expect(prismaMock.guitarDrillStat.upsert).toHaveBeenCalledTimes(1);
    expect(prismaMock.guitarDrillStat.upsert.mock.calls[0]![0]!.where).toEqual({
      userId_itemId: { userId: USER, itemId: 'fret:n:1:7' },
    });
    expect(res.body.data.stats.map((s: { itemId: string }) => s.itemId)).toEqual(['fret:n:0:5', 'fret:n:1:7']);
  });

  it('scopes reads to the user and rejects bad batches', async () => {
    prismaMock.guitarDrillStat.findMany.mockResolvedValue([] as never);
    await request(makeApp()).get('/api/guitar/drill-stats').set('Authorization', token());
    expect(prismaMock.guitarDrillStat.findMany.mock.calls[0]![0]!.where).toEqual({ userId: USER });

    const put = (b: unknown) => request(makeApp()).put('/api/guitar/drill-stats').set('Authorization', token()).send(b as object);
    expect((await put({ stats: [] })).status).toBe(400);
    expect((await put({ stats: [{ itemId: 'bad id!', stat, clientUpdatedAt: '2026-12-14T11:00:00Z' }] })).status).toBe(400);
    expect((await put({ stats: [{ itemId: 'x', stat: { ...stat, box: -1 }, clientUpdatedAt: '2026-12-14T11:00:00Z' }] })).status).toBe(400);
  });
});
