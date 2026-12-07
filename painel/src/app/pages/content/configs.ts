import type { CropPreset } from '@/app/core/media/image-cropper';
import type { Localized } from '@/app/core/api/types';

/** Cada tipo de conteúdo do site é descrito aqui; lista e formulário são gerados a partir disso. */

export type FieldType = 'text' | 'textarea' | 'url' | 'date' | 'boolean' | 'select' | 'chips' | 'localized' | 'localizedTextarea' | 'localizedList' | 'image' | 'file';

export interface FieldDef {
    key: string;
    label: string;
    type: FieldType;
    required?: boolean;
    /** campo pode ficar vazio (vira null) */
    nullable?: boolean;
    hint?: string;
    options?: { value: string; label: string }[];
    preset?: CropPreset;
    /** ocupa a linha inteira no formulário */
    wide?: boolean;
}

export interface ColumnDef {
    label: string;
    /** texto exibido na célula */
    value: (row: Record<string, unknown>) => string;
    /** URL de imagem para miniatura */
    image?: (row: Record<string, unknown>) => string | null;
}

export interface ResourceConfig {
    key: string;
    /** caminho na API (/api/admin/...) */
    path: string;
    title: string;
    singular: string;
    fields: FieldDef[];
    columns: ColumnDef[];
    /** valores de um registro novo */
    empty: () => Record<string, unknown>;
}

const pt = (v: unknown) => (v as Localized | null)?.['pt-BR'] ?? '';
const str = (v: unknown) => (v == null ? '' : String(v));

const SOCIAL = ['GITHUB', 'LINKEDIN', 'STACKOVERFLOW', 'TELEGRAM', 'WHATSAPP', 'EMAIL', 'TWITTER', 'INSTAGRAM', 'YOUTUBE', 'WEBSITE', 'OTHER'];

export const RESOURCES: Record<string, ResourceConfig> = {
    experiences: {
        key: 'experiences',
        path: '/api/admin/experiences',
        title: 'Experiências',
        singular: 'experiência',
        columns: [
            { label: 'Empresa', value: (r) => str(r['company']), image: (r) => (r['logoUrl'] as string) ?? null },
            { label: 'Cargo', value: (r) => pt(r['title']) },
            { label: 'Período', value: (r) => `${str(r['startDate'])} → ${str(r['endDate']) || 'atual'}` }
        ],
        fields: [
            { key: 'company', label: 'Empresa', type: 'text', required: true },
            { key: 'location', label: 'Local', type: 'text', nullable: true },
            { key: 'title', label: 'Cargo', type: 'localized', required: true, wide: true },
            { key: 'startDate', label: 'Início', type: 'date', required: true },
            { key: 'endDate', label: 'Fim (vazio = emprego atual)', type: 'date', nullable: true },
            { key: 'description', label: 'Descrição', type: 'localizedTextarea', nullable: true, wide: true },
            { key: 'tags', label: 'Tecnologias', type: 'chips', wide: true },
            { key: 'logoUrl', label: 'Logo', type: 'image', preset: 'logo', nullable: true },
            { key: 'visible', label: 'Visível no site', type: 'boolean' }
        ],
        empty: () => ({ company: '', location: null, title: { 'pt-BR': '', en: '' }, startDate: '', endDate: null, description: null, tags: [], logoUrl: null, visible: true })
    },
    educations: {
        key: 'educations',
        path: '/api/admin/educations',
        title: 'Formação',
        singular: 'curso',
        columns: [
            { label: 'Curso', value: (r) => pt(r['title']) },
            { label: 'Instituição', value: (r) => str(r['institution']) },
            { label: 'Período', value: (r) => str(r['period']) }
        ],
        fields: [
            { key: 'title', label: 'Curso', type: 'localized', required: true, wide: true },
            { key: 'institution', label: 'Instituição', type: 'text', required: true },
            { key: 'period', label: 'Ano/período', type: 'text', required: true, hint: 'Ex.: 2023 ou 2019–2021' },
            { key: 'topics', label: 'Tópicos', type: 'localizedList', wide: true },
            { key: 'certificateUrl', label: 'Certificado', type: 'file', nullable: true, preset: 'free' },
            { key: 'visible', label: 'Visível no site', type: 'boolean' }
        ],
        empty: () => ({ title: { 'pt-BR': '', en: '' }, institution: '', period: '', topics: { 'pt-BR': [], en: [] }, certificateUrl: null, visible: true })
    },
    skills: {
        key: 'skills',
        path: '/api/admin/skills',
        title: 'Skills',
        singular: 'skill',
        columns: [
            { label: 'Nome', value: (r) => str(r['name']), image: (r) => (r['iconUrl'] as string) ?? null },
            { label: 'Categoria', value: (r) => str(r['category']) }
        ],
        fields: [
            { key: 'name', label: 'Nome', type: 'text', required: true },
            { key: 'slug', label: 'Slug', type: 'text', required: true, hint: 'minúsculas e hífens (ex.: spring-boot)' },
            { key: 'category', label: 'Categoria', type: 'text', nullable: true },
            { key: 'iconUrl', label: 'Ícone', type: 'image', preset: 'icon', nullable: true },
            { key: 'featured', label: 'Destaque', type: 'boolean' },
            { key: 'visible', label: 'Visível no site', type: 'boolean' }
        ],
        empty: () => ({ name: '', slug: '', category: null, iconUrl: null, featured: false, visible: true })
    },
    projects: {
        key: 'projects',
        path: '/api/admin/projects',
        title: 'Projetos',
        singular: 'projeto',
        columns: [
            { label: 'Projeto', value: (r) => pt(r['name']), image: (r) => (r['coverUrl'] as string) ?? null },
            { label: 'Tecnologias', value: (r) => ((r['tools'] as string[]) ?? []).join(', ') }
        ],
        fields: [
            { key: 'name', label: 'Nome', type: 'localized', required: true, wide: true },
            { key: 'slug', label: 'Slug', type: 'text', required: true },
            { key: 'role', label: 'Papel no projeto', type: 'localized', required: true, wide: true },
            { key: 'description', label: 'Descrição', type: 'localizedTextarea', required: true, wide: true },
            { key: 'features', label: 'Funcionalidades', type: 'localizedList', nullable: true, wide: true },
            { key: 'tools', label: 'Tecnologias', type: 'chips', wide: true },
            { key: 'codeUrl', label: 'Código (URL)', type: 'url', nullable: true },
            { key: 'demoUrl', label: 'Demo (URL)', type: 'url', nullable: true },
            { key: 'coverUrl', label: 'Capa', type: 'image', preset: 'cover', nullable: true },
            { key: 'featured', label: 'Destaque', type: 'boolean' },
            { key: 'visible', label: 'Visível no site', type: 'boolean' }
        ],
        empty: () => ({ name: { 'pt-BR': '', en: '' }, slug: '', role: { 'pt-BR': '', en: '' }, description: { 'pt-BR': '', en: '' }, features: null, tools: [], codeUrl: null, demoUrl: null, coverUrl: null, featured: false, visible: true })
    },
    'social-links': {
        key: 'social-links',
        path: '/api/admin/social-links',
        title: 'Links sociais',
        singular: 'link',
        columns: [
            { label: 'Rede', value: (r) => str(r['network']) },
            { label: 'URL', value: (r) => str(r['url']) },
            { label: 'Onde', value: (r) => [r['showInHero'] ? 'hero' : '', r['showInContact'] ? 'contato' : ''].filter(Boolean).join(', ') }
        ],
        fields: [
            { key: 'network', label: 'Rede', type: 'select', required: true, options: SOCIAL.map((v) => ({ value: v, label: v })) },
            { key: 'url', label: 'URL', type: 'text', required: true, hint: 'https://..., mailto:... ou tel:...' },
            { key: 'handle', label: 'Usuário exibido', type: 'text', nullable: true },
            { key: 'label', label: 'Rótulo', type: 'text', nullable: true },
            { key: 'showInHero', label: 'Mostrar no topo (hero)', type: 'boolean' },
            { key: 'showInContact', label: 'Mostrar no contato', type: 'boolean' },
            { key: 'visible', label: 'Visível no site', type: 'boolean' }
        ],
        empty: () => ({ network: 'GITHUB', url: '', handle: null, label: null, showInHero: false, showInContact: true, visible: true })
    }
};
