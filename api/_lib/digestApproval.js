// Owner approval for the "Send digest now" button (Settings > Notifications).
//
// The first time someone presses it, the owner gets an email with a link to Accept or Reject them.
// Once accepted, the button works for that person every time. The automatic Saturday digest does
// not use this at all.
//
// Served through api/push/test.js (Vercel's free plan allows only 12 serverless functions):
//   GET/POST /api/push/test?digestapprove=<uid>.<secret>
//
// State is kept in digestApprovals/{uid}: only the server (Admin SDK) can read or write it.
// Approval emails go to ACCESS_REQUEST_TO, or aurafinsupport@gmail.com if that is not set.
// To take someone's access away, delete their document in the Firebase console.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { getFirestore } from 'firebase-admin/firestore';
import { initFirebaseAdmin } from './pushEnv.js';
import { runWeeklyDigest } from './digest.js';
import { sendMail } from './mail.js';

const COLLECTION = 'digestApprovals';
/** A new approval email for the same person goes out at most once in this time. */
const ASK_AGAIN_MS = 24 * 60 * 60_000;

const ownerEmail = () => String(process.env.ACCESS_REQUEST_TO ?? '').trim() || 'aurafinsupport@gmail.com';
const hashOf = (v) => createHash('sha256').update(v).digest('hex');
const escHtml = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * Says whether this signed-in person may send the digest now. If not, emails the owner a request.
 * Returns { allowed: true } or { allowed: false, message }.
 */
export async function checkDigestApproval(db, user, origin) {
  const email = String(user.email ?? '').toLowerCase();
  if (!email) return { allowed: false, message: 'This account has no email address.' };
  // The owner never has to approve themselves.
  if (user.emailVerified && email === ownerEmail().toLowerCase()) return { allowed: true };

  const ref = db.collection(COLLECTION).doc(user.uid);
  const data = (await ref.get()).data();
  const same = data?.email === email;
  if (same && data.status === 'approved') return { allowed: true };
  if (same && Date.now() - data.requestedAt < ASK_AGAIN_MS) {
    return {
      allowed: false,
      message: data.status === 'rejected' ? 'Your request was not approved.' : 'Your request is waiting for approval.',
    };
  }

  const secret = randomBytes(24).toString('base64url');
  await ref.set({ email, status: 'pending', hash: hashOf(secret), requestedAt: Date.now() });
  const link = `${origin}/api/push/test?digestapprove=${encodeURIComponent(`${user.uid}.${secret}`)}`;
  try {
    await sendMail({
      to: ownerEmail(),
      replyTo: email,
      subject: `Aurafin digest request: ${email}`,
      text: `${email} wants to use "Send digest now".\n\nAccept or reject:\n${link}`,
      html: `<div style="font-family:Arial,sans-serif;font-size:15px;color:#171717">
  <p><b>${escHtml(email)}</b> wants to use "Send digest now".</p>
  <p><a href="${escHtml(link)}" style="display:inline-block;background:#247a4d;color:#fff;text-decoration:none;padding:12px 22px;border-radius:6px">Review request</a></p>
</div>`,
    });
  } catch (err) {
    await ref.delete().catch(() => {});
    throw err;
  }
  return { allowed: false, message: 'Request sent. You can use this button once it is approved.' };
}

function page(res, status, title, body) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  return res.status(status).send(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head>
<body style="font-family:Arial,sans-serif;color:#171717;max-width:420px;margin:64px auto;padding:0 24px"><h1 style="font-size:22px">${title}</h1>${body}</body></html>`);
}

/**
 * The owner's Accept / Reject page. Opening the link only shows the buttons; nothing changes until one
 * is pressed, so mail scanners that open links cannot approve anyone.
 */
export async function digestApprovalPage(req, res) {
  try {
    initFirebaseAdmin();
    const db = getFirestore();
    const [uid, secret] = String(req.query.digestapprove ?? '').split('.');
    const ref = uid && secret && uid.length <= 128 && !uid.includes('/') ? db.collection(COLLECTION).doc(uid) : null;
    const data = ref ? (await ref.get()).data() : null;
    const a = Buffer.from(hashOf(secret ?? ''));
    const b = Buffer.from(String(data?.hash ?? ''));
    if (!data || a.length !== b.length || !timingSafeEqual(a, b)) {
      return page(res, 404, 'Link not valid', '<p>A newer request may have replaced it.</p>');
    }
    const who = `<b>${escHtml(data.email)}</b>`;

    if (req.method !== 'POST') {
      const btn = (value, label, style) =>
        `<button name="decision" value="${value}" style="font-size:15px;padding:12px 22px;border-radius:6px;margin-right:10px;cursor:pointer;${style}">${label}</button>`;
      return page(
        res,
        200,
        'Digest request',
        `<p>${who} wants to use "Send digest now".</p><p>Current status: ${escHtml(data.status)}</p><form method="post">${btn('approved', 'Accept', 'background:#247a4d;color:#fff;border:0')}${btn('rejected', 'Reject', 'background:#fff;border:1px solid #ccc')}</form>`
      );
    }

    const body = typeof req.body === 'string' ? Object.fromEntries(new URLSearchParams(req.body)) : req.body ?? {};
    const status = body.decision === 'approved' ? 'approved' : 'rejected';
    const first = status === 'approved' && data.status !== 'approved';
    await ref.set({ status, decidedAt: Date.now() }, { merge: true });
    if (status === 'rejected') return page(res, 200, 'Rejected', `<p>${who} cannot use the button.</p>`);

    // Send the digest they asked for straight away.
    let note = 'They can now use the button every time.';
    if (first) {
      const out = await runWeeklyDigest(db, { onlyUid: uid, test: true }).catch(() => null);
      note += out?.sent ? ' Their digest has been emailed to them.' : ' Their digest could not be sent now, so they can press the button again.';
    }
    return page(res, 200, 'Accepted', `<p>${who}: ${note}</p>`);
  } catch (err) {
    console.error('digest approval failed', String(err?.message ?? err).slice(0, 200));
    return page(res, 500, 'Something went wrong', '<p>Please open the link again.</p>');
  }
}
