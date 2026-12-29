// One drawing in a 72-unit square. Native SVG masks keep the river transparent
// on paper, in the toolbar and on the film's dark background.
export function mapMark(reverse = false) {
  const [west, middle, east, point] = reverse
    ? ['#f4fbf7', '#83e3bb', '#c4f681', '#f4fbf7']
    : ['#073e38', '#00836a', '#53c68d', '#073e38']
  return `<defs>
  <linearGradient id="mn-fold" gradientUnits="userSpaceOnUse" x1="3" x2="69" y1="0" y2="0">
    <stop stop-color="${west}" offset=".33333"/><stop stop-color="${middle}" offset=".33333"/>
    <stop stop-color="${middle}" offset=".66667"/><stop stop-color="${east}" offset=".66667"/>
  </linearGradient>
  <mask id="mn-cut" maskUnits="userSpaceOnUse" x="0" y="0" width="72" height="72">
    <rect width="72" height="72" fill="white"/>
    <path d="M-2 45C18 47 19 30 34 30C47 30 54 37 74 14" fill="none" stroke="black" stroke-width="7"/>
    <circle cx="45" cy="30.6" r="9.4" fill="black"/>
  </mask>
</defs>
<path d="M3 23Q3 21 5 19.8L23 9.3Q25 8.1 27 9.3L47 21L66 9.9Q69 8.1 69 11.6V49Q69 51 67 52.2L49 62.7Q47 63.9 45 62.7L25 51L6 62.1Q3 63.9 3 60.4Z" fill="url(#mn-fold)" mask="url(#mn-cut)"/>
<circle cx="45" cy="30.6" r="4.6" fill="${point}"/>`
}

export function markSvg(reverse = false) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72" role="img" aria-label="MapNow">
${mapMark(reverse)}
</svg>\n`
}
