import { describe, expect, it } from 'vitest';
import * as route from './route';
import { allowedMethods } from '@/lib/bff-allowlist';

describe('BFF route exports', () => {
  it.each(allowedMethods())('exports a handler for every allowlisted method (%s)', (method) => {
    expect(typeof (route as Record<string, unknown>)[method]).toBe('function');
  });
});
