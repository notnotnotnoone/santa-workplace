/* Zero-dependency ANSI formatting, tables, and number formatters for the telemetry CLI. */

const USE_COLOR = Boolean(process.stdout.isTTY && !process.env.NO_COLOR);

const wrap = (code, reset = '0') => (text) =>
  USE_COLOR ? `\x1b[${code}m${text}\x1b[${reset}m` : String(text);

export const c = {
  bold: wrap('1', '22'),
  dim: wrap('2', '22'),
  cyan: wrap('36', '39'),
  green: wrap('32', '39'),
  yellow: wrap('33', '39'),
  red: wrap('31', '39'),
  magenta: wrap('35', '39'),
  blue: wrap('34', '39'),
  gray: wrap('90', '39'),
  white: wrap('97', '39'),
};

const ANSI_RE = /\x1b\[[0-9;]*m/g;
export function stripAnsi(str) {
  return String(str).replace(ANSI_RE, '');
}

export function padCell(str, width, align = 'left') {
  const raw = String(str ?? '');
  const visible = stripAnsi(raw).length;
  if (visible >= width) return raw;
  const pad = ' '.repeat(width - visible);
  return align === 'right' ? pad + raw : raw + pad;
}

export function truncate(str, max) {
  const s = String(str ?? '');
  if (s.length <= max) return s;
  if (max <= 1) return s.slice(0, max);
  return s.slice(0, max - 1) + '…';
}

export function banner(title, subtitle = '') {
  const width = Math.min(process.stdout.columns || 96, 108);
  const line = '─'.repeat(Math.max(20, width - 2));
  console.log('');
  console.log(c.cyan(`┌${line}┐`));
  console.log(c.cyan('│ ') + c.bold(padCell(title, width - 4)) + c.cyan(' │'));
  if (subtitle) {
    console.log(c.cyan('│ ') + c.dim(padCell(truncate(subtitle, width - 4), width - 4)) + c.cyan(' │'));
  }
  console.log(c.cyan(`└${line}┘`));
}

export function section(title) {
  console.log('');
  console.log(c.bold(c.cyan(`▸ ${title}`)));
}

export function renderTable(columns, rows) {
  // columns: [{ key, label, align?, maxWidth? }]
  const widths = columns.map((col) => {
    const headerLen = stripAnsi(col.label).length;
    const maxData = rows.reduce((m, r) => {
      const val = stripAnsi(String(r[col.key] ?? '')).length;
      return Math.max(m, val);
    }, 0);
    const w = Math.max(headerLen, maxData);
    return col.maxWidth ? Math.min(w, col.maxWidth) : w;
  });

  const headerLine = columns
    .map((col, i) => c.bold(padCell(col.label, widths[i], col.align || 'left')))
    .join('  ');
  const sepLine = widths.map((w) => c.gray('─'.repeat(w))).join('  ');

  console.log(headerLine);
  console.log(sepLine);

  for (const row of rows) {
    const line = columns
      .map((col, i) => {
        const raw = String(row[col.key] ?? '');
        const trimmed = col.maxWidth && stripAnsi(raw).length > widths[i]
          ? truncate(stripAnsi(raw), widths[i])
          : raw;
        return padCell(trimmed, widths[i], col.align || 'left');
      })
      .join('  ');
    console.log(line);
  }
}

export function fmtInt(n) {
  const v = Number.isFinite(n) ? Math.round(n) : 0;
  return v.toLocaleString('en-US');
}

export function fmtCompact(n) {
  const v = Number.isFinite(n) ? n : 0;
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(2)}B`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`;
  return String(Math.round(v));
}

export function fmtUSD(n) {
  const v = Number.isFinite(n) ? n : 0;
  return `$${v.toFixed(2)}`;
}

export function fmtDurationMs(ms) {
  const s = Math.max(0, Math.round((Number.isFinite(ms) ? ms : 0) / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

export function fmtShortDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${mm}-${dd} ${hh}:${mi}`;
}
