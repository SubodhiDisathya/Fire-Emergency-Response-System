// Fire reporting server – no npm packages needed (Node 16+)
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3104;
const PASS = process.env.ADMIN_PASSWORD || 'admin123';
const PUB = path.resolve(__dirname, 'public');
const DB = path.join(__dirname, 'data.json');
const KADUWELA_AREA = { south: 6.86, north: 7.01, west: 79.90, east: 80.08 };
const tokens = new Set();
let reports = [];

try {
  const stored = JSON.parse(fs.readFileSync(DB, 'utf8'));
  if (Array.isArray(stored)) reports = stored;
} catch (error) {
  if (error.code !== 'ENOENT') console.error('Could not load data.json:', error.message);
}

const save = () => {
  const temp = DB + '.tmp';
  fs.writeFileSync(temp, JSON.stringify(reports, null, 2));
  fs.renameSync(temp, DB);
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml'
};

const readBody = req => new Promise(resolve => {
  let body = '';
  let size = 0;
  req.on('data', chunk => {
    size += chunk.length;
    if (size > 100000) {
      req.destroy();
      return;
    }
    body += chunk;
  });
  req.on('end', () => {
    try { resolve(JSON.parse(body || '{}')); } catch (error) { resolve(null); }
  });
});

const send = (res, code, obj) => {
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(JSON.stringify(obj));
};

const isAdmin = req => {
  const authorization = req.headers.authorization || '';
  return authorization.startsWith('Bearer ') && tokens.has(authorization.slice(7));
};

http.createServer(async (req, res) => {
  let u;
  try { u = decodeURIComponent((req.url || '/').split('?')[0]); } catch (error) {
    res.writeHead(400); res.end('Bad request'); return;
  }

  if (u.startsWith('/api/')) {
    if (u === '/api/public/reports' && req.method === 'GET') {
      const publicReports = reports.filter(report =>
        report.lat >= KADUWELA_AREA.south && report.lat <= KADUWELA_AREA.north &&
        report.lng >= KADUWELA_AREA.west && report.lng <= KADUWELA_AREA.east
      ).map(report => ({
        id: report.id,
        tp: report.tp,
        lat: report.lat,
        lng: report.lng,
        t: report.t,
        st: report.st
      }));
      return send(res, 200, publicReports);
    }

    if (u === '/api/report' && req.method === 'POST') {
      const b = await readBody(req);
      if (!b) return send(res, 400, { error: 'invalid JSON' });
      const lat = Number(b.lat), lng = Number(b.lng);
      const name = typeof b.nm === 'string' ? b.nm.trim() : '';
      const phone = typeof b.ph === 'string' ? b.ph.trim() : '';
      if (!name || !phone || !Number.isFinite(lat) || !Number.isFinite(lng)) {
        return send(res, 400, { error: 'invalid' });
      }
      if (lat < KADUWELA_AREA.south || lat > KADUWELA_AREA.north ||
          lng < KADUWELA_AREA.west || lng > KADUWELA_AREA.east) {
        return send(res, 400, { error: 'Reports are currently limited to the Kaduwela service area.' });
      }
      const r = {
        id: Date.now(),
        nm: name.slice(0, 100),
        ph: phone.slice(0, 30),
        tp: typeof b.tp === 'string' ? b.tp.slice(0, 80) : '',
        ds: typeof b.ds === 'string' ? b.ds.slice(0, 500) : '',
        lat, lng,
        t: new Date().toISOString(),
        st: 'new'
      };
      reports.unshift(r);
      save();
      return send(res, 201, { id: r.id });
    }

    if (u === '/api/login' && req.method === 'POST') {
      const b = await readBody(req);
      if (b && b.password === PASS) {
        const token = crypto.randomBytes(16).toString('hex');
        tokens.add(token);
        return send(res, 200, { token });
      }
      return send(res, 401, { error: 'bad password' });
    }

    if (!isAdmin(req)) return send(res, 401, { error: 'unauthorized' });
    if (u === '/api/reports' && req.method === 'GET') {
      return send(res, 200, reports.filter(report =>
        report.lat >= KADUWELA_AREA.south && report.lat <= KADUWELA_AREA.north &&
        report.lng >= KADUWELA_AREA.west && report.lng <= KADUWELA_AREA.east
      ));
    }
    if (u === '/api/reports' && req.method === 'DELETE') {
      reports = [];
      save();
      return send(res, 200, { ok: true });
    }
    const match = u.match(/^\/api\/reports\/(\d+)\/dispatch$/);
    if (match && req.method === 'POST') {
      const r = reports.find(item => item.id == match[1]);
      if (!r) return send(res, 404, { error: 'not found' });
      r.st = 'sent';
      save();
      return send(res, 200, { ok: true });
    }
    return send(res, 404, { error: 'not found' });
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Allow': 'GET, HEAD' });
    res.end('Method not allowed');
    return;
  }

  let relative = u === '/' ? '/index.html' : u === '/admin' ? '/admin.html' : u;
  const full = path.resolve(PUB, '.' + relative);
  if (full !== PUB && !full.startsWith(PUB + path.sep)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.readFile(full, (error, data) => {
    if (error) {
      res.writeHead(error.code === 'ENOENT' ? 404 : 500);
      res.end(error.code === 'ENOENT' ? 'Not found' : 'Unable to read requested file');
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(full).toLowerCase()] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff'
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  });
}).listen(PORT, () => {
  console.log(`User  : http://localhost:${PORT}/`);
  console.log(`Admin : http://localhost:${PORT}/admin`);
});
