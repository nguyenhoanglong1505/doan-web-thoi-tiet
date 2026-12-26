import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  Activity, ArrowDown, ArrowRight, ArrowUp, Bell, CalendarDays, Check, ChevronRight,
  Cloud, CloudLightning, CloudMoon, CloudRain, CloudSun, Compass, Droplets, Gauge,
  Heart, Home, Layers, LocateFixed, MapPin, Menu, Moon, Search, Settings, Share2,
  SlidersHorizontal, Snowflake, Sparkles, Sun, Sunset, Wind, X,
} from 'lucide-react'
import {
  aqiLevel, alertsFor, cities, condition, getAir, getWeather, hour, hourlyFromNow, isDaylightAt, localDate,
  rain, readLocal, recommendations, searchCities, temperature, wind, writeLocal,
} from './weather'
import { greeting, resolveTheme } from './theme'
import Explore from './Explore'
import ForecastDashboard from './ForecastDashboard'
import AdminWorkspace from './AdminWorkspace'
import AuthScreen from './AuthScreen'
import { gpsCity, initialLocation, reverseGeocode } from './initialLocation'
import './App.css'

const pages = [
  ['overview', Home, 'Tổng quan', 'Overview'],
  ['forecast', CalendarDays, 'Dự báo', 'Forecast'],
  ['explore', Compass, 'Bản đồ & lịch sử', 'Map & history'],
  ['compare', Layers, 'So sánh', 'Compare'],
  ['favorites', Heart, 'Yêu thích', 'Favorites'],
  ['settings', Settings, 'Cài đặt', 'Settings'],
  ['admin', SlidersHorizontal, 'Quản trị', 'Admin'],
]
const icons = { sun: Sun, moon: Moon, partly: CloudSun, moonCloud: CloudMoon, cloud: Cloud, rain: CloudRain, storm: CloudLightning, snow: Snowflake }
const defaultSettings = { theme: 'auto', unit: 'C', language: 'vi', compact: false, hidden: [], order: ['humidity', 'wind', 'uv', 'dew', 'pressure', 'visibility'] }
const emptyWeather = {
  current: { time: '', weather_code: 0, is_day: 0 },
  daily: { time: [], sunrise: [], sunset: [], temperature_2m_max: [], temperature_2m_min: [], weather_code: [], precipitation_probability_max: [], precipitation_sum: [], uv_index_max: [] },
  hourly: { time: [] },
}

function formatUpdated(value, timezone, language) {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return ''
  const options = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }
  try { return new Intl.DateTimeFormat(language, { ...options, timeZone: timezone || undefined }).format(date) }
  catch { return new Intl.DateTimeFormat(language, options).format(date) }
}

function WeatherIcon({ code, day = true, size = 28 }) {
  const Icon = icons[condition(code, day).icon] || Cloud
  return <Icon size={size} strokeWidth={1.65} className={'weather-icon icon-' + condition(code, day).icon} aria-hidden="true" />
}

function App() {
  const [settings, setSettings] = useState(() => {
    const saved = { ...defaultSettings, ...readLocal('settings', {}) }
    if (saved.theme === 'system') saved.theme = 'auto'
    saved.order = saved.order.map(k => k === 'air' ? 'dew' : k)
    saved.hidden = saved.hidden.map(k => k === 'air' ? 'dew' : k)
    return saved
  })
  const [localHour, setLocalHour] = useState(() => new Date().getHours())
  const [favorites, setFavorites] = useState(() => readLocal('favorites', [cities[0], cities[1]]))
  const [recent, setRecent] = useState(() => readLocal('recent', []))
  const [city, setCity] = useState(() => {
    const params = new URLSearchParams(location.search)
    const lat = Number(params.get('lat')), lon = Number(params.get('lon'))
    if (params.has('lat') && params.has('lon') && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      return { id: lat + ',' + lon, latitude: lat, longitude: lon, name: params.get('name') || lat + ', ' + lon, country: '', locationSource: 'shared' }
    }
    return { ...cities[0], locationSource: 'default' }
  })
  const locationChosen = useRef(city.locationSource === 'shared')
  const [locationReady, setLocationReady] = useState(city.locationSource === 'shared')
  const [page, setPage] = useState('overview')
  const [weather, setWeather] = useState(null)
  const [weatherCityId, setWeatherCityId] = useState(null)
  const [air, setAir] = useState(null)
  const [status, setStatus] = useState('loading')
  const [updated, setUpdated] = useState('')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [searchOpen, setSearchOpen] = useState(false)
  const [selected, setSelected] = useState(0)
  const [searching, setSearching] = useState(false)
  const [revision, setRevision] = useState(0)
  const [menu, setMenu] = useState(false)
  const [notice, setNotice] = useState('')
  const [modal, setModal] = useState('')
  const [admin, setAdmin] = useState(() => readLocal('admin', { locations: [], alerts: [], tips: [], flags: { compare: true, sharing: true } }))
  const [authUser, setAuthUser] = useState(() => {
    try {
      const s = sessionStorage.getItem('weatherly_session_user')
      if (s) return JSON.parse(s)
    } catch { /* ignore */ }
    return readLocal('authUser', null)
  })
  const availableLocations = useMemo(() => [...new Map([...cities, ...admin.locations].map(c => [c.id, c])).values()]
    .filter(c => !admin.hiddenLocations?.includes(c.id) && !admin.deletedLocations?.includes(c.id)), [admin.locations, admin.hiddenLocations, admin.deletedLocations])
  const searchRef = useRef(null)
  const noticeTimer = useRef(null)
  useEffect(() => {
    if (locationChosen.current) return
    const controller = new AbortController()
    let mounted = true
    const timeout = setTimeout(() => {
      controller.abort()
      if (mounted) setLocationReady(true)
    }, 10000)
    initialLocation({
      permissions: navigator.permissions, geolocation: navigator.geolocation,
      fetchLocation: fetch, signal: controller.signal, language: settings.language,
    }).then(next => {
      if (next && !controller.signal.aborted && !locationChosen.current) setCity(next)
    }).finally(() => {
      clearTimeout(timeout)
      if (mounted) setLocationReady(true)
    })
    return () => { mounted = false; controller.abort(); clearTimeout(timeout) }
  }, [])
  const tr = (vi, en) => settings.language === 'en' ? en : vi
  const rawActiveWeather = locationReady && weatherCityId === city.id ? weather : null
  const cityOverride = admin.overrides?.[city.id]
    || Object.values(admin.overrides || {}).find(o => o?.cityName && city?.name && o.cityName.toLowerCase() === city.name.toLowerCase())
  const activeWeather = useMemo(() => {
    if (!rawActiveWeather || !cityOverride) return rawActiveWeather
    const ovTemp = Number(cityOverride.temp)
    const ovCode = cityOverride.weatherCode !== undefined && cityOverride.weatherCode !== '' ? Number(cityOverride.weatherCode) : rawActiveWeather.current.weather_code
    const ovHum = cityOverride.humidity !== undefined && cityOverride.humidity !== '' ? Number(cityOverride.humidity) : rawActiveWeather.current.relative_humidity_2m
    const ovWind = cityOverride.wind !== undefined && cityOverride.wind !== '' ? Number(cityOverride.wind) : rawActiveWeather.current.wind_speed_10m
    const ovRain = cityOverride.rainChance !== undefined && cityOverride.rainChance !== '' ? Number(cityOverride.rainChance) : null
    const ovDay = cityOverride.timeOfDay === 'day' ? 1 : cityOverride.timeOfDay === 'night' ? 0 : rawActiveWeather.current.is_day
    const nextHourly = rawActiveWeather.hourly ? {
      ...rawActiveWeather.hourly,
      temperature_2m: rawActiveWeather.hourly.temperature_2m?.map((v, i) => (i === 0 && Number.isFinite(ovTemp) ? ovTemp : v)),
      precipitation_probability: rawActiveWeather.hourly.precipitation_probability?.map((v, i) => (i === 0 && Number.isFinite(ovRain) ? ovRain : v)),
    } : rawActiveWeather.hourly
    return {
      ...rawActiveWeather,
      current: {
        ...rawActiveWeather.current,
        temperature_2m: Number.isFinite(ovTemp) ? ovTemp : rawActiveWeather.current.temperature_2m,
        apparent_temperature: Number.isFinite(ovTemp) ? ovTemp + 2 : rawActiveWeather.current.apparent_temperature,
        weather_code: Number.isFinite(ovCode) ? ovCode : rawActiveWeather.current.weather_code,
        relative_humidity_2m: Number.isFinite(ovHum) ? ovHum : rawActiveWeather.current.relative_humidity_2m,
        wind_speed_10m: Number.isFinite(ovWind) ? ovWind : rawActiveWeather.current.wind_speed_10m,
        is_day: ovDay,
      },
      hourly: nextHourly,
    }
  }, [rawActiveWeather, cityOverride])
  const display = activeWeather || emptyWeather
  const current = display.current
  const baseState = condition(current.weather_code, !!current.is_day, settings.language)
  const state = cityOverride?.cond ? { ...baseState, label: cityOverride.cond } : baseState
  let scene = state.scene
  if (scene === 'sun' || scene === 'partly') {
    const clock = hour(current.time)
    const sunrise = hour(display.daily.sunrise[0]), sunset = hour(display.daily.sunset[0])
    if (clock < '08:00' && clock >= sunrise) scene = 'dawn'
    else if (clock >= '16:00' && clock < sunset) scene = 'dusk'
    else if (current.temperature_2m >= 35) scene = 'hot'
    if (current.weather_code > 0 && scene !== state.scene) scene += '-partly'
  }
  const label = key => pages.find(p => p[0] === key)?.[settings.language === 'en' ? 3 : 2]
  const notify = message => {
    setNotice(message)
    clearTimeout(noticeTimer.current)
    noticeTimer.current = setTimeout(() => setNotice(''), 3000)
  }
  const patchSettings = patch => setSettings(previous => ({ ...previous, ...patch }))
  const changeTheme = theme => patchSettings({ theme })
  const go = target => { setPage(target); setMenu(false); window.scrollTo({ top: 0, behavior: 'smooth' }) }

  useEffect(() => { writeLocal('settings', settings); document.documentElement.lang = settings.language }, [settings])
  useEffect(() => { writeLocal('favorites', favorites) }, [favorites])
  useEffect(() => { writeLocal('recent', recent) }, [recent])
  useEffect(() => { if (locationReady) writeLocal('city', city) }, [city, locationReady])
  useEffect(() => { writeLocal('admin', admin) }, [admin])
  useEffect(() => {
    const updateClock = () => setLocalHour(new Date().getHours())
    const timer = setInterval(updateClock, 60000)
    document.addEventListener('visibilitychange', updateClock)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', updateClock) }
  }, [])
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = resolveTheme(settings.theme, localHour)
  }, [settings.theme, localHour])
  useEffect(() => {
    if (!locationReady) return
    const controller = new AbortController()
    setStatus('loading')
    setWeather(null)
    setAir(null)
    setUpdated('')
    const cached = readLocal('weather:' + city.id, null)
    if (cached) { setWeather(cached.weather); setWeatherCityId(city.id); setAir(cached.air); setUpdated(cached.updated); setStatus('cached') }
    let active = true
    const timeout = setTimeout(() => controller.abort(), 15000)
    getWeather(city, controller.signal).then(data => {
      if (controller.signal.aborted) return
      const timestamp = data._cache?.savedAt || new Date().toISOString()
      setWeather(data); setWeatherCityId(city.id); setStatus(data._cache?.stale ? 'cached' : 'live'); setUpdated(timestamp)
      writeLocal('weather:' + city.id, { weather: data, air: null, updated: timestamp })
      getAir(city, controller.signal).then(a => {
        if (controller.signal.aborted) return
        setAir(a)
        writeLocal('weather:' + city.id, { weather: data, air: a, updated: timestamp })
      }).catch(() => {}).finally(() => clearTimeout(timeout))
    }).catch(() => {
      if (active) setStatus(cached ? 'cached' : 'error')
      clearTimeout(timeout)
    })
    return () => { active = false; clearTimeout(timeout); controller.abort() }
  }, [city, revision, locationReady])
  useEffect(() => {
    const onKey = event => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k' || event.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        event.preventDefault(); searchRef.current?.focus(); setSearchOpen(true)
      }
      if (event.key === 'Escape') { setSearchOpen(false); setModal(''); setMenu(false) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => {
    if (query.trim().length < 2) { setResults([]); setSearching(false); return }
    const controller = new AbortController()
    const timer = setTimeout(() => {
      setSearching(true)
      searchCities(query.trim(), settings.language, controller.signal)
        .then(list => {
          if (!controller.signal.aborted) {
            const normalized = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
            const local = availableLocations.filter(c => normalized(c.name).includes(normalized(query.trim())))
            setResults([...local, ...list.filter(c => !admin.hiddenLocations?.includes(c.id) && !local.some(x => x.id === c.id))].slice(0, 8)); setSelected(0)
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            const normalized = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
            setResults(availableLocations.filter(c => normalized(c.name).includes(normalized(query.trim()))))
          }
        }).finally(() => { if (!controller.signal.aborted) setSearching(false) })
    }, 250)
    return () => { clearTimeout(timer); controller.abort() }
  }, [query, settings.language, availableLocations, admin.hiddenLocations])
  const chooseCity = (next, navigate = true) => {
    locationChosen.current = true
    setLocationReady(true)
    setCity(next); setRecent(list => [next, ...list.filter(c => c.id !== next.id)].slice(0, 8))
    setQuery(''); setSearchOpen(false); searchRef.current?.blur()
    if (navigate) go('overview')
  }
  const toggleFavorite = c => {
    const exists = favorites.some(f => f.id === c.id)
    setFavorites(list => exists ? list.filter(f => f.id !== c.id) : [...list, c])
    notify(exists ? tr('Đã bỏ yêu thích', 'Removed from favorites') : tr('Đã lưu yêu thích', 'Saved to favorites'))
  }
  const locate = () => {
    if (!navigator.geolocation) { notify(tr('Trình duyệt không hỗ trợ định vị', 'Location is unavailable')); return }
    notify(tr('Đang lấy vị trí…', 'Getting location…'))
    navigator.geolocation.getCurrentPosition(pos => {
      const next = gpsCity(pos, settings.language)
      chooseCity(next)
      reverseGeocode(pos, settings.language).then(named => {
        setCity(currentCity => currentCity.id === next.id && currentCity.locationSource === 'gps' ? named : currentCity)
      })
    }, () => notify(tr('Không thể lấy vị trí. Hãy kiểm tra quyền định vị.', 'Unable to access your location.')))
  }
  const hours = useMemo(() => hourlyFromNow(display), [display])
  const alertList = alertsFor(activeWeather, weatherCityId === city.id ? air : null, settings.language, admin.alertRules)
  const manualAlerts = admin.alerts.filter(a => a.active && (!a.city || a.city.toLowerCase() === city.name.toLowerCase()) && (!a.expires || new Date(a.expires) > new Date()))
  const isFavorite = favorites.some(f => f.id === city.id)
  const airLevel = aqiLevel(air?.us_aqi, settings.language)
  const updatedTime = updated ? formatUpdated(updated, city.timezone, settings.language) : ''
  const metrics = {
    humidity: [Droplets, tr('Độ ẩm', 'Humidity'), current.relative_humidity_2m + '%', tr('Độ ẩm tương đối', 'Relative humidity')],
    wind: [Wind, tr('Tốc độ gió', 'Wind speed'), wind(current.wind_speed_10m, settings.unit), tr('Gió giật ', 'Gusts ') + wind(current.wind_gusts_10m, settings.unit)],
    uv: [Sun, tr('Chỉ số UV', 'UV index'), hours[0]?.uv_index == null ? '—' : Math.round(hours[0].uv_index * 10) / 10, tr('Theo giờ hiện tại', 'Current hour')],
    dew: [Droplets, tr('Điểm sương', 'Dew point'), temperature(hours[0]?.dew_point_2m, settings.unit), tr('Theo giờ hiện tại', 'Current hour')],
    air: [Activity, tr('Chất lượng không khí', 'Air quality'), air?.us_aqi ?? '—', 'US AQI · ' + airLevel.label],
    pressure: [Gauge, tr('Áp suất', 'Pressure'), current.pressure_msl == null ? '—' : Math.round(current.pressure_msl) + ' hPa', tr('Mực nước biển', 'Sea level')],
    visibility: [Compass, tr('Tầm nhìn', 'Visibility'), hours[0]?.visibility == null ? '—' : (hours[0].visibility / 1000).toFixed(1) + ' km', tr('Tầm nhìn ngang', 'Horizontal visibility')],
  }
  const share = async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 1000; canvas.height = 600
    const ctx = canvas.getContext('2d')
    const gradient = ctx.createLinearGradient(0, 0, 1000, 600)
    gradient.addColorStop(0, '#1b426f'); gradient.addColorStop(1, '#279eae')
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, 1000, 600)
    ctx.fillStyle = '#fff'; ctx.font = 'bold 34px system-ui'; ctx.fillText('Weatherly', 60, 65)
    ctx.font = 'bold 52px system-ui'; ctx.fillText(city.name, 60, 155, 880)
    ctx.font = 'bold 112px system-ui'; ctx.fillText(temperature(current.temperature_2m, settings.unit), 60, 295)
    ctx.font = '30px system-ui'; ctx.fillText(state.label, 60, 350)
    display.daily.time.slice(0, 3).forEach((d, i) => {
      ctx.fillText(localDate(d, settings.language, { weekday: 'short' }) + '  ' + temperature(display.daily.temperature_2m_max[i], settings.unit), 60 + i * 300, 490)
    })
    if (status !== 'live') { ctx.font = '20px system-ui'; ctx.fillText('Cached', 60, 560) }
    canvas.toBlob(blob => {
      if (!blob) { notify(tr('Không thể tạo ảnh', 'Could not create image')); return }
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a'); a.href = url; a.download = 'weatherly.png'; a.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }, 'image/png')
  }
  const dayLabel = i => i === 0 ? tr('Hôm nay', 'Today') : localDate(display.daily.time[i], settings.language, { weekday: 'short' })

  const handleLogout = () => {
    setAuthUser(null)
    try {
      localStorage.removeItem('weatherly:authUser')
      sessionStorage.removeItem('weatherly_session_user')
    } catch { /* ignore */ }
    setPage('overview')
    notify(tr('Đã đăng xuất', 'Signed out'))
  }

  if (!authUser || page === 'auth') return <AuthScreen
    city={city} weather={activeWeather} air={air} cities={availableLocations}
    settings={settings} tr={tr}
    canCancel={!!authUser}
    onCancel={() => go('overview')}
    onSuccess={(user, targetPage) => {
      setAuthUser(user)
      try {
        if (user.remember) {
          writeLocal('authUser', user)
          sessionStorage.removeItem('weatherly_session_user')
        } else {
          sessionStorage.setItem('weatherly_session_user', JSON.stringify(user))
          localStorage.removeItem('weatherly:authUser')
        }
      } catch { /* ignore */ }
      if (user.defaultCity) chooseCity(user.defaultCity, false)
      notify(tr('Xin chào, ', 'Welcome, ') + user.name)
      go(targetPage || 'overview')
    }} />

  if (page === 'admin') return <AdminWorkspace admin={admin} setAdmin={setAdmin} cities={cities}
    weather={activeWeather} city={city} settings={settings} tr={tr} notify={notify}
    authUser={authUser}
    onLogout={handleLogout}
    onExit={() => go('overview')} />

  return <div className={'app-shell' + (menu ? ' menu-open' : '')}>
    {menu && <button className="scrim" aria-label="Close menu" onClick={() => setMenu(false)} />}
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark"><CloudSun size={25} /></span><strong>Weatherly</strong></div>
      <div className="side-caption">{tr('KHÔNG GIAN', 'WORKSPACE')}</div>
      <nav aria-label={tr('Điều hướng', 'Navigation')}>
        {pages.filter(([id]) => (id !== 'compare' || admin.flags.compare) && (id !== 'admin' || authUser?.role === 'super_admin')).map(([id, Icon]) =>
          <button key={id} className={'nav-item' + (page === id ? ' active' : '')} onClick={() => go(id)} aria-current={page === id ? 'page' : undefined}>
            <Icon size={19} /><span>{label(id)}</span>{id === 'favorites' && <small>{favorites.length}</small>}
          </button>)}
      </nav>
      <button className={'side-air aqi-' + airLevel.color} onClick={() => { setModal('air'); setMenu(false) }}>
        <span className="side-air-heading">{tr('Chất lượng không khí', 'Air quality')}</span>
        <span className="side-air-value">{air?.us_aqi ?? '—'} <small>US AQI</small></span>
        <span className="air-level"><i />{airLevel.label}</span>
        <span className="air-track"><i style={{ width: Math.min(100, Math.max(0, (air?.us_aqi ?? 0) / 300 * 100)) + '%' }} /></span>
      </button>
      <div className="side-bottom" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <div className="side-avatar" style={{ flex: 'none', width: 36, height: 36, fontWeight: 700, fontSize: 12 }}>
            {authUser.name.trim().split(/\s+/).map(w => w[0]).filter(Boolean).slice(0, 2).join('').toUpperCase()}
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <b style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{authUser.name}</b>
            <small style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{authUser.role === 'super_admin' ? 'Super Admin' : authUser.email}</small>
          </div>
        </div>
        <button className="secondary" style={{ width: '100%', padding: '8px 10px', fontSize: 12, whiteSpace: 'nowrap' }} onClick={handleLogout}>
          {tr('Đăng xuất', 'Log out')}
        </button>
      </div>
    </aside>
    <main className="main">
      <header className="topbar">
        <button className="icon-button mobile-menu" aria-label="Menu" onClick={() => setMenu(true)}><Menu size={20} /></button>
        <div className="breadcrumb">Weatherly <ChevronRight size={15} /> <b>{label(page)}</b></div>
        <div className="top-actions">
          <div className="search-wrap">
            <div className="search-field"><Search size={18} />
              <input ref={searchRef} value={query} placeholder={tr('Tìm thành phố...', 'Search cities...')} aria-label={tr('Tìm thành phố', 'Search cities')}
                role="combobox" aria-expanded={searchOpen} aria-controls="city-results" autoComplete="off"
                onFocus={() => setSearchOpen(true)} onBlur={() => setTimeout(() => setSearchOpen(false), 150)}
                onChange={e => { setQuery(e.target.value); setSearchOpen(true); setSelected(0) }}
                onKeyDown={e => {
                  const list = query.trim().length < 2 ? [...recent.filter(c => !admin.hiddenLocations?.includes(c.id)), ...availableLocations].slice(0, 6) : results
                  if (e.key === 'ArrowDown') { e.preventDefault(); setSelected(i => Math.max(0, Math.min(i + 1, list.length - 1))) }
                  if (e.key === 'ArrowUp') { e.preventDefault(); setSelected(i => Math.max(0, i - 1)) }
                  if (e.key === 'Enter' && list[selected]) chooseCity(list[selected])
                }} />
              <kbd>Ctrl K</kbd>
            </div>
            {searchOpen && <div className="search-dropdown" id="city-results" role="listbox">
              <button className="location-option" onMouseDown={e => e.preventDefault()} onClick={locate}><LocateFixed size={17} />{tr('Vị trí của tôi', 'My location')}</button>
              {(query.trim().length < 2 ? [...recent.filter(c => !admin.hiddenLocations?.includes(c.id)), ...availableLocations].slice(0, 6) : results).map((c, i) =>
                <button key={c.id + i} role="option" aria-selected={i === selected} className={i === selected ? 'selected' : ''}
                  onMouseDown={e => e.preventDefault()} onClick={() => chooseCity(c)}><MapPin size={16} /><span>{c.name}<small>{c.country} {c.timezone ? '· ' + c.timezone : ''}</small></span></button>)}
              {query.trim().length >= 2 && !results.length && <p>{searching ? tr('Đang tìm…', 'Searching…') : tr('Không tìm thấy thành phố', 'No cities found')}</p>}
            </div>}
          </div>
        </div>
      </header>
      <div className="content">
        {(!locationReady && ['overview', 'forecast', 'explore', 'compare'].includes(page)) || (['overview', 'forecast'].includes(page) && !activeWeather) ? <div className="status-line" role="status">
          <Cloud size={16} />{locationReady && status === 'error' ? tr('Không tải được dữ liệu thời tiết.', 'Could not load weather data.') : tr('Đang tải dữ liệu thời tiết…', 'Loading weather data…')}
          {locationReady && status === 'error' && <button onClick={() => setRevision(n => n + 1)}>{tr('Thử lại', 'Retry')}</button>}
        </div> : <>
        {page === 'overview' && <>
          <div className="page-heading">
            <div><div className="eyebrow">{localDate(display.daily.time[0], settings.language, { weekday: 'long', day: 'numeric', month: 'long' })}</div>
              <h1>{greeting(localHour, settings.language)}</h1>
              <p>{tr('Bản tin thời tiết tại khu vực bạn đang theo dõi.', 'Your local weather briefing.')}</p></div>
            <button className="pill live-pill" onClick={() => setRevision(n => n + 1)} title={tr('Làm mới dữ liệu', 'Refresh data')}><i />{status === 'live' ? tr('Trực tiếp', 'Live') : status === 'cached' ? tr('Đã lưu', 'Cached') : tr('Đang tải', 'Loading')}{updatedTime && status !== 'loading' && <> · {tr('Cập nhật', 'Updated')} {updatedTime}</>}</button>
          </div>
          {status !== 'live' && <div className="status-line"><Cloud size={16} />{status === 'loading' ? tr('Đang tải dữ liệu thời tiết…', 'Loading weather…') : status === 'cached' ? tr('Đang xem dữ liệu đã lưu. ', 'Showing saved data. ') + new Date(updated).toLocaleString(settings.language) : tr('Không tải được dữ liệu thời tiết.', 'Could not load weather data.')}
            {status !== 'loading' && <button onClick={() => setRevision(n => n + 1)}>{tr('Thử lại', 'Retry')}</button>}</div>}
          {(alertList.length > 0 || manualAlerts.length > 0) && <div className="alert-banner"><Bell size={18} /> <div>{[...alertList, ...manualAlerts.map(a => a.message)].map((a, i) => <p key={i}>{a}</p>)}</div></div>}
          {favorites.length > 0 && <div className="quick-cities">{favorites.filter(c => !admin.hiddenLocations?.includes(c.id)).map(c => <button className={c.id === city.id ? 'chosen' : ''} key={c.id} onClick={() => chooseCity(c)}><MapPin size={14} />{c.name}</button>)}</div>}
          <div className="hero-grid">
            <article className={'weather-hero scene-' + scene + (!current.is_day ? ' is-night' : '')}>
              <SceneArt scene={scene} />
              {!current.is_day && <div className={'night-details' + (scene === 'night' ? ' stars-only' : '')} aria-hidden="true" />}
              {state.scene === 'storm' && <StormEffects thunder={current.weather_code >= 95} />}
              {scene.startsWith('hot') && <div className="heat-effect" aria-hidden="true" />}
              <div className="hero-shade" />
              <div className="hero-content">
                <div className="hero-intro">
                  <div className="hero-place"><MapPin size={16} />{city.name}{city.country ? ', ' + city.country : ''}</div>
                  {city.locationSource && city.locationSource !== 'shared' && <small className="location-source">{city.locationSource === 'gps' ? tr('Định vị thiết bị', 'Device location') : city.locationSource === 'ip' ? tr('Vị trí ước lượng theo IP', 'Approximate IP location') : tr('Thành phố mặc định', 'Default city')}</small>}
                  <span className="hero-live"><i />{status === 'live' ? tr('Thời tiết hiện tại', 'Current weather') : tr('Dữ liệu đã lưu', 'Saved data')}</span>
                </div>
                <div>
                  <div className="hero-temp">{temperature(current.temperature_2m, settings.unit)}<span>{settings.unit}</span></div>
                  <div className="hero-condition">{state.label}</div>
                  <div className="hero-feels">{tr('Cảm giác như', 'Feels like')} {temperature(current.apparent_temperature, settings.unit)}{settings.unit} · {tr('Cao', 'High')} {temperature(display.daily.temperature_2m_max[0], settings.unit)} / {tr('Thấp', 'Low')} {temperature(display.daily.temperature_2m_min[0], settings.unit)}</div>
                </div>
                <div className="hero-stats">
                  <span>UV <b>{hours[0]?.uv_index ?? '—'}</b></span>
                  <span>{tr('Mưa', 'Rain')} <b>{hours[0]?.precipitation_probability ?? '—'}%</b></span>
                  <span>{tr('Gió', 'Wind')} <b>{wind(current.wind_speed_10m, settings.unit)}</b></span>
                </div>
              </div>
              <button className={'favorite-button' + (isFavorite ? ' saved' : '')} onClick={() => toggleFavorite(city)} aria-label={isFavorite ? tr('Bỏ yêu thích', 'Remove favorite') : tr('Lưu yêu thích', 'Add favorite')}><Heart size={19} fill={isFavorite ? 'currentColor' : 'none'} /></button>
            </article>
            <div className="metrics">
              {settings.order.filter(k => metrics[k] && !settings.hidden.includes(k)).slice(0, 6).map(k => {
                const [Icon, title, value, note] = metrics[k]
                return <button className="metric" key={k} onClick={() => setModal(k)}><span className="metric-top">{title}<i><Icon size={17} /></i></span><strong>{value}</strong><small>{note}</small></button>
              })}
            </div>
          </div>
          {!settings.compact && <>
            <Section title={tr('Dự báo theo giờ', 'Hourly forecast')} action={tr('Xem chi tiết', 'View details')} onClick={() => go('forecast')} />
            <div className="panel hourly-panel"><div className="panel-heading"><b>{tr('24 giờ tới', 'Next 24 hours')}</b><span><Sunset size={15} />{tr('Hoàng hôn', 'Sunset')} {hour(display.daily.sunset[0])}</span></div>
              <HourStrip hours={hours} current={current} daily={display.daily} settings={settings} tr={tr} /></div>
          </>}
          <Section title={tr('5 ngày tiếp theo', 'Next 5 days')} action={tr('Dự báo 7 ngày', '7-day forecast')} onClick={() => go('forecast')} />
          <div className="week-grid">{display.daily.time.slice(1, 6).map((d, index) => <DailyCard key={d} data={display.daily} i={index + 1} settings={settings} label={dayLabel(index + 1)} tr={tr} />)}</div>
          {!settings.compact && <><Section title={tr('Nên làm hôm nay', 'Today’s suggestions')} />
            <div className="tips-grid">{[...recommendations(weather, air, settings.language), ...admin.tips].slice(0, 4).map((tip, i) => <div className="panel tip" key={i}><Sparkles size={20} />{tip}</div>)}</div></>}
          
        </>}
        {page === 'forecast' && <>
          <ForecastDashboard weather={display} hours={hours} city={city} settings={settings} tr={tr} Icon={WeatherIcon} />
          <div className="inline-actions">{admin.flags.sharing && <button className="secondary" onClick={share}><Share2 size={17} />{tr('Xuất ảnh', 'Export image')}</button>}
            <button className="secondary" onClick={() => { navigator.clipboard?.writeText(location.origin + '?lat=' + city.latitude + '&lon=' + city.longitude + '&name=' + encodeURIComponent(city.name)).then(() => notify(tr('Đã sao chép liên kết', 'Link copied'))).catch(() => notify(tr('Không thể sao chép', 'Could not copy'))) }}>{tr('Sao chép liên kết', 'Copy link')}</button></div>
          <details className="forecast-extra"><summary>{tr('Phân tích theo giờ', 'Hourly analysis')}</summary>
            <ForecastChart hours={hours} settings={settings} tr={tr} /></details>
        </>}
        {page === 'explore' && <>
          <PageHeading title={tr('Bản đồ & lịch sử', 'Map & history')} subtitle={city.name} />
          <Explore key={city.id} city={city} weather={weatherCityId === city.id ? weather : null} air={weatherCityId === city.id ? air : null} theme={resolveTheme(settings.theme, localHour)} settings={settings} tr={tr} showRadar={admin.flags.radar !== false} />
        </>}
        {page === 'favorites' && <>
          <PageHeading title={tr('Thành phố yêu thích', 'Favorite cities')} subtitle={tr('Mở nhanh các địa điểm bạn đã lưu.', 'Quick access to saved places.')} />
          <div className="city-grid">{favorites.map(c => <div className="panel city-card" key={c.id}><MapPin size={20} /><h3>{c.name}</h3><p>{c.country}</p><div className="inline-actions"><button className="secondary" onClick={() => chooseCity(c)}>{tr('Xem thời tiết', 'View weather')} <ArrowRight size={15} /></button><button className="icon-button saved" onClick={() => toggleFavorite(c)} aria-label="Remove favorite"><Heart size={17} fill="currentColor" /></button></div></div>)}</div>
          {!favorites.length && <p>{tr('Chưa có thành phố yêu thích. Nhấn biểu tượng trái tim trên trang tổng quan để lưu.', 'Save a city using the heart on the overview page.')}</p>}
          <Section title={tr('Tìm gần đây', 'Recent searches')} />
          <div className="quick-cities">{recent.map(c => <button key={c.id} onClick={() => chooseCity(c)}>{c.name}</button>)}</div>
          {!!recent.length && <button className="secondary" onClick={() => setRecent([])}>{tr('Xóa lịch sử', 'Clear history')}</button>}
        </>}
        {page === 'compare' && <Compare initial={city} favorites={favorites} settings={settings} tr={tr} />}
        {page === 'settings' && <>
          <PageHeading title={tr('Cài đặt', 'Settings')} subtitle={tr('Tùy chỉnh trải nghiệm Weatherly.', 'Customize Weatherly.')} />
          <div className="panel settings-panel">
            <div className="theme-setting">
              <b>{tr('Giao diện', 'Appearance')}</b>
              <small>{settings.theme === 'auto' ? tr('Tự động sáng 05h–18h, tối ngoài khung giờ này.', 'Light from 05:00 to 18:00, dark otherwise.') : tr('Chọn chế độ hiển thị.', 'Choose your appearance.')}</small>
              <div className="theme-options" role="group" aria-label={tr('Chế độ giao diện', 'Appearance mode')}>
                {[['auto', tr('Tự động', 'Auto')], ['light', tr('Sáng', 'Light')], ['dark', tr('Tối', 'Dark')]].map(([mode, name]) =>
                  <button key={mode} aria-pressed={settings.theme === mode} onClick={() => changeTheme(mode)}>{name}</button>)}
              </div>
            </div>
            <Setting title={tr('Đơn vị', 'Units')}><select value={settings.unit} onChange={e => patchSettings({ unit: e.target.value })}><option value="C">°C · km/h · mm</option><option value="F">°F · mph · in</option></select></Setting>
            <Setting title={tr('Ngôn ngữ', 'Language')}><select value={settings.language} onChange={e => patchSettings({ language: e.target.value })}><option value="vi">Tiếng Việt</option><option value="en">English</option></select></Setting>
            <Setting title={tr('Chế độ thu gọn', 'Compact view')}><input type="checkbox" checked={settings.compact} onChange={e => patchSettings({ compact: e.target.checked })} /></Setting>
            <Setting title={tr('Thẻ chỉ số', 'Metric cards')}><span /></Setting>
            {settings.order.map((k, i) => <div className="setting-row" key={k}><label><input type="checkbox" checked={!settings.hidden.includes(k)} onChange={e => patchSettings({ hidden: e.target.checked ? settings.hidden.filter(x => x !== k) : [...settings.hidden, k] })} /> {metrics[k]?.[1]}</label>
              <div><button className="icon-button" disabled={!i} aria-label="Move up" onClick={() => { const order = [...settings.order]; [order[i - 1], order[i]] = [order[i], order[i - 1]]; patchSettings({ order }) }}><ArrowUp size={16} /></button>
                <button className="icon-button" disabled={i === settings.order.length - 1} aria-label="Move down" onClick={() => { const order = [...settings.order]; [order[i + 1], order[i]] = [order[i], order[i + 1]]; patchSettings({ order }) }}><ArrowDown size={16} /></button></div></div>)}
          </div>
        </>}
        {page === 'admin' && <Admin admin={admin} setAdmin={setAdmin} tr={tr} notify={notify} />}
        </>}
      </div>
    </main>
    {modal && metrics[modal] && <div className="modal-backdrop" onClick={() => setModal('')}><section className="panel modal" role="dialog" aria-modal="true" aria-label={metrics[modal][1]} onClick={e => e.stopPropagation()}>
      <button className="icon-button modal-close" aria-label="Close" onClick={() => setModal('')}><X size={18} /></button>
      <h2>{metrics[modal][1]}</h2><strong className="modal-value">{metrics[modal][2]}</strong><p>{metrics[modal][3]}</p>
      {modal === 'air' && air && <div className="pollutants">{[['PM2.5', air.pm2_5], ['PM10', air.pm10], ['O₃', air.ozone], ['NO₂', air.nitrogen_dioxide], ['SO₂', air.sulphur_dioxide], ['CO', air.carbon_monoxide]].map(([name, v]) => <p key={name}>{name} <b>{v ?? '—'} µg/m³</b></p>)}</div>}
    </section></div>}
    {notice && <div className="toast" role="status"><Check size={17} />{notice}</div>}
  </div>
}

function SceneArt({ scene }) {
  const [layers, setLayers] = useState({ previous: null, current: scene })
  useLayoutEffect(() => {
    setLayers(old => old.current === scene ? old : { previous: old.current, current: scene })
  }, [scene])
  return <div className="hero-art" aria-hidden="true">
    {[layers.previous, layers.current].filter(Boolean).map((name, i, list) =>
      <div key={name} className={'scene-layer' + (i === list.length - 1 ? ' scene-active' : '')}
        style={{ backgroundImage: 'url(/scenes/' + name + '.svg)', '--scene-still': 'url(/scenes/' + name + '-still.svg)' }} />)}
  </div>
}

function StormEffects({ thunder }) {
  return <div className={'storm-effects' + (thunder ? ' thunder' : '')} aria-hidden="true">
    {thunder && <>
      <div className="storm-flash" />
      <svg className="storm-bolts" viewBox="0 0 1000 420" preserveAspectRatio="xMidYMid slice">
        <g className="bolt-main" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M712 18 L668 118 L704 122 L646 248 L674 166 L642 162 L680 70" stroke="#EEF2FF" strokeWidth="4.5" />
          <path d="M684 120 L734 176 L722 208" stroke="#C7D2FE" strokeWidth="2.2" />
        </g>
        <path className="bolt-sub" d="M848 24 L816 104 L842 108 L802 196" fill="none" stroke="#E0E7FF" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {[1, 2, 3].map(n => <i key={n} className={'storm-gust gust-' + n} />)}
    </>}
    <div className="rain-drops">{Array.from({ length: thunder ? 64 : 34 }, (_, i) =>
      <i key={i} style={{ left: ((i * 37 + 7) % 100) + '%', animationDelay: -(i * .137 % 1) + 's', animationDuration: (thunder ? .48 : .95) + (i % 4) * .04 + 's', opacity: .35 + (i % 5) * .12 }} />)}</div>
  </div>
}

function Section({ title, action, onClick }) {
  return <div className="section-heading"><h2>{title}</h2>{action && <button className="text-link" onClick={onClick}>{action}<ArrowRight size={16} /></button>}</div>
}
function PageHeading({ title, subtitle }) {
  return <div className="page-heading"><div><div className="eyebrow">Weatherly</div><h1>{title}</h1><p>{subtitle}</p></div></div>
}
function Setting({ title, children }) { return <div className="setting-row"><b>{title}</b>{children}</div> }
function HourStrip({ hours, current, daily, settings, tr }) {
  const strip = useRef(null)
  const [more, setMore] = useState(false)
  useEffect(() => {
    const element = strip.current
    if (!element) return
    const measure = () => setMore(element.scrollLeft + element.clientWidth < element.scrollWidth - 2)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    element.addEventListener('scroll', measure, { passive: true })
    return () => { observer.disconnect(); element.removeEventListener('scroll', measure) }
  }, [hours])
  return <div className={'hours-scroll-wrap' + (more ? ' has-more' : '')}>
    <div className="hours-strip" ref={strip} tabIndex={0} aria-label={tr('Dự báo theo giờ', 'Hourly forecast')}>
      {hours.map((h, i) => <div className="hour-item" key={h.time} title={h.time + ' · ' + h.precipitation_probability + '%'}>
        <span>{i === 0 ? tr('Bây giờ', 'Now') : hour(h.time)}</span><WeatherIcon code={i === 0 ? current.weather_code : h.weather_code} day={i === 0 ? !!current.is_day : isDaylightAt(h.time, daily)} />
        <b>{temperature(i === 0 ? current.temperature_2m : h.temperature_2m, settings.unit)}</b><small><Droplets size={12} />{h.precipitation_probability ?? '—'}%</small>
      </div>)}
    </div>
  </div>
}
function DailyCard({ data, i, settings, label, tr }) {
  const low = data.temperature_2m_min[i], high = data.temperature_2m_max[i]
  return <article className="panel daily-card"><b>{label}</b><WeatherIcon code={data.weather_code[i]} size={34} />
    <span>{condition(data.weather_code[i], true, settings.language).label}</span>
    <div className="temp-range"><b>{temperature(high, settings.unit)}</b><span>{temperature(low, settings.unit)}</span></div>
    <small><Droplets size={13} />{data.precipitation_probability_max[i]}% · {rain(data.precipitation_sum[i], settings.unit)}</small>
    <span className="sr-only">{tr('Nhiệt độ', 'Temperature')}</span>
  </article>
}
function ForecastChart({ hours, settings, tr }) {
  const [mode, setMode] = useState('temperature_2m')
  const [point, setPoint] = useState(null)
  const modes = [['temperature_2m', tr('Nhiệt độ', 'Temperature')], ['precipitation', tr('Lượng mưa', 'Rain')], ['wind_speed_10m', tr('Gió', 'Wind')], ['uv_index', 'UV']]
  const values = hours.map(h => Number(h[mode] ?? 0))
  const min = mode === 'temperature_2m' ? Math.min(...values) - 2 : 0
  const max = Math.max(min + 1, ...values) + (mode === 'temperature_2m' ? 2 : 1)
  const pts = values.map((v, i) => [20 + i * 760 / Math.max(1, values.length - 1), 175 - (v - min) / (max - min) * 150])
  const format = v => mode === 'temperature_2m' ? temperature(v, settings.unit) : mode === 'precipitation' ? rain(v, settings.unit) : mode === 'wind_speed_10m' ? wind(v, settings.unit) : String(v)
  return <div className="panel chart-panel"><div className="panel-heading"><b>{tr('Biểu đồ 24 giờ', '24-hour chart')}</b></div>
    <div className="chart-tabs">{modes.map(([key, name]) => <button className={key === mode ? 'chosen' : ''} key={key} onClick={() => { setMode(key); setPoint(null) }}>{name}</button>)}</div>
    <div className="chart-stage">
      <svg viewBox="0 0 800 200" preserveAspectRatio="none" aria-label={tr('Biểu đồ dự báo', 'Forecast chart')}>
        {[40, 85, 130, 175].map(y => <line key={y} x1="20" x2="780" y1={y} y2={y} stroke="var(--line)" strokeDasharray="4 5" />)}
        {mode === 'precipitation' ? pts.map(([x, y], i) => <rect key={i} x={x - 8} y={y} width="16" height={175 - y} rx="3" fill="var(--accent)" />) :
          <><polygon points={'20,175 ' + pts.map(p => p.join(',')).join(' ') + ' 780,175'} fill="var(--accent)" opacity=".12" />
            <polyline points={pts.map(p => p.join(',')).join(' ')} fill="none" stroke="var(--accent)" strokeWidth="3" vectorEffect="non-scaling-stroke" /></>}
      </svg>
      <div className="chart-targets">{hours.map((h, i) => <button key={h.time} aria-label={hour(h.time) + ' ' + format(values[i])} onMouseEnter={() => setPoint(i)} onFocus={() => setPoint(i)} onClick={() => setPoint(i)} />)}</div>
      {point != null && <div className="chart-tooltip" style={{ left: Math.max(9, Math.min(88, point / Math.max(1, hours.length - 1) * 100)) + '%' }}>{hour(hours[point]?.time)} · {format(values[point])}<br />{hours[point]?.precipitation_probability}% · {wind(hours[point]?.wind_speed_10m, settings.unit)}</div>}
    </div>
    <div className="chart-times">{hours.filter((_, i) => i % 4 === 0).map(h => <span key={h.time}>{hour(h.time)}</span>)}</div>
  </div>
}

function Compare({ initial, favorites, settings, tr }) {
  const [chosen, setChosen] = useState(() => [initial, ...favorites.filter(c => c.id !== initial.id)].slice(0, 4))
  const [data, setData] = useState({})
  const [extra, setExtra] = useState('')
  const [matches, setMatches] = useState([])
  useEffect(() => {
    const controller = new AbortController()
    chosen.forEach(c => getWeather(c, controller.signal).then(async w => {
      const a = await getAir(c, controller.signal).catch(() => null)
      if (!controller.signal.aborted) setData(prev => ({ ...prev, [c.id]: { w, a } }))
    }).catch(() => {
      if (!controller.signal.aborted) setData(prev => ({ ...prev, [c.id]: { error: true } }))
    }))
    return () => controller.abort()
  }, [chosen])
  useEffect(() => {
    if (extra.trim().length < 2) { setMatches([]); return }
    const controller = new AbortController()
    const timer = setTimeout(() => searchCities(extra.trim(), settings.language, controller.signal).then(setMatches).catch(() => {}), 250)
    return () => { clearTimeout(timer); controller.abort() }
  }, [extra, settings.language])
  return <>
    <PageHeading title={tr('So sánh thành phố', 'Compare cities')} subtitle={tr('So sánh tối đa 4 địa điểm cùng lúc.', 'Compare up to four places at once.')} />
    {chosen.length < 4 && <div className="panel compare-search"><label>{tr('Thêm thành phố', 'Add a city')} <input value={extra} onChange={e => setExtra(e.target.value)} placeholder={tr('Nhập tên thành phố', 'Enter city name')} /></label>
      {extra.length >= 2 && matches.filter(c => !chosen.some(x => x.id === c.id)).map(c => <button className="secondary" key={c.id} onClick={() => { setChosen(list => [...list, c]); setExtra(''); setMatches([]) }}>{c.name} · {c.country}</button>)}</div>}
    <div className="compare-grid">{chosen.map(c => {
      const item = data[c.id], current = item?.w?.current
      return <article className="panel city-card" key={c.id}><div className="panel-heading"><h3>{c.name}</h3><button className="icon-button" aria-label="Remove city" onClick={() => setChosen(list => list.filter(x => x.id !== c.id))}><X size={16} /></button></div>
        <p>{c.country}</p>{current ? <>
          <WeatherIcon code={current.weather_code} day={!!current.is_day} size={40} />
          <strong className="compare-temp">{temperature(current.temperature_2m, settings.unit)}</strong>
          <p>{condition(current.weather_code, !!current.is_day, settings.language).label}</p>
          <div className="compare-stats"><span><Wind size={16} />{wind(current.wind_speed_10m, settings.unit)}</span><span><Droplets size={16} />{item.w.daily.precipitation_probability_max[0]}%</span><span><Sun size={16} />UV {item.w.daily.uv_index_max[0]}</span><span><Activity size={16} />AQI {item.a?.us_aqi ?? '—'}</span></div>
        </> : <p>{item?.error ? tr('Không tải được dữ liệu', 'Could not load data') : tr('Đang tải…', 'Loading…')}</p>}
      </article>
    })}</div>
  </>
}

function Admin({ admin, setAdmin, tr, notify }) {
  const [tab, setTab] = useState('alerts')
  const [message, setMessage] = useState('')
  const [target, setTarget] = useState('')
  const [expires, setExpires] = useState('')
  const [locationName, setLocationName] = useState('')
  const [latitude, setLatitude] = useState('')
  const [longitude, setLongitude] = useState('')
  const [country, setCountry] = useState('')
  const [editing, setEditing] = useState(null)
  const update = patch => setAdmin(prev => ({ ...prev, ...patch }))
  const saveAlert = e => {
    e.preventDefault()
    if (!message.trim()) return
    update({ alerts: [...admin.alerts, { id: Date.now(), message: message.trim(), city: target.trim(), expires, active: true }] })
    setMessage(''); setTarget(''); setExpires(''); notify(tr('Đã phát cảnh báo trên bản này', 'Alert published locally'))
  }
  const saveLocation = e => {
    e.preventDefault()
    const lat = Number(latitude), lon = Number(longitude)
    if (!locationName.trim() || latitude === '' || longitude === '' || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      notify(tr('Kiểm tra tên và tọa độ', 'Check the name and coordinates')); return
    }
    const item = { id: lat + ',' + lon, name: locationName.trim(), latitude: lat, longitude: lon, country: country.trim() }
    update({ locations: [...admin.locations.filter(c => c.id !== editing && c.id !== item.id), item] })
    setLocationName(''); setLatitude(''); setLongitude(''); setCountry(''); setEditing(null)
    notify(tr('Đã lưu địa điểm', 'Location saved'))
  }
  return <>
    <PageHeading title={tr('Quản trị Weatherly', 'Weatherly admin')} subtitle={tr('Bản thử nghiệm quản trị lưu trên trình duyệt này.', 'Local administration prototype for this browser.')} />
    <div className="chart-tabs admin-tabs">{[['alerts', tr('Cảnh báo', 'Alerts')], ['locations', tr('Địa điểm', 'Locations')], ['tips', tr('Gợi ý', 'Tips')], ['flags', tr('Tính năng', 'Features')]].map(([key, name]) => <button key={key} className={tab === key ? 'chosen' : ''} onClick={() => setTab(key)}>{name}</button>)}</div>
    {tab === 'alerts' && <div className="panel admin-panel"><h2>{tr('Phát cảnh báo', 'Publish alert')}</h2>
      <form onSubmit={saveAlert}><label>{tr('Nội dung', 'Message')}<textarea required value={message} onChange={e => setMessage(e.target.value)} /></label>
        <label>{tr('Thành phố (để trống cho tất cả)', 'City (blank for all)')}<input value={target} onChange={e => setTarget(e.target.value)} /></label>
        <label>{tr('Hết hạn', 'Expires')}<input type="datetime-local" value={expires} onChange={e => setExpires(e.target.value)} /></label>
        {message && <div className="alert-banner">{message}</div>}
        <button className="primary" type="submit">{tr('Phát cảnh báo', 'Publish alert')}</button></form>
      {admin.alerts.map(a => <div className="setting-row" key={a.id}><span>{a.message} · {a.city || tr('Tất cả', 'All')}</span><button className="secondary" onClick={() => update({ alerts: admin.alerts.map(x => x.id === a.id ? { ...x, active: !x.active } : x) })}>{a.active ? tr('Thu hồi', 'Withdraw') : tr('Phát lại', 'Reactivate')}</button></div>)}
    </div>}
    {tab === 'locations' && <div className="panel admin-panel"><h2>{tr('Địa điểm', 'Locations')}</h2>
      <form onSubmit={saveLocation}>
        {[[tr('Tên', 'Name'), locationName, setLocationName], [tr('Quốc gia', 'Country'), country, setCountry], ['Latitude', latitude, setLatitude], ['Longitude', longitude, setLongitude]].map(([name, value, setter]) => <label key={name}>{name}<input value={value} onChange={e => setter(e.target.value)} /></label>)}
        <button className="primary">{tr('Lưu địa điểm', 'Save location')}</button>
      </form>
      {admin.locations.map(c => <div className="setting-row" key={c.id}><span>{c.name} · {c.latitude}, {c.longitude}</span><div>
        <button className="secondary" onClick={() => { setEditing(c.id); setLocationName(c.name); setCountry(c.country); setLatitude(String(c.latitude)); setLongitude(String(c.longitude)) }}>{tr('Sửa', 'Edit')}</button>
        <button className="secondary" onClick={() => update({ locations: admin.locations.filter(x => x.id !== c.id) })}>{tr('Xóa', 'Delete')}</button></div></div>)}
    </div>}
    {tab === 'tips' && <div className="panel admin-panel"><h2>{tr('Gợi ý sinh hoạt', 'Lifestyle tips')}</h2>
      <form onSubmit={e => { e.preventDefault(); if (message.trim()) { update({ tips: [...admin.tips, message.trim()] }); setMessage('') } }}>
        <label>{tr('Nội dung', 'Content')}<input required value={message} onChange={e => setMessage(e.target.value)} /></label><button className="primary">{tr('Thêm', 'Add')}</button></form>
      {admin.tips.map((tip, i) => <div className="setting-row" key={i}><span>{tip}</span><button className="secondary" onClick={() => update({ tips: admin.tips.filter((_, n) => n !== i) })}>{tr('Xóa', 'Delete')}</button></div>)}
    </div>}
    {tab === 'flags' && <div className="panel admin-panel">{[['compare', tr('So sánh thành phố', 'City comparison')], ['sharing', tr('Xuất ảnh', 'Image export')]].map(([key, name]) =>
      <div className="setting-row" key={key}><label>{name}</label><input type="checkbox" checked={!!admin.flags[key]} onChange={e => update({ flags: { ...admin.flags, [key]: e.target.checked } })} /></div>)}</div>}
  </>
}

export default App
