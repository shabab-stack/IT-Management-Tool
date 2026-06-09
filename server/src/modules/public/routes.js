import { Router } from 'express';
import { pool } from '../../config/db.js';
import QRCode from 'qrcode';

const router = Router();

// Public device profile — no auth required (scanned by anyone with the QR)
router.get('/asset/:id', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT a.*,
              e.full_name    AS employee_name,
              e.email        AS employee_email,
              e.department   AS employee_department,
              e.job_title    AS employee_job_title,
              aa.assigned_at
         FROM assets a
         LEFT JOIN employees e ON e.id = a.assigned_to
         LEFT JOIN LATERAL (
           SELECT assigned_at FROM asset_assignments
            WHERE asset_id = a.id AND unassigned_at IS NULL
            ORDER BY assigned_at DESC LIMIT 1
         ) aa ON true
        WHERE a.id = $1`,
      [req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ error: 'Device not found' });
    res.json(rows[0]);
  } catch (err) { next(err); }
});

// Return a QR code PNG for the device's public URL
router.get('/asset/:id/qr.png', async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT id FROM assets WHERE id=$1', [req.params.id]);
    if (!rows[0]) return res.status(404).end();
    const url = `${process.env.CLIENT_URL ?? 'http://localhost:5173'}/device/${req.params.id}`;
    const png = await QRCode.toBuffer(url, { type: 'png', width: 300, margin: 2 });
    res.set('Content-Type', 'image/png').set('Cache-Control', 'public, max-age=86400').send(png);
  } catch (err) { next(err); }
});

export default router;
