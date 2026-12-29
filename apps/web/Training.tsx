import { useRef, useState } from 'react'
import { ArrowLeft, Download, FileText, Play, FolderOpen } from 'lucide-react'
import { go, pilot } from './common'
import styles from './Training.module.css'

const chapters = [
  [0, 'Start a sample project'],
  [19, 'Generate the first set'],
  [38, 'Compare designs A and B'],
  [78, 'Check a report extract'],
  [98, 'Refer a survey gap'],
] as const

export function Training() {
  const video = useRef<HTMLVideoElement>(null)
  const [time, tick] = useState(0)
  const [failed, fail] = useState(false)
  const active = chapters.findLast(([seconds]) => seconds <= time)
  function seek(seconds: number) {
    const player = video.current
    if (!player) return
    player.currentTime = seconds
    player.focus()
    player.play().catch(() => player.focus())
  }
  return (
    <main className="page">
      <div className="row between wrap">
        <button className="link" onClick={() => go('/projects')}>
          <ArrowLeft />
          Projects
        </button>
        <button className="primary" onClick={() => go('/projects/new?sample')}>
          <FolderOpen />
          Open sample
        </button>
      </div>
      <div className={styles.intro}>
        <span>Training &nbsp; / &nbsp; Example Road</span>
        <h1>Follow a design change from map to report.</h1>
        <p>
          Start with the fictional MN00 sample. Compare two works boundaries and decide when to hold a
          clearing figure for review.
        </p>
      </div>
      <div className={styles.lesson}>
        <div>
          <video
            ref={video}
            controls
            playsInline
            preload="none"
            aria-label="Training on the Example Road sample"
            poster="/walkthrough.webp"
            width="1920"
            height="1080"
            onTimeUpdate={(e) => tick(e.currentTarget.currentTime)}
          >
            <source src="/walkthrough.mp4" type="video/mp4" onError={() => fail(true)} />
            <track default src="/walkthrough.vtt" kind="captions" srcLang="en" label="English" />
          </video>
          {failed && (
            <p role="alert">The video is unavailable. Use the transcript to follow the same steps.</p>
          )}
          <div className="row wrap">
            <a className="link" href="/transcript.txt" target="_blank" rel="noopener">
              <FileText />
              Read transcript
            </a>
            <a className="link" download href="/walkthrough.mp4">
              <Download />
              Download video
            </a>
          </div>
        </div>
        <div className={styles.chapters}>
          <h2>Chapters</h2>
          {chapters.map(([seconds, name]) => (
            <button
              key={seconds}
              onClick={() => seek(seconds)}
              aria-current={active?.[0] === seconds ? 'true' : undefined}
            >
              <Play />
              <span>{name}</span>
              <small>
                {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
              </small>
            </button>
          ))}
        </div>
      </div>
      <div className={styles.follow}>
        <div>
          <h2>Try it yourself</h2>
          <p>
            Keep the first draft set. Switch to revision B and check the change in overlap. Then choose C
            and read the omission before generating the partial set.
          </p>
        </div>
        {!pilot && (
          <a href="/training-guide.pdf" className="outline" target="_blank" rel="noopener">
            <FileText />
            Illustrated guide · PDF
          </a>
        )}
      </div>
      <p>Internal drafts only · Fictional data · Powered by Catalise</p>
    </main>
  )
}
