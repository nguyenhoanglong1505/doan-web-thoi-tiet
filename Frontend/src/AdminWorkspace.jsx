import { useEffect, useState } from 'react'
import {
  Activity, AlertTriangle, ArrowUpRight, Check, Database, Download,
  FileText, LayoutDashboard, MapPin, Moon, Plus, RefreshCw, Search,
  ShieldCheck, SlidersHorizontal, Sun, Trash2, Users, Wind, X,
} from 'lucide-react'
import { getWeather, hourlyFromNow, temperature, hour } from './weather'
import { placeNameError } from './placeValidation'
import './AdminWorkspace.css'

const INITIAL_USERS = [
  { id: 1, name: 'An Nguyen', email: 'an.nguyen@weatherly.vn', role: 'Super Admin', twofa: true, locked: false },
  { id: 2, name: 'Minh Tran', email: 'minh.tran@weatherly.vn', role: 'Biên tập viên', twofa: true, locked: false },
  { id: 3, name: 'Linh Pham', email: 'linh.pham@weatherly.vn', role: 'Kỹ thuật', twofa: true, locked: false },
  { id: 4, name: 'Huy Le', email: 'huy.le@gmail.com', role: 'Người dùng', twofa: false, locked: false },
  { id: 5, name: 'Thu Ha', email: 'thuha.design@gmail.com', role: 'Người dùng', twofa: false, locked: false },
  { id: 6, name: 'Spam Bot #19', email: 'bot19@temp-mail.io', role: 'Người dùng', twofa: false, locked: true },
]

const INITIAL_FEEDBACKS = [
  { id: 1, city: 'Đà Nẵng', user: 'huy.le@gmail.com', time: '18 phút trước', msg: 'Khu vực Sơn Trà đang mưa to nhưng app báo mưa nhẹ.', resolved: false },
  { id: 2, city: 'Hà Nội', user: 'thuha.design@gmail.com', time: '1 giờ trước', msg: 'Chỉ số AQI quận Cầu Giấy thực tế cao hơn hiển thị.', resolved: false },
]

const INITIAL_ERRORS = [
  { time: '21:24:12', provider: 'AQICN', code: 'TIMEOUT', detail: 'Timeout 4000ms khi lấy PM2.5 tại Hà Nội', action: 'Dùng Cache 15p' },
  { time: '20:51:04', provider: 'OpenWeather', code: '429', detail: 'Vượt giới hạn burst 60 req/phút', action: 'Retry sau 10s' },
  { time: '19:12:47', provider: 'AQICN', code: '503', detail: 'Upstream gateway tạm gián đoạn', action: 'Failover Open-Meteo' },
  { time: '17:40:19', provider: 'Open-Meteo', code: 'TIMEOUT', detail: 'Độ trễ cao cục bộ tại node Tokyo', action: 'Tự phục hồi' },
]

function nowHHMM() {
  const d = new Date()
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')
}

function adminThemeByTime() {
  const h = new Date().getHours()
  return h >= 18 || h < 5 ? 'dark' : 'light'
}

export default function AdminWorkspace({ admin, setAdmin, cities, weather, city, settings, tr, authUser, onLogout, onExit }) {
  const [tab, setTab] = useState('overview')
  const [theme, setTheme] = useState(adminThemeByTime)
  const [manualTheme, setManualTheme] = useState(false)

  useEffect(() => {
    if (manualTheme) return
    const sync = () => setTheme(adminThemeByTime())
    sync()
    const timer = setInterval(sync, 60000)
    return () => clearInterval(timer)
  }, [manualTheme])
  const [search, setSearch] = useState('')
  const [globalQuery, setGlobalQuery] = useState('')
  const [notice, setNotice] = useState('')

  // Locations & Override modals
  const [filter, setFilter] = useState('all')
  const [editing, setEditing] = useState(null)
  const [locationForm, setLocationForm] = useState({ name: '', country: '', latitude: '', longitude: '' })
  const [locationErrors, setLocationErrors] = useState({})
  const [overrideTarget, setOverrideTarget] = useState(null)
  const [overrideForm, setOverrideForm] = useState({ temp: '', weatherCode: '0', timeOfDay: 'auto', humidity: '68', wind: '12', rainChance: '10', cond: '', duration: '3 giờ' })

  // Alerts
  const [alertForm, setAlertForm] = useState({
    title: tr('Cảnh báo mưa lớn & gió giật mạnh', 'Heavy rain & strong gust alert'),
    message: tr('Dự kiến có mưa rào kèm gió giật mạnh. Hạn chế di chuyển ngoài trời và theo dõi bản đồ mưa.', 'Heavy rain and strong gusts expected. Limit outdoor travel and follow the rain radar.'),
    city: '',
    severity: 'warning',
    duration: '12',
  })

  // Providers & Cache
  const [checking, setChecking] = useState(false)
  const [lastSync, setLastSync] = useState(tr('Vừa xong', 'Just now'))
  const [cacheHit, setCacheHit] = useState('94.2%')
  const [errFilter, setErrFilter] = useState('all')
  const [providers, setProviders] = useState([
    { id: 'openmeteo', name: 'Open-Meteo', role: tr('Nguồn chính (Primary)', 'Primary source'), status: 'ok', statusText: tr('Hoạt động', 'Active'), latency: 118, quota: '64K / 100K', uptime: '99.96%' },
    { id: 'openweather', name: 'OpenWeather', role: tr('Nguồn dự phòng (Failover)', 'Failover backup'), status: 'ok', statusText: tr('Sẵn sàng', 'Ready'), latency: 184, quota: '4.2K / 50K', uptime: '99.82%' },
    { id: 'aqicn', name: 'AQICN Air Quality', role: tr('Chuyên biệt AQI', 'Air quality feed'), status: 'warn', statusText: tr('Chậm nhẹ', 'Slow'), latency: 342, quota: '19K / 25K', uptime: '98.90%' },
  ])

  // Users & Feedback
  const [users, setUsers] = useState(INITIAL_USERS)
  const [userSearch, setUserSearch] = useState('')
  const [userRoleFilter, setUserRoleFilter] = useState('all')
  const [feedbacks, setFeedbacks] = useState(INITIAL_FEEDBACKS)

  useEffect(() => {
    if (!authUser?.token) return
    const roleMap = { super_admin: 'Super Admin', editor: 'Biên tập viên', operator: 'Kỹ thuật', user: 'Người dùng' }
    fetch('/api/admin/users', { headers: { Authorization: 'Bearer ' + authUser.token } })
      .then(r => (r.ok ? r.json() : null))
      .then(rows => {
        if (!Array.isArray(rows) || !rows.length) return
        setUsers(rows.map(r => ({
          id: r.id,
          name: r.displayName || r.email.split('@')[0],
          email: r.email,
          role: roleMap[r.role] || 'Người dùng',
          twofa: r.role !== 'user',
          locked: r.status === 'suspended',
        })))
      })
      .catch(() => {})
  }, [authUser?.token])

  // CMS & Audit
  const [tip, setTip] = useState('')
  const [auditFilter, setAuditFilter] = useState('all')
  const [audits, setAudits] = useState([
    { id: 1, time: nowHHMM(), actor: 'An Nguyen', cat: 'Hệ thống', action: tr('Mở bảng điều khiển quản trị', 'Opened Admin console'), detail: `${city?.name || 'Weatherly'} · Open-Meteo` },
    { id: 2, time: '21:14', actor: 'Minh Tran', cat: 'Cảnh báo', action: tr('Kiểm tra quy tắc cảnh báo', 'Reviewed alert rules'), detail: 'UV ≥ 8 · AQI > 150' },
    { id: 3, time: '20:45', actor: 'Linh Pham', cat: 'Hệ thống', action: tr('Cập nhật Cache TTL', 'Updated Cache TTL'), detail: tr('Thời tiết hiện tại: 5p → 10p', 'Current weather: 5m → 10m') },
  ])

  const deleted = admin.deletedLocations || []
  const locations = [...new Map([...cities, ...admin.locations].map(c => [c.id, c])).values()].filter(c => !deleted.includes(c.id))
  const hidden = admin.hiddenLocations || []
  const overrides = admin.overrides || {}
  const alerts = admin.alerts.filter(a => a.active && (!a.expires || new Date(a.expires) > new Date()))
  const maintenanceOn = !!admin.flags?.maintenance
  const openFeedbackCount = feedbacks.filter(f => !f.resolved).length

  const update = patch => setAdmin(old => ({ ...old, ...patch }))
  const flash = text => { setNotice(text); setTimeout(() => setNotice(''), 2600) }
  const addAudit = (cat, action, detail) => {
    setAudits(old => [{ id: Date.now() + Math.random(), time: nowHHMM(), actor: 'An Nguyen', cat, action, detail }, ...old].slice(0, 50))
  }
  const go = next => { setTab(next); window.scrollTo(0, 0) }

  const opsPages = [
    ['overview', LayoutDashboard, tr('Tổng quan', 'Overview')],
    ['locations', MapPin, tr('Thành phố & Trạm đo', 'Cities & stations'), locations.length, false],
    ['alerts', AlertTriangle, tr('Cảnh báo thời tiết', 'Weather alerts'), alerts.length, true],
    ['sources', Database, tr('Nguồn API & Cache', 'API sources & cache')],
  ]
  const sysPages = [
    ['users', Users, tr('Người dùng & RBAC', 'Users & RBAC')],
    ['cms', SlidersHorizontal, tr('CMS & Feature Flags', 'CMS & Feature Flags')],
    ['audit', FileText, tr('Nhật ký thao tác', 'Audit log'), audits.length, false],
  ]
  const allPages = [...opsPages, ...sysPages]
  const title = allPages.find(p => p[0] === tab)?.[2]

  // Location handlers
  const filteredLocations = locations.filter(c => {
    const matchText = (c.name + ' ' + (c.country || '')).toLocaleLowerCase().includes(search.toLocaleLowerCase())
    const isHidden = hidden.includes(c.id)
    const isOverride = !!overrides[c.id]
    const matchSt = filter === 'all' || (filter === 'visible' && !isHidden) || (filter === 'hidden' && isHidden) || (filter === 'override' && isOverride)
    return matchText && matchSt
  })

  const openLocation = c => {
    setEditing(c?.id || 'new')
    setLocationErrors({})
    setLocationForm(c
      ? { name: c.name, country: c.country || '', latitude: String(c.latitude), longitude: String(c.longitude) }
      : { name: '', country: '', latitude: '', longitude: '' })
  }
  const fieldError = (key, value) => (key === 'name' || key === 'country') ? placeNameError(value, key === 'name') : ''
  const errorText = code => code === 'required'
    ? tr('Vui lòng nhập tên.', 'Enter a name.')
    : tr('Chỉ được nhập chữ cái và khoảng trắng, không dùng số hoặc ký tự đặc biệt.', 'Use letters and spaces only.')

  const saveLocation = e => {
    e.preventDefault()
    const errors = { name: fieldError('name', locationForm.name), country: fieldError('country', locationForm.country) }
    setLocationErrors(errors)
    if (errors.name || errors.country) return
    const latitude = Number(locationForm.latitude), longitude = Number(locationForm.longitude)
    if (!locationForm.name.trim() || !locationForm.latitude || !locationForm.longitude ||
      !Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      flash(tr('Kiểm tra tên và tọa độ.', 'Check name and coordinates.')); return
    }
    const id = latitude + ',' + longitude
    const item = { id, name: locationForm.name.trim(), country: locationForm.country.trim(), latitude, longitude }
    update({
      locations: [...admin.locations.filter(c => c.id !== id && c.id !== editing), item],
      deletedLocations: deleted.filter(x => x !== id),
    })
    addAudit('Địa điểm', editing === 'new' ? tr('Thêm thành phố mới', 'Added city') : tr('Sửa thành phố', 'Edited city'), item.name)
    setEditing(null)
    flash(tr('Đã lưu địa điểm', 'Location saved'))
  }

  const WEATHER_PRESETS = [
    ['0', tr('☀️ Trời quang / Nắng', '☀️ Clear / Sunny'), tr('Trời nắng, quang đãng', 'Clear & sunny')],
    ['2', tr('🌤️ Ít mây', '🌤️ Partly cloudy'), tr('Trời nắng nhẹ, ít mây', 'Partly cloudy')],
    ['3', tr('☁️ Nhiều mây', '☁️ Overcast'), tr('Nhiều mây, trời dịu', 'Overcast clouds')],
    ['63', tr('🌧️ Có mưa', '🌧️ Rain'), tr('Có mưa rào, nhiều mây', 'Rain showers')],
    ['95', tr('⛈️ Dông bão', '⛈️ Thunderstorm'), tr('Dông bão, mưa lớn & gió giật', 'Thunderstorm & heavy rain')],
  ]

  const openOverride = c => {
    const cur = overrides[c.id]
    const isCurrentCity = c.id === city.id
    setOverrideTarget(c)
    setOverrideForm({
      temp: cur?.temp ?? (isCurrentCity && weather?.current?.temperature_2m != null ? String(Math.round(weather.current.temperature_2m)) : '28'),
      weatherCode: cur?.weatherCode ?? (isCurrentCity && weather?.current?.weather_code != null ? String(weather.current.weather_code) : '2'),
      timeOfDay: cur?.timeOfDay ?? 'auto',
      humidity: cur?.humidity ?? (isCurrentCity && weather?.current?.relative_humidity_2m != null ? String(Math.round(weather.current.relative_humidity_2m)) : '68'),
      wind: cur?.wind ?? (isCurrentCity && weather?.current?.wind_speed_10m != null ? String(Math.round(weather.current.wind_speed_10m)) : '12'),
      rainChance: cur?.rainChance ?? '20',
      cond: cur?.cond ?? tr('Trời nắng nhẹ, ít mây', 'Partly cloudy'),
      duration: cur?.duration ?? '3 giờ',
    })
  }
  const saveOverride = e => {
    e.preventDefault()
    if (!overrideTarget) return
    const next = {
      ...overrides,
      [overrideTarget.id]: {
        cityName: overrideTarget.name,
        temp: overrideForm.temp,
        weatherCode: overrideForm.weatherCode,
        timeOfDay: overrideForm.timeOfDay,
        humidity: overrideForm.humidity,
        wind: overrideForm.wind,
        rainChance: overrideForm.rainChance,
        cond: overrideForm.cond.trim(),
        duration: overrideForm.duration,
      },
    }
    update({ overrides: next })
    addAudit('Địa điểm', tr('Chỉnh thời tiết (Ghi đè)', 'Weather override'), `${overrideTarget.name} → ${overrideForm.temp}°C · ${overrideForm.cond}`)
    flash(`${tr('Đã cập nhật thời tiết cho', 'Updated weather for')} ${overrideTarget.name}`)
    setOverrideTarget(null)
  }
  const clearOverride = () => {
    if (!overrideTarget) return
    const next = { ...overrides }
    delete next[overrideTarget.id]
    update({ overrides: next })
    addAudit('Địa điểm', tr('Hủy ghi đè dữ liệu', 'Cleared override'), overrideTarget.name)
    flash(`${tr('Đã hoàn nguyên', 'Reverted')} ${overrideTarget.name}`)
    setOverrideTarget(null)
  }

  // Alerts
  const publishAlert = e => {
    e.preventDefault()
    if (!alertForm.title.trim() || !alertForm.message.trim()) return
    const expires = new Date(Date.now() + Number(alertForm.duration) * 3600000).toISOString()
    update({
      alerts: [...admin.alerts, {
        id: Date.now(),
        title: alertForm.title.trim(),
        message: alertForm.title.trim() + ' · ' + alertForm.message.trim(),
        city: alertForm.city,
        severity: alertForm.severity,
        duration: alertForm.duration,
        expires,
        active: true,
      }],
    })
    addAudit('Cảnh báo', tr('Phát cảnh báo mới', 'Published alert'), `${alertForm.title.trim()} — ${alertForm.city || tr('Toàn quốc', 'All areas')}`)
    flash(tr('Đã phát cảnh báo tới ứng dụng', 'Alert published to app'))
  }

  // Providers
  const checkProviders = async (targetId = null) => {
    setChecking(true)
    const start = performance.now()
    let realMs = null
    try {
      await getWeather(city, AbortSignal.timeout(15000))
      realMs = Math.round(performance.now() - start)
    } catch { realMs = null }
    setProviders(old => old.map(p => {
      if (targetId && p.id !== targetId) return p
      const ms = p.id === 'openmeteo' && realMs != null
        ? realMs
        : Math.max(85, Math.min(310, p.latency + Math.round((Math.random() - 0.5) * 50)))
      const ok = p.id === 'openmeteo' ? realMs !== null : ms < 290
      return { ...p, latency: ms, status: ok ? 'ok' : 'warn', statusText: ok ? tr('Hoạt động', 'Active') : tr('Chậm nhẹ', 'Slow') }
    }))
    setLastSync(nowHHMM())
    addAudit('Hệ thống', tr('Đồng bộ & kiểm tra nguồn API', 'Synced & checked API providers'), realMs != null ? `Open-Meteo ${realMs} ms` : 'Fallback check')
    flash(realMs != null ? `${tr('Đã đồng bộ nguồn dữ liệu', 'Data synced')} (${realMs} ms)` : tr('Đã kiểm tra trạng thái nguồn dữ liệu', 'Checked provider health'))
    setChecking(false)
  }

  const exportCsv = () => {
    const cell = v => '"' + String(v ?? '').replaceAll('"', '""') + '"'
    const csv = ['Name,Country,Latitude,Longitude,Visible,Override', ...locations.map(c =>
      [c.name, c.country, c.latitude, c.longitude, !hidden.includes(c.id), overrides[c.id]?.temp || ''].map(cell).join(','))].join('\n')
    const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a'); a.href = url; a.download = 'weatherly-locations.csv'; a.click()
    addAudit('Địa điểm', tr('Xuất file CSV', 'Exported CSV'), `${locations.length} ${tr('thành phố', 'cities')}`)
    flash(tr('Đã tải xuống weatherly-locations.csv', 'Downloaded weatherly-locations.csv'))
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  // 12-hour proportional bar chart (true min–max scaling)
  const hours = weather ? hourlyFromNow(weather).slice(0, 12) : []
  const temps = hours.map(h => h.temperature_2m ?? 0)
  const minTemp = temps.length ? Math.min(...temps) : 0
  const maxTemp = temps.length ? Math.max(...temps) : 1
  const tempSpan = Math.max(2, maxTemp - minTemp)
  const barHeight = t => Math.round(22 + (((t ?? minTemp) - minTemp) / tempSpan) * 78) + '%'

  const filteredUsers = users.filter(u =>
    (!userSearch.trim() || (u.name + ' ' + u.email).toLowerCase().includes(userSearch.toLowerCase())) &&
    (userRoleFilter === 'all' || u.role === userRoleFilter)
  )
  const filteredErrors = INITIAL_ERRORS.filter(e => errFilter === 'all' || e.code === errFilter)
  const filteredAudits = audits.filter(a => auditFilter === 'all' || a.cat === auditFilter)

  const handleGlobalSearch = e => {
    if (e.key !== 'Enter') return
    const q = globalQuery.trim().toLowerCase()
    if (!q) return
    if (locations.some(c => c.name.toLowerCase().includes(q))) {
      setSearch(globalQuery.trim()); go('locations')
    } else if (users.some(u => (u.name + u.email).toLowerCase().includes(q))) {
      setUserSearch(globalQuery.trim()); go('users')
    } else {
      go('audit')
    }
  }

  return (
    <div className="aw-shell" data-aw-theme={theme}>
      {/* SIDEBAR */}
      <aside className="aw-side">
        <div className="aw-brand">
          <div className="aw-logo" aria-hidden="true"><ShieldCheck size={20} /></div>
          <div>
            <b><span>weather<span>ly</span></span> <span className="aw-admin-tag">Admin</span></b>
            <small>control & operations</small>
          </div>
        </div>

        <div className="aw-side-caption">{tr('VẬN HÀNH', 'OPERATIONS')}</div>
        <nav aria-label={tr('Điều hướng quản trị', 'Admin navigation')}>
          {opsPages.map(([key, Icon, name, count, isAlert]) => (
            <button key={key} className={'aw-nav-btn' + (tab === key ? ' active' : '')} onClick={() => go(key)}>
              <Icon size={17} />
              <span>{name}</span>
              {count > 0 && <span className={'aw-badge-num' + (isAlert ? ' alert' : '')}>{count}</span>}
            </button>
          ))}
        </nav>

        <div className="aw-side-caption">{tr('HỆ THỐNG & QUẢN LÝ', 'SYSTEM & MANAGEMENT')}</div>
        <nav aria-label={tr('Quản lý hệ thống', 'System management')}>
          {sysPages.map(([key, Icon, name, count]) => (
            <button key={key} className={'aw-nav-btn' + (tab === key ? ' active' : '')} onClick={() => go(key)}>
              <Icon size={17} />
              <span>{name}</span>
              {count > 0 && <span className="aw-badge-num">{count}</span>}
            </button>
          ))}
        </nav>

        <div className="aw-side-bottom">
          <div className="aw-sys-box">
            <div className="aw-sys-row">
              <span>Open-Meteo API</span>
              <b style={{ color: 'var(--green-ink)' }}><i className="aw-dot ok" />99.96%</b>
            </div>
            <div className="aw-sys-row"><span>Cache Hit Rate</span><b>{cacheHit}</b></div>
            <div className="aw-sys-row"><span>{tr('Đồng bộ cuối', 'Last sync')}</span><span>{lastSync}</span></div>
          </div>

          <button className="aw-exit-btn" onClick={onExit}>
            <span>{tr('Giao diện người dùng', 'User interface')}</span>
            <ArrowUpRight size={15} />
          </button>

          <div className="aw-profile">
            <div className="aw-avatar">{(authUser?.name || 'AN').slice(0, 2).toUpperCase()}</div>
            <div style={{ flex: 1, minWidth: 0 }}><b>{authUser?.name || 'An Nguyen'}</b><small>Super Admin · 2FA bật</small></div>
            {onLogout && <button className="aw-btn sm" onClick={onLogout}>{tr('Đăng xuất', 'Log out')}</button>}
          </div>
        </div>
      </aside>

      {/* MAIN */}
      <main className="aw-main">
        <header className="aw-top">
          <div className="aw-crumb">
            <span>Weatherly Admin</span>
            <span style={{ opacity: 0.5 }}>/</span>
            <b>{title}</b>
            {maintenanceOn && <span className="aw-maint-pill">⚠ {tr('Chế độ bảo trì đang bật', 'Maintenance mode active')}</span>}
          </div>
          <div className="aw-top-actions">
            <label className="aw-search">
              <Search size={15} />
              <input
                value={globalQuery}
                onChange={e => setGlobalQuery(e.target.value)}
                onKeyDown={handleGlobalSearch}
                placeholder={tr('Tìm thành phố, user...', 'Search city, user...')}
                aria-label={tr('Tìm nhanh', 'Quick search')}
              />
            </label>
            <button className="aw-btn primary" onClick={() => go('alerts')}><Plus size={15} />{tr('Cảnh báo', 'Alert')}</button>
            <button
              className="aw-square aw-theme-btn"
              aria-label={tr('Chuyển sáng tối', 'Toggle theme')}
              title={manualTheme ? tr('Đang chọn thủ công — bấm để đổi', 'Manual theme — click to switch') : tr('Đang tự động theo giờ — bấm để đổi thủ công', 'Auto by time — click to override')}
              onClick={() => { setManualTheme(true); setTheme(theme === 'light' ? 'dark' : 'light') }}
            >
              {theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
            </button>
          </div>
        </header>

        {/* 1. OVERVIEW */}
        {tab === 'overview' && (
          <>
            <div className="aw-heading">
              <div>
                <div className="aw-eyebrow">{tr('Vận hành thời gian thực', 'Live operations')}</div>
                <h1>{tr('Tổng quan hệ thống', 'System overview')}</h1>
                <div className="aw-sub">{tr('Theo dõi lưu lượng truy cập, sức khỏe nguồn dữ liệu và cảnh báo đang phát hành.', 'Monitor traffic, data provider health, and active alerts.')}</div>
              </div>
              <div className="aw-actions">
                <button className="aw-btn" disabled={checking} onClick={() => checkProviders()}>
                  <RefreshCw size={15} />{checking ? tr('Đang đồng bộ…', 'Syncing…') : tr('Đồng bộ ngay', 'Sync now')}
                </button>
                <button className="aw-btn" onClick={() => go('users')}>
                  {tr('Xem báo lỗi', 'View reports')} ({openFeedbackCount})
                </button>
              </div>
            </div>

            <div className="aw-stats">
              <article className="aw-kpi">
                <div className="aw-kpi-top">
                  {tr('Địa điểm đang quản lý', 'Managed locations')}
                  <span className="aw-kpi-ico"><MapPin size={17} /></span>
                </div>
                <strong>{locations.length}</strong>
                <div className="aw-kpi-foot">
                  <span className="aw-trend-up">{locations.length - hidden.length}/{locations.length} {tr('đang hiển thị', 'visible')}</span>
                  <span>{Object.keys(overrides).length} {tr('ghi đè', 'overrides')}</span>
                </div>
              </article>

              <article className="aw-kpi">
                <div className="aw-kpi-top">
                  {tr('Hạn mức & Cache API', 'API Quota & Cache')}
                  <span className="aw-kpi-ico green"><Activity size={17} /></span>
                </div>
                <strong>64,280</strong>
                <div className="aw-progress"><i style={{ width: '64%' }} /></div>
                <div className="aw-kpi-foot"><span>64% {tr('hạn mức ngày', 'daily quota')}</span><span>Cache: {cacheHit}</span></div>
              </article>

              <article className="aw-kpi">
                <div className="aw-kpi-top">
                  {tr('Cảnh báo đang phát', 'Active alerts')}
                  <span className={'aw-kpi-ico ' + (alerts.length ? 'red' : 'amber')}><AlertTriangle size={17} /></span>
                </div>
                <strong>{alerts.length}</strong>
                <div className="aw-kpi-foot">
                  <span className="aw-trend-warn">{alerts.filter(a => a.severity === 'urgent').length} {tr('Khẩn cấp', 'Urgent')}</span>
                  <span>{tr('Tự động: Bật', 'Auto: On')}</span>
                </div>
              </article>

              <article className="aw-kpi">
                <div className="aw-kpi-top">
                  {tr('Thời tiết hiện tại', 'Current weather')} · {city.name}
                  <span className="aw-kpi-ico violet"><Wind size={17} /></span>
                </div>
                <strong>{temperature(weather?.current?.temperature_2m, settings.unit)}</strong>
                <div className="aw-kpi-foot">
                  <span className="aw-trend-up">{providers[0].latency} ms (p95)</span>
                  <span>{weather?.current?.wind_speed_10m == null ? '—' : `${Math.round(weather.current.wind_speed_10m)} km/h`}</span>
                </div>
              </article>
            </div>

            <div className="aw-grid aw-grid-stretch">
              <section className="aw-card">
                <div className="aw-card-head">
                  <div>
                    <h2>{tr('Nhiệt độ 12 giờ tới', '12-hour temperature trend')}</h2>
                    <div className="aw-sub">{city.name} · {tr('Biên độ', 'Range')} {temperature(minTemp, settings.unit)} – {temperature(maxTemp, settings.unit)}</div>
                  </div>
                  <span className="aw-pill ok"><i className="aw-dot ok" />{tr('Hệ thống ổn định', 'Healthy')}</span>
                </div>
                {hours.length ? (
                  <div className="aw-bars">
                    {hours.map(h => (
                      <div className="aw-bar-col" key={h.time}>
                        <span className="aw-bar-val">{temperature(h.temperature_2m, settings.unit)}</span>
                        <div className="aw-bar-track"><div className="aw-bar-fill" style={{ height: barHeight(h.temperature_2m) }} /></div>
                        <span className="aw-bar-hr">{hour(h.time)}</span>
                      </div>
                    ))}
                  </div>
                ) : <div className="aw-sub">{tr('Chưa có dữ liệu thời tiết.', 'Weather data unavailable.')}</div>}
              </section>

              <section className="aw-card">
                <div className="aw-card-head">
                  <h2>{tr('Sức khỏe nguồn dữ liệu', 'Data provider health')}</h2>
                  <button className="aw-btn sm" disabled={checking} onClick={() => checkProviders()}>{tr('Kiểm tra', 'Ping')}</button>
                </div>
                {providers.map(p => (
                  <div className="aw-row" key={p.id}>
                    <div>
                      <b>{p.name}</b>
                      <small>{p.role} · Uptime {p.uptime}</small>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span className={'aw-pill ' + p.status}><i className={'aw-dot ' + p.status} />{p.statusText}</span>
                      <small>{p.latency} ms</small>
                    </div>
                  </div>
                ))}
              </section>
            </div>

            <div className="aw-grid aw-grid-even">
              <section className="aw-card">
                <div className="aw-card-head">
                  <h2>{tr('Cảnh báo đang hiệu lực', 'Active alerts')}</h2>
                  <button className="aw-btn sm" onClick={() => go('alerts')}>{tr('Quản lý tất cả →', 'Manage all →')}</button>
                </div>
                {alerts.length ? alerts.slice(0, 4).map(a => (
                  <div className="aw-row" key={a.id}>
                    <div>
                      <b>{a.title || a.message}</b>
                      <small>📍 {a.city || tr('Toàn quốc', 'All areas')}</small>
                    </div>
                    <span className={'aw-pill ' + (a.severity === 'urgent' ? 'err' : a.severity === 'info' ? 'info' : 'warn')}>
                      {a.severity === 'urgent' ? tr('Khẩn cấp', 'Urgent') : a.severity === 'info' ? tr('Thông tin', 'Info') : tr('Lưu ý', 'Warning')}
                    </span>
                  </div>
                )) : <div className="aw-sub" style={{ padding: '10px 0' }}>{tr('Hiện không có cảnh báo nào đang phát hành.', 'No active alerts.')}</div>}
              </section>

              <section className="aw-card">
                <div className="aw-card-head">
                  <h2>{tr('Hoạt động quản trị gần đây', 'Recent admin activity')}</h2>
                  <button className="aw-btn sm" onClick={() => go('audit')}>{tr('Xem Audit Log →', 'View Audit Log →')}</button>
                </div>
                {audits.slice(0, 4).map(a => (
                  <div className="aw-row" key={a.id}>
                    <div>
                      <b>{a.action}</b>
                      <small>{a.detail}</small>
                    </div>
                    <span className="aw-pill muted">{a.time}</span>
                  </div>
                ))}
              </section>
            </div>
          </>
        )}

        {/* 2. LOCATIONS */}
        {tab === 'locations' && (
          <>
            <div className="aw-heading">
              <div>
                <div className="aw-eyebrow">{tr('Dữ liệu địa lý & trạm đo', 'Geographic data & stations')}</div>
                <h1>{tr('Thành phố & Trạm đo', 'Cities & stations')}</h1>
                <div className="aw-sub">{tr('Quản lý danh sách địa điểm hiển thị trên ứng dụng, ẩn/hiện hoặc ghi đè số liệu tạm.', 'Manage visible locations, toggle visibility, or apply temporary overrides.')}</div>
              </div>
              <div className="aw-actions">
                <button className="aw-btn" onClick={exportCsv}><Download size={15} />{tr('Xuất CSV', 'Export CSV')}</button>
                <button className="aw-btn primary" onClick={() => openLocation()}><Plus size={15} />{tr('Thêm thành phố', 'Add city')}</button>
              </div>
            </div>

            <section className="aw-card">
              <div className="aw-toolbar">
                <div className="aw-filter-group">
                  <input className="aw-input" style={{ width: 240 }} placeholder={tr('Lọc theo tên thành phố, quốc gia...', 'Filter city or country...')} value={search} onChange={e => setSearch(e.target.value)} />
                  <select className="aw-select" value={filter} onChange={e => setFilter(e.target.value)}>
                    <option value="all">{tr('Tất cả trạng thái', 'All statuses')}</option>
                    <option value="visible">{tr('Đang hiển thị', 'Visible')}</option>
                    <option value="hidden">{tr('Đang ẩn', 'Hidden')}</option>
                    <option value="override">{tr('Đang ghi đè tạm', 'Overridden')}</option>
                  </select>
                </div>
                <span className="aw-sub">{tr('Hiển thị', 'Showing')} {filteredLocations.length} / {locations.length}</span>
              </div>

              <div className="aw-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>{tr('Thành phố', 'City')}</th>
                      <th>{tr('Tọa độ / Múi giờ', 'Coordinates / TZ')}</th>
                      <th style={{ textAlign: 'center' }}>{tr('Trạng thái dữ liệu', 'Data status')}</th>
                      <th style={{ textAlign: 'center' }}>{tr('Hiển thị', 'Visible')}</th>
                      <th>{tr('Thao tác', 'Actions')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLocations.map(c => {
                      const ov = overrides[c.id]
                      const isVis = !hidden.includes(c.id)
                      return (
                        <tr key={c.id}>
                          <td><b>{c.name}</b><span className="aw-cell-sub">{c.country || '—'}</span></td>
                          <td>{c.latitude.toFixed(3)}, {c.longitude.toFixed(3)}<span className="aw-cell-sub">{c.timezone || 'Auto'}</span></td>
                          <td style={{ textAlign: 'center' }}>
                            {ov
                              ? <><span className="aw-pill warn">{tr('Ghi đè', 'Override')} {ov.temp}°C</span><span className="aw-cell-sub">{ov.cond}</span></>
                              : <span className="aw-pill ok">{tr('Tự động', 'Auto sync')}</span>}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <button
                              className="aw-switch"
                              role="switch"
                              aria-checked={isVis}
                              aria-label={c.name}
                              onClick={() => {
                                update({ hiddenLocations: isVis ? [...hidden, c.id] : hidden.filter(id => id !== c.id) })
                                addAudit('Địa điểm', isVis ? tr('Ẩn thành phố', 'Hidden city') : tr('Hiện thành phố', 'Shown city'), c.name)
                                flash(`${isVis ? tr('Đã ẩn', 'Hidden') : tr('Đã hiển thị', 'Shown')} ${c.name}`)
                              }}
                            ><i /></button>
                          </td>
                          <td>
                            <div className="aw-row-actions">
                              <button className="aw-btn sm" onClick={() => openOverride(c)}>{tr('Ghi đè', 'Override')}</button>
                              <button className="aw-btn sm" onClick={() => openLocation(c)}>{tr('Sửa', 'Edit')}</button>
                              <button
                                className="aw-btn sm danger"
                                title={tr('Xóa thành phố', 'Delete city')}
                                aria-label={`${tr('Xóa', 'Delete')} ${c.name}`}
                                onClick={() => {
                                  const nextOverrides = { ...overrides }
                                  delete nextOverrides[c.id]
                                  update({
                                    locations: admin.locations.filter(x => x.id !== c.id),
                                    deletedLocations: [...new Set([...deleted, c.id])],
                                    hiddenLocations: hidden.filter(x => x !== c.id),
                                    overrides: nextOverrides,
                                  })
                                  addAudit('Địa điểm', tr('Xóa thành phố', 'Deleted city'), c.name)
                                  flash(`${tr('Đã xóa', 'Deleted')} ${c.name}`)
                                }}
                              ><Trash2 size={13} /></button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}

        {/* 3. ALERTS */}
        {tab === 'alerts' && (
          <>
            <div className="aw-heading">
              <div>
                <div className="aw-eyebrow">{tr('Cảnh báo sớm & thông báo đẩy', 'Early warnings & notifications')}</div>
                <h1>{tr('Trung tâm Cảnh báo Thời tiết', 'Weather Alert Center')}</h1>
                <div className="aw-sub">{tr('Soạn thảo, xem trước banner hiển thị phía người dùng và cấu hình quy tắc tự động.', 'Draft, preview user banners, and configure automated alert rules.')}</div>
              </div>
            </div>

            <div className="aw-grid">
              <section className="aw-card">
                <div className="aw-card-head">
                  <h2>{tr('Phát cảnh báo mới', 'Publish new alert')}</h2>
                  <span className="aw-pill info">{tr('Đồng bộ tức thì lên App', 'Syncs to app instantly')}</span>
                </div>
                <form className="aw-form" onSubmit={publishAlert}>
                  <div className="aw-field">
                    <label>{tr('Tiêu đề cảnh báo', 'Alert title')}</label>
                    <input className="aw-input" required value={alertForm.title} onChange={e => setAlertForm({ ...alertForm, title: e.target.value })} />
                  </div>
                  <div className="aw-field">
                    <label>{tr('Mức độ nghiêm trọng', 'Severity')}</label>
                    <select className="aw-select" value={alertForm.severity} onChange={e => setAlertForm({ ...alertForm, severity: e.target.value })}>
                      <option value="urgent">{tr('Khẩn cấp (Đỏ · Banner + Push)', 'Urgent (Red)')}</option>
                      <option value="warning">{tr('Lưu ý (Vàng · Banner + Gợi ý)', 'Warning (Amber)')}</option>
                      <option value="info">{tr('Thông tin (Xanh · Banner nhẹ)', 'Info (Blue)')}</option>
                    </select>
                  </div>
                  <div className="aw-field">
                    <label>{tr('Khu vực áp dụng', 'Target region')}</label>
                    <select className="aw-select" value={alertForm.city} onChange={e => setAlertForm({ ...alertForm, city: e.target.value })}>
                      <option value="">{tr('Toàn quốc / Tất cả địa điểm', 'All locations')}</option>
                      {locations.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                    </select>
                  </div>
                  <div className="aw-field">
                    <label>{tr('Thời hạn hiệu lực', 'Duration')}</label>
                    <select className="aw-select" value={alertForm.duration} onChange={e => setAlertForm({ ...alertForm, duration: e.target.value })}>
                      {[3, 6, 12, 24].map(n => <option key={n} value={n}>{tr('Trong', 'Next')} {n} {tr('giờ tới', 'hours')}</option>)}
                    </select>
                  </div>
                  <div className="aw-field aw-full">
                    <label>{tr('Nội dung khuyến cáo người dùng', 'Recommendation')}</label>
                    <textarea className="aw-textarea" required value={alertForm.message} onChange={e => setAlertForm({ ...alertForm, message: e.target.value })} />
                  </div>

                  <div className="aw-full">
                    <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--muted)' }}>{tr('Xem trước Banner trên giao diện người dùng:', 'Live banner preview:')}</div>
                    <div className={'aw-preview ' + alertForm.severity}>
                      <div style={{ fontSize: 19, lineHeight: 1 }}>{alertForm.severity === 'urgent' ? '🚨' : alertForm.severity === 'info' ? 'ℹ️' : '⚠️'}</div>
                      <div>
                        <b>{alertForm.title || tr('Tiêu đề cảnh báo', 'Alert title')}</b>
                        <p>{alertForm.message || tr('Nội dung khuyến cáo sẽ hiển thị ở đây.', 'Your message appears here.')}</p>
                        <div className="aw-preview-meta">
                          <span>📍 {alertForm.city || tr('Toàn quốc', 'All locations')}</span>
                          <span>⏱ {alertForm.duration} {tr('giờ', 'hours')}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="aw-full aw-actions" style={{ justifyContent: 'flex-end', marginTop: 4 }}>
                    <button type="button" className="aw-btn" onClick={() => setAlertForm({ title: '', message: '', city: '', severity: 'warning', duration: '12' })}>{tr('Đặt lại', 'Reset')}</button>
                    <button type="submit" className="aw-btn primary">{tr('Phát cảnh báo ngay', 'Publish now')}</button>
                  </div>
                </form>
              </section>

              <div className="aw-stack">
                <section className="aw-card">
                  <div className="aw-card-head">
                    <h3>{tr('Quy tắc cảnh báo tự động', 'Automatic alert rules')}</h3>
                    <span className="aw-pill ok">4 {tr('quy tắc', 'rules')}</span>
                  </div>
                  {[
                    ['rain', tr('Mưa lớn / Ngập úng', 'Heavy rain'), '≥ 80% · ≥ 15 mm'],
                    ['wind', tr('Bão & gió giật mạnh', 'Strong wind'), '≥ 38 km/h · giật ≥ 55 km/h'],
                    ['uv', tr('Cảnh báo tia UV cao', 'High UV'), 'UV ≥ 8 (10h–15h)'],
                    ['air', tr('Chất lượng không khí kém', 'Poor air quality'), 'AQI > 150'],
                  ].map(([key, name, detail]) => {
                    const enabled = admin.alertRules?.[key] !== false
                    return (
                      <div className="aw-row" key={key}>
                        <div><b>{name}</b><small>{detail}</small></div>
                        <button
                          className="aw-switch"
                          role="switch"
                          aria-label={name}
                          aria-checked={enabled}
                          onClick={() => {
                            update({ alertRules: { ...admin.alertRules, [key]: !enabled } })
                            addAudit('Cảnh báo', !enabled ? tr('Bật quy tắc tự động', 'Enabled auto rule') : tr('Tắt quy tắc tự động', 'Disabled auto rule'), name)
                          }}
                        ><i /></button>
                      </div>
                    )
                  })}
                </section>

                <section className="aw-card">
                  <div className="aw-card-head">
                    <h3>{tr('Cảnh báo đang hoạt động', 'Active alerts')}</h3>
                    <span className="aw-sub">{alerts.length} {tr('cảnh báo', 'alerts')}</span>
                  </div>
                  {alerts.length ? alerts.map(a => (
                    <div className="aw-row" key={a.id} style={{ alignItems: 'flex-start' }}>
                      <div>
                        <span className={'aw-pill ' + (a.severity === 'urgent' ? 'err' : a.severity === 'info' ? 'info' : 'warn')} style={{ marginBottom: 4 }}>
                          {a.severity === 'urgent' ? tr('Khẩn cấp', 'Urgent') : a.severity === 'info' ? tr('Thông tin', 'Info') : tr('Lưu ý', 'Warning')}
                        </span>
                        <b>{a.title || a.message}</b>
                        <small>📍 {a.city || tr('Toàn quốc', 'All areas')}</small>
                      </div>
                      <button
                        className="aw-btn sm danger"
                        onClick={() => {
                          update({ alerts: admin.alerts.map(x => x.id === a.id ? { ...x, active: false } : x) })
                          addAudit('Cảnh báo', tr('Thu hồi cảnh báo', 'Revoked alert'), a.title || a.message)
                          flash(tr('Đã thu hồi cảnh báo', 'Alert revoked'))
                        }}
                      >{tr('Thu hồi', 'Revoke')}</button>
                    </div>
                  )) : <div className="aw-sub">{tr('Không có cảnh báo nào đang phát hành.', 'No active alerts.')}</div>}
                </section>
              </div>
            </div>
          </>
        )}

        {/* 4. SOURCES & CACHE */}
        {tab === 'sources' && (
          <>
            <div className="aw-heading">
              <div>
                <div className="aw-eyebrow">{tr('Hạ tầng dữ liệu', 'Data infrastructure')}</div>
                <h1>{tr('Nguồn API & Bộ nhớ đệm (Cache)', 'API Sources & Cache')}</h1>
                <div className="aw-sub">{tr('Quản lý thứ tự nguồn failover, cấu hình chu kỳ làm mới (TTL) và nhật ký lỗi API.', 'Manage failover providers, cache TTL, and API error logs.')}</div>
              </div>
              <div className="aw-actions">
                <button
                  className="aw-btn danger"
                  onClick={() => {
                    setCacheHit('72.0%')
                    addAudit('Hệ thống', tr('Xóa toàn bộ Cache', 'Flushed all cache'), 'Redis / Edge Cache')
                    flash(tr('Đã xóa toàn bộ Cache', 'Cache flushed'))
                  }}
                >{tr('Xóa toàn bộ Cache', 'Flush cache')}</button>
                <button className="aw-btn primary" disabled={checking} onClick={() => checkProviders()}>
                  <RefreshCw size={15} />{tr('Đồng bộ toàn hệ thống', 'Sync all')}
                </button>
              </div>
            </div>

            <div className="aw-grid aw-grid-three">
              {providers.map(p => (
                <article className="aw-card aw-provider" key={p.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div>
                      <b style={{ fontSize: 15 }}>{p.name}</b>
                      <div className="aw-sub" style={{ marginTop: 2 }}>{p.role}</div>
                    </div>
                    <span className={'aw-pill ' + p.status}><i className={'aw-dot ' + p.status} />{p.statusText}</span>
                  </div>
                  <div className="aw-provider-meta">
                    <div><span>{tr('Độ trễ TB', 'Avg latency')}</span><b>{p.latency} ms</b></div>
                    <div><span>{tr('Quota hôm nay', 'Daily quota')}</span><b>{p.quota}</b></div>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, color: 'var(--muted)' }}>
                    <span>Uptime 30d: <b style={{ color: 'var(--text)' }}>{p.uptime}</b></span>
                    <button className="aw-btn sm" disabled={checking} onClick={() => checkProviders(p.id)}>{tr('Kiểm tra', 'Ping')}</button>
                  </div>
                </article>
              ))}
            </div>

            <div className="aw-grid">
              <section className="aw-card">
                <div className="aw-card-head">
                  <h2>{tr('Nhật ký lỗi API gần đây', 'Recent API error logs')}</h2>
                  <select className="aw-select" value={errFilter} onChange={e => setErrFilter(e.target.value)}>
                    <option value="all">{tr('Tất cả mã lỗi', 'All codes')}</option>
                    <option value="429">429 Rate Limit</option>
                    <option value="503">503 Unavailable</option>
                    <option value="TIMEOUT">Timeout</option>
                  </select>
                </div>
                <div className="aw-table-wrap">
                  <table>
                    <thead><tr><th>{tr('Thời gian', 'Time')}</th><th>{tr('Nguồn', 'Provider')}</th><th>{tr('Mã lỗi', 'Code')}</th><th>{tr('Chi tiết', 'Detail')}</th><th>{tr('Xử lý', 'Fallback')}</th></tr></thead>
                    <tbody>
                      {filteredErrors.map((e, i) => (
                        <tr key={i}>
                          <td>{e.time}</td>
                          <td><b>{e.provider}</b></td>
                          <td><span className={'aw-pill ' + (e.code === '503' ? 'err' : 'warn')}>{e.code}</span></td>
                          <td>{e.detail}</td>
                          <td><span className="aw-pill ok">{e.action}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="aw-card">
                <div className="aw-card-head">
                  <h2>{tr('Cấu hình Cache TTL', 'Cache TTL settings')}</h2>
                  <span className="aw-pill info">Redis / Edge</span>
                </div>
                {[
                  [tr('Thời tiết hiện tại', 'Current weather'), tr('Nhiệt độ, gió, độ ẩm, UV', 'Temp, wind, humidity, UV'), ['5 phút', '10 phút', '15 phút'], '10 phút'],
                  [tr('Dự báo theo giờ (24h)', 'Hourly forecast'), tr('Biểu đồ nhiệt độ & mưa', 'Temp & rain chart'), ['15 phút', '30 phút', '60 phút'], '30 phút'],
                  [tr('Dự báo 7–14 ngày', '7-14 day forecast'), tr('Bảng dự báo dài hạn', 'Extended forecast'), ['1 giờ', '2 giờ', '6 giờ'], '2 giờ'],
                  [tr('Chất lượng không khí', 'Air quality (AQI)'), 'PM2.5, PM10, O3, NO2', ['15 phút', '30 phút', '60 phút'], '15 phút'],
                ].map(([label, desc, opts, def]) => (
                  <div className="aw-row" key={label}>
                    <div><b>{label}</b><small>{desc}</small></div>
                    <select
                      className="aw-select"
                      defaultValue={def}
                      onChange={e => {
                        addAudit('Hệ thống', tr('Đổi Cache TTL', 'Changed Cache TTL'), `${label} → ${e.target.value}`)
                        flash(`${label}: ${e.target.value}`)
                      }}
                    >
                      {opts.map(o => <option key={o}>{o}</option>)}
                    </select>
                  </div>
                ))}
              </section>
            </div>
          </>
        )}

        {/* 5. USERS & RBAC */}
        {tab === 'users' && (
          <>
            <div className="aw-heading">
              <div>
                <div className="aw-eyebrow">{tr('Tài khoản & Bảo mật', 'Accounts & security')}</div>
                <h1>{tr('Người dùng & Phân quyền (RBAC)', 'Users & RBAC')}</h1>
                <div className="aw-sub">{tr('Quản lý vai trò quản trị viên, khóa/mở tài khoản và xử lý phản hồi sai lệch thời tiết.', 'Manage roles, lock/unlock accounts, and resolve user weather reports.')}</div>
              </div>
            </div>

            <div className="aw-grid">
              <section className="aw-card">
                <div className="aw-toolbar">
                  <div className="aw-filter-group">
                    <input className="aw-input" style={{ width: 210 }} placeholder={tr('Tìm tên hoặc email...', 'Search name or email...')} value={userSearch} onChange={e => setUserSearch(e.target.value)} />
                    <select className="aw-select" value={userRoleFilter} onChange={e => setUserRoleFilter(e.target.value)}>
                      <option value="all">{tr('Tất cả vai trò', 'All roles')}</option>
                      <option value="Super Admin">Super Admin</option>
                      <option value="Biên tập viên">Biên tập viên</option>
                      <option value="Kỹ thuật">Kỹ thuật</option>
                      <option value="Người dùng">Người dùng</option>
                    </select>
                  </div>
                  <span className="aw-sub">{filteredUsers.length} {tr('tài khoản', 'accounts')}</span>
                </div>

                <div className="aw-table-wrap">
                  <table>
                    <thead><tr><th>{tr('Tài khoản', 'Account')}</th><th>{tr('Vai trò', 'Role')}</th><th>2FA</th><th>{tr('Trạng thái', 'Status')}</th><th>{tr('Hành động', 'Action')}</th></tr></thead>
                    <tbody>
                      {filteredUsers.map(u => (
                        <tr key={u.id}>
                          <td><b>{u.name}</b><span className="aw-cell-sub">{u.email}</span></td>
                          <td>
                            <select
                              className="aw-select"
                              style={{ padding: '5px 8px', fontSize: 11.5 }}
                              value={u.role}
                              onChange={e => {
                                const nextRole = e.target.value
                                setUsers(old => old.map(x => x.id === u.id ? { ...x, role: nextRole } : x))
                                addAudit('Người dùng', tr('Đổi vai trò RBAC', 'Changed RBAC role'), `${u.name}: ${u.role} → ${nextRole}`)
                                flash(`${u.name} → ${nextRole}`)
                              }}
                            >
                              {['Super Admin', 'Biên tập viên', 'Kỹ thuật', 'Người dùng'].map(r => <option key={r}>{r}</option>)}
                            </select>
                          </td>
                          <td><span className={'aw-pill ' + (u.twofa ? 'ok' : 'muted')}>{u.twofa ? tr('Bật', 'On') : tr('Tắt', 'Off')}</span></td>
                          <td><span className={'aw-pill ' + (u.locked ? 'err' : 'ok')}>{u.locked ? tr('Đã khóa', 'Locked') : tr('Hoạt động', 'Active')}</span></td>
                          <td>
                            <button
                              className={'aw-btn sm ' + (u.locked ? '' : 'danger')}
                              onClick={() => {
                                setUsers(old => old.map(x => x.id === u.id ? { ...x, locked: !x.locked } : x))
                                addAudit('Người dùng', u.locked ? tr('Mở khóa tài khoản', 'Unlocked user') : tr('Khóa tài khoản', 'Locked user'), u.email)
                                flash(`${u.locked ? tr('Đã mở khóa', 'Unlocked') : tr('Đã khóa', 'Locked')} ${u.name}`)
                              }}
                            >{u.locked ? tr('Mở khóa', 'Unlock') : tr('Khóa', 'Lock')}</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <div className="aw-stack">
                <section className="aw-card">
                  <div className="aw-card-head">
                    <h3>{tr('Báo lỗi thời tiết từ người dùng', 'User discrepancy reports')}</h3>
                    <span className={'aw-pill ' + (openFeedbackCount ? 'warn' : 'ok')}>{openFeedbackCount} {tr('chờ xử lý', 'pending')}</span>
                  </div>
                  {feedbacks.map(f => (
                    <div className="aw-row" key={f.id} style={{ alignItems: 'flex-start' }}>
                      <div>
                        <b>📍 {f.city} · <span style={{ fontWeight: 500, color: 'var(--muted)' }}>{f.time}</span></b>
                        <small style={{ color: 'var(--text)', marginTop: 4 }}>{f.msg}</small>
                        <small>{f.user}</small>
                      </div>
                      {f.resolved
                        ? <span className="aw-pill ok">{tr('Đã xử lý', 'Resolved')}</span>
                        : <button
                            className="aw-btn sm"
                            onClick={() => {
                              setFeedbacks(old => old.map(x => x.id === f.id ? { ...x, resolved: true } : x))
                              addAudit('Người dùng', tr('Xử lý báo lỗi thời tiết', 'Resolved weather report'), `${f.city} (${f.user})`)
                              flash(`${tr('Đã xử lý phản hồi tại', 'Resolved report for')} ${f.city}`)
                            }}
                          >{tr('Xử lý', 'Resolve')}</button>}
                    </div>
                  ))}
                </section>

                <section className="aw-card">
                  <div className="aw-card-head"><h3>{tr('Ma trận phân quyền (RBAC)', 'RBAC Permission Matrix')}</h3></div>
                  <div className="aw-table-wrap">
                    <table>
                      <thead><tr><th>{tr('Quyền', 'Permission')}</th><th>Admin</th><th>BTV</th><th>{tr('Kỹ thuật', 'Ops')}</th></tr></thead>
                      <tbody>
                        <tr><td>{tr('Quản lý Thành phố & Trạm', 'Manage cities')}</td><td>✓</td><td>{tr('Sửa', 'Edit')}</td><td>✓</td></tr>
                        <tr><td>{tr('Phát cảnh báo khẩn cấp', 'Publish urgent alerts')}</td><td>✓</td><td>✓</td><td>—</td></tr>
                        <tr><td>{tr('Cấu hình API & Cache', 'API & Cache config')}</td><td>✓</td><td>—</td><td>✓</td></tr>
                        <tr><td>{tr('Phân quyền & Audit Log', 'RBAC & Audit Log')}</td><td>✓</td><td>—</td><td>{tr('Xem', 'Read')}</td></tr>
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            </div>
          </>
        )}

        {/* 6. CMS & FEATURE FLAGS */}
        {tab === 'cms' && (
          <>
            <div className="aw-heading">
              <div>
                <div className="aw-eyebrow">{tr('Cấu hình động không cần deploy', 'Live app configuration')}</div>
                <h1>{tr('CMS Nội dung & Feature Flags', 'CMS & Feature Flags')}</h1>
                <div className="aw-sub">{tr('Bật/tắt nhanh tính năng trên ứng dụng người dùng và quản lý bộ câu gợi ý sinh hoạt.', 'Toggle user-facing modules and manage lifestyle recommendations.')}</div>
              </div>
            </div>

            <div className="aw-grid aw-grid-even">
              <section className="aw-card">
                <div className="aw-card-head">
                  <h2>{tr('Feature Flags & Chế độ hệ thống', 'Feature Flags & System Mode')}</h2>
                  <span className="aw-pill info">{tr('Áp dụng tức thì', 'Instant effect')}</span>
                </div>
                {[
                  ['radar', tr('Bản đồ Radar mưa động', 'Animated Rain Radar'), tr('Hiển thị thanh timeline mây mưa -2h đến +2h', 'Timeline rain radar overlay')],
                  ['compare', tr('So sánh 2–4 thành phố', 'City comparison'), tr('Đối chiếu nhiệt độ & múi giờ giữa các nơi', 'Compare multiple cities side-by-side')],
                  ['push', tr('Thông báo đẩy (Web Push)', 'Web Push alerts'), tr('Gửi cảnh báo bão / mưa lớn tức thì', 'Instant severe weather push alerts')],
                  ['sharing', tr('Xuất thẻ ảnh chia sẻ PNG', 'Shareable weather card'), tr('Tạo ảnh thời tiết đẹp để chia sẻ', 'Generate PNG weather cards')],
                  ['maintenance', tr('Chế độ bảo trì (Maintenance Mode)', 'Maintenance Mode'), tr('Hiển thị nhãn bảo trì trên thanh điều khiển', 'Show maintenance banner across console')],
                ].map(([key, name, desc]) => {
                  const enabled = key === 'radar' ? admin.flags?.[key] !== false : !!admin.flags?.[key]
                  return (
                    <div className="aw-row" key={key}>
                      <div><b>{name}</b><small>{desc}</small></div>
                      <button
                        className="aw-switch"
                        role="switch"
                        aria-checked={enabled}
                        aria-label={name}
                        onClick={() => {
                          update({ flags: { ...admin.flags, [key]: !enabled } })
                          addAudit('Người dùng', !enabled ? tr('Bật Feature Flag', 'Enabled flag') : tr('Tắt Feature Flag', 'Disabled flag'), name)
                          flash(`${!enabled ? tr('Đã bật', 'Enabled') : tr('Đã tắt', 'Disabled')}: ${name}`)
                        }}
                      ><i /></button>
                    </div>
                  )
                })}
              </section>

              <section className="aw-card">
                <div className="aw-card-head">
                  <h2>{tr('Bộ câu gợi ý sinh hoạt (CMS)', 'Lifestyle tips (CMS)')}</h2>
                </div>
                <form
                  className="aw-inline-form"
                  onSubmit={e => {
                    e.preventDefault()
                    if (!tip.trim()) return
                    update({ tips: [...admin.tips, tip.trim()] })
                    addAudit('Người dùng', tr('Thêm gợi ý CMS', 'Added CMS tip'), tip.trim())
                    setTip('')
                    flash(tr('Đã thêm gợi ý mới vào CMS', 'Added tip to CMS'))
                  }}
                >
                  <input className="aw-input" required value={tip} onChange={e => setTip(e.target.value)} placeholder={tr('Nhập câu gợi ý sinh hoạt mới...', 'Enter a new lifestyle tip...')} />
                  <button className="aw-btn primary"><Plus size={15} />{tr('Thêm', 'Add')}</button>
                </form>
                {admin.tips.length ? admin.tips.map((t, i) => (
                  <div className="aw-row" key={i}>
                    <span>{t}</span>
                    <button
                      className="aw-btn sm danger"
                      onClick={() => {
                        update({ tips: admin.tips.filter((_, n) => n !== i) })
                        addAudit('Người dùng', tr('Xóa gợi ý CMS', 'Deleted CMS tip'), t)
                      }}
                    ><Trash2 size={13} /></button>
                  </div>
                )) : <div className="aw-sub">{tr('Chưa có gợi ý tùy chỉnh — hãy thêm ở ô trên.', 'No custom tips yet.')}</div>}
              </section>
            </div>
          </>
        )}

        {/* 7. AUDIT LOG */}
        {tab === 'audit' && (
          <>
            <div className="aw-heading">
              <div>
                <div className="aw-eyebrow">{tr('Truy vết & tuân thủ bảo mật', 'Security & compliance trail')}</div>
                <h1>{tr('Nhật ký thao tác (Audit Log)', 'Audit Log')}</h1>
                <div className="aw-sub">{tr('Mọi thay đổi bạn thực hiện trong bảng quản trị này đều được ghi nhận tức thì tại đây.', 'Every action performed in this console is logged here immediately.')}</div>
              </div>
              <div className="aw-actions">
                <select className="aw-select" value={auditFilter} onChange={e => setAuditFilter(e.target.value)}>
                  <option value="all">{tr('Tất cả danh mục', 'All categories')}</option>
                  <option value="Cảnh báo">{tr('Cảnh báo', 'Alerts')}</option>
                  <option value="Địa điểm">{tr('Địa điểm', 'Locations')}</option>
                  <option value="Hệ thống">{tr('Hệ thống / API', 'System / API')}</option>
                  <option value="Người dùng">{tr('Người dùng / CMS', 'Users / CMS')}</option>
                </select>
              </div>
            </div>

            <section className="aw-card">
              <div className="aw-table-wrap">
                <table>
                  <thead><tr><th>{tr('Thời gian', 'Time')}</th><th>{tr('Người thực hiện', 'Actor')}</th><th>{tr('Danh mục', 'Category')}</th><th>{tr('Hành động', 'Action')}</th><th>{tr('Chi tiết', 'Detail')}</th></tr></thead>
                  <tbody>
                    {filteredAudits.map(a => (
                      <tr key={a.id}>
                        <td><b>{a.time}</b></td>
                        <td>{a.actor}</td>
                        <td><span className={'aw-pill ' + (a.cat === 'Cảnh báo' ? 'err' : a.cat === 'Hệ thống' ? 'violet' : 'info')}>{a.cat}</span></td>
                        <td><b>{a.action}</b></td>
                        <td>{a.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>

      {/* MODAL: ADD/EDIT CITY */}
      {editing && (
        <div className="aw-modal-backdrop" onClick={() => setEditing(null)}>
          <section className="aw-modal" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
            <div className="aw-modal-head">
              <h2>{editing === 'new' ? tr('Thêm thành phố mới', 'Add city') : tr('Sửa thành phố', 'Edit city')}</h2>
              <button className="aw-square" onClick={() => setEditing(null)} aria-label={tr('Đóng', 'Close')}><X size={16} /></button>
            </div>
            <form className="aw-form" noValidate onSubmit={saveLocation}>
              {[['name', tr('Tên thành phố', 'City name')], ['country', tr('Quốc gia', 'Country')], ['latitude', 'Latitude'], ['longitude', 'Longitude']].map(([key, label]) => (
                <div className="aw-field" key={key}>
                  <label htmlFor={'aw-location-' + key}>{label}</label>
                  <input
                    className="aw-input"
                    id={'aw-location-' + key}
                    value={locationForm[key]}
                    required={key === 'name' || key === 'latitude' || key === 'longitude'}
                    aria-invalid={!!locationErrors[key]}
                    onBlur={() => { if (key === 'name' || key === 'country') setLocationErrors(old => ({ ...old, [key]: fieldError(key, locationForm[key]) })) }}
                    onChange={e => {
                      const value = e.target.value
                      setLocationForm(old => ({ ...old, [key]: value }))
                      if (key === 'name' || key === 'country') setLocationErrors(old => ({ ...old, [key]: value || old[key] ? fieldError(key, value) : '' }))
                    }}
                  />
                  {locationErrors[key] && <small className="aw-field-error" role="alert">{errorText(locationErrors[key])}</small>}
                </div>
              ))}
              <div className="aw-full aw-modal-foot">
                <button type="button" className="aw-btn" onClick={() => setEditing(null)}>{tr('Hủy', 'Cancel')}</button>
                <button type="submit" className="aw-btn primary"><Check size={15} />{tr('Lưu thành phố', 'Save city')}</button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* MODAL: MANUAL OVERRIDE (CHỈNH THỜI TIẾT) */}
      {overrideTarget && (
        <div className="aw-modal-backdrop" onClick={() => setOverrideTarget(null)}>
          <section className="aw-modal" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
            <div className="aw-modal-head">
              <h2>{tr('Chỉnh thời tiết (Ghi đè trực tiếp)', 'Edit Weather (Live Override)')}</h2>
              <button className="aw-square" onClick={() => setOverrideTarget(null)} aria-label={tr('Đóng', 'Close')}><X size={16} /></button>
            </div>
            <div className="aw-sub" style={{ marginBottom: 12 }}>{tr('Thành phố', 'City')}: <b>{overrideTarget.name}</b> · {tr('Áp dụng ngay sang giao diện người dùng', 'Applies immediately to user app')}</div>
            <form className="aw-form" onSubmit={saveOverride}>
              <div className="aw-field">
                <label>{tr('Trạng thái thời tiết', 'Weather condition')}</label>
                <select
                  className="aw-select"
                  value={overrideForm.weatherCode}
                  onChange={e => {
                    const code = e.target.value
                    const preset = WEATHER_PRESETS.find(p => p[0] === code)
                    setOverrideForm(old => ({
                      ...old,
                      weatherCode: code,
                      cond: preset ? preset[2] : old.cond,
                      rainChance: code === '95' ? '90' : code === '63' ? '70' : code === '3' ? '25' : '5',
                    }))
                  }}
                >
                  {WEATHER_PRESETS.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
                </select>
              </div>
              <div className="aw-field">
                <label>{tr('Cảnh Sáng / Tối', 'Day / Night scene')}</label>
                <select className="aw-select" value={overrideForm.timeOfDay} onChange={e => setOverrideForm({ ...overrideForm, timeOfDay: e.target.value })}>
                  <option value="auto">{tr('Tự động theo giờ', 'Auto by time')}</option>
                  <option value="day">{tr('☀️ Ban ngày (Sáng)', '☀️ Daytime')}</option>
                  <option value="night">{tr('🌙 Ban đêm (Tối)', '🌙 Nighttime')}</option>
                </select>
              </div>
              <div className="aw-field">
                <label>{tr('Nhiệt độ (°C)', 'Temperature (°C)')}</label>
                <input className="aw-input" type="number" required value={overrideForm.temp} onChange={e => setOverrideForm({ ...overrideForm, temp: e.target.value })} />
              </div>
              <div className="aw-field">
                <label>{tr('Độ ẩm (%)', 'Humidity (%)')}</label>
                <input className="aw-input" type="number" min="0" max="100" value={overrideForm.humidity} onChange={e => setOverrideForm({ ...overrideForm, humidity: e.target.value })} />
              </div>
              <div className="aw-field">
                <label>{tr('Tốc độ gió (km/h)', 'Wind speed (km/h)')}</label>
                <input className="aw-input" type="number" min="0" max="250" value={overrideForm.wind} onChange={e => setOverrideForm({ ...overrideForm, wind: e.target.value })} />
              </div>
              <div className="aw-field">
                <label>{tr('Khả năng mưa (%)', 'Rain chance (%)')}</label>
                <input className="aw-input" type="number" min="0" max="100" value={overrideForm.rainChance} onChange={e => setOverrideForm({ ...overrideForm, rainChance: e.target.value })} />
              </div>
              <div className="aw-field aw-full">
                <label>{tr('Mô tả hiển thị', 'Display label')}</label>
                <input className="aw-input" required value={overrideForm.cond} onChange={e => setOverrideForm({ ...overrideForm, cond: e.target.value })} />
              </div>
              <div className="aw-full aw-modal-foot">
                {overrides[overrideTarget.id] && <button type="button" className="aw-btn danger" onClick={clearOverride}>{tr('Bỏ ghi đè (Về API gốc)', 'Revert to live API')}</button>}
                <button type="button" className="aw-btn" onClick={() => setOverrideTarget(null)}>{tr('Hủy', 'Cancel')}</button>
                <button type="submit" className="aw-btn primary">{tr('Lưu & Áp dụng ngay', 'Apply now')}</button>
              </div>
            </form>
          </section>
        </div>
      )}

      {notice && <div className="toast" role="status"><Check size={16} />{notice}</div>}
    </div>
  )
}
