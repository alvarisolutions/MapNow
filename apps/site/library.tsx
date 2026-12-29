import { renderToStaticMarkup } from 'react-dom/server'
import {
  ArrowUpRight,
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  CirclePlay,
  Download,
  ExternalLink,
  FileText,
  Layers,
  Link2,
  MapPinned,
  Maximize2,
  Minimize2,
  Search,
  X,
  ArrowUp,
  ListFilter,
} from 'lucide-react'
import catalogue from '../../docs/research/coterra-mapping/catalogue.json'
import useCases from '../../docs/research/coterra-mapping/use-cases.json'
import { MapKeys } from './library-keys'
import { sheets as templates } from './sheets'

// Only the public bibliography and our descriptive annotations go to this page.
// Keep credits, file fingerprints and research commentary in the repository.
type Source = (typeof catalogue.documents)[keyof typeof catalogue.documents]
const documents: Record<string, Source> = catalogue.documents
const { sheets } = catalogue
const topics: Record<string, string> = {
  ...Object.fromEntries(templates.map(([code, title]) => [code, title])),
  Field: 'Survey effort and weeds',
  Ecology: 'Communities and habitat',
  Restoration: 'Revegetation and management',
  Change: 'Changes and compliance',
}
const roles: Record<string, string> = {
  Draft: 'Routine draft',
  Specialist: 'Specialist review',
  Record: 'Record check',
}
const collections: Record<string, string> = {
  Project: 'Project reports',
  Peer: 'Peer comparisons',
  Record: 'Permits and reuse',
}
const projects = [...new Set(Object.values(documents).map((d) => d.project))].sort((a, b) =>
  a.localeCompare(b, 'en-AU'),
)
const total = sheets.length
const ext = { target: '_blank', rel: 'noopener noreferrer nofollow' } as const
const url = (doc: Source, p: number) => doc.url + '#page=' + p
const idOf = (r: (typeof sheets)[number]) => r.source + '-' + r.page

function Filters() {
  return (
    <div className="tools interactive" role="search" aria-label="Filter the map library">
      <label className="query">
        <Search />
        <input
          id="query"
          type="search"
          autoComplete="off"
          aria-label="Search by place, map or permit"
          placeholder="Find a place, map or permit"
        />
      </label>
      <label className="mobile-topics">
        <span className="sr">Topic</span>
        <select id="mobile-topic">
          <option value="">All topics</option>
          {Object.entries(topics).map(([code, label]) => (
            <option key={code} value={code}>
              {code.startsWith('F0') ? code + ' · ' : ''}
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="sr">Project</span>
        <select id="project">
          <option value="">All projects</option>
          {projects.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <label>
        <span className="sr">Review path</span>
        <select id="role">
          <option value="">All roles</option>
          {Object.entries(roles).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="sr">Collection</span>
        <select id="series">
          <option value="">All sources</option>
          <option value="Five">Five starting points</option>
          {Object.entries(collections).map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}

function Sidebar() {
  const button = (key: string, label: string) => (
    <button type="button" key={key} data-topic={key} aria-pressed={!key}>
      {key.startsWith('F0') ? <span className="tag">{key}</span> : key === '' ? <Layers /> : null}
      <span>{label}</span>
      <span className="count">{key ? sheets.filter((s) => s.topic === key).length : total}</span>
    </button>
  )
  return (
    <aside className="interactive" aria-label="Map topics">
      <div className="side-content">
        {button('', 'All maps')}
        <h2>MapNow themes</h2>
        {templates.map(([key]) => button(key, topics[key]))}
        <h2>Further examples</h2>
        {Object.entries(topics)
          .filter(([key]) => !key.startsWith('F0'))
          .map(([key, label]) => button(key, label))}
        <p className="side-note">
          Codes group similar questions. A match can still need specialist work.
        </p>
      </div>
    </aside>
  )
}

function Sheet({ sheet: s }: { sheet: (typeof sheets)[number] }) {
  const d = documents[s.source]
  const chapter = useCases.find((group) => group.topics.includes(s.topic))
  if (!chapter) throw new Error('Missing MapNow demonstration for ' + s.topic)
  const series = s.series ?? d.series
  const code = s.topic.startsWith('F0') ? s.topic : ''
  const href = url(d, s.page)
  const figure = 'Fig. ' + s.figure
  const id = idOf(s)
  return (
    <article
      data-id={id}
      data-project={d.project}
      data-topic={s.topic}
      data-series={series}
      data-start={catalogue.startingPoints.includes(id) || undefined}
      data-role={s.role}
      data-page={s.page}
      data-doc={s.source}
      data-viewer={s.source === 'wattle-plan' ? 'external' : 'pdf'}
    >
      <div className="art">
        <svg
          className="drawing"
          viewBox="0 0 360 115"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          <use href={'#key-' + s.topic} />
        </svg>
        <span className="label">{code || s.topic}</span>
        <button
          type="button"
          className="save interactive"
          aria-label={'Save ' + s.title}
          aria-pressed="false"
          data-save={id}
        >
          <Bookmark />
        </button>
      </div>
      <div className="description">
        <p className="place">{d.project}</p>
        <h3>
          <a className="open" href={href} {...ext}>
            {s.title}
          </a>
        </h3>
        <p className="stamp">
          {d.ref} <span>·</span> {figure} <span>·</span> p. {s.page}
        </p>
        <details className="notes">
          <summary>Map notes and related pages</summary>
          <div className="inside">
            <div className="badges">
              <span className={'role ' + s.role}>{roles[s.role]}</span>
              <span>
                {code ? code + ' · ' : ''}
                {topics[s.topic]}
              </span>
            </div>
            <h4>What to look for</h4>
            <p>{s.observed}</p>
            <h4>What to carry forward</h4>
            <p className="lesson">{s.lesson}</p>
            <div className="film-ref">
              <h4>Related demonstration on a fictional site</h4>
              <a className="film" href={'/films#' + chapter.slug} {...ext}>
                <CirclePlay /> {chapter.name} <ArrowUpRight />
              </a>
            </div>
            <div className="meta">
              <h4>Source</h4>
              <p className="doc-title">{d.report}</p>
              <p>
                {d.publisher} · {d.date}
              </p>
              <p>
                {d.ref} · {s.note || figure}
              </p>
              <p>
                {s.scale}
                {s.grid ? ' · ' + s.grid : ''}
              </p>
            </div>
            {!!s.crossChecks?.length && (
              <div className="references">
                <h4>Check against</h4>
                {s.crossChecks.map((c) => (
                  <a
                    key={c.label}
                    href={url('source' in c && c.source ? documents[c.source] : d, c.page)}
                    {...ext}
                  >
                    {c.label} · p. {c.page} <ArrowUpRight />
                  </a>
                ))}
              </div>
            )}
            {code && (
              <a
                className="compare"
                href={'/example/Example-Road-B.pdf#page=' + Number(code.slice(-1))}
                {...ext}
              >
                <FileText />
                Compare fictional {code} draft <ArrowUpRight />
              </a>
            )}
          </div>
        </details>
      </div>
      <div className="card-foot">
        <span className={'role ' + s.role}>{roles[s.role]}</span>
        <a
          href={href}
          className="pdf-link"
          {...ext}
          aria-label={'Open original PDF of ' + s.title + ', page ' + s.page}
        >
          PDF · {(d.bytes / 1000000).toFixed(1)} MB <ArrowUpRight />
        </a>
      </div>
    </article>
  )
}

function Reader() {
  return (
    <dialog aria-labelledby="reader-title" id="reader">
      <div className="reader-body">
        <div className="reader-bar">
          <div className="arrows">
            <button id="prev" aria-label="Previous example">
              <ChevronLeft />
            </button>
            <span id="position"></span>
            <button id="next" aria-label="Next example">
              <ChevronRight />
            </button>
          </div>
          <h2 id="map-title" tabIndex={-1} hidden></h2>
          <div className="reader-actions">
            <button type="button" id="copy" aria-label="Copy example link">
              <Link2 />
              <span>Copy link</span>
            </button>
            <button type="button" id="save-open" aria-label="Save example" aria-pressed="false">
              <Bookmark />
              <span>Save</span>
            </button>
            <button type="button" id="close" aria-label="Close reader">
              <X />
            </button>
          </div>
        </div>
        <div className="reader-sheet">
          <div className="pdf-preview">
            <div className="pdf-bar">
              <span id="page-hint"></span>
              <button id="expand" type="button" aria-controls="panel" aria-expanded="true" hidden>
                <Maximize2 />
                <Minimize2 />
                <span>Expand map</span>
              </button>
              <a id="direct" {...ext}>
                Open PDF <ExternalLink />
              </a>
            </div>
            <div id="frame">
              <div id="load-box">
                <BookOpen />
                <h3 id="load-title">View the original map</h3>
                <p id="load-text"></p>
                <button type="button" className="button" id="load">
                  Load publisher PDF
                </button>
              </div>
            </div>
            <p id="map-lesson" hidden>
              <strong>What to carry forward</strong> <span></span>
            </p>
            <p id="pdf-tip">
              If the sheet is cropped, expand the map or open the PDF. If the cover appears, enter the
              page number above.
            </p>
          </div>
          <section id="panel" className="reader-notes" aria-labelledby="reader-title" tabIndex={0}>
            <p id="reader-place" className="place"></p>
            <h2 id="reader-title" tabIndex={-1}></h2>
            <div id="notes"></div>
            <div className="related" hidden>
              <h4>Same project</h4>
              <div id="related-links"></div>
            </div>
          </section>
        </div>
        <span id="notice" role="status"></span>
      </div>
    </dialog>
  )
}

export function libraryMarkup() {
  return renderToStaticMarkup(
    <>
      <MapKeys />
      <a className="skip" href="#examples">
        Skip to examples
      </a>
      <header id="top">
        <div className="container bar">
          <a href="/" className="brand" aria-label="MapNow home">
            <img src="/mark.svg" width="34" height="34" alt="" loading="lazy" />
            MapNow
          </a>
          <span className="edition">Western Australia</span>
          <button className="interactive saved-button" id="saved" aria-pressed="false">
            <Bookmark />
            Saved <span id="save-count">0</span>
          </button>
        </div>
      </header>
      <main className="container">
        <section className="intro" aria-labelledby="title">
          <div>
            <p className="eyebrow">
              Environmental reports · {total} maps · {Object.keys(documents).length} documents
            </p>
            <h1 id="title">Map reference library</h1>
            <p>
              See how consultants map a site, explain proposed works and show what changed.{' '}
              <a className="film" href="/films" {...ext}>
                Watch the MapNow tour
              </a>
            </p>
          </div>
          <button className="interactive tour" id="journey">
            <MapPinned />
            <span>
              <small>From proposal to permit</small>Follow Kennedy Bay
            </span>
            <ChevronRight />
          </button>
        </section>
        <Filters />
        <div className="layout">
          <Sidebar />
          <section id="examples" aria-labelledby="results" tabIndex={-1}>
            <div className="result-tools">
              <h2 id="results" aria-live="polite">
                {total} examples
              </h2>
              <button id="five" className="interactive">
                <Layers />
                Start with five
              </button>
              <button id="reset" className="interactive" hidden>
                <X />
                Clear filters
              </button>
              <button id="download" className="interactive" aria-label="Export visible examples as CSV">
                <Download />
                Export CSV
              </button>
            </div>
            <p className="hint" id="hint">
              Illustrations show the topic. Select a map for the original PDF and review notes.
            </p>
            <p id="saved-note" hidden></p>
            <noscript>
              <p>
                Use your browser’s Find command to locate a place or permit. Expand any entry to read its
                notes.
              </p>
            </noscript>
            <div className="grid">
              {sheets.map((s) => (
                <Sheet sheet={s} key={idOf(s)} />
              ))}
            </div>
            <div id="empty" hidden>
              <ListFilter />
              <h3>No maps match these filters</h3>
              <p id="empty-text">Try a different place, topic or permit.</p>
              <button id="all" className="button">
                Show all maps
              </button>
            </div>
          </section>
        </div>
      </main>
      <footer className="container">
        <p>
          Public sources reviewed 28 December 2026. Original maps remain with their publishers. These
          research examples imply no endorsement. Confirm source permissions and the current assessment
          requirements before reuse.
        </p>
        <a href="#top">
          Top <ArrowUp />
        </a>
      </footer>
      <Reader />
    </>,
  )
}
