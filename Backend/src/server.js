require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const pool = require('./db');

const app = express();
const port = Number(process.env.PORT || 3000);
const jwtSecret = process.env.JWT_SECRET || 'local-weatherly-secret-change-before-deploy';
const weatherCache = new Map();
const cacheTtl = 5 * 60 * 1000;

app.disable('x-powered-by');
app.use(cors({ origin: process.env.FRONTEND_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '100kb' }));
app.use('/api/data', require('./data-routes'));

const loginLimiter = rateLimit({
  windowMs: 2 * 60 * 1000,
  limit: 25,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Bạn thử đăng nhập sai quá nhiều lần. Hãy chờ 2 phút rồi thử lại.' },
});
const roleOrder = { user: 0, editor: 1, operator: 1, super_admin: 2 };

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function condition(code) {
  if (code === 0) return ['Trời quang', 'sun'];
  if (code === 1) return ['Ít mây', 'partly'];
  if (code === 2) return ['Mây rải rác', 'partly'];
  if (code === 3) return ['Nhiều mây', 'cloud'];
  if ([45, 48].includes(code)) return ['Có sương mù', 'fog'];
  if ([51, 53, 55, 56, 57].includes(code)) return ['Mưa phùn', 'rain'];
  if ([61, 63, 65, 66, 67].includes(code)) return ['Có mưa', 'rain'];
  if ([71, 73, 75, 77, 85, 86].includes(code)) return ['Có tuyết', 'snow'];
  if ([80, 81, 82].includes(code)) return ['Mưa rào', 'rain'];
  if ([95, 96, 99].includes(code)) return ['Dông bão', 'storm'];
  return ['Đang cập nhật', 'cloud'];
}

async function getJson(url, provider) {
  const started = Date.now();
  const response = await fetch(url, { signal: AbortSignal.timeout(14000) });
  const duration = Date.now() - started;
  if (!response.ok) {
    await pool.execute(
      'INSERT INTO provider_events (provider, event_type, status_code, message, response_ms) VALUES (?, ?, ?, ?, ?)',
      [provider, response.status === 429 ? 'rate_limit' : 'error', response.status, 'Provider trả HTTP ' + response.status, duration],
    ).catch(() => {});
    throw new Error('Nguồn dữ liệu thời tiết đang tạm gián đoạn.');
  }
  await pool.execute(
    'INSERT INTO provider_events (provider, event_type, status_code, response_ms) VALUES (?, ?, ?, ?)',
    [provider, 'success', response.status, duration],
  ).catch(() => {});
  return response.json();
}

function geocodingUrl(query, count) {
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
  url.search = new URLSearchParams({ name: query, count: String(count || 6), language: 'vi', format: 'json' });
  return url;
}

function normalizePlace(place) {
  return {
    name: place.name,
    country: place.country || '',
    countryCode: place.country_code || '',
    admin1: place.admin1 || '',
    latitude: Number(place.latitude),
    longitude: Number(place.longitude),
    timezone: place.timezone || 'auto',
  };
}

async function resolvePlace(req) {
  const latitude = Number(req.query.latitude);
  const longitude = Number(req.query.longitude);
  if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
    return {
      name: req.query.city || 'Vị trí của tôi',
      country: req.query.country || '',
      countryCode: '',
      latitude,
      longitude,
      timezone: 'auto',
    };
  }
  const query = String(req.query.city || '').trim();
  if (!query) throw new Error('Bạn hãy nhập tên thành phố.');
  const results = await getJson(geocodingUrl(query, 1), 'Open-Meteo Geocoding');
  if (!results.results || !results.results.length) throw new Error('Không tìm thấy thành phố này.');
  return normalizePlace(results.results[0]);
}

function automaticAlerts(current, hourly, air, cityName) {
  const alerts = [];
  const wind = Number(current.wind_gusts_10m || 0);
  if (wind >= 55) alerts.push({ type: 'wind', severity: 'emergency', title: 'Gió giật mạnh', message: 'Gió giật khoảng ' + Math.round(wind) + ' km/h tại ' + cityName + '. Hãy hạn chế ra ngoài.' });
  else if (Number(current.wind_speed_10m || 0) >= 38) alerts.push({ type: 'wind', severity: 'warning', title: 'Gió mạnh', message: 'Gió duy trì khoảng ' + Math.round(current.wind_speed_10m) + ' km/h tại ' + cityName + '.' });
  if (Number(current.temperature_2m) >= 37 || Number(current.apparent_temperature) >= 41) {
    alerts.push({ type: 'heat', severity: 'warning', title: 'Nắng nóng gay gắt', message: 'Nhiệt độ cảm nhận ' + Math.round(current.apparent_temperature) + '°C. Hãy uống nước và tìm bóng râm.' });
  }
  if (Number(hourly[0] && hourly[0].precipitationProbability) >= 80 && Number(hourly[0] && hourly[0].precipitation) >= 15) {
    alerts.push({ type: 'rain', severity: 'emergency', title: 'Mưa rất lớn', message: 'Khả năng mưa lớn tại ' + cityName + '. Hãy theo dõi tình hình ngập úng.' });
  }
  if (Number(current.uv_index || 0) >= 8) alerts.push({ type: 'uv', severity: 'watch', title: 'Chỉ số UV rất cao', message: 'UV đang ở mức ' + Math.round(current.uv_index) + '. Hãy che chắn và dùng kem chống nắng.' });
  if (Number(air && air.us_aqi || 0) > 150) alerts.push({ type: 'air', severity: 'warning', title: 'Chất lượng không khí kém', message: 'AQI hiện khoảng ' + Math.round(air.us_aqi) + '. Hạn chế hoạt động ngoài trời.' });
  return alerts;
}

async function getWeather(place) {
  const key = place.latitude.toFixed(3) + ',' + place.longitude.toFixed(3);
  const cached = weatherCache.get(key);
  if (cached && Date.now() - cached.time < cacheTtl) return Object.assign({}, cached.value, { cached: true });
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,uv_index',
    hourly: 'temperature_2m,precipitation_probability,precipitation,weather_code,uv_index,relative_humidity_2m,wind_speed_10m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max,wind_speed_10m_max',
    timezone: 'auto',
    forecast_days: '7',
  });
  const airUrl = new URL('https://air-quality-api.open-meteo.com/v1/air-quality');
  airUrl.search = new URLSearchParams({
    latitude: String(place.latitude),
    longitude: String(place.longitude),
    current: 'us_aqi,european_aqi,pm2_5,pm10',
    timezone: 'auto',
  });
  const started = Date.now();
  const responses = await Promise.all([
    getJson(url, 'Open-Meteo Forecast'),
    getJson(airUrl, 'Open-Meteo Air Quality').catch(() => null),
  ]);
  const forecast = responses[0];
  const air = responses[1] && responses[1].current;
  const current = forecast.current || {};
  const times = forecast.hourly && forecast.hourly.time || [];
  const hourly = times.slice(0, 24).map((time, index) => ({
    time,
    temperature: forecast.hourly.temperature_2m[index],
    precipitationProbability: forecast.hourly.precipitation_probability[index],
    precipitation: forecast.hourly.precipitation[index],
    code: forecast.hourly.weather_code[index],
    uv: forecast.hourly.uv_index[index],
    humidity: forecast.hourly.relative_humidity_2m[index],
    wind: forecast.hourly.wind_speed_10m[index],
  }));
  const daily = (forecast.daily && forecast.daily.time || []).map((date, index) => ({
    date,
    code: forecast.daily.weather_code[index],
    max: forecast.daily.temperature_2m_max[index],
    min: forecast.daily.temperature_2m_min[index],
    sunrise: forecast.daily.sunrise[index],
    sunset: forecast.daily.sunset[index],
    uv: forecast.daily.uv_index_max[index],
    precipitationProbability: forecast.daily.precipitation_probability_max[index],
    windMax: forecast.daily.wind_speed_10m_max[index],
  }));
  const status = condition(current.weather_code);
  const result = {
    city: place,
    timezone: forecast.timezone,
    current,
    condition: status[0],
    kind: status[1],
    hourly,
    daily,
    airQuality: air,
    alerts: automaticAlerts(current, hourly, air, place.name),
    source: 'Open-Meteo',
    cached: false,
  };
  weatherCache.set(key, { time: Date.now(), value: result });
  pool.execute(
    'INSERT INTO weather_requests (city_name, latitude, longitude, provider, response_ms) VALUES (?, ?, ?, ?, ?)',
    [place.name, place.latitude, place.longitude, 'open-meteo', Date.now() - started],
  ).catch(() => {});
  return result;
}

async function ensureDefaultAdmin() {
  const admins = [
    [process.env.ADMIN_EMAIL || 'admin@weatherly.vn', process.env.ADMIN_PASSWORD || 'Admin@2026', process.env.ADMIN_NAME || 'An Nguyen'],
    ['an.nguyen@gmail.com', 'Weather@2026', 'An Nguyen'],
  ];
  for (const [email, password, name] of admins) {
    const role = email.includes('admin') ? 'super_admin' : 'user';
    const [rows] = await pool.execute('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
    if (rows.length) continue;
    const hash = await bcrypt.hash(password, 10);
    await pool.execute(
      'INSERT INTO users (email, password_hash, display_name, role, status) VALUES (?, ?, ?, ?, ?)',
      [email, hash, name, role, 'active'],
    );
  }
}

const requireAdmin = asyncRoute(async (req, res, next) => {
  const token = req.get('authorization') && req.get('authorization').replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'Vui lòng đăng nhập admin.' });
  try {
    const payload = jwt.verify(token, jwtSecret);
    const [rows] = await pool.execute('SELECT id, email, display_name, role, status FROM users WHERE id = ? LIMIT 1', [payload.sub]);
    const user = rows[0];
    if (!user || user.status !== 'active' || roleOrder[user.role] < 1) return res.status(403).json({ error: 'Tài khoản không có quyền quản trị.' });
    req.admin = user;
    next();
  } catch {
    res.status(401).json({ error: 'Phiên đăng nhập hết hạn. Hãy đăng nhập lại.' });
  }
});

async function audit(userId, action, entity, entityId, beforeData, afterData) {
  await pool.execute(
    'INSERT INTO audit_logs (user_id, action, entity, entity_id, before_json, after_json) VALUES (?, ?, ?, ?, ?, ?)',
    [userId, action, entity, entityId || null, beforeData ? JSON.stringify(beforeData) : null, afterData ? JSON.stringify(afterData) : null],
  );
}

app.get('/api/health', asyncRoute(async (_req, res) => {
  await pool.query('SELECT 1');
  res.json({ status: 'ok', service: 'weather-backend', database: 'connected', provider: 'Open-Meteo' });
}));

app.get('/api/cities', asyncRoute(async (_req, res) => {
  try {
    const [rows] = await pool.execute(
      'SELECT id, name, country, country_code AS countryCode, latitude, longitude, timezone, aliases, priority, is_featured AS isFeatured FROM cities WHERE is_visible = 1 ORDER BY is_featured DESC, priority DESC, name',
    );
    res.json(rows.map((row) => Object.assign({}, row, {
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
      aliases: typeof row.aliases === 'string' ? JSON.parse(row.aliases) : (row.aliases || []),
    })));
  } catch {
    res.json([
      { id: 'hanoi', name: 'Hà Nội', country: 'Việt Nam', countryCode: 'VN', latitude: 21.0285, longitude: 105.8542, timezone: 'Asia/Ho_Chi_Minh' },
      { id: 'hcm', name: 'TP. Hồ Chí Minh', country: 'Việt Nam', countryCode: 'VN', latitude: 10.8231, longitude: 106.6297, timezone: 'Asia/Ho_Chi_Minh' },
      { id: 'danang', name: 'Đà Nẵng', country: 'Việt Nam', countryCode: 'VN', latitude: 16.0544, longitude: 108.2022, timezone: 'Asia/Ho_Chi_Minh' },
      { id: 'dalat', name: 'Đà Lạt', country: 'Việt Nam', countryCode: 'VN', latitude: 11.9404, longitude: 108.4583, timezone: 'Asia/Ho_Chi_Minh' },
    ]);
  }
}));

app.get('/api/weather/search', asyncRoute(async (req, res) => {
  const query = String(req.query.q || '').trim();
  if (query.length < 2) return res.json([]);
  const data = await getJson(geocodingUrl(query, 8), 'Open-Meteo Geocoding');
  res.json((data.results || []).map(normalizePlace));
}));

app.get('/api/weather', asyncRoute(async (req, res) => {
  const place = await resolvePlace(req);
  const data = await getWeather(place);
  try {
    const [rows] = await pool.execute(
      "SELECT id, title, message, severity, city_name AS cityName, starts_at AS startsAt, expires_at AS expiresAt FROM weather_alerts WHERE is_active = 1 AND starts_at <= NOW() AND (expires_at IS NULL OR expires_at > NOW()) AND (city_name IS NULL OR city_name = ?) ORDER BY FIELD(severity, 'emergency', 'warning', 'watch', 'info'), starts_at DESC",
      [place.name],
    );
    data.adminAlerts = rows;
  } catch {
    data.adminAlerts = [];
  }
  res.json(data);
}));

app.post('/api/feedback', asyncRoute(async (req, res) => {
  const input = req.body || {};
  if (!input.cityName || !input.message || String(input.message).length > 1500) return res.status(400).json({ error: 'Nhập thành phố và mô tả ngắn về sai lệch.' });
  const [result] = await pool.execute(
    'INSERT INTO feedback_reports (city_name, message, observed_condition, latitude, longitude) VALUES (?, ?, ?, ?, ?)',
    [input.cityName, input.message, input.observedCondition || null, input.latitude || null, input.longitude || null],
  );
  res.status(201).json({ id: result.insertId, status: 'new' });
}));

app.post('/api/auth/register', loginLimiter, asyncRoute(async (req, res) => {
  const name = String(req.body && req.body.name || '').trim();
  const email = String(req.body && req.body.email || '').trim().toLowerCase();
  const password = String(req.body && req.body.password || '');
  if (name.length < 2) return res.status(400).json({ error: 'Vui lòng nhập họ và tên hợp lệ.' });
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) return res.status(400).json({ error: 'Email chưa đúng định dạng.' });
  if (password.length < 6) return res.status(400).json({ error: 'Mật khẩu phải có tối thiểu 6 ký tự.' });
  const [existing] = await pool.execute('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
  if (existing.length) return res.status(409).json({ error: 'Email này đã được đăng ký. Vui lòng đăng nhập.' });
  const hash = await bcrypt.hash(password, 10);
  const [result] = await pool.execute(
    'INSERT INTO users (email, password_hash, display_name, role, status) VALUES (?, ?, ?, ?, ?)',
    [email, hash, name, 'user', 'active'],
  );
  await pool.execute('INSERT IGNORE INTO user_settings (user_id) VALUES (?)', [result.insertId]).catch(() => {});
  const token = jwt.sign({ sub: result.insertId, role: 'user' }, jwtSecret, { expiresIn: '24h' });
  res.status(201).json({ token, user: { id: result.insertId, email, name, role: 'user' } });
}));

app.post('/api/auth/login', loginLimiter, asyncRoute(async (req, res) => {
  const email = String(req.body && req.body.email || '').trim().toLowerCase();
  const password = String(req.body && req.body.password || '');
  if (!email || !password) return res.status(400).json({ error: 'Vui lòng nhập đầy đủ email và mật khẩu.' });
  const [rows] = await pool.execute('SELECT id, email, password_hash, display_name, role, status FROM users WHERE email = ? LIMIT 1', [email]);
  const user = rows[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: 'Email hoặc mật khẩu không chính xác.' });
  }
  if (user.status !== 'active') {
    return res.status(403).json({ error: 'Tài khoản này hiện đang bị khóa.' });
  }
  await pool.execute('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);
  const token = jwt.sign({ sub: user.id, role: user.role }, jwtSecret, { expiresIn: '24h' });
  res.json({ token, user: { id: user.id, email: user.email, name: user.display_name, role: user.role } });
}));

app.post('/api/admin/login', loginLimiter, asyncRoute(async (req, res) => {
  const email = String(req.body && req.body.email || '').trim().toLowerCase();
  const password = String(req.body && req.body.password || '');
  if (!email || !password) return res.status(400).json({ error: 'Nhập email và mật khẩu.' });
  const [rows] = await pool.execute('SELECT id, email, password_hash, display_name, role, status FROM users WHERE email = ? LIMIT 1', [email]);
  const user = rows[0];
  if (!user || user.status !== 'active' || roleOrder[user.role] < 1 || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: 'Email hoặc mật khẩu chưa đúng.' });
  }
  await pool.execute('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);
  const token = jwt.sign({ sub: user.id, role: user.role }, jwtSecret, { expiresIn: '8h' });
  await audit(user.id, 'login', 'session', null, null, { email: user.email });
  res.json({ token, user: { id: user.id, email: user.email, displayName: user.display_name, role: user.role } });
}));

app.get('/api/admin/me', requireAdmin, (req, res) => {
  res.json({ id: req.admin.id, email: req.admin.email, displayName: req.admin.display_name, role: req.admin.role });
});

app.get('/api/admin/summary', requireAdmin, asyncRoute(async (_req, res) => {
  const [cities] = await pool.execute('SELECT COUNT(*) AS total FROM cities WHERE is_visible = 1');
  const [users] = await pool.execute("SELECT COUNT(*) AS total FROM users WHERE role = 'user'");
  const [requests] = await pool.execute('SELECT COUNT(*) AS total FROM weather_requests WHERE created_at >= CURDATE()');
  const [alerts] = await pool.execute('SELECT COUNT(*) AS total FROM weather_alerts WHERE is_active = 1 AND (expires_at IS NULL OR expires_at > NOW())');
  const [providers] = await pool.execute("SELECT COUNT(*) AS total, SUM(event_type = 'error') AS errors, ROUND(AVG(response_ms)) AS avgResponseMs FROM provider_events WHERE created_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)");
  const [topCities] = await pool.execute('SELECT city_name AS cityName, COUNT(*) AS requests FROM weather_requests WHERE created_at >= CURDATE() GROUP BY city_name ORDER BY requests DESC LIMIT 5');
  const [recentEvents] = await pool.execute('SELECT provider, event_type AS eventType, status_code AS statusCode, message, response_ms AS responseMs, created_at AS createdAt FROM provider_events ORDER BY id DESC LIMIT 8');
  res.json({
    cities: Number(cities[0].total),
    users: Number(users[0].total),
    requestsToday: Number(requests[0].total),
    activeAlerts: Number(alerts[0].total),
    provider: {
      status: Number(providers[0].errors || 0) === 0 ? 'healthy' : 'degraded',
      events24h: Number(providers[0].total || 0),
      errors24h: Number(providers[0].errors || 0),
      avgResponseMs: Number(providers[0].avgResponseMs || 0),
    },
    topCities,
    recentEvents,
  });
}));

app.get('/api/admin/cities', requireAdmin, asyncRoute(async (req, res) => {
  const q = '%' + String(req.query.q || '').trim() + '%';
  const [rows] = await pool.execute(
    'SELECT id, name, country, country_code AS countryCode, latitude, longitude, timezone, aliases, priority, is_featured AS isFeatured, is_visible AS isVisible FROM cities WHERE name LIKE ? OR country LIKE ? ORDER BY priority DESC, name LIMIT 200',
    [q, q],
  );
  res.json(rows.map((row) => Object.assign({}, row, {
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    aliases: typeof row.aliases === 'string' ? JSON.parse(row.aliases) : (row.aliases || []),
  })));
}));

app.post('/api/admin/cities', requireAdmin, asyncRoute(async (req, res) => {
  const c = req.body || {};
  if (!c.name || !c.country || !c.countryCode || !Number.isFinite(Number(c.latitude)) || !Number.isFinite(Number(c.longitude))) {
    return res.status(400).json({ error: 'Cần có tên, quốc gia, mã quốc gia và tọa độ hợp lệ.' });
  }
  const [result] = await pool.execute(
    'INSERT INTO cities (name, country, country_code, latitude, longitude, timezone, aliases, priority, is_featured, is_visible) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)',
    [c.name, c.country, String(c.countryCode).toUpperCase().slice(0, 2), c.latitude, c.longitude, c.timezone || 'auto', JSON.stringify(c.aliases || []), Number(c.priority || 0), Boolean(c.isFeatured)],
  );
  const city = Object.assign({ id: result.insertId }, c);
  await audit(req.admin.id, 'create', 'city', result.insertId, null, city);
  res.status(201).json(city);
}));

app.put('/api/admin/cities/:id', requireAdmin, asyncRoute(async (req, res) => {
  const [beforeRows] = await pool.execute('SELECT * FROM cities WHERE id = ?', [req.params.id]);
  if (!beforeRows.length) return res.status(404).json({ error: 'Không tìm thấy thành phố.' });
  const before = beforeRows[0];
  const c = req.body || {};
  await pool.execute(
    'UPDATE cities SET name = ?, country = ?, country_code = ?, latitude = ?, longitude = ?, timezone = ?, aliases = ?, priority = ?, is_featured = ?, is_visible = ? WHERE id = ?',
    [c.name || before.name, c.country || before.country, String(c.countryCode || before.country_code).toUpperCase().slice(0, 2),
      c.latitude === undefined ? before.latitude : c.latitude, c.longitude === undefined ? before.longitude : c.longitude,
      c.timezone || before.timezone, JSON.stringify(c.aliases === undefined ? before.aliases || [] : c.aliases),
      Number(c.priority === undefined ? before.priority : c.priority),
      Boolean(c.isFeatured === undefined ? before.is_featured : c.isFeatured),
      Boolean(c.isVisible === undefined ? before.is_visible : c.isVisible), req.params.id],
  );
  const [afterRows] = await pool.execute('SELECT * FROM cities WHERE id = ?', [req.params.id]);
  await audit(req.admin.id, 'update', 'city', req.params.id, before, afterRows[0]);
  res.json(afterRows[0]);
}));

app.delete('/api/admin/cities/:id', requireAdmin, asyncRoute(async (req, res) => {
  const [rows] = await pool.execute('SELECT * FROM cities WHERE id = ?', [req.params.id]);
  if (!rows.length) return res.status(404).json({ error: 'Không tìm thấy thành phố.' });
  await pool.execute('UPDATE cities SET is_visible = 0 WHERE id = ?', [req.params.id]);
  await audit(req.admin.id, 'hide', 'city', req.params.id, rows[0], Object.assign({}, rows[0], { is_visible: 0 }));
  res.json({ status: 'hidden' });
}));

app.get('/api/admin/alerts', requireAdmin, asyncRoute(async (_req, res) => {
  const [rows] = await pool.execute(
    'SELECT id, title, message, severity, city_name AS cityName, country_code AS countryCode, starts_at AS startsAt, expires_at AS expiresAt, is_active AS isActive, created_at AS createdAt FROM weather_alerts ORDER BY is_active DESC, starts_at DESC LIMIT 200',
  );
  res.json(rows);
}));

app.post('/api/admin/alerts', requireAdmin, asyncRoute(async (req, res) => {
  const a = req.body || {};
  if (!a.title || !a.message) return res.status(400).json({ error: 'Nhập tiêu đề và nội dung cảnh báo.' });
  const severity = ['info', 'watch', 'warning', 'emergency'].includes(a.severity) ? a.severity : 'watch';
  const [result] = await pool.execute(
    'INSERT INTO weather_alerts (title, message, severity, city_name, country_code, starts_at, expires_at, is_active, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [a.title, a.message, severity, a.cityName || null, a.countryCode || null, a.startsAt || new Date(), a.expiresAt || null, a.isActive !== false, req.admin.id],
  );
  const alert = Object.assign({ id: result.insertId }, a, { severity, isActive: a.isActive !== false });
  await audit(req.admin.id, 'create', 'alert', result.insertId, null, alert);
  res.status(201).json(alert);
}));

app.patch('/api/admin/alerts/:id', requireAdmin, asyncRoute(async (req, res) => {
  const [rows] = await pool.execute('SELECT * FROM weather_alerts WHERE id = ?', [req.params.id]);
  if (!rows.length) return res.status(404).json({ error: 'Không tìm thấy cảnh báo.' });
  const active = req.body && req.body.isActive !== undefined ? Boolean(req.body.isActive) : !Boolean(rows[0].is_active);
  await pool.execute('UPDATE weather_alerts SET is_active = ? WHERE id = ?', [active, req.params.id]);
  await audit(req.admin.id, active ? 'publish' : 'retract', 'alert', req.params.id, rows[0], Object.assign({}, rows[0], { is_active: active }));
  res.json({ id: Number(req.params.id), isActive: active });
}));

app.get('/api/admin/users', requireAdmin, asyncRoute(async (req, res) => {
  const q = '%' + String(req.query.q || '').trim() + '%';
  const [rows] = await pool.execute(
    'SELECT id, email, display_name AS displayName, role, status, created_at AS createdAt, last_login_at AS lastLoginAt FROM users WHERE email LIKE ? OR display_name LIKE ? ORDER BY created_at DESC LIMIT 200',
    [q, q],
  );
  res.json(rows);
}));

app.patch('/api/admin/users/:id/status', requireAdmin, asyncRoute(async (req, res) => {
  const status = req.body && req.body.status;
  if (!['active', 'suspended'].includes(status)) return res.status(400).json({ error: 'Trạng thái không hợp lệ.' });
  if (Number(req.params.id) === Number(req.admin.id)) return res.status(400).json({ error: 'Không thể khóa tài khoản admin đang đăng nhập.' });
  const [rows] = await pool.execute('SELECT id, email, status FROM users WHERE id = ?', [req.params.id]);
  if (!rows.length) return res.status(404).json({ error: 'Không tìm thấy tài khoản.' });
  await pool.execute('UPDATE users SET status = ? WHERE id = ?', [status, req.params.id]);
  await audit(req.admin.id, 'set_status', 'user', req.params.id, rows[0], Object.assign({}, rows[0], { status }));
  res.json({ id: Number(req.params.id), status });
}));

app.get('/api/admin/audit', requireAdmin, asyncRoute(async (_req, res) => {
  const [rows] = await pool.execute(
    'SELECT a.id, a.action, a.entity, a.entity_id AS entityId, a.before_json AS beforeJson, a.after_json AS afterJson, a.created_at AS createdAt, u.email, u.display_name AS displayName FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 100',
  );
  res.json(rows);
}));

app.use(express.static(require('node:path').join(__dirname, '..', '..', 'Frontend', 'dist')));

app.use((error, _req, res, _next) => {
  console.error('API error:', error.message);
  const status = error.message === 'Không tìm thấy thành phố này.' ? 404 : 500;
  res.status(status).json({ error: status === 500 ? 'Có lỗi khi xử lý yêu cầu. Hãy thử lại.' : error.message });
});

app.listen(port, async () => {
  console.log('Weatherly API running at http://localhost:' + port);
  try {
    await ensureDefaultAdmin();
    console.log('MySQL ready; default admin account is configured in Backend/.env.');
  } catch (error) {
    console.warn('MySQL schema is not ready. Open Backend/database/schema.sql in Workbench and execute it.', error.code || error.message);
  }
});

process.on('SIGTERM', () => pool.end().finally(() => process.exit(0)));
