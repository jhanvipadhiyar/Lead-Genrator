export function formatInr(amount: number | null | undefined): string {
  const num = Number(amount) || 0;
  if (num <= 0) return '—';
  if (num >= 10000000) {
    return `₹${(num / 10000000).toFixed(2)} Cr`;
  }
  if (num >= 100000) {
    return `₹${(num / 100000).toFixed(1)} L`;
  }
  return `₹${num.toLocaleString('en-IN')}`;
}

export function formatShortDate(isoOrDate: string | null | undefined): string {
  if (!isoOrDate) return '—';
  const parsed = new Date(isoOrDate);
  if (Number.isNaN(parsed.getTime())) return isoOrDate;
  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function getDomain(url: string | null | undefined): string {
  if (!url) return '';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function csvEscape(value: string | number | null | undefined): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function qualificationColorClass(tier: string): string {
  if (tier === 'High') return 'text-[#15803D]';
  if (tier === 'Medium') return 'text-[#B45309]';
  return 'text-[#64748B]';
}

export function stageColorClass(stage: string): string {
  switch (stage) {
    case 'Won':
      return 'text-[#15803D]';
    case 'Proposal':
      return 'text-[#1D4ED8]';
    case 'Qualified':
      return 'text-[#0F766E]';
    case 'Contacted':
      return 'text-[#B45309]';
    case 'Archived':
      return 'text-[#64748B]';
    default:
      return 'text-[#0F172A]';
  }
}
