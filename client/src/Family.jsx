import { useState } from 'react'
import {
  Hospital,
  HeartHandshake,
  Check,
  ArrowUpRight,
  Clock3,
  Link2,
  ArrowRight,
  Ambulance,
  MapPin,
  ShieldCheck,
} from 'lucide-react'
import { Brand, Signal } from './Shared'
import { useFeed, time } from './api'
import './family.css'
const [, id, token] = location.hash.split('/')
const access = id && token ? { id, token } : null
const languages = {
  en: {
    name: 'English',
    departed: 'Ambulance departed',
    calculating: 'Calculating route…',
    heading: 'Family updates',
    portal: 'Family portal',
    open: 'Follow a journey',
    info: 'Paste the link from your ambulance crew or dispatcher. Updates appear here automatically.',
    link: 'Family link',
    action: 'View updates',
    invalid: 'Paste the full link from the crew.',
    retry: 'Use a different link',
    waiting: 'Waiting for hospital confirmation',
    loading: 'Loading journey…',
    error:
      'Unable to load this journey. Check your connection or request a new link.',
    progress: 'Journey progress',
    status: ['Matching', 'Pending', 'Accepted', 'En route', 'Arrived'],
    steps: [
      'Finding a hospital',
      'Awaiting confirmation',
      'Hospital confirmed',
      'Travelling to hospital',
      'Reached hospital',
    ],
    cancel: 'Case cancelled',
    destination: 'Destination',
    minutes: 'min drive',
    estimate: 'Estimate at',
    unknown: 'Drive time unavailable',
    resource: 'First aid resources',
    guide: 'Red Cross first aid steps',
    demo: 'Simulation only · No emergency dispatch',
    safe: 'This view hides patient details and exact location.',
    old: 'Estimate is more than 5 minutes old.',
    live: 'Live',
    offline: 'Reconnecting',
  },
  hi: {
    name: 'हिन्दी',
    departed: 'एम्बुलेंस रवाना हुई',
    calculating: 'रास्ते की गणना हो रही है…',
    heading: 'परिवार के लिए जानकारी',
    portal: 'परिवार पोर्टल',
    open: 'यात्रा की जानकारी देखें',
    info: 'एम्बुलेंस टीम या डिस्पैचर का भेजा हुआ लिंक यहाँ पेस्ट करें। जानकारी अपने आप अपडेट होगी।',
    link: 'परिवार का लिंक',
    action: 'जानकारी देखें',
    invalid: 'टीम का भेजा हुआ पूरा लिंक पेस्ट करें।',
    retry: 'दूसरा लिंक इस्तेमाल करें',
    waiting: 'अस्पताल की पुष्टि का इंतज़ार है',
    loading: 'जानकारी लोड हो रही है…',
    error: 'जानकारी नहीं मिल रही है। इंटरनेट जाँचें या नया लिंक माँगें।',
    progress: 'यात्रा की स्थिति',
    status: ['तलाश जारी', 'प्रतीक्षा', 'पुष्टि हुई', 'रास्ते में', 'पहुँच गए'],
    steps: [
      'अस्पताल की तलाश',
      'पुष्टि का इंतज़ार',
      'अस्पताल ने पुष्टि की',
      'अस्पताल जा रहे हैं',
      'अस्पताल पहुँच गए',
    ],
    cancel: 'केस रद्द हो गया',
    destination: 'अस्पताल',
    minutes: 'मिनट का सफ़र',
    estimate: 'अनुमान का समय',
    unknown: 'यात्रा समय उपलब्ध नहीं है',
    resource: 'प्राथमिक उपचार',
    guide: 'रेड क्रॉस की जानकारी (अंग्रेज़ी)',
    demo: 'केवल अभ्यास · आपातकालीन सेवा नहीं',
    safe: 'मरीज़ की निजी जानकारी और सटीक स्थान यहाँ नहीं दिखते।',
    old: 'अनुमान 5 मिनट से अधिक पुराना है।',
    live: 'लाइव',
    offline: 'दोबारा जुड़ रहे हैं',
  },
  mr: {
    name: 'मराठी',
    departed: 'रुग्णवाहिका निघाली',
    calculating: 'मार्ग शोधत आहोत…',
    heading: 'कुटुंबासाठी माहिती',
    portal: 'कुटुंब पोर्टल',
    open: 'प्रवासाची माहिती पहा',
    info: 'रुग्णवाहिका पथकाने किंवा नियंत्रण कक्षाने पाठवलेली लिंक इथे पेस्ट करा. माहिती आपोआप अपडेट होईल.',
    link: 'कुटुंबासाठी लिंक',
    action: 'माहिती पहा',
    invalid: 'पथकाने पाठवलेली संपूर्ण लिंक पेस्ट करा.',
    retry: 'दुसरी लिंक वापरा',
    waiting: 'रुग्णालयाच्या पुष्टीची प्रतीक्षा आहे',
    loading: 'माहिती मिळवत आहोत…',
    error: 'माहिती मिळाली नाही. इंटरनेट तपासा किंवा नवीन लिंक मागवा.',
    progress: 'प्रवासाची स्थिती',
    status: ['शोध सुरू', 'प्रतीक्षा', 'पुष्टी मिळाली', 'मार्गावर', 'पोहोचले'],
    steps: [
      'रुग्णालयाचा शोध',
      'पुष्टीची प्रतीक्षा',
      'रुग्णालयाने पुष्टी केली',
      'रुग्णालयाकडे प्रवास सुरू',
      'रुग्णालयात पोहोचले',
    ],
    cancel: 'केस रद्द झाली',
    destination: 'रुग्णालय',
    minutes: 'मिनिटांचा प्रवास',
    estimate: 'अंदाजाची वेळ',
    unknown: 'प्रवासाची वेळ उपलब्ध नाही',
    resource: 'प्रथमोपचार',
    guide: 'रेड क्रॉसची माहिती (इंग्रजी)',
    demo: 'फक्त सरावासाठी · आपत्कालीन सेवा नाही',
    safe: 'रुग्णाची खासगी माहिती आणि नेमके स्थान इथे दिसत नाही.',
    old: 'अंदाज ५ मिनिटांपेक्षा जुना आहे.',
    live: 'लाइव्ह',
    offline: 'पुन्हा जोडत आहोत',
  },
}
function Entry({ t }) {
  const [invalid, set] = useState(false)
  function submit(e) {
    e.preventDefault()
    const hash = new FormData(e.target).get('link').trim().split('#').pop()
    if (!/^family\/[\da-f-]{36}\/[\da-f]{48}$/i.test(hash)) return set(true)
    location.replace('/family/?open=1#' + hash)
    if (location.search === '?open=1') location.reload()
  }
  return (
    <form className="card stack" onSubmit={submit}>
      <Link2 />
      <h2>{t.open}</h2>
      <p>{t.info}</p>
      <label>
        {t.link}
        <input
          required
          name="link"
          autoComplete="off"
          placeholder="https://…"
        />
      </label>
      {invalid && <p className="danger">{t.invalid}</p>}
      <button>
        {t.action}
        <ArrowRight />
      </button>
      <small className="privacy">
        <ShieldCheck />
        {t.safe}
      </small>
    </form>
  )
}
function Journey({ t }) {
  const { state, online, error, received } = useFeed(access)
  if (error || !state)
    return (
      <section className="card stack">
        <h2>{error ? t.error : t.loading}</h2>
        {error && <a href="/family/">{t.retry}</a>}
      </section>
    )
  const { status, destination, eta, asOf, moving } = state
  const index = [
    'Matching',
    'Pending',
    'Accepted',
    'En route',
    'Arrived',
  ].indexOf(status)
  // Departure can precede the first confirmation or a new hospital search.
  const steps = moving ? [3, 0, 1, 2, 4] : [0, 1, 2, 3, 4]
  const progress = steps.indexOf(index)
  return (
    <>
      <section className="familyhero" aria-live="polite">
        <div className="row">
          <span className="badge">
            {moving ? t.status[3] : t.status[index] || t.cancel}
          </span>
          <Signal online={online} labels={t} />
        </div>
        <div className="route-art" aria-hidden="true">
          <MapPin />
          <i />
          <Ambulance />
          <i />
          <Hospital />
        </div>
        <div>
          <small>{t.destination}</small>
          <h2>
            {destination ||
              (index < 0 ? t.cancel : index === 0 ? t.steps[0] : t.waiting)}
          </h2>
        </div>
        {destination && index !== 4 && (
          <div className="estimate">
            <Clock3 />
            {state.calculating
              ? t.calculating
              : eta === null
                ? t.unknown
                : eta +
                  ' ' +
                  t.minutes +
                  ' · ' +
                  t.estimate +
                  ' ' +
                  time(asOf) +
                  ' IST'}
            {eta !== null && received - asOf > 300000 && <small>{t.old}</small>}
          </div>
        )}
      </section>
      <div className="familygrid">
        <section className="card stack">
          <h2>{t.progress}</h2>
          {index < 0 ? (
            <p>{t.cancel}</p>
          ) : (
            steps.map((stage, i) => (
              <div
                key={i}
                aria-current={i === progress ? 'step' : undefined}
                className={'step ' + (i <= progress ? 'complete' : '')}
              >
                <span>{i <= progress ? <Check /> : i + 1}</span>
                {moving && stage === 3 ? t.departed : t.steps[stage]}
              </div>
            ))
          )}
        </section>
        <div className="stack">
          <section className="card stack">
            <h3>
              <ShieldCheck />
              {t.portal}
            </h3>
            <p>{t.safe}</p>
            <a href="/family/">
              {t.retry}
              <ArrowRight />
            </a>
          </section>
          <section className="card stack">
            <h3>
              <HeartHandshake />
              {t.resource}
            </h3>
            <a
              href="https://www.redcross.org/take-a-class/first-aid/performing-first-aid/first-aid-steps"
              target="_blank"
              rel="noreferrer"
            >
              {t.guide}
              <ArrowUpRight />
            </a>
          </section>
        </div>
      </div>
    </>
  )
}
export default function Family() {
  const [lang, set] = useState(
    () => sessionStorage.getItem('gr-language') || 'en',
  )
  const t = languages[lang] || languages.en
  return (
    <div className="family" lang={lang}>
      <header>
        <Brand />
        <select
          value={lang}
          aria-label="Language"
          onChange={(e) => {
            set(e.target.value)
            sessionStorage.setItem('gr-language', e.target.value)
          }}
        >
          {Object.entries(languages).map(([code, l]) => (
            <option value={code} key={code}>
              {l.name}
            </option>
          ))}
        </select>
      </header>
      <main className="stack">
        <h1>{t.heading}</h1>
        {access ? <Journey t={t} /> : <Entry t={t} />}
        <small>{t.demo}</small>
      </main>
    </div>
  )
}
