const crypto = require('crypto');

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // sesi admin 12 jam

function env(name) {
  const v = process.env[name];
  if (!v) throw new Error(`ENV ${name} belum di-set di Vercel`);
  return v;
}

/* ---- Redis (Upstash REST) untuk menyimpan kode redeem ---- */
async function redis(...cmd) {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (!url || !token) throw new Error('Database belum terhubung (UPSTASH_REDIS_REST_URL / UPSTASH_REDIS_REST_TOKEN).');
  const r = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd),
    signal: AbortSignal.timeout(15000),
  });
  const data = await r.json().catch(() => null);
  if (!r.ok || !data || data.error) throw new Error((data && data.error) || `Redis HTTP ${r.status}`);
  return data.result;
}
const REDEEM_KEY = 'amprem:redeem'; // hash: field = CODE, value = JSON {reward, expires_at}

/* ---- Token admin (HMAC, stateless) ---- */
function secret() {
  return process.env.ADMIN_SECRET || env('ADMIN_PASSWORD');
}
function sign(payload) {
  return crypto.createHmac('sha256', secret()).update(payload).digest('base64url');
}
function createToken() {
  const exp = String(Date.now() + TOKEN_TTL_MS);
  return `${exp}.${sign(exp)}`;
}
function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}
function verifyToken(token) {
  if (!token || typeof token !== 'string') return false;
  const [exp, sig] = token.split('.');
  if (!exp || !sig || !/^\d+$/.test(exp)) return false;
  if (Number(exp) < Date.now()) return false;
  return safeEqual(sig, sign(exp));
}
function bearer(req) {
  const h = req.headers.authorization || '';
  return h.startsWith('Bearer ') ? h.slice(7) : '';
}

function json(res, status, body) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(status).json(body);
}

module.exports = { env, redis, REDEEM_KEY, createToken, verifyToken, safeEqual, bearer, json };
