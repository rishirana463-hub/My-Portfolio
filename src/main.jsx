import React, {
  Component,
  startTransition,
  ViewTransition,
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { createRoot } from 'react-dom/client'
import { animateSingleValue } from 'framer-motion'
import {
  ArrowDown,
  ArrowRight,
  CodeXml,
  ArrowUp,
  ArrowUpRight,
  Download,
  Moon,
  Sun,
  Maximize2,
  Pause,
  Play,
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from 'lucide-react'
import { tracks, owner, github, linkedin, archive, saved, email, ownedEvents } from './data'
import './style.css'
import { measureAnchors, layoutAt, place } from './anchors'
import { tuning } from './motion'
import { control, neighbor, publish } from './controls'

const Scene = lazy(() => import('./Scene'))
const mobile = matchMedia('(max-width: 760px)')
const reduce = matchMedia('(prefers-reduced-motion: reduce)')
const revealAtStart = !location.hash && window.scrollY === 0
const linkArrow = <ArrowUpRight size={17} />
let scrollAnimation
function jump(e) {
  const link = e.target.closest('a[href^="#"]')
  if (!link || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
  const target = document.querySelector(link.hash)
  if (!target) return
  e.preventDefault()
  scrollAnimation?.stop()
  if (location.hash !== link.hash) history.pushState(null, '', link.hash)
  const to = target.offsetTop
  const end = () => {
    window.scrollTo(0, to)
    target.focus({ preventScroll: true })
  }
  if (reduce.matches) return end()
  scrollAnimation = animateSingleValue(scrollY, to, {
    duration: link.hash === '#home' ? 1.28 : 0.87,
    ease: [0.65, 0.01, 0.2, 1],
    onUpdate: (v) => window.scrollTo(0, v),
    onComplete: end,
  })
}
for (const evt of ['touchstart', 'wheel', 'keydown'])
  addEventListener(evt, () => scrollAnimation?.stop(), { passive: true })

class Safety extends Component {
  state = { broken: false }
  static getDerivedStateFromError() {
    return { broken: true }
  }
  componentDidCatch() {
    this.props.fail()
  }
  render() {
    return this.state.broken ? null : this.props.children
  }
}
function Stage({ manual, setPage, enabled, onFailure }) {
  const stage = useRef(),
    second = useRef(),
    [warm, preload] = useState(false),
    [live, setLive] = useState(false),
    [otherLive, setOtherLive] = useState(false),
    [otherPoster, setOtherPoster] = useState(1),
    [poster, selectPoster] = useState(0)
  const [small, compact] = useState(mobile.matches)
  function fail() {
    setLive(false)
    setOtherLive(false)
    onFailure()
  }
  useLayoutEffect(() => {
    const pages = Array.from(document.querySelectorAll('.chapter'))
    const header = document.querySelector('header')
    const el = stage.current
    let layout,
      lastPoster = -1,
      index = -1
    function sync() {
      if (!layout) return
      const y = scrollY
      const { slots, clearance, bottom } = layout
      const {
        box,
        active,
        departure,
        shift,
        progress,
        neighbor: other,
      } = layoutAt(layout, y, innerHeight, reduce.matches)
      const opacity = Math.min(1, Math.max(0, 1 - departure / clearance, 1 - (slots[1].top - y) / bottom))
      // On phones, keep only the motor beside the departing name. Restore
      // the full navigation before the project links reach the header.
      const compactHeader = small && departure > clearance && departure < layout.indexTop - layout.nav
      header.toggleAttribute('data-compact', compactHeader)
      header.style.opacity = small ? '1' : opacity
      header.style.visibility = !small && opacity === 0 ? 'hidden' : ''
      if (active !== index) {
        index = active
        setPage(active)
      }
      // On mobile the two canvases stay with their chapters until offscreen.
      // Changing which section is active must not move either canvas.
      const primary = { chapter: active, progress, box }
      const swap = small && enabled && active % 2 === 1
      const first = swap ? other : primary
      const adjacent = swap ? primary : other
      function position(host, input, pose) {
        const { chapter, box, progress } = pose
        const hidden =
          small &&
          (box.y + box.height / 2 < -tuning.phonePreload ||
            box.y - box.height / 2 > innerHeight + tuning.phonePreload)
        host.dataset.chapter = chapter
        host.toggleAttribute('data-active', chapter === active)
        host.style.visibility = hidden ? 'hidden' : 'visible'
        place(host, box, layout)
        Object.assign(input, {
          chapter,
          progress,
          hidden,
          viewportHeight: innerHeight,
          slotWidth: box.width,
          slotHeight: box.height,
          paused: manual,
          reduced: reduce.matches,
          mobile: small,
        })
      }
      if (first.chapter !== lastPoster) {
        lastPoster = first.chapter
        selectPoster(lastPoster)
      }
      position(el, control, first)
      for (let i = 1; i < pages.length; i++) pages[i].style.setProperty('--shift', shift[i] + 'px')
      if (small && second.current && enabled) {
        if (adjacent.chapter !== neighbor.chapter) setOtherPoster(adjacent.chapter)
        position(second.current, neighbor, adjacent)
        if (!neighbor.hidden || y > layout.hold * 0.55) preload(true)
      }
      publish()
    }
    function measure() {
      if (mobile.matches !== small) {
        setLive(false)
        setOtherLive(false)
        compact(mobile.matches)
        return
      }
      layout = measureAnchors(pages, header, small)
      sync()
    }
    // The first observer delivery measures the anchors after layout, before paint.
    const observer = new ResizeObserver(measure)
    pages.forEach((el) => observer.observe(el))
    document.querySelectorAll('.copy,.slot,.intro h1 span').forEach((el) => observer.observe(el))
    const pointer = (e) => {
      if (!manual && e.pointerType !== 'touch') {
        control.mx = (e.clientX / innerWidth) * 2 - 1
        control.my = (e.clientY / innerHeight) * 2 - 1
        publish()
      }
    }
    addEventListener('pointermove', pointer)
    addEventListener('scroll', sync, { passive: true })
    addEventListener('resize', measure)
    reduce.addEventListener('change', measure)
    return () => {
      observer.disconnect()
      removeEventListener('pointermove', pointer)
      removeEventListener('scroll', sync)
      removeEventListener('resize', measure)
      reduce.removeEventListener('change', measure)
    }
  }, [small, manual, setPage, enabled])
  return (
    <div className="rig">
      <div className={'stage ' + (live ? 'live' : 'poster')} aria-hidden="true" ref={stage}>
        <div className="shadow" />
        {!live && (
          <img
            className="still"
            fetchPriority="high"
            src={small && poster === 0 ? '/poster-mobile.webp' : '/poster-' + poster + '.webp'}
            alt=""
          />
        )}
        {enabled && (
          <Safety fail={fail}>
            <Suspense fallback={null}>
              <Scene
                key={String(small)}
                control={control}
                small={small}
                fail={fail}
                ready={() => setLive(true)}
              />
            </Suspense>
          </Safety>
        )}
      </div>
      {small && enabled && (
        <div
          className={'neighbor ' + (otherLive ? 'live' : 'poster')}
          style={{ visibility: 'hidden', width: 1, height: 1 }}
          aria-hidden="true"
          ref={second}
        >
          <div className="shadow" />
          {warm && !otherLive && <img className="still" src={'/poster-' + otherPoster + '.webp'} alt="" />}
          {warm && (
            <Safety fail={() => {}}>
              <Suspense fallback={null}>
                <Scene control={neighbor} small fail={() => {}} ready={() => setOtherLive(true)} />
              </Suspense>
            </Safety>
          )}
        </div>
      )}
    </div>
  )
}

function ThemeSwitch() {
  const root = document.documentElement
  const [dark, setDark] = useState(root.dataset.theme === 'dark')
  const requested = useRef(dark)

  useLayoutEffect(() => {
    root.dataset.theme = dark ? 'dark' : 'light'
  }, [dark, root])

  function changeTheme(event) {
    const next = !requested.current
    requested.current = next
    try {
      localStorage.setItem('rr-theme', next ? 'dark' : 'light')
    } catch {}
    if (reduce.matches || !document.startViewTransition) {
      setDark(next)
      return
    }
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect()
    const x = left + width / 2
    const y = top + height / 2
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
    root.style.setProperty('--theme-origin', x + 'px ' + y + 'px')
    root.style.setProperty('--theme-radius', Math.ceil(radius) + 'px')
    // The color tokens live on <html>. Include the full viewport alongside
    // the independently rotating button, even when only its icon changes.
    root.style.viewTransitionName = 'root'
    startTransition(() => setDark(next))
  }
  return (
    <ViewTransition name="theme-control">
      <button
        className="theme-switch"
        aria-label={'Use ' + (dark ? 'light' : 'dark') + ' theme'}
        onClick={changeTheme}
      >
        <Moon size={20} aria-hidden="true" />
        <Sun size={20} aria-hidden="true" />
      </button>
    </ViewTransition>
  )
}

function Header({ page, manual, toggle }) {
  return (
    <header>
      <a href="#home" className="logo" aria-label="Home, Rishi Rana">
        <svg width="54" height="32" viewBox="0 0 56 32" aria-hidden="true" fill="currentColor">
          <g transform="translate(4 2) skewX(-8)">
            <path
              id="rr-bowl"
              fillRule="evenodd"
              d="M0 0H13.4C20 0 23.7 3.8 23.7 9.3S19.9 18.6 13.4 18.6H7V28H0ZM7 6V12.6H13.1C15.5 12.6 16.9 11.5 16.9 9.3S15.5 6 13.1 6Z"
            />
            <path d="M9.1 17.8H17.5L25.2 28H16.8Z" />
            <g transform="translate(26)">
              <use href="#rr-bowl" />
              <path className="rr-leg" d="M9.1 17.8H17.5L25.2 28H16.8Z" />
            </g>
          </g>
        </svg>
      </a>
      <nav>
        <a href="#quickdrop" aria-current={page > 0 && page < 4 ? 'location' : undefined}>
          Work
        </a>
        <a href="#profile" aria-current={page === 4 ? 'location' : undefined}>
          Profile
        </a>
        <a href={'mailto:' + email}>Contact {linkArrow}</a>
      </nav>
      <div className="tools">
        <button
          className="motor"
          aria-pressed={manual}
          title={manual ? 'Play motion' : 'Pause motion'}
          onClick={toggle}
          aria-label={
            manual && reduce.matches ? 'Motion paused. Play motion' : manual ? 'Play motion' : 'Pause motion'
          }
        >
          {manual ? <Play size={17} /> : <Pause size={17} />}
          {manual && reduce.matches && <span className="motion-status">Motion paused</span>}
        </button>
        <ThemeSwitch />
        <a className="resume" aria-label="Download resume (PDF)" download href="/Rishi-Rana-Resume.pdf">
          Resume <Download size={16} />
        </a>
      </div>
    </header>
  )
}
function cueTrack(index) {
  control.cue = index
  publish()
}
function Opening() {
  const heading = useRef(null)
  useLayoutEffect(() => {
    if (!revealAtStart || reduce.matches) return
    const reveal = heading.current.animate([{ clipPath: 'inset(100% 0 0)' }, { clipPath: 'inset(0)' }], {
      duration: 340,
      easing: 'ease-out',
    })
    const finish = () => reveal.cancel()
    addEventListener('scroll', finish, { once: true, passive: true })
    return () => {
      removeEventListener('scroll', finish)
      finish()
    }
  }, [])
  return (
    <section
      id="home"
      tabIndex="-1"
      className="chapter opening"
      style={{ '--hold-space': tuning.openingHold * 100 + 'svh' }}
    >
      <div className="intro">
        <div className="availability">
          <i aria-hidden="true" />
          Open to internships
        </div>
        <div className="billboard">
          <h1 ref={heading}>
            <span>Rishi</span> <span>Rana</span>
          </h1>
          <div className="slot" />
        </div>
        <div className="role">
          <p>Full Stack Engineer</p>
          <small>Mumbai, India</small>
        </div>
        <div className="index" role="navigation" aria-label="Projects">
          <div className="tracks">
            {tracks.map((item, i) => (
              <a
                key={item.id}
                href={'#' + item.id}
                onPointerEnter={(e) => {
                  if (e.pointerType !== 'touch') cueTrack(i)
                }}
                onPointerLeave={() => cueTrack(-1)}
                onFocus={() => cueTrack(i)}
                onBlur={() => cueTrack(-1)}
              >
                <b>0{i + 1}</b>
                <div>
                  <strong>{item.short || item.title}</strong>
                  <span>{item.description}</span>
                </div>
                <ArrowDown size={21} />
              </a>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
function Gallery({ track }) {
  const [open, setOpen] = useState(false),
    [zoom, setZoom] = useState(false)
  const [idx, pick] = useState(track.pictures.length > 1 && mobile.matches ? 1 : 0)
  const [title, file, w, h, alt] = track.pictures[idx]
  const dialog = useRef(),
    trigger = useRef()
  useEffect(() => {
    if (open) dialog.current.showModal()
  }, [open])
  return (
    <>
      <button
        className="capture"
        ref={trigger}
        onClick={() => setOpen(true)}
        aria-label={'View screenshot' + (track.pictures.length > 1 ? 's' : '') + ' of ' + track.title}
      >
        <img
          src={'/projects/previews/' + file.replace(/\.\w+$/, '.webp')}
          loading="lazy"
          decoding="async"
          fetchPriority="low"
          alt=""
          width={w}
          height={h}
        />
        <span>View screenshot{track.pictures.length > 1 ? 's' : ''}</span>
        <Maximize2 size={16} />
      </button>
      {open && (
        <dialog
          aria-label={track.title + ' screenshots'}
          ref={dialog}
          onClick={(e) => {
            if (e.target === dialog.current) dialog.current.close()
          }}
          onClose={() => {
            setZoom(false)
            setOpen(false)
            trigger.current.focus({ preventScroll: true })
          }}
        >
          <div className="bar">
            {track.pictures.map(([name], i) => (
              <button
                key={name}
                onClick={() => {
                  pick(i)
                  setZoom(false)
                }}
                aria-pressed={title === name}
              >
                {name}
              </button>
            ))}
            <button
              className="magnify"
              onClick={() => setZoom(!zoom)}
              aria-label={zoom ? 'Fit image' : 'Zoom in'}
            >
              {zoom ? <ZoomOut /> : <ZoomIn />}
            </button>
            <button aria-label="Close" onClick={() => dialog.current.close()}>
              <X />
            </button>
          </div>
          <div className={zoom ? 'viewer zoom' : 'viewer'} role="region" aria-label="Screenshot" tabIndex="0">
            <img
              key={file}
              onClick={() => setZoom(!zoom)}
              src={'/projects/' + file}
              alt={alt}
              width={w}
              height={h}
            />
          </div>
        </dialog>
      )}
    </>
  )
}
function ProjectStudy({ track }) {
  const dialog = useRef(null)
  const trigger = useRef(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (open) dialog.current.showModal()
  }, [open])
  const study = track.study
  const source =
    github + '/' + track.repo + '/blob/main/' + study.source + '#L' + study.first + '-L' + study.last
  const heading = track.id + '-study'
  return (
    <>
      <button
        className="open-study"
        aria-label={'How I built it, ' + track.title}
        ref={trigger}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <CodeXml aria-hidden="true" size={20} /> How I built it
      </button>
      {open && (
        <dialog
          className="study"
          ref={dialog}
          aria-labelledby={heading}
          onClick={(e) => {
            if (e.target === dialog.current) dialog.current.close()
          }}
          onClose={() => {
            setOpen(false)
            trigger.current.focus({ preventScroll: true })
          }}
        >
          <div className="study-header">
            <strong>{track.short || track.title}</strong>
            <button aria-label="Close project details" onClick={() => dialog.current.close()}>
              <X size={22} />
            </button>
          </div>
          <article>
            <h2 id={heading}>{study.title}</h2>
            <p>{study.decision}</p>
            <div className="study-columns">
              <div>
                <h3>Data flow</h3>
                <ol className="flow">
                  {study.flow.map(([from, what, to]) => (
                    <li key={what}>
                      <strong>{from}</strong>
                      <span>
                        <span>{what}</span>
                        <ArrowRight size={19} aria-hidden="true" />
                      </span>
                      <strong>{to}</strong>
                    </li>
                  ))}
                </ol>
              </div>
              <div>
                <h3>Implementation</h3>
                <a
                  className="source-link"
                  href={source}
                  aria-label={
                    study.source.split('/').pop() + ' · ' + study.first + '–' + study.last + ' on GitHub'
                  }
                >
                  {study.source.split('/').pop()} · {study.first}–{study.last} {linkArrow}
                </a>
                <pre>
                  <code>
                    {study.code.split('\n').map((line, i) => (
                      <span key={i}>
                        {line}
                        {i < study.last - study.first ? '\n' : ''}
                      </span>
                    ))}
                  </code>
                </pre>
                <p>{study.why}</p>
              </div>
              <div>
                <h3>Trade-off</h3>
                <p>{study.limit}</p>
              </div>
              <div>
                <h3>{study.result}</h3>
                <p>{study.proof}</p>
              </div>
            </div>
          </article>
        </dialog>
      )}
    </>
  )
}
function Track({ track, i }) {
  const [step, set] = useState(0)
  const repo = github + '/' + track.repo
  const next = tracks[i + 1]
  return (
    <section id={track.id} tabIndex="-1" className={'chapter spread track track' + i}>
      <div className="slot" />
      <div className="copy">
        <div className="caption">
          <span>0{i + 1} / 03</span>
          <span>{track.tech}</span>
        </div>
        <h2>{track.title}</h2>
        <p>{track.intro}</p>
        <div className="steps" role="group" aria-label={'Explore ' + track.title}>
          {track.steps.map(([name], j) => (
            <button
              aria-pressed={step === j}
              key={j}
              onClick={() => {
                set(j)
                control.steps[i] = j
                publish()
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <div aria-live="polite" className="explanation">
          <p key={step}>{track.steps[step][1]}</p>
        </div>
        <div className="project-tools">
          <Gallery track={track} />
          <ProjectStudy track={track} />
        </div>
        <div className="links">
          <a href={track.demo || repo + track.local}>
            {track.demo ? 'Live demo' : 'Run locally'} {linkArrow}
          </a>
          <a href={repo} aria-label={'GitHub code for ' + track.title}>
            GitHub {linkArrow}
          </a>
          <a
            href={'#' + (next?.id || 'profile')}
            aria-label={'Next, ' + (next?.short || next?.title || 'Profile')}
          >
            Next <ArrowDown size={17} />
          </a>
        </div>
      </div>
    </section>
  )
}
function Activity() {
  const area = useRef(null),
    [rows, set] = useState(null)
  useEffect(() => {
    const abort = new AbortController()
    const observer = new IntersectionObserver(
      async ([entry]) => {
        if (!entry.isIntersecting) return
        observer.disconnect()
        try {
          const response = await fetch('https://api.github.com/users/' + owner + '/events/public', {
            signal: abort.signal,
          })
          if (response.ok) {
            const recent = ownedEvents(await response.json())
            if (recent.length) set(recent)
          }
        } catch {
          /* Keep the labeled snapshot offline. */
        }
      },
      { rootMargin: '200px' },
    )
    observer.observe(area.current)
    return () => {
      observer.disconnect()
      abort.abort()
    }
  }, [])
  return (
    <div className="activity" ref={area}>
      <h3>
        GitHub activity <small>{rows ? 'Recent pushes' : 'Saved snapshot'}</small>
      </h3>
      {(rows || saved).map(([name, msg, url]) => (
        <a key={url} href={url}>
          <strong>{name}</strong> <span>{msg}</span> {linkArrow}
        </a>
      ))}
    </div>
  )
}
function Profile() {
  return (
    <section className="chapter spread profile" id="profile" tabIndex="-1">
      <div className="slot" />
      <div className="copy">
        <div className="bio">
          <img src="/rishi-rana-320.webp" alt="My portrait" width="320" height="320" loading="lazy" />
          <div>
            <h2>About me</h2>
            <p>
              I’m in my final year of a B.Voc in Software Development at Thakur College of Engineering &amp;
              Technology in Mumbai.
            </p>
          </div>
        </div>
        <div className="about-copy">
          <p>
            I’m looking for a full-stack internship. I build interfaces in React and APIs in Node.js. For
            QuickDrop, I wrote Playwright tests with two browser sessions so I could check what the sender
            sees when a recipient declines a file.
          </p>
          <p>
            I solve programming problems with my college Coding Club. At Tech Fest in 2025, I worked with
            eight volunteers to check in over 100 attendees.
          </p>
        </div>
        <div className="credentials">
          <h3>HackerRank</h3>
          <div>
            <time dateTime="2026-08">Aug 2026</time>
            <p>
              I built and deployed an AI agent for Orchestrate. I ranked <strong>498th out of 1,983</strong>.
            </p>
          </div>
          <div>
            <time dateTime="2026-07-05">Jul 2026</time>
            <p>I passed the Software Engineer Intern role certification test.</p>
          </div>
        </div>
        <h3>More projects</h3>
        <div className="more">
          {archive.map(([title, path, summary]) => (
            <a key={path} href={github + '/' + path}>
              <span>
                {title} {linkArrow}
              </span>
              <small>{summary}</small>
            </a>
          ))}
        </div>
        <Activity />
        <div className="contact">
          <a href={'mailto:' + email}>
            <span>{email}</span>
            <span>Email</span> {linkArrow}
          </a>
          <a href={github}>GitHub {linkArrow}</a>
          <a href={linkedin}>LinkedIn {linkArrow}</a>
        </div>
        <a className="rewind" href="#home">
          <RotateCcw size={18} /> Back to top <ArrowUp size={17} />
        </a>
      </div>
    </section>
  )
}
// Observe the content, not the floating WebGL stage. Nothing starts hidden.
function useSectionMotion() {
  useEffect(() => {
    if (reduce.matches || !window.IntersectionObserver) return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          entry.target.classList.add('arrived')
          observer.unobserve(entry.target)
        }
      },
      { rootMargin: '0px 0px -6% 0px' },
    )
    document
      .querySelectorAll('.track .copy, .profile .bio, .about-copy, .credentials, .more, .activity, .contact')
      .forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [])
}
const Chapters = React.memo(function Chapters() {
  return (
    <main>
      <Opening />
      {tracks.map((track, i) => (
        <Track key={track.id} track={track} i={i} />
      ))}
      <Profile />
    </main>
  )
})

function motionPreference() {
  if (reduce.matches) return true
  try {
    const saved = localStorage.getItem('rr-paused')
    if (saved !== null) return saved === 'true'
  } catch {}
  return null
}
// Start after first paint on all WebGL phones. Keep saved Pause and reduced motion.
function usePlayback() {
  const [choice, pause] = useState(motionPreference)
  const [mode, setMode] = useState('checking')
  const [notice, setNotice] = useState('')
  useEffect(() => {
    if (mode !== 'checking') return
    let secondFrame
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => {
        setMode(window.WebGL2RenderingContext ? 'active' : 'unsupported')
      })
    })
    return () => {
      cancelAnimationFrame(firstFrame)
      cancelAnimationFrame(secondFrame)
    }
  }, [mode])
  useEffect(() => {
    const preference = () => pause(motionPreference())
    reduce.addEventListener('change', preference)
    return () => reduce.removeEventListener('change', preference)
  }, [])
  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => setNotice(''), 4500)
    return () => clearTimeout(id)
  }, [notice])
  const manual = mode === 'active' || mode === 'checking' ? Boolean(choice) : true
  function toggle() {
    if (!window.WebGL2RenderingContext) {
      setNotice('This browser needs WebGL 2 to play the cassette.')
      return
    }
    setNotice('')
    if (manual) setMode('active')
    try {
      localStorage.setItem('rr-paused', String(!manual))
    } catch {}
    pause(!manual)
  }
  function fail() {
    setMode('failed')
    setNotice('3D couldn’t load. Tap Play to try again.')
  }
  return { manual, toggle, enabled: mode === 'active', fail, notice }
}

function App() {
  useSectionMotion()
  const [page, setPage] = useState(0)
  const { manual, toggle, enabled, fail, notice } = usePlayback()
  useEffect(() => {
    if (location.hash) window.scrollTo(0, document.getElementById(location.hash.slice(1))?.offsetTop || 0)
  }, [])
  return (
    <div onClick={jump} className={manual ? 'paused' : ''}>
      <a href="#quickdrop" className="skip">
        Skip to work
      </a>
      <Header page={page} manual={manual} toggle={toggle} />
      {notice && (
        <div className="playback-notice" role="status">
          {notice}
        </div>
      )}
      <Stage manual={manual} setPage={setPage} enabled={enabled} onFailure={fail} />
      <Chapters />
      {page > 0 && (
        <aside aria-label="Chapters">
          {['home', ...tracks.map((t) => t.id), 'profile'].map((id, i) => (
            <a href={'#' + id} aria-label={id} aria-current={page === i ? 'step' : undefined} key={id}>
              <i />
            </a>
          ))}
        </aside>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')).render(<App />)
