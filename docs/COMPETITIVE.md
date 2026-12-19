To je bistveno boljša in previdnejša analiza. **Popravek je upravičen.** V prejšnjem odgovoru sem DeckPro Studio in FencingOS predstavil kot obstoječa izdelka, čeprav njun obstoj pod tema imenoma ni bil potrjen. Za to se opravičujem.

Za MARKEC bi zdaj določil naslednje tri prave referenčne smeri:

## 1. Kaj prevzamemo iz posameznih rešitev

| Referenca                | Kaj proučimo                | Kaj razvijemo v MARKEC |
| ------------------------ | --------------------------- | ---------------------- |
| TimberTech Deck Designer | 3D načrtovanje teras        | CAD Studio             |
| Eano Pro                 | Poslovni procesi            | Business Manager       |
| ArcSite                  | Terenske meritve in risanje | Mobilni monter         |

FenceProTools uporabimo kot vir za odkrivanje dodatnih rešitev, ne kot neposredno programsko referenco.

## 2. Pet ključnih konkurenčnih prednosti

Teh pet stvari bi obdržal kot obvezne cilje:

1. WPC CAD z natančnostjo 1 mm.
2. Avtomatski izračuni po pravilih proizvajalca.
3. Optimizacija razreza in odpadnega materiala.
4. Povezava CAD → kosovnica → kalkulacija → ponudba → montaža.
5. Enotna platforma za pisarno, stranko, monterja in direktorja.

## 3. Pomembna nadgradnja arhitekture: `rule_set`

To bi dodal že v arhitekturno zasnovo.

**Konstrukcijska pravila MARKEC**

# SI

Slovenija

# EU

Evropska pravila

# CUSTOM

Lastna pravila

Pravila bi morala vsebovati:

- dovoljene razmake in dimenzije;
- omejitve posameznih profilov;
- navodila proizvajalca;
- opozorila pri konstrukciji;
- vir pravila in njegovo različico;
- datum veljavnosti in potrditev odgovorne osebe.

Pomembno: `rule_set` naj bo ločen od `waste_rules`. Prvi določa konstrukcijske omejitve, drugi pa porabo in odpad materiala. Sistem ne sme ustvarjati vtisa, da je samodejno opravil statično presojo.

## 4. Kako bi nadaljeval razvoj

Predlagam naslednji vrstni red:

| Korak | Rezultat                                |
| ----- | --------------------------------------- |
| 1     | Pregled resničnih referenčnih vmesnikov |
| 2     | Primerjalni funkcionalni backlog        |
| 3     | Nadgradnja arhitekture z `rule_set`     |
| 4     | Dopolnitev profesionalnih vmesnikov     |
| 5     | Razvoj po potrjenih fazah               |

**Moje mnenje:** MARKEC ne sme postati še en ERP ali še en 3D-konfigurator. Njegova glavna prednost mora biti, da iz dejansko izmerjenega objekta nastane tehnično pravilna konstrukcija, iz nje materialni izračun, cena, ponudba in na koncu izvedbeni nalog za monterja.

To je smer, ki bi jo ohranil tudi pri nadaljnjem razvoju

