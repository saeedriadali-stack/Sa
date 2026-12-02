export type Regime = 'sharia' | 'intiqal'
export type Gender = 'm' | 'f'
export type Rel =
  | 'husband' | 'wife' | 'son' | 'daughter' | 'father' | 'mother' | 'grandfather'
  | 'grandmotherPat' | 'grandmotherMat' | 'brotherFull' | 'sisterFull' | 'brotherPat' | 'sisterPat'
  | 'brotherMat' | 'sisterMat' | 'uncleFull' | 'unclePat'

export interface Person { id: string; name: string; gender: Gender; deceased?: boolean; deathDate?: string; notes?: string }

/** `via` is the id of another entry of the same estate; `rel` is then 'son' | 'daughter' of that entry's person. */
export interface HeirEntry { id: string; personId: string; rel: Rel; via?: string; predeceased?: boolean }

export interface CertRow { personId: string; shares: string }
export interface Certificate { number?: string; date?: string; court?: string; base?: string; rows: CertRow[]; use: boolean }

/** Takharuj: an heir leaves the estate; an empty `to` means all remaining heirs. */
export interface Exit { personId: string; to: string[] }

export interface Estate {
  id: string; personId: string; heirs: HeirEntry[]; wasiyya?: boolean
  cert: Partial<Record<Regime, Certificate>>; exits: Exit[]; seq?: number
}

export interface Owner { personId: string; share: string }
export interface Transfer { id: string; date: string; kind: 'sale' | 'gift'; fromId: string; toId: string; fraction: string }
/** Which land record the block and parcel numbers come from; the same numbers mean different land in each. */
export type Registry = 'maliya' | 'jordanian' | 'palestinian'
export interface Parcel {
  id: string; registry?: Registry; governorate: string; locality: string; blockNo: string; blockName?: string
  quarter?: string; parcelNo: string; area?: number; landType: 'mulk' | 'miri'
  typeChange?: { date: string; to: 'mulk' | 'miri' }; owners: Owner[]; transfers: Transfer[]
  coords?: string; link?: string; notes?: string
}
export type DocKind = 'objection' | 'annotation' | 'decision' | 'urgent' | 'letter'
export type DocSource = 'settlement' | 'firstInstance' | 'magistrate' | 'other'
export interface DocFile { id: string; name: string; type: string; size: number }
/** An incoming court paper: objection, annotations (مشروحات), decision, urgent request, or any other letter. */
export interface Doc {
  id: string; kind: DocKind; source: DocSource; sourceName?: string
  /** The number printed on the paper itself, e.g. "45/2025". */
  number?: string
  /** Our own running number within the kind, used when the paper carries none. */
  serial: number
  date?: string; receivedAt: string; subject?: string; parties?: string
  locality?: string; blockNo?: string; parcelNo?: string; parcelId?: string
  nextHearing?: string; needsReply: boolean; replyDue?: string
  replied: boolean; repliedAt?: string; replyText?: string
  /** Number of our outgoing reply letter. */
  outNumber?: string
  /** Sessions already held, oldest first; `nextHearing` is the one still to come. */
  hearings?: { date: string; note?: string }[]
  /** What the paper asks the department to do, in a line. */
  requested?: string
  /** The sentences of the paper each date was taken from, for a quick check by eye. */
  evidence?: string
  text?: string; files: DocFile[]; notes?: string
}

/** A table posted for a block (تعليق), e.g. the schedule of rights; objections run for a set number of days from it. */
export type PostingKind = 'rights' | 'claims' | 'announcement' | 'other'
export interface Posting {
  id: string; locality: string; blockNo: string; blockName?: string; kind: PostingKind
  postedAt: string; source: 'facebook' | 'authority' | 'manual'; link?: string; notes?: string
  /** The quarter (حي) the table covers, when the announcement names one. */
  quarter?: string; quarterNo?: string
  /** The last day for objections as the announcement states it; without it the usual allowance is counted from `postedAt`. */
  endsAt?: string
}
/** One office's figures for one month; `values` is keyed by indicator id. */
export interface MonthlyReport {
  id: string; office: string; month: string; values: Record<string, number>; notes?: string; files: DocFile[]; text?: string
  /** What the office wrote in words under the form's headings (achievements, obstacles, needs), as read from its report. */
  written?: { label: string; text: string }[]
  /** The office's entries for each list item, keyed by indicator id: one array of cells per entry, in the item's column order. */
  lists?: Record<string, string[][]>
}
/** One person named in a seizure order (حجز) on their property. A letter naming several people is several of these sharing its file. */
export interface Seizure { id: string; name: string; idNo?: string; number?: string; date?: string; source?: string; amount?: string; notes?: string; lifted?: boolean; liftedAt?: string; files: DocFile[]; text?: string; addedAt: string }
/**
 * A row of the monthly report. Most take one figure per office; a 'list' item takes entries instead (a block, its town, its area),
 * under the column headings the department's form gives it.
 */
export interface Indicator { id: string; label: string; kind?: 'value' | 'list'; columns?: string[] }

export interface Office { name: string; authority: string; signatory: string; title: string }
export interface Settings {
  grandfatherBlocksSiblings: boolean; mushtaraka: boolean; raddToSpouse: boolean
  office: Office
  /** Days allowed for a reply, counted from the day the paper was received. */
  replyDays: Record<DocKind, number>
  /** Field offices that send a monthly report. */
  offices: string[]
  /** The rows of the monthly report. */
  indicators: Indicator[]
  /** Towns of the governorate, used to recognise a town in pasted text. */
  localities: string[]
  /** Days allowed for objections after a table is posted. */
  postingDays: number
  /** The department's own blank monthly report (Word), filled with the figures on export. */
  reportTemplate?: DocFile
  /** Where each figure goes in that form, when the AI worked it out from the form's text. */
  reportTemplateMap?: { items: string[]; cells: { label: string; office: string; table: number; row: number; col: number }[] }
  links: { facebook: string; authority: string }
}
export interface Db {
  version: 1; persons: Person[]; estates: Estate[]; parcels: Parcel[]; docs: Doc[]
  postings: Posting[]; reports: MonthlyReport[]; seizures: Seizure[]
  /** The department's own remarks for a month, keyed "YYYY-MM". */
  monthNotes: Record<string, string>
  settings: Settings
}

export const DEFAULT_SETTINGS: Settings = {
  grandfatherBlocksSiblings: true, mushtaraka: false, raddToSpouse: true,
  office: { name: 'دائرة تسوية قلقيلية', authority: '', signatory: '', title: '' },
  replyDays: { objection: 14, annotation: 7, decision: 7, urgent: 2, letter: 7 },
  offices: ['مكتب عزون', 'مكتب كفر ثلث', 'مكتب حجة', 'مكتب جينصافوط'],
  // Starter rows only: the real ones are whatever the offices' report form lists.
  indicators: [
    { id: 'parcels', label: 'القطع المنجزة' }, { id: 'claims', label: 'الادعاءات المستلمة' }, { id: 'objections', label: 'الاعتراضات المقدَّمة' },
    { id: 'blocks', label: 'الأحواض المنجزة' }, { id: 'posted', label: 'جداول الحقوق المعلَّقة' }, { id: 'visitors', label: 'المراجعون' },
  ],
  localities: ['قلقيلية', 'عزون', 'كفر ثلث', 'حجة', 'جينصافوط', 'حبلة', 'جيوس', 'كفر قدوم', 'فلامية', 'كفر لاقف', 'النبي الياس', 'راس عطية', 'سنيريا', 'بيت أمين', 'عزبة سلمان', 'عزبة الطبيب', 'عسلة', 'الفندق', 'باقة الحطب', 'إماتين', 'فرعطة', 'جيت', 'صير', 'راس طيرة', 'الضبعة', 'واد الرشا', 'المدور', 'عزبة الأشقر', 'عزبة جلعود', 'خربة سلمان'],
  postingDays: 30,
  links: { facebook: '', authority: '' },
}
