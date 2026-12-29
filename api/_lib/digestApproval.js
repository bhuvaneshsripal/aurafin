// Owner approval for the "Send digest now" button (Settings > Notifications).
//
// Every press needs its own approval: the owner gets an email with a link to Accept or Reject, and
// one Accept sends one digest. This applies to everyone, the owner's own account included. The
// automatic Saturday digest (the on/off switch) does not use this at all.
//
// Served through api/push/test.js (Vercel's free plan allows only 12 serverless functions):
//   GET/POST /api/push/test?digestapprove=<uid>.<secret>
//
// State is kept in digestApprovals/{uid}: only the server (Admin SDK) can read or write it.
// Approval emails go to ACCESS_REQUEST_TO, or aurafinsupport@gmail.com if that is not set.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { getFirestore } from 'firebase-admin/firestore';
import { initFirebaseAdmin } from './pushEnv.js';
import { runWeeklyDigest } from './digest.js';
import { sendMail } from './mail.js';

const COLLECTION = 'digestApprovals';
/** While a request is unanswered (or was rejected), no new approval email goes out for this long. */
const ASK_AGAIN_MS = 24 * 60 * 60_000;

const ownerEmail = () => String(process.env.ACCESS_REQUEST_TO ?? '').trim() || 'aurafinsupport@gmail.com';
const hashOf = (v) => createHash('sha256').update(v).digest('hex');
const escHtml = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * Asks the owner to approve one "Send digest now" press. Never sends the digest itself.
 * Returns the message to show the person.
 */
export async function requestDigestApproval(db, user, origin) {
  const email = String(user.email ?? '').toLowerCase();
  if (!email) return 'This account has no email address.';

  const ref = db.collection(COLLECTION).doc(user.uid);
  const secret = randomBytes(24).toString('base64url');
  const blocked = await db.runTransaction(async (tx) => {
    const data = (await tx.get(ref)).data();
    const recent = data?.email === email && Date.now() - data.requestedAt < ASK_AGAIN_MS;
    if (recent && data.status === 'pending') return 'Your request is waiting for approval.';
    if (recent && data.status === 'rejected') return 'Your request was not approved.';
    tx.set(ref, { email, status: 'pending', hash: hashOf(secret), requestedAt: Date.now() });
    return null;
  });
  if (blocked) return blocked;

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
  return 'Request sent. Your digest will be emailed once it is approved.';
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

    const answered = () =>
      page(res, 200, 'Already answered', `<p>This request from ${who} has been answered. A new press of the button sends a new request.</p>`);
    if (data.status !== 'pending') return answered();

    if (req.method !== 'POST') {
      const btn = (value, label, style) =>
        `<button name="decision" value="${value}" style="font-size:15px;padding:12px 22px;border-radius:6px;margin-right:10px;cursor:pointer;${style}">${label}</button>`;
      return page(
        res,
        200,
        'Digest request',
        `<p>${who} wants to use "Send digest now". Accept sends one digest.</p><form method="post">${btn('approved', 'Accept', 'background:#247a4d;color:#fff;border:0')}${btn('rejected', 'Reject', 'background:#fff;border:1px solid #ccc')}</form>`
      );
    }

    const body = typeof req.body === 'string' ? Object.fromEntries(new URLSearchParams(req.body)) : req.body ?? {};
    const status = body.decision === 'approved' ? 'approved' : 'rejected';
    // Use up the request first, so pressing Accept twice can never send two emails.
    const claimed = await db.runTransaction(async (tx) => {
      const now = (await tx.get(ref)).data();
      if (now?.status !== 'pending' || now.hash !== data.hash) return false;
      tx.set(ref, { status, decidedAt: Date.now() }, { merge: true });
      return true;
    });
    if (!claimed) return answered();
    if (status === 'rejected') return page(res, 200, 'Rejected', `<p>The digest was not sent to ${who}.</p>`);

    const out = await runWeeklyDigest(db, { onlyUid: uid, test: true }).catch(() => null);
    if (out?.sent) return page(res, 200, 'Accepted', `<p>One digest has been emailed to ${who}.</p>`);
    // Nothing went out: reopen the request so this link can be tried again.
    await ref.set({ status: 'pending' }, { merge: true });
    return page(res, 200, 'Not sent', `<p>The digest could not be sent to ${who}. Open the link again to retry.</p>`);
  } catch (err) {
    console.error('digest approval failed', String(err?.message ?? err).slice(0, 200));
    return page(res, 500, 'Something went wrong', '<p>Please open the link again.</p>');
  }
}
