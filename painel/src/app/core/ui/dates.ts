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
