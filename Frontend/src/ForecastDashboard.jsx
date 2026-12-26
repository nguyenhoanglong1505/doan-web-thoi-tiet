import { useEffect, useState } from 'react'
import { Droplets } from 'lucide-react'
import { hour, localDate, rain, temperature, wind } from './weather'

function curve(points) {
  return points.map(([x, y], i) => {
    if (!i) return 'M' + x + ' ' + y
    const [px, py] = points[i - 1]
    const mid = (px + x) / 2
    return 'C' + mid + ' ' + py + ' ' + mid + ' ' + y + ' ' + x + ' ' + y
  }).join(' ')
}

function TemperatureChart({ daily, count, settings, tr }) {
  const [active, setActive] = useState(null)
  const highs = daily.temperature_2m_max.slice(0, count)
  const lows = daily.temperature_2m_min.slice(0, count)
  const valid = [...highs, ...lows].filter(Number.isFinite)
  const min = valid.length ? Math.min(...valid) - 2 : 0
  const max = valid.length ? Math.max(...valid) + 2 : 1
  const range = Math.max(1, max - min)
  const x = i => 20 + i * 960 / Math.max(1, highs.length - 1)
  const y = v => 162 - (v - min) / range * 138
  const hi = highs.map((v, i) => [x(i), y(v)])
  const lo = lows.map((v, i) => [x(i), y(v)])
  const highPath = curve(hi), lowPath = curve(lo)
  return <section className="panel forecast-chart">
    <div className="forecast-card-head"><h2>{tr('Xu hướng nhiệt độ', 'Temperature trend')}</h2>
      <div className="forecast-legend"><span><i />{tr('Cao nhất', 'High')}</span><span><i />{tr('Thấp nhất', 'Low')}</span></div></div>
    <p>{tr('Nhiệt độ cao nhất và thấp nhất', 'Daily high and low temperatures')} ({highs.length} {tr('ngày', 'days')})</p>
    <div className="daily-chart-stage">
      <svg viewBox="0 0 1000 180" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="dailyHighFill" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#49a3ff" stopOpacity=".28" /><stop offset="1" stopColor="#49a3ff" stopOpacity="0" /></linearGradient></defs>
        {[40, 80, 120, 160].map(v => <line key={v} x1="20" x2="980" y1={v} y2={v} stroke="var(--line)" strokeDasharray="4 5" opacity=".6" />)}
        {hi.length > 0 && <path d={highPath + ' L' + x(hi.length - 1) + ' 178 L20 178 Z'} fill="url(#dailyHighFill)" />}
        <path d={highPath} fill="none" stroke="#49a3ff" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
        <path d={lowPath} fill="none" stroke="#a29aff" strokeWidth="2" strokeDasharray="4 5" vectorEffect="non-scaling-stroke" />
        {[...hi.map(p => [p, '#49a3ff']), ...lo.map(p => [p, '#a29aff'])].map(([[cx, cy], color], i) =>
          <circle key={i} cx={cx} cy={cy} r="4" fill={color} stroke="var(--surface)" strokeWidth="2" vectorEffect="non-scaling-stroke" />)}
      </svg>
      {[...hi.map((p, i) => ({ p, i, value: highs[i], high: true })), ...lo.map((p, i) => ({ p, i, value: lows[i], high: false }))].map(({ p, i, value, high }) =>
        <button key={String(high) + i} className={'daily-point ' + (high ? 'high' : 'low')}
          style={{ left: p[0] / 10 + '%', top: p[1] / 1.8 + '%' }}
          aria-label={daily.time[i] + ' ' + temperature(value, settings.unit)}
          onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)}
          onFocus={() => setActive(i)} onBlur={() => setActive(null)} onClick={() => setActive(i)}>
          <span>{temperature(value, settings.unit)}</span>
        </button>)}
      {active != null && <div className="daily-chart-tooltip" style={{ left: Math.max(12, Math.min(88, x(active) / 10)) + '%' }}>
        {temperature(highs[active], settings.unit)} / {temperature(lows[active], settings.unit)} · {daily.precipitation_probability_max[active]}%
      </div>}
    </div>
    <div className="daily-chart-days">{daily.time.slice(0, count).map(d => <span key={d} title={localDate(d, settings.language, { weekday: 'long' })}>{settings.language === 'vi' ? ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][new Date(d + 'T12:00:00Z').getUTCDay()] : localDate(d, 'en', { weekday: 'short' })}</span>)}</div>
  </section>
}

function DailyRows({ daily, count, settings, tr, Icon }) {
  const lows = daily.temperature_2m_min.slice(0, count)
  const highs = daily.temperature_2m_max.slice(0, count)
  const min = Math.min(...lows), max = Math.max(...highs), range = Math.max(1, max - min)
  return <section className="panel forecast-days"><h2>{tr('Dự báo từng ngày', 'Daily forecast')}</h2>
    {daily.time.slice(0, count).map((date, i) => <div className="forecast-day-row" key={date}>
      <div className="forecast-day-name"><b>{localDate(date, settings.language, { weekday: 'long' })}</b>
        <small>{i === 0 ? tr('Hôm nay', 'Today') : localDate(date, settings.language, { day: '2-digit', month: '2-digit' })}</small></div>
      <Icon code={daily.weather_code[i]} size={23} />
      <div className="forecast-range-track"><i style={{ left: (lows[i] - min) / range * 100 + '%', width: (highs[i] - lows[i]) / range * 100 + '%' }} /></div>
      <div className="forecast-day-temp"><b>{temperature(highs[i], settings.unit)}</b> / {temperature(lows[i], settings.unit)}</div>
      <span className={'forecast-rain' + (daily.precipitation_probability_max[i] >= 60 ? ' heavy-rain' : '')}>{daily.precipitation_probability_max[i] >= 60 && <Droplets size={13} aria-hidden="true" />}{daily.precipitation_probability_max[i] ?? '—'}%</span>
    </div>)}
  </section>
}

function SunToday({ weather, tr }) {
  const [instant, setInstant] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setInstant(new Date()), 60000)
    return () => clearInterval(timer)
  }, [])
  const sunrise = weather.daily.sunrise[0], sunset = weather.daily.sunset[0]
  const minutes = v => v ? Number(v.slice(11, 13)) * 60 + Number(v.slice(14, 16)) : NaN
  let localTime = weather.current.time
  try {
    localTime = new Intl.DateTimeFormat('sv-SE', { timeZone: weather.timezone || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(instant).replace(' ', 'T')
  } catch { /* Use the provider's local time if the timezone is unavailable. */ }
  const start = minutes(sunrise), end = minutes(sunset), now = minutes(localTime)
  const length = end - start
  const progress = Number.isFinite(length) && length > 0 ? Math.max(0, Math.min(1, (now - start) / length)) : 0
  const sx = 120 - 100 * Math.cos(Math.PI * progress), sy = 110 - 100 * Math.sin(Math.PI * progress)
  return <section className="panel sun-today"><h2>{tr('Mặt trời hôm nay', 'Sun today')}</h2>
    <div className="sun-times"><span>{tr('Bình minh', 'Sunrise')}<b>{hour(sunrise)}</b></span><span>{tr('Hoàng hôn', 'Sunset')}<b>{hour(sunset)}</b></span></div>
    <svg className="sun-arc" viewBox="0 0 240 120" aria-hidden="true">
      <path d="M20 110 H220" stroke="var(--muted)" strokeOpacity=".5" strokeWidth="1" />
      <path d="M20 110 A100 100 0 0 1 220 110" fill="none" stroke="#617084" strokeWidth="2" strokeDasharray="5 5" />
      <path d="M20 110 A100 100 0 0 1 220 110" pathLength="100" fill="none" stroke="#ffb64d" strokeWidth="2.5" strokeDasharray={progress * 100 + ' 100'} />
      <circle cx={sx} cy={sy} r="12" fill="#ffb64d" opacity=".24" /><circle cx={sx} cy={sy} r="7" fill="#ffbd55" stroke="#fff2ca" strokeWidth="2" />
    </svg>
    {Number.isFinite(end) && now >= end && <div className="sun-status">{tr('Đã lặn', 'Sunset passed')}</div>}
    <div className="sun-duration"><span>{tr('Thời lượng ban ngày', 'Daylight duration')}</span><b>{Number.isFinite(length) && length >= 0
      ? Math.floor(length / 60) + tr(' giờ ', ' h ') + length % 60 + tr(' phút', ' min') : '—'}</b></div>
  </section>
}

function Conditions({ weather, hourData, settings, tr }) {
  const rawUv = weather.daily.uv_index_max[0]
  const uv = rawUv == null ? null : Math.round(rawUv * 10) / 10
  const uvLabel = uv == null ? '' : uv >= 11 ? tr('Cực cao', 'Extreme') : uv >= 8 ? tr('Rất cao', 'Very high') : uv >= 6 ? tr('Cao', 'High') : uv >= 3 ? tr('Trung bình', 'Moderate') : tr('Thấp', 'Low')
  const rows = [
    [tr('Độ ẩm', 'Humidity'), weather.current.relative_humidity_2m == null ? '—' : weather.current.relative_humidity_2m + '%'],
    [tr('Điểm sương', 'Dew point'), temperature(hourData?.dew_point_2m, settings.unit)],
    [tr('UV cao nhất', 'Max UV'), uv == null ? '—' : uv + ' · ' + uvLabel, 'uv-value'],
    [tr('Gió giật', 'Wind gusts'), wind(weather.current.wind_gusts_10m, settings.unit)],
    [tr('Lượng mưa dự kiến', 'Expected rainfall'), rain(weather.daily.precipitation_sum[0], settings.unit)],
    [tr('Mây che phủ', 'Cloud cover'), hourData?.cloud_cover == null ? '—' : hourData.cloud_cover + '%'],
  ]
  return <section className="panel forecast-conditions"><h2>{tr('Điều kiện chi tiết', 'Detailed conditions')}</h2>
    {rows.map(([label, value, cls]) => <div key={label}><span>{label}</span><b className={cls}>{value}</b></div>)}
  </section>
}

export default function ForecastDashboard({ weather, hours, city, settings, tr, Icon }) {
  const [count, setCount] = useState(7)
  return <>
    <div className="page-heading forecast-heading"><div><div className="eyebrow">{tr('Phân tích thời tiết', 'Weather analysis')}</div>
      <h1>{tr('Dự báo chi tiết', 'Detailed forecast')}</h1>
      <p>{tr('Theo dõi xu hướng nhiệt độ và khả năng mưa trong tuần.', 'Track temperature trends and rain chances this week.')}</p></div>
      <label className="forecast-period">{city.name} · <select value={count} onChange={e => setCount(Number(e.target.value))} aria-label={tr('Số ngày dự báo', 'Forecast length')}>
        <option value="7">7 {tr('ngày', 'days')}</option><option value="5">5 {tr('ngày', 'days')}</option>
      </select></label>
    </div>
    <div className="forecast-layout">
      <div className="forecast-main"><TemperatureChart daily={weather.daily} count={count} settings={settings} tr={tr} />
        <DailyRows daily={weather.daily} count={count} settings={settings} tr={tr} Icon={Icon} /></div>
      <aside className="forecast-aside"><SunToday weather={weather} tr={tr} />
        <Conditions weather={weather} hourData={hours[0]} settings={settings} tr={tr} /></aside>
    </div>
  </>
}
