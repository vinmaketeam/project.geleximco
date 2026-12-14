# Google Sheets event viewer

The Google Sheets page lists all six workbook tabs after web sign-in and opens **1. Event Database** by default. Selecting a tab loads its rows on demand. Search and pagination apply to the selected tab. Refresh requests the latest values. After sign-in, Overview, Events, Schedule, Reports and CSV export use named Event Database records. Schedule uses the event date and time columns, including same-month ranges. A missing year is inferred only when that month has one unambiguous year in the same tab. Tasks displays internal communications and social posts by publication date. Overview links come from Tổng hợp các link. Partner and approval records have no source in this workbook. The optional local demo stays separate and never writes to Google.

## Local setup

1. In [Google Cloud](https://console.cloud.google.com/apis/library/sheets.googleapis.com), select the project and enable the Sheets API. Configure the OAuth audience and consent screen. For a testing app, add the intended Google account as a test user. Keep workspace access restricted to your organization where appropriate.
2. In [Google Auth Platform](https://console.cloud.google.com/auth/clients), create a **Web application** OAuth client. Register exactly `http://localhost:3000/api/sheets/callback` as an authorized redirect URI.
3. In the server directory, create `.env` from `.env.example` if absent. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET there. Keep APP_ORIGIN set to http://localhost:3000. Never place these credentials in client files, screenshots, or source control.
4. Run `npm run start:dev` in server and `npm run dev` in client in separate terminals. Restart the backend after changing its environment. Use http://localhost:3000, select Google Sheets, and choose Connect Google. Sign in with a Google account that already has access. No publishing or changing sheet permissions is required.

## Security and limitations

- The OAuth grant is spreadsheets.readonly, which covers spreadsheets readable by the consenting account. The backend fixes the workbook and allowed tab ranges in source. The events endpoint checks headers and returns selected columns for named events. The tabs endpoints expose all populated columns in each allowed range to authenticated workbook readers. No write endpoint exists. Avoid granting a broader scope to this client.
- Tokens stay in a bounded, process-local cache for up to 30 minutes. Sign out ends the current app session. To remove consent, use [Google account connections](https://myaccount.google.com/connections). Backend restarts require sign-in again.
- Use one server instance with Next and Nest on the same host. Nest listens on loopback port 3001. Production requires an HTTPS APP_ORIGIN and matching callback registration. Keep secrets in a deployment secret manager. Exclude OAuth callback query strings, cookies, authorization headers and event payloads from logs, traces and proxy caches. Rate-limit the endpoints at the ingress.
- Review the workbook range when adding rows beyond 1024 or changing the header layout. Google Sheets data is displayed as formatted in the source.

See the [Bruno collection](bruno/README.md) for API requests and verification.
