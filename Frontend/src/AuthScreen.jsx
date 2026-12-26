import { useEffect, useState } from 'react'
import { ArrowLeft, Check, Eye, EyeOff, Lock, Mail, MapPin, Moon, Sun, User } from 'lucide-react'
import { condition, getAir, getWeather, temperature } from './weather'
import './AuthScreen.css'

const VN_PROVINCES = [
  { name: 'Hà Nội', country: 'Việt Nam', latitude: 21.0285, longitude: 105.8542 },
  { name: 'TP. Hồ Chí Minh', country: 'Việt Nam', latitude: 10.8231, longitude: 106.6297 },
  { name: 'Đà Nẵng', country: 'Việt Nam', latitude: 16.0544, longitude: 108.2022 },
  { name: 'Hải Phòng', country: 'Việt Nam', latitude: 20.8449, longitude: 106.6881 },
  { name: 'Đà Lạt', country: 'Việt Nam', latitude: 11.9404, longitude: 108.4583 },
  { name: 'Nha Trang', country: 'Việt Nam', latitude: 12.2388, longitude: 109.1967 },
  { name: 'Huế', country: 'Việt Nam', latitude: 16.4637, longitude: 107.5909 },
  { name: 'Cần Thơ', country: 'Việt Nam', latitude: 10.0452, longitude: 105.7469 },
  { name: 'Vũng Tàu', country: 'Việt Nam', latitude: 10.346, longitude: 107.0843 },
  { name: 'Sa Pa', country: 'Việt Nam', latitude: 22.3364, longitude: 103.8438 },
  { name: 'Phú Quốc', country: 'Việt Nam', latitude: 10.2899, longitude: 103.984 },
  { name: 'Hạ Long', country: 'Việt Nam', latitude: 20.9712, longitude: 107.0448 },
  { name: 'Quy Nhơn', country: 'Việt Nam', latitude: 13.7829, longitude: 109.2197 },
  { name: 'Vinh', country: 'Việt Nam', latitude: 18.6796, longitude: 105.6813 },
  { name: 'Buôn Ma Thuột', country: 'Việt Nam', latitude: 12.6667, longitude: 108.05 },
]

function pickRandomProvince(excludeName) {
  const pool = VN_PROVINCES.filter(p => p.name !== excludeName)
  return pool[Math.floor(Math.random() * pool.length)] || VN_PROVINCES[0]
}

function themeByCurrentTime() {
  const h = new Date().getHours()
  return h >= 18 || h < 5 ? 'dark' : 'light'
}

export default function AuthScreen({ city, weather, air, cities, settings, tr, canCancel = false, onSuccess, onCancel }) {
  const [theme, setTheme] = useState(themeByCurrentTime)
  const [manualTheme, setManualTheme] = useState(false)
  const [view, setView] = useState('login')
  const [spotCity, setSpotCity] = useState(() => pickRandomProvince())
  const [spotWeather, setSpotWeather] = useState(null)
  const [spotAir, setSpotAir] = useState(null)

  useEffect(() => {
    const timer = setInterval(() => {
      setSpotCity(prev => pickRandomProvince(prev?.name))
    }, 60000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!spotCity) return
    const controller = new AbortController()
    Promise.all([
      getWeather(spotCity, controller.signal).catch(() => null),
      getAir(spotCity, controller.signal).catch(() => null),
    ]).then(([w, a]) => {
      if (controller.signal.aborted) return
      if (w) setSpotWeather(w)
      if (a) setSpotAir(a)
    })
    return () => controller.abort()
  }, [spotCity])

  useEffect(() => {
    if (manualTheme) return
    const syncTimeTheme = () => setTheme(themeByCurrentTime())
    syncTimeTheme()
    const timer = setInterval(syncTimeTheme, 60000)
    return () => clearInterval(timer)
  }, [manualTheme])
  const [showPass, setShowPass] = useState(false)
  const [showRegPass, setShowRegPass] = useState(false)

  // Login state
  const [loginEmail, setLoginEmail] = useState('')
  const [loginPass, setLoginPass] = useState('')
  const [remember, setRemember] = useState(true)
  const [loginErr, setLoginErr] = useState('')

  // Register state
  const [regName, setRegName] = useState('')
  const [regCity, setRegCity] = useState(city?.name || 'Hà Nội')
  const [regEmail, setRegEmail] = useState('')
  const [regPass, setRegPass] = useState('')
  const [regPass2, setRegPass2] = useState('')
  const [agree, setAgree] = useState(true)
  const [regErr, setRegErr] = useState('')

  // Forgot state
  const [forgotEmail, setForgotEmail] = useState('')
  const [forgotErr, setForgotErr] = useState('')
  const [forgotSent, setForgotSent] = useState(false)

  const passScore = (() => {
    let s = 0
    if (regPass.length >= 6) s++
    if (regPass.length >= 10) s++
    if (/[A-Z]/.test(regPass) && /[0-9]/.test(regPass)) s++
    if (/[^A-Za-z0-9]/.test(regPass)) s++
    return s
  })()
  const scoreColors = ['var(--auth-red)', 'var(--auth-amber)', 'var(--auth-blue)', 'var(--auth-green)']
  const scoreLabels = [
    tr('Chưa nhập', 'Empty'),
    tr('Yếu', 'Weak'),
    tr('Trung bình', 'Fair'),
    tr('Khá mạnh', 'Strong'),
    tr('Rất mạnh', 'Very strong'),
  ]

  const switchView = next => {
    setView(next)
    setLoginErr('')
    setRegErr('')
    setForgotErr('')
    setForgotSent(false)
  }

  const [submitting, setSubmitting] = useState(false)

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i
  const BUILTIN_ACCOUNTS = [
    { email: 'admin@weatherly.vn', password: 'Admin@2026', name: 'An Nguyen', role: 'super_admin' },
    { email: 'an.nguyen@gmail.com', password: 'Weather@2026', name: 'An Nguyen', role: 'user' },
  ]

  const getLocalAccounts = () => {
    const saved = (() => { try { return JSON.parse(localStorage.getItem('weatherly_registered_users') || '[]') } catch { return [] } })()
    const map = new Map(BUILTIN_ACCOUNTS.map(a => [a.email, a]))
    saved.forEach(u => { if (u?.email) map.set(u.email.toLowerCase(), { ...u, role: u.role || 'user' }) })
    return map
  }

  const saveLocalAccount = acc => {
    try {
      const saved = JSON.parse(localStorage.getItem('weatherly_registered_users') || '[]')
      const next = [...saved.filter(u => u.email?.toLowerCase() !== acc.email.toLowerCase()), acc]
      localStorage.setItem('weatherly_registered_users', JSON.stringify(next))
    } catch { /* ignore */ }
  }

  // Auto-sync any accounts previously registered in localStorage (before Backend was running) into MySQL
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('weatherly_registered_users') || '[]')
      if (!Array.isArray(saved) || !saved.length) return
      Promise.all(saved.map(u =>
        u?.email && u?.password
          ? fetch('/api/auth/register', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ name: u.name || u.email.split('@')[0], email: u.email, password: u.password }),
            }).then(r => (r.ok || r.status === 409)).catch(() => false)
          : Promise.resolve(true)
      )).then(results => {
        if (results.every(Boolean)) localStorage.removeItem('weatherly_registered_users')
      })
    } catch { /* ignore */ }
  }, [])

  const handleLogin = async e => {
    e.preventDefault()
    const email = loginEmail.trim().toLowerCase()
    if (!EMAIL_RE.test(email)) {
      setLoginErr(tr('Vui lòng nhập địa chỉ email hợp lệ.', 'Please enter a valid email address.'))
      return
    }
    if (!loginPass) {
      setLoginErr(tr('Vui lòng nhập mật khẩu.', 'Please enter your password.'))
      return
    }
    setLoginErr('')
    setSubmitting(true)

    // 1. Authenticate against Backend MySQL (weather_app.users)
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: loginPass }),
      })
      const contentType = res.headers.get('content-type') || ''
      if (contentType.includes('application/json')) {
        const data = await res.json()
        if (res.ok && data.user) {
          setSubmitting(false)
          const role = data.user.role || 'user'
          onSuccess({ ...data.user, token: data.token, remember }, role === 'super_admin' ? 'admin' : 'overview')
          return
        }
        // One-time migration if user registered earlier while Backend was offline
        const localFound = getLocalAccounts().get(email)
        if (res.status === 401 && localFound && localFound.password === loginPass && !BUILTIN_ACCOUNTS.some(b => b.email === email)) {
          const mig = await fetch('/api/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: localFound.name, email, password: loginPass }),
          })
          if (mig.ok) {
            const migData = await mig.json()
            localStorage.removeItem('weatherly_registered_users')
            setSubmitting(false)
            onSuccess({ ...migData.user, token: migData.token, remember }, 'overview')
            return
          }
        }
        setSubmitting(false)
        setLoginErr(data.error || tr('Email hoặc mật khẩu không chính xác.', 'Incorrect email or password.'))
        return
      }
    } catch {
      // Backend offline -> fall through to strict local account verification
    }

    // 2. Strict local verification (NEVER allow unregistered emails or wrong passwords!)
    setSubmitting(false)
    const account = getLocalAccounts().get(email)
    if (!account) {
      setLoginErr(tr('Tài khoản không tồn tại. Vui lòng kiểm tra lại email hoặc đăng ký tài khoản mới.', 'Account does not exist. Check your email or sign up first.'))
      return
    }
    if (account.password !== loginPass) {
      setLoginErr(tr('Mật khẩu không chính xác.', 'Incorrect password.'))
      return
    }
    onSuccess({
      name: account.name,
      email: account.email,
      role: account.role || 'user',
      remember,
    }, account.role === 'super_admin' ? 'admin' : 'overview')
  }

  const handleRegister = async e => {
    e.preventDefault()
    const name = regName.trim()
    const email = regEmail.trim().toLowerCase()
    if (name.length < 2) { setRegErr(tr('Vui lòng nhập họ và tên của bạn.', 'Please enter your full name.')); return }
    if (!EMAIL_RE.test(email)) { setRegErr(tr('Email chưa đúng định dạng.', 'Invalid email format.')); return }
    if (regPass.length < 6) { setRegErr(tr('Mật khẩu phải có tối thiểu 6 ký tự.', 'Password must be at least 6 characters.')); return }
    if (regPass !== regPass2) { setRegErr(tr('Mật khẩu xác nhận không khớp.', 'Passwords do not match.')); return }
    if (!agree) { setRegErr(tr('Bạn cần đồng ý với Điều khoản & Chính sách bảo mật.', 'Please accept the terms.')); return }
    setRegErr('')
    setSubmitting(true)

    const matchedCity = cities?.find(c => c.name === regCity)

    // 1. Try saving straight to Backend MySQL first
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password: regPass }),
      })
      const contentType = res.headers.get('content-type') || ''
      if (contentType.includes('application/json')) {
        const data = await res.json()
        if (!res.ok) {
          setSubmitting(false)
          setRegErr(data.error || tr('Không thể tạo tài khoản.', 'Could not register account.'))
          return
        }
        setSubmitting(false)
        onSuccess({ ...data.user, token: data.token, defaultCity: matchedCity }, 'overview')
        return
      }
    } catch {
      // Backend offline -> fall through to strict local registration
    }

    // 2. Strict local registration (also blocks duplicate email!)
    setSubmitting(false)
    if (getLocalAccounts().has(email)) {
      setRegErr(tr('Email này đã được đăng ký. Vui lòng chuyển sang Đăng nhập.', 'This email is already registered. Please sign in.'))
      return
    }
    saveLocalAccount({ name, email, password: regPass, city: regCity, role: 'user' })
    setLoginEmail(email)
    setLoginPass(regPass)
    onSuccess({ name, email, role: 'user', defaultCity: matchedCity }, 'overview')
  }

  const handleForgot = e => {
    e.preventDefault()
    if (!forgotEmail.trim().includes('@')) {
      setForgotErr(tr('Vui lòng nhập email hợp lệ để nhận liên kết.', 'Please enter a valid email.'))
      return
    }
    setForgotErr('')
    setForgotSent(true)
  }

  const activeSpotW = spotWeather || weather
  const activeSpotA = spotAir || air
  const spotIsDay = manualTheme
    ? theme === 'light'
    : (activeSpotW?.current?.is_day != null ? Boolean(activeSpotW.current.is_day) : theme === 'light')
  const spotCode = activeSpotW?.current?.weather_code
  const spotCondObj = spotCode != null ? condition(spotCode, spotIsDay, settings.language) : null
  const spotScene = spotCondObj
    ? (spotCode >= 95 ? 'storm' : spotCondObj.icon === 'rain' ? 'rain' : spotCondObj.scene)
    : (spotIsDay ? 'sun' : 'night')
  const liveTemp = activeSpotW?.current?.temperature_2m != null
    ? temperature(activeSpotW.current.temperature_2m, settings.unit)
    : '27°'
  const liveCond = spotCondObj?.label
    || (spotIsDay ? tr('Trời nắng nhẹ, ít mây', 'Partly sunny') : tr('Trời đêm quang đãng', 'Clear night sky'))
  const liveAqi = activeSpotA?.us_aqi != null ? `AQI ${Math.round(activeSpotA.us_aqi)}` : 'AQI —'

  return (
    <div className="auth-page" data-auth-theme={theme} data-day={spotIsDay ? 'day' : 'night'} data-weather={spotScene}>
      {/* FULL-SCREEN WEATHER SKY BACKDROP */}
      {/* Day Sky */}
      <svg className="auth-sky auth-sky-day" viewBox="0 0 1200 720" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="authDSky" x2="0" y2="1">
            <stop stopColor="#173A6B" /><stop offset=".55" stopColor="#487AA8" /><stop offset="1" stopColor="#EBAA67" />
          </linearGradient>
          <radialGradient id="authDHalo">
            <stop stopColor="#FFE8AE" stopOpacity=".85" /><stop offset=".55" stopColor="#FFC76E" stopOpacity=".28" /><stop offset="1" stopColor="#FFC76E" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="authDSun">
            <stop stopColor="#FFF9DF" /><stop offset=".6" stopColor="#FFE08C" /><stop offset="1" stopColor="#F7A73B" />
          </radialGradient>
        </defs>
        <rect width="1200" height="720" fill="url(#authDSky)" />
        <g transform="translate(520 155)">
          <g className="sun-rays" stroke="#FFE8A8" strokeWidth="4" strokeLinecap="round" opacity=".32">
            <line x1="0" y1="-92" x2="0" y2="-62" /><line x1="0" y1="62" x2="0" y2="92" />
            <line x1="-92" y1="0" x2="-62" y2="0" /><line x1="62" y1="0" x2="92" y2="0" />
            <line x1="-65" y1="-65" x2="-44" y2="-44" /><line x1="44" y1="44" x2="65" y2="65" />
            <line x1="65" y1="-65" x2="44" y2="-44" /><line x1="-44" y1="44" x2="-65" y2="65" />
          </g>
        </g>
        <circle className="sun-halo" cx="520" cy="155" r="145" fill="url(#authDHalo)" />
        <circle cx="520" cy="155" r="46" fill="url(#authDSun)" />
        <g className="day-bird" fill="none" stroke="#1E3A5F" strokeWidth="2" strokeLinecap="round" opacity=".5">
          <path d="M180 190 q7 -7 14 0 q7 -7 14 0" />
          <path d="M216 176 q5 -5 10 0 q5 -5 10 0" />
        </g>
        <g fill="#FFF2C2">
          <circle className="day-mote" cx="420" cy="245" r="2.2" />
          <circle className="day-mote m2" cx="620" cy="285" r="2.6" />
          <circle className="day-mote m3" cx="310" cy="295" r="2" />
        </g>
        <g className="auth-cloud-drift" fill="#F2F7FC" opacity=".3">
          <ellipse cx="220" cy="240" rx="145" ry="28" /><ellipse cx="325" cy="228" rx="105" ry="24" />
          <ellipse cx="940" cy="195" rx="150" ry="28" />
        </g>
        <g className="auth-cloud-drift slow" fill="#FFF7E6" opacity=".2">
          <ellipse cx="640" cy="280" rx="140" ry="22" />
        </g>
        <path d="M0 540 160 465 340 520 540 430 740 505 960 445 1200 495V720H0Z" fill="#2A4D53" opacity=".85" />
        <path d="M0 605 Q240 555 480 608T960 590T1200 602V720H0Z" fill="#16323C" />
        <path d="M0 658 Q300 628 600 660T1200 650V720H0Z" fill="#0E222C" />
      </svg>

      {/* Night Sky */}
      <svg className="auth-sky auth-sky-night" viewBox="0 0 1200 720" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="authNSky" x2="0" y2="1">
            <stop stopColor="#070D1B" /><stop offset=".55" stopColor="#111F3B" /><stop offset="1" stopColor="#1E3354" />
          </linearGradient>
          <radialGradient id="authNHalo">
            <stop stopColor="#D6E6FF" stopOpacity=".54" /><stop offset=".55" stopColor="#7BA7F7" stopOpacity=".18" /><stop offset="1" stopColor="#7BA7F7" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="shootGrad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity=".95" />
            <stop offset="100%" stopColor="#93C5FD" stopOpacity="0" />
          </linearGradient>
          <mask id="authCrescent">
            <rect width="1200" height="720" fill="#FFF" />
            <circle cx="538" cy="136" r="34" fill="#000" />
          </mask>
        </defs>
        <rect width="1200" height="720" fill="url(#authNSky)" />
        <g fill="#E6F0FF">
          <circle className="star" cx="115" cy="92" r="1.8" /><circle className="star s2" cx="245" cy="64" r="1.4" />
          <circle className="star s3" cx="380" cy="112" r="2" /><circle className="star" cx="675" cy="68" r="1.5" />
          <circle className="star s2" cx="845" cy="95" r="1.9" /><circle className="star s3" cx="1035" cy="145" r="1.6" />
          <circle className="star" cx="295" cy="215" r="1.3" /><circle className="star s2" cx="720" cy="225" r="1.6" />
          <circle className="star s3" cx="92" cy="158" r="1.2" /><circle className="star" cx="950" cy="74" r="1.5" />
          <circle className="star s2" cx="1120" cy="210" r="1.4" /><circle className="star s3" cx="445" cy="175" r="1.2" />
        </g>
        <line className="shooting-star" x1="420" y1="54" x2="495" y2="20" stroke="url(#shootGrad)" strokeWidth="2" strokeLinecap="round" />
        <line className="shooting-star st2" x1="890" y1="100" x2="955" y2="70" stroke="url(#shootGrad)" strokeWidth="1.6" strokeLinecap="round" />
        <circle className="moon-halo" cx="520" cy="150" r="126" fill="url(#authNHalo)" />
        <g className="moon-orb">
          <circle cx="520" cy="150" r="40" fill="#F0F6FF" mask="url(#authCrescent)" />
        </g>
        <g className="auth-cloud-drift" fill="#233856" opacity=".48">
          <ellipse cx="260" cy="260" rx="155" ry="28" /><ellipse cx="370" cy="252" rx="105" ry="22" />
          <ellipse cx="920" cy="235" rx="160" ry="28" />
        </g>
        <g className="auth-cloud-drift slow" fill="#1B2E4A" opacity=".42">
          <ellipse cx="645" cy="296" rx="165" ry="26" />
        </g>
        <path d="M0 545 180 475 360 525 565 442 790 515 1010 455 1200 495V720H0Z" fill="#16263E" />
        <path d="M0 610 Q250 568 500 612T1000 595T1200 606V720H0Z" fill="#0F1C30" />
        <path d="M0 662 Q300 636 600 664T1200 656V720H0Z" fill="#0A1220" />
      </svg>

      {/* Cloudy Sky */}
      <svg className="auth-sky auth-sky-cloud" viewBox="0 0 1200 720" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="authCSky" x2="0" y2="1">
            <stop stopColor="#354B63" /><stop offset=".55" stopColor="#566E86" /><stop offset="1" stopColor="#7C92A6" />
          </linearGradient>
        </defs>
        <rect width="1200" height="720" fill="url(#authCSky)" />
        <g className="auth-cloud-drift" fill="#DCE6F0" opacity=".44">
          <ellipse cx="230" cy="155" rx="195" ry="42" /><ellipse cx="460" cy="138" rx="170" ry="46" />
          <ellipse cx="920" cy="165" rx="210" ry="44" />
        </g>
        <g className="auth-cloud-drift slow" fill="#C9D6E3" opacity=".38">
          <ellipse cx="640" cy="240" rx="210" ry="38" /><ellipse cx="320" cy="260" rx="175" ry="34" />
          <ellipse cx="1050" cy="255" rx="185" ry="36" />
        </g>
        <path d="M0 545 180 475 360 525 565 442 790 515 1010 455 1200 495V720H0Z" fill="#3C5365" />
        <path d="M0 610 Q250 568 500 612T1000 595T1200 606V720H0Z" fill="#283C4C" />
        <path d="M0 662 Q300 636 600 664T1200 656V720H0Z" fill="#1A2A37" />
      </svg>

      {/* Rain / Storm Sky */}
      <svg className="auth-sky auth-sky-storm" viewBox="0 0 1200 720" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="authSSky" x2="0" y2="1">
            <stop stopColor="#0C1424" /><stop offset=".6" stopColor="#1D2B40" /><stop offset="1" stopColor="#2A3A4E" />
          </linearGradient>
        </defs>
        <rect width="1200" height="720" fill="url(#authSSky)" />
        <g className="auth-cloud-drift" fill="#263448" opacity=".92">
          <ellipse cx="220" cy="145" rx="230" ry="52" /><ellipse cx="620" cy="130" rx="260" ry="58" />
          <ellipse cx="1020" cy="150" rx="240" ry="54" />
        </g>
        <g className="auth-cloud-drift slow" fill="#182334" opacity=".88">
          <ellipse cx="440" cy="210" rx="280" ry="48" /><ellipse cx="880" cy="205" rx="270" ry="46" />
        </g>
        <path d="M0 545 180 475 360 525 565 442 790 515 1010 455 1200 495V720H0Z" fill="#1C3040" />
        <path d="M0 610 Q250 568 500 612T1000 595T1200 606V720H0Z" fill="#12212E" />
        <path d="M0 662 Q300 636 600 664T1200 656V720H0Z" fill="#0A141E" />
      </svg>

      <div className="auth-bg-scrim" aria-hidden="true" />
      <div className="auth-storm-flash" aria-hidden="true" />
      <div className="auth-rain-layer" aria-hidden="true">
        {Array.from({ length: 54 }, (_, i) => (
          <i
            key={i}
            className="auth-rain-drop"
            style={{
              left: ((i * 23) % 108) + '%',
              animationDelay: (-((i * 19) % 100) / 100) + 's',
              animationDuration: (0.85 + (i % 5) * 0.14) + 's',
            }}
          />
        ))}
      </div>

      <main className="auth-shell">
        {/* LEFT SHOWCASE */}
        <section className="auth-visual" aria-label="Weatherly">
          <div className="auth-v-top">
            <button type="button" className="auth-brand" onClick={onCancel}>
              <div className="auth-logo" aria-hidden="true"><Sun size={20} /></div>
              <div>
                <b>weather<span>ly</span></b>
                <small>weather intelligence</small>
              </div>
            </button>
          </div>

          <div className="auth-v-mid">
            <h2>{tr('Chủ động trước mọi thay đổi thời tiết.', 'Stay ahead of every weather change.')}</h2>
            <p>{tr('Lưu địa điểm yêu thích, nhận cảnh báo mưa bão sớm và đồng bộ tùy chọn của bạn trên mọi thiết bị.', 'Save favorite places, get early storm alerts, and sync preferences everywhere.')}</p>
            <div className="auth-mini-weather" key={spotCity.name}>
              <div>
                <div className="city">{spotCity.name}, {spotCity.country}</div>
                <div className="desc">{liveCond} · {liveAqi}</div>
              </div>
              <div className="deg">{liveTemp}</div>
            </div>
          </div>

          <div className="auth-v-foot auth-highlights">
            <span><i className="auth-check-dot">✓</i> {tr('Dự báo theo giờ & 7 ngày trực quan', 'Clear hourly & 7-day forecasts')}</span>
            <span><i className="auth-check-dot">✓</i> {tr('Cảnh báo dông bão, UV cao & AQI theo khu vực', 'Storm, high UV & AQI regional alerts')}</span>
            <span><i className="auth-check-dot">✓</i> {tr('Tự động sáng ban ngày, dịu mắt vào ban đêm', 'Automatic day/night adaptive theme')}</span>
          </div>
        </section>

        {/* RIGHT FORM PANE */}
        <section className="auth-form-pane">
          <div className="auth-form-inner">
          <div className="auth-pane-top">
            <div className="auth-tabs" role="tablist">
              <button className={view === 'login' ? 'active' : ''} role="tab" aria-selected={view === 'login'} onClick={() => switchView('login')}>{tr('Đăng nhập', 'Sign in')}</button>
              <button className={view === 'register' ? 'active' : ''} role="tab" aria-selected={view === 'register'} onClick={() => switchView('register')}>{tr('Đăng ký', 'Sign up')}</button>
            </div>
            <div className="auth-top-btns">
              {canCancel && (
                <button type="button" className="auth-icon-btn" title={tr('Quay lại ứng dụng', 'Back to app')} aria-label={tr('Quay lại', 'Back')} onClick={onCancel}>
                  <ArrowLeft size={16} />
                </button>
              )}
              <button type="button" className="auth-icon-btn auth-theme-toggle" title={tr('Đổi sáng / tối', 'Toggle theme')} aria-label={tr('Đổi sáng tối', 'Toggle theme')} onClick={() => { setManualTheme(true); setTheme(theme === 'light' ? 'dark' : 'light') }}>
                {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
              </button>
            </div>
          </div>

          {view === 'login' && (
            <div className="auth-form-body">
              <h1>{tr('Chào mừng trở lại', 'Welcome back')}</h1>
              <p className="auth-sub">{tr('Đăng nhập để tiếp tục theo dõi bản tin thời tiết cá nhân hóa của bạn.', 'Sign in to continue your personalized weather briefing.')}</p>
              {loginErr && <div className="auth-err" role="alert">{loginErr}</div>}

              <form onSubmit={handleLogin} noValidate>
                <div className="auth-field">
                  <label htmlFor="auth-login-email">Email</label>
                  <div className="auth-input-wrap">
                    <span className="auth-input-ico"><Mail size={15} /></span>
                    <input id="auth-login-email" className="auth-input" type="email" placeholder="ten@email.com" value={loginEmail} onChange={e => setLoginEmail(e.target.value)} required />
                  </div>
                </div>

                <div className="auth-field">
                  <label htmlFor="auth-login-pass">{tr('Mật khẩu', 'Password')}</label>
                  <div className="auth-input-wrap">
                    <span className="auth-input-ico"><Lock size={15} /></span>
                    <input id="auth-login-pass" className="auth-input has-eye" type={showPass ? 'text' : 'password'} placeholder={tr('Nhập mật khẩu', 'Enter password')} value={loginPass} onChange={e => setLoginPass(e.target.value)} required />
                    <button type="button" className="auth-eye-btn" onClick={() => setShowPass(!showPass)} aria-label={tr('Hiện ẩn mật khẩu', 'Toggle password')}>
                      {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>

                <div className="auth-meta-row">
                  <label className="auth-check"><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} /> {tr('Ghi nhớ đăng nhập', 'Remember me')}</label>
                  <button type="button" className="auth-link" onClick={() => switchView('forgot')}>{tr('Quên mật khẩu?', 'Forgot password?')}</button>
                </div>

                <button type="submit" className="auth-submit" disabled={submitting}>
                  {submitting ? tr('Đang kiểm tra...', 'Verifying...') : tr('Đăng nhập', 'Sign in')}
                </button>
              </form>

              <div className="auth-trust">
                <div className="auth-trust-card">
                  <span className="auth-trust-head"><Lock size={13} /> {tr('Bảo mật tài khoản', 'Account security')}</span>
                  <small>{tr('Mật khẩu được mã hóa an toàn và lưu phiên linh hoạt.', 'Encrypted credentials with flexible session persistence.')}</small>
                </div>
                <div className="auth-trust-card">
                  <span className="auth-trust-head"><i className="auth-live-dot" /> {tr('Hệ thống trực tuyến', 'Service online')}</span>
                  <small>{tr('Đồng bộ thời tiết, AQI và cảnh báo theo thời gian thực.', 'Real-time weather, AQI, and alert synchronization.')}</small>
                </div>
              </div>
            </div>
          )}

          {view === 'register' && (
            <div className="auth-form-body">
              <h1>{tr('Tạo tài khoản mới', 'Create an account')}</h1>
              <p className="auth-sub">{tr('Miễn phí — thiết lập thành phố mặc định và nhận cảnh báo sớm.', 'Free — set your default city and receive early alerts.')}</p>
              {regErr && <div className="auth-err" role="alert">{regErr}</div>}

              <form onSubmit={handleRegister} noValidate>
                <div className="auth-row-2">
                  <div className="auth-field">
                    <label htmlFor="auth-reg-name">{tr('Họ và tên', 'Full name')}</label>
                    <div className="auth-input-wrap">
                      <span className="auth-input-ico"><User size={15} /></span>
                      <input id="auth-reg-name" className="auth-input" placeholder="Nguyễn Văn An" value={regName} onChange={e => setRegName(e.target.value)} required />
                    </div>
                  </div>
                  <div className="auth-field">
                    <label htmlFor="auth-reg-city">{tr('Thành phố mặc định', 'Default city')}</label>
                    <div className="auth-input-wrap">
                      <span className="auth-input-ico"><MapPin size={15} /></span>
                      <select id="auth-reg-city" className="auth-select" value={regCity} onChange={e => setRegCity(e.target.value)}>
                        {(cities || []).map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                      </select>
                    </div>
                  </div>
                </div>

                <div className="auth-field">
                  <label htmlFor="auth-reg-email">Email</label>
                  <div className="auth-input-wrap">
                    <span className="auth-input-ico"><Mail size={15} /></span>
                    <input id="auth-reg-email" className="auth-input" type="email" placeholder="ban@email.com" value={regEmail} onChange={e => setRegEmail(e.target.value)} required />
                  </div>
                </div>

                <div className="auth-row-2">
                  <div className="auth-field">
                    <label htmlFor="auth-reg-p1">{tr('Mật khẩu', 'Password')}</label>
                    <div className="auth-input-wrap">
                      <span className="auth-input-ico"><Lock size={15} /></span>
                      <input id="auth-reg-p1" className="auth-input has-eye" type={showRegPass ? 'text' : 'password'} placeholder={tr('Tối thiểu 6 ký tự', 'Min 6 chars')} value={regPass} onChange={e => setRegPass(e.target.value)} required />
                      <button type="button" className="auth-eye-btn" onClick={() => setShowRegPass(!showRegPass)} aria-label="Toggle">
                        {showRegPass ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                  </div>
                  <div className="auth-field">
                    <label htmlFor="auth-reg-p2">{tr('Xác nhận mật khẩu', 'Confirm password')}</label>
                    <div className="auth-input-wrap">
                      <span className="auth-input-ico"><Check size={15} /></span>
                      <input id="auth-reg-p2" className="auth-input" type={showRegPass ? 'text' : 'password'} placeholder={tr('Nhập lại mật khẩu', 'Repeat password')} value={regPass2} onChange={e => setRegPass2(e.target.value)} required />
                    </div>
                  </div>
                </div>

                <div className="auth-strength">
                  <div className="auth-strength-bars">
                    {[1, 2, 3, 4].map(i => (
                      <i key={i} style={{ background: i <= passScore ? scoreColors[Math.max(0, passScore - 1)] : 'var(--auth-line)' }} />
                    ))}
                  </div>
                  <span className="auth-strength-text">{tr('Độ mạnh mật khẩu:', 'Strength:')} {scoreLabels[passScore]}</span>
                </div>

                <div className="auth-meta-row" style={{ marginTop: 12 }}>
                  <label className="auth-check"><input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} /> {tr('Tôi đồng ý với Điều khoản & Chính sách bảo mật', 'I agree to the Terms & Privacy Policy')}</label>
                </div>

                <button type="submit" className="auth-submit" disabled={submitting}>
                  {submitting ? tr('Đang tạo tài khoản...', 'Creating account...') : tr('Tạo tài khoản', 'Create account')}
                </button>
              </form>
            </div>
          )}

          {view === 'forgot' && (
            <div className="auth-form-body">
              <h1>{tr('Khôi phục mật khẩu', 'Reset password')}</h1>
              <p className="auth-sub">{tr('Nhập email đã đăng ký, Weatherly sẽ gửi liên kết đặt lại mật khẩu cho bạn.', 'Enter your email and we will send a password reset link.')}</p>
              {forgotErr && <div className="auth-err" role="alert">{forgotErr}</div>}
              {forgotSent && (
                <div className="auth-ok">
                  <b>{tr('Đã gửi hướng dẫn khôi phục!', 'Reset instructions sent!')}</b>
                  <span>{tr('Liên kết đặt lại mật khẩu đã được gửi tới', 'A reset link was sent to')} {forgotEmail}.</span>
                </div>
              )}

              <form onSubmit={handleForgot} noValidate>
                <div className="auth-field">
                  <label htmlFor="auth-forgot-email">{tr('Email đăng ký', 'Registered email')}</label>
                  <div className="auth-input-wrap">
                    <span className="auth-input-ico"><Mail size={15} /></span>
                    <input id="auth-forgot-email" className="auth-input" type="email" placeholder="ten@email.com" value={forgotEmail} onChange={e => setForgotEmail(e.target.value)} required />
                  </div>
                </div>
                <button type="submit" className="auth-submit">{tr('Gửi liên kết đặt lại', 'Send reset link')}</button>
              </form>

              <div style={{ marginTop: 16, textAlign: 'center' }}>
                <button type="button" className="auth-link" onClick={() => switchView('login')}>← {tr('Quay lại đăng nhập', 'Back to sign in')}</button>
              </div>
            </div>
          )}

          <div className="auth-pane-foot">
            {view === 'login' ? (
              <>{tr('Chưa có tài khoản?', "Don't have an account?")} <button type="button" className="auth-link" onClick={() => switchView('register')}>{tr('Đăng ký ngay', 'Sign up')}</button></>
            ) : (
              <>{tr('Đã có tài khoản?', 'Already have an account?')} <button type="button" className="auth-link" onClick={() => switchView('login')}>{tr('Đăng nhập', 'Sign in')}</button></>
            )}
          </div>
          </div>
        </section>
      </main>
    </div>
  )
}
