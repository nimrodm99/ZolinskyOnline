import { Database, HardDrive, Lock, ShieldCheck } from "lucide-react";

export function PrivacySection() {
  return (
    <section
      id="privacy"
      className="no-print rounded-3xl border border-emerald-200 bg-gradient-to-l from-emerald-50 to-white p-5 sm:p-6"
    >
      <div className="mb-3 flex items-center gap-2.5">
        <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-700 text-white">
          <ShieldCheck className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-lg font-extrabold text-slate-900">הפרטיות שלכם קודמת להכול</h2>
          <p className="text-xs font-semibold text-emerald-800">
            הרשימות נשמרות רק על המכשיר שלכם — שום מידע אישי לא נשלח אלינו
          </p>
        </div>
      </div>

      <div className="grid gap-3 text-xs leading-relaxed text-slate-700 sm:grid-cols-3">
        <div className="rounded-2xl border border-emerald-100 bg-white p-3.5">
          <div className="mb-1 flex items-center gap-1.5 font-extrabold text-slate-900">
            <HardDrive className="h-4 w-4 text-emerald-700" />
            אחסון מקומי בלבד
          </div>
          <p>
            כל רשימות הקניות נשמרות ישירות בדפדפן שלכם (IndexedDB / Local Storage) ונשמרות גם לאחר
            סגירת האתר או רענון.
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-100 bg-white p-3.5">
          <div className="mb-1 flex items-center gap-1.5 font-extrabold text-slate-900">
            <Lock className="h-4 w-4 text-emerald-700" />
            ללא חשבונות וללא אימייל
          </div>
          <p>
            אין הרשמה, אין סיסמאות ואין שמירת רשימות משתמשים בשרת או ב-Supabase. כדי לשחזר או
            להעביר לטלפון חדש — השתמשו בייצוא לקובץ או בקישור שיתוף.
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-100 bg-white p-3.5">
          <div className="mb-1 flex items-center gap-1.5 font-extrabold text-slate-900">
            <Database className="h-4 w-4 text-emerald-700" />
            רק מחירי שקיפות ציבוריים
          </div>
          <p>
            מסד הנתונים שלנו מכיל אך ורק את מחירי השקיפות הציבוריים של רשתות השיווק לפי חוק המזון.
          </p>
        </div>
      </div>
    </section>
  );
}
