import { openContactLink, openSupportMail } from '../config/support';
import { useEffect, useState } from 'react';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { db } from '../firebase/config';
import type { ReactNode } from 'react';
import {
  Check,
  ChevronDown,
  Download,
  FileText,
  Globe,
  Landmark,
  Layers,
  ShieldCheck,
  Target,
  Trash2,
  Database,
  Star,
} from 'lucide-react';
import EducationNote from './EducationNote';
import './landing.css';

/**
 * Marketing sections for the signed-out login page: hero with sign-in form and tilted demo video,
 * feature grid, product showcase, privacy promises, FAQ, closing call to action
 * and footer. All figures in the video and phone mockups are sample data.
 */

interface Props {
  onSignup: () => void;
  onDemo: () => void;
  demoLoading: boolean;
  demoError: string;
  /** Sign-in form shown on the left of the hero. */
  authForm: ReactNode;
}

/* ------------------------------------------------------------------ */
/* Phone frame used by the showcase                                    */
/* ------------------------------------------------------------------ */

function Line() {
  return (
    <svg className="fb-line" viewBox="0 0 220 80" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="fbLineFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2f8558" stopOpacity="0.25" />
          <stop offset="1" stopColor="#2f8558" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d="M0 70 L25 62 L50 58 L75 50 L100 44 L130 36 L160 28 L190 20 L220 12 L220 80 L0 80 Z" fill="url(#fbLineFill)" />
      <path d="M0 70 L25 62 L50 58 L75 50 L100 44 L130 36 L160 28 L190 20 L220 12" fill="none" stroke="#2f8558" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

function Phone({ children, large, fixed }: { children: ReactNode; large?: boolean; fixed?: boolean }) {
  return (
    <div className={`fb-phone${large ? ' is-large' : ''}${fixed ? ' is-fixed' : ''}`}>
      <div className="fb-phone-screen">{children}</div>
    </div>
  );
}

const SHOW_W = 340;
const SHOW_H = 480;

/** Scale for the showcase phones so heading + phones + captions fit one screen. */
function useShowScale() {
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const calc = () => {
      if (window.innerWidth <= 640) return setScale(1);
      const avail = window.innerHeight - 64 - 120 - 90 - 70; // header, heading, captions, padding
      setScale(Math.max(0.5, Math.min(1, avail / SHOW_H)));
    };
    calc();
    window.addEventListener('resize', calc);
    return () => window.removeEventListener('resize', calc);
  }, []);
  return scale;
}

function ScaledPhone({ scale, children }: { scale: number; children: ReactNode }) {
  return (
    <div style={{ width: SHOW_W * scale, height: SHOW_H * scale }}>
      <div style={{ width: SHOW_W, height: SHOW_H, transform: `scale(${scale})`, transformOrigin: 'top left' }}>
        <Phone large fixed>{children}</Phone>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Static content                                                      */
/* ------------------------------------------------------------------ */

const FEATURES = [
  { Icon: Layers, title: 'Every asset and loan', body: 'PPF, EPF, NPS, FD, mutual funds, stocks, gold and property, minus your loans, in one net worth.' },
  { Icon: FileText, title: 'Income and expenses', body: 'Track salary and spending by category, set budgets and see what you saved each month.' },
  { Icon: Download, title: 'Import from brokers', body: 'Bring in holdings from Zerodha, Groww, INDmoney, ICICI Direct, Tickertape and more.' },
  { Icon: Landmark, title: 'Loans and EMIs', body: 'Home, car and personal loans, with the outstanding balance worked out from each EMI.' },
  { Icon: Globe, title: 'Multiple currencies', body: 'US stocks in USD, savings in SGD, the total in INR or any base currency.' },
  { Icon: Target, title: 'Goals tied to real assets', body: 'Link the funds meant for retirement or a child’s education and track progress.' },
];

const PRIVACY = [
  { Icon: ShieldCheck, title: 'No Broker Access', body: 'We never connect to your brokerage or bank accounts. You control what gets entered.' },
  { Icon: Database, title: 'No Data Selling', body: 'We don’t sell your financial data or use it for ads. It’s used to run Aurafin for you.' },
  { Icon: Download, title: 'Full Data Export', body: 'Export your data (assets, liabilities, goals, transactions) anytime.' },
  { Icon: Trash2, title: 'Delete Any Time', body: 'Delete your account and all your financial data from Settings. No dark patterns.' },
];

/** TEMPORARY placeholder reviews. Replace with real feedback from your users, then set
 *  REVIEWS_ARE_PLACEHOLDER to false to hide the "sample" caption. */
type Review = { quote: string; name: string; handle?: string; rating?: number };
const SAMPLE_REVIEWS: Review[] = [
  { quote: 'I used to track everything in a spreadsheet. This feels like a real app.', name: 'Member name', handle: '@username' },
  { quote: 'All my investments in one clean place.', name: 'Member name', handle: '@username' },
  { quote: 'Easy to start, easy to navigate, even as a beginner.', name: 'Member name', handle: '@username' },
  { quote: 'Income, expenses and investments together. Exactly what I needed.', name: 'Member name', handle: '@username' },
  { quote: 'Well designed and simple to use. I can see all my assets at a glance.', name: 'Member name', handle: '@username' },
  { quote: 'Seeing my net worth grow every month keeps me saving more.', name: 'Member name', handle: '@username' },
];

const FAQ = [
  { q: 'Does Aurafin connect to my bank or broker accounts?', a: 'No. Aurafin is intentionally manual-first. You add assets yourself or import holdings files from Zerodha, Groww, INDmoney and other brokers, or any CSV. We never ask for your broker credentials and never connect to your bank. Your financial data stays in your control.' },
  { q: 'Is Aurafin really free?', a: 'Yes. You can create an account and start tracking your net worth with no credit card required.' },
  { q: 'What Indian assets does Aurafin support?', a: 'Aurafin understands Indian finances deeply. You can track EPF, VPF, PPF, NPS, Sukanya Samriddhi, NSC, KVP, SCSS, Sovereign Gold Bonds, equity, mutual funds, SIPs, fixed deposits, real estate, gold, silver, crypto and more. 50+ asset types covering everything on a typical Indian investor’s balance sheet.' },
  { q: 'Can NRIs use Aurafin with assets in multiple currencies?', a: 'Yes. Add assets in any of 15 currencies (INR, USD, EUR, SGD, GBP, AED and more) and see your consolidated net worth in INR, or whichever base currency you choose.' },
  { q: 'How is my data secured?', a: 'Your data is stored with Google Firebase and protected by your login, and you can add a PIN lock to the app. We never sell your data or use it for ads. You can export your data anytime and delete your account and all your financial data from Settings.' },
];

function Reveal({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`fb-reveal ${className}`}>{children}</div>;
}

/* ------------------------------------------------------------------ */
/* Main                                                                */
/* ------------------------------------------------------------------ */

export default function LoginLanding({ onSignup, onDemo, demoLoading, demoError, authForm }: Props) {
  const [openFaq, setOpenFaq] = useState<number[]>([]);
  // Newest 6 real reviews (older ones stay in the database); samples until any exist.
  const [liveReviews, setLiveReviews] = useState<Review[]>([]);
  useEffect(() => {
    let alive = true;
    getDocs(query(collection(db, 'reviews'), orderBy('createdAt', 'desc'), limit(6)))
      .then((snap) => {
        if (!alive) return;
        setLiveReviews(
          snap.docs.map((d) => {
            const v = d.data() as { name?: string; message?: string; rating?: number };
            return { quote: v.message ?? '', name: v.name || 'Member', rating: v.rating };
          }).filter((r) => r.quote)
        );
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  const reviews = liveReviews.length ? liveReviews : SAMPLE_REVIEWS;
  const showScale = useShowScale();

  // Fade sections in as they scroll into view.
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>('.fb-reveal'));
    if (typeof IntersectionObserver === 'undefined') {
      els.forEach((e) => e.classList.add('is-in'));
      return;
    }
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('is-in');
            io.unobserve(e.target);
          }
        }),
      { threshold: 0.12 }
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);

  return (
    <div className="fb">
      {/* Hero */}
      <section className="fb-hero">
        <div className="fb-hero-copy">
          <span className="fb-kicker">Personal finance, simplified</span>
          <h1 className="fb-serif">All your money, in one place.</h1>
          <p className="fb-lede">
            Every account, asset, expense and goal in one dashboard. No bank or broker logins, no ad trackers.
          </p>
          <div className="fb-auth" id="signin">{authForm}</div>
          <button type="button" className="btn-press fb-btn fb-btn-ghost fb-demo-btn" onClick={onDemo} disabled={demoLoading}>
            {demoLoading ? 'Starting demo…' : 'Try the live demo'}
          </button>
          {demoError && <p className="lf-msg" role="alert">{demoError}</p>}
        </div>

        {/* Silent looping preview that behaves like a GIF: no controls, so it cannot be paused or seeked. */}
        <div className="fb-hero-visual">
          <div className="fb-blob" aria-hidden="true" />
          <div className="fb-tilt">
            <video
              src="/demo/aurafin-demo.mp4"
              poster="/demo/aurafin-demo.jpg"
              autoPlay
              muted
              loop
              playsInline
              preload="auto"
              disablePictureInPicture
              tabIndex={-1}
              aria-label="Aurafin app preview with sample data"
            />
          </div>
          <ul className="fb-checks">
            <li><Check size={14} /> Multiple currencies</li>
            <li><Check size={14} /> 50+ asset types</li>
            <li><Check size={14} /> Imports from your brokers</li>
          </ul>
        </div>
      </section>

      {/* Features */}
      <section className="fb-section" id="features">
        <Reveal>
          <h2 className="fb-serif fb-h2">Everything you own, owe and spend, in one place.</h2>
          <p className="fb-sub">Bring in your holdings, log what comes in and goes out, and see it all add up to one net worth.</p>
        </Reveal>
        <Reveal>
          <div className="fb-grid">
            {FEATURES.map(({ Icon, title, body }) => (
              <article key={title} className="fb-cell">
                <div className="fb-cell-head">
                  <span className="fb-ico"><Icon size={18} /></span>
                  <h3>{title}</h3>
                </div>
                <p>{body}</p>
              </article>
            ))}
          </div>
        </Reveal>
      </section>

      {/* Showcase */}
      <section className="fb-show">
        <Reveal>
          <h2 className="fb-serif fb-h2 fb-center">Watch it grow. Know what it is made of.</h2>
        </Reveal>
        <Reveal className="fb-show-row">
          <figure>
            <ScaledPhone scale={showScale}>
              <div className="fb-ph-card">
                <small className="fb-caps">Your current net worth</small>
                <div className="fb-ph-big">₹71,27,500</div>
                <div className="fb-ph-split">
                  <span>Assets <b>₹1.14 Cr</b></span>
                  <span>Liabilities <b className="neg">₹42.84L</b></span>
                </div>
              </div>
              <div className="fb-ph-card">
                <b className="fb-ph-title">Net Worth History</b>
                <small>Values in ₹ INR · sample</small>
                <div className="fb-chart-wrap">
                  <div className="fb-yaxis"><span>₹62.72L</span><span>₹59.33L</span><span>₹55.95L</span><span>₹52.57L</span></div>
                  <Line />
                </div>
                <div className="fb-xaxis"><span>Mar 26</span><span>May 26</span><span>Jul 26</span><span>Sept 26</span><span>Nov 26</span></div>
              </div>
              <div className="fb-ph-card">
                <small className="fb-caps">Growth</small>
                <div className="fb-ph-big pos">₹12.3L</div>
                <small>+24.7% total</small>
              </div>
            </ScaledPhone>
            <figcaption><b>Net worth over time</b><span>Every month you save a snapshot, the line moves.</span></figcaption>
          </figure>
          <figure>
            <ScaledPhone scale={showScale}>
              <div className="fb-ph-card">
                <b className="fb-ph-title">Biggest holdings</b>
                <small>Your top 5 are 84% of your investments · sample</small>
                {[
                  ['2BHK, Whitefield', '₹65L', 59],
                  ['Nifty 50 Index Fund', '₹8.62L', 8],
                  ['EPF / VPF', '₹7.81L', 7],
                  ['Flexi Cap Fund', '₹6.34L', 6],
                  ['PPF', '₹5.23L', 5],
                ].map(([n, v, p]) => (
                  <div className="fb-hold" key={n as string}>
                    <div><span>{n}</span><b>{v}</b></div>
                    <div className="fb-bar"><i style={{ width: `${p}%` }} /></div>
                    <small>{p}%</small>
                  </div>
                ))}
              </div>
              <div className="fb-ph-card">
                <b className="fb-ph-title">Best performers</b>
                <div className="fb-perf"><span>Nifty 50 Index Fund</span><b>+₹2.52L (+41.3%)</b></div>
                <div className="fb-perf"><span>Nasdaq 100 Fund</span><b>+₹1.1L (+35.5%)</b></div>
              </div>
            </ScaledPhone>
            <figcaption><b>Your biggest holdings</b><span>Your flat, index fund, EPF and PPF, ranked by value.</span></figcaption>
          </figure>
        </Reveal>
      </section>

      {/* Reviews */}
      <section className="fb-section" id="reviews">
        <Reveal>
          <h2 className="fb-serif fb-h2">What our members say</h2>
          {!liveReviews.length && <p className="fb-sample-note">Sample reviews, shown until real ones are added.</p>}
        </Reveal>
        <Reveal>
          <div className="fb-reviews">
            {reviews.map((r, i) => (
              <figure key={i} className="fb-review">
                <span className="fb-quote-mark" aria-hidden="true">“</span>
                <blockquote>{r.quote}</blockquote>
                <figcaption>
                  <span className="fb-avatar">{r.name.charAt(0)}</span>
                  <span>
                    <b>{r.name}</b>
                    {r.rating ? (
                      <small className="fb-stars" aria-label={`${r.rating} out of 5 stars`}>
                        {[1, 2, 3, 4, 5].map((n) => (
                          <Star key={n} size={14} className={n <= r.rating! ? 'on' : ''} />
                        ))}
                      </small>
                    ) : (
                      <small>{r.handle}</small>
                    )}
                  </span>
                </figcaption>
              </figure>
            ))}
          </div>
        </Reveal>
      </section>

      {/* Privacy */}
      <section className="fb-dark" id="privacy">
        <Reveal className="fb-dark-in">
          <div>
            <h2 className="fb-serif fb-h2">Your finances, without handing over your logins.</h2>
            <p className="fb-dark-sub">
              What we do and don’t do with your data, in plain terms. The full version is in our{' '}
              <a href="/privacy" target="_blank" rel="noopener noreferrer">privacy policy</a>.
            </p>
          </div>
          <div className="fb-priv">
            {PRIVACY.map(({ Icon, title, body }) => (
              <div key={title} className="fb-priv-item">
                <div className="fb-cell-head"><span className="fb-ico"><Icon size={18} /></span><h3>{title}</h3></div>
                <p>{body}</p>
              </div>
            ))}
          </div>
        </Reveal>
      </section>

      {/* FAQ */}
      <section className="fb-section fb-faq" id="faq">
        <Reveal className="fb-faq-in">
          <h2 className="fb-serif fb-h2">Questions people ask first</h2>
          <div className="fb-faq-list">
            {FAQ.map((f, i) => (
              <div key={f.q} className={`fb-q${openFaq.includes(i) ? ' is-open' : ''}`}>
                <button type="button" aria-expanded={openFaq.includes(i)} onClick={() => setOpenFaq((c) => (c.includes(i) ? c.filter((x) => x !== i) : [...c, i]))}>
                  <span>{f.q}</span>
                  <ChevronDown size={18} />
                </button>
                {openFaq.includes(i) && <p>{f.a}</p>}
              </div>
            ))}
          </div>
        </Reveal>
      </section>

      {/* Closing CTA */}
      <section className="fb-final">
        <Reveal className="fb-final-in">
          <div>
            <h2 className="fb-serif">Start tracking your net worth today.</h2>
            <p>Add your assets, loans and goals in minutes. No credit card, no bank logins.</p>
          </div>
          <div className="fb-final-btns">
            <button type="button" className="btn-press fb-btn fb-btn-light" onClick={onSignup}>Get Started</button>
            <button type="button" className="btn-press fb-btn fb-btn-outline-light" onClick={onDemo} disabled={demoLoading}>
              {demoLoading ? 'Starting demo…' : 'Try the live demo'}
            </button>
          </div>
        </Reveal>
      </section>

      {/* Footer */}
      <footer className="fb-footer">
        <div className="fb-footer-in">
          <div>
            <span className="fb-serif fb-foot-brand">Aurafin<span>.</span></span>
            <p>All your money, in one place.</p>
          </div>
          <div>
            <h4>Product</h4>
            <button type="button" onClick={onDemo}>Live demo</button>
            <a href="#features">Features</a>
            <a href="#faq">FAQ</a>
            <a href="/calculators">Calculators</a>
          </div>
          <div>
            <h4>Legal</h4>
            <a href="/privacy" target="_blank" rel="noopener noreferrer">Privacy Policy</a>
            <a href="/terms" target="_blank" rel="noopener noreferrer">Terms of Service</a>
            <button type="button" onClick={openContactLink}>Contact us</button>
            <button type="button" onClick={() => openSupportMail('Aurafin support')}>Support</button>
          </div>
        </div>
        <EducationNote className="mt-8" />
        <div className="fb-footer-base">© 2026 Aurafin · Made in India</div>
      </footer>
    </div>
  );
}
