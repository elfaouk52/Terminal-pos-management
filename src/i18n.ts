import { useSyncExternalStore } from 'react'

export type Language = 'ar' | 'en'
const listeners = new Set<() => void>()
function initialLanguage(): Language {
  try { return globalThis.localStorage?.getItem('pos-language') === 'ar' ? 'ar' : 'en' } catch { return 'en' }
}
let language = initialLanguage()
function reflectDirection() {
  if (typeof document === 'undefined') return
  document.documentElement.lang = language
  document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr'
}
reflectDirection()
export function setLanguage(next: Language) {
  if (next !== 'en' && next !== 'ar') return
  const changed = next !== language
  language = next
  reflectDirection()
  try { globalThis.localStorage?.setItem('pos-language', next) } catch { /* Private browsing may disable storage. */ }
  if (changed) listeners.forEach(listener => listener())
}
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
export function useLanguage(): Language {
  return useSyncExternalStore(subscribe, () => language, () => 'en' as Language)
}
export function t(message: string): string {
  return language === 'ar' && Object.prototype.hasOwnProperty.call(strings, message) ? strings[message] : message
}
const strings: Record<string, string> = {
  'Language': 'اللغة', 'Users & roles': 'المستخدمون والصلاحيات', 'Sign out': 'تسجيل الخروج',
  'Users and roles': 'المستخدمون والصلاحيات', 'Close': 'إغلاق', 'Name': 'الاسم',
  'Email': 'البريد الإلكتروني', 'Role': 'الدور', 'Add user': 'إضافة مستخدم',
  'Save permissions': 'حفظ الصلاحيات', 'Cancel edit': 'إلغاء التعديل', 'Refresh users': 'تحديث المستخدمين',
  'Edit': 'تعديل', 'Resend invitation': 'إعادة إرسال الدعوة', 'Viewer': 'مشاهد',
  'Operations manager': 'مدير العمليات', 'Device manager': 'مدير الأجهزة', 'Finance manager': 'مدير المالية',
  'Unable to save language.': 'تعذّر حفظ اللغة.'
}
