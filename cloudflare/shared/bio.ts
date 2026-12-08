// Light formatting for a card's "About" text. People type plain text; we read a few
// familiar conventions so it displays cleanly:
//   • a line starting with •, -, *, – or · is a bullet
//   • in a bullet, "Name: details" shows the name in bold
//   • a blank line starts a new paragraph
//   • **double asterisks** make text bold

export type BioInline = { text: string; bold?: boolean };
export type BioItem = { term?: string; text: string };
export type BioBlock = { type: 'p'; lines: string[] } | { type: 'ul'; items: BioItem[] };

const BULLET_RE = /^\s*[•\-*–·▪●◦]\s+/;
const TERM_RE = /^([^:\n]{1,48}?):\s+(\S.*)$/;

export function parseBio(text: string): BioBlock[] {
  const blocks: BioBlock[] = [];
  let para: string[] = [];
  let list: BioItem[] = [];
  const flushPara = () => {
    if (para.length) blocks.push({ type: 'p', lines: para });
    para = [];
  };
  const flushList = () => {
    if (list.length) blocks.push({ type: 'ul', items: list });
    list = [];
  };

  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line) {
      flushPara();
      flushList();
      continue;
    }
    if (BULLET_RE.test(line)) {
      flushPara();
      const body = line.replace(BULLET_RE, '');
      const m = body.match(TERM_RE);
      // Don't treat "https://..." or a time like "9:30" as a term.
      list.push(m && !/\/\/|^\d+$/.test(m[1]) && !m[1].includes('://') ? { term: m[1].trim(), text: m[2] } : { text: body });
    } else if (list.length && /^\s{2,}/.test(raw)) {
      // An indented line continues the bullet above it.
      list[list.length - 1].text += ' ' + line;
    } else {
      flushList();
      para.push(line);
    }
  }
  flushPara();
  flushList();
  return blocks;
}

/** Splits **bold** spans out of a line. Unmatched asterisks stay as typed. */
export function bioInline(text: string): BioInline[] {
  const out: BioInline[] = [];
  const re = /\*\*(.+?)\*\*/g;
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    out.push({ text: m[1], bold: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

/** The About text as one plain line, for link previews and search results. */
export function plainBio(text: string): string {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim().replace(BULLET_RE, '').replace(/\*\*(.+?)\*\*/g, '$1'))
    .filter(Boolean)
    .join(' · ')
    .replace(/\s+/g, ' ');
}
