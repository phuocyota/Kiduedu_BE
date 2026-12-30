import 'reflect-metadata';
import type { NextFunction, Request, Response } from 'express';
import type { Repository } from 'typeorm';
import type { PageView } from './entities/page-view.entity';
import { TrackingMiddleware } from './tracking.middleware';
import { skipPageView } from './tracking.rules';

describe('skipPageView', () => {
  it('bỏ qua POST /tracking/clicks và /tracking/visits', () => {
    expect(skipPageView('POST', '/tracking/clicks')).toBe(true);
    expect(skipPageView('POST', '/tracking/visits')).toBe(true);
    expect(skipPageView('post', '/tracking/visits/')).toBe(true);
    expect(skipPageView('POST', '/tracking/clicks?x=1')).toBe(true);
  });

  it('vẫn ghi các request khác', () => {
    expect(skipPageView('GET', '/tracking/clicks')).toBe(false);
    expect(skipPageView('GET', '/tracking/visitors')).toBe(false);
    expect(skipPageView('GET', '/tracking/report/overview')).toBe(false);
    expect(skipPageView('POST', '/tracking/clicks/extra')).toBe(false);
    expect(skipPageView('POST', '/orders')).toBe(false);
    expect(skipPageView('GET', '/products?page=1')).toBe(false);
  });
});

describe('TrackingMiddleware', () => {
  const setup = () => {
    const saved: unknown[] = [];
    const repo = {
      save: (row: unknown) => {
        saved.push(row);
        return Promise.resolve(row);
      },
    } as unknown as Repository<PageView>;
    let nextCalls = 0;
    const next: NextFunction = () => {
      nextCalls += 1;
    };
    const run = (method: string, originalUrl: string) =>
      new TrackingMiddleware(repo).use(
        {
          method,
          originalUrl,
          ip: '1.2.3.4',
          headers: { 'user-agent': 'Mozilla/5.0' },
        } as unknown as Request,
        {} as Response,
        next,
      );
    return { saved, run, nextCalls: () => nextCalls };
  };

  it('không ghi page_views cho POST tracking của trang bán hàng', async () => {
    const t = setup();
    await t.run('POST', '/tracking/clicks');
    await t.run('POST', '/tracking/visits');
    expect(t.saved).toHaveLength(0);
    expect(t.nextCalls()).toBe(2);
  });

  it('vẫn ghi page_views cho request khác', async () => {
    const t = setup();
    await t.run('GET', '/products?page=1');
    await t.run('GET', '/tracking/visitors');
    expect(t.saved).toHaveLength(2);
    expect(t.saved[0]).toMatchObject({ path: '/products?page=1', ip: '1.2.3.4' });
    expect(t.nextCalls()).toBe(2);
  });
});
