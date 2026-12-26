import { useEffect, useRef, useState } from 'react'
import { CloudRain, Pause, Play, Plus, Minus, Thermometer, TriangleAlert, CheckCircle } from 'lucide-react'
import { forecastAtLocalTime, hour, hourlyFromNow, localDate, rain, temperature } from './weather'
import { dataRequest } from './api'
import { activityConditions } from './activityConditions'

const radarRefreshMs = 5 * 60 * 1000

function Radar({ city, theme, tr }) {
  const [frames, setFrames] = useState([])
  const framesRef = useRef([])
  const mapRef = useRef(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [zoom, setZoom] = useState(7)
  const [error, setError] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    let loading = false
    const refresh = async () => {
      if (loading) return
      loading = true
      try {
        const data = await dataRequest('radar', null, controller.signal)
        if (controller.signal.aborted) return
        const list = data.radar?.past || []
        if (!list.length) { setError(true); return }
        const previous = framesRef.current
        setError(false)
        if (list.length === previous.length && list.every((frame, i) => frame.time === previous[i].time)) return
        framesRef.current = list
        setFrames(list)
        setIndex(i => {
          if (!previous.length || i === previous.length - 1) return list.length - 1
          const sameFrame = list.findIndex(frame => frame.time === previous[i]?.time)
          return sameFrame >= 0 ? sameFrame : list.length - 1
        })
      } catch {
        if (!controller.signal.aborted && !framesRef.current.length) setError(true)
      } finally {
        loading = false
      }
    }
    refresh()
    const timer = setInterval(refresh, radarRefreshMs)
    return () => { clearInterval(timer); controller.abort() }
  }, [])
  useEffect(() => {
    const element = mapRef.current
    if (!element) return
    const measure = () => setSize({ width: element.clientWidth, height: element.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (!playing || !frames.length) return
    const timer = setInterval(() => setIndex(i => (i + 1) % frames.length), 800)
    return () => clearInterval(timer)
  }, [playing, frames])
  const activeFrame = frames[index]
  const formatTime = timestamp => new Date(timestamp * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: city.timezone || undefined })
  const scale = 2 ** zoom
  const lat = Math.max(-85, Math.min(85, city.latitude)) * Math.PI / 180
  const px = (city.longitude + 180) / 360 * scale * 256
  const py = (1 - Math.asinh(Math.tan(lat)) / Math.PI) / 2 * scale * 256
  const tiles = []
  const left = Math.floor((px - size.width / 2) / 256), right = Math.floor((px + size.width / 2) / 256)
  const top = Math.floor((py - size.height / 2) / 256), bottom = Math.floor((py + size.height / 2) / 256)
  for (let ty = top; size.width > 0 && ty <= bottom; ty++) for (let tx = left; tx <= right; tx++) {
    const x = ((tx % scale) + scale) % scale, y = ty
    if (y < 0 || y >= scale) continue
    const style = { left: 'calc(50% + ' + (tx * 256 - px) + 'px)', top: 'calc(50% + ' + (y * 256 - py) + 'px)' }
    tiles.push(<div className="map-tile" key={tx + ',' + ty} style={style}>
      <img className={theme === 'dark' ? 'dark-fallback-tile' : undefined}
        src={'/api/data/tiles/base/' + zoom + '/' + x + '/' + y} alt="" />
      {activeFrame && <img className="radar-tile" src={'/api/data/tiles/radar/' + activeFrame.time + '/' + zoom + '/' + x + '/' + y} alt="" />}
    </div>)
  }
  return <div className="panel explore-panel">
    <h2>{tr('Radar mưa', 'Rain radar')}</h2>
    {error && <p>{tr('Không tải được radar tại thời điểm này.', 'Radar is currently unavailable.')}</p>}
    <div className="radar-map" ref={mapRef}>{tiles}<span className="map-center" />
      <div className="map-zoom"><button onClick={() => setZoom(z => Math.min(7, z + 1))} disabled={zoom === 7} aria-label="Zoom in"><Plus size={16} /></button><button onClick={() => setZoom(z => Math.max(3, z - 1))} disabled={zoom === 3} aria-label="Zoom out"><Minus size={16} /></button></div>
     
    </div>
    {!!frames.length && <div className="radar-controls"><button className="icon-button" onClick={() => setPlaying(p => !p)} aria-label={playing ? 'Pause' : 'Play'}>{playing ? <Pause size={16} /> : <Play size={16} />}</button>
      <input type="range" min="0" max={frames.length - 1} step="1" value={index} onChange={e => { setIndex(Number(e.target.value)); setPlaying(false) }} aria-label="Radar timeline" />
      <small>{activeFrame && formatTime(activeFrame.time)}</small>
    </div>}
  </div>
}

function History({ city, settings, tr }) {
  const [days, setDays] = useState([])
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true); setError(false); setDays([])
    const end = new Date(Date.now() - 5 * 86400000).toISOString().slice(0, 10)
    const start = new Date(Date.parse(end) - 29 * 86400000).toISOString().slice(0, 10)
    const params = new URLSearchParams({ latitude: city.latitude, longitude: city.longitude, start_date: start, end_date: end, timezone: 'auto', daily: 'temperature_2m_max,temperature_2m_min,precipitation_sum' })
    dataRequest('history', Object.fromEntries(params), controller.signal)
      .then(d => { if (!controller.signal.aborted) setDays(d.daily?.time?.map((time, i) => ({ time, high: d.daily.temperature_2m_max[i], low: d.daily.temperature_2m_min[i], mean: d.daily.temperature_2m_mean?.[i], rain: d.daily.precipitation_sum[i] })) || []) })
      .catch(() => { if (!controller.signal.aborted) setError(true) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [city])
  const max = Math.max(1, ...days.map(d => d.high ?? 0)), min = Math.min(...days.map(d => d.low ?? 0))
  const means = days.map(d => d.mean).filter(Number.isFinite)
  const average = means.length ? means.reduce((a, b) => a + b, 0) / means.length : null
  const highs = days.map(d => d.high).filter(Number.isFinite), lows = days.map(d => d.low).filter(Number.isFinite)
  return <div className="panel explore-panel"><h2>{tr('Lịch sử 30 ngày', '30-day history')}</h2>
    <p>{tr('Dữ liệu tái phân tích, kết thúc trước 5 ngày.', 'Reanalysis data ending five days ago.')}</p>
    {loading && <p>{tr('Đang tải…', 'Loading…')}</p>}
    {error && <p>{tr('Không tải được lịch sử thời tiết.', 'Could not load weather history.')}</p>}
    {!!days.length && <><div className="history-bars">{days.map(d => <div key={d.time} title={d.time + ': ' + temperature(d.low, settings.unit) + ' – ' + temperature(d.high, settings.unit) + ' · ' + rain(d.rain, settings.unit)}>
      <i style={{ bottom: (d.low - min) / Math.max(1, max - min) * 100 + '%', height: Math.max(4, (d.high - d.low) / Math.max(1, max - min) * 100) + '%' }} /></div>)}</div>
      <small>{localDate(days[0].time, settings.language, { day: 'numeric', month: 'short' })} – {localDate(days.at(-1).time, settings.language, { day: 'numeric', month: 'short' })}</small>
      <div className="history-summary"><span>{tr('Cao nhất', 'High')} <b>{temperature(highs.length ? Math.max(...highs) : null, settings.unit)}</b></span>
        <span>{tr('Thấp nhất', 'Low')} <b>{temperature(lows.length ? Math.min(...lows) : null, settings.unit)}</b></span>
        <span>{tr('TB', 'Avg')} <b>{temperature(average, settings.unit)}</b></span></div></>}
  </div>
}

function Nowcast({ weather, settings, tr }) {
  const [minutes, setMinutes] = useState([])
  const [error, setError] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    setMinutes([]); setError(false)
    const params = new URLSearchParams({ latitude: weather.latitude, longitude: weather.longitude, timezone: 'auto', minutely_15: 'precipitation' })
    dataRequest('nowcast', Object.fromEntries(params), controller.signal)
      .then(d => {
        const m = d.minutely_15
        if (!m) throw new Error()
        const start = m.time.findIndex(t => t >= weather.current.time)
        setMinutes(m.time.slice(Math.max(0, start), Math.max(0, start) + 8).map((time, i) => ({ time, amount: m.precipitation[Math.max(0, start) + i] })))
      }).catch(() => { if (!controller.signal.aborted) setError(true) })
    return () => controller.abort()
  }, [weather])
  return <div className="panel explore-panel"><h2><CloudRain size={19} /> {tr('Mưa 2 giờ tới', 'Rain in the next 2 hours')}</h2>
    <p>{tr('Theo bước 15 phút. Một số khu vực dùng dữ liệu nội suy.', '15-minute intervals. Some regions use interpolated data.')}</p>
    {error ? <p>{tr('Không tải được dữ liệu 15 phút.', '15-minute data unavailable.')}</p> :
      <div className="nowcast-grid">{minutes.map(m => <div key={m.time}><span>{hour(m.time)}</span><b>{rain(m.amount, settings.unit)}</b></div>)}</div>}
  </div>
}

function Planner({ weather, city, settings, tr }) {
  const [date, setDate] = useState(() => weather.current.time.slice(0, 10))
  const [time, setTime] = useState(() => weather.current.time.slice(11, 16))
  const [submitted, setSubmitted] = useState(null)
  const result = submitted ? forecastAtLocalTime(weather.hourly, submitted.date, submitted.time) : null
  const chance = result?.precipitation_probability
  const level = chance == null ? 'unknown' : chance >= 80 ? 'limited' : chance >= 40 ? 'caution' : 'good'
  const BadgeIcon = level === 'good' ? CheckCircle : TriangleAlert
  const evaluate = e => {
    e.preventDefault()
    setSubmitted({ date, time })
  }
  return <div className="panel explore-panel"><h2>{tr('Lập kế hoạch ngoài trời', 'Outdoor planner')}</h2>
    <form className="planner-form" onSubmit={evaluate}><input required type="date" aria-label={tr('Ngày', 'Date')} value={date} onChange={e => { setDate(e.target.value); setSubmitted(null) }} /><input required type="time" aria-label={tr('Giờ', 'Time')} value={time} onChange={e => { setTime(e.target.value); setSubmitted(null) }} /><button className="primary">{tr('Đánh giá', 'Evaluate')}</button></form>
    <div aria-live="polite">
      {!submitted && <p className="planner-hint">{tr('Chọn ngày giờ rồi nhấn Đánh giá để xem dự báo.', 'Choose a date and time, then select Evaluate to see the forecast.')}</p>}
      {submitted && !result && <p className="planner-hint">{tr('Ngoài khoảng dự báo hiện có.', 'Outside the available forecast.')}</p>}
      {result && <div className={'planner-result result-' + level}>
        <div className="planner-result-head"><span>{city.name} · {localDate(submitted.date, settings.language, { day: '2-digit', month: '2-digit', year: 'numeric' })} · {hour(result.time)}</span>
          <b className="planner-badge"><BadgeIcon size={14} />{level === 'good' ? tr('Thuận lợi', 'Favorable') : level === 'caution' ? tr('Cần lưu ý', 'Use caution') : level === 'limited' ? tr('Hạn chế', 'Limited') : tr('Chưa đủ dữ liệu', 'Data unavailable')}</b></div>
        <div className="planner-stats"><span><Thermometer size={18} />{temperature(result.temperature_2m, settings.unit)}</span>
          <span><CloudRain size={18} />{tr('Mưa', 'Rain')} {chance == null ? '—' : chance + '%'}</span></div>
        <p>{level === 'limited' ? tr('Nên cân nhắc phương án trong nhà.', 'Consider an indoor alternative.') : level === 'caution' ? tr('Mang theo áo mưa và theo dõi dự báo.', 'Bring rain gear and check the forecast.') : level === 'unknown' ? tr('Chưa có xác suất mưa cho giờ này.', 'Rain probability is unavailable for this hour.') : tr('Điều kiện mưa tương đối thuận lợi. Theo dõi dự báo trước khi đi.', 'Rain conditions look favorable. Check the forecast before going.')}</p>
        <small>{tr('Dùng mốc giờ địa phương chứa thời điểm đã chọn.', 'Uses the local hourly interval containing the selected time.')} {weather._cache?.stale && tr('Dữ liệu đã lưu có thể cũ.', 'Saved data may be outdated.')}</small>
      </div>}
    </div>
  </div>
}

function Activities({ weather, air, tr }) {
  const names = { run: tr('Chạy bộ', 'Running'), cycle: tr('Đạp xe', 'Cycling'), drive: tr('Lái xe', 'Driving'), dry: tr('Phơi đồ', 'Drying laundry'), camp: tr('Cắm trại', 'Camping') }
  const labels = [tr('Thuận lợi', 'Favorable'), tr('Lưu ý', 'Caution'), tr('Hạn chế', 'Limited')]
  return <div className="panel explore-panel"><h2>{tr('Điều kiện hoạt động', 'Activity conditions')}</h2>
    <p>{tr('Ước tính theo giờ địa phương, AQI, nhiệt độ, gió và mưa.', 'Estimated from local time, AQI, temperature, wind and rain.')}</p>
    {activityConditions(weather, air).map(([key, level]) => <div className="setting-row" key={key}><span>{names[key]}</span><b className={'activity-pill level-' + level}>{labels[level]}</b></div>)}
  </div>
}

function RainAndUV({ weather, settings, tr }) {
  const hours = hourlyFromNow(weather).slice(0, 12)
  const maxRain = Math.max(1, ...hours.map(h => h.precipitation ?? 0))
  const sunrise = weather.daily.sunrise[0], sunset = weather.daily.sunset[0]
  const minutes = value => Number(value.slice(11, 13)) * 60 + Number(value.slice(14, 16))
  const length = Math.max(0, minutes(sunset) - minutes(sunrise))
  return <>
    <div className="panel explore-panel">
      <h2>{tr('Lượng mưa theo giờ', 'Hourly rainfall')}</h2>
      <p>{tr('Cột thể hiện lượng mưa, nhãn thể hiện xác suất.', 'Bars show rainfall amounts. Labels show probability.')}</p>
      <div className="rain-bars">{hours.map(h => <div key={h.time} title={rain(h.precipitation, settings.unit)}>
        <small>{h.precipitation_probability ?? '—'}%</small><span><i style={{ height: Math.max(2, (h.precipitation ?? 0) / maxRain * 100) + '%' }} /></span><small>{hour(h.time)}</small>
      </div>)}</div>
    </div>
    <div className="panel explore-panel">
      <h2>{tr('Lịch UV & ánh sáng', 'UV and daylight')}</h2>
      <p>{tr('Bình minh', 'Sunrise')} {hour(sunrise)} · {tr('Hoàng hôn', 'Sunset')} {hour(sunset)}</p>
      <p>{tr('Độ dài ban ngày', 'Daylight length')} {Math.floor(length / 60)}h {length % 60}m</p>
      <div className="nowcast-grid uv-grid">{hours.filter((_, i) => i % 2 === 0).map(h => <div key={h.time}><span>{hour(h.time)}</span><b>UV {h.uv_index == null ? '—' : Math.round(h.uv_index * 10) / 10}</b></div>)}</div>
    </div>
  </>
}

export default function Explore({ city, weather, air, theme, settings, tr, showRadar = true }) {
  return <div className="explore-grid">
    {showRadar && <Radar city={city} theme={theme} tr={tr} />}
    {weather && <><Nowcast weather={weather} settings={settings} tr={tr} /><Planner weather={weather} city={city} settings={settings} tr={tr} /><RainAndUV weather={weather} settings={settings} tr={tr} /><Activities weather={weather} air={air} tr={tr} /></>}
    <History city={city} settings={settings} tr={tr} />
  </div>
}
