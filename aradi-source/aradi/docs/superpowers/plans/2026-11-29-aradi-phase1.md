# أراضي (Phase 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A local-only Arabic web app that computes each living owner's share in a land parcel through chained deaths, under Sharia (mulk) or intiqal (miri) rules, and checks court certificates against its own arithmetic.

**Architecture:** Pure TypeScript engines (`src/lib`) with exact BigInt fractions and no UI imports; a React UI on top reading/writing one JSON database in `localStorage`. An estate belongs to a person; a parcel replays deaths and transfers in date order using the regime in force at each death.

**Tech Stack:** React 19, TypeScript, Vite, Vitest, vite-plugin-singlefile (same versions as `saydaliyati-source/saydaliyati/package.json`).

**Spec:** `aradi/docs/superpowers/specs/2026-11-29-aradi-design.md`

## Global Constraints

- Everything lives under `aradi/`. Nothing outside it changes; `.github/workflows/deploy.yml` is not touched and the app is not published.
- No network requests of any kind from the app. The only outbound thing is a link the user clicks to open `https://geopst.com/map`.
- All shares are exact fractions (`bigint` numerator/denominator). No floating point until display of percent and area.
- Every computed share carries an Arabic reason string. Any case an engine does not cover returns `unsupported` with a message; it never guesses.
- UI is Arabic, `dir="rtl"`, usable at 360px width.
- Intiqal rules and the three Sharia defaults are unverified by a specialist: the UI says so next to results.

## Review Focus

1. Heir list with nobody alive, or only predeceased entries: estate returns `unsupported`, parcel keeps the share under the deceased as «تركة غير محصورة».
2. Circular or out-of-order deaths (A inherits from B who inherits from A; undated deaths): parcel computation terminates and warns.
3. Certificate shares that do not sum to the stated base, or name a person not in the heir list: comparison reports it, computation does not crash.
4. Importing a backup file that is not ours or is truncated: rejected with a message, existing data untouched.
5. Original owners' shares not summing to 1, or a transfer larger than what the seller holds: warning shown, totals row shows the real sum.

Each is pinned by a test in the task that owns the code (Tasks 4, 5, 4, 6, 5).

---

## Data types (`src/lib/types.ts`, produced in Task 1, used everywhere)

```ts
export type Regime = 'sharia' | 'intiqal'
export type Gender = 'm' | 'f'
export type Rel = 'husband'|'wife'|'son'|'daughter'|'father'|'mother'|'grandfather'
  |'grandmotherPat'|'grandmotherMat'|'brotherFull'|'sisterFull'|'brotherPat'|'sisterPat'
  |'brotherMat'|'sisterMat'|'uncleFull'|'unclePat'
export interface Person { id: string; name: string; gender: Gender; deceased?: boolean; deathDate?: string; notes?: string }
/** `via` = id of another entry in the same estate; then rel is 'son'|'daughter' of that entry's person. */
export interface HeirEntry { id: string; personId: string; rel: Rel; via?: string; predeceased?: boolean }
export interface CertRow { personId: string; shares: string }          // integer as string
export interface Certificate { number?: string; date?: string; court?: string; base?: string; rows: CertRow[]; use: boolean }
export interface Exit { personId: string; to: string[] }               // takharuj; empty `to` = all remaining heirs
export interface Estate { id: string; personId: string; heirs: HeirEntry[]; wasiyya?: boolean;
  cert: Partial<Record<Regime, Certificate>>; exits: Exit[]; seq?: number }
export interface Owner { personId: string; share: string }             // "n/d"
export interface Transfer { id: string; date: string; kind: 'sale'|'gift'; fromId: string; toId: string; fraction: string }
export interface Parcel { id: string; governorate: string; locality: string; blockNo: string; blockName?: string;
  quarter?: string; parcelNo: string; area?: number; landType: 'mulk'|'miri';
  typeChange?: { date: string; to: 'mulk'|'miri' }; owners: Owner[]; transfers: Transfer[];
  coords?: string; link?: string; notes?: string }
export interface Settings { grandfatherBlocksSiblings: boolean; mushtaraka: boolean; raddToSpouse: boolean }
export interface Db { version: 1; persons: Person[]; estates: Estate[]; parcels: Parcel[]; settings: Settings }
```

Defaults: `{ grandfatherBlocksSiblings: true, mushtaraka: false, raddToSpouse: true }`.

### Task 1: Scaffold and fractions

**Files:** `aradi/package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/lib/types.ts`, `src/lib/frac.ts`, `tests/frac.test.ts`

**Produces:** `Frac = { n: bigint; d: bigint }` always reduced with `d > 0`; `F(n, d?)`, `parse("n/d")`, `str`, `add`, `sub`, `mul`, `div`, `eq`, `cmp`, `sum(list)`, `lcmDen(list): bigint`, `ZERO`, `ONE`, `toNumber`.

- [ ] Tests: `str(add(F(1,6), F(1,3))) === '1/2'`; `str(F(4,-8)) === '-1/2'`; `lcmDen([F(1,8),F(1,6)]) === 24n`; `parse('x')` throws.
- [ ] Implement, `npm test` passes, commit.

### Task 2: Sharia engine

**Files:** `src/lib/sharia.ts`, `tests/sharia.test.ts`

**Produces:**
```ts
export type Cls = Rel | 'sonLine'      // male-line descendant below a son
export interface Claimant { key: string; cls: Cls; gender: Gender; depth: number }  // depth: 1 = child / sibling / uncle; 2+ = their male-line issue
export interface Share { key: string; share: Frac; reason: string }
export type Solved = { ok: true; shares: Share[]; notes: string[] } | { ok: false; message: string }
export function solveSharia(claimants: Claimant[], s: Settings): Solved
```
Male-line issue of brothers/uncles use `cls` of the ancestor (`brotherFull`, `unclePat`…) with `depth ≥ 2`.

Rules as listed in the spec section «محرّك الفريضة الشرعية»; residuary order: son line, father, grandfather, full brother, full sister with daughters, paternal brother, paternal sister with daughters, then nephews/uncles/cousins by depth first and full before paternal. `grandfatherBlocksSiblings: false` with grandfather and siblings both present returns `ok: false`.

- [ ] Tests (heirs → shares, each must sum to 1):

| Heirs | Expected |
|---|---|
| wife, son, daughter | wife 1/8, son 7/12, daughter 7/24 |
| husband, 2 daughters, mother | awl to 13: husband 3/13, daughters 4/13 each, mother 2/13 |
| husband, father, mother | husband 1/2, mother 1/6, father 1/3 (umariyya) |
| wife, father, mother | wife 1/4, mother 1/4, father 1/2 (umariyya) |
| daughter, son's daughter, full sister | 1/2, 1/6, 1/3 |
| mother, daughter | radd: mother 1/4, daughter 3/4 |
| wife only | 1 (radd to spouse) ; with `raddToSpouse:false` → `ok:false` |
| husband, mother, 2 maternal brothers, full brother | 1/2, 1/6, 1/6 each, full brother 0 «لم يبقَ شيء» ; with `mushtaraka:true` maternal+full share 1/3 equally |
| father, daughter | daughter 1/2, father 1/2 |
| 2 daughters, son's daughter, son's son's son | daughters 1/3 each; son's daughter 1/9, great-grandson 2/9 |
| full sister, paternal sister, paternal uncle | 1/2, 1/6, 1/3 |
| mother, 2 full brothers, father | mother 1/6, father 5/6, brothers 0 «محجوب بالأب» |
| 3 wives, full brother | wives 1/12 each, brother 3/4 |
| full brother's son, paternal brother | paternal brother 1, nephew 0 |
| (none) | `ok:false` |

- [ ] Implement until green, commit.

### Task 3: Intiqal engine

**Files:** `src/lib/intiqal.ts`, `tests/intiqal.test.ts`

**Produces:**
```ts
export interface INode { key: string; rel: Rel; alive: boolean; children: INode[] }   // children = son/daughter entries via this one
export function solveIntiqal(nodes: INode[]): Solved
```
Rules: first degree = descendants per stirpes, equal by gender, dead branch replaced by its issue, dead branch without issue dropped. With first degree: spouse(s) 1/4 shared, each living parent 1/6, rest to descendants. No descendants: spouse 1/2; remainder split in halves, father's half to father or else per stirpes to full+paternal siblings, mother's half to mother or else to full+maternal siblings; an empty side falls to the other side. No first or second degree and a spouse only: spouse 1. Anything involving grandparents, uncles or their issue: `ok:false` «الدرجة الثالثة تُدخل يدوياً».

- [ ] Tests: wife+son+daughter → 1/4, 3/8, 3/8. Son + (dead daughter with 2 children) → 1/2, 1/4, 1/4. Husband+father+mother+2 sons → 1/4, 1/6, 1/6, 5/24 each. Wife+father+(mother dead)+full brother+maternal sister → wife 1/2, father 1/4, brother 1/8, sister 1/8. Mother + paternal brother, father dead → 1/2, 1/2. Uncle only → `ok:false`.
- [ ] Implement, commit.

### Task 4: Estate resolution

**Files:** `src/lib/estate.ts`, `tests/estate.test.ts`

**Consumes:** Tasks 2–3. **Produces:**
```ts
export interface Row { entryId?: string; personId: string; share: Frac; reason: string }
export type EstateResult =
  | { ok: true; source: 'computed'|'certificate'; rows: Row[]; byPerson: Map<string, Frac>; notes: string[] }
  | { ok: false; message: string }
export function computeEstate(db: Db, e: Estate, regime: Regime): EstateResult   // engines + wasiyya + exits, ignores certificate
export function estateShares(db: Db, e: Estate, regime: Regime): EstateResult    // certificate if present and `use`, else computeEstate
export interface CertCheck { base: bigint; sumOk: boolean; rows: { personId: string; cert: Frac; computed: Frac|null; match: boolean }[];
  missingInCert: string[]; unknownInCert: string[]; allMatch: boolean }
export function checkCertificate(db: Db, e: Estate, regime: Regime): CertCheck | null
```
Mapping entries → claimants: entries flagged `predeceased` are not claimants; a `via` chain through sons/brothers/uncles gives male-line depth; issue through a daughter or sister is not a Sharia heir (row with share 0, reason «من ذوي الأرحام»). Wasiyya (Sharia only, when `e.wasiyya`): children of each predeceased son who inherit nothing get what that son would take if alive, total capped at 1/3, split 2:1; the rest is scaled by the remainder. Exits applied last, proportionally to the recipients' shares.

- [ ] Tests: wasiyya — son + predeceased son with 1 son and 1 daughter → living son 2/3, grandson 2/9, granddaughter 1/9 (capped at 1/3). Exit — wife, son, daughter with daughter exiting to all → wife 3/17, son 14/17. Certificate — wife 3, son 14, daughter 7, base 24 vs computed → `allMatch`; change daughter to 8 → `sumOk:false`, daughter `match:false`; add unknown person → listed in `unknownInCert`. Empty heir list → `ok:false`. Only predeceased entries → `ok:false`.
- [ ] Implement, commit.

### Task 5: Parcel computation

**Files:** `src/lib/parcel.ts`, `tests/parcel.test.ts`

**Produces:**
```ts
export interface Holding { personId: string; share: Frac; unsettled: boolean }
export interface Step { kind: 'death'|'transfer'; date?: string; personId: string; regime?: Regime; amount: Frac;
  to: { personId: string; share: Frac }[]; source?: 'computed'|'certificate' }
export interface ParcelResult { holdings: Holding[]; steps: Step[]; warnings: string[]; total: Frac; base: bigint }
export function regimeAt(p: Parcel, date?: string): Regime
export function computeParcel(db: Db, p: Parcel): ParcelResult
export function holdingsOfPerson(db: Db, personId: string): { parcel: Parcel; share: Frac }[]
```
Deaths and transfers are replayed by date; undated deaths go after dated ones by `estate.seq`. After the pass, any holder with an estate is processed again until stable, at most `persons.length + 1` rounds, then a warning «تسلسل دائري».

- [ ] Tests: two-generation chain — owner (mulk) dies leaving wife, son, daughter; son then dies leaving his mother and a daughter → mother 1/8 + 7/72 = 2/9, sister 7/24 + 7/36 = 35/72… assert exact values computed by hand in the test and total 1. Same family on a `miri` parcel gives different shares. `typeChange` switches regime between the two deaths. Missing estate → holding `unsettled`. Owners summing to 3/4 → warning, `total` 3/4. Transfer exceeding holding → warning and clamped. A↔B circular estates terminate with warning.
- [ ] Implement, commit.

### Task 6: Storage and backup

**Files:** `src/lib/store.ts`, `tests/store.test.ts`

**Produces:** `emptyDb()`, `loadDb()`, `saveDb(db)`, `exportJson(db): string`, `importJson(text): Db` (throws Arabic `Error` on anything without `version: 1` and the three arrays), `uid()`, `useDb()` React hook returning `[db, update(fn)]`, `toCsv(db, parcel, result): string`.

- [ ] Tests: round trip; `importJson('{}')`, `importJson('not json')`, truncated export all throw; CSV has a header row and one line per holding.
- [ ] Implement, commit.

### Task 7: UI

**Files:** `src/main.tsx`, `src/App.tsx`, `src/ui.tsx`, `src/labels.ts`, `src/styles.css`, `src/pages/{Parcels,ParcelPage,EstatePage,People,Report,Settings}.tsx`, `src/lib/geo.ts`

Screens as in the spec section «الشاشات». `geo.ts` exports `interface ParcelLocator { name: string; open(p: Parcel): string }` and `geopst` returning `https://geopst.com/map`. Estate page shows the solved case for both regimes in tabs, the certificate entry with per-heir «مطابق / فرق», wasiyya and takharuj controls. Parcel page shows owners, timeline with the regime used at each death, shares table (fraction, shares of common base, percent, area), tree, warnings, buttons: report, CSV, open in GeoPST. Settings holds the three Sharia switches, backup export/import and a sample-data loader.

- [ ] Build passes `tsc --noEmit`.
- [ ] Drive the app in Chromium with Playwright: create a parcel, owner, estate with heirs, see the shares table sum to 1; enter a matching and a mismatching certificate; print view renders; reload keeps data; 360px width has no horizontal scroll.
- [ ] `npm run build:single` produces one HTML file; commit.

## Self-review notes

- Spec items → tasks: parcel data (7), owners (5,7), estates and edit (4,7), both regimes (2,3), manual/certificate (4), chain (5), outputs (7), GeoPST button (7), backup/CSV (6), warnings (4,5), per-person holdings (5,7), transfers (5), takharuj (4), type change by date (5). Phase two (objections archive) is out of this plan.
- Publishing and PWA install are deliberately absent (spec: not published in this phase); the single HTML file works offline.
