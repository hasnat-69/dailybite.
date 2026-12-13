# DailyBite

Shared food habit tracker for two people. **Google Sheets is the database.**

```
Browser (React) → Vercel /api (password + proxy) → Google Apps Script → Google Sheets
```
The shared password and the Apps Script secret never reach the browser.

## 1. Google side (about 5 minutes)

1. Go to https://script.google.com, create a **New project**.
2. Replace the contents of `Code.gs` with `apps-script/Code.gs`.
3. Project Settings → tick **Show "appsscript.json" manifest file**, then paste in `apps-script/appsscript.json`.
4. Select the `setup` function and click **Run**. Approve the permissions. This creates the spreadsheet **DailyBite Database** (in your Drive, private) with all six sheets, and generates a secret.
5. Project Settings → **Script Properties** → copy the value of `API_SECRET`. This becomes `GAS_SECRET` below.
6. **Deploy → New deployment → Web app**: Execute as **Me**, Who has access **Anyone**. Copy the `/exec` URL. This becomes `GAS_URL`.
7. Set the Apps Script time zone (Project Settings) to yours.

If you change `Code.gs` later: Deploy → Manage deployments → Edit → New version.

## 2. Run locally (PC)

```bash
npm install
cp .env.example .env.local     # fill in the 4 values
npm i -g vercel
vercel dev                     # serves the app AND the /api functions
```
(`npm run dev` alone serves only the UI; the /api functions need `vercel dev`.)

## 3. Deploy

1. Push this folder to a GitHub repo.
2. vercel.com → Add New Project → import the repo (framework: Vite is auto-detected).
3. Add Environment Variables: `APP_PASSWORD`, `SESSION_SECRET` (32+ random characters), `GAS_URL`, `GAS_SECRET`.
4. Deploy. Open the URL on your phone and use "Add to Home Screen".

## Notes

- Dates default to the browser's local time; the Settings time zone only affects backend defaults.
- Photos are stored as an https image link (e.g. a Google Drive share link). Direct upload is not included.
- Reminders are browser notifications and only fire while the app is open; some mobile browsers don't support them.
- The Monthly_Summary and Yearly_Summary sheets are rebuilt from Food_Entries after every change. Editing them by hand has no effect on the app.
- To change the password, change `APP_PASSWORD` in Vercel and redeploy; to sign everyone out, change `SESSION_SECRET`.
- The UI uses plain Tailwind components rather than shadcn/ui.
