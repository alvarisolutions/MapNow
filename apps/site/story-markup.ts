import film from './story.json'

function escapeText(text: string) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}
function clock(seconds: number) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
}

// Both the chapter marks and the readable transcript come from the approved
// final edit. The website never needs to call a third-party player or service.
export function storyContent(markup: string) {
  const html = markup
    .replaceAll('{{RUNTIME}}', clock(Math.round(film.seconds)))
    .replaceAll('{{SECONDS}}', String(film.seconds))
  if (!html.includes('{{STORY_CHAPTERS}}')) return html
  const anchors = film.chapters.map(
    ({ id, start, title }) =>
      '<li><a href="/story/MapNow-Redwood-Road.mp4#t=' +
      start +
      '" data-section="' +
      escapeText(id) +
      '" data-seconds="' +
      start +
      '"><span>' +
      clock(start) +
      '</span>' +
      escapeText(title) +
      '</a></li>',
  )
  const words = film.chapters.map(
    ({ start, title, lines }) =>
      '<h3><span>' +
      clock(start) +
      '</span>' +
      escapeText(title) +
      '</h3><p>' +
      lines.map(escapeText).join(' ') +
      '</p>',
  )
  return html
    .replace('{{STORY_CHAPTERS}}', () => anchors.join('\n'))
    .replace('{{STORY_WORDS}}', () => words.join('\n'))
}
