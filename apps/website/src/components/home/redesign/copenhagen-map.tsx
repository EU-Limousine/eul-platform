import { ScrollDrawPath } from '@/components/motion/scroll-draw';

/*
 * Copenhagen, Amager, CPH and the Øresund, projected from real coordinates
 * (equirectangular at 55.65° N: lng 12.48–12.93, lat 55.745–55.555; 1° lat = 2363 px, so the 5 km bar is true).
 * Coastlines are simplified by hand: this shows where we drive, it is not for navigation.
 * Self-drawn on purpose: no map tiles, no third-party script, no cookies, nothing to load.
 * Shapes are generated from lat/lng points with Catmull-Rom curves.
 */
const ZEALAND = 'M149.3 -35.4 C191.3 -25.6 147.1 9.5 145.3 23.6 C143.6 37.8 138.4 42.5 138.7 49.6 C138.9 56.7 141.8 65.4 146.7 66.2 C151.6 67.0 160.4 55.9 168.0 54.3 C175.6 52.8 186.7 52.8 192.0 56.7 C197.3 60.7 202.7 71.7 200.0 78.0 C197.3 84.3 182.4 88.6 176.0 94.5 C169.6 100.4 164.7 107.1 161.3 113.4 C158.0 119.7 158.4 126.0 156.0 132.3 C153.6 138.6 150.2 146.1 146.7 151.2 C143.1 156.4 138.0 158.3 134.7 163.0 C131.3 167.8 130.7 173.3 126.7 179.6 C122.7 185.9 116.9 193.4 110.7 200.9 C104.4 208.3 96.7 216.6 89.3 224.5 C82.0 232.4 74.4 239.8 66.7 248.1 C58.9 256.4 52.0 265.8 42.7 274.1 C33.3 282.4 21.8 290.7 10.7 297.7 C-0.4 304.8 -11.1 311.5 -24.0 316.6 C-36.9 321.8 -52.9 320.2 -66.7 328.5 C-80.4 336.7 -100.0 426.9 -106.7 366.3 C-113.3 305.6 -149.3 31.5 -106.7 -35.4 C-64.0 -102.4 107.3 -45.3 149.3 -35.4 Z';
const AMAGER = 'M174.7 111.1 C178.7 110.7 188.4 114.2 193.3 118.2 C198.2 122.1 200.4 130.0 204.0 134.7 C207.6 139.4 211.8 141.4 214.7 146.5 C217.6 151.6 220.7 157.9 221.3 165.4 C222.0 172.9 217.8 183.1 218.7 191.4 C219.6 199.7 224.7 207.2 226.7 215.0 C228.7 222.9 229.3 231.2 230.7 238.7 C232.0 246.1 231.3 253.2 234.7 259.9 C238.0 266.6 246.2 272.5 250.7 278.8 C255.1 285.1 261.1 290.3 261.3 297.7 C261.6 305.2 252.7 315.9 252.0 323.7 C251.3 331.6 254.9 337.9 257.3 345.0 C259.8 352.1 267.8 358.0 266.7 366.3 C265.6 374.5 260.0 386.4 250.7 394.6 C241.3 402.9 225.8 410.0 210.7 415.9 C195.6 421.8 177.3 429.3 160.0 430.1 C142.7 430.9 120.0 427.3 106.7 420.6 C93.3 413.9 86.4 402.9 80.0 389.9 C73.6 376.9 68.9 358.4 68.0 342.6 C67.1 326.9 71.3 309.6 74.7 295.4 C78.0 281.2 83.3 268.6 88.0 257.6 C92.7 246.5 97.6 237.9 102.7 229.2 C107.8 220.5 113.3 212.7 118.7 205.6 C124.0 198.5 130.0 192.2 134.7 186.7 C139.3 181.2 142.9 178.0 146.7 172.5 C150.4 167.0 154.0 159.9 157.3 153.6 C160.7 147.3 164.7 140.2 166.7 134.7 C168.7 129.2 168.0 124.5 169.3 120.5 C170.7 116.6 170.7 111.5 174.7 111.1 Z';
const SALTHOLM = 'M386.7 182.0 C395.8 180.8 405.3 187.9 412.0 198.5 C418.7 209.1 426.2 230.0 426.7 245.8 C427.1 261.5 421.1 281.6 414.7 293.0 C408.2 304.4 398.0 313.1 388.0 314.3 C378.0 315.5 362.0 311.1 354.7 300.1 C347.3 289.1 343.6 263.9 344.0 248.1 C344.4 232.4 350.2 216.6 357.3 205.6 C364.4 194.6 377.6 183.1 386.7 182.0 Z';
const PEBERHOLM = 'M314.7 330.8 C320.9 330.6 340.4 334.6 352.0 337.9 C363.6 341.3 379.1 347.2 384.0 350.9 C388.9 354.7 387.3 360.8 381.3 360.4 C375.3 360.0 359.1 352.1 348.0 348.5 C336.9 345.0 320.2 342.0 314.7 339.1 C309.1 336.1 308.4 331.0 314.7 330.8 Z';
const SWEDEN = 'M640.0 248.1 C627.8 263.1 614.7 318.2 606.7 337.9 C598.7 357.6 597.3 356.8 592.0 366.3 C586.7 375.7 579.6 385.6 574.7 394.6 C569.8 403.7 565.8 410.8 562.7 420.6 C559.6 430.5 556.4 443.1 556.0 453.7 C555.6 464.3 539.3 479.3 560.0 484.4 C580.7 489.5 660.0 523.8 680.0 484.4 C700.0 445.0 686.7 287.5 680.0 248.1 C673.3 208.7 652.2 233.2 640.0 248.1 Z';
/** Drogden tunnel (Kastrup → Peberholm) and the Øresund Bridge (Peberholm → Sweden). */
const TUNNEL = 'M256.0 313.1 L314.7 334.4';
const BRIDGE = 'M382.7 356.8 C397.8 362.3 443.1 379.5 473.3 389.9 C503.6 400.3 548.9 414.5 564.0 419.4';
/** City Hall Square → Langebro → across Amager → the terminals. */
const ROUTE = 'M117.7 162.8 C120.1 165.2 126.8 171.7 132.0 177.2 C137.2 182.8 141.8 189.0 148.7 196.1 C155.6 203.2 164.6 211.1 173.3 219.8 C182.1 228.4 192.6 239.3 201.3 248.1 C210.1 257.0 221.9 268.8 226.0 272.9';
const CITY = { x: 117.7, y: 162.8 };
const CPH = { x: 226.0, y: 272.9 };
/** 5 km at this scale. */
const KM5 = 106.3;

export function CopenhagenMap({ city, airport, sweden }: { city: string; airport: string; sweden: string }) {
  return (
    <svg viewBox="0 0 600 450" className="absolute inset-0 size-full" aria-hidden="true">
      <defs>
        <pattern id="map-dots" width="14" height="14" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="0.8" className="map-dot" />
        </pattern>
        <radialGradient id="map-light" cx="35%" cy="45%" r="75%">
          <stop offset="0" stopColor="#d9c18f" stopOpacity="0.07" />
          <stop offset="1" stopColor="#d9c18f" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="600" height="450" fill="url(#map-dots)" />
      <rect width="600" height="450" fill="url(#map-light)" />

      <path className="map-land map-land-far" d={SWEDEN} />
      <path className="map-coast-glow" d={ZEALAND} />
      <path className="map-coast-glow" d={AMAGER} />
      <path className="map-land" d={ZEALAND} />
      <path className="map-land" d={AMAGER} />
      <path className="map-land" d={SALTHOLM} />
      <path className="map-land" d={PEBERHOLM} />
      <path className="map-tunnel" d={TUNNEL} />
      <path className="map-bridge" d={BRIDGE} />

      <text className="map-water-label" x="340" y="106" textAnchor="middle">Øresund</text>
      <text className="map-water-label map-water-label-small" x="14" y="395">Køge Bugt</text>
      <text className="map-place" x="160" y="352" textAnchor="middle">Amager</text>
      <text className="map-place" x="385" y="251" textAnchor="middle">Saltholm</text>
      <text className="map-place map-place-small" x="349" y="376" textAnchor="middle">Peberholm</text>
      <text className="map-place map-place-far" x="590" y="484" textAnchor="end">{sweden}</text>

      <path className="route-path-ghost" d={ROUTE} />
      <ScrollDrawPath d={ROUTE} className="route-path map-route" />
      <circle className="map-pulse" cx={CITY.x} cy={CITY.y} r="10" />
      <circle className="route-drop" cx={CITY.x} cy={CITY.y} r="7" />
      <circle className="route-pick" cx={CPH.x} cy={CPH.y} r="7" />
      <text className="route-label" x={CITY.x - 16} y={CITY.y - 12} textAnchor="end">
        <tspan className="route-label-em">{city}</tspan>
      </text>
      <text className="route-label" x={CPH.x + 14} y={CPH.y + 4}>
        <tspan className="route-label-em">CPH</tspan> {airport}
      </text>

      <g className="map-legend" transform="translate(24 428)">
        <path d={`M0 0 V-5 M0 0 H${KM5} V-5`} />
        <text x={KM5 + 8} y="0">5 km</text>
      </g>
      <g className="map-legend" transform="translate(572 30)">
        <path d="M0 -14 L5 0 L0 -3 L-5 0 Z" className="map-north" />
        <text x="0" y="14" textAnchor="middle">N</text>
      </g>
    </svg>
  );
}
