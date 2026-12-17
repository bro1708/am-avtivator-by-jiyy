const { json } = require('./_lib');

// Base URL API milik sendiri. Bisa di-override lewat ENV AM_BASE_URL.
const BASE = (process.env.AM_BASE_URL || 'https://restapijiyy.vercel.app').replace(/\/+$/, '');
// Path endpoint di REST API. Ganti di sini kalau path-nya beda.
const PATH = '/api/am';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

module.exports = async (req, res) => {
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed' });

  const key = process.env.AM_API_KEY;
  if (!key) return json(res, 500, { error: 'Server belum dikonfigurasi (AM_API_KEY).' });

  const { action, email, url } = req.query;
  if (action !== 'send' && action !== 'verif') return json(res, 400, { error: 'action tidak valid' });
  if (typeof email !== 'string' || email.length > 254 || !EMAIL_RE.test(email)) {
    return json(res, 400, { error: 'Email tidak valid' });
  }

  const qs = new URLSearchParams({ action, apikey: key, email });
  if (action === 'verif') {
    if (typeof url !== 'string' || url.length > 4000 || !/^https?:\/\//i.test(url)) {
      return json(res, 400, { error: 'Magic link tidak valid' });
    }
    qs.set('magicLink', url);
    qs.set('url', url);
  }

  try {
    const up = await fetch(`${BASE}${PATH}?${qs}`, { signal: AbortSignal.timeout(25000) });
    const text = await up.text();
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', up.headers.get('content-type') || 'application/json');
    res.status(up.status).send(text);
  } catch (e) {
    json(res, 502, { error: 'Gagal menghubungi API' });
  }
};
