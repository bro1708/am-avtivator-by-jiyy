const { env, redis, REDEEM_KEY, createToken, verifyToken, safeEqual, bearer, json } = require('./_lib');

const UNIT_MS = { minutes: 60000, hours: 3600000, days: 86400000 };
const sleep = ms => new Promise(r => setTimeout(r, ms));

module.exports = async (req, res) => {
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });

  const body = req.body || {};
  const action = body.action;

  try {
    /* ---- login: password dicek di server ---- */
    if (action === 'login') {
      const adminPass = env('ADMIN_PASSWORD');
      if (typeof body.password !== 'string' || !safeEqual(body.password, adminPass)) {
        await sleep(700); // perlambat brute force
        return json(res, 401, { error: 'Password admin salah.' });
      }
      return json(res, 200, { token: createToken() });
    }

    /* ---- semua aksi lain wajib token valid ---- */
    if (!verifyToken(bearer(req))) {
      return json(res, 401, { error: 'Sesi admin tidak valid, silakan login ulang.' });
    }

    if (action === 'list') {
      const flat = (await redis('HGETALL', REDEEM_KEY)) || [];
      const rows = [];
      for (let i = 0; i < flat.length; i += 2) {
        try {
          const v = JSON.parse(flat[i + 1]);
          rows.push({ code: flat[i], reward: v.reward, expires_at: v.expires_at });
        } catch { /* abaikan data rusak */ }
      }
      rows.sort((a, b) => new Date(b.expires_at) - new Date(a.expires_at));
      return json(res, 200, rows);
    }

    if (action === 'create') {
      const code = String(body.code || '').trim().toUpperCase();
      const reward = Math.floor(Number(body.reward));
      const duration = Math.floor(Number(body.duration));
      const mult = UNIT_MS[body.unit];
      if (!/^[A-Z0-9_-]{3,50}$/.test(code)) return json(res, 400, { error: 'Format code tidak valid.' });
      if (!(reward >= 1 && reward <= 1000)) return json(res, 400, { error: 'Reward harus 1-1000.' });
      if (!mult || !(duration >= 1)) return json(res, 400, { error: 'Durasi tidak valid.' });
      const ms = duration * mult;
      if (ms > 366 * 86400000) return json(res, 400, { error: 'Durasi maksimal 1 tahun.' });
      const expiresAt = new Date(Date.now() + ms).toISOString();
      const added = await redis('HSETNX', REDEEM_KEY, code, JSON.stringify({ reward, expires_at: expiresAt }));
      if (added !== 1) return json(res, 400, { error: 'Code sudah ada.' });
      return json(res, 200, { ok: true, expiresAt });
    }

    if (action === 'delete') {
      const code = String(body.code || '').trim().toUpperCase();
      if (!/^[A-Z0-9_-]{3,50}$/.test(code)) return json(res, 400, { error: 'Format code tidak valid.' });
      await redis('HDEL', REDEEM_KEY, code);
      return json(res, 200, { ok: true });
    }

    return json(res, 400, { error: 'action tidak valid' });
  } catch (e) {
    json(res, 500, { error: e.message });
  }
};
