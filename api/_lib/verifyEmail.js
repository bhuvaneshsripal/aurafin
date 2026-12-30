// Aurafin's own styled "verify your email" message, sent in place of Firebase's plain one.
//   POST /api/push/test?verify=send     Authorization: Bearer <Firebase ID token>
// The link inside is still Firebase's own verification link, so nothing changes when it is opened.
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { initFirebaseAdmin } from './pushEnv.js';
import { mailConfigured, sendMail } from './mail.js';

const RESEND_MS = 60_000;
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function verificationEmail(link, email, origin) {
  const subject = 'Verify your email for Aurafin';
  const text = `Welcome to Aurafin!\n\nConfirm ${email} to start tracking your net worth:\n${link}\n\nIf you didn't create an Aurafin account, you can ignore this email.\n\nAurafin - Know your true wealth at a glance\nQuestions? aurafinsupport@gmail.com`;
  const font = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif";
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f3ee">
<div style="display:none;max-height:0;overflow:hidden">One tap to confirm your email and open your dashboard.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f3ee"><tr><td align="center" style="padding:28px 14px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;background:#ffffff;border-radius:20px;overflow:hidden;font-family:${font}">
    <tr><td align="center" bgcolor="#247a4d" style="background:#247a4d;padding:30px 24px 26px">
      <img src="${esc(origin)}/favicon-192.png" width="60" height="60" alt="" style="display:block;border:0;border-radius:16px">
      <div style="margin-top:12px;font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:700;color:#ffffff">Aurafin.</div>
    </td></tr>
    <tr><td align="center" style="padding:32px 28px 8px">
      <h1 style="margin:0 0 12px;font-size:23px;line-height:1.3;color:#171717">Verify your email</h1>
      <p style="margin:0 0 6px;font-size:15px;line-height:1.6;color:#525252">You're one tap away. Confirm this address:</p>
      <p style="margin:0 0 26px;font-size:15px;font-weight:600;color:#171717;word-break:break-all">${esc(email)}</p>
      <a href="${esc(link)}" style="display:block;background:#247a4d;color:#ffffff;text-decoration:none;font-size:16px;font-weight:700;padding:15px 20px;border-radius:12px">Verify email</a>
      <p style="margin:18px 0 0;font-size:13px;line-height:1.6;color:#737373">Button not working? <a href="${esc(link)}" style="color:#247a4d;font-weight:600">Open the verification link</a></p>
    </td></tr>
    <tr><td style="padding:24px 28px 28px">
      <div style="border-top:1px solid #ececec;padding-top:18px;text-align:center;font-size:12px;line-height:1.7;color:#999999">
        Didn't create an Aurafin account? You can ignore this email.<br>
        Know your true wealth at a glance<br>
        <a href="mailto:aurafinsupport@gmail.com" style="color:#999999">aurafinsupport@gmail.com</a>
      </div>
    </td></tr>
  </table>
</td></tr></table></body></html>`;
  return { subject, text, html };
}

export async function verifyEmailSend(req, res, origin) {
  try {
    if (!process.env.FIREBASE_SERVICE_ACCOUNT || !mailConfigured()) return res.status(200).json({ ok: false, error: 'Email is not set up on the server.' });
    initFirebaseAdmin();
    const idToken = String(req.headers.authorization ?? '').replace(/^Bearer /, '');
    if (!idToken) return res.status(401).json({ ok: false, error: 'Log in first.' });
    const { uid } = await getAuth().verifyIdToken(idToken);
    const user = await getAuth().getUser(uid);
    if (!user.email) return res.status(200).json({ ok: false, error: 'This account has no email address.' });
    if (user.emailVerified) return res.status(200).json({ ok: true });
    const ref = getFirestore().collection('verifyMails').doc(uid);
    const sentAt = (await ref.get()).data()?.sentAt;
    if (sentAt && Date.now() - sentAt < RESEND_MS) return res.status(200).json({ ok: true });
    const link = await getAuth().generateEmailVerificationLink(user.email);
    await sendMail({ to: user.email, ...verificationEmail(link, user.email, origin) });
    await ref.set({ sentAt: Date.now() });
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('verify mail failed', String(err?.message ?? err).slice(0, 200));
    return res.status(500).json({ ok: false, error: 'Could not send the email.' });
  }
}
