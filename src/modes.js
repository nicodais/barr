// These IDs are also used by the launcher, Series, and existing player saves.
// Public links predate the launcher IDs. In particular, ?mode=roam means
// Free Roam, while the timed Trail Hunt uses the internal ID 'roam'.
export const modes = [
  [
    'karak',
    'Karak Rush',
    'توصيل الكرك',
    'Deliver hot tea against the clock',
    'وصّل الكرك قبل انتهاء الوقت',
    'M5 9h14l-2 12H7L5 9Zm1 4h12M9 6c2-2-2-2 0-4m5 4c2-2-2-2 0-4',
  ],
  [
    'roam',
    'Trail Hunt',
    'صيد العلامات',
    'Find six flags in any order',
    'اجمع ستة أعلام بأي ترتيب',
    'M7 17h9a3 3 0 1 0 0-6H8a3 3 0 1 1 0-6h6M7 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM20 5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
  ],
  [
    'free',
    'Free Roam',
    'تجوال حر',
    'Explore at your own pace',
    'استكشف على مهلك',
    'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM16 8l-2 6-6 2 2-6z',
  ],
  [
    'sport',
    'Dune Bash',
    'تطعيس',
    'Link drifts and jumps',
    'اربط الانزلاقات والقفزات',
    'M2 16c6 0 8-9 19-9-4 1-6 5-5 9m-5 3c4 0 6-3 11-3M3 9l3-3-3-3m5 6 3-3-3-3',
  ],
]
export const modeIds = modes.map(([id]) => id)
export function linkedMode(value) {
  if (value === 'bash') return 'sport'
  if (value === 'roam') return 'free'
  if (value === 'hunt') return 'roam'
  return modeIds.includes(value) ? value : null
}
