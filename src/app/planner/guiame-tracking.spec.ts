import { previousStopId } from './guiame.component';
import { Route } from '../models/route.model';

function route(overrides: Partial<Route>): Route {
  return { id: 'r', name: 'R', type: 'troncal', color: '#000', stations: [], schedules: [], bidirectional: false, ...overrides };
}

describe('previousStopId', () => {
  it('finds the previous stop going forward through the primary stations array', () => {
    const r = route({ stations: ['a', 'b', 'c', 'd'] });
    expect(previousStopId(r, 'a', 'd')).toBe('c');
  });

  it('finds the previous stop going backward on a bidirectional route with no northbound override', () => {
    const r = route({ stations: ['a', 'b', 'c', 'd'], bidirectional: true });
    expect(previousStopId(r, 'd', 'a')).toBe('b');
  });

  it('uses stationsNorthbound when the trip runs northbound', () => {
    const r = route({ stations: ['a', 'b', 'c'], stationsNorthbound: ['c', 'x', 'a'], bidirectional: true });
    expect(previousStopId(r, 'c', 'a')).toBe('x');
  });

  it('uses the matching variant when the route has time-variant stop patterns', () => {
    const r = route({
      stations: ['a', 'b', 'c'],
      variants: [{ stations: ['a', 'z', 'c'], schedules: [] }],
    });
    expect(previousStopId(r, 'a', 'c')).toBe('z');
  });

  it('can skip several physical stations for an express-style stop list', () => {
    const r = route({ stations: ['a', 'f', 'z'] }); // f and z are express-only stops, skipping b/c/d/e entirely
    expect(previousStopId(r, 'a', 'z')).toBe('f');
  });

  it('returns undefined for a direct 1-stop leg — no distinct "previous" station', () => {
    const r = route({ stations: ['a', 'b'] });
    expect(previousStopId(r, 'a', 'b')).toBeUndefined();
  });
});
