import { describe, it, expect } from 'vitest';
import { parseLocation } from '../src/lib/location';

describe('parseLocation', () => {
  it('reads a GeoJSON Point as written by the Decap map widget (lng, lat order)', () => {
    expect(parseLocation('{"type":"Point","coordinates":[35.23,31.78]}')).toEqual({ lat: 31.78, lng: 35.23 });
  });
  it('throws on malformed input', () => {
    expect(() => parseLocation('{}')).toThrow();
    expect(() => parseLocation('not json')).toThrow();
    expect(() => parseLocation('{"type":"Point","coordinates":[35.23]}')).toThrow();
  });
  it('throws on a non-Point type', () => {
    expect(() => parseLocation('{"type":"LineString","coordinates":[35.23,31.78]}')).toThrow();
  });
  it('throws on out-of-range values', () => {
    expect(() => parseLocation('{"type":"Point","coordinates":[35.23,95]}')).toThrow();
    expect(() => parseLocation('{"type":"Point","coordinates":[181,31.78]}')).toThrow();
  });
});
