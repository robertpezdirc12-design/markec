# BACKLOG — Primerjalni funkcionalni backlog MARKEC

Status: v0.1 · 18. 12. 2026 · Viri potrjeni 18. 12. 2026 (WebSearch, dejanske strani izdelkov)

Metodologija: proučili smo **samo resnične, preverjene reference** (glej `COMPETITIVE.md` — izmišljeni DeckPro Studio/FencingOS so bili odstranjeni). Funkcije so razvrščene v prioritete **P0** (nastavljen cilj razvoja, brez tega izdelek ne izpolnjuje vizije), **P1** (profesionalna kompletnost), **P2** (pozneje / diferenciacija). Vsaka postavka je vezana na eno od **5 obveznih konkurenčnih prednosti** in na fazo iz `PLAN.md`.

## 0. Preverjene reference (18. 12. 2026)

### TimberTech Deck Designer → referenca za CAD Studio
Potrjeno z dejansko stranjo (timbertech.com/design/deck-designer):
- 3D načrtovanje: drag & drop desk, prilagoditev dimenzij, predogled kombinacij barv v realističnem 3D.
- Celoten katalog proizvajalca znotraj orodja: deske, ograje, osvetlitev, podkonstrukcija (vse zbirke Advanced PVC in kompozit).
- 3 načini začetka: iz fotografije → urejljiva predloga, iz predlog planov, od začetka.
- Več shranjenih projektov na brezplačen račun, **primerjava ob designingov stransko (side-by-side)**, deljenje povezave do projekta s partnerjem/familijo.
- Vsak projekt generira **podrobno razčlenjen seznam materialov** (deske, pritrdila, sekcije ograje, dodatki), ki se prenese za ponudbo pri prodajalcu.
- Omejitev: **ni podprt na telefonih** (samo namizni brskalnik + tabli 8″+, iOS 17+ / Android 13+).
- Lasten disclaimer: plan je referenca za vizualizacijo, priporočajo pregled pri pooblaščenem inženirju/arhitektu — enaka smer kot naš `STATIC_ASSESSMENT_DISCLAIMER`.

### Eano Pro → referenca za Business Manager
Potrjeno z dejansko stranjo (eano.com/remodeling, App Store):
- All-in-one za izvajalce: generiranje leadov (CRM), upravljanje projektov, **fotodokumentacija**.
- Pretvorba kalkulacij v **profesionalne, strankam pripravljene ponudbe**.
- Pogodbeni prilogi s podrobnostmi obsega, **omilami (allowances)** in **plačilnimi razporedi**.
- iPad aplikacija (Eano Pro HD).

### ArcSite → referenca za Mobilni monter
Potrjeno z dejanskimi viri (arcsite.com, App Store, LinkedIn):
- Mobilni CAD na terenu: skiciranje tlorisov na mestu, brez namiznega CAD.
- Risba + cena v enem koraku: *»a drawing your customer can read and a price built from your own products«* — natančno naša smernica CAD → kosovnica → cena.
- Varnost: SOC 2 Type II, ISO/IEC 27001 (standard, ki mu težimo v fazi 5+).

FenceProTools: samo kot vir za odkrivanje dodatnih orodij, **ni** programska referenca.

## 1. Backlog po modulih

### A. CAD Studio (referenca: TimberTech)

| # | Postavka | Pri. | Prednost | Faza | Status |
|---|---|---|---|---|---|
| A1 | Parametrični generator terase/ograje s 1 mm natančnostjo | **P0** | 1 | 1 | ✅ jedro deluje (23 testov) |
| A2 | `rule_set` — verzionirana, potrjena konstrukcijska pravila z virom | **P0** | 2 | 1 | ✅ implementirano v jedro |
| A3 | Kosovnica (BOM) iz modela, s pravili odpada in ceniki | **P0** | 3, 4 | 1 | ✅ `buildBOM` + `calc-engine` |
| A4 | Optimizeacija razreza (nesting po standardnih palicah, kerf) | **P0** | 3 | 1 | ✅ `bom-nesting` (FFD, 7 testov) + **UI razrezni trakovi + tabela v ponudbi** |
| A5 | 2D urejevalnik z mm snapanjem, plastmi (SUBSTRUCTURE/SURFACE/…) | **P0** | 1 | 2 | ✅ **DOKONČANO — vseh 6 tipov** — `Editor2D`: robovi za vlečenje z mm poključanjem 1/10/100, žive mere, plasti (vklop/izklop), klik-inspektor; tlorisi (terasa, balkon, nadstrešek) in elevacije (ograja, fasada, stopnice; `flipY`, tla spodaj, `groupBy="kind"`); stopnice samo višina (`editableX={false}`); geometria iz istih projekcij kot DXF |
| A6 | 3D predogled (barve po ElementKind, rotacija kamere) | **P1** | 1 | 2 | ✅ **DOKONČANO** — `Model3DView`: ortografska 3D projekcija na canvas brez novih odvisnosti, barve po ElementKind (13 vrst), orbit z vlečenjem (yaw/pitch), kolešček za zoom, prednastavitve izometrijsko/zgoraj/spredaj, slikarjev algoritem globin, vžigan v vseh 6 estimatorjih; shemski prikaz (2D + DXF ostaneta tehnični vir) |
| A7 | Predloge konstrukcij (start iz predloge, urejljive) | **P1** | 1 | 2 | ✅ **DOKONČANO** — `templateStore` (12 sistemskih predlog, 2 na tip + uporabniške v localStorage `markec.templates.v1`, cap 20) in `TemplateBar` v vseh 6 estimatorjih: uporabi predlogo / shrani trenutne parametre / izbriši; nalaganje prek skupne `handleProjectLoad` (ista pot kot projekti), parametri ostanejo urejljivi |
| A8 | Primerjava variant side-by-side (razporeditve, profili) | P1 | 1 | 3 | 🔲 |
| A9 | Katalog proizvajalca znotraj orodja (profili + navodila v `rule_set.manufacturerNotes`) | P1 | 2 | 2 | 🔲 |
| A10 | Štopnice (stopnice), fasade, balkoni, nadstreški — novi parametrični tipi | P1 | 1–4 | 3 | ✅ **DOKONČANO** — šest tipov end-to-end: terasa, ograja, stopnice, fasade, balkoni, nadstreški (jedro + projekcija + DXF + ponudba + delovni nalog + persistenca; pravila SI-D1/O1/O2/S1/F1/B1/N1) |
| A11 | Izvoz DXF po plasteh; PDF ponudba + risba (Playwright headless) | **P0** | 4 | 2 | 🔲 §5.6 arhitekture |
| A12 | Izvoz DWG (po DXF, kasneje) | P2 | 4 | 5 | 🔲 |

### B. Business Manager (referenca: Eano Pro)

| # | Postavka | Pri. | Prednost | Faza | Status |
|---|---|---|---|---|---|
| B1 | CRM: leadi → poizvedbe (enotna baza, tenant_id) | **P0** | 5 | 2 | 🔲 čaka cloud |
| B2 | Objekti + meritve (dejansko izmerjen objekt = izhodišče) | **P0** | 4 | 2 | 🔲 |
| B3 | Pretvorba kalkulacije → profesionalna ponudba (PDF, logo, objekt) | **P0** | 4 | 3 | ✅ vzorec deluje: risba + kosovnica + izračun + rule_set citat + tisk v PDF |
| B4 | Plačilni razporedi + omile (allowances) v ponudbi/pogodbi | P1 | 5 | 3 | 🔲 (vzorec Eano Pro) |
| B5 | Delovni nalog za monterja (iz kosovnice + razreza) | **P0** | 4 | 4 | ✅ vzorec deluje: koraki montaže + seznam rezov + kosovnica, brez cen + **interaktivni preveritveni seznam z opombami (persistenca)**; C3 tok čaka fazo 4 |
| B8 | Dashboard s KPI (4 kartice, vzorčni podatki) | P1 | 5 | 2 | ✅ vzorec v web appu |
| D8 | **Lokalna projektna persistenca** (localStorage + izvoz/uvoz JSON, shema = bodoča tabelo projects) | P1 | 5 | 2 | ✅ `project.ts` + ProjectBar |
| B6 | Fotodokumentacija na projektu | P1 | 5 | 4 | 🔲 |
| B7 | Računi + arhiv (statusni stroj projekta §3.3) | **P0** | 5 | 4 | 🔲 |
| B8 | Dashboard s KPI (4 kartice, vzorčni podatki) | P1 | 5 | 2 | ✅ vzorec v web appu |

### C. Mobilni monter (referenca: ArcSite)

| # | Postavka | Pri. | Prednost | Faza | Status |
|---|---|---|---|---|---|
| C1 | Pregled delovnega naloga na telefonu (koraki montaže iz BOM) | **P0** | 4, 5 | 4 | 🔲 |
| C2 | Terensko skiciranje/mere → popravek modela (ArcSite vzorec: risba + cena v enem) | P1 | 1 | 4 | 🔲 |
| C3 | **Potrditveni tok**: monter potrdi/obje idejo → šele nato posodobitev CAD/ponudbe | **P0** | 5 | 4 | 🔲 obvezno po specifikaciji |
| C4 | Offline načrt + sinhronizacija (§7.3) | P1 | 5 | 4 | 🔲 |
| C5 | Fotografiranje napredka, vezava na korak montaže | P1 | 5 | 4 | 🔲 |

### D. Platforma (prečno)

| # | Postavka | Pri. | Prednost | Faza | Status |
|---|---|---|---|---|---|
| D1 | Več-tenanstvo (tenant_id povsod, tenants/tenant_settings) | **P0** | 5 | 2 | 🔲 čaka cloud (blokada) |
| D2 | SSO Google/Microsoft (OIDC `/auth/sso/*`) + RBAC (5 vlog) | **P0** | 5 | 2 | 🔲 §4.1.1, §8.1 |
| D3 | Ročni cenik (brez CSV/API) z `updated_by` sledljivostjo | **P0** | 2 | 2 | 🔲 odločitev C |
| D4 | Ročni DDV/valuta/marža po tenantu (privzeto 22 %/EUR, ne hardcoded) | **P0** | 2 | 2 | ✅ `calc-engine` (testiran GBP/8 %) |
| D5 | Upravljanje `rule_set` v UI (ustvari, verzionira, pošlje v potrditev odgovorni osebi) | **P0** | 2 | 2 | ✅ **DOKONČANO (lokalni del)** — zavihek »Pravila«: sistemski seti samo za branje + seti po meri (ustvari/uredi/izbriši/uvozi/izvozi JSON), validacija (id ≤ 8 znakov, ISO datum, pravila z mejami), potrditev (Potrdil / NEPOTRJEN), vsi estimatorji berejo sistemske + sete po meri (`allRuleSets()`); preostanek (pošiljanje v potrditev, veriga odobritve) čaka bazo (#2/#3) |
| D6 | Snapshot vsake kalkulacije (cene + pravila + rule_set zamrznjeni) | **P0** | 2 | 2 | ✅ **DOKONČANO (lokalni del)** — gumb »Zamrzni kalkulacijo« v vseh 6 estimatorjih + zavihek »Snapshoti« (pregled ponudbe/kosovnice, izvoz/uvoz JSON, brisanje); zamrznjeni: cene + odpad (v BOM), DDV/marža/valuta (v Quote), kopija rule_set, vhodi in delovne nastavitve; shramba `markec.snapshots.v1` (cap 50) 1:1 z bodočo tabelo |
| D7 | Uvoz/import starih podatkov, gamljenje | P2 | 5 | 5 | 🔲 |

## 2. Kako backlog vezujemo na 5 prednosti

1. **WPC CAD z 1 mm** → A1, A5, A6, A10 (celoten parametrični nabor tipov).
2. **Avtomatski izračuni po pravilih proizvajalca** → A2, A9, D5, D6 (`rule_set` + snapshot).
3. **Optimizacija razreza in odpadka** → A4, A3, D3 (waste_rules ločeno od rule_set).
4. **CAD → kosovnica → kalkulacija → ponudba → montaža** → A3, B2, B3, B5, C1, C3 (ena nesprekinjena veriga).
5. **Enotna platforma (pisarna, stranka, monter, direktor)** → B1, B7, D1, D2, C1–C5.

**Merilo za P0:** vsaka postavka P0 je potrebna, da veriga *izmerjen objekt → pravilna konstrukcija → material → cena → ponudba → izvedbeni nalog* deluje brez ročnega poseganja vnesnjivega v Excel. Dokler katera od P0 manjka, MARKEC še ni izdelek, ampak orodje.

## 3. Naslednji izvedbeni red (lokalno, brez odvisnosti od oblaka)

| Vrstni red | Kaj | Zakaj zdaj |
|---|---|---|
| 1 | ✅ rule_set v jedru (A2) | gotovo |
| 2 | UI: rule_set izbira + prikaz warningov s citati + disclaimer (D5 delno, A9) | lokalno izvedljivo takoj |
| 3 | UI: profesionalni prikaz ponudbe (B3 vzorec, HTML→tisk) | lokalno izvedljivo |
| 4 | 2D platnena risba v brskalniku (Canvas, plasti) — temelj A5/A11 | lokalno izvedljivo |
| 5 | DMF/DXF izvoz (A11) | knjižnica, lokalno |
| 6 | Vse, kar rabi bazo (B1, B2, D1, D2) | **blokirano** na Freebuff cloud-service — nadaljujemo takoj, ko uporabnik sproži ponoven poskus aktivacije |
