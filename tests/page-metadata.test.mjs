import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../lib/page-metadata.ts", import.meta.url), "utf8");

const approvedHubTitles = [
  "Partidos de Ben Brereton Díaz | ¿Jugó Ben?",
  "Estadísticas de Ben Brereton Díaz | ¿Jugó Ben?",
  "Preguntas sobre Ben Brereton Díaz | ¿Jugó Ben?",
  "Sobre Ben Brereton Díaz | ¿Jugó Ben?",
  "Política de Privacidad | ¿Jugó Ben?",
  "Ben Brereton Díaz Matches & Results | Did Ben Play?",
  "Ben Brereton Díaz Stats & Minutes | Did Ben Play?",
  "Ben Brereton Díaz FAQ | Did Ben Play?",
  "About Ben Brereton Díaz | Did Ben Play?",
  "Privacy Policy | Did Ben Play?"
];

test("hub pages use the approved document titles as absolute metadata", () => {
  for (const title of approvedHubTitles) {
    assert.match(source, new RegExp(`title: ${JSON.stringify(title)}`));
  }

  assert.match(source, /absoluteTitle: true/);
  assert.match(source, /title: absoluteTitle \? \{ absolute: title \} : title/);
});

test("homepage and match detail title sources stay unchanged", () => {
  const spanishHome = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");
  const englishHome = readFileSync(new URL("../app/en-uk/page.tsx", import.meta.url), "utf8");
  const spanishMatch = readFileSync(new URL("../app/matches/[slug]/page.tsx", import.meta.url), "utf8");
  const englishMatch = readFileSync(new URL("../app/en-uk/matches/[slug]/page.tsx", import.meta.url), "utf8");

  assert.match(spanishHome, /title: \{ absolute: "¿Jugó Ben Brereton Díaz\?" \}/);
  assert.match(englishHome, /title: \{ absolute: "Did Ben Brereton Díaz play\?" \}/);
  assert.match(spanishMatch, /title: `¿Jugó Ben\? \$\{match\.played \? "Sí" : "No"\} – \$\{display\.home\} vs \$\{display\.away\}`/);
  assert.match(englishMatch, /title: `Did Ben play\? \$\{match\.played \? "Yes" : "No"\} – \$\{display\.home\} vs \$\{display\.away\}`/);
});

test("English homepage canonicals omit the trailing slash", () => {
  const englishHome = readFileSync(new URL("../app/en-uk/page.tsx", import.meta.url), "utf8");
  const spanishHome = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");
  const metadata = readFileSync(new URL("../lib/page-metadata.ts", import.meta.url), "utf8");
  const sitemap = readFileSync(new URL("../app/sitemap.ts", import.meta.url), "utf8");

  assert.match(englishHome, /canonical: "\/en-uk"/);
  assert.match(englishHome, /"en-GB": "\/en-uk"/);
  assert.match(spanishHome, /"en-GB": "\/en-uk"/);
  assert.match(metadata, /spanishPath === "\/" \? "\/en-uk"/);
  assert.match(metadata, /path\.replace\(\/\^\\\/en-uk\/, ""\)/);
  assert.doesNotMatch(englishHome, /["'`]\/en-uk\/["'`]/);
  assert.doesNotMatch(sitemap, /["'`]\/en-uk\/["'`]/);
  assert.match(sitemap, /BEN_ENGLISH_HOME_PATH/);
});
