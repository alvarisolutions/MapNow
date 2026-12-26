import { memo } from 'react'
// Local, fictional context for the test site only. No geographic service or production layer.
function random(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
}
export const Basemap = memo(function Basemap() {
  const rnd = random(46)
  const streets = [
    'M-760 119 H780',
    'M194 -600 V650',
    'M-323 -530 V470',
    'M-520 -161 H196',
    'M-650 284 H690',
    'M-650 372 H690',
    'M-650 461 H690',
    'M310 -600 V118',
    'M397 -600 V650',
    'M-515 201 H194',
    'M-183 121 V460',
    'M-63 121 V460',
    'M69 121 V460',
    'M-600 -325 H194',
    'M-180 -325 V-163',
    'M-36 -325 V-163',
    'M67 -325 V-161',
    'M-451 -400 V490',
    'M-600 -242 H-40',
    'M-720 470 Q-360 270 -360 -30 T-120 -580',
  ]
  const lots = []
  for (const [left, right] of [
    [-450, -323],
    [-323, -183],
    [-183, -63],
    [-63, 69],
    [69, 194],
    [194, 397],
    [397, 576],
  ]) {
    for (const [top, bot] of [
      [119, 201],
      [201, 284],
      [284, 372],
      [372, 461],
      [-325, -242],
      [-242, -161],
      [-161, -79],
      [-79, 119],
    ]) {
      if (top < 0 && left >= -323 && right <= 194 && (top >= -161 || left >= -63)) continue
      if (top < 119 && left >= 194) continue
      if (top === 119 && left >= 194) continue
      if (top === 201 && left === -183) continue
      let n = Math.floor((right - left) / 24)
      for (let i = 0; i < n; i++)
        for (const j of [0, 1]) {
          const w = (right - left) / n,
            h = (bot - top) / 2,
            x = left + i * w,
            y = top + h * j
          const a = 7 + rnd() * 5,
            b = 9 + rnd() * 10
          lots.push(
            <g key={[x, y].join('-')}>
              <rect
                x={x}
                y={y}
                width={w}
                height={h}
                fill={rnd() < 0.2 ? '#eeeee3' : '#f1f0e8'}
                stroke="#dbdfd5"
                strokeWidth=".6"
              />
              {rnd() > 0.14 && (
                <path
                  d={`M${x + 6} ${y + 9}h${a}v${b}h-5v3h-${a - 5}z`}
                  fill="#dedfd5"
                  stroke="#d4d7cc"
                  strokeWidth=".45"
                />
              )}
              <circle
                cx={x + 4 + rnd() * 14}
                cy={y + 5 + rnd() * 3}
                r={1.7 + rnd() * 2.7}
                fill="#ceddc1"
              />
            </g>,
          )
        }
    }
  }
  const park =
    'M -600 -151 Q-300 -145 -185 -120 T-70 -145 Q10 -210 110 -220 T300 -340 Q390 -380 430 -260 T580 0 L620 270 Q280 213 272 132 T208 50 Q115 45 87 94 T-80 62 Q-207 72 -304 -42 T-600 0Z'
  const stream =
    'M 680 -395 C410 -320 430 -173 290 -141 S243 -41 326 23 S315 185 408 213 S601 294 610 451'
  return (
    <g pointerEvents="none">
      <defs>
        <clipPath id="canopy">
          <path d={park} />
        </clipPath>
      </defs>
      <rect x="-900" y="-800" width="1800" height="1600" fill="#eaece0" />
      {lots}
      <path d={park} fill="#d6e6cb" />
      <g clipPath="url(#canopy)">
        {Array.from({ length: 220 }, (_, i) => {
          const x = rnd() * 990 - 485,
            y = rnd() * 550 - 320
          return (
            <g key={i} fill={['#c6dcb9', '#cee2c1', '#bcd6b2', '#b7d1a9'][i % 4]} opacity={0.62}>
              {Array.from({ length: 10 }, (_, j) => (
                <circle key={j} cx={x + rnd() * 45} cy={y + rnd() * 34} r={3 + rnd() * 11} />
              ))}
            </g>
          )
        })}
      </g>
      <path d="M-171 209h98v67h-98z" fill="#cfe1c3" />
      <rect
        x="-157"
        y="220"
        width="70"
        height="45"
        rx="22"
        fill="#d8e9cf"
        stroke="#fafbf7"
        strokeWidth="2"
      />
      <path d={stream} fill="none" stroke="#bad7b7" strokeWidth="51" />
      <path d={stream} fill="none" stroke="#a5d4e1" strokeWidth="16" />
      {[-75, 45, 183].map((y, i) => (
        <path
          key={i}
          d={`M -660 ${y} Q-322 ${y + 36} -213 ${y - 54} T50 ${y - 96} T550 ${y - 156}`}
          stroke="#fffdfa"
          strokeWidth="1.6"
          strokeDasharray="4 2"
          fill="none"
          opacity=".8"
        />
      ))}
      {[true, false].map((border) =>
        streets.map((d, i) => (
          <path
            key={String(border) + i}
            d={d}
            fill="none"
            stroke={border ? '#d2d6c9' : '#fffefa'}
            strokeWidth={(i < 2 ? 13 : 8) + (border ? 1.6 : 0)}
          />
        )),
      )}
    </g>
  )
})
