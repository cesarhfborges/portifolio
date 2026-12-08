/** Rótulos amigáveis para as chaves do analytics. */

export const SECTION_LABELS: Record<string, string> = {
    about: 'Sobre',
    experience: 'Experiências',
    skills: 'Skills',
    academic: 'Formação acadêmica',
    education: 'Cursos complementares',
    projects: 'Projetos',
    contact: 'Contato'
};

const AREAS: Record<string, string> = {
    hero: 'topo',
    navbar: 'menu',
    statusbar: 'barra de status',
    palette: 'paleta',
    footer: 'rodapé',
    page: 'página',
    ...Object.fromEntries(Object.entries(SECTION_LABELS).map(([k, v]) => [k, v.toLowerCase()]))
};

const ACTIONS: Record<string, string> = {
    resume: 'Currículo',
    github: 'GitHub',
    linkedin: 'LinkedIn',
    stackoverflow: 'Stack Overflow',
    whatsapp: 'WhatsApp',
    telegram: 'Telegram',
    email: 'E-mail',
    phone: 'Telefone',
    'copy-email': 'Copiar e-mail',
    'form-send': 'Enviar formulário',
    palette: 'Abrir paleta',
    lang: 'Trocar idioma',
    'lang-en': 'Idioma → inglês',
    'lang-pt-BR': 'Idioma → português'
};

/** "hero:github" → "GitHub · topo"; "navbar:nav-projects" → "Ir para Projetos · menu". */
export function clickLabel(key: string): string {
    const [area, action = ''] = key.includes(':') ? key.split(/:(.*)/s) : ['', key];
    let what = ACTIONS[action];
    if (!what && action.startsWith('nav-')) what = `Ir para ${SECTION_LABELS[action.slice(4)] ?? action.slice(4)}`;
    if (!what && action.startsWith('link-')) what = action.slice(5);
    what ??= action || key;
    const where = AREAS[area] ?? area;
    return where ? `${what} · ${where}` : what;
}

export const DEVICE_LABELS: Record<string, string> = { desktop: 'Computador', mobile: 'Celular', tablet: 'Tablet', '': 'Desconhecido' };
export const LOCALE_LABELS: Record<string, string> = { 'pt-BR': 'Português', en: 'Inglês', '': 'Não informado' };

export function referrerLabel(key: string): string {
    if (!key) return 'Acesso direto';
    if (!key.includes('.')) return `${key} (campanha)`;
    return key;
}

const regionNames = new Intl.DisplayNames(['pt-BR'], { type: 'region' });

export function countryLabel(code: string): string {
    if (!code) return 'Desconhecido';
    const flag = String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
    let name = code;
    try {
        name = regionNames.of(code) ?? code;
    } catch {
        /* código inválido */
    }
    return `${flag} ${name}`;
}

export const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
