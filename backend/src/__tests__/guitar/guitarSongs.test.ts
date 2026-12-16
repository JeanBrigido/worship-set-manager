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
const SONG_ID = '11111111-1111-4111-8111-111111111111';

function makeApp() {
  const app = express();
  // Mirror index.ts: the global 10kb parser skips /api/guitar.
  const jsonBody = express.json({ limit: '10kb' });
  app.use((req, res, next) => (req.path.startsWith('/api/guitar') ? next() : jsonBody(req, res, next)));
  app.use('/api/guitar', guitarRouter);
  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status((err as { status?: number }).status ?? 500).json({ error: { message: err.message } });
  });
  return app;
}

const token = (userId = USER) => `Bearer ${signToken({ userId, roles: ['musician'] })}`;

const chart = {
  v: 1,
  sections: [
    {
      name: 'Verse 1',
      lines: [
        {
          segments: [
            { chord: { degree: 1, accidental: 0, suffix: '' }, lyric: 'Amazing ' },
            { chord: { degree: 4, accidental: 0, suffix: '' }, lyric: 'grace' },
            { chord: { degree: 5, accidental: 0, suffix: '', bass: { degree: 7, accidental: 0 } }, lyric: '' },
          ],
        },
      ],
    },
  ],
};

const body = (overrides: Record<string, unknown> = {}) => ({
  title: 'Amazing Grace',
  key: 'G',
  capo: 0,
  chart,
  source: 'paste',
  clientUpdatedAt: '2026-12-13T10:00:00.000Z',
  ...overrides,
});

const stored = (overrides: Record<string, unknown> = {}) => ({
  id: SONG_ID,
  userId: USER,
  title: 'Amazing Grace',
  artist: null,
  key: 'G',
  capo: 0,
  tempo: null,
  timeSignature: null,
  chart,
  source: 'paste',
  sourceUrl: null,
  setManagerSongVersionId: null,
  kind: 'song',
  clientUpdatedAt: new Date('2026-12-13T10:00:00.000Z'),
  deletedAt: null,
  createdAt: new Date('2026-12-13T10:00:00.000Z'),
  updatedAt: new Date('2026-12-13T10:00:01.000Z'),
  ...overrides,
});

const app = makeApp();

beforeEach(() => {
  mockReset(prismaMock);
  prismaMock.user.findUnique.mockResolvedValue({ isActive: true } as never);
});

describe('auth', () => {
  it('rejects requests without a token', async () => {
    const res = await request(app).get('/api/guitar/songs');
    expect(res.status).toBe(401);
    expect(prismaMock.guitarSong.findMany).not.toHaveBeenCalled();
  });

  it('rejects inactive users', async () => {
    prismaMock.user.findUnique.mockResolvedValue({ isActive: false } as never);
    const res = await request(app).get('/api/guitar/songs').set('Authorization', token());
    expect(res.status).toBe(401);
  });
});

describe('GET /api/guitar/songs', () => {
  it('lists only live songs for the signed-in user on first sync', async () => {
    prismaMock.guitarSong.findMany.mockResolvedValue([stored()] as never);
    const res = await request(app).get('/api/guitar/songs').set('Authorization', token());
    expect(res.status).toBe(200);
    expect(res.body.data.songs).toHaveLength(1);
    expect(typeof res.body.data.serverTime).toBe('string');
    expect(prismaMock.guitarSong.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: USER, deletedAt: null } })
    );
  });

  it('returns changes since a cursor, deleted songs included', async () => {
    prismaMock.guitarSong.findMany.mockResolvedValue([] as never);
    const since = '2026-12-01T00:00:00.000Z';
    const res = await request(app).get(`/api/guitar/songs?since=${since}`).set('Authorization', token());
    expect(res.status).toBe(200);
    expect(prismaMock.guitarSong.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: USER, updatedAt: { gt: new Date(since) } } })
    );
  });

  it('rejects a bad cursor', async () => {
    const res = await request(app).get('/api/guitar/songs?since=yesterday').set('Authorization', token());
    expect(res.status).toBe(400);
  });
});

describe('PUT /api/guitar/songs/:id', () => {
  it('creates a new song with the device id', async () => {
    prismaMock.guitarSong.findUnique.mockResolvedValue(null);
    prismaMock.guitarSong.upsert.mockResolvedValue(stored() as never);
    const res = await request(app).put(`/api/guitar/songs/${SONG_ID}`).set('Authorization', token()).send(body());
    expect(res.status).toBe(201);
    expect(res.body.data.applied).toBe(true);
    const call = prismaMock.guitarSong.upsert.mock.calls[0]![0];
    expect(call.where).toEqual({ id: SONG_ID });
    expect(call.create).toMatchObject({ id: SONG_ID, userId: USER, title: 'Amazing Grace', key: 'G', source: 'paste' });
  });

  it('keeps a part played twice and a pasted tab', async () => {
    prismaMock.guitarSong.findUnique.mockResolvedValue(null);
    prismaMock.guitarSong.upsert.mockResolvedValue(stored() as never);
    const section = {
      name: 'Intro',
      repeat: 2,
      tab: [{ line: 0, shapes: 'C', rows: ['E-----3---', 'B---1-----'] }],
      lines: [{ segments: [{ chord: { degree: 1, accidental: 0, suffix: '' }, lyric: '' }] }],
    };
    const res = await request(app)
      .put(`/api/guitar/songs/${SONG_ID}`)
      .set('Authorization', token())
      .send(body({ chart: { v: 1, sections: [section] } }));
    expect(res.status).toBe(201);
    const saved = prismaMock.guitarSong.upsert.mock.calls[0]![0].create.chart as { sections: unknown[] };
    expect(saved.sections[0]).toEqual(section);
  });

  it('accepts charts larger than the global 10kb limit', async () => {
    prismaMock.guitarSong.findUnique.mockResolvedValue(null);
    prismaMock.guitarSong.upsert.mockResolvedValue(stored() as never);
    const line = { segments: Array.from({ length: 10 }, () => ({ chord: { degree: 1, accidental: 0, suffix: '' }, lyric: 'x'.repeat(100) })) };
    const big = { v: 1, sections: Array.from({ length: 4 }, (_, i) => ({ name: `Verse ${i + 1}`, lines: Array.from({ length: 8 }, () => line) })) };
    expect(JSON.stringify(big).length).toBeGreaterThan(10 * 1024);
    const res = await request(app).put(`/api/guitar/songs/${SONG_ID}`).set('Authorization', token()).send(body({ chart: big }));
    expect(res.status).toBe(201);
  });

  it('keeps the newer stored copy when the incoming edit is older', async () => {
    const newer = stored({ clientUpdatedAt: new Date('2026-12-13T12:00:00.000Z'), title: 'Newer title' });
    prismaMock.guitarSong.findUnique.mockResolvedValue(newer as never);
    const res = await request(app).put(`/api/guitar/songs/${SONG_ID}`).set('Authorization', token()).send(body());
    expect(res.status).toBe(200);
    expect(res.body.data.applied).toBe(false);
    expect(res.body.data.song.title).toBe('Newer title');
    expect(prismaMock.guitarSong.upsert).not.toHaveBeenCalled();
  });

  it('updates and un-deletes when the incoming edit is newer', async () => {
    prismaMock.guitarSong.findUnique.mockResolvedValue(stored({ deletedAt: new Date() }) as never);
    prismaMock.guitarSong.upsert.mockResolvedValue(stored() as never);
    const res = await request(app)
      .put(`/api/guitar/songs/${SONG_ID}`)
      .set('Authorization', token())
      .send(body({ clientUpdatedAt: '2026-12-13T11:00:00.000Z', capo: 2 }));
    expect(res.status).toBe(200);
    expect(prismaMock.guitarSong.upsert.mock.calls[0]![0].update).toMatchObject({ capo: 2, deletedAt: null });
  });

  it("will not touch another user's song", async () => {
    prismaMock.guitarSong.findUnique.mockResolvedValue(stored({ userId: OTHER }) as never);
    const res = await request(app).put(`/api/guitar/songs/${SONG_ID}`).set('Authorization', token()).send(body());
    expect(res.status).toBe(404);
    expect(prismaMock.guitarSong.upsert).not.toHaveBeenCalled();
  });

  it.each([
    ['a missing title', { title: '' }],
    ['a bad key', { key: 'H' }],
    ['a capo past 11', { capo: 12 }],
    ['an unknown source', { source: 'scraper' }],
    ['a degree outside 1-7', { chart: { v: 1, sections: [{ name: 'V', lines: [{ segments: [{ chord: { degree: 8, accidental: 0, suffix: '' }, lyric: '' }] }] }] } }],
    ['a chart without a version', { chart: { sections: [] } }],
  ])('rejects %s', async (_label, overrides) => {
    const res = await request(app).put(`/api/guitar/songs/${SONG_ID}`).set('Authorization', token()).send(body(overrides));
    expect(res.status).toBe(400);
    expect(prismaMock.guitarSong.upsert).not.toHaveBeenCalled();
  });

  it('rejects an id that is not a UUID', async () => {
    const res = await request(app).put('/api/guitar/songs/not-a-uuid').set('Authorization', token()).send(body());
    expect(res.status).toBe(400);
  });
});

describe('DELETE /api/guitar/songs/:id', () => {
  it('soft-deletes the song', async () => {
    prismaMock.guitarSong.findUnique.mockResolvedValue(stored() as never);
    prismaMock.guitarSong.update.mockResolvedValue(stored({ deletedAt: new Date() }) as never);
    const res = await request(app)
      .delete(`/api/guitar/songs/${SONG_ID}`)
      .set('Authorization', token())
      .send({ clientUpdatedAt: '2026-12-13T11:00:00.000Z' });
    expect(res.status).toBe(200);
    expect(res.body.data.applied).toBe(true);
    expect(prismaMock.guitarSong.update.mock.calls[0]![0].data).toMatchObject({ deletedAt: expect.any(Date) });
    expect(prismaMock.guitarSong.delete).not.toHaveBeenCalled();
  });

  it('ignores a delete older than the last edit', async () => {
    prismaMock.guitarSong.findUnique.mockResolvedValue(stored({ clientUpdatedAt: new Date('2026-12-13T12:00:00.000Z') }) as never);
    const res = await request(app)
      .delete(`/api/guitar/songs/${SONG_ID}`)
      .set('Authorization', token())
      .send({ clientUpdatedAt: '2026-12-13T11:00:00.000Z' });
    expect(res.body.data.applied).toBe(false);
    expect(prismaMock.guitarSong.update).not.toHaveBeenCalled();
  });

  it("returns 404 for another user's song", async () => {
    prismaMock.guitarSong.findUnique.mockResolvedValue(stored({ userId: OTHER }) as never);
    const res = await request(app).delete(`/api/guitar/songs/${SONG_ID}`).set('Authorization', token());
    expect(res.status).toBe(404);
  });
});
