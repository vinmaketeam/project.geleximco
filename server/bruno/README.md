# Geleximco Google Sheets API

In Bruno, choose **Open Collection**, select this directory and choose **Local**. Run `npm run start:dev` in the server directory. The direct API listens on http://127.0.0.1:3001/api/sheets. The app also proxies these routes through http://localhost:3000/api/sheets.

## Sign in from Bruno

1. Start both local servers as described in [Google Sheets setup](../GOOGLE_SHEETS.md). Keep the Bruno cookie jar enabled. Use the Local environment and send requests individually.
2. Send **02 Start Google sign-in** to `POST http://127.0.0.1:3001/api/sheets/connect`. The collection supplies `Origin: http://localhost:3000` and `X-Sheets-Client: bruno`. Expect HTTP 200 with an authorizationUrl and a one-time pairingCode. A 303 here means the Bruno header is missing. Reload the collection if your open request is outdated.
3. Open [the pairing page](http://localhost:3000/api/sheets/connect) in your browser, enter only the code from your own Bruno response, and complete Google sign-in with an account that has spreadsheet access. Never share codes or cookies.
4. Within five minutes of starting, send **03 Finish Google sign-in**. HTTP 200 with connected true sets the local session cookie automatically. For 202, finish browser consent and resend 03. For 401, check cookies and start again at 02.
5. Send **01 Connection status**, then **04 List events**. Use a returned row for request 06. Requests 04–14 require a connected session. No credentials or tokens belong in environment files in this collection.
6. Send **15 Disconnect** when finished. It ends the Bruno session without signing the web app out. Request 16 is an optional invalid-callback test.

Do not use Run Collection to sign in. Google requires an interactive browser step between 02 and 03, and request 15 signs you out. Pairing is enabled only in local development with the localhost origin. The normal web app continues to use the registered OAuth callback. No new Google redirect URI is needed.

## Routes

| Method | Path under /api/sheets | Result |
| --- | --- | --- |
| GET | /status | Local OAuth configuration and session flags |
| POST | /connect | Bruno receives a pairing code, browser receives a Google redirect |
| GET | /connect | Local pairing form |
| POST | /complete | Claim approved Bruno session |
| GET | /callback | Browser OAuth return, redirects to app |
| GET | /events | Event array, optional q, status and owner filters |
| GET | /events/:row | One event at a sheet row from 2 to 1024 |
| GET | /summary | Total events and counts grouped by source status |
| POST | /disconnect | 204, invalidates the current session |

All POST requests require the configured app Origin. Filters combine with AND. The q filter matches part of an event name, business unit, category, venue or owner. Status and owner are case-insensitive exact matches. Each filter accepts one value up to 150 characters.

An invalid row or filter returns 400. Protected routes return 401 for absent or expired sessions, 403 for unavailable sheet access, 404 for an empty event row, 502 for upstream or schema errors and 503 for missing OAuth configuration. No request writes spreadsheet data.

**Pagination** — Request 04 uses `GET /events?page=1&pageSize=10`. Edit Params to change pages. Supplying either parameter returns `items`, `page`, `pageSize`, `total` and `totalPages`. Filters apply before pagination. Page numbers start at 1, page size defaults to 10 and the maximum is 100. Pages beyond the last result return an empty items array. Omitting both parameters keeps the original array response used by the browser for local pagination.

## Workbook tabs

Request 08 lists supported tabs at GET /api/sheets/tabs. Requests 09–14 read the following paths under /api/sheets/tabs/. Request 15 ends the session.

| Path | Source |
| --- | --- |
| event-database | 1. Event Database |
| social-post | 4. Social Post |
| calendar-view | 2. Calendar View |
| links | 3. Tổng hợp các link |
| list | list |
| internal-communications | Truyền thông nội bộ |

Use the same page and pageSize parameters as request 04. Without pagination, the response contains all nonempty rows within the configured grid. Each item includes the original row number and a values object. Header labels are normalized for field names, with original headers retained alongside fields. Calendar and list grids have null headers and use column letters. Unlike /events, the event tab includes section rows and all populated columns.

The live routes use the signed-in user's Google access. They never serve private-sheets files. Each JSON file is a local snapshot of displayed cell values. To refresh a snapshot, save the corresponding unpaginated response in the ignored private-sheets directory with owner-only permissions. Avoid logging or sharing response bodies.
