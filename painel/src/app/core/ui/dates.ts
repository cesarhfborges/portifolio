/** A API trabalha com dias no formato AAAA-MM-DD; o datepicker, com Date local. */

export function fromIsoDay(value: string | null | undefined): Date | null {
    if (!value) return null;
    const [y, m, d] = value.slice(0, 10).split('-').map(Number);

    return y && m && d ? new Date(y, m - 1, d) : null;
}

export function toIsoDay(date: Date | null | undefined): string | null {
    if (!date) return null;
    const pad = (n: number) => String(n).padStart(2, '0');

    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

const rtf = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' });
const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
    ['second', 60],
    ['minute', 60],
    ['hour', 24],
    ['day', 30],
    ['month', 12],
    ['year', Infinity]
];

/** "agora", "há 5 minutos", "ontem", "em 3 horas"… */
export function relativeTime(value: string | Date | null | undefined, now = Date.now()): string {
    if (!value) return '—';
    let diff = (new Date(value).getTime() - now) / 1000;
    if (Math.abs(diff) < 45) return 'agora';
    for (const [unit, size] of STEPS) {
        if (Math.abs(diff) < size) return rtf.format(Math.round(diff), unit);
        diff /= size;
    }
    return '—';
}
