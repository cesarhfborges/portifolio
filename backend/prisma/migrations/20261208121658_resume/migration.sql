-- CreateEnum
CREATE TYPE "EducationKind" AS ENUM ('ACADEMIC', 'COURSE', 'CERTIFICATION', 'OTHER');

-- AlterTable
ALTER TABLE "Education" ADD COLUMN     "kind" "EducationKind" NOT NULL DEFAULT 'COURSE',
ADD COLUMN     "showInResume" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "Experience" ADD COLUMN     "highlights" JSONB,
ADD COLUMN     "showInResume" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "Profile" ADD COLUMN     "fullName" TEXT,
ADD COLUMN     "gender" JSONB,
ADD COLUMN     "resumeExtra" JSONB,
ADD COLUMN     "resumeSummary" JSONB;

-- AlterTable
ALTER TABLE "SocialLink" ADD COLUMN     "showInResume" BOOLEAN NOT NULL DEFAULT false;

-- =============================================================================
-- Dados do currículo (modelo em docs/curriculo/modelo-curriculo.pdf).
-- Só roda em bancos que JÁ têm conteúdo (perfil existe): num banco novo as
-- migrations rodam antes do seed, e é o seed (prisma/seed-data) que preenche.
-- Nunca sobrescreve o que já estiver preenchido.
-- =============================================================================

UPDATE "Profile" SET
  "fullName" = COALESCE("fullName", 'César Henrique Ferreira Borges'),
  "gender" = COALESCE("gender", '{"pt-BR": "Masculino", "en": "Male"}'::jsonb),
  "resumeSummary" = COALESCE("resumeSummary", jsonb_build_object(
    'pt-BR', 'Como profissional na área de TI adquiri experiência em desenvolvimento de software e sistemas em linguagens Java, PHP, Python, JavaScript/TypeScript, Dart, C++, VBScript, Pascal, bancos de dados Oracle, MySQL, MSSQL, SQLite, Firebase, Node, desenvolvimento de aplicativos Android, experiência em frameworks: Laravel 5.8+, Yii2, PHP-Slim, Zend 2, Angular 6+, Vue, Ionic, React, frameworks visuais Bootstrap 3-4, Materialize, PrimeNG, PrimeFaces, Nebular, além de conhecimento e experiência usando responsividade.',
    'en', 'As an IT professional I have gained experience in software and systems development with Java, PHP, Python, JavaScript/TypeScript, Dart, C++, VBScript, Pascal, databases such as Oracle, MySQL, MSSQL, SQLite and Firebase, Node, Android app development, frameworks such as Laravel 5.8+, Yii2, PHP-Slim, Zend 2, Angular 6+, Vue, Ionic and React, UI frameworks Bootstrap 3-4, Materialize, PrimeNG, PrimeFaces and Nebular, as well as knowledge and experience with responsive design.')),
  "resumeExtra" = COALESCE("resumeExtra", jsonb_build_object(
    'pt-BR', 'GSuite, Social Login (Facebook, Google, Git), Telegram, TOTVS RM API SOAP e estrutura de banco, SpCom API, SendGrid API, Zabbix API, Pusher, sockets, upload, sistemas legados em Delphi e C#, DB2, Java.',
    'en', 'GSuite, Social Login (Facebook, Google, Git), Telegram, TOTVS RM SOAP API and database structure, SpCom API, SendGrid API, Zabbix API, Pusher, sockets, upload, legacy systems in Delphi and C#, DB2, Java.'))
WHERE "id" = 1;

UPDATE "SocialLink" SET "showInResume" = true WHERE "network" IN ('GITHUB', 'LINKEDIN');

UPDATE "Experience" SET "highlights" = '{"pt-BR": ["Linguagens: Java 8 e 11 (Spring Boot, Quarkus), TypeScript (Angular, React), JavaScript.", "API/WebService: REST, operações bancárias.", "Frameworks visuais: Bootstrap, Material, PrimeNG, Nebular e interna."], "en": ["Languages: Java 8 and 11 (Spring Boot, Quarkus), TypeScript (Angular, React), JavaScript.", "API/WebService: REST, banking operations.", "UI frameworks: Bootstrap, Material, PrimeNG, Nebular and in-house."]}'::jsonb
WHERE "highlights" IS NULL AND "company" ILIKE 'CooperSystem%';

UPDATE "Experience" SET "highlights" = '{"pt-BR": ["Linguagens: PHP 5 a 7.4 (Laravel, Lumen), TypeScript (Angular, Vue, Ionic, React Native), JavaScript/jQuery, Node.", "API/WebService: REST/RESTful, SOAP, JSON.", "Frameworks visuais: Bootstrap, Material, PrimeNG, Nebular, Argon, Paper.", "DB: SQL Server, MySQL, Oracle."], "en": ["Languages: PHP 5 to 7.4 (Laravel, Lumen), TypeScript (Angular, Vue, Ionic, React Native), JavaScript/jQuery, Node.", "API/WebService: REST/RESTful, SOAP, JSON.", "UI frameworks: Bootstrap, Material, PrimeNG, Nebular, Argon, Paper.", "DB: SQL Server, MySQL, Oracle."]}'::jsonb
WHERE "highlights" IS NULL AND "company" ILIKE 'Brasal%';

UPDATE "Experience" SET "highlights" = '{"pt-BR": ["Linguagens: PHP 5 e 7.4 (Laravel, Yii2), TypeScript (Angular, Vue, Ionic), JavaScript/jQuery, Python.", "API/WebService: REST, SOAP, integrações (TOTVS, Cielo, SPCOM, Google).", "Frameworks visuais: Bootstrap, Material, PrimeFaces.", "DB: SQL Server, MySQL."], "en": ["Languages: PHP 5 and 7.4 (Laravel, Yii2), TypeScript (Angular, Vue, Ionic), JavaScript/jQuery, Python.", "API/WebService: REST, SOAP, integrations (TOTVS, Cielo, SPCOM, Google).", "UI frameworks: Bootstrap, Material, PrimeFaces.", "DB: SQL Server, MySQL."]}'::jsonb
WHERE "highlights" IS NULL AND "company" ILIKE '%CNEC%';

UPDATE "Experience" SET "highlights" = '{"pt-BR": ["Linguagens: PHP 5 (Laravel, PHP-Slim), JavaScript/jQuery.", "API/WebService: REST, SOAP, integrações (TOTVS, LDAP).", "DB: SQL Server, MySQL."], "en": ["Languages: PHP 5 (Laravel, PHP-Slim), JavaScript/jQuery.", "API/WebService: REST, SOAP, integrations (TOTVS, LDAP).", "DB: SQL Server, MySQL."]}'::jsonb
WHERE "highlights" IS NULL AND "company" ILIKE 'Sebrae%';

UPDATE "Experience" SET "highlights" = '{"pt-BR": ["Tecnologias: PHP 7+ (Laravel, PHP-Slim), TypeScript (Angular, Vue, Ionic, React), JavaScript/jQuery, Python, Pascal.", "API/WebService: REST, SOAP, integrações (TOTVS, SendGrid, Sophos Firewall, LDAP, Google, Facebook).", "DB: SQL Server, MySQL, MongoDB, Firebase."], "en": ["Technologies: PHP 7+ (Laravel, PHP-Slim), TypeScript (Angular, Vue, Ionic, React), JavaScript/jQuery, Python, Pascal.", "API/WebService: REST, SOAP, integrations (TOTVS, SendGrid, Sophos Firewall, LDAP, Google, Facebook).", "DB: SQL Server, MySQL, MongoDB, Firebase."]}'::jsonb
WHERE "highlights" IS NULL AND "company" ILIKE 'SdRedes%';

UPDATE "Experience" SET "highlights" = '{"pt-BR": ["Linguagens: PHP 5+ (PHP-Slim, Yii2), TypeScript (Angular), JavaScript/jQuery.", "API/WebService: REST, SOAP, integração (Cigam ERP).", "Frameworks visuais: Bootstrap, Material.", "DB: SQL Server, MySQL, Oracle XE, SQLite (MS Access em algumas situações)."], "en": ["Languages: PHP 5+ (PHP-Slim, Yii2), TypeScript (Angular), JavaScript/jQuery.", "API/WebService: REST, SOAP, integration (Cigam ERP).", "UI frameworks: Bootstrap, Material.", "DB: SQL Server, MySQL, Oracle XE, SQLite (MS Access in some cases)."]}'::jsonb
WHERE "highlights" IS NULL AND ("company" ILIKE '%PlatoFlex%' OR "company" ILIKE '%Recope%');

-- Formação acadêmica, certificações e outras capacitações (o que existia eram só cursos)
INSERT INTO "Education" ("id", "title", "institution", "period", "topics", "certificateUrl", "kind", "showInResume", "order", "visible", "updatedAt")
SELECT gen_random_uuid(), v.title::jsonb, v.institution, v.period, '{"pt-BR": [], "en": []}'::jsonb, NULL, v.kind::"EducationKind", true,
       (SELECT COALESCE(MAX("order"), -1) FROM "Education") + v.ord, true, CURRENT_TIMESTAMP
FROM (VALUES
  ('{"pt-BR": "Ensino Médio", "en": "High School"}', 'CEPED', '', 'ACADEMIC', 1),
  ('{"pt-BR": "Sistemas de Informação (8º semestre)", "en": "Information Systems (8th semester)"}', 'Estácio de Sá', '', 'ACADEMIC', 2),
  ('{"pt-BR": "Certified Engineer 2017 - PHP", "en": "Certified Engineer 2017 - PHP"}', 'Zend', '2017', 'CERTIFICATION', 3),
  ('{"pt-BR": "Certificação Karoo", "en": "Karoo Certification"}', 'AlterData', '', 'CERTIFICATION', 4),
  ('{"pt-BR": "Certificação de Suporte", "en": "Support Certification"}', 'AlterData', '', 'CERTIFICATION', 5),
  ('{"pt-BR": "Curso Técnico de Montagem e Manutenção de Microcomputadores", "en": "Technical Course in Computer Assembly and Maintenance"}', 'SENAC DF', '', 'OTHER', 6),
  ('{"pt-BR": "Curso Técnico de Manutenção de Notebooks e Placas em Geral", "en": "Technical Course in Notebook and Board Maintenance"}', 'CAPACITA TI', '', 'OTHER', 7),
  ('{"pt-BR": "Dark Mira PHP", "en": "Dark Mira PHP"}', 'Dark Mira', '', 'OTHER', 8)
) AS v(title, institution, period, kind, ord)
WHERE EXISTS (SELECT 1 FROM "Profile" WHERE "id" = 1)
  AND NOT EXISTS (SELECT 1 FROM "Education" WHERE "kind" <> 'COURSE');
