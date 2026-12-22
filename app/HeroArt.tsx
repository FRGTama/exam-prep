export default function HeroArt() {
  const levels = [0, 1, 2],
    points = [
      [-54, -44],
      [50, -55],
      [-109, 1],
      [0, 0],
      [111, -6],
      [-50, 48],
      [60, 43],
    ]
  return (
    <svg viewBox="0 0 500 285" aria-hidden className="heroArt" fill="none">
      <defs>
        <linearGradient id="depth">
          <stop stopColor="#c7c2ff" />
          <stop offset=".46" stopColor="#8164f4" />
          <stop offset=".65" stopColor="#6647df" />
          <stop offset="1" stopColor="#a29afa" />
        </linearGradient>
        <linearGradient id="top" x2="1" y2=".75">
          <stop stopColor="#fff" />
          <stop offset=".6" stopColor="#e1dfff" />
          <stop offset="1" stopColor="#b5b4ff" />
        </linearGradient>
        <linearGradient id="mid" x2=".85" y2="1">
          <stop stopColor="#a7a7fd" />
          <stop offset="1" stopColor="#6f4de5" />
        </linearGradient>
        <radialGradient id="orb" cx=".32" cy=".22" r=".76">
          <stop stopColor="#fff" />
          <stop offset=".25" stopColor="#9589fe" />
          <stop offset=".76" stopColor="#6543ed" />
          <stop offset="1" stopColor="#4222b9" />
        </radialGradient>
        <radialGradient id="orange" cx=".36" cy=".2" r=".8">
          <stop stopColor="#fff6dc" />
          <stop offset=".35" stopColor="#ffbe70" />
          <stop offset="1" stopColor="#ff7838" />
        </radialGradient>
        <filter id="blur">
          <feGaussianBlur stdDeviation="11" />
        </filter>
        <filter id="glow">
          <feGaussianBlur stdDeviation="3" />
        </filter>
        <path
          id="plane"
          d="M-135 -7 L-12 -69 Q0 -75 12 -69 L135 -7 Q148 0 135 7 L12 69 Q0 75 -12 69 L-135 7 Q-148 0 -135 -7Z"
        />
        <pattern id="grid" patternUnits="userSpaceOnUse" width="34" height="17">
          <path
            d="M0 8.5 17 0 34 8.5 17 17Z"
            stroke="white"
            strokeWidth=".65"
            opacity=".8"
          />
        </pattern>
      </defs>
      <g transform="translate(258 94)">
        <g stroke="#aca6ef" opacity=".7">
          {[-1, 1].map((d) => (
            <g key={d} transform={'scale(' + d + ' 1)'}>
              {[0, 1, 2, 3].map((i) => (
                <path
                  key={i}
                  d={
                    'M -33 ' +
                    (56 + i * 15) +
                    ' l 165 -83 h ' +
                    (39 + i * 12) +
                    ' l 70 -35'
                  }
                />
              ))}
              <path d="M93 52l98 49v25l75 38M90 75l82 41v28l70 35M104 31l115 58h60M47 112l130 65h80M-95 0l-90 -45h-30l-35 -18" />
            </g>
          ))}
        </g>
        {[
          [165, 90],
          [-181, 42],
          [196, -27],
          [-132, -42],
          [170, 141],
          [-220, 89],
          [-184, 127],
          [184, 127],
        ].map(([x, y], i) => (
          <circle
            key={i}
            cx={x}
            cy={y}
            r="4"
            fill="#fff"
            stroke="#aea1f7"
            strokeWidth="2"
          />
        ))}
        <ellipse
          cy="119"
          rx="126"
          ry="38"
          fill="#7b5edb"
          opacity=".32"
          filter="url(#blur)"
        />
        {levels.map((i) => (
          <g key={i} transform={'translate(0 ' + (94 - 47 * i) + ')'}>
            <path
              d="M-141 0v10q0 4 6 7l123 62q12 6 24 0l123-62q6-3 6-7V0Z"
              fill="url(#depth)"
              stroke="#8373ee"
            />
            <use
              href="#plane"
              fill={i === 2 ? 'url(#top)' : 'url(#mid)'}
              stroke="#fff"
              strokeWidth="1.6"
              fillOpacity={i === 2 ? 0.97 : 0.9}
            />
            <use href="#plane" fill="url(#grid)" opacity=".45" />
            <use
              href="#plane"
              transform="scale(.93)"
              stroke="#fff"
              strokeOpacity=".65"
            />
            {i < 2 &&
              points.map(([x, y], j) => (
                <g key={j}>
                  <circle
                    cx={x}
                    cy={y}
                    r="6"
                    fill="white"
                    opacity=".82"
                    filter="url(#glow)"
                  />
                  <path
                    d={'M' + x + ' ' + y + 'v-44'}
                    stroke="white"
                    strokeWidth="1.6"
                    strokeDasharray="4 3"
                  />
                  <circle cx={x} cy={y} r={3} fill="#fff" />
                </g>
              ))}
          </g>
        ))}
        <g stroke="#7354e7" strokeWidth="1.8">
          <path d="M-54 -44 L50 -55 111 -6 60 43 -50 48 -109 1Z M-109 1L111 -6M-54 -44L60 43M50 -55L-50 48M-109 1L50 -55M-50 48L111 -6" />
        </g>
        {points.map(([x, y], j) => (
          <g key={j}>
            <ellipse
              cx={x}
              cy={y + 3}
              rx={13}
              ry={6}
              fill="#6250ba"
              opacity=".4"
              filter="url(#glow)"
            />
            <circle
              cx={x}
              cy={y - 4}
              r={j === 3 ? 15 : 9}
              fill={j === 3 ? 'url(#orange)' : 'url(#orb)'}
            />
          </g>
        ))}
        <circle cx="-169" cy="-19" r="10" fill="url(#orb)" />
        <circle cx="150" cy="-39" r="7" fill="url(#orange)" />
        <circle cx="182" cy="56" r="13" fill="url(#orb)" />
        <circle cx="-137" cy="116" r="6" fill="url(#orange)" />
      </g>
    </svg>
  )
}
