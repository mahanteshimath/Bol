import { describe, expect, it, vi } from 'vitest';

const limit = vi.fn();
vi.mock('./shared/backend', async (orig) => {
  const actual = await orig<typeof import('./shared/backend')>();
  return {
    ...actual,
    db: () => ({ from: () => ({ select: () => ({ limit }) }) }),
  };
});

const { app } = await import('./app');

describe('GET /api/health', () => {
  it('returns 200 ok with no-store when the database answers', async () => {
    limit.mockResolvedValueOnce({ data: [], error: null });
    const res = await app.request('/api/health');
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ ok: true });
  });

  it('returns 500 when the database fails', async () => {
    limit.mockResolvedValueOnce({ data: null, error: { message: 'paused' } });
    const res = await app.request('/api/health');
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'FAILED' });
  });
});
