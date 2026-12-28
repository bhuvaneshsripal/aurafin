// "I don't have the password" form (Get Started / Try demo).
//
//   POST /api/push/test?access=1   { name, email, phone, reasons, purpose, website? }
//
// Served through api/push/test.js because Vercel's free plan allows only 12 serverless functions.
//
// Emails the details to the owner. Press Reply on that email to send the password: Reply-To is the
// person who filled in the form. Nothing is stored in the database.
//
// Needs SMTP_USER and SMTP_PASS on Vercel (see api/_lib/mail.js). Requests go to
// aurafinsupport@gmail.com unless ACCESS_REQUEST_TO is set to another address.
import { mailConfigured, sendMail } from './mail.js';

const clip = (v, n) => String(v ?? '').trim().slice(0, n);
const oneLine = (v, n) => clip(v, n).replace(/[\r\n\t]+/g, ' ');
const escHtml = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Light per-instance limit so the form cannot be used to flood the inbox.
const hits = new Map();
function limited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 3600_000);
  if (recent.length >= 5) return true;
  recent.push(now);
  hits.set(ip, recent);
  return false;
}

export async function accessRequest(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });

  let body;
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body ?? {};
  } catch {
    return res.status(400).json({ ok: false, error: 'Bad request' });
  }

  // Hidden field that people never see; only bots fill it in.
  if (body.website) return res.status(200).json({ ok: true });

  const name = oneLine(body.name, 80);
  const email = oneLine(body.email, 160);
  const phone = oneLine(body.phone, 20);
  const purpose = clip(body.purpose, 1000);

  if (!name) return res.status(400).json({ ok: false, error: 'Enter your name.' });
  // One plain address only, so Reply can never go to a list of people.
  if (!/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(email)) return res.status(400).json({ ok: false, error: 'Enter a valid email.' });
  if (!/^\+?[\d\s()-]{7,20}$/.test(phone) || phone.replace(/\D/g, '').length < 7) return res.status(400).json({ ok: false, error: 'Enter a valid phone number.' });
  if (!Array.isArray(body.reasons) || !body.reasons.length) return res.status(400).json({ ok: false, error: 'Pick why you need it.' });
  if (!mailConfigured()) return res.status(503).json({ ok: false, error: 'Requests cannot be sent right now.' });

  const ip = String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim() || 'unknown';
  if (limited(ip)) return res.status(429).json({ ok: false, error: 'Too many requests. Please try again later.' });

  const rows = [
    ['Name', name],
    ['Email', email],
    ['Phone', phone],
    ['Purpose', purpose],
    ['Sent', `${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`],
  ];

  try {
    await sendMail({
      to: String(process.env.ACCESS_REQUEST_TO ?? '').trim() || 'aurafinsupport@gmail.com',
      replyTo: email,
      subject: `Aurafin access request: ${name}`,
      text: `${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\nReply to this email to send them the access password.`,
      html: `<div style="font-family:Arial,sans-serif;font-size:15px;color:#171717">
  <h2 style="margin:0 0 16px">New access request</h2>
  <table cellpadding="6" style="border-collapse:collapse">${rows
    .map(([k, v]) => `<tr><td style="color:#737373;vertical-align:top">${k}</td><td style="white-space:pre-wrap">${escHtml(v)}</td></tr>`)
    .join('')}</table>
  <p style="margin-top:20px">Reply to this email to send them the access password.</p>
</div>`,
    });
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('access request mail failed', String(err?.message ?? err).slice(0, 200));
    return res.status(502).json({ ok: false, error: `Could not send your request. Please try again.${err?.code ? ` (${err.code})` : ''}` });
  }
}
