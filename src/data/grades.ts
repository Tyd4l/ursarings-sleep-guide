// Moon-phase grades. Percentile bands are the starting point from PLAN.md; tuned in step 2.
export type Grade = 'new' | 'half' | 'gibbous' | 'full' | 'bloodmoon';

export const GRADES: readonly { key: Grade; label: string; band: string; meaning: string }[] = [
  { key: 'new', label: 'New Moon', band: 'below 40%', meaning: 'Candy fodder' },
  { key: 'half', label: 'Half Moon', band: '40–75%', meaning: 'Placeholder' },
  { key: 'gibbous', label: 'Gibbous', band: '75–90%', meaning: 'Solid keeper' },
  { key: 'full', label: 'Full Ring', band: '90–98%', meaning: 'Ursaking-tier' },
  { key: 'bloodmoon', label: 'Bloodmoon', band: 'top 2%', meaning: 'As good as it gets' },
];

export const gradeLabel = (g: Grade) => GRADES.find((x) => x.key === g)?.label ?? g;
