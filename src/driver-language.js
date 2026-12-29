// Resolve at display time. The language can change in the garage
// after the car, route and first-run hints have already been created.
const tips = {
  welcome: 'خفّف الضغط على دواسة الوقود لاستعادة السيطرة عند الانزلاق.',
  menu: 'من القائمة أعلى اليمين يمكنك تغيير المركبة والصحراء وضغط الإطارات والوقت.',
  compass: 'اتبع علامة البوصلة لاكتشاف معلم قريب.',
  tyres:
    'خفّض ضغط الإطارات للرمال الناعمة وارفعه للقيادة بسرعة على الأرض الصلبة.',
}
export function driverTip(item, language = document.documentElement.lang) {
  return language === 'ar' ? (tips[item.id] ?? item.text) : item.text
}
const messages = {
  ROLLED: 'انقلاب',
  'SOFT CLIMB': 'صعود على رمل ناعم',
  DRIFT: 'انزلاق',
  TIPPING: 'خطر انقلاب',
}
function localFlag(text) {
  if (text.startsWith('AIR '))
    return 'قفزة \u2066' + text.slice(4, -1) + '\u2069 ث'
  if (text.startsWith('BANK ')) return 'ميل \u2066' + text.slice(5) + '\u2069'
  return messages[text] ?? text
}
export function driveFlags(tags, language = document.documentElement.lang) {
  if (!tags.length) return ''
  if (language !== 'ar') return tags.join('   ')
  let flags = localFlag(tags[0])
  for (let i = 1; i < tags.length; i++) flags += ' · ' + localFlag(tags[i])
  return flags
}
