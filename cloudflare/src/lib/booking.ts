// "Book a meeting": the card shows the owner's own booking page (Neato Ventures/Votel, Cal.com,
// Calendly, Google Calendar…), which already connects to their Gmail or Outlook calendar and
// handles time zones, invites and reminders. Pages from services that allow it open inside the
// card; anything else opens in a new tab.

export interface BookingTarget {
  /** Shown in the editor: "Cal.com", "Google Calendar"… or '' when the service isn't recognised. */
  provider: string;
  /** The address to load inside the card, or null to open the page in a new tab instead. */
  embedUrl: string | null;
}

function host(url: URL): string {
  return url.hostname.toLowerCase().replace(/^www\./, '');
}

const isOn = (h: string, domain: string) => h === domain || h.endsWith(`.${domain}`);

export function bookingTarget(raw: string): BookingTarget {
  let url: URL;
  try {
    url = new URL(raw.includes('://') ? raw : `https://${raw}`);
  } catch {
    return { provider: '', embedUrl: null };
  }
  if (url.protocol !== 'https:') return { provider: '', embedUrl: null };
  const h = host(url);

  if (isOn(h, 'neatoventures.com') || isOn(h, 'votel.ai')) return { provider: 'Neato Ventures', embedUrl: url.href };
  if (isOn(h, 'cal.com') || isOn(h, 'cal.eu')) return { provider: 'Cal.com', embedUrl: url.href };
  if (isOn(h, 'calendly.com')) {
    url.searchParams.set('embed_type', 'Inline');
    url.searchParams.set('embed_domain', window.location.hostname);
    url.searchParams.set('hide_gdpr_banner', '1');
    return { provider: 'Calendly', embedUrl: url.href };
  }
  if (h === 'calendar.google.com' && url.pathname.includes('/appointments/')) {
    // Google's own embed code for appointment schedules adds gv=true.
    url.searchParams.set('gv', 'true');
    return { provider: 'Google Calendar', embedUrl: url.href };
  }
  if (h === 'calendar.app.google') return { provider: 'Google Calendar', embedUrl: null };
  if (isOn(h, 'tidycal.com')) return { provider: 'TidyCal', embedUrl: url.href };
  if (isOn(h, 'savvycal.com')) return { provider: 'SavvyCal', embedUrl: url.href };
  if (isOn(h, 'zcal.co')) return { provider: 'Zcal', embedUrl: url.href };
  if (h === 'meetings.hubspot.com') {
    url.searchParams.set('embed', 'true');
    return { provider: 'HubSpot', embedUrl: url.href };
  }
  // Microsoft Bookings pages refuse to load inside other sites.
  if (h === 'outlook.office365.com' || h === 'outlook.office.com' || isOn(h, 'bookings.microsoft.com')) {
    return { provider: 'Microsoft Bookings', embedUrl: null };
  }
  return { provider: '', embedUrl: null };
}

/** Records that someone opened the booking page (not for the owner's own looks or the editor). */
export function trackBooking(slug: string) {
  fetch('/api/track', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slug, event: 'booking' }),
    keepalive: true,
  }).catch(() => undefined);
}
