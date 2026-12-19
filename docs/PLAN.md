# Markec — Poslovno-CAD platforma za WPC podjetja

**Verzija:** 0.1 (za potrditev)
**Datum:** 18. 12. 2026
**Vrsta dokumenta:** Temeljit razvojni plan + orkestracija gradnje
**Status:** Načrt pripravljen za odobritev. Ni še napisana koda.

> **Ključna odločitev (zavestna):** To **ni** splošni ERP. Narejen bo **namenit poslovno-CAD sistem za izdelavo in montažo konstrukcij po meri** — za začetek WPC, z arhitekturo, ki omogoča poznejši nadgrad z drugimi materiali (les, aluminij, kovina). Stranka, projekt, meritve, risba, material, cena in ponudba so **povezani v eno bazo z enim sistemom uporabnikov**. Ne gre za dva ločena programa.

---

## 1. Povzetek (Executive Summary)

Markec je ena platforma z dvema glavnima stolpoma, deljenima s skupno podatkovno osnovo:

| Stolp | Namen | Glavna publika |
|---|---|---|
| **Business Manager** | Celotno poslovanje: CRM → povpraševanje → meritev → projekt → kalkulacija → ponudba → naročilo → montaža → račun → arhiv | Pisarna, direktor, monter |
| **CAD Studio** | Namenit 2D/3D CAD za WPC konstrukcije (terase, ograje, stopnice, fasade, balkoni, nadstreški) s samodejno generirano kosovnico in povezavo do kalkulatorja | Pisarna (projektant) |

Kerica produkta: **ko projektant nariše teraso, sistem sam izračuna material, kosovnico, delo in ceno** — ne kot približna AI-ocena, temveč po **nastavljivih pravilih materiala in proizvajalca**.

### Glavni kazalniki na nadzorni plošči (primer izgleda, ne dejanski podatki)
Nova povpraševanja `12` · Aktivne ponudbe `8` · Projekti v izvedbi `6` · Čakajo na montažo `4`

---

## 2. Cilji & merila uspešnosti

### Poslovni cilji
1. Zmanjšati čas od povpraševanja do izdane ponudbe (cilj: znatno, meriti v urah).
2. Zmanjšati stroški zaradi napačnih mer / neuglašenih podatkov na terenu.
3. Omogočiti, da monter deluje mobilno (vnesi meritve, fotografije, zaključi naloge).
4. Vsak projekt ima svojo popolno digitalno pot (audit trail).

### Tehnična merila (KPI)
- Natančnost risbe: **1 mm** (milimetrična preciznost, kot zahteva WPC konstrukcija).
- Kosovnica in razrez iz izračuna, ne ročno.
- Ponudba se ustvari v **jednem kliku** iz potrjenega modela.
- Vsi cenovni parametri (marža, DDV, predlogi, odpadi) **nastavljivi po materialu/proizvajalcu**.
- Podprti izvozi: **DXF, PDF**; kasneje **DWG**.
- Zgodovina sprememb in **Undo/Redo** na ravni modela.

### Kaj ni cilj v tem načrtu (obseg zunaj MVP)
- Splošen ERP za nepovezane dejavnosti.
- AI-kotitve materialnih količin kot končni vir (AI je lahko le pomožni predlog; vir resnice so nastavljivi pravilni izračuni).

---

## 3. Arhitektura produkta

```
                        ┌─────────────────────────────────────┐
                        │            Skupna baza              │
   Pisarna ──┐          │  Stranke · Projekti · Mere · CAD ·  │
   Monter ───┤  WEB     │  Material · BOM · Ponudba · Računi  │
   Direktor ─┤  (PWA)   └─────────────────────────────────────┘
   Stranka ──┘          ▲
                         │ (optional) portala za stranko
              ┌──────────┴───────────────────────────────────────┐
              │                    API (REST + WS)              │
              ├───────────────┬──────────────────┬──────────────┤
              │ Business Mgr  │   CAD Studio     │  Mobile App  │
              │ (module)      │ (module)         │  (monter)    │
              └───────────────┴──────────────────┴──────────────┘
```

**Načela:**
- **Ena baza, en sistem uporabnikov, eno identiteto.** Module ločimo po kodni strukturi in dostopu, ne po bazah — zato se CAD lahko razvija, ne da bi bilo treba znova graditi poslovnega dela.
- **Modularnost:** vsak modul (CRM, Kalkulator, CAD, Računi …) je samostojen, komunicira preko vmesnikov (interface) + dogodkov.
- **Dogodkovna jedra (event-sourcing, oblikovan po potrebi):** vsak prehod stanja projekta zabeleži dogodek → popolna zgodovina.

---

## 4. Podroben pregled modula — Business Manager

| # | Modul | Glavne funkcionalnosti |
|---|---|---|
| 1 | **Nadzorna plošča** | 4 KPI kartice + seznam nalog; hitri preklopi na aktivne ponudbe, projekte v izvedbi, čakanje na montažo |
| 2 | **Stranke & CRM** | Aneks strank, kontakti, zgodovina stikov, opozorila, uvrščanje v skupine |
| 3 | **Povpraševanja** | Vnos povpraševanja (tudi prek stranke/portala), pripnjene fotografije, želene mere, status |
| 4 | **Projekti** | Vsak projekt = svoja kartica s celotno potjo; statusi, odgovorni, roki |
| 5 | **Meritve objektov** | Vnos dejanskih mer (tudi s telefona monterja), fotografije točk, potrjenost meri preden se osveži CAD |
| 6 | **Kalkulator materiala in cen** | Povezan z CAD; izračuna material + delo + montaža + prevoz + dodatki + marža + DDV → končna cena |
| 7 | **Ponudbe in predračuni** | Ustvari profesionalen PDF-izvor, pošlje stranki, sledi statusu ponudbe |
| 8 | **Delovni nalogi** | Priprava materiala za naročilo, delovni nalog z navodili za monterja |
| 9 | **Material & skladišče** | Katalog materiala/profilov, zaloge, lokacije, odpiralnost, najmlajši zaloge |
| 10 | **Monterji & ekipe** | Profil monterja, dodelitev naloga, obremenitev, uvrščanje v ekipe |
| 11 | **Računi in dokumenti** | Računi iz ponudbe, priloženi dokumenti, arhiv projekta |
| 12 | **Poslovna poročila** | Prodaja, marža, napolnjenost ekipe, zaloge, status pipelinea |
| 13 | **Nastavitve** | Pravila kalkulacije po materialu/proizvajalcu, cene, DDV, predlogi izviraj, pravila dostopa (RBAC) |

### Poteka poslovanja (procesni tok)
1. **Povpraševanje** — stranka pošlje podatke, fotografije, želene mere.
2. **Meritve** — monter obišče objekt, vnesi dejanske mere + fotografije.
3. **CAD projekt** — pisarna izdela 2D/3D risbo.
4. **Izračun** — sistem izračuna material, delo, stroške, ceno.
5. **Ponudba** — izdela profesionalno PDF-ponudbo, pošlje stranki.
6. **Naročilo in montaža** — pripravi material, delovni nalog in navodila za monterja.
7. **Zaključek** — fotografije končnega izdelka, dokumentacija, račun in arhiv.

> **Varnostni prehod:** Sprememba mer mora biti **potrjena** preden se osveži CAD in ponudba.

---

## 5. Podroben pregled modula — CAD Studio

CAD Studio je **namenit CAD za WPC konstrukcije**, ne splošen 3D-modelirnik.

### 5.1 Modulski nabor konstrukcij
| Modul | Funkcionalnost |
|---|---|
| **Terase** | Deske, podkonstrukcija, robovi, nakloni |
| **Ograje** | Stebri, letve, razmiki, višine |
| **Stopnice** | Število stopnic, višine, globine, nakloni |
| **Fasade** | Podkonstrukcija, obloge, zaključki |
| **Balkoni** | Ograje, pritrdilni elementi, mere |
| **Nadstreški** | Profili, nosilci in konstrukcija |

### 5.2 Orodja (risanje / gradnja)
`Ograja · Terasa · Stopnice · Fasada · Profil · Kota · Vijak`

### 5.3 Razporeditev CAD zaslona (uskladitve s priloženo skico)
```
┌──────────────────────────────────────────────────────────────┐
│  CAD STUDIO                    [ 2D | 3D ]  (preklop)       │
├──────────────┬───────────────────────────────────────────────┤
│  ORODJA       │                                              │
│  Ograja       │                 ┌─────────────┐             │
│  Terasa       │                 │   3D DECK   │             │
│  Stopnice     │                 │  (model z   │             │
│  Fasada       │                 │   mrežo)    │             │
│  Profil       │                 │  Model, mere│             │
│  Kota         │                 │  in konstruk │             │
│  Vijak        │                 └─────────────┘             │
├──────────────┼───────────────────────────────────────────────┤
│  (palete)    │              LASTNOSTI  (desno)               │
│              │   Dolžina   6000 mm                            │
│              │   Širina    4000 mm                            │
│              │   Profil    WPC                                │
├──────────────┴───────────────────────────────────────────────┤
│  Spodaj: material · kosovnica · razrez · opozorila            │
└──────────────────────────────────────────────────────────────┘
```

### 5.4 Obvezne CAD funkcionalnosti (zahteva)
- Risanje z natančnostjo v **milimetrih**.
- **Parametrično** spreminjanje mer (sprememba dolžine → samodejno prilagodi konstrukcijo).
- Prikazi: **od zgoraj, spredaj, s strani in 3D**.
- **Plasti** in **knjižnica profilov**.
- **Samodejna postavitev elementov** (npr. samodejni razpored desek po višini/razmiku).
- Izvoz: **DXF, PDF**, pozneje **DWG**.
- **Zgodovina sprememb** in **Undo/Redo**.
- Panel na dnu: material, kosovnica, razrez, opozorila (npr. "material konča, preveriti razmike").

---

## 6. Povezanost CAD ↔ Kalkulator (serce produkta)

Kaj se zgodi, ko projektant nariše teraso, sistem **sam** izračuna:

| Material / postavka | Vrednost |
|---|---|
| WPC deske | izračun |
| Podkonstrukcija | izračun |
| Zaključni profili | izračun |
| Vijaki | izračun |
| Nosilci | izračun |
| Odpad materiala | **nastavljiv** (npr. % po profilu) |

Nato sistem izračuna:
- **nabavno vrednost materiala;**
- **delovne ure;**
- **strošek montaže;**
- **prevoz;**
- **dodatne stroške;**
- **maržo;**
- **DDV in končno ponudbeno ceno.**

> **Ključno pravilo:** Vse formule so **nastavljive po pravilih posameznega materiala in proizvajalca**. Ni zgolj približne AI-ocene. AI lahko ponuja *predlog* postavke ali ustreza, vira resnice so pravilni izračuni, ki jih nastavil upravitelj.

Primer pravila (nastavljivega): `WPC deske: poraba/m² = 1,02 · (1 + odpad 8 %) · cena/m² iz cenika proizvajalca X`.

---

## 7. Mobilna aplikacija za monterje

Monter na telefonu vidi **samo svoje naloge**.

Mogoče:
- vnese **meritve**,
- **fotografira** objekt,
- **označi zaključene naloge**,
- **prijavi manjkajoč material**,
- pošlje podatke pisarni.

> Sprememba mer mora biti **potrjena** (v pisarni) preden se osveži CAD in ponudba. Offline-first: monter dela tudi brez signala, sinhrinizacija ob priključku.

---

## 8. Model podatkov & baza podatkov

### 8.1 Ključni entiteti
| Entitet | Ključni polji / razmerja |
|---|---|
| **Stranka** | naziv, kontakti, naslov, uvrščanje; 1–N Povpraševanje, Projekt |
| **Povpraševanje** | opis, fotografije, želene mere, status; 1–N Meritev, 1–N Projekt |
| **Projekt** | oznaka, status, odgovoren, rok; 1–1 CADModel, 1–N Kalkulacija/Ponudba/Naročilo |
| **Meritve** | točke/vere, fotografije, potrjenost; pripojeno projektu |
| **CADModel** | geometrija + parametri; 1–N Element |
| **Element** | tip (deska, nosilec, steber…), dimenzije, profil, lega |
| **Profil/Material** | katalog: dimenzije, enote, cena/m² ali cena/kos, proizvajalec, odpad % |
| **Kosovnica (BOM)** | seštevek po elementih → količine; iz CADModela |
| **Razrez** | dolžine rezanih kosov; iz BOM + pravila rezanja |
| **Kalkulacija** | material + delo + montaža + prevoz + dodatki + marža + DDV → cena |
| **Ponudba** | iz Kalkulacije; PDF, status (poslana/sprejeta/zavrnjena) |
| **Naročilo** | iz potrjene ponudbe; 1–N Delovni nalog, 1–N Račun |
| **Delovni nalog** | material za nalog, navodila; N–N Monter |
| **Račun** | znesek, datum, status; pripojeno naročilu |
| **Skladišče/Material** | zaloga, lokacija, najmanjša zaloga |
| **Monter/Ekipa** | profil, obremenitev, dodeljeni nalogi |
| **Uporabnik/Vloga** | RBAC; vloga = pisarna / direktor / monter / upravitelj |
| **Dokument** | PDF, fotografije, arhiv |
| **Dogodki/Zgodovina** | audit trail vseh prehodov |

### 8.2 Model statusov projekta (strožnica stanj)
```
Povpraševanje → Meritve → CAD projekt → Izračun → Ponudba
   → Naročilo → Montaža → Zaključeno (Arhiv)
```
Vsak prehod zabeleži dogodek (kdo, kdaj, zakaj) → popolna sledljivost.

---

## 9. Tehnološki stack (priporočilo)

> Priporočilo podaja **arhitektura**, natančne izbire potrdi pri odobritvi.

| Sloj | Priporočilo | Alternativi |
|---|---|---|
| **Baza** | PostgreSQL (relacijska) + JSONB za CAD-geometrijo/profil | — |
| **Backend API** | Node.js + NestJS (REST + WebSocket) | Go / .NET |
| **Web (Business Mgr)** | React + TypeScript + Vite, TanStack Query, Zustand | Next.js |
| **CAD 3D** | Three.js + React Three Fiber (3D pogled) | Babylon.js |
| **CAD 2D** | lastni parametren urednik na SVG/Canvas (milimetrečna preciznost) | Konvex geometrijski jedro + lastno |
| **Izvoz DXF** | `dxf` / `dxf-writer` (JS); uvoz `dxf-parser` | — |
| **Izvoz PDF** | Playwright headless (HTML→PDF) ali jsPDF | wkhtmltopdf |
| **Izvoz DWG** | `dwg-export` (JS) — faza pozneje | — |
| **Mobil (monter)** | React Native (isti TS) ali eksponentno native; offline-first (SQLite + sinhrinizacija) | Flutter |
| **Poročila/dokumenti** | HTML→PDF (Playwright) | — |
| **Datoteke/foto** | S3-kompatibleno hramba | lokalno + cloud |
| **RBAC/tenancy** | En sistem uporabnikov, vloga + pravila dostopa | — |
| **Deployment** | Cloud (v Freebuff okolju: `cloud-service` za bazo/potrditve/hrambo) ali lastno | — |

**Oblikovanje CAD geometrije:** lasten **parametren motor** (pravila + dimenzije → geometrija). Prirejen, da geometrijo predstavi v 3D (Three.js), 2D pogledih, DXF/PDF. To omogoča **samodejno postavitev elementov** in **samodejno generiranje BOM/razreza**, ki je nujno za povezavo do kalkulatorja.

---

## 10. Razvojni načrt po fazah (kot podprti)

| Faza | Kaj gradimo | Izstopni kriterij (definition of done) |
|---|---|---|
| **1** | Poslovni sistem: stranke, projekti, povpraševanje, model podatkov, RBAC, nadzorna plošča | Potujoča pot za stranko→povpraševanje→projekt |
| **2** | Kalkulator materiala in ponudbe (nastavljive formule, PDF-izvor) | Iz postavk materiala → končna cena + PDF |
| **3** | CAD 2D za terase in ograje (milimetrečno, parametreno, plasti) | Nariša teraso v 2D → izračuna material |
| **4** | Parametrični 3D (pogledi od zgoraj/spredaj/s strani/3D) | 3D model + parametreni pregled + DXF/PDF |
| **5** | Kosovnice, razrez, montažni nalogi | Iz 3D modela → BOM + razrez + delovni nalog |
| **6** | Mobilna aplikacija za monterja (offline, meritve, foto, status) | Monter vnese meritve → potrditev v pisarni → osveži CAD |
| **7** | Skladišče, nabava, poročila, avtomatizacija | Poročila + avtomatski nalogi |

**Načelo:** Vsaka faza se konča z delujočim, testiranim odsekom in ne začenja naslednjega, dokler prejšnji ni pregledan.

---

## 11. Orkestracija gradnje — tim agentic (po metodi agent-team-orchestration)

Ker je projekt več-modularen in zahteva vzajemno odvisnost del, ga gradimo kot **usklajen tim s strukturiranimi prehoji in vrstami pregleda**. To je način gradnje, ne produkt.

### 11.1 Vloge (en glavni namen na vlogo)
| Vloga | Naloge |
|---|---|
| **Orchestrator** | Usmerja naloge, vodi stanje, odloča o prioriteti, poroča |
| **Arhitekt** | Definira model podatkov, mejice modulov, API-vmesnike |
| **CAD Builder** | CAD Studio (2D/3D, parametren motor, izvozi) |
| **Business Builder** | Business Manager (CRM, projekti, kalkulator, ponudbe, računi) |
| **Mobile Builder** | Aplikacija za monterja (offline-first) |
| **Reviewer** | Preveri izdelek proti specifikaciji, ujme na omejitvah |
| **Ops** | CI/CD, testiranje, zdravje okolja |

### 11.2 Življenjski tok naloge
```
Inbox → Assigned → In Progress → Review → Done | Failed
```
- **Orchestrator** vodi vse prehode stanja (ni zaupanja nalogi sama).
- Vsak prehod ima komentar: **kdo, kaj, zakaj**.
- **Failed** je dovoljeno končno stanje — zabeleži se, zakaj.

### 11.3 Protokol prehodov (handoff)
Dobro obveščanje mora vsebovati:
1. **Kaj je bilo narejeno** — povzetek sprememb/izdaje.
2. **Kje so izdelki** — natančni poti v datotekah.
3. **Kako preveriti** — testni ukaz ali kriterij.
4. **Znani problemi** — kaj ni končano ali je tvegano.
5. **Kaj sledi** — naslednja akcija za prejemnika.

Slabo: *"Končano, poglej datoteke."*
Dobro: *"Poslovna jedra na `/shared/artifacts/business`. Za preverjanje: `npm test business`. Znani problem: avtomatsko pošiljanje ponudbe še ni implementirano. Naslednji korak: preglednik preveri obdelavo napak pri izvozu."*

### 11.4 Kvalitetne vrste (quality gates)
- **Builder pregleda specifikacijo** — "Ali je izvedljiva? Kaj manjka?"
- **Reviewer preveri build** — "Ali ustreza specifikaciji? Omejnice?"
- **Orchestrator pregleda prioritete** — "Ali je to pravo delo zdaj?"
- **Vrsta nalog ne sme biti preskočena** — brez nje v 3–5 nalogah nastopi kumulativni razpad kakovosti.

### 11.5 Obvezna pravila (iz izkušenj)
- Vedno daj **natančno pot za izdajo** (skupna mapa izdelkov, predvidljiva struktura).
- Vsak izdelek mora dobiti vsaj **en nabor očesa, ki ga ni ustvarilo** — ni izjeme.
- Naloge **ne smeta biti tihe** — komentarje začetek, oviranje, prehod, konec. Tiha naloga = verjetno zamašena.
- **Orchestrator ne sme delati izvajalskega dela** — usmerja in vodi; če začne "naredim samo še to", izgubi pregled nad timom.
- **Preveriti sposobnost naloge pred dodelitvijo** (npr. delo s podatki ne podeli nalogi, ki nima dostopa do podatkov).

### 11.6 Mapiranje faz na tim
| Faza | Vodja | Delež | Vrsta |
|---|---|---|---|
| 1 | Orchestrator + Arhitekt → Business Builder | Baza, modeli | Reviewer |
| 2 | Business Builder + Arhitekt | Kalkulator | Reviewer |
| 3 | CAD Builder | CAD 2D | Reviewer |
| 4 | CAD Builder | Parametren 3D | Reviewer |
| 5 | CAD + Business Builder | BOM/razrez/nalogi | Reviewer |
| 6 | Mobile Builder | Aplikacija za monterja | Reviewer |
| 7 | Business + Ops | Skladišče/poročila/avtomatizacija | Reviewer |

---

## 12. Odprte odločitve — zahteva potrditev

**Odločitev A — Obseg CAD izdelkov:**
1. **Samo WPC:** terase, ograje, stopnice, fasade. *(priporočilo za MVP — ožji, hitrejši, natančnejši)*
2. **WPC + les + aluminij + kovinske konstrukcije** (širše, zahteva splošnejši parametren motor).
3. **Splošen CAD za različne konstrukcije.**

**Odločitev B — Uporabniki:**
1. **Pisarna, stranka, monter in direktor.**
2. **Samo pisarna in direktor.**
3. **Tudi stranka lahko sama izdela projekt in povpraševanje.**

> **Priporočeno začetno kombinacijo:** A = **1 (samo WPC)**, B = **1 (vsi 4 tipi)** — najhitrejši tržni vpogled, pri čemer arhitektura dopušča poznejše širitev na druge materiale in samostojni vnos strank.

---

## 13. Definicija MVP (minimalni produkt)

MVP obsega **faze 1–3** z minimalno mobilno funkcijo:
- Poslovna jedra (stranka → povpraševanje → projekt → ponudba → naročilo → račun).
- Kalkulator z nastavljivimi formulami + PDF-izvor ponudbe.
- CAD 2D za **terase in ograje** s samodejno kosovnico.
- Osnovni vnos meri (naredi v webu; mobilna aplikacija v fazi 6).

MVP pokaže celotno logično pot in omogoča realne poskuse pred začetkom faz 4–7.

---

## 14. Tveganja & nadzor

| Tveganje | Verjetnost | Vpliv | Mera |
|---|---|---|---|
| Parametren CAD motor zahteva več dela, kot se pričakuje | srednja | visok | Faza 3 omejena na 2 konstrukciji; motor oblikovan za širitev |
| Natančnost milimetrov v 2D uredniku | srednja | visok | Zgodnje validacijske naloge s testiranjem znanega merila |
| Nastavljivost kalkulacije po proizvajalcih postane kompleksna | visok | srednji | Ločen katalog pravil; testni primeri po materialu |
| Offline sinhrinizacija na mobilu | srednja | srednji | Offline-first z lokalno bazo + jasnem protokolom združitve |
| Razpad kakovosti brez vrst pregleda | visok | visok | Obligatorni pregled vsakega izdela (protokol iz §11) |

---

## 15. Naslednji koraki

1. **Potrdi odločitvi A in B** (§12).
2. **Potrdi/ureži MVP obseg** (§13) in fazni načrt (§10).
3. Odobri tehnološki stack (§9) — če želiš, ga razširim v podroben arhitekturni dokument.
4. Označi, kakšen **protokoli** za tim je treba sprejeti (§11) — če boš gradil s samostojnimi agenti, ga prilagodim v delovni načrt.
5. Začnemo z **fazo 1** (poslovna jedra + model podatkov).

---

## Dodatek — skice, na podlagi katerih je sestavljeno
- Skica CAD zaslona (CAD Studio, ORODJA, 3D DECK, LASTNOSTI, spodnja vrsta: material · kosovnica · razrez · opozorila).
- Reference CAD orodje (Vectorworks Design Suite) — za vizualno referenco 3D pogleda in lastnosti konstrukcije.
- Mockup ERP nadzorne plošče — za referenco postavitev plošč in KPI kartic.
