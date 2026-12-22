import { useId } from 'react'

type Point = [number, number]
const series = (n: number) => Array.from({ length: n }, (_, i) => i)
const point = ([x, y]: Point) => x.toFixed(2) + ',' + y.toFixed(2)
const points = (p: Point[]) => p.map(point).join(' ')

function Filters({ id }: { id: string }) {
  const plate = (layer: number, u: number, v: number): Point => [
    144 + layer * 16 + (u - v) * 9.4,
    91 - 27 * layer + (u + v - 8) * 3.55,
  ]
  const patch = (l: number, x: number, y: number, size: number) =>
    points([
      plate(l, x, y),
      plate(l, x + size, y),
      plate(l, x + size, y + size),
      plate(l, x, y + size),
    ])
  return (
    <>
      <defs>
        <linearGradient id={id + 'p'} x1="0" y1="1" x2="0.74" y2="0">
          <stop stopColor="#2bb99f" />
          <stop offset=".54" stopColor="#8be4cb" />
          <stop offset="1" stopColor="#d7fff2" />
        </linearGradient>
        <linearGradient id={id + 's'}>
          <stop stopColor="#208f84" />
          <stop offset=".49" stopColor="#27ab97" />
          <stop offset=".5" stopColor="#0c726c" />
          <stop offset="1" stopColor="#30a38d" />
        </linearGradient>
        <linearGradient id={id + 'k'} x1="0" x2=".7" y1=".9" y2="0">
          <stop stopColor="#007c76" />
          <stop offset="1" stopColor="#17c5a3" />
        </linearGradient>
      </defs>
      <g fill="none" stroke="#199883" strokeWidth=".55" opacity=".26">
        {series(5).map((i) => (
          <polygon
            key={i}
            points={patch(0, -1.5 - i, -1.5 - i, 11 + i * 2)}
            strokeDasharray={i % 2 ? '3 4' : '0'}
          />
        ))}
      </g>
      {series(3).map((l) => {
        const size = 4 - l
        const xy = 2 + l
        const center = 4 + l / 2
        const edges = [
          [0, 8],
          [8, 8],
          [8, 0],
        ].map(([u, v]) => plate(l, u, v))
        return (
          <g key={l}>
            {l > 0 && (
              <g stroke="#087a73" strokeWidth=".85" strokeDasharray="2.5 2.5">
                {[
                  [-1, 1],
                  [1, 1],
                  [1, -1],
                ].map(([a, b], i) => {
                  const prev = 4 + (l - 1) / 2
                  return (
                    <polyline
                      key={i}
                      points={points([
                        plate(
                          l - 1,
                          prev + (a * (size + 1)) / 2,
                          prev + (b * (size + 1)) / 2,
                        ),
                        plate(
                          l,
                          center + (a * size) / 2,
                          center + (b * size) / 2,
                        ),
                      ])}
                    />
                  )
                })}
              </g>
            )}
            <polygon
              fill={'url(#' + id + 's)'}
              stroke="#198f80"
              strokeWidth=".7"
              points={points([
                ...edges,
                ...edges
                  .slice()
                  .reverse()
                  .map(([x, y]): Point => [x, y + 3.8]),
              ])}
            />
            <polygon
              points={patch(l, 0, 0, 8)}
              fill={'url(#' + id + 'p)'}
              fillOpacity={0.82 + l * 0.08}
              stroke="#159781"
              strokeWidth=".9"
            />
            <polygon
              points={patch(l, xy, xy, size)}
              fill={'url(#' + id + 'k)'}
              stroke="#007d70"
              strokeWidth=".9"
            />
            <polygon
              points={patch(l, xy, xy, 1)}
              fill="#d3fff4"
              opacity=".58"
            />
            <polygon
              points={patch(l, xy + size - 1, xy, 1)}
              fill="#006966"
              opacity=".6"
            />
            {series(7).map((i) => (
              <path
                key={i}
                d={
                  'M' +
                  point(plate(l, 0, i + 1)) +
                  ' L' +
                  point(plate(l, 8, i + 1)) +
                  ' M' +
                  point(plate(l, i + 1, 0)) +
                  ' L' +
                  point(plate(l, i + 1, 8))
                }
                stroke="white"
                strokeWidth=".66"
                opacity=".83"
              />
            ))}
          </g>
        )
      })}
    </>
  )
}

function Network({ id, attention }: { id: string; attention: boolean }) {
  const [dark, mid, light] = attention
    ? ['#c4521b', '#f7863e', '#ffd398']
    : ['#5831c7', '#8865f9', '#dcd6ff']
  const layers = attention ? [5, 5] : [3, 5, 4, 2]
  const left = attention ? 87 : 70
  const columns = layers.map((n, i) =>
    series(n).map(
      (j): Point => [
        left + (i * (320 - 2 * left)) / (layers.length - 1),
        66 + (j - (n - 1) / 2) * (n === 5 ? 23 : 29),
      ],
    ),
  )
  return (
    <>
      <defs>
        <linearGradient id={id + 'r'}>
          <stop stopColor={mid} />
          <stop offset=".45" stopColor={dark} />
          <stop offset="1" stopColor={mid} />
        </linearGradient>
        <radialGradient id={id + 'n'} cx=".29" cy=".2" r=".88">
          <stop stopColor={light} />
          <stop offset=".48" stopColor={mid} />
          <stop offset="1" stopColor={dark} />
        </radialGradient>
      </defs>
      {[columns[0], columns[columns.length - 1]].map((col, i) => (
        <g key={i} opacity=".35" fill="none" stroke={mid}>
          {col.map(([x, y], j) => {
            const sign = i ? 1 : -1
            return (
              <g key={j}>
                <path
                  d={
                    'M' +
                    x +
                    ' ' +
                    y +
                    'h' +
                    sign * 17 +
                    'l' +
                    sign * 14 +
                    ' ' +
                    (j % 2 ? 6 : -6) +
                    'h' +
                    sign * 13
                  }
                  strokeWidth=".85"
                />
                <circle
                  cx={x + sign * 44}
                  cy={y + (j % 2 ? 6 : -6)}
                  r="2"
                  fill={light}
                />
              </g>
            )
          })}
        </g>
      ))}
      {columns.slice(1).map((col, i) =>
        columns[i].map(([x, y], j) =>
          col.map(([u, v], k) => {
            const w = attention
              ? [2, 4, 1, 3, 0][j] === k
              : (j + 2 * k + 3 * i) % 4 === 0
            const bend = (u - x) * (attention ? 0.53 : 0.2)
            return (
              <path
                key={i + '-' + j + '-' + k}
                fill="none"
                stroke={'url(#' + id + 'r)'}
                opacity={w ? 0.9 : 0.34}
                strokeWidth={
                  w ? (attention ? 3.3 : 1.7) : attention ? 1.05 : 0.85
                }
                d={
                  'M' +
                  x +
                  ' ' +
                  y +
                  'C' +
                  (x + bend) +
                  ' ' +
                  y +
                  ' ' +
                  (u - bend) +
                  ' ' +
                  v +
                  ' ' +
                  u +
                  ' ' +
                  v
                }
              />
            )
          }),
        ),
      )}
      {columns.map((col, i) =>
        col.map(([x, y], j) => (
          <g key={i + '-' + j} transform={'translate(' + x + ' ' + y + ')'}>
            <circle cy="1.5" r="8.2" fill={dark} opacity=".14" />
            <circle
              r="7.7"
              fill={'url(#' + id + 'n)'}
              stroke="white"
              strokeWidth="1.4"
            />
            <ellipse
              cx="-1.8"
              cy="-3.4"
              rx="2.1"
              ry="1.05"
              transform="rotate(-18)"
              fill="white"
              opacity=".52"
            />
          </g>
        )),
      )}
    </>
  )
}

function Terrain({ id }: { id: string }) {
  const rows = 19,
    cols = 36
  const grid = series(rows + 1).map((j) =>
    series(cols + 1).map((i): Point => {
      const u = i / cols,
        v = j / rows
      const hill = (x: number, y: number, w: number, h: number) =>
        Math.exp(-Math.pow((u - x) / w, 2) - Math.pow((v - y) / h, 2))
      const z =
        66 * hill(0.56, 0.39, 0.152, 0.33) +
        41 * hill(0.22, 0.63, 0.17, 0.3) +
        33 * hill(0.85, 0.74, 0.14, 0.24) -
        16 * hill(0.41, 0.78, 0.1, 0.26)
      return [
        6 + 258 * u + 47 * v,
        60 + 60 * v - 10 * u - z + 6 * Math.sin(10 * u + 2 * v),
      ]
    }),
  )
  return (
    <>
      <defs>
        <linearGradient
          id={id + 'w'}
          x1="0"
          x2="0"
          y1="0"
          y2="1"
          gradientUnits="userSpaceOnUse"
          gradientTransform="scale(1 132)"
        >
          <stop stopColor="#edfbff" />
          <stop offset=".35" stopColor="#99c1ff" />
          <stop offset=".8" stopColor="#6490fa" />
          <stop offset="1" stopColor="#bddbff" />
        </linearGradient>
      </defs>
      <g
        stroke="#315fc2"
        strokeLinejoin="round"
        strokeOpacity=".71"
        strokeWidth=".67"
      >
        {grid.slice(1).map((row, j) => (
          <g key={j}>
            <polygon
              fill={'url(#' + id + 'w)'}
              points={points([...grid[j], ...row.slice().reverse()])}
            />
            {row.slice(1).map((b, i) => {
              const a = grid[j][i],
                y = grid[j][i + 1],
                x = row[i]
              const slope = (b[1] - x[1]) / 6
              return (
                <polygon
                  key={i}
                  fill={slope > 0.1 ? '#234fc6' : 'white'}
                  fillOpacity={Math.min(0.45, Math.abs(slope) * 0.24)}
                  points={points([a, y, b, x])}
                />
              )
            })}
          </g>
        ))}
      </g>
    </>
  )
}

export default function Art({ cover }: { cover: number }) {
  const id = 'art' + cover + 'a' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const kind = cover % 4
  return (
    <svg
      aria-hidden="true"
      width="100%"
      height="100%"
      viewBox="0 0 320 132"
      preserveAspectRatio="xMidYMid slice"
      style={{ display: 'block', width: '100%', height: '100%' }}
    >
      {kind === 1 ? (
        <Filters id={id} />
      ) : kind === 3 ? (
        <Terrain id={id} />
      ) : (
        <Network id={id} attention={kind === 2} />
      )}
    </svg>
  )
}
