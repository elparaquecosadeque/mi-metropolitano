/**
 * Per-station geographic points used by "Guíame" to judge proximity to a station, separate from
 * GATES (which only has boarding-gate coordinates, hand-verified per route+direction).
 *
 * Most stations have two distinct access points far enough apart to matter: "boreal" (the
 * northernmost point) and "austral" (the southernmost point). Which one a traveler reaches first
 * depends on travel direction — heading south, you reach the boreal point first; heading north,
 * the austral one. The two terminus stations (Chimpu Ocllo, Matellini) only ever have the point
 * travelers from the other terminus would reach, since nobody approaches them from beyond the line.
 *
 * Source: OSM (Nominatim) lookup, hand-curated/corrected by the maintainer in puntos/Libro1.xlsx.
 * Edit that spreadsheet's coordinates and re-paste here — there's no automated sync.
 */
export interface StationPoint {
  lat: number;
  lon: number;
}

function pt(s: string): StationPoint {
  const [lat, lon] = s.split(',').map(Number);
  return { lat, lon };
}

interface RawPoints {
  boreal?: string;
  austral?: string;
}

const RAW_POINTS: Record<string, RawPoints> = {
  'chimpu-ocllo': { austral: '-11.897948381322172, -77.038244635873' },
  'los-incas': { boreal: '-11.915384924723668, -77.04802152765184', austral: '-11.916421828493649, -77.04858375621959' },
  'andres-belaunde': { boreal: '-11.93502550854593, -77.05641136467567', austral: '-11.936051739684927, -77.05694348336526' },
  '22-de-agosto': { boreal: '-11.946226765138592, -77.06064295363139', austral: '-11.947551268949058, -77.0604412714224' },
  'las-vegas': { boreal: '-11.954533646400318, -77.05994000025791', austral: '-11.955104518623306, -77.05991358921365' },
  universidad: { boreal: '-11.962064767902016, -77.06250600025783', austral: '-11.963422896285412, -77.0621763180491' },
  naranjal: { boreal: '-11.980282018660136, -77.05915363584015', austral: '-11.982810019053098, -77.0585650002578' },
  izaguirre: { boreal: '-11.989131525229782, -77.05698900025793', austral: '-11.990286901764199, -77.05709204688429' },
  pacifico: { boreal: '-11.994302031630813, -77.05632541130203', austral: '-11.995329279152866, -77.05568563584009' },
  independencia: { boreal: '-11.998104150589302, -77.05526900025772', austral: '-11.999193656376319, -77.05513031804894' },
  'los-jazmines': { boreal: '-12.001630398400986, -77.05481927142245', austral: '-12.002812151459633, -77.05465800025776' },
  'tomas-valle': { boreal: '-12.005685281369896, -77.0541136358401', austral: '-12.007096775778695, -77.05385168246686' },
  'el-milagro': { boreal: '-12.0111525295153, -77.05295931804895', austral: '-12.012211153198319, -77.05270663584012' },
  'honorio-delgado': { boreal: '-12.016716777465213, -77.0517182714224', austral: '-12.017866894776224, -77.05142863584018' },
  uni: { boreal: '-12.023613778675193, -77.04958063584013', austral: '-12.024832402242891, -77.04804963584014' },
  'parque-del-trabajo': { boreal: '-12.02871140288588, -77.04432431804898', austral: '-12.030236779837614, -77.04419336467548' },
  caqueta: { boreal: '-12.035387780742301, -77.04373327142234', austral: '-12.037339788255201, -77.04357501247529' },
  'ramon-castilla': { boreal: '-12.043504405339878, -77.04222522479587', austral: '-12.04441740549151, -77.04074068246678' },
  tacna: { boreal: '-12.045943028892733, -77.03820195363106', austral: '-12.04677866704614, -77.03677468246669' },
  'jiron-union': { boreal: '-12.048352044275635, -77.03427909351083', austral: '-12.049408667637104, -77.0325346358401' },
  colmena: { boreal: '-12.051996914395813, -77.03269400025778', austral: '-12.05247429140985, -77.03302731804898' },
  '2-de-mayo': { boreal: '-12.045410536197457, -77.04287500025788', austral: '-12.0472539134227, -77.04271090700458' },
  quilca: { boreal: '-12.050971406579885, -77.04235890700457', austral: '-12.052802145369286, -77.0422070002576' },
  espana: { boreal: '-12.056343915287972, -77.04190268246657', austral: '-12.057911653794614, -77.04176427142242' },
  'estacion-central': { boreal: '-12.056295305642266, -77.03564590794697', austral: '-12.06058804714569, -77.03554427145488' },
  'estadio-nacional': { boreal: '-12.067682163486854, -77.03248841130211', austral: '-12.06975742638392, -77.03170431804895' },
  mexico: { boreal: '-12.075621164963259, -77.02945295363116', austral: '-12.078033656747605, -77.02838136467541' },
  canada: { boreal: '-12.081235657218022, -77.02708527142225', austral: '-12.083557543660385, -77.02609458921349' },
  'javier-prado': { boreal: '-12.087939299045702, -77.02436304688416', austral: '-12.090399167713956, -77.0229373180488' },
  'canaval-moreyra': { boreal: '-12.093252054822262, -77.02344022479593', austral: '-12.098078923870087, -77.02569068246662' },
  aramburu: { boreal: '-12.101612415008569, -77.02716968246649', austral: '-12.104079396048848, -77.0274163180488' },
  'domingo-orue': { boreal: '-12.107389680696947, -77.02678431804887', austral: '-12.109765793846293, -77.02627858921335' },
  angamos: { boreal: '-12.112188661771114, -77.02606736467536', austral: '-12.114836304851432, -77.02607900025752' },
  'ricardo-palma': { boreal: '-12.117795662597164, -77.02618931804875', austral: '-12.120478662992427, -77.02545868246645' },
  benavides: { boreal: '-12.124176530680952, -77.02449200025767', austral: '-12.12658439803745, -77.02376531804889' },
  '28-de-julio': { boreal: '-12.12834768543279, -77.02323372909316', austral: '-12.130752930609287, -77.02238190700449' },
  'plaza-de-flores': { boreal: '-12.135293553818927, -77.01919063584008', austral: '-12.135818798455174, -77.01833209351067' },
  balta: { boreal: '-12.139198665753597, -77.01782031804882', austral: '-12.141453177242227, -77.01780227142217' },
  bulevar: { boreal: '-12.148169422788202, -77.02013427145467', austral: '-12.149278178705867, -77.02021127145461' },
  'estadio-union': { boreal: '-12.152393557185745, -77.01979068249973', austral: '-12.153439289949764, -77.01963127145459' },
  'escuela-militar': { boreal: '-12.158919424588639, -77.01885695366377', austral: '-12.159929668816039, -77.01900400029069' },
  teran: { boreal: '-12.16818031640332, -77.01882263587272', austral: '-12.169117938545035, -77.01831327145469' },
  'rosario-de-villa': { boreal: '-12.17252208711135, -77.01547081814343', austral: '-12.173605427051001, -77.01457636470873' },
  matellini: { boreal: '-12.177512805851023, -77.01115768251864' },
};

export const STATION_POINTS: Record<string, { boreal?: StationPoint; austral?: StationPoint }> = Object.fromEntries(
  Object.entries(RAW_POINTS).map(([id, p]) => [
    id,
    { boreal: p.boreal ? pt(p.boreal) : undefined, austral: p.austral ? pt(p.austral) : undefined },
  ])
);

// Estación Central's boreal point forks depending on which street the approaching route runs:
// Ruta A, Ruta C and Expreso 10 come via Colmena (the point in STATION_POINTS); every other route
// arriving from the north comes via España and needs this alternate point instead.
// Hand-confirmed by the maintainer — see puntos/Libro1.xlsx, Estación Central's note.
const CENTRAL_ESPANA_BOREAL: StationPoint = pt('-12.057908740071435, -77.0365059159324');
const CENTRAL_COLMENA_ROUTES = new Set(['ruta-a', 'ruta-c', 'expreso-10']);

/**
 * The point to judge proximity to `stationId` against, when traveling in `direction`
 * ('S' = southbound, reaches the boreal point first; 'N' = northbound, reaches austral first —
 * same convention as legDirection() in gates.ts). `routeId` resolves Estación Central's fork.
 */
export function stationPointFor(stationId: string, direction: 'N' | 'S', routeId?: string): StationPoint | undefined {
  const points = STATION_POINTS[stationId];
  if (!points) return undefined;
  if (direction === 'S') {
    if (stationId === 'estacion-central' && routeId && !CENTRAL_COLMENA_ROUTES.has(routeId)) {
      return CENTRAL_ESPANA_BOREAL;
    }
    return points.boreal ?? points.austral;
  }
  return points.austral ?? points.boreal;
}
