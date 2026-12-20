import { Suspense, lazy, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Unplug,
  BarChart3,
  CalendarCheck,
  CalendarDays,
  Check,
  Mic,
  Sparkles,
  Contact,
  KeyRound,
  Link2,
  Nfc,
  Palette,
  Pause,
  Play,
  PlugZap,
  QrCode,
  ScanLine,
  Send,
  Smartphone,
  UserCheck,
  Users,
  Zap,
} from 'lucide-react';
import { BRAND } from '../../shared/brand';
import { FREE_FEATURES, PRO_FEATURES, PRO_PRICE, TRIAL_DAYS } from '../../shared/plans';
import type { PublicCard } from '../../shared/types';
import AtomMark from '../components/AtomMark';
import CardView from '../components/CardView';
import { api, errorMessage } from '../lib/api';

const FONTS_HREF = 'https://fonts.googleapis.com/css2?family=Space+Mono:wght@400;700&family=Outfit:wght@300..700&display=swap';

const SAMPLE_CARD: PublicCard = {
  slug: 'sample',
  name: 'Avery Lane',
  title: 'Sales Director',
  company: 'Lane & Co. Realty',
  bio: 'I help families find the right home. Save my details and let’s talk.',
  phone: '+1 (555) 010-4477',
  email: 'avery@laneco.example',
  website: 'https://laneco.example/',
  booking_url: 'https://laneco.example/book',
  address: '',
  photo_url: '',
  socials: [
    { type: 'linkedin', url: 'https://www.linkedin.com/' },
    { type: 'link', url: 'https://laneco.example/listings', label: 'Open Houses' },
  ],
  theme_color: '#45c4c2',
  theme_mode: 'light',
  banner_color: '',
  cover_url: '/brand/skyline-banner.webp',
  card_style: 'classic',
  holo_color: '',
  holo_photo_url: '',
  pitch_text: '',
  pitch_audio_url: '',
  pitch_seconds: 0,
};

const HologramCard = lazy(() => import('../components/HologramCard'));

/** The hologram sample: an AI-generated portrait of nobody real, cut out like a member's photo would be. */
const SAMPLE_HOLO: PublicCard = {
  ...SAMPLE_CARD,
  card_style: 'hologram',
  holo_photo_url: '/brand/sample-portrait.webp',
  // A moment of silence, only so the sample shows its "Hear my pitch" button (the preview can't be tapped).
  pitch_audio_url: '/brand/sample-silence.wav',
  pitch_text: 'Hi, I’m Avery. I help families find the right home.',
  pitch_seconds: 30,
};

const TEAM_SIZES = ['Just me', '2–5', '6–20', '21–100', '100+'];

export default function Home() {
  useEffect(() => {
    document.title = `${BRAND.name} · Digital business cards from ${BRAND.company}`;
    if (!document.querySelector(`link[href="${FONTS_HREF}"]`)) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = FONTS_HREF;
      document.head.appendChild(link);
    }
    document.body.style.backgroundColor = '#f6f5ee';
    return () => {
      document.body.style.backgroundColor = '';
    };
  }, []);

  return (
    <div className="nv min-h-screen antialiased">
      <a
        href="#main"
        className="nv-btn nv-btn-primary fixed top-3 left-3 z-50 -translate-y-[200%] px-4 py-3 text-xs focus:translate-y-0"
      >
        Skip to content
      </a>
      <Nav />
      <main id="main">
        <Hero />
        <HowItWorks />
        <Hologram />
        <Booking />
        <Sharing />
        <Leads />
        <Crm />
        <Wearables />
        <Teams />
        <Pricing />
        <Faq />
        <GetStarted />
      </main>
      <Footer />
    </div>
  );
}

/* ------------------------------------------------------------------ brand atoms */

function Wordmark({ className }: { className?: string }) {
  return (
    <span className={`font-display font-bold tracking-[0.1em] uppercase ${className ?? ''}`}>
      Neato<span className="text-[var(--nv-orange)]">_</span>Bizcard
    </span>
  );
}

/** Product name in running text: the underscore stays burnt orange. */
function ProductName({ plain }: { plain?: boolean }) {
  return (
    <span className={`whitespace-nowrap ${plain ? '' : 'font-semibold'}`}>
      Neato<span className="text-[var(--nv-orange)]">_</span>Bizcard
    </span>
  );
}

function Eyebrow({ children, light }: { children: ReactNode; light?: boolean }) {
  return (
    <p
      className={`font-display text-xs font-bold tracking-[0.3em] uppercase ${light ? 'text-[var(--nv-cream)]' : 'text-[var(--nv-teal-ink)]'}`}
    >
      <span aria-hidden="true">★ </span>
      {children}
      <span aria-hidden="true"> ★</span>
    </p>
  );
}

function SectionHead({ eyebrow, title, lede, center }: { eyebrow: string; title: string; lede?: ReactNode; center?: boolean }) {
  return (
    <div className={center ? 'mx-auto max-w-2xl text-center' : 'max-w-2xl'}>
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="font-display mt-3 text-3xl leading-tight font-bold tracking-[0.02em] text-balance uppercase sm:text-4xl">{title}</h2>
      {lede && <p className="mt-4 text-lg leading-relaxed text-[var(--nv-retro)]">{lede}</p>}
    </div>
  );
}

function Plate({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={`nv-card nv-card-hover p-6 ${className ?? ''}`}>{children}</div>;
}

function IconChip({ children }: { children: ReactNode }) {
  return (
    <span className="flex size-11 shrink-0 items-center justify-center rounded-[10px] border-2 border-[var(--nv-teal)] bg-[#e4f5f3] text-[var(--nv-teal-ink)]">
      {children}
    </span>
  );
}

/* ------------------------------------------------------------------ sections */

function Nav() {
  const links = [
    ['#how', 'How it works'],
    ['#hologram', 'Hologram'],
    ['#booking', 'Booking'],
    ['#crm', 'CRM', 'wide'],
    ['#wearables', 'Wearables', 'wide'],
    ['#teams', 'Teams', 'wide'],
    ['#pricing', 'Pricing'],
    ['#faq', 'FAQ'],
  ];
  return (
    <header className="sticky top-0 z-40 border-b-2 border-[var(--nv-border)] bg-[rgba(246,245,238,0.85)] backdrop-blur-[12px]">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:gap-6 sm:px-6">
        <a href="#top" className="group flex items-center gap-2.5" aria-label={`${BRAND.name} home`}>
          <AtomMark className="size-8 transition-transform duration-500 group-hover:rotate-180 motion-reduce:transition-none" />
          <Wordmark className="hidden text-sm min-[360px]:inline sm:text-base" />
        </a>
        <nav
          aria-label="Main"
          className="font-display ml-2 hidden items-center gap-5 text-xs leading-none font-bold tracking-[0.12em] whitespace-nowrap uppercase lg:flex"
        >
          {/* On narrower laptops the three "wide" links drop out so nothing wraps. */}
          {links.map(([href, label, wide]) => (
            <a key={href} href={href} className={`${wide ? 'hidden xl:inline' : ''} py-2 text-[var(--nv-retro)] hover:text-[var(--nv-brown)]`}>
              {label}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <Link to="/app" className="nv-btn hidden px-3 py-2 text-xs whitespace-nowrap text-[var(--nv-brown)] hover:underline sm:inline-flex">
            Sign in
          </Link>
          <Link to="/signup" className="nv-btn nv-btn-ghost px-3 py-2 text-xs whitespace-nowrap sm:px-4">
            Start free
          </Link>
        </div>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section id="top" className="relative overflow-hidden">
      {/* Tomorrowland skyline, washed to cream so text stays readable, with a scanline. */}
      <div aria-hidden="true" className="absolute inset-0">
        <img src="/brand/skyline.webp" alt="" className="size-full object-cover object-[50%_35%] opacity-60" fetchPriority="high" />
        <div className="absolute inset-0 bg-gradient-to-r from-[var(--nv-cream)] via-[rgba(246,245,238,0.86)] to-[rgba(246,245,238,0.35)]" />
        <div className="absolute inset-0 bg-gradient-to-t from-[var(--nv-cream)] via-transparent to-transparent" />
        <div className="nv-scan absolute inset-0" />
      </div>
      <div className="relative mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] items-center gap-10 px-4 pt-14 pb-16 sm:px-6 lg:grid-cols-[1.15fr_1fr] lg:pt-20 lg:pb-24">
        <div>
          <p className="font-display inline-flex max-w-full flex-wrap items-center gap-2 rounded-full border-2 border-[var(--nv-border)] bg-[var(--nv-cream)] px-3 py-1 text-xs font-bold tracking-[0.12em] sm:tracking-[0.2em] text-[var(--nv-orange-ink)] uppercase">
            <span className="size-2.5 rounded-full bg-[var(--nv-orange)]" aria-hidden="true" />
            New
            <span className="text-[var(--nv-retro)]" aria-hidden="true">
              ·
            </span>
            <a href="#hologram" className="text-[var(--nv-retro)] underline-offset-4 hover:underline">
              Hologram cards that talk
            </a>
          </p>
          <h1 className="font-display mt-6 text-[2.6rem] leading-[1.05] font-bold tracking-[0.01em] uppercase sm:text-6xl">
            One scan.
            <br />
            You’re in their phone.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-pretty text-[var(--nv-retro)] sm:text-xl">
            <ProductName /> is a business card that lives on your phone. Hold up your QR code. They scan it and tap Save to Contacts. They send
            their details back, and the lead lands in your list and your CRM.
          </p>
          <div className="mt-8 flex flex-wrap gap-4">
            <Link to="/signup" className="nv-btn nv-btn-primary inline-flex items-center gap-2 px-6 py-4 text-sm">
              Create your free card <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <a href={BRAND.demoUrl} target="_blank" rel="noopener" className="nv-btn nv-btn-ghost inline-flex items-center px-6 py-4 text-sm">
              Book a demo<span className="sr-only"> (opens in a new tab)</span>
            </a>
          </div>
          <ul className="mt-8 grid gap-x-6 gap-y-2 text-[15px] sm:grid-cols-2">
            {['Works on iPhone and Android', 'Nothing for them to install', 'Book meetings from your card', 'Connects to your CRM'].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <Check className="size-4 shrink-0 text-[var(--nv-teal-ink)]" aria-hidden="true" strokeWidth={3} /> {t}
              </li>
            ))}
          </ul>
        </div>
        <Showroom />
      </div>
    </section>
  );
}

/** The product on a chrome turntable: a phone showing a sample card. */
function Showroom() {
  return (
    <figure className="relative mx-auto w-full max-w-[340px]">
      <div aria-hidden="true" className="nv-starburst absolute -top-16 -right-10 size-72" />
      <div className="relative z-10 mx-auto w-[280px] rounded-[2.6rem] border-[9px] border-[var(--nv-bezel)] bg-[var(--nv-bezel)] shadow-[8px_8px_0_rgba(128,76,55,0.2)]">
        <div aria-hidden="true" className="absolute top-2 left-1/2 z-10 h-4 w-20 -translate-x-1/2 rounded-full bg-[var(--nv-bezel)]" />
        <div className="h-[540px] overflow-hidden rounded-[2rem] bg-slate-100" inert>
          <CardView card={SAMPLE_CARD} preview />
        </div>
      </div>
      {/* Turntable */}
      <div aria-hidden="true" className="relative mx-auto -mt-7 h-14 w-[330px] max-w-full">
        <div className="absolute inset-x-0 top-2 h-12 rounded-[50%] bg-[var(--nv-retro)] opacity-25" />
        <div className="absolute inset-x-0 top-0 h-12 rounded-[50%] border-2 border-[var(--nv-border)] bg-[var(--nv-plate)]" />
        <div className="absolute inset-x-6 top-2.5 h-7 rounded-[50%] border-[3px] border-[var(--nv-teal)]" />
      </div>
      <figcaption className="font-display mt-3 text-center text-xs font-bold tracking-[0.18em] text-balance text-[var(--nv-retro)] uppercase">
        Sample card<span className="sr-only">:</span>
        <span className="block">Your colours, your links</span>
      </figcaption>
    </figure>
  );
}

function HowItWorks() {
  const steps = [
    { icon: Contact, title: 'Make your card', text: 'Add your photo, phone, email, links and colours.' },
    { icon: QrCode, title: 'Show your code', text: 'Hold up your QR code, or text your link. They don’t need an app.' },
    { icon: Send, title: 'Get their details', text: 'They tap Save to Contacts, then Share Your Info. Their details land in your leads.' },
  ];
  return (
    <section id="how" className="nv-plate py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHead eyebrow="How it works" title="Three steps. No paper." center />
        <ol className="relative mt-12 grid gap-6 md:grid-cols-3 md:before:pointer-events-none md:before:absolute md:before:top-[2.875rem] md:before:right-[16%] md:before:left-[16%] md:before:border-t-[3px] md:before:border-dashed md:before:border-[var(--nv-teal)] md:before:content-['']">
          {steps.map((s, i) => (
            <li key={s.title} className="relative">
              <Plate className="h-full">
                <div className="flex items-center justify-between">
                  <IconChip>
                    <s.icon className="size-5" aria-hidden="true" />
                  </IconChip>
                  <span className="font-display text-3xl font-bold text-[var(--nv-border)]" aria-hidden="true">
                    0{i + 1}
                  </span>
                </div>
                <h3 className="font-display mt-5 text-lg font-bold tracking-[0.04em] uppercase">
                  <span className="sr-only">Step {i + 1}: </span>
                  {s.title}
                </h3>
                <p className="mt-2 leading-relaxed text-[var(--nv-retro)]">{s.text}</p>
              </Plate>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/** A phone frame. Its screen is drawn at `scale` so a full-size card fits. */
function Phone({ children, label, scale = 0.75 }: { children: ReactNode; label: string; scale?: number }) {
  return (
    <figure className="relative mx-auto w-full max-w-[340px]">
      <div aria-hidden="true" className="nv-starburst absolute -top-14 -left-10 size-64" />
      <div className="relative z-10 mx-auto w-[280px] rounded-[2.6rem] border-[9px] border-[var(--nv-bezel)] bg-[var(--nv-bezel)] shadow-[8px_8px_0_rgba(128,76,55,0.2)]">
        <div aria-hidden="true" className="absolute top-2 left-1/2 z-20 h-4 w-20 -translate-x-1/2 rounded-full bg-[var(--nv-bezel)]" />
        <div className="relative h-[540px] overflow-hidden rounded-[2rem] bg-[#05070a]" inert>
          <div className="absolute top-0 left-0 origin-top-left" style={{ width: `${100 / scale}%`, height: `${100 / scale}%`, transform: `scale(${scale})` }}>
            {children}
          </div>
        </div>
      </div>
      <figcaption className="font-display mt-5 text-center text-xs font-bold tracking-[0.18em] text-balance text-[var(--nv-retro)] uppercase">
        {label}
      </figcaption>
    </figure>
  );
}

function Hologram() {
  const points = [
    { icon: Sparkles, text: 'Your photo, cut out automatically and lit up in your colours. It rises off the screen when your card opens.' },
    { icon: Mic, text: 'Record a 30-second pitch with the built-in teleprompter. AI helps you tighten the words first.' },
    { icon: Contact, text: 'Captions play along, so it works with the sound off. The Save contact button lights up when your pitch asks them to save your details.' },
    { icon: BarChart3, text: 'See how many people played your pitch, and how many listened to the end.' },
  ];
  return (
    <section id="hologram" className="nv-paper py-20">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-[1fr_1.1fr]">
        <div className="lg:order-2">
          <SectionHead
            eyebrow="Hologram card"
            title="Leave them talking about you."
            lede={
              <>
                Switch your card to a glowing hologram of you that gives your elevator pitch. It’s the card people show their friends.
              </>
            }
          />
          <ul className="mt-8 space-y-4">
            {points.map((p) => (
              <li key={p.text} className="flex gap-4">
                <IconChip>
                  <p.icon className="size-5" aria-hidden="true" />
                </IconChip>
                <span className="pt-1 text-lg leading-snug">{p.text}</span>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-[15px] text-[var(--nv-retro)]">Prefer the classic look? Keep it. You can switch any time.</p>
        </div>
        <div className="lg:order-1">
          <Phone label="Sample hologram card">
            <Suspense fallback={<div className="h-[720px] bg-[#05070a]" />}>
              <HologramCard card={SAMPLE_HOLO} preview />
            </Suspense>
          </Phone>
        </div>
      </div>
    </section>
  );
}

function Booking() {
  const points = [
    { icon: CalendarDays, text: 'A Book a meeting button opens your calendar right on your card. Nobody leaves the page.' },
    { icon: CalendarCheck, text: 'Works with Google Calendar and Outlook. It only offers times you’re free and sends you both the invite.' },
    { icon: Check, text: 'Use Cal.com, Calendly, Google appointment schedules or Neato Ventures calendars. No booking page yet? We walk you through a free one in about 2 minutes.' },
    { icon: BarChart3, text: 'See how many people opened your calendar.' },
  ];
  return (
    <section id="booking" className="nv-plate py-20">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <SectionHead eyebrow="Booking" title="Book the meeting before they walk away." />
          <ul className="mt-8 space-y-4">
            {points.map((p) => (
              <li key={p.text} className="flex gap-4">
                <IconChip>
                  <p.icon className="size-5" aria-hidden="true" />
                </IconChip>
                <span className="pt-1 text-lg leading-snug">{p.text}</span>
              </li>
            ))}
          </ul>
        </div>
        <Phone label="Booking, right on the card" scale={1}>
          <BookingMock />
        </Phone>
      </div>
    </section>
  );
}

/** An illustration of the booking sheet over a card (not any real calendar service's screen). */
function BookingMock() {
  const days = [
    ['Mon', '14'],
    ['Tue', '15'],
    ['Wed', '16'],
    ['Thu', '17'],
    ['Fri', '18'],
  ];
  const times = ['9:00 am', '10:30 am', '1:00 pm', '3:30 pm'];
  return (
    <div className="relative h-full bg-slate-100 font-sans">
      <div className="h-28 bg-[linear-gradient(135deg,#45c4c2,#2a7f7d)]" />
      <div className="px-5">
        <div className="-mt-10 size-20 rounded-full border-4 border-white bg-[#cfe9e7]" />
        <p className="mt-2 text-lg font-bold text-slate-900">Avery Lane</p>
        <p className="text-sm text-slate-500">Sales Director · Lane &amp; Co. Realty</p>
      </div>
      <div className="absolute inset-0 bg-black/45" />
      <div className="absolute inset-x-0 bottom-0 h-[74%] rounded-t-3xl bg-white text-slate-900 shadow-2xl">
        <div className="flex items-center border-b border-slate-200 px-5 py-3">
          <p className="flex-1 text-sm font-semibold">Book a meeting with Avery</p>
          <span className="text-lg leading-none text-slate-400">×</span>
        </div>
        <div className="px-5 pt-4">
          <p className="text-xs font-semibold text-slate-500">30 min · Video call</p>
          <div className="mt-3 grid grid-cols-5 gap-1.5">
            {days.map(([d, n], i) => (
              <div
                key={d}
                className={`rounded-xl py-2 text-center ${i === 2 ? 'bg-[#2a7f7d] text-white' : 'bg-slate-100 text-slate-700'}`}
              >
                <p className="text-[10px] font-semibold uppercase">{d}</p>
                <p className="text-sm font-bold">{n}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 space-y-2">
            {times.map((t, i) => (
              <div
                key={t}
                className={`rounded-xl border py-2 text-center text-sm font-semibold ${
                  i === 1 ? 'border-[#2a7f7d] bg-[#e4f5f3] text-[#1f5f5d]' : 'border-slate-200 text-slate-700'
                }`}
              >
                {t}
              </div>
            ))}
          </div>
          <div className="mt-4 rounded-xl bg-slate-900 py-2.5 text-center text-sm font-semibold text-white">Confirm Wed 16 · 10:30 am</div>
        </div>
      </div>
    </div>
  );
}

function Sharing() {
  const ways = [
    { icon: QrCode, title: 'QR code', text: 'Full screen on your phone, and the screen stays awake while you show it.' },
    { icon: Link2, title: 'Your link', text: 'Text it, email it, or add it to your email signature and social profiles.' },
    { icon: Contact, title: 'Save to Contacts', text: 'Adds your photo, numbers and links to their phone’s contacts app.' },
    { icon: Smartphone, title: 'Home-screen app', text: 'Add it to your home screen straight from the browser. No app store needed.' },
    { icon: Palette, title: 'Your look', text: 'Pick your colours, light or dark, and a banner image. Name every link.' },
    { icon: BarChart3, title: 'What’s working', text: 'Views, QR scans, contact saves and leads for every card, day by day.' },
  ];
  return (
    <section id="sharing" className="nv-paper py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHead
          eyebrow="Sharing"
          title="Every way you meet people."
          lede="Across a table, on a call, or in a crowded hall. One card that keeps working after the event."
        />
        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {ways.map((w) => (
            <Plate key={w.title}>
              <IconChip>
                <w.icon className="size-5" aria-hidden="true" />
              </IconChip>
              <h3 className="font-display mt-5 font-bold tracking-[0.06em] uppercase">{w.title}</h3>
              <p className="mt-2 leading-relaxed text-[var(--nv-retro)]">{w.text}</p>
            </Plate>
          ))}
        </div>
      </div>
    </section>
  );
}

function Leads() {
  const points = [
    { icon: Send, text: 'A Share Your Info button on every card, so people can send you their details.' },
    { icon: ScanLine, text: 'Snap a paper business card. AI reads it, you check it, and it’s saved.' },
    { icon: ArrowRight, text: 'Each new lead goes to your CRM automatically, the moment it arrives.' },
    { icon: BarChart3, text: 'Search, filter and export your leads to CSV whenever you like.' },
  ];
  return (
    <section className="nv-plate py-20">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2">
        <div>
          <SectionHead eyebrow="Lead capture" title="Get their details back." />
          <ul className="mt-8 space-y-4">
            {points.map((p) => (
              <li key={p.text} className="flex gap-4">
                <IconChip>
                  <p.icon className="size-5" aria-hidden="true" />
                </IconChip>
                <span className="pt-2 text-lg leading-snug">{p.text}</span>
              </li>
            ))}
          </ul>
        </div>
        <Terminal />
      </div>
    </section>
  );
}

const CRM_DIRECT = ['GoHighLevel', 'Zapier', 'Make', 'n8n', 'Any webhook URL'];
const CRM_VIA = ['HubSpot', 'Salesforce', 'Pipedrive', 'Zoho CRM', 'Follow Up Boss', 'monday CRM', 'Google Sheets', 'Airtable'];

function CrmChip({ children, strong }: { children: ReactNode; strong?: boolean }) {
  return (
    <li
      className={`font-display rounded-[8px] border-2 px-3 py-2 text-xs font-bold tracking-[0.08em] uppercase ${
        strong ? 'border-[var(--nv-teal)] bg-[#e4f5f3] text-[var(--nv-teal-ink)]' : 'border-[var(--nv-border)] bg-[var(--nv-cream)] text-[var(--nv-brown)]'
      }`}
    >
      {children}
    </li>
  );
}

function Crm() {
  const points = [
    { icon: Zap, text: 'Sent the moment a lead arrives. No exports, no copying and pasting.' },
    { icon: PlugZap, text: 'One webhook for the whole company, or a different one for each card.' },
    { icon: UserCheck, text: 'Each lead says whose card it came from, so your CRM can assign it to the right person.' },
    { icon: Check, text: 'Send a test lead from Settings to check the connection before your next event.' },
  ];
  return (
    <section id="crm" className="nv-paper py-20">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2">
        <div>
          <SectionHead
            eyebrow="CRM integrations"
            title="Works with the CRM you already use."
            lede="Every new lead is sent to your CRM by webhook. Connect GoHighLevel directly, or reach HubSpot, Salesforce, Pipedrive and many more through Zapier or Make."
          />
          <ul className="mt-8 space-y-4">
            {points.map((p) => (
              <li key={p.text} className="flex gap-4">
                <IconChip>
                  <p.icon className="size-5" aria-hidden="true" />
                </IconChip>
                <span className="pt-2 text-lg leading-snug">{p.text}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="nv-card relative p-6 sm:p-8">
          <div className="flex items-center gap-3 rounded-[10px] border-2 border-[var(--nv-border)] bg-[var(--nv-plate)] px-4 py-3">
            <AtomMark className="size-8 shrink-0" />
            <div>
              <Wordmark className="text-sm" />
              <p className="text-sm text-[var(--nv-retro)]">New lead from a card</p>
            </div>
            <span className="font-display ml-auto rounded-full bg-[var(--nv-orange)] px-2.5 py-1 text-[11px] font-bold tracking-[0.15em] text-[var(--nv-brown)] uppercase">
              Live
            </span>
          </div>
          <div aria-hidden="true" className="ml-8 h-8 w-0 border-l-[3px] border-dashed border-[var(--nv-teal)]" />
          <h3 className="font-display text-xs font-bold tracking-[0.2em] text-[var(--nv-teal-ink)] uppercase">Direct by webhook</h3>
          <ul className="mt-3 flex flex-wrap gap-2">
            {CRM_DIRECT.map((c) => (
              <CrmChip key={c} strong>
                {c}
              </CrmChip>
            ))}
          </ul>
          <h3 className="font-display mt-6 text-xs font-bold tracking-[0.2em] text-[var(--nv-teal-ink)] uppercase">Through Zapier or Make</h3>
          <ul className="mt-3 flex flex-wrap gap-2">
            {CRM_VIA.map((c) => (
              <CrmChip key={c}>{c}</CrmChip>
            ))}
            <CrmChip>And more</CrmChip>
          </ul>
          <p className="mt-6 text-sm text-[var(--nv-retro)]">
            Product names belong to their owners. Listed to show what connects, not an endorsement.
          </p>
        </div>
      </div>
    </section>
  );
}

const BADGE_SLIDES = [
  {
    key: 'look',
    label: 'The look',
    src: '/brand/badge.webp',
    width: 1053,
    height: 897,
    alt: 'Two e-paper badges, each showing a company logo, a QR code, the wearer’s name and “Scan to save my contact”.',
    caption: 'Sample badges · your logo, QR code and name',
  },
  {
    key: 'size',
    label: 'The size',
    src: '/brand/badge-size.webp',
    width: 1200,
    height: 1022,
    alt: 'Badge dimensions: 39 mm wide, 46.5 mm tall and 4.5 mm thin, with a 27 mm square screen.',
    caption: '39 × 46.5 × 4.5 mm · smaller than a credit card',
  },
] as const;

/** Two badge pictures in one spot. Switches every few seconds unless paused or reduced motion is on. */
function BadgeGallery() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false); // chosen with the pause button
  const [hold, setHold] = useState(false); // pointer over it, or keyboard focus inside it
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(mq.matches);
    update();
    // Safari before iOS 14 only has the older addListener API; calling addEventListener there crashes the page.
    if (mq.addEventListener) {
      mq.addEventListener('change', update);
      return () => mq.removeEventListener('change', update);
    }
    mq.addListener(update);
    return () => mq.removeListener(update);
  }, []);

  const running = !paused && !hold && !reduced;
  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => setIndex((i) => (i + 1) % BADGE_SLIDES.length), 5000);
    return () => window.clearInterval(t);
  }, [running]);

  return (
    <figure
      className="nv-card overflow-hidden bg-[var(--nv-plate)] p-0 lg:order-2"
      onMouseEnter={() => setHold(true)}
      onMouseLeave={() => setHold(false)}
      onFocus={() => setHold(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHold(false);
      }}
    >
      <div className="relative aspect-[1053/897]">
        {BADGE_SLIDES.map((s, i) => (
          <img
            key={s.key}
            src={s.src}
            alt={s.alt}
            width={s.width}
            height={s.height}
            loading="lazy"
            aria-hidden={i !== index}
            className={`absolute inset-0 size-full object-contain transition-opacity duration-700 motion-reduce:transition-none ${
              i === index ? 'opacity-100' : 'opacity-0'
            }`}
          />
        ))}
      </div>
      <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t-2 border-[var(--nv-border)] px-4 py-3 sm:px-5">
        <span className="font-display min-w-0 flex-1 basis-56 text-xs font-bold tracking-[0.1em] text-[var(--nv-retro)] uppercase sm:tracking-[0.14em]">
          {BADGE_SLIDES[index].caption}
        </span>
        <span className="flex items-center gap-2" role="group" aria-label="Badge pictures">
          {BADGE_SLIDES.map((s, i) => (
            <button
              key={s.key}
              type="button"
              aria-pressed={i === index}
              onClick={() => setIndex(i)}
              className={`font-display min-h-9 rounded-full border-2 px-3 text-xs font-bold tracking-[0.1em] uppercase ${
                i === index ? 'border-[var(--nv-brown)] bg-[var(--nv-brown)] text-[var(--nv-cream)]' : 'border-[var(--nv-border)] text-[var(--nv-brown)]'
              }`}
            >
              {s.label}
            </button>
          ))}
          {!reduced && (
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? 'Play slideshow' : 'Pause slideshow'}
              className="flex size-9 items-center justify-center rounded-full border-2 border-[var(--nv-border)] text-[var(--nv-brown)]"
            >
              {paused ? <Play className="size-3.5" aria-hidden="true" /> : <Pause className="size-3.5" aria-hidden="true" />}
            </button>
          )}
        </span>
      </figcaption>
    </figure>
  );
}

function Wearables() {
  const points = [
    { icon: Unplug, title: 'No batteries. Ever.', text: 'The e-paper screen holds its picture with no power, so there is nothing to charge or replace.' },
    { icon: Nfc, title: 'Update with a tap', text: 'Hold your phone to the badge to load a new design. Change it for each event if you like.' },
    { icon: QrCode, title: 'Scan it off your lanyard', text: 'Your QR code, name, title and logo on a 27 mm screen, in black, white, red and yellow.' },
  ];
  return (
    <section id="wearables" className="nv-plate py-20">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-[1fr_1.05fr]">
        <BadgeGallery />
        <div>
          <SectionHead
            eyebrow="Wearables"
            title="Wear your card."
            lede="An e-paper badge that shows your QR code all day. People scan it right off your lanyard and land on your card."
          />
          <ul className="mt-8 space-y-5">
            {points.map((p) => (
              <li key={p.title} className="flex gap-4">
                <IconChip>
                  <p.icon className="size-5" aria-hidden="true" />
                </IconChip>
                <div>
                  <h3 className="font-display font-bold tracking-[0.04em] uppercase">{p.title}</h3>
                  <p className="mt-1 leading-relaxed text-[var(--nv-retro)]">{p.text}</p>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
            <p className="flex items-baseline gap-2">
              <span className="font-display text-4xl font-bold">$19.99</span>
              <span className="font-display text-xs font-bold tracking-[0.2em] text-[var(--nv-retro)] uppercase">One-time · per badge</span>
            </p>
            <a href="#get-started" className="nv-btn nv-btn-primary inline-flex items-center gap-2 px-6 py-4 text-sm">
              Order badges <ArrowRight className="size-4" aria-hidden="true" />
            </a>
          </div>
          <p className="mt-4 text-sm text-[var(--nv-retro)]">Tell us how many in the form below and we’ll set them up with your cards.</p>
        </div>
      </div>
    </section>
  );
}

function Terminal() {
  return (
    <figure className="overflow-hidden rounded-[12px] border-2 border-[var(--nv-border)] shadow-[5px_5px_0_rgba(128,76,55,0.18)]">
      <figcaption className="flex items-center gap-2 bg-[var(--nv-plate)] px-4 py-2.5">
        <span className="size-2.5 rounded-full bg-[var(--nv-orange)]" aria-hidden="true" />
        <span className="size-2.5 rounded-full bg-[var(--nv-mustard)]" aria-hidden="true" />
        <span className="size-2.5 rounded-full bg-[var(--nv-teal)]" aria-hidden="true" />
        <span className="font-display ml-auto text-xs font-bold tracking-[0.2em] text-[var(--nv-retro)] uppercase">
          Sample · New lead <span aria-hidden="true">→</span>
          <span className="sr-only">sent to</span> your CRM
        </span>
      </figcaption>
      <pre className="font-display nv-scan bg-[var(--nv-bezel)] p-4 text-[12px] leading-relaxed break-words whitespace-pre-wrap text-[var(--nv-phosphor)] sm:p-6 sm:text-sm">
        <code>{`{
  "event": "lead.created",
  "source": "exchange",
  "full_name": "Sam Ortiz",
  "email": "sam@example.com",
  "phone": "+1 555 0148",
  "company_name": "Ortiz Supply",
  "notes": "Met at the expo. Wants a quote.",
  "tags": ["digital-card", "card-exchange"]
}`}</code>
      </pre>
    </figure>
  );
}

function Teams() {
  const items = [
    { icon: Users, title: 'Roles that make sense', text: 'Members see their own cards and leads. Owners and admins see the whole company.' },
    { icon: KeyRound, title: 'Add people by email', text: 'Invite by email with a temporary password. They choose their own when they first sign in.' },
    { icon: BarChart3, title: 'Numbers for every card', text: 'See views, scans, saves and leads for the whole team, or one card at a time.' },
  ];
  return (
    <section id="teams" className="nv-paper relative overflow-hidden py-20">
      <div aria-hidden="true" className="nv-starburst absolute -top-40 -left-40 size-[34rem]" />
      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHead
          eyebrow="For teams"
          title="One account. Everyone’s cards."
          lede="A card for everyone on the team, and every lead stays with the person who met them."
          center
        />
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {items.map((i) => (
            <Plate key={i.title}>
              <IconChip>
                <i.icon className="size-5" aria-hidden="true" />
              </IconChip>
              <h3 className="font-display mt-5 font-bold tracking-[0.06em] uppercase">{i.title}</h3>
              <p className="mt-2 leading-relaxed text-[var(--nv-retro)]">{i.text}</p>
            </Plate>
          ))}
        </div>
      </div>
    </section>
  );
}

function Pricing() {
  return (
    <section id="pricing" className="nv-plate py-20">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <SectionHead
          eyebrow="Pricing"
          title="Free to start. Pro when you’re ready."
          lede={`Everyone gets a free card. Turn on Pro for ${PRO_PRICE} per person per month, with ${TRIAL_DAYS} days free to try it.`}
          center
        />
        <div className="mt-12 grid gap-6 md:grid-cols-2">
          <div className="nv-card flex flex-col p-7">
            <h3 className="font-display text-lg font-bold tracking-[0.06em] uppercase">Free</h3>
            <p className="mt-2">
              <span className="font-display text-4xl font-bold">$0</span>
              <span className="text-[var(--nv-retro)]"> forever</span>
            </p>
            <ul className="mt-6 flex-1 space-y-3">
              {FREE_FEATURES.map((t) => (
                <li key={t} className="flex gap-2">
                  <Check className="mt-1 size-4 shrink-0 text-[var(--nv-teal-ink)]" aria-hidden="true" strokeWidth={3} /> {t}
                </li>
              ))}
            </ul>
            <Link to="/signup" className="nv-btn nv-btn-ghost mt-8 inline-flex justify-center px-6 py-4 text-sm">
              Create your free card
            </Link>
          </div>
          <div className="nv-card relative flex flex-col border-[var(--nv-orange)] p-7">
            <span className="font-display absolute -top-3 right-6 rounded-full border-2 border-[var(--nv-border)] bg-[var(--nv-mustard)] px-3 py-0.5 text-xs font-bold tracking-[0.12em] uppercase">
              {TRIAL_DAYS} days free
            </span>
            <h3 className="font-display flex items-center gap-2 text-lg font-bold tracking-[0.06em] uppercase">
              <Sparkles className="size-5 text-[var(--nv-orange-ink)]" aria-hidden="true" /> Pro
            </h3>
            <p className="mt-2">
              <span className="font-display text-4xl font-bold">{PRO_PRICE}</span>
              <span className="text-[var(--nv-retro)]"> per person / month</span>
            </p>
            <ul className="mt-6 flex-1 space-y-3">
              <li className="flex gap-2 text-[var(--nv-retro)]">
                <Check className="mt-1 size-4 shrink-0" aria-hidden="true" strokeWidth={3} /> Everything in Free
              </li>
              {PRO_FEATURES.map((t) => (
                <li key={t} className="flex gap-2">
                  <Check className="mt-1 size-4 shrink-0 text-[var(--nv-orange-ink)]" aria-hidden="true" strokeWidth={3} /> {t}
                </li>
              ))}
            </ul>
            <Link to="/signup" className="nv-btn nv-btn-primary mt-8 inline-flex justify-center px-6 py-4 text-sm">
              Start free, try Pro
            </Link>
            <p className="mt-3 text-center text-sm text-[var(--nv-retro)]">Cancel any time. Only pay for people who are active.</p>
          </div>
        </div>
      </div>
    </section>
  );
}

const FAQ = [
  {
    q: 'Does the other person need an app?',
    a: 'No. They scan your QR code with their phone’s camera and your card opens in the browser. They tap Save to Contacts to add you to their phone.',
  },
  { q: 'Does it work on iPhone and Android?', a: 'Yes. Cards open in any modern browser, and the contact file works with the built-in contacts app on both.' },
  { q: 'Can I scan paper business cards?', a: 'Yes. Take a photo, check what the AI read, then save it to your leads, send it to your CRM, or add it to your phone.' },
  {
    q: 'Which CRMs does it work with?',
    a: 'Any CRM that accepts an inbound webhook, like GoHighLevel. HubSpot, Salesforce, Pipedrive and many others connect through Zapier or Make. Use one webhook for the whole company, or a different one for each card.',
  },
  {
    q: 'Does the badge need charging?',
    a: 'No. It has no battery at all. The e-paper screen keeps its picture with no power, and your phone powers it for a moment when you tap to update it.',
  },
  {
    q: 'How does booking know when I’m busy?',
    a: 'Your card shows your booking page from Cal.com, Calendly, Google or Neato Ventures. You connect your Google or Outlook calendar there once, and it only offers times you’re free. New meetings go straight onto your calendar.',
  },
  {
    q: 'What do I need for a hologram card?',
    a: 'Just a photo of yourself. The background is removed for you on your phone. Add a voice pitch whenever you like: read it off the built-in teleprompter or upload a voice memo.',
  },
  {
    q: 'How much does it cost?',
    a: `Your card, QR code, Save to Contacts and lead capture are free. Pro adds booking, the hologram card with voice pitch, the card scanner, CRM sending and analytics for ${PRO_PRICE} per person per month.`,
  },
  {
    q: 'How does the free trial work?',
    a: `Start Pro from the Billing page and you get ${TRIAL_DAYS} days free. Cancel before the trial ends and you pay nothing. If you don’t, Pro carries on at ${PRO_PRICE} per person per month. Cancel any time and your card goes back to the free version.`,
  },
  { q: 'Are my leads private?', a: 'Yes. Each company’s cards and leads are kept separate, and people only see what their role allows.' },
];

function Faq() {
  const [open, setOpen] = useState<number | null>(0);
  const base = useId();
  return (
    <section id="faq" className="nv-paper py-20">
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <SectionHead eyebrow="FAQ" title="Straight answers." center />
        <div className="nv-card mt-10 divide-y-2 divide-[var(--nv-border)]">
          {FAQ.map((f, i) => {
            const expanded = open === i;
            return (
              <div key={f.q}>
                <h3>
                  <button
                    type="button"
                    id={`${base}-q${i}`}
                    aria-expanded={expanded}
                    aria-controls={`${base}-a${i}`}
                    onClick={() => setOpen(expanded ? null : i)}
                    className="font-display flex w-full items-center justify-between gap-4 px-6 py-5 text-left text-sm font-bold tracking-[0.04em] uppercase sm:text-base"
                  >
                    {f.q}
                    <span
                      aria-hidden="true"
                      className="font-display flex size-8 shrink-0 items-center justify-center rounded-full border-2 border-[var(--nv-border)] text-lg text-[var(--nv-teal-ink)]"
                    >
                      {expanded ? '−' : '+'}
                    </span>
                  </button>
                </h3>
                <div id={`${base}-a${i}`} role="region" aria-labelledby={`${base}-q${i}`} hidden={!expanded}>
                  <p className="px-6 pb-6 leading-relaxed text-[var(--nv-retro)]">{f.a}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function NvField({ label, children, id, required }: { label: string; id: string; required?: boolean; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="font-display mb-1.5 block text-xs font-bold tracking-[0.15em] uppercase">
        {label}
        {required && <span aria-hidden="true"> *</span>}
      </label>
      {children}
    </div>
  );
}

function GetStarted() {
  const [form, setForm] = useState({ name: '', email: '', phone: '', company: '', team_size: '', message: '' });
  const [honeypot, setHoneypot] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const id = useId();
  const thanks = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (done) thanks.current?.focus();
  }, [done]);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/api/contact', { body: { ...form, company_website: honeypot } });
      setDone(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section id="get-started" className="nv-plate relative overflow-hidden py-20">
      <div aria-hidden="true" className="nv-starburst absolute -right-40 -bottom-40 size-[36rem]" />
      <div className="relative mx-auto grid max-w-6xl gap-12 px-4 sm:px-6 lg:grid-cols-2">
        <div>
          <SectionHead
            eyebrow="Get started"
            title="Put your card in your pocket."
            lede={
              <>
                Make your free card in a minute. Setting up a whole team? Tell us about it and we’ll get everyone started. Rather talk first?
                Book a 30‑minute demo.
              </>
            }
          />
          <Link to="/signup" className="nv-btn nv-btn-primary mt-8 inline-flex items-center gap-2 px-6 py-4 text-sm">
            Create your free card <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
          <a href={BRAND.demoUrl} target="_blank" rel="noopener" className="nv-btn nv-btn-ghost mt-4 ml-0 inline-flex items-center gap-2 px-5 py-3.5 text-sm sm:ml-3">
            Book a demo <ArrowRight className="size-4" aria-hidden="true" />
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
          <p className="mt-8">
            Already have an account?{' '}
            <Link to="/app" className="font-semibold text-[var(--nv-teal-ink)] underline underline-offset-4">
              Sign in
            </Link>
          </p>
        </div>
        <div className="nv-card p-6 sm:p-8">
          {done ? (
            <div className="py-10 text-center">
              <AtomMark className="mx-auto size-14" />
              <h3 ref={thanks} tabIndex={-1} className="font-display mt-5 outline-none text-xl font-bold tracking-[0.04em] uppercase">Thanks, {form.name.split(' ')[0]}.</h3>
              <p className="mt-2 text-[var(--nv-retro)]">We have your details and will be in touch soon.</p>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-5" noValidate={false}>
              <div className="grid gap-5 sm:grid-cols-2">
                <NvField label="Your name" required id={`${id}-name`}>
                  <input id={`${id}-name`} className="nv-input" required autoComplete="name" value={form.name} onChange={set('name')} />
                </NvField>
                <NvField label="Company" id={`${id}-company`}>
                  <input id={`${id}-company`} className="nv-input" autoComplete="organization" value={form.company} onChange={set('company')} />
                </NvField>
                <NvField label="Email" required id={`${id}-email`}>
                  <input id={`${id}-email`} className="nv-input" type="email" required autoComplete="email" value={form.email} onChange={set('email')} />
                </NvField>
                <NvField label="Phone" id={`${id}-phone`}>
                  <input id={`${id}-phone`} className="nv-input" type="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} />
                </NvField>
              </div>
              <NvField label="How many people need a card?" id={`${id}-size`}>
                <select id={`${id}-size`} className="nv-input" value={form.team_size} onChange={set('team_size')}>
                  <option value="">Choose…</option>
                  {TEAM_SIZES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </NvField>
              <NvField label="Anything else?" id={`${id}-msg`}>
                <textarea id={`${id}-msg`} className="nv-input" rows={3} maxLength={1500} value={form.message} onChange={set('message')} />
              </NvField>
              <div className="hidden" aria-hidden="true">
                <label htmlFor={`${id}-hp`}>Leave this empty</label>
                <input id={`${id}-hp`} tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} />
              </div>
              {error && (
                <p role="alert" className="rounded-[10px] border-2 border-[var(--nv-orange-ink)] bg-[#fbe9e3] px-4 py-3 text-[var(--nv-orange-ink)]">
                  {error}
                </p>
              )}
              <button type="submit" disabled={busy} className="nv-btn nv-btn-primary w-full px-6 py-4 text-sm disabled:opacity-60">
                {busy ? 'Sending…' : 'Set up my team'}
              </button>
              <p className="text-center text-sm text-[var(--nv-retro)]">* Required. We only use your details to contact you about <ProductName plain />.</p>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="bg-[var(--nv-retro)] text-[var(--nv-cream)]">
      <div className="nv-scan">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div className="flex items-center gap-3 rounded-full border-2 border-[var(--nv-border)] bg-[var(--nv-cream)] py-1.5 pr-5 pl-1.5 text-[var(--nv-brown)]">
              <AtomMark className="size-8" />
              <Wordmark />
            </div>
            <nav aria-label="Footer" className="font-display flex flex-wrap gap-x-6 text-xs font-bold tracking-[0.15em] uppercase">
              <a href="#how" className="inline-block py-3 hover:underline">
                How it works
              </a>
              <a href="#pricing" className="inline-block py-3 hover:underline">
                Pricing
              </a>
              <Link to="/signup" className="inline-block py-3 hover:underline">
                Start free
              </Link>
              <Link to="/app" className="inline-block py-3 hover:underline">
                Sign in
              </Link>
            </nav>
          </div>
          <div className="mt-10 flex flex-wrap items-end justify-between gap-4 border-t-2 border-[rgba(246,245,238,0.25)] pt-6">
            <p className="font-display text-sm font-bold tracking-[0.2em] whitespace-nowrap uppercase sm:tracking-[0.3em]">
              <span aria-hidden="true" className="text-[var(--nv-mustard)]">
                ★{' '}
              </span>
              The future is neato
              <span aria-hidden="true" className="text-[var(--nv-mustard)]">
                {' '}
                ★
              </span>
            </p>
            <p className="text-sm">
              A {BRAND.company} product · Houston, Texas ·{' '}
              <a href="mailto:hello@neatoventures.com" className="underline underline-offset-4">
                hello@neatoventures.com
              </a>
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
