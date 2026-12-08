import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  Contact,
  Palette,
  QrCode,
  ScanLine,
  Send,
  ShieldCheck,
  Smartphone,
  Users,
  Webhook,
} from 'lucide-react';
import { BRAND } from '../../shared/brand';
import type { PublicCard } from '../../shared/types';
import CardView from '../components/CardView';
import { Alert, Button, Field, TextArea, TextInput, cx, inputClass } from '../components/ui';
import { api, errorMessage } from '../lib/api';

const DEMO_CARD: PublicCard = {
  slug: 'demo',
  name: 'Jordan Rivera',
  title: 'Sales Director',
  company: 'Summit Realty Group',
  bio: 'I help families and investors find the right property in North Houston. Let’s grab a coffee!',
  phone: '+1 (555) 014-2290',
  email: 'jordan@summitrealty.example',
  website: 'https://summitrealty.example/',
  booking_url: 'https://cal.com/',
  address: '',
  photo_url: '',
  socials: [
    { type: 'linkedin', url: 'https://www.linkedin.com/' },
    { type: 'link', url: 'https://summitrealty.example/listings', label: 'Current Listings' },
  ],
  theme_color: '#2563eb',
  theme_mode: 'light',
  banner_color: '#0f172a',
  cover_url: '',
};

const STEPS = [
  { icon: Contact, title: 'Create your card', text: 'Add your photo, contact details, links and colours in a couple of minutes. No design skills needed.' },
  { icon: QrCode, title: 'Share it anywhere', text: 'Show your QR code, text your link, or put it in your email signature. Nobody needs to install an app.' },
  { icon: Send, title: 'Get their details back', text: 'People save you to their phone in one tap and can send you their info. It lands in your leads and your CRM.' },
];

const FEATURES = [
  { icon: Contact, title: 'One-tap “Save to Contacts”', text: 'Your photo, phone, email, website and links go straight into their phone’s contacts, on iPhone and Android.' },
  { icon: Send, title: 'Two-way lead capture', text: 'A “Share Your Info” button lets people send you their details, so every conversation becomes a follow-up.' },
  { icon: ScanLine, title: 'AI paper-card scanner', text: 'Snap a photo of a paper business card. AI reads it, you check it, and it’s saved as a lead or a contact.' },
  { icon: Webhook, title: 'Sends leads to your CRM', text: 'New leads are posted to GoHighLevel, Zapier, Make or any webhook the moment they arrive.' },
  { icon: BarChart3, title: 'Know what’s working', text: 'See views, QR scans, contact saves and leads for every card, day by day.' },
  { icon: Users, title: 'Built for teams', text: 'Owners and admins manage everyone’s cards. Each person sees only their own leads.' },
  { icon: Palette, title: 'Your brand, your look', text: 'Pick your colours, light or dark, and a banner image. Name every link so people know where it goes.' },
  { icon: Smartphone, title: 'An app without the app store', text: 'Install it on your home screen in seconds. Show your QR full-screen, even in a noisy room.' },
];

const FAQ = [
  { q: 'Does the other person need an app?', a: 'No. They scan your QR code with their phone camera and your card opens in the browser. One tap saves you to their contacts.' },
  { q: 'Does it work on iPhone and Android?', a: 'Yes. Cards open in any modern browser, and the contact file works with the built-in contacts app on both.' },
  { q: 'Can I scan paper business cards?', a: 'Yes. Take a photo, check what the AI read, then save it to your leads, send it to your CRM, or add it to your phone.' },
  { q: 'Which CRMs does it work with?', a: 'Anything that accepts an inbound webhook: GoHighLevel, Zapier, Make, HubSpot through Zapier, and more. Each card can have its own.' },
  { q: 'Can my whole team use it?', a: 'Yes. Add people from the Team page. Members see their own cards and leads; owners and admins see everyone’s.' },
  { q: 'Is my contact list private?', a: 'Yes. Each company’s cards and leads are kept separate, and people only see what their role allows.' },
];

export default function Home() {
  useEffect(() => {
    document.title = `${BRAND.name}: digital business cards that capture leads`;
  }, []);

  return (
    <div className="bg-white text-slate-900">
      <Nav />
      <Hero />
      <LogosStrip />
      <HowItWorks />
      <Features />
      <LeadsSection />
      <TeamsSection />
      <Faq />
      <GetStarted />
      <Footer />
    </div>
  );
}

function Logo({ className }: { className?: string }) {
  return (
    <span className={cx('flex items-center gap-2 font-bold tracking-tight whitespace-nowrap', className)}>
      <img src="/favicon.svg" alt="" className="size-8" />
      {BRAND.name}
    </span>
  );
}

function Nav() {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/85 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:gap-6 sm:px-5">
        <a href="#top" aria-label={BRAND.name}>
          <Logo className="text-base sm:text-lg" />
        </a>
        <nav className="hidden gap-6 text-sm font-medium text-slate-600 md:flex">
          <a href="#how" className="hover:text-slate-900">
            How it works
          </a>
          <a href="#features" className="hover:text-slate-900">
            Features
          </a>
          <a href="#teams" className="hover:text-slate-900">
            For teams
          </a>
          <a href="#faq" className="hover:text-slate-900">
            FAQ
          </a>
        </nav>
        <div className="ml-auto flex items-center gap-1 whitespace-nowrap sm:gap-2">
          <Link to="/app" className="rounded-xl px-2.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 sm:px-3">
            Sign in
          </Link>
          <a href="#get-started" className="rounded-xl bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800 sm:px-4">
            Get started
          </a>
        </div>
      </div>
    </header>
  );
}

function Phone({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx('relative mx-auto w-[300px] rounded-[2.75rem] border-[10px] border-slate-900 bg-slate-900 shadow-2xl shadow-blue-900/20', className)}>
      <div className="absolute top-2 left-1/2 z-10 h-5 w-24 -translate-x-1/2 rounded-full bg-slate-900" />
      <div className="h-[600px] overflow-hidden rounded-[2rem] bg-slate-100">{children}</div>
    </div>
  );
}

function Hero() {
  return (
    <section id="top" className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-0 -z-0 bg-[radial-gradient(60rem_30rem_at_70%_-10%,rgba(37,99,235,0.14),transparent),radial-gradient(40rem_20rem_at_10%_10%,rgba(124,58,237,0.10),transparent)]" />
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-5 pt-14 pb-20 md:grid-cols-[1.1fr_1fr] md:pt-20">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 ring-1 ring-blue-200">
            <QrCode className="size-3.5" /> Digital business cards for people who network
          </p>
          <h1 className="mt-5 text-4xl leading-[1.1] font-extrabold tracking-tight sm:text-5xl md:text-6xl">
            Your business card, <span className="text-blue-600">always in your pocket.</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg text-slate-600">
            Share your details with a QR code, get theirs back in one tap, and send every new contact straight to your CRM. No paper. No app
            to download.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a
              href="#get-started"
              className="inline-flex items-center gap-2 rounded-2xl bg-blue-600 px-6 py-3.5 text-base font-semibold text-white shadow-lg shadow-blue-600/25 hover:bg-blue-700"
            >
              Get your card <ArrowRight className="size-5" />
            </a>
            <a
              href={BRAND.demoUrl}
              target="_blank"
              rel="noopener"
              className="inline-flex items-center gap-2 rounded-2xl bg-white px-6 py-3.5 text-base font-semibold text-slate-900 ring-1 ring-slate-300 hover:bg-slate-50"
            >
              Book a demo
            </a>
          </div>
          <ul className="mt-8 grid gap-2 text-sm text-slate-600 sm:grid-cols-2">
            {['Works on iPhone and Android', 'Sends leads to GoHighLevel and more', 'AI scanner for paper cards', 'Cards for your whole team'].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <CheckCircle2 className="size-4 shrink-0 text-emerald-600" /> {t}
              </li>
            ))}
          </ul>
        </div>
        <div className="relative">
          <Phone>
            <div className="pointer-events-none h-full overflow-hidden">
              <CardView card={DEMO_CARD} preview />
            </div>
          </Phone>
          <div className="absolute top-24 -left-2 hidden rounded-2xl bg-white p-3 shadow-xl ring-1 ring-slate-200 sm:block md:-left-10">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <span className="flex size-7 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <Send className="size-4" />
              </span>
              New lead: Alex P.
            </p>
            <p className="mt-0.5 pl-9 text-xs text-slate-500">Sent to your CRM</p>
          </div>
          <div className="absolute right-0 bottom-20 hidden rounded-2xl bg-white p-3 shadow-xl ring-1 ring-slate-200 sm:block md:-right-6">
            <p className="text-xs text-slate-500">This week</p>
            <p className="text-sm font-semibold">
              128 views · <span className="text-blue-600">23 saves</span>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function LogosStrip() {
  return (
    <div className="border-y border-slate-200 bg-slate-50">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-10 gap-y-3 px-5 py-6 text-sm font-semibold text-slate-500">
        <span className="text-xs font-medium tracking-wider text-slate-400 uppercase">Made for</span>
        <span>Real estate agents</span>
        <span>Sales teams</span>
        <span>Insurance &amp; finance</span>
        <span>Events &amp; trade shows</span>
        <span>Consultants</span>
      </div>
    </div>
  );
}

function SectionTitle({ eyebrow, title, text }: { eyebrow: string; title: string; text?: string }) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-sm font-semibold tracking-wider text-blue-600 uppercase">{eyebrow}</p>
      <h2 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h2>
      {text && <p className="mt-4 text-lg text-slate-600">{text}</p>}
    </div>
  );
}

function HowItWorks() {
  return (
    <section id="how" className="scroll-mt-20 py-20">
      <div className="mx-auto max-w-6xl px-5">
        <SectionTitle eyebrow="How it works" title="From hello to follow-up in seconds" />
        <ol className="mt-12 grid gap-6 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="relative rounded-3xl bg-white p-6 ring-1 ring-slate-200">
              <span className="absolute top-6 right-6 text-5xl font-extrabold text-slate-100">{i + 1}</span>
              <span className="flex size-12 items-center justify-center rounded-2xl bg-blue-600 text-white">
                <s.icon className="size-6" />
              </span>
              <h3 className="mt-5 text-lg font-bold">{s.title}</h3>
              <p className="mt-2 text-slate-600">{s.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Features() {
  return (
    <section id="features" className="scroll-mt-20 bg-slate-50 py-20">
      <div className="mx-auto max-w-6xl px-5">
        <SectionTitle eyebrow="Features" title="Everything a paper card can’t do" text="One link that keeps working long after the event is over." />
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <div key={f.title} className="rounded-3xl bg-white p-6 ring-1 ring-slate-200">
              <f.icon className="size-7 text-blue-600" />
              <h3 className="mt-4 font-bold">{f.title}</h3>
              <p className="mt-2 text-sm text-slate-600">{f.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function LeadsSection() {
  return (
    <section className="py-20">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 md:grid-cols-2">
        <div>
          <p className="text-sm font-semibold tracking-wider text-blue-600 uppercase">Lead capture</p>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">Every handshake becomes a lead</h2>
          <p className="mt-4 text-lg text-slate-600">
            When someone shares their info, or you scan their paper card, {BRAND.name} saves it to your leads and posts it to your CRM right
            away. Your follow-up workflow starts before you’ve left the room.
          </p>
          <ul className="mt-6 space-y-3 text-slate-700">
            {[
              'Name, phone, email, company and notes, ready to map in your CRM',
              'Works with GoHighLevel, Zapier, Make and any inbound webhook',
              'Export to CSV whenever you like',
            ].map((t) => (
              <li key={t} className="flex gap-3">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" /> {t}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-3xl bg-slate-900 p-6 text-slate-100 shadow-xl">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className="size-2.5 rounded-full bg-red-400" />
            <span className="size-2.5 rounded-full bg-amber-400" />
            <span className="size-2.5 rounded-full bg-emerald-400" />
            <span className="ml-2">New lead → your CRM</span>
          </div>
          <pre className="mt-4 overflow-x-auto text-[13px] leading-relaxed">{`{
  "event": "lead.created",
  "source": "exchange",
  "full_name": "Alex Patel",
  "email": "alex@northwind.example",
  "phone": "+1 555 0148",
  "company_name": "Northwind",
  "notes": "Met at the expo. Wants a quote.",
  "tags": ["digital-card", "card-exchange"]
}`}</pre>
        </div>
      </div>
    </section>
  );
}

function TeamsSection() {
  const items = [
    { icon: Users, title: 'Add your team in minutes', text: 'Invite people by email with a temporary password. They choose their own on first sign-in.' },
    { icon: ShieldCheck, title: 'Everyone sees the right things', text: 'Members see their own cards and leads. Owners and admins see the whole company.' },
    { icon: BarChart3, title: 'Results for every card', text: 'Compare views, scans, saves and leads across your team, or filter by person.' },
  ];
  return (
    <section id="teams" className="scroll-mt-20 bg-gradient-to-b from-blue-600 to-blue-700 py-20 text-white">
      <div className="mx-auto max-w-6xl px-5">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-semibold tracking-wider text-blue-200 uppercase">For teams</p>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">One place for your whole team’s cards</h2>
          <p className="mt-4 text-lg text-blue-100">Consistent, on-brand cards for everyone, with leads that stay with the right person.</p>
        </div>
        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {items.map((i) => (
            <div key={i.title} className="rounded-3xl bg-white/10 p-6 ring-1 ring-white/20">
              <i.icon className="size-7 text-blue-100" />
              <h3 className="mt-4 text-lg font-bold">{i.title}</h3>
              <p className="mt-2 text-blue-100">{i.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Faq() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="faq" className="scroll-mt-20 py-20">
      <div className="mx-auto max-w-3xl px-5">
        <SectionTitle eyebrow="FAQ" title="Questions, answered" />
        <div className="mt-10 divide-y divide-slate-200 rounded-3xl ring-1 ring-slate-200">
          {FAQ.map((f, i) => (
            <div key={f.q}>
              <button
                type="button"
                onClick={() => setOpen(open === i ? null : i)}
                className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left font-semibold"
                aria-expanded={open === i}
              >
                {f.q}
                <ChevronDown className={cx('size-5 shrink-0 text-slate-400 transition', open === i && 'rotate-180')} />
              </button>
              {open === i && <p className="-mt-1 px-6 pb-5 text-slate-600">{f.a}</p>}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function GetStarted() {
  const [form, setForm] = useState({ name: '', email: '', phone: '', company: '', team_size: '', message: '' });
  const [honeypot, setHoneypot] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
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
    <section id="get-started" className="scroll-mt-20 bg-slate-50 py-20">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 md:grid-cols-2">
        <div>
          <p className="text-sm font-semibold tracking-wider text-blue-600 uppercase">Get started</p>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">Get your {BRAND.name}</h2>
          <p className="mt-4 text-lg text-slate-600">
            Tell us a little about you and we’ll set up your account, usually within one business day. Prefer to talk first? Book a quick demo.
          </p>
          <a
            href={BRAND.demoUrl}
            target="_blank"
            rel="noopener"
            className="mt-6 inline-flex items-center gap-2 rounded-2xl bg-white px-5 py-3 font-semibold ring-1 ring-slate-300 hover:bg-slate-100"
          >
            Book a 30-minute demo <ArrowRight className="size-4" />
          </a>
          <p className="mt-8 text-sm text-slate-500">
            Already have an account?{' '}
            <Link to="/app" className="font-semibold text-slate-900 underline">
              Sign in
            </Link>
          </p>
        </div>
        <div className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200 sm:p-8">
          {done ? (
            <div className="py-10 text-center">
              <CheckCircle2 className="mx-auto size-12 text-emerald-600" />
              <h3 className="mt-4 text-xl font-bold">Thanks, {form.name.split(' ')[0]}!</h3>
              <p className="mt-2 text-slate-600">We’ve got your details and will be in touch soon.</p>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <TextInput label="Your name *" required autoComplete="name" value={form.name} onChange={set('name')} />
                <TextInput label="Company" autoComplete="organization" value={form.company} onChange={set('company')} />
                <TextInput label="Email *" type="email" required autoComplete="email" value={form.email} onChange={set('email')} />
                <TextInput label="Phone" type="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} />
              </div>
              <Field label="How many people need a card?">
                {(id) => (
                  <select id={id} className={inputClass} value={form.team_size} onChange={set('team_size')}>
                    <option value="">Choose…</option>
                    {['Just me', '2–5', '6–20', '21–100', '100+'].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                )}
              </Field>
              <TextArea label="Anything else?" rows={3} maxLength={1500} value={form.message} onChange={set('message')} />
              <input
                type="text"
                name="company_website"
                tabIndex={-1}
                autoComplete="off"
                className="hidden"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
                aria-hidden="true"
              />
              {error && <Alert>{error}</Alert>}
              <Button type="submit" loading={busy} className="w-full bg-blue-600 py-3.5 text-base hover:bg-blue-700">
                Request my account
              </Button>
              <p className="text-center text-xs text-slate-500">We’ll only use your details to contact you about {BRAND.name}.</p>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-slate-200">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm text-slate-500">
        <Logo className="text-base text-slate-900" />
        <div className="flex gap-5">
          <a href="#features" className="hover:text-slate-900">
            Features
          </a>
          <a href="#get-started" className="hover:text-slate-900">
            Get started
          </a>
          <Link to="/app" className="hover:text-slate-900">
            Sign in
          </Link>
        </div>
        <p>
          © {new Date().getFullYear()} {BRAND.company}
        </p>
      </div>
    </footer>
  );
}
