import React from 'react'
import { iconCandidates, letterFor, gradientFor } from './external.js'

// The tile glyph for an external app: the site's own icon when it loads,
// otherwise a letter on a colour derived from the site, in the same shape as
// the built-in tiles.
export default function ExternalGlyph({ app, size = 27 }) {
  const candidates = React.useMemo(() => iconCandidates(app.url), [app.url])
  const [index, setIndex] = React.useState(0)
  React.useEffect(() => { setIndex(0) }, [app.url])
  const src = candidates[index]
  const showImage = !!src
  return (
    <span className="icon-glyph" style={{ background: gradientFor(app), color: '#fff', overflow: 'hidden' }}>
      {showImage ? (
        <img
          src={src}
          alt=""
          width={size}
          height={size}
          style={{ width: size, height: size, borderRadius: 6, objectFit: 'contain', background: 'rgba(255,255,255,.92)', padding: 2 }}
          onError={() => setIndex((i) => i + 1)}
        />
      ) : (
        <b style={{ fontSize: Math.round(size * 0.8), lineHeight: 1 }}>{letterFor(app)}</b>
      )}
    </span>
  )
}
