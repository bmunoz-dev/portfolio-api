import { contributionLevel } from './contribution-level.js';

describe('contributionLevel', () => {
  it.each([
    [0, 0],
    [1, 1],
    [2, 1],
    [3, 2],
    [5, 2],
    [6, 3],
    [9, 3],
    [10, 4],
    [42, 4],
  ])('count %i → level %i', (c, l) => {
    expect(contributionLevel(c)).toBe(l);
  });
});
