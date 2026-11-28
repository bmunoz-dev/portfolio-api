import { parseCorsOrigins } from './configuration.js';

describe('parseCorsOrigins', () => {
  it('splits on commas and trims whitespace', () => {
    expect(
      parseCorsOrigins(
        ' https://a.dev ,https://b.dev,  http://localhost:3000 ',
      ),
    ).toEqual(['https://a.dev', 'https://b.dev', 'http://localhost:3000']);
  });

  it('drops empty entries', () => {
    expect(parseCorsOrigins('https://a.dev,, ,')).toEqual(['https://a.dev']);
  });
});
