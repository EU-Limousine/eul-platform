import { ScrollDrawPath } from '@/components/motion/scroll-draw';

/*
 * Copenhagen, Amager, CPH and the Øresund drawn from real coordinates
 * (lng 12.35–12.95, lat 55.78 down; 1° lng = 1000 px, 1° lat ≈ 1773 px).
 * Self-drawn on purpose: no map tiles, no third-party script, no cookies, nothing to load.
 * Outlines are simplified — this shows where we drive, it is not for navigation.
 */
const LAND =
  'M0 -35 C44 -102 201 -46 242 -35 C283 -25 248 10 248 27 C248 43 242 52 240 62 C238 72 233 81 234 89 C235 97 242 104 246 110 C250 116 260 120 261 126 C262 131 252 137 250 142 C248 147 244 152 246 154 C248 157 257 154 262 156 C267 158 272 163 274 168 C276 173 270 180 271 186 C272 192 277 198 281 204 C285 210 292 214 295 222 C298 229 298 240 300 248 C302 256 299 264 306 268 C313 271 334 267 340 271 C346 276 344 287 341 294 C338 301 326 305 323 312 C320 319 327 328 326 337 C325 345 322 354 316 363 C310 372 302 385 291 390 C280 395 262 398 250 393 C238 389 227 378 220 365 C213 353 210 332 206 319 C202 306 199 294 195 285 C191 276 188 268 180 266 C172 264 160 268 150 273 C140 277 130 285 120 292 C110 300 102 312 90 319 C78 326 68 329 50 337 C32 344 -12 427 -20 365 C-28 303 -44 31 0 -35 Z';
const SALTHOLM = 'M392 209 C400 200 421 197 431 202 C441 207 449 224 451 238 C453 250 449 271 442 280 C435 289 419 295 410 291 C401 287 389 269 386 255 C383 242 384 218 392 209 Z';
const PEBERHOLM = 'M372 316 C374 315 387 322 392 326 C397 330 404 338 402 338 C400 339 388 335 383 331 C378 328 370 316 372 316 Z';
const SWEDEN_N = 'M620 -35 C613 -58 591 -46 580 -35 C569 -25 561 12 556 27 C551 41 547 44 550 53 C553 62 563 72 575 80 C587 88 612 122 620 103 C628 84 627 -12 620 -35 Z';
const SWEDEN_S = 'M620 287 C614 266 594 320 586 333 C578 346 578 353 574 363 C570 374 568 385 564 397 C560 409 554 424 550 434 C546 445 531 456 543 461 C555 465 607 490 620 461 C633 432 626 308 620 287 Z';
/** Inner harbour between Zealand and Amager. */
const HARBOUR = 'M246 154 C245 158 242 168 238 176 C234 183 230 191 225 198 C220 206 216 214 211 222 C206 229 203 239 198 246 C193 254 183 263 180 266';
const TUNNEL = 'M340 280 L375 319';
const BRIDGE = 'M395 330 C411 334 461 350 490 358 C519 366 554 376 567 379';
/** City Hall Square → across Amager → the terminals. */
const ROUTE = 'M218 184 C221 189 228 203 235 213 C242 222 252 232 262 243 C272 253 289 267 295 275 C301 282 300 285 301 287';
const CITY = { x: 218, y: 184 };
const CPH = { x: 301, y: 287 };
/** 5 km at this scale. */
const KM5 = 80;

export function CopenhagenMap({ city, airport, sweden }: { city: string; airport: string; sweden: string }) {
  return (
    <svg viewBox="0 0 600 450" className="absolute inset-0 size-full" aria-hidden="true">
      <defs>
        <pattern id="map-dots" width="14" height="14" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r="0.8" className="map-dot" />
        </pattern>
      </defs>
      <rect width="600" height="450" fill="url(#map-dots)" />

      <path className="map-land" d={LAND} />
      <path className="map-land" d={SALTHOLM} />
      <path className="map-land" d={PEBERHOLM} />
      <path className="map-land map-land-far" d={SWEDEN_N} />
      <path className="map-land map-land-far" d={SWEDEN_S} />
      <path className="map-water-line" d={HARBOUR} />
      <path className="map-tunnel" d={TUNNEL} />
      <path className="map-bridge" d={BRIDGE} />

      <text className="map-water-label" x="470" y="200">Øresund</text>
      <text className="map-place" x="262" y="365" textAnchor="middle">Amager</text>
      <text className="map-place" x="418" y="252" textAnchor="middle">Saltholm</text>
      <text className="map-place map-place-far" x="588" y="430" textAnchor="end">{sweden}</text>

      <path className="route-path-ghost" d={ROUTE} />
      <ScrollDrawPath d={ROUTE} className="route-path map-route" />
      <circle className="map-pulse" cx={CITY.x} cy={CITY.y} r="10" />
      <circle className="route-drop" cx={CITY.x} cy={CITY.y} r="7" />
      <circle className="route-pick" cx={CPH.x} cy={CPH.y} r="7" />
      <text className="route-label" x={CITY.x - 16} y={CITY.y - 12} textAnchor="end">
        <tspan className="route-label-em">{city}</tspan>
      </text>
      <text className="route-label" x={CPH.x - 4} y={CPH.y + 28} textAnchor="middle">
        <tspan className="route-label-em">CPH</tspan> {airport}
      </text>

      <g className="map-legend" transform="translate(24 418)">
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
