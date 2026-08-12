export interface Holiday {
  date: string  // YYYY-MM-DD
  name: string
}

const holidays: Holiday[] = [
  { date: '2026-01-01', name: '元旦' },
  { date: '2026-02-17', name: '春节' },
  { date: '2026-04-05', name: '清明' },
  { date: '2026-05-01', name: '劳动节' },
  { date: '2026-06-01', name: '儿童节' },
  { date: '2026-06-22', name: '端午' },
  { date: '2026-09-25', name: '中秋' },
  { date: '2026-10-01', name: '国庆' },
]

const holidayMap = new Map<string, string>()
for (const h of holidays) {
  holidayMap.set(h.date, h.name)
}

export function getHoliday(dateStr: string): string | undefined {
  return holidayMap.get(dateStr)
}
