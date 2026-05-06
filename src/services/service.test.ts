import { describe, it, expect } from 'vitest';

describe('Basic Integration Test', () => {
  it('should pass to verify CI pipeline', () => {
    expect(1 + 1).toBe(2);
  });
});
