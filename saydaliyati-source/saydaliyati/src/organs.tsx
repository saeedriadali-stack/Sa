// Simple line drawings of what each drug group acts on. `fill` is the soft body, `lines` the detail.
const ART: Record<string, { label: string; fill: string; lines: string }> = {
  analgesic: { label: 'الجهاز العصبي ومراكز الألم', fill: 'M32 8a18 18 0 0 0-18 18c0 7 4 12 8 15v13h18v-8h6c3 0 4-2 4-5v-7l5-2-5-8A18 18 0 0 0 32 8z', lines: 'M30 16l-5 9h7l-4 9' },
  antibiotic: { label: 'البكتيريا المسبِّبة للعدوى', fill: 'M16 24h32a8 8 0 0 1 0 16H16a8 8 0 0 1 0-16z', lines: 'M8 32H2 M62 32h-6 M20 24l-3-8 M32 24v-9 M44 24l3-8 M20 40l-3 8 M32 40v9 M44 40l3 8 M22 32h4 M34 32h8' },
  cardio: { label: 'القلب والأوعية الدموية', fill: 'M32 56C14 44 8 33 8 24a12 12 0 0 1 24-3a12 12 0 0 1 24 3c0 9-6 20-24 32z', lines: 'M32 21c0-6 3-11 9-13 M26 13c-2-3-5-5-9-5 M14 34h8l3-6 5 12 4-9 3 3h13' },
  lipid: { label: 'الشرايين', fill: 'M4 20h56v24H4z', lines: 'M4 20h56 M4 44h56 M16 20c4 7 14 7 18 0 M30 44c4-7 14-7 18 0 M10 32h6 M46 32h8' },
  blood: { label: 'الدم', fill: 'M32 6s18 20 18 32a18 18 0 0 1-36 0C14 26 32 6 32 6z', lines: 'M24 40a8 8 0 0 0 8 8' },
  diabetes: { label: 'البنكرياس وسكر الدم', fill: 'M8 30c0-6 6-9 12-7c6 2 10 1 16-1c8-3 20 0 20 8c0 6-8 6-14 6c-8 0-10 6-18 6c-9 0-16-5-16-12z', lines: 'M14 30c6 2 12 3 20 2s14-2 18 0 M24 31v5 M36 30v4' },
  gi: { label: 'المعدة والأمعاء', fill: 'M24 6v10c0 6 14 4 21 11c7 8 2 24-12 26c-12 2-20-6-21-15c5 3 10 2 12-3c2-6-6-9-6-18V6z', lines: 'M24 6h-6 M12 38c-3-1-5-4-6-7 M30 24c5 2 9 5 10 10' },
  allergy: { label: 'الأنف والجهاز المناعي', fill: 'M30 6c0 16-14 26-14 36c0 6 6 8 10 6c3 4 9 4 12 0c4 2 10 0 10-6c0-10-12-20-12-36z', lines: 'M26 48c2-2 4-2 6 0 M38 48c-2-2-4-2-6 0 M52 14l4-3 M54 22h5 M10 16l-4-3' },
  resp: { label: 'الرئتان والقصبات', fill: 'M24 18c-9 4-15 16-15 28c0 6 4 8 9 6l6-3c2-1 3-3 3-6V22c0-3-1-4-3-4z M40 18c9 4 15 16 15 28c0 6-4 8-9 6l-6-3c-2-1-3-3-3-6V22c0-3 1-4 3-4z', lines: 'M32 6v16 M32 22c-2 0-4 1-5 3 M32 22c2 0 4 1 5 3 M16 38c3-2 6-2 8 0 M48 38c-3-2-6-2-8 0' },
  derm: { label: 'الجلد', fill: 'M6 22h52v14H6z', lines: 'M6 22h52 M6 36c8 5 12-5 20 0s12-5 20 0s8 3 12 0 M6 50h52 M22 22V8 M40 22V12 M22 22c0 10 4 16 4 22 M40 22c0 8-3 14-3 20' },
  antifungal: { label: 'الفطريات والفيروسات', fill: 'M32 16a16 16 0 1 0 0 32a16 16 0 1 0 0-32z', lines: 'M32 16V6 M32 58V48 M16 32H6 M58 32H48 M20.7 20.7l-7-7 M50.3 50.3l-7-7 M43.3 20.7l7-7 M13.7 50.3l7-7 M27 28h.1 M37 30h.1 M31 38h.1' },
  neuro: { label: 'الدماغ والأعصاب', fill: 'M32 12c-4-5-13-4-15 2c-6 1-9 8-6 13c-3 5 0 12 6 13c2 6 11 7 15 2c4 5 13 4 15-2c6-1 9-8 6-13c3-5 0-12-6-13c-2-6-11-7-15-2z', lines: 'M32 12v30 M22 20c3 0 5 2 5 5 M42 20c-3 0-5 2-5 5 M20 32c3-1 6 0 7 3 M44 32c-3-1-6 0-7 3 M32 42c0 6 3 10 8 12' },
  hormone: { label: 'الغدة الدرقية والغدد', fill: 'M32 30c-3-2-5-8-9-12c-4 0-9 6-9 16c0 9 5 16 10 16c4 0 6-6 8-8c2 2 4 8 8 8c5 0 10-7 10-16c0-10-5-16-9-16c-4 4-6 10-9 12z', lines: 'M28 4v13 M36 4v13 M28 9h8' },
  urology: { label: 'الكلى والمسالك والبروستاتا', fill: 'M26 8c-10 0-16 10-16 24s6 24 16 24c7 0 9-6 9-11c0-5-4-8-4-13s4-8 4-13c0-5-2-11-9-11z', lines: 'M31 32c9 0 16 8 18 24 M22 20c-3 3-4 8-4 12' },
  vitamin: { label: 'العظام والدم', fill: 'M20 14a6 6 0 1 1 9 5l16 16a6 6 0 1 1 5 9a6 6 0 1 1-9-5L25 23a6 6 0 1 1-5-9z', lines: 'M30 26l8 8' },
}

export const organLabel = (categoryId: string) => ART[categoryId]?.label ?? ''

export function Organ({ category, size = 44 }: { category: string; size?: number }) {
  const a = ART[category]
  if (!a) return null
  return (
    <svg className="organ" width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={a.label}>
      <path d={a.fill} fill="currentColor" fillOpacity=".2" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
      <path d={a.lines} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
