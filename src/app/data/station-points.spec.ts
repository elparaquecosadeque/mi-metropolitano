import { stationPointFor } from './station-points';

describe('stationPointFor', () => {
  it('uses the boreal point heading south (reached first from the north)', () => {
    const p = stationPointFor('universidad', 'S');
    expect(p?.lat).toBeCloseTo(-11.962064767902016);
  });

  it('uses the austral point heading north (reached first from the south)', () => {
    const p = stationPointFor('universidad', 'N');
    expect(p?.lat).toBeCloseTo(-11.963422896285412);
  });

  it('falls back to the only point a terminus station has', () => {
    expect(stationPointFor('chimpu-ocllo', 'N')?.lat).toBeCloseTo(-11.897948381322172);
    expect(stationPointFor('chimpu-ocllo', 'S')?.lat).toBeCloseTo(-11.897948381322172);
    expect(stationPointFor('matellini', 'S')?.lat).toBeCloseTo(-12.177512805851023);
  });

  it('routes Estación Central\'s boreal point by which street the approaching route uses', () => {
    const viaColmena = stationPointFor('estacion-central', 'S', 'ruta-a');
    const viaEspana = stationPointFor('estacion-central', 'S', 'expreso-5');
    expect(viaColmena?.lon).toBeCloseTo(-77.03564590794697);
    expect(viaEspana?.lon).toBeCloseTo(-77.0365059159324);
  });

  it('returns undefined for an unknown station id', () => {
    expect(stationPointFor('no-such-station', 'N')).toBeUndefined();
  });
});
