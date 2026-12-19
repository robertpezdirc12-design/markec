# Markec — Podroben arhitekturni dokument

**Verzija:** 0.3 (s potrjenimi odločitvami o okolju)
**Datum:** 18. 12. 2026
**Nasleduje:** `docs/PLAN.md` (strateški načrt)
**Status:** Odločitve o okolju potrjene; pripravljen za začetek faze 1

---

## 0. Vodilne odločitve (baked-in)

| Odločitev | Izbor | Posledica v arhitekturi |
|---|---|---|
| **A — Obseg CAD** | **Samo WPC** (terase, ograje, stopnice, fasade, balkoni, nadstreški) | Parametren jedro je **WPC-specifičen**, vendar z **abstrakcijo materiala**, ki omogoča poznejši nadgrad (les, aluminij, kovina) brez ponovne izdelave jedra |
| **B — Uporabniki** | **Vsi 4**: pisarna (projektant), stranka, monter, direktor | RBAC s **4 vlogami**; portal stranke in mobilna aplikacija za monterja sta ločena dostopa do **iste** baze |
| **C — Cenovni vir** | **Ročni vnos cennika** (brez uvoza CSV/API) | `material_prices` se vzdržuje prek **admin UI** (modul Settings); ni import pipeline-a; cene so `numeric` s poljem `currency` |
| **D — DDV / valuta** | **Ročno nastavljivo** (privzeto `22 % / EUR`, ni hardkodirano) | `vat_pct` in `currency` sta **polji na nivoju tenanta** (ne konstanta); vsaka kalkulacija bere iz nastavitve tenanta |
| **E — Model** | **SaaS, več tenančev** | Vsaka podatkovna tabela nosi `tenant_id`; izolacija po tenantu; RBAC + tenancy sta obvezna na vsak endpoint |
| **F — Auth** | **SSO (Google / Microsoft)** | **OIDC** prek `Google` in `Microsoft` IdP; lastni žetoni (JWT + refresh); ni lokalnih gesel za SSO uporabnike; `password_hash` služi le za fallback |
| **G — Hosting** | **Freebuff `cloud-service`** | Baza (Postgres), hramba (datoteke/S3), uporabniška avtentikacija in **ključ-free klici velikih modelov** — vse prek `cloud-service`; brez lastnega infra |

> **Zavestna omejitev:** To ni splošni ERP. Namenita platforma za **izdelavo in montažo konstrukcij po meri**. Arhitektura je modularna: CAD lahko razvijemo neodvisno, ker vse deli delijo eno bazo in eno identiteto.

> **Posledice potrjenih odločitev (vsaka vpliva na shemo in API):**
> - **SaaS / tenancy** → vsaka tabela dobi `tenant_id` (videti v §3.2); vsak zahtevek nosi tenantski sklop zaupanja.
> - **SSO** → `users.sso_provider` + `sso_subject`; `password_hash` postane izbirno; prijava gre prek OIDC tokov (§4.1).
> - **Ročni cenik** → modul `Settings` dobi UI za vzdrževanje cennikov (CRUD `/profiles/{id}/prices`); ni integracije zunanjih cenikov.
> - **Nastavljiv DDV/valuta** → `tenant_settings` (vat, valuta, privzeta marža); `quote` bere te vrednosti ob izračunu in jih shranjuje kot snapshot.
> - **Freebuff `cloud-service`** → brez lastnega Postgres/Infra; `cloud-service` zagotovi bazo, hrambo, avtentikacijo in klice LLM. To preprosti `infra/` sloj na nastavitev `cloud-service`.

---

## 1. Arhitektura sistema

### 1.1 Zlogaj nivoja (C4 L1 → L2)

**L1 — Kontekst**
```
[Stranka]      [Pisarna/Projektant]      [Monter]      [Direktor]
    \              |                        |              |
     |  SSO: [Google]  [Microsoft]          (OIDC IdP)
     +----------------------------------------------------+
                                  Markec Platforma
            (Web PWA + Mobilna aplikacija + API + Baza, SaaS / več tenančev)
```

**L2 — Kontejnerji**
```
┌─────────────────────────────────────────────────────────────────────┐
│                            Markec Platforma                         │
│  ┌──────────────┐ ┌──────────────────┐ ┌─────────────────────────┐ │
│  │ Web PWA      │ │ Mobilna aplikac. │ │ Izvozni pipeline        │ │
│  │ (Business +  │ │ (monter,        │ │ DXF · PDF · DWG        │ │
│  │  CAD Studio) │ │  offline-first)  │ │ (headless renderer)    │ │
│  └──────┬───────┘ └────────┬─────────┘ └───────────┬─────────────┘ │
│         │                  │                        │               │
│         └──────────────┬──────────────────────────────┘              │
│                        │  REST + WebSocket                          │
│                        │  (SSO: OIDC Google / Microsoft)            │
│              ┌─────────▼──────────────────────────────┐             │
│              │            API gateway                 │             │
│              │            (tenantsko avtomatizirano)   │             │
│              └─────────┬──────────────────────────────┘             │
│   ┌──────────────┬─────┴───────┬───────────────┬─────────────┐      │
│   │ Business Mgr │  CAD engine │  Calc engine │  Sync worker │      │
│   │ (module)     │  (param.)   │  (pravila)    │  (offline)  │      │
│   └──────┬───────┴──────┬──────┴──────┬────────┴───────┬─────┘      │
│          └───────────────┴──────────────┴───────────────┘            │
│                    ┌──────────────────────────────┐                  │
│                    │  Freebuff cloud-service      │                  │
│                    │  (Baza Postgres · Hramba/    │                  │
│                    │   S3 · Auth · LLM-klici)     │                  │
│                    └──────────────────────────────┘                  │
└─────────────────────────────────────────────────────────────────────┘
```

### 1.2 Načela
1. **Ena baza, ena identiteta.** Vsi moduli delijo sklop `identity` (uporabniki, vloge, pravila) in `projects` jedro.
2. **Moduli se povezujejo z vmesniki + dogodki**, ne z neposrednim klicem notranjosti. (Razlog: neodvisen razvoj CAD.)
3. **Event-log** za vsak prehod stanja projekta → popolna sledljivost in Undo na ravni podatkov.
4. **WPC-specifično jedro z materialno abstrakcijo** → poznejši nadgrad brez ponovne izdelave.
5. **Več-tenantski SaaS (obvezno):** vsaka entiteta nosi `tenant_id`; vsak zahtevek se obravnava znotraj tenanta; izolacija podatkov in pravil je na ravni baze (poslovna pravila) in API (RBAC).
6. **Identiteta prek SSO (OIDC):** Google in Microsoft sta IdP; platforma ne upravlja lastnih gesel za SSO uporabnike.
7. **Infrastrukturno samostojnost na `cloud-service`:** baza, hramba, avtentikacija in LLM so odvisni le od Freebuff `cloud-service` — ni lastnega infra sloja.

---

## 2. Razčlenitev modulov & mejice

Vsak modul ima **natančno javni vmesnik** (interface) — ostalo je notranje.

| Modul | Javni vmesnik (izvede) | Javni vmesnik (poroča) |
|---|---|---|
| **Core / Identity** | `register()`, `auth()`, `rbac.check()`, `tenants` | `user.verified`, `role.changed` |
| **CRM** | `stranka CRUD`, `kontakt`, `uvrščanje` | `stranka.updated` |
| **Inquiries** | `povpraševanje.create/assign`, `poveži → projekt` | `inquiry.created/accepted` |
| **Measurements** | `vnos mer`, `foto`, `potrdi` | `measurements.confirmed` *(blokira osvežitev CAD)* |
| **Projects** | `projekt.status`, `projekt.assign` | `project.status_changed` |
| **CAD Studio** | `model.create/update/parametrize`, `autoPlace()`, `bom.generate()`, `export(dxf/pdf/dwg)` | `model.recomputed`, `bom.generated`, `model.exported` |
| **Calc Engine** | `quote.calculate(bom, rules)` → cena | `quote.ready` |
| **Ponudbe** | `ponudba.create(quote)`, `pdf`, `pošlji`, `status` | `ponudba.sent/accepted` |
| **Orders / Nalogi** | `naročilo.create`, `nalog.create(assign monter)` | `nalog.assigned/done` |
| **Material / Skladišče** | `katalog`, `zaloga`, `nabava` | `stock.low` |
| **Crews / Monterji** | `ekipe`, `obremenitev`, `dodelitev` | `crew.updated` |
| **Invoices / Docs** | `račun.create(naročilo)`, `arhiv` | `invoice.issued` |
| **Reports** | `prodaja`, `marža`, `napolnjenost`, `zaloga`, `pipeline` | — |
| **Mobile (monter)** | `sync.push/pull`, `vnos terena`, `foto`, `status` | `terrain.updated` |
| **Settings** | `kalkulacijska pravila`, `cenniki`, `DDV`, `RBAC` | `rules.changed` → ponovni izračun |

**Mejica (ključna):** `CAD Studio` **vede** `Measurements` in `Material`, vendar **ne** `Ponudbe` neposredno — komunicira prek dogodkov (`model.recomputed` → Calc Engine → `quote.ready`). Tako CAD ostane splošen in ponovno uporabljiv.

---

## 3. Model podatkov (ERD + shema)

### 3.1 Entitete & razmerja (skupaj)
```
User ─< Role (RBAC)
Stranka ─< Inquiry ─< Measurement
Inquiry ─< Project 1─1 CADModel ─< Element ─< Profile
CADModel ─< BOM ─< BOMLine ; BOM ─< NestingPlan
Project ─< Quote ─< Offer ─< Order
Order ─< WorkOrder >─ Crew ─< Installer
Order ─< Invoice ; Order ─< Document
Profile ─< MaterialPrice (po proizvajalcu) ; Profile ─< WasteRule
Event (append-only audit trail) ─ vsaka entiteta
```

### 3.2 Ključne tabele (DDL, skodirano)

```sql
-- ================= TENANCY (SaaS) =================
CREATE TABLE tenants (
  id             uuid PK,
  name           text NOT NULL,
  slug           text UNIQUE,        -- za SSO domenski matching
  active         boolean DEFAULT true,
  created_at     timestamptz
);

-- TENANT-NAVZEMNE NASTAVITVE (DDV / valuta / marža = ročno nastavljivo)
CREATE TABLE tenant_settings (
  tenant_id      uuid REFERENCES tenants,
  currency       char(3) DEFAULT 'EUR',   -- privzeto EUR, nastavljivo
  vat_pct        numeric(5,2) DEFAULT 22, -- privzeto 22 %, nastavljivo
  default_margin_pct numeric(5,2) DEFAULT 18,
  PRIMARY KEY (tenant_id)
);

-- IDENTITETO / RBAC (SSO: Google / Microsoft)
CREATE TABLE users (
  id            uuid PK,
  tenant_id     uuid NOT NULL REFERENCES tenants,   -- vsak uporabnik pripada tenantu
  email         text NOT NULL,
  name          text,
  sso_provider  text,          -- 'google' | 'microsoft' | 'password' (fallback)
  sso_subject   text,          -- pod subject od IdP (unikaten)
  password_hash text,          -- izbirno; samo za fallback (ne SSO)
  role          user_role,     -- PROJECT_OFFICE | CLIENT | INSTALLER | DIRECTOR | ADMIN
  active        boolean DEFAULT true,
  created_at    timestamptz,
  UNIQUE (tenant_id, sso_provider, sso_subject)   -- SSO identiteta je vezana na tenanta
);

-- STRANKE
CREATE TABLE clients (
  id          uuid PK,
  tenant_id   uuid NOT NULL REFERENCES tenants,
  name        text NOT NULL,
  contact     jsonb,             -- telefoni, e-pošte, naslov
  tags        text[],
  created_at  timestamptz
);

-- POVPRAŠEVANJA
CREATE TABLE inquiries (
  id            uuid PK,
  tenant_id     uuid NOT NULL REFERENCES tenants,
  client_id     uuid REFERENCES clients,
  description   text,
  desired_dims  jsonb,          -- želene mere (npr. terase)
  photos        text[],        -- S3 ključi
  status        inquiry_status, -- NEW|CONTACTED|MEASURED|PROJECTED|QUOTED|ORDERED|CLOSED
  created_at    timestamptz
);

-- MERITVE (vnos na terenu)
CREATE TABLE measurements (
  id            uuid PK,
  tenant_id     uuid NOT NULL REFERENCES tenants,
  project_id    uuid REFERENCES projects,
  point_label   text,           -- "kotni steber A"
  value_mm      numeric(10,1), -- točno na mm
  photo         text,
  confirmed     boolean DEFAULT false,   -- ključno: blokira osvežitev CAD
  confirmed_by  uuid REFERENCES users,
  taken_by      uuid REFERENCES users,   -- monter
  taken_at      timestamptz
);

-- PROJEKTI
CREATE TABLE projects (
  id            uuid PK,
  tenant_id     uuid NOT NULL REFERENCES tenants,
  code          text,           -- unikat v okviru tenanta
  client_id     uuid,
  inquiry_id    uuid,
  status        project_status,
  assignee_id   uuid,          -- projektant
  due_at        timestamptz
  version       int,            -- verzija modela (za zgodovino)
  UNIQUE (tenant_id, code)
);

-- CAD MODEL
CREATE TABLE cad_model (
  id            uuid PK,
  tenant_id     uuid NOT NULL REFERENCES tenants,
  project_id    uuid UNIQUE,
  param_spec    jsonb,          -- parametren opis (dolžine, razmiki, tip konstrukcije)
  geometry      jsonb,          -- geometrija (elementi, koordinate v mm)
  layers        jsonb,          -- definicija plasti
  revision      int,
  updated_at    timestamptz
);

-- ELEMENTI (deska, nosilec, steber, vijak, zaključni profil …)
CREATE TABLE element (
  id           uuid PK,
  tenant_id    uuid NOT NULL REFERENCES tenants,
  model_id     uuid REFERENCES cad_model,
  layer        text,
  kind         element_kind,   -- DECK|JOIST|POST|RAIL|FASTENER|FINISH|…
  profile_id   uuid REFERENCES profiles,
  dims_mm      numeric(10,1)[3],  -- (dolžina, širina, višina)
  position_mm  numeric(10,1)[3],
  rotation     jsonb,
  qty          int
);

-- KATALOG PROFILOV / MATERIALA (po tenantu — vsak tenant ima svoj katalog)
CREATE TABLE profiles (
  id           uuid PK,
  tenant_id    uuid NOT NULL REFERENCES tenants,
  code         text,
  name         text,
  section_mm   jsonb,         -- presjek (npr. 14×90, 21×45)
  material     text,          -- WPC | HPL | ALU | STEEL (priprava na širitev)
  length_std_mm int,
  weight_kg_m  numeric(6,3),
  active       boolean
);

-- CENIKI PO PROIZVAJALCU — **ROČNI VNOS** (admin UI), z valutno oznako
CREATE TABLE material_prices (
  id           uuid PK,
  tenant_id    uuid NOT NULL REFERENCES tenants,
  profile_id   uuid,
  provider     text,
  price_value  numeric(12,4), -- vrednost (m² ali kos), nastavitvi z currency
  price_unit   price_unit,     -- PER_M2 | PER_M | PER_PIECE
  currency     char(3),       -- denarni znak (npr. EUR, nastavljiv)
  valid_from   date,
  active       boolean,
  updated_by   uuid REFERENCES users   -- sledljivost ročnega vnosa
);

-- PRAVILA ODPAĐKA / PORABE
CREATE TABLE waste_rules (
  id           uuid PK,
  tenant_id    uuid NOT NULL REFERENCES tenants,
  profile_id   uuid,
  provider     text,
  waste_pct    numeric(5,2),  -- nastavljiv % odpada
  cut_loss_mm  numeric(6,1),   -- izguba ob rezu
  active       boolean
);

-- KOVONICA (BOM)
CREATE TABLE bom (
  id            uuid PK,
  tenant_id     uuid NOT NULL REFERENCES tenants,
  model_id      uuid,
  revision      int,
  generated_at  timestamptz
);
CREATE TABLE bom_line (
  id          uuid PK,
  bom_id      uuid,
  profile_id  uuid,
  qty         int,
  total_mm    numeric(12,1),   -- skupna dolžina
  total_m2    numeric(12,2),
  waste_pct   numeric(5,2),
  price_ref   uuid REFERENCES material_prices
);

-- REZ (nesting / razrez)
CREATE TABLE nesting_plan (
  id            uuid PK,
  tenant_id     uuid NOT NULL REFERENCES tenants,
  bom_id        uuid,
  stock_bar_mm  int,
  bars_needed   int,
  cut_lines     jsonb,         -- [ {start, end, element} ]
  utilization_pct numeric(5,2)
);

-- KALKULACIJA / CENA — vat_pct in currency sta SNAPSHOT iz tenant_settings
CREATE TABLE quote (
  id            uuid PK,
  tenant_id     uuid NOT NULL REFERENCES tenants,
  project_id    uuid,
  bom_id        uuid,
  material_cost numeric(12,2),
  labor_hours   numeric(8,2),
  install_cost  numeric(12,2),
  transport     numeric(12,2),
  extras        jsonb,
  margin_pct    numeric(5,2),      -- snapshot iz tenanta
  vat_pct       numeric(5,2),      -- snapshot iz tenanta (nekonstanta!)
  currency      char(3),           -- snapshot iz tenanta
  total_net     numeric(12,2),
  total_gross   numeric(12,2),
  created_at    timestamptz
);

-- PONUDBA
CREATE TABLE offer (
  id            uuid PK,
  tenant_id     uuid NOT NULL REFERENCES tenants,
  project_id    uuid,
  quote_id      uuid,
  pdf_path      text,
  status        offer_status,  -- DRAFT|SENT|ACCEPTED|DECLINED|EXPIRED
  sent_at       timestamptz
);

-- NAROČILO / RAZČEM
CREATE TABLE orders (
  id             uuid PK,
  tenant_id      uuid NOT NULL REFERENCES tenants,
  offer_id       uuid,
  status         order_status, -- CONFIRMED|IN_PROGRESS|INSTALLING|DONE|ARCHIVED
  confirmed_at   timestamptz
);

-- DELOVNI NALOGI
CREATE TABLE work_orders (
  id             uuid PK,
  tenant_id      uuid NOT NULL REFERENCES tenants,
  order_id       uuid,
  scope          text,
  material_lines jsonb,
  instructions    text
);
CREATE TABLE crew (
  id            uuid PK,
  tenant_id     uuid NOT NULL REFERENCES tenants,
  name          text,
  members       jsonb
);
CREATE TABLE wo_crew (
  wo_id         uuid,
  crew_id       uuid,
  status        wo_status,     -- ASSIGNED|STARTED|DONE
  PRIMARY KEY (wo_id, crew_id)
);

-- RAČUNI / DOKUMENTI
CREATE TABLE invoices (
  id             uuid PK,
  tenant_id      uuid NOT NULL REFERENCES tenants,
  order_id       uuid,
  amount_net    numeric(12,2),
  amount_gross  numeric(12,2),
  currency       char(3),
  issued_at      timestamptz,
  status         invoice_status
);
CREATE TABLE documents (
  id             uuid PK,
  tenant_id      uuid NOT NULL REFERENCES tenants,
  entity_type    text,   -- project|offer|order|model
  entity_id      uuid,
  doc_type       text,   -- photo_before|photo_after|pdf|dwg|dxf
  s3_key         text
);

-- SKLADIŠČE
CREATE TABLE stock (
  id             uuid PK,
  tenant_id      uuid NOT NULL REFERENCES tenants,
  profile_id     uuid,
  location       text,
  qty_on_hand    int,
  min_qty        int
);

-- AUDIT TRAIL
CREATE TABLE event_log (
  id             bigserial PK,
  tenant_id      uuid NOT NULL,   -- audit ločen po tenantu
  entity_type    text,
  entity_id      uuid,
  action         text,
  actor_id       uuid,
  payload        jsonb,
  occurred_at    timestamptz
);
```

> **Opazke o shemi:**
> - **`tenant_id` je obvezen na vsakih podatkovnih tabelah** — vsaka tabela, ki vsebuje podatke poslovanja, ima to kolono. `tenants` in `tenant_settings` sta edini zunanji sklopi.
> - **`users` podpira SSO**: `sso_provider` + `sso_subject` + unikacija `(tenant_id, sso_provider, sso_subject)`; `password_hash` samo za fallback.
> - **`material_prices`**: `currency` + `price_value` + `updated_by` — sledi ročnemu vnosu (odločitev C).
> - **`quote`**: `vat_pct` / `currency` / `margin_pct` so **snapshots** iz `tenant_settings` ob izračunu — zato so zgodnje ponudbe pravilne tudi, če se nastavitve tenanta spremenijo.

### 3.3 Strožnice statusov (projekt)
```
Povpraševanje → Meritve → CAD → Izračun → Ponudba
   → Naročilo → Montaža → Zaključeno (Arhiv)
```
Vsak prehod → vpis v `event_log`. `Measurements.confirmed == true` je **ogojilo** za osvežitev CAD in ponudbe.

---

## 4. API (REST + WebSocket)

### 4.1 Ključni REST endpointi (izbor)
```
Auth / Core  (SSO prek OIDC: Google / Microsoft)
  GET    /auth/sso/redirect?provider=google|microsoft   # začetek OIDC
  GET    /auth/sso/callback                             # kod → izmenja s IdP → žeton
  POST   /auth/refresh                                  # osvežitev
  GET    /me                                            # trenutni uporabnik + vloga + tenač
  POST   /auth/tenant/switch                            # za uporabnike z več tenačev
RBAC
  GET    /rbac/permissions

Clients & Inquiries
  CRUD   /clients
  CRUD   /inquiries
  POST   /inquiries/{id}/to-project

Measurements
  CRUD   /projects/{id}/measurements
  POST   /measurements/{id}/confirm        # bloka: blokira osvežitev CAD

Projects
  CRUD   /projects
  POST   /projects/{id}/status
  GET    /projects/{id}/timeline           # iz event_log

CAD
  POST   /cad-models                        # create from project + params
  PUT    /cad-models/{id}/params            # parametrena sprememba (Undo/Redo)
  POST   /cad-models/{id}/auto-place
  GET    /cad-models/{id}/bom              # samodejno generiranje kosovnice
  GET    /cad-models/{id}/nesting
  POST   /cad-models/{id}/export          # ?fmt=dxf|pdf|dwg
  GET    /cad-models/{id}/layers
  CRUD   /profiles
  CRUD   /profiles/{id}/prices            # **ROČNI VNOS cennika** (admin UI)

Calc
  POST   /quotes/preview                   # bom + pravila → cena (brez shranjevanja)
  POST   /offers                           # quote → ponudba
  GET    /offers/{id}/pdf

Orders / Work / Crew
  POST   /orders
  CRUD   /orders/{id}/work-orders
  POST   /work-orders/{id}/assign          # → crew
  GET    /work-orders?installer={me}       # mobilni pogled: samo svoj

Invoices / Documents
  POST   /orders/{id}/invoice
  GET    /documents?entity=...

Reports
  GET    /reports/sales
  GET    /reports/margin
  GET    /reports/crew-load
  GET    /reports/stock

Settings  (vsak deluje v okviru tenanta)
  CRUD   /rules/waste
  CRUD   /settings/tenant                 # currency, vat_pct, default_margin_pct
  CRUD   /settings/rbac
  CRUD   /settings/price-catalog          # ročno vzdrževanje cennikov (odločitev C)

Mobile (sync)
  GET    /sync/changes?since={cursor}       # pull
  POST   /sync/push                        # batch push meritve/foto/status
```

### 4.1.1 SSO tok (OIDC) — detajl
```
1. Uporabnik izbere IdP (Google / Microsoft) na strani prijave.
2. GET /auth/sso/redirect?provider=… → preusmeri na IdP (authorization code grant).
3. Uporabnik se prijavi pri IdP → IdP vrne kod na /auth/sso/callback.
4. Server izmenja kod s IdP → identity token (name, email, sub).
5. Server najde/ustvari `users (tenant_id, sso_provider, sso_subject)`;
   `tenant_id` se določi po `slug` tenanta (iz URL / izbire / domene).
6. Izda sklop zaupanja: JWT (kratek) + refresh (dolgoročni, httpOnly).
7. Vsi zahtevki nosijo `tenant + uporabnik + vloga`; RBAC + tenancy se preverita ob vsakem endpointu.
```
**Opomba:** `password_hash` služi le za izredni fallback (npr. brezžična registracija upravitelja) — primarni prehod je SSO.

### 4.2 WebSocket kanali
- `project:{id}` — `model.recomputed`, `measurements.confirmed`, `offer.sent`
- `crew:{installerId}` — `wo.status`
- `stock` — `stock.low`

**Načelo:** API je **tenantski** — vsak zahtevek nosi sklop zaupanja (tenant + uporabnik + vloga). RBAC + tenancy se preverita na vsak endpoint.

---

## 5. CAD jedro (parametren motor)

### 5.1 Osnova: parametren opis → geometrija
CAD deluje na **parametrenem modelu** (ne na prostih točkah). Projektant določi **konstrukcijske parametre** (dolžine, razmiki, število desek, naklon), jedro pa iz njih **izpelje geometrijo** — to omogoča:
- **parametrično spreminjanje mer** (sprememba dolžine → samodejno prilagodba),
- **samodejno postavitev elementov** (razpored desek po razmiku na določeni širini),
- **samodejno BOM** (seštevek elementov po profilu).

```
ParamSpec ──► [RuleEngine] ──► Geometry ──► [Views: top/front/side/3D]
   │                                     └──► [BOM / Nesting / Export]
   └── (mm precision, float64, rounded to 0.1 mm)
```

### 5.2 Podpora za WPC konstrukcije (MVP = terase + ograje)
| Konstrukcija | Parametri | Avtomatično izpelja |
|---|---|---|
| **Terasa** | dolžina, širina, razmik desek, višina deske, naklon, robovi | podkonstrukcija (nosilci, razmiki), zaključni profili, vijaki, BOM |
| **Ograja** | dolžina, višina, število steber, razmik letva | steber, letva, nosilni elementi, BOM |
| Stopnice / Fasade / Balkoni / Nadstreški | (faza 4+) | širitev istega jedra z novimi konstrukcijskimi predlogami |

### 5.3 2D urednik (milimetrečna preciznost)
- **Mreža** s snap na `1 mm` / `5 mm` / `10 mm` / `25 mm` (nastavljiv).
- **Orodja:** `Ograja · Terasa · Stopnice · Fasada · Profil · Kota · Vijak`.
- **Plasti (layers):** npr. `Podkonstrukcija`, `Oblogo`, `Zaključki`, `Pritrditve`, `Ograja` — vidljivost, urejanje, izvoz po plasteh.
- **Knjižnica profilov:** vnos iz `profiles`; samodejni presjek + dimenzije.
- **Kota:** samodejno + ročno; prikaz v mm.
- **Undo/Redo:** na ravni `param_spec` (transakcijsko, ne na ravni posameznih točk) → zgodovina sprememb.

### 5.4 3D pogled
- **Three.js / React Three Fiber**; pogledi **od zgoraj / spredaj / s strani / 3D** (kot na priloženi skici `3D DECK`).
- Lastnostni panel na desni (Dolžina `6000 mm`, Širina `4000 mm`, Profil `WPC`) — sinhronizirano z 2D in `param_spec`.
- Prikaz plasti + barvanje po vrsti materiala.

### 5.5 Podroben izgled zaslona (usklajeno s skico)
```
CAD STUDIO                        [ 2D | 3D ]
┌──────────────┬──────────────────────────────────────────────────┐
│ ORODJA       │              ┌──────────────────────┐            │
│ Ograja       │              │   3D DECK (grid)     │            │
│ Terasa       │              │  Model, mere,        │            │
│ Stopnice     │              │  konstrukcija          │            │
│ Fasada       │              │                        │            │
│ Profil       │              └──────────────────────┘            │
│ Kota         │              LASTNOSTI (desno)                   │
│ Vijak        │   Dolžina  6000 mm   Širina 4000 mm   Profil WPC │
├──────────────┼──────────────────────────────────────────────────┤
│              │   Spodaj: material · kosovnica · razrez · opozorila │
└──────────────┴──────────────────────────────────────────────────┘
```
- **Spodnja vrstica:** `material` (seštevek), `kosovnica` (BOM table), `razrez` (nesting plan), `opozorila` (npr. „material konča, preveri razmik letva”).

### 5.6 Izvozni pipeline
| Format | Knjiga / orodje | Opomba |
|---|---|---|
| **DXF** | `dxf-writer` / `dxf` (JS) | Vektor, po plastih; vstopaj `dxf-parser` |
| **PDF** | Playwright headless (HTML→PDF) | Profesionalna ponudba + risba |
| **DWG** | `dwg-export` (JS) | **Faza pozneje** (po DXF) |

Izvoz poteka na **ločeni izvozni storitvi** (headless), da CAD UI ne počaka — dogodek `model.exported` s ključem do datoteke.

### 5.7 `rule_set` — konstrukcijska pravila (LOČENO od `waste_rules`)

**Ločitev je temeljna:** `waste_rules` opisujejo **porabo/odpad** (cena), `rule_set` pa **dovoljene razmake, mere, omejitve profilov, navodila proizvajalca in opozorila** (pravilnost konstrukcije). Ne smeta živeti v isti tabeli niti istem poteku.

**Lastnosti vsakega seta pravil:**
| Atribut | Pomen |
|---|---|
| `source` | Vir pravil (standard, proizvajalčev list, notranji dokument) |
| `version` | Različica seta — vsak warning citira `vX.Y` |
| `validFrom` | Datum veljavnosti — kalkulacija uporabi set, veljaven na datum modela |
| `approvedBy` | **Potrditev odgovorne osebe** — nepotrjen set se v warningu označi `NEPOTRJEN` |
| `rules[].kind` | Strojno preverljiv tip: `MAX_JOIST_SPACING`, `MIN_FENCE_HEIGHT`, `MAX_SLAT_SPACING`, `MAX_BOARD_SPAN`, `CUSTOM` |
| `rules[].severity` | `INFO` / `WARNING` |
| `manufacturerNotes` | Navodila proizvajalca, ki jih nosi set |

**Potek v jedru (`@markec/cad-kernel`):**
```
generate(params, { catalog, ruleSet })
   ├─ generateDeck/generateFence  → elementi + splošne hevristike
   └─ checkRuleSet(params, ruleSet) → warningi s citatom vira
        format: [rule_set SI v1.2 — <vir>, velja od <datum>, potrdil: <oseba>] <id>: <opis prekrška>
```

**Zaveza sistema (baked-in):** vsak generiran model nosi fiksni `disclaimers: [STATIC_ASSESSMENT_DISCLAIMER]` —
*„Izračun je geometrijski in materialni (pravila, mere, kosovnica). Ne nadomešča statične presoje objekta.”*
Splošne hevristike v jedru so formulirane kot *„preverite uveljavljen rule_set”* — **nikoli** kot statična presoja. `CUSTOM` pravila se vedno prikažejo z oznako »zahteva ročno preveritev« (strojno jih ni mogoče ovrednotiti).

**Shranjevanje (DDL sketch, faz 2+):**
```sql
CREATE TABLE rule_sets (
  id UUID PRIMARY KEY, tenant_id UUID NOT NULL REFERENCES tenants(id),
  set_id TEXT NOT NULL,              -- 'SI' | 'EU' | 'CUSTOM'
  name TEXT NOT NULL, source TEXT NOT NULL, version TEXT NOT NULL,
  valid_from DATE NOT NULL, approved_by TEXT,
  rules JSONB NOT NULL,              -- ConstructionRule[]
  manufacturer_notes JSONB, created_by UUID NOT NULL, created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (tenant_id, set_id, version)
);
```
Izbrani set se **zamrzne (snapshot)** v model/ponudbo skupaj z cenami in pravili odpada, da kasnejša sprememba pravil ne spremeni zgodovinskih dokumentov.

---

## 6. Kalkulacijski motor (serce produkta)

### 6.1 Tok
```
CAD BOM ─► [PriceResolver: profile → cennik proizvajalca (ročno vzdrževan, currency)]
      ─► [WasteApply: waste_rules]
      ─► material_cost
      ─► [LaborModel: hours/construkcija] → install_cost
      ─► + transport + extras
      ─► [MarginApply: tenant_settings.default_margin_pct] → net
      ─► [VATApply: tenant_settings.vat_pct, currency] → gross  →  Quote
```

### 6.2 Namestljivost po proizvajalcu/materialu
- **Cenniki** (`material_prices`) — po profilu in proizvajalcu, z veljavnostjo (datum), **valuto** in **ročno vzdrževanje** prek admin UI (`/settings/price-catalog`). **Brez uvoza CSV/API** (odločitev C) — vsaka cena ima `updated_by` za sledljivost.
- **Odpad** (`waste_rules`) — `%` po profilu + izguba ob rezu (`cut_loss_mm`).
- **Marža / DDV / valuta** — izhajajo iz **`tenant_settings`** (odločitev D): vsaka kalkulacija bere `vat_pct`, `currency` in `default_margin_pct` tenanta ter jih **zamrznje (snapshot)** v `quote`. Ni hardkodiranih vrednosti.

### 6.3 Pravila (primeri, nastavljivi)
```
WPC deske:    poraba/m² = 1,02 · (1 + odpad 8 %)  · cena/m² iz cenika (ročni vnos, EUR)
Nosilci:      razmik = 400 mm (nastavljiv)         · cena/m iz cenika (ročni vnos, EUR)
Vijaki:       4 kos/m²  · cena/kos iz cenika (ročni vnos)
Montaža:      (m² deske) · (ura/m² = 0,35)          · ura = nastavljiva (npr. 35 €)
Prevoz:       km · cena/km (nastavljivo)
Marža:        + tenant_settings.default_margin_pct (privzeto 18 %)
DDV:         + tenant_settings.vat_pct           (privzeto 22 %, nastavljivo)
Valuta:       tenant_settings.currency            (privzeto EUR, nastavljivo)
```

### 6.4 Pravila za AI (po načrtu: ne kot vir resnice)
- AI lahko ponudi **predlog postavke ali opozorilo** („manjka zaključni profil na severni strani“).
- **Konec resnice = nastavljivi pravilni izračun**. AI nikoli ne prekine cene brez potrditve pravil. Klice LLM izvajamo prek **Freebuff `cloud-service`** (brez ključev).

---

## 7. Mobilna aplikacija za monterja

### 7.1 Pristop
- **Offline-first**: lokalna baza (SQLite / WatermelonDB), sinhronizacija ob priključku.
- **Pogled „samo svoje naloge“**: `GET /work-orders?installer={me}`.

### 7.2 Zmožnosti
| Zmožnost | Detajli |
|---|---|
| Vnesi meritve | Vnos mm + foto; `POST /measurements` (offline → `sync/push`) |
| Fotografija objekta | Prilop za `documents` (pred/po) |
| Označi zaključene naloge | `POST /work-orders/{id}/status` |
| Prijavi manjkajoč material | `event` → opozorilo skladišču (`stock.low`) |
| Pošlji podatke pisarni | Sinhronizacija (pull/push) |

### 7.3 Sinhronizacijski protokol
```
[Monter, offline]
  • lokalni vpis → čakalna vrsta
  • ob priključku: POST /sync/push (batch, idempotent, s kursorjem)
[Server]
  • potrditev → obvestilo pisarni (WS)
  • MER: sprememba meri → potrjena v pisarni → osveži CAD + ponudba
```
**Idempotenco** zagotovi `client_uuid` na vsakem vpisu → varno ponovno posredovanje.

---

## 8. Varnost & RBAC

### 8.1 Vloge
| Vloga | Dostop |
|---|---|
| **DIRECTOR** | Vse; poročila; nastavitve |
| **PROJECT_OFFICE** | CRM, projekti, CAD, kalkulator, ponudbe, nalogi, računi |
| **INSTALLER** | **Samo svoj delovni nalog**; meritve, foto, status, prijava manka |
| **CLIENT** | **Samo svoja povpraševanja / projekti**; prejem ponudb; vnos želja |
| **ADMIN** | Nastavitve, cenniki, pravila, uporabniki |

### 8.2 Mehanizmi
- **SSO (OIDC)** prek **Google** in **Microsoft** — platforma ne upravlja gesel za SSO uporabnike; `password_hash` samo za fallback. (Odločitev F.)
- **JWT + osvežitveni žeton**; ob vsakem zahtevku preveri `tenant + uporabnik + vloga`.
- **Tenancy (SaaS)**: vsak sklop podatkov vezan na `tenant_id`; **izolacija po tenaču** na ravni baze (poslovna pravila + indexi `(tenant_id, …)`) in API (RBAC + podatkovna pravila). Uporabnik z dostopom do več tenačev stakni prek `/auth/tenant/switch`.
- **RBAC matriksa** po endpointih + podatkovna pravila (npr. monter vidi samo svoje naloge znotraj svojega tenača).
- **Audit trail** (`event_log`) za vsak pomemben prehod — **ločen po tenaču**.
- **Zasebnost podatkov** — šifriranje v hrambi (S3 SSE prek `cloud-service`).

---

## 9. Nefunkcionalne zahteve

| Zahteva | Merilo |
|---|---|
| **Natančnost risbe** | 1 mm snap; float64 notacija, prikaz `0.1 mm` |
| **Velikost modela** | do ~10 000 elementov v 3D brez zastoja (lodajanje) |
| **Kalkulacija** | < 2 s za srednje BOM; preview brez shranjevanja |
| **Izvoz DXF/PDF** | asinkrono; < 10 s za standarden model |
| **Mobil** | offline vnos; sinhronizacija ob priključku, idempotentno |
| **Zgodovina** | popolna sledljivost (event-sourcing) |
| **Dostopnost** | Web PWA — deluje tudi v preprostem okolju pisarne |

---

## 10. Struktura repozitorija (monorepo)

```
markec/
├─ apps/
│  ├─ web/            # Web PWA (Business Mgr + CAD UI) — React/TS/Vite
│  ├─ mobile/         # Aplikacija za monterja — React Native (offline-first)
│  └─ export/         # Izvozna storitev (headless: DXF/PDF/DWG)
├─ packages/
│  ├─ api/            # Node/NestJS REST + WS (tenantsko, SSO/OIDC)
│  ├─ db/             # sheme, migracije (Postgres + JSONB) → Freebuff cloud-service
│  ├─ cad-kernel/     # parametren jedro, izpeljava geometrije, auto-place
│  ├─ calc-engine/    # pravila kalkulacije, ceniki (ročni), odpad, marža, DDV (iz tenanta)
│  ├─ bom-nesting/    # generiranje BOM + razrez
│  ├─ identity/       # RBAC, tenancy, SSO (OIDC Google/Microsoft)
│  ├─ llm/            # omrežje klicev LLM prek Freebuff cloud-service (brez ključev)
│  └─ sync/           # sinhronizacijski protokol za mobil
├─ infra/             # nastavitev Freebuff cloud-service (baza, hramba, auth, LLM), CI/CD
└─ docs/              # PLAN.md, ARCHITECTURE.md, specifikacije
```

**Ključno:** `cad-kernel`, `calc-engine`, `bom-nesting` so **avtonomni paketi** s public interfej — zato se CAD lahko razvija in testira ločeno, brez posega v poslovnem delu.

**Hosting (odločitev G):** `infra/` je **minimale** — ni lastnega Postgres/Infra. Vsi podatkovni in avtentikacijski viri (baza Postgres, datotečni/S3 hramba, uporabniška avtentikacija, LLM-klici) izhajajo iz **Freebuff `cloud-service`**, kar preprosti razvoj in obratovanje.

---

## 11. Build order (vezano na faze + tim)

| Korak | Izdelek | Vodja | Vrsta | Izstopni kriterij |
|---|---|---|---|---|
| 1 | `identity` (SSO/OIDC + tenancy) + `db` (sheme z `tenant_id` + migracije + `tenants`/`tenant_settings`) + `projects/CRM/Inquiries` | Arhitekt → Business Builder | Reviewer | Ustvari tenač → prijavi SSO → stranka → povpraševanje → projekt (vse znotraj tenača) |
| 2 | `calc-engine` + ročni cenniki (admin UI) + odpad + `tenant_settings` (vat/valuta/marža) + PDF | Business Builder + Arhitekt | Reviewer | BOM → končna cena (iz tenantskih nastavitev) + PDF ponudba |
| 3 | `cad-kernel` 2D (terase, ograje) + `bom-nesting` | CAD Builder | Reviewer | Nariša teraso 2D → avto BOM |
| 4 | 3D pogledi + parametrični pregled + DXF/PDF | CAD Builder | Reviewer | 3D + izvoz |
| 5 | Kosovnice, razrez, delovni nalogi | CAD + Business | Reviewer | Model → BOM + razrez + nalog |
| 6 | `mobile` + `sync` (tenantsko, offline) | Mobile Builder | Reviewer | Monter vnese meritve → potrjena v pisarni |
| 7 | Skladišče, nabava, poročila, avtomatizacija | Business + Ops | Reviewer | Poročila + avtomatski nalogi |

> **Opomba k stopnji 1:** ker so potrjene SaaS + SSO odločitve, stopnja 1 vključi tudi **`tenants` / `tenant_settings`** in **OIDC tok (Google/Microsoft)** — brez tega ostale moduli niso tenantski.

---

## 12. Odločitve o okolju — POTRJEJENO (18. 12. 2026)

| # | Vprašanje | **Potrjena odločitev** | Arhitekturna posledica |
|---|---|---|---|
| 1 | Cenovni vir | **Ročni vnos cennika** (brez uvoza CSV/API) | `material_prices` + `currency` + `updated_by`; modul Settings dobi admin UI za vzdrževanje; ni zunanjih integracij cenikov |
| 2 | DDV / valuta | **Ročno nastavljivo** (privzeto `22 % / EUR`, ni hardkodirano) | `tenant_settings` (`vat_pct`, `currency`, `default_margin_pct`); `quote` zamrzne vrednosti kot snapshot |
| 3 | Model | **SaaS, več tenančev** | `tenant_id` na vsaki tabeli; tenancna izolacija (baza + API) |
| 4 | Auth | **SSO — Google / Microsoft** | OIDC (authorization code grant); `users.sso_provider` + `sso_subject`; `password_hash` samo fallback |
| 5 | Hosting | **Freebuff `cloud-service`** | Baza, hramba, avtentikacija in LLM-klici izhajajo iz `cloud-service`; `infra/` sloj je minimalen |

**Sklep:** Vse 5 odločitev je potrjeno. Dokument je pripravljen za **začetek faze 1** (build-order korak 1: `identity` SSO + tenancy + `db` + `projects/CRM/Inquiries`).

### Preostala manjša vprašanja (ne blokira faze 1)
- **Slovnica tenača**: Ali je tenač en sam ali pa se lahko veže na več podpornih domen (za SSO matching)? *(privzeto: en slug na tenač)*
- **Privzete vrednosti** v `tenant_settings` (22 %, 18 %, EUR): potrdi ali prilagodi ob registraciji tenača.
- **Migracije** na obstoječe podatke (če obstajajo) — po potrebi.

---

*Dokument je osnova za arhitekturno odobritev. Po odobritvi se odpre delovni načrt po protokolu iz `PLAN.md` §11 in se začne **faza 1**.*
