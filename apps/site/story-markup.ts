import { readFileSync, statSync } from 'node:fs'
import mainFilm from './story.json'
import overview from './overview.json'
import wattlebend from './wattlebend.json'

const theatre = readFileSync('apps/site/partials/theatre.html', 'utf8').trimEnd()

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
  const key = markup.includes('data-case="wattlebend"')
    ? 'wattlebend'
    : markup.includes('data-case="overview"')
      ? 'overview'
      : 'redwood'
  const { film, basename, cover } = {
    redwood: { film: mainFilm, basename: 'MapNow-Redwood-Road', cover: 'poster' },
    overview: { film: overview, basename: 'MapNow-In-Minutes', cover: 'poster' },
    wattlebend: { film: wattlebend, basename: 'MapNow-Wattlebend', cover: 'wattlebend' },
  }[key]
  const size = Math.round(statSync('apps/site/public/story/' + basename + '.mp4').size / 1e6)
  const html = markup
    .replace('{{THEATRE}}', () => theatre)
    .replace(
      '{{NEXT_FILM}}',
      key === 'overview'
        ? `<div class="watch-next">
           <h3>Redwood Road</h3>
           <p>Follow one consultant from a confirmed brief to a design meeting.</p>
           <a href="/watch">{{CirclePlay}} Watch full demo <span>${clock(Math.round(mainFilm.seconds))}</span></a>
         </div>`
        : '',
    )
    .replaceAll('{{FILM_KEY}}', key)
    .replaceAll('{{BASENAME}}', basename)
    .replaceAll('{{COVER}}', cover)
    .replaceAll('{{FILE_SIZE}}', String(size))
    .replaceAll('{{RUNTIME}}', clock(Math.round(film.seconds)))
    .replaceAll('{{OVERVIEW_RUNTIME}}', clock(Math.round(overview.seconds)))
    .replaceAll('{{SECONDS}}', String(film.seconds))
  if (!html.includes('{{STORY_CHAPTERS}}')) return html
  const anchors = film.chapters.map(
    ({ id, start, title }) =>
      '<li><a href="/story/' +
      basename +
      '.mp4#t=' +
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
  const words = film.chapters.map((chapter) => {
    const { start, title, lines } = chapter
    const note =
      'note' in chapter && typeof chapter.note === 'string'
        ? '<p><strong>On screen</strong> · ' + escapeText(chapter.note) + '</p>'
        : ''
    return (
      '<h3><span>' +
      clock(start) +
      '</span>' +
      escapeText(title) +
      '</h3><p>' +
      lines.map(escapeText).join(' ') +
      '</p>' +
      note
    )
  })
  return html
    .replace('{{STORY_CHAPTERS}}', () => anchors.join('\n'))
    .replace('{{STORY_WORDS}}', () => words.join('\n'))
}
