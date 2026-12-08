-- AlterTable
ALTER TABLE "Profile" ADD COLUMN     "resumePhotoUrl" TEXT;

-- Foto do currículo saiu da configuração "resume" e foi para o perfil
UPDATE "Profile" SET "resumePhotoUrl" = s."value"->>'photoUrl'
FROM "SiteSetting" s
WHERE s."key" = 'resume' AND "Profile"."id" = 1 AND "Profile"."resumePhotoUrl" IS NULL AND COALESCE(s."value"->>'photoUrl', '') <> '';
UPDATE "SiteSetting" SET "value" = "value" - 'photoUrl' WHERE "key" = 'resume';

-- =============================================================================
-- Site: formação acadêmica ganha seção própria ("academic"); a seção "education"
-- passa a ser "Cursos complementares". Só em bancos já populados (num banco novo
-- o seed cria as seções). Não mexe em rótulos personalizados no painel.
-- =============================================================================
UPDATE "Section" SET "labelKey" = 'app.menu.courses' WHERE "key" = 'education' AND "labelKey" = 'app.menu.education';
UPDATE "Section" SET "fileKey" = 'app.files.courses' WHERE "key" = 'education' AND "fileKey" = 'app.files.education';

UPDATE "Section" SET "order" = "order" + 1
WHERE "order" >= (SELECT "order" FROM "Section" WHERE "key" = 'education')
  AND NOT EXISTS (SELECT 1 FROM "Section" WHERE "key" = 'academic');

INSERT INTO "Section" ("key", "fileKey", "labelKey", "badge", "color", "language", "order", "visible", "updatedAt")
SELECT 'academic', 'app.files.academic', 'app.menu.academic', 'TOML', '#9c4221', 'TOML',
       (SELECT "order" - 1 FROM "Section" WHERE "key" = 'education'), true, CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM "Section" WHERE "key" = 'education')
ON CONFLICT ("key") DO NOTHING;
