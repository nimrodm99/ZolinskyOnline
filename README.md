# זולינסקי (Zolinsky) — השוואת סלי קניות בישראל

אתר ו-PWA (אפליקציה ניתנת להתקנה במובייל) בעברית (RTL) להשוואת סלי קניות בין **שופרסל**, **ויקטורי**, **רמי לוי**, **קרפור** ו**חצי חינם** — על בסיס נתוני השקיפות הציבוריים של **חוק המזון**.

מבוסס על קוד ההשוואה ודוחות ה-PDF של [TitinskyOnline](https://github.com/nimrodm99/TitinskyOnline), ללא נגיעה בריפו המקורי.

## עקרונות מוצר ופרטיות

- **פרטיות מלאה על המכשיר**: רשימות הקניות נשמרות אך ורק ב-`IndexedDB` / `localStorage` במכשיר המשתמש. אין הרשמה, אין אימייל, ואין שמירת רשימות משתמשים ב-Supabase או בשרת.
- **גיבוי ושיתוף ללא שרת**: ייצוא וייבוא קובץ JSON + קישור שיתוף המקודד בקטע `#list=` ב-URL (אינו מגיע אפילו ללוגים של השרת).
- **ללא עלות AI וללא דפדפן חי**: שני מצבי השוואה בלבד — **סופר-מהיר (טורבו)** ו**מהיר (מורחב + בחירת חלופות)**.
- **PDF + פרומפט מוכן לסוכן ה-AI שלכם**: דוח PDF בעברית (RTL) שנוצר ישירות בקוד (ללא AI), כולל פרומפט מוכן להעתקה בתוך ה-PDF ועל המסך עם הוראה מפורשת לעצור לפני תשלום.

## החלפת דמות הקמע (Mascot)

כרגע מוטמע איור וקטורי מקורי ללא כיפה (`public/images/zolinsky-mascot.svg`).  
כשתרצו להחליף לקובץ התמונה שלכם:

```powershell
# שמרו את התמונה שלכם כ-public/images/zolinsky-mascot.png (או העבירו --input <path>)
npm run icons:generate -- --input C:\path\to\your-mascot.png
```

הסקריפט מייצר מחדש את כל הגדלים: `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`, `favicon.ico`, ו-`og-image.png`.

## הרצה מקומית ובדיקות

```powershell
npm install
npm run dev           # פיתוח מקומי (http://localhost:3000)
npm run test          # בדיקות TypeScript (השוואה, קודק, פרומפט, PDF)
npm run test:python   # בדיקות רגרסיה Python (סורק שקיפות ומחולל PDF)
npm run lint          # בדיקות איכות קוד
npm run build         # בנייה לפרודקשן
```

## סנכרון מחירים ציבוריים (אופציונלי — Supabase)

ברירת המחדל עובדת ישירות מתוך תמונת המצב הציבורית שב-`data/catalogs/*.json.gz` (~46,750 מוצרים).  
בנוסף, קיים workflow יומי ב-GitHub Actions (`.github/workflows/refresh-prices.yml`) שמעדכן את קבצי השקיפות בכל בוקר.

אם תרצו גם לחבר Supabase (למחירי שקיפות ציבוריים **בלבד** — לעולם לא לרשימות משתמשים):
1. הריצו את [`supabase/schema.sql`](supabase/schema.sql) ב-SQL Editor של Supabase.
2. הוסיפו משתני סביבה ב-Vercel (ראו [`.env.example`](.env.example)):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
3. אופציונלי: הוסיפו ל-GitHub Secrets גם `SUPABASE_SERVICE_ROLE_KEY` כדי שהעדכון היומי יסנכרן גם ל-Supabase.
