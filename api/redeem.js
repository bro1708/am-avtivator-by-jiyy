const { redis, REDEEM_KEY, json } = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return json(res, 405, { error: 'Method not allowed' });

  const code = String((req.body && req.body.code) || '').trim().toUpperCase();
  if (!/^[A-Z0-9_-]{3,50}$/.test(code)) {
    return json(res, 400, { error: 'Kode redeem tidak valid.' });
  }

  try {
    const raw = await redis('HGET', REDEEM_KEY, code);
    if (!raw) return json(res, 200, { success: false, message: 'Kode redeem tidak valid atau sudah digunakan.' });

    let row;
    try { row = JSON.parse(raw); } catch { row = null; }
    if (!row) return json(res, 200, { success: false, message: 'Kode redeem tidak valid.' });

    // Hapus dulu: hanya satu request yang akan mendapat hasil 1, jadi kode benar-benar 1x pakai.
    const deleted = await redis('HDEL', REDEEM_KEY, code);
    if (deleted !== 1) return json(res, 200, { success: false, message: 'Kode redeem sudah digunakan.' });

    if (new Date(row.expires_at) <= new Date()) {
      return json(res, 200, { success: false, message: 'Kode redeem sudah expired.' });
    }
    return json(res, 200, { success: true, reward: Number(row.reward) });
  } catch (e) {
    json(res, 500, { error: e.message });
  }
};
