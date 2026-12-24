# Mindful

A small, local prototype for the Mindful mental wellbeing project. It uses HTML, CSS, and vanilla JavaScript.

## Run locally

From this folder, run:

```sh
python3 -m http.server 8000
```

Then open <http://localhost:8000> in a browser. Do not open the HTML files directly with a `file://` URL; email verification needs the local HTTP address.

## Connect Supabase

1. Open the Supabase Dashboard for the project configured in `supabase-config.js`.
2. In **SQL Editor**, run [`supabase/schema.sql`](supabase/schema.sql). It creates the app's private data table, enables row-level security, and limits each row to its signed-in owner.
3. In **Authentication → URL Configuration**, set the Site URL to `http://localhost:8000` and add `http://localhost:8000/**` under Redirect URLs. The signup page sends its confirmation link back to `/account.html`, and Supabase only accepts redirect URLs on this allow list. Enable email/password sign-in. If an email already appears under Authentication → Users, sign in with it or use Forgot password; creating it a second time will fail. For a pending signup, use Resend confirmation email on the Create account form.
4. Open `http://localhost:8000/account.html`, create an account or sign in, then use Mindful. New check-ins, routine logs, journal entries, activities, goals, profile details, saved resources, and preferences sync to the signed-in user's Supabase row.

The browser code contains the Supabase publishable key, which is intended for client apps. Never add a Supabase secret or `service_role` key to these files. The database is protected by the row-level policies in the SQL setup.

Existing browser-only entries are not uploaded automatically. After signing in, the Account page offers an explicit import action. It shows the types/counts of local entries and asks before sending them to Supabase. Conflicting dates and settings keep the existing cloud values.

When signed out, Mindful uses this browser's `localStorage`. Signed-in data is cached locally for this browser and synced to the account; signing out restores the saved browser-only copy.

The Guidance page uses supportive prompt and keyword matching in the browser. It does not call Gemini or provide clinical advice. The prototype does not include shared community features.
