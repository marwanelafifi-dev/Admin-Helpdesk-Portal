# ROADMAP.md: Admin Request Platform

This document tracks the phased development of the Admin Request Platform, moving from the core engine to full module implementation.

## Phase 1: Foundation (Completed)
- [x] Architecture Planning & Diagramming.
- [x] Core NestJS Request Engine Setup.
- [x] Prisma + PostgreSQL Database Integration.
- [x] Global Dashboard & UI/UX Layout.
- [x] Authentication & RBAC System (Super Admin, Admin, Manager, Requester, Viewer).

## Phase 2: Core Module Implementation (Completed)
- [x] **Dashboard — Professional Analytics Redesign:**
  - [x] Primary KPIs: Total Requests, Active Requests, Completed, Avg Resolution Days — all with trend indicators.
  - [x] Secondary KPIs: Pending Approvals, Overdue Items (7+ days), Cancellation Rate.
  - [x] Status breakdown bar chart (New/On Hold/In Transit/Delivered/Completed/Cancelled).
  - [x] Module distribution pie chart (all 6 modules with color-coded segments).
  - [x] Recent activity stream (10 most recent with timestamps, status badges).
  - [x] Smart alerts panel: overdue count, pending approvals warning, cancellation rate flag, or "All Clear".
  - [x] Trend indicators (up/down arrows) with comparison labels on all KPI cards.
  - [x] Recent Employee Feedback section showing latest feedback comments with ratings.
- [x] **Shipping Module:** Full CRUD, tracking, and status updates.
  - [x] Shipping-specific statuses: New → In Progress → In Customs → Delivered → Cancelled.
  - [x] Carrier filter pills (DHL, FedEx, UPS, Aramex, Other).
  - [x] Stat cards: Total Shipments, On Hold, In Transit, Delivered — clickable, sync with filter.
  - [x] Sortable + resizable dark slate table header. Zebra rows, dot indicators, footer count.
- [x] **My Requests Page (Unified View):**
  - [x] Shows all requests across all modules scoped to the logged-in user (USR-001).
  - [x] 7 clickable stat cards (Total, New, On Hold, In Transit, Delivered, Completed, Cancelled) — highlight in status color when active.
  - [x] Status and Module quick-filter pill rows with per-color active states.
  - [x] Sortable + resizable dark slate table (native `<table>` + `<colgroup>`).
  - [x] Columns: Request ID, Request Title, Submission Date, Module, Status, Last Update Date — all sortable and resizable.
  - [x] Zebra rows, dot indicators, footer count.
  - [x] Sidebar label: "My Requests".
- [x] **All Requests Page (Admin View):**
  - [x] Page at `/admin/all-requests` — shows all requests across all team members.
  - [x] Title: "All Requests"; sidebar item positioned directly after Dashboard.
  - [x] Sidebar active highlight scoped to exact path `/admin/all-requests` (does not bleed into Admin parent item).
  - [x] Overview stat cards: Total Requests, New, On Hold, Completed — clickable.
  - [x] Quick-filter pills for Module (All, Shipping, Maintenance, Purchase, Event, Travel, HR) and Status (All + 6 statuses + Active special filter).
  - [x] Active pill highlights in the matching color per module/status.
  - [x] Sortable + resizable dark slate table. Columns: Request ID, Request Title, Submission Date, Requester Name, Module, Status, Last Update Date.
  - [x] Search by ID, title, or requester name.
  - [x] Team Tasks overview section showing top 5 active tasks with inline status management.
- [x] **HR Module:**
  - [x] Zod schema for Onboarding and Offboarding payloads (`hr.schema.ts`).
  - [x] HR page with All / Onboarding / Offboarding tabs, stat cards, and filtered table.
  - [x] Sortable + resizable dark slate table. Columns: Request ID, Employee ID, Employee Name, Department, Sector, Type, Status, Last Update Date.
  - [x] Statuses: New, On Hold, Completed.
  - [x] Onboarding items: Medical Insurance for New Hire, Access Card, Seating Assignment.
  - [x] Offboarding items: Desk/Office, Farewell, Close Medical for Leaver, Collect Access Card. Offboarding displayed in red.
  - [x] All mock records removed for production v1. Forms create real records via `submitRequest()`.
  - [x] Added to sidebar with `UserCog` icon; teal color in My Requests module filter.
  - [x] `HRForm.tsx` — create form with Onboarding/Offboarding toggle, checkbox items, Zod validation.
  - [x] `/hr/new` page — accepts `?type=onboarding|offboarding` query param to pre-select form type.
  - [x] "Add HR Request" dropdown button (blue-600) on HR page — links directly to Onboarding or Offboarding form.
  - [x] On submit → persists to engine store as `"new"` status → redirects to `/hr`.
  - [x] Onboarding form fields: Employee Name, Employee ID, Mobile Number, National ID Number, Job Title, Employment Type, Direct Manager, Sector, Department, Entity, Start Date, Items, Attachments, Notes.
  - [x] Offboarding form fields: Employee Name, Employee ID, Job Title, Employment Type, Direct Manager, Department, Sector, Last Working Day, Items, Attachments, Notes.
- [x] **Maintenance Module page** — formal redesign + real mock data:
  - [x] 4 clickable stat cards: Total Tickets, New, In Progress, Completed.
  - [x] Status filter pills + search. Sortable + resizable dark slate table.
  - [x] Columns: Request ID, Request Title, Submission Date, Requester Name, Priority (color-coded High/Medium/Low), Status, Last Update Date.
  - [x] Mock records removed. "Coming soon" banner removed. Live with real data.
  - [ ] Define Zod Schema for ticket fields.
  - [ ] Build full create form + NestJS CRUD endpoints.
- [x] **Purchase Module page** — formal redesign:
  - [x] 4 clickable stat cards: Total Orders, New, Pending Approval, Completed.
  - [x] Status filter pills + search. Sortable + resizable dark slate table.
  - [x] Columns: Request ID, Request Title, Submission Date, Requester Name, Supplier, Estimated Price, Last Update Date.
  - [x] Mock records removed. Live with real data.
  - [ ] Define Zod Schema for PO/Budget fields.
  - [ ] Build full create form + NestJS logic + budget calculation.
- [x] **Event Module page** — formal redesign:
  - [x] 4 clickable stat cards: Total Events, Upcoming, Pending, Completed.
  - [x] Status filter pills + search. Sortable + resizable dark slate table.
  - [x] Columns: Request ID, Request Title, Submission Date, Requester Name, Event Date, Attendees, Status, Last Update Date.
  - [x] Mock records removed. Live with real data.
  - [ ] Define Zod Schema + build create form + calendar integration.
- [x] **Travel Module page** — formal redesign:
  - [x] 4 clickable stat cards: Total Trips, Upcoming, On Hold, Completed.
  - [x] Status filter pills + search. Sortable + resizable dark slate table.
  - [x] Columns: Request ID, Request Title, Submission Date, Requester Name, Destination, Travel Date, Status, Last Update Date.
  - [x] Mock records removed. Live with real data.
  - [x] Define Zod Schema + build booking/approval workflow form.

## Phase 5w (continued): Travel Module — Full Implementation (Completed — 23 Jun 2026)
- [x] **Travel Request module fully live** (was "Coming Soon"):
  - [x] Removed Coming Soon button/banner from travel list page and form footer.
  - [x] `travel.schema.ts` complete: two request types (visa, hotel_flight) with conditional fields and validation.
  - [x] `TravelForm.tsx` rewritten: Request type toggle (Applying For Visa / Hotel & Flight Reservation) with conditional rendering.
  - [x] Visa type: Items (Visa checkbox), Visa Document, Aman Sticker, Passport, Additional Attachments (optional).
  - [x] Hotel & Flight type: Items (Visa/Hotel/Flight multi-select), conditional Hotel URL (if Hotel selected), conditional Flight company + photo (if Flight selected), Travel Request Form, Aman Sticker, Passport, Additional Attachments (optional).
  - [x] All required attachments validated before submit.
  - [x] Travel list page with 5 stat cards: Total, New, Awaiting Approval, In Progress, Completed.
  - [x] Status filter pills including Awaiting Approval (amber).
  - [x] Inline status select with travel-specific statuses.
  - [x] Row expansion showing request type badge + details.
  - [x] Request actions menu (View Details, Edit).
  - [x] Unread comment indicators (red/blue badges).
  - [x] CC visibility toggle (toggle to see requests where user is CC'd).
  - [x] **Travel Approval Email Workflow** — full integration with Purchase/Shipping:
    - [x] `sendTravelApprovalEmail()` function in `emailService.ts`.
    - [x] Teal gradient header (#14b8a6 to #0d9488) — travel branding.
    - [x] Manager email with Approve/Reject buttons (one-time use signed links, 14-day expiry).
    - [x] CC email (read-only notification copy).
    - [x] Dynamic field display based on request type (Visa vs Hotel & Flight).
    - [x] Auto-sends when Travel request enters `awaiting_approval` status.
    - [x] **If Approved**: Status → `in_progress` (blue), comment "Approved by Direct Manager" added to thread, decision email sent.
    - [x] **If Rejected**: Status → `cancelled` (red), rejection form displays asking for required reason, comment with rejection reason added to thread, decision email sent.
    - [x] Resend button on Travel list + detail page for existing awaiting_approval requests.
  - [x] Travel module integrated into My Requests, All Requests, Team Requests, Dashboard.
  - [x] All 5 statuses (new, awaiting_approval, in_progress, completed, cancelled) working across all pages.
  - [x] Teal color theme (#14b8a6) for Travel module (sidebar, form, email, badges).
- [x] **engineService mock data** — removed for production v1. `initializeMockData()` now wipes stale dev data on first boot. `ProductionDataWipe` component clears all localStorage keys on first browser load.

## Phase 2b: Employee Feedback & Satisfaction Surveys (Completed)
- [x] **Automated Feedback Survey System:**
  - [x] Feedback survey triggered automatically 1 hour after request completion.
  - [x] Survey stored via feedbackService with localStorage persistence.
  - [x] Survey types: FeedbackSurvey (id, requestId, requesterEmail, requesterName, requestTitle, module, status: pending/sent/completed).
  - [x] Email notification with survey link (simulated via console.log for now).
- [x] **Public Survey Form:**
  - [x] Public page at `/feedback-survey?id={surveyId}` — no authentication required.
  - [x] Star rating selector (1-5 stars) with visual feedback.
  - [x] Optional comment textarea for detailed feedback.
  - [x] Form validation ensures rating selected before submission.
  - [x] Success message + auto-redirect to dashboard after 3 seconds.
- [x] **Feedback & Reports Dashboard:**
  - [x] Professional page at `/feedback-reports` showing all collected feedback.
  - [x] Summary stats: Total Feedback, Average Rating, Satisfaction Rate, Response Coverage.
  - [x] Module Performance Report with average ratings by department.
  - [x] Employee Feedback list with search and filter capabilities.
  - [x] Date range filtering: Last 7 Days, Last 30 Days, Last 90 Days, All Time.
  - [x] Rating filter buttons (5★, 4★, 3★, 2★, 1★).
  - [x] Recent Employee Feedback section added to main dashboard (up to 5 latest).
  - [x] Comment count display with ratings and timestamps.

## Phase 2c: Team Tasks & Administration Collaboration (Completed)
- [x] **Team Tasks Management Page:**
  - [x] Dedicated page at `/tasks` for admin team task management.
  - [x] Role-based access: only "Administration Team" role members appear in assignee dropdown.
  - [x] Assignee dropdown fetches real users from `/api/users/assignable` (filters by `page:tasks` permission).
  - [x] Task statuses: todo, in_progress, in_review, completed, cancelled.
  - [x] Create form with title, description, team member dropdown, optional attachments.
  - [x] Task statistics dashboard (Total, To Do, In Progress, In Review, Completed).
  - [x] Search and status filter capabilities.
  - [x] Expandable task detail view showing:
    - [x] Comments section with author, timestamp, optional attachments.
    - [x] Activity tab showing all task history (creation, status changes, comments, attachments).
    - [x] Attachments section showing all task files.
    - [x] Inline status dropdown for quick status updates.
- [x] **Task Comments with Attachments:**
  - [x] Comment input form in expanded task view.
  - [x] File attachment support for comments with add/remove UI.
  - [x] Attachment preview with download links.
  - [x] Files stored as data URLs for localStorage persistence.
- [x] **Task Creation Attachments:**
  - [x] Optional file attachment support during task creation.
  - [x] Attachment preview and removal UI in form.
  - [x] Multiple file upload support.
- [x] **Team Tasks Integration:**
  - [x] Active Team Tasks section on All Requests page (top, shown once — duplicate "Team Tasks Overview" removed).
  - [x] Top 5 active tasks displayed in card format with inline status dropdown.
  - [x] "Manage All" button linking to full tasks page.
  - [x] Sidebar navigation item "Team Tasks" positioned after Feedback & Reports.

## Phase 2d: UX Enhancements (Completed)
- [x] **Comment Activity Tab:** Shows comment history in request detail view with author, timestamp, and content.
  - [x] Comment creation with optional text attachments (data URLs).
  - [x] Comment editing and deletion.
  - [x] Attachment preview with download support.
- [x] **Unread Comment Indicators:** Visual badges and row highlighting across all request list pages.
  - [x] Comment count badge next to request ID.
  - [x] Red badge for unread comments, blue badge for read comments.
  - [x] Light blue row highlight when unread comments exist.
  - [x] Auto-mark comments as viewed when request detail page loads.
  - [x] Implemented on: My Requests, Shipping, Shipping Receiving, HR, Maintenance, Purchase, Event, Travel, Admin All Requests pages.

## Phase 2e: Status System Updates (Completed)
- [x] **Removed Draft Status:**
  - [x] Removed "Draft" from all status displays across Dashboard, My Requests, All Requests pages.
  - [x] Updated status constants (STATUS_LABELS, STATUS_COLORS, STATUS_DOT) to exclude draft.
  - [x] Removed draft from STATUSES arrays and stat card displays.
  - [x] Unified status model now: New, On Hold, In Progress, Delivered, Completed, Cancelled.
  - [x] Module-specific statuses maintained: Shipping (new/in_progress/in_customs/delivered/cancelled), HR (new/on_hold/completed), etc.

## Phase 2f: Request List & Interaction Enhancements (Completed)
- [x] **Inline Status Editing:** Change request status directly from the list row without navigating to detail view.
  - [x] `InlineStatusSelect` component — clickable badge opens a dropdown of allowed statuses per module.
  - [x] Module-aware status lists: Shipping (new/in_customs/delivered/cancelled), HR (new/on_hold/completed), Maintenance (new/on_hold/completed/cancelled), Purchase (new/in_customs/on_hold/delivered/cancelled), Event/Travel (new/on_hold/in_transit/delivered/completed/cancelled).
  - [x] Optimistic UI update + `updateStatus()` persistence via engineService.
  - [x] Last Update Date refreshed automatically on status change.
  - [x] Implemented on: Shipping, HR, Maintenance, Purchase, Event, Travel, All Requests (module-aware), My Requests.
- [x] **Three-dot Action Menus:** `RequestActionsMenu` component on all module list rows.
  - [x] Actions: View Details (inline expand), Edit (links to module form).
  - [x] Chevron indicator on row when expanded.
  - [x] Implemented on all module pages + All Requests (module-specific form routing).
- [x] **Inline Row Expansion:** Click "View Details" to expand a row in-place showing request details.
  - [x] `useExpandedRows` hook managing expand/collapse state per request ID.
  - [x] Light blue `bg-blue-50` expansion row with grid layout showing key fields.
  - [x] Purchase expansion shows Product URL as clickable hyperlink.
  - [x] Implemented on: Shipping, HR, Maintenance, Purchase, Event, Travel, All Requests.
- [x] **Form Submissions Enabled:** All module forms now persist via `submitRequest()` from engineService.
  - [x] Maintenance, Purchase, HR (Onboarding + Offboarding) forms: fully working submit.
  - [x] Event, Travel forms: submit wired but button shows "Coming Soon" (disabled).
- [x] **Full-Width Table Layout:** Tables extend edge-to-edge inside their Card containers.
  - [x] `-mx-6 px-6 -mb-6` wrapper pattern applied to all module table cards.
  - [x] `bg-slate-800` moved to `<thead>` element (not `<tr>`) for full-width dark header.
  - [x] Filler `<col /><th className="bg-slate-800" />` ensures header bg fills remaining space.
- [x] **Auto-Sizing Columns:** Columns size to content by default; user can resize manually.
  - [x] `colWidths` initialized as `null[]` — no fixed pixel widths on first load.
  - [x] `tableLayout` switches to `"fixed"` only after user drags a column header.
  - [x] Resize handler reads actual rendered DOM width via `getBoundingClientRect()` at drag start.
  - [x] Applied to all module pages: Shipping, Receiving, HR, Maintenance, Purchase, Event, Travel, All Requests, My Requests.
- [x] **Stat Card Consistency:** All module pages use identical stat card style.
  - [x] `rounded-xl p-5`, `h-11 w-11` icon, `text-sm` label, `text-2xl font-bold` value, `gap-4` grid.
  - [x] Purchase page fixed to match standard (was using compact `p-3` / `text-xl` / `h-8 w-8` style).
  - [x] Purchase stat cards forced to single row (`grid-cols-5`).
- [x] **Google Fonts Removed:** Replaced `next/font/google` Inter with system font stack to avoid certificate errors in restricted network environments.

## Phase 3: Production v1.0 (Completed — 14 May 2026)
- [x] **Mock Data Removal:** All hardcoded mock requests removed from `engineService.ts` and `mock-data.ts`. Only real users in `data/users.json` are kept.
- [x] **Production Data Wipe:** `ProductionDataWipe` component clears all stale localStorage keys on first browser load (version key: `arp_prod_wipe_v1`).
- [x] **Notifications System:**
  - [x] Bell dropdown shows recent notifications with unread count badge.
  - [x] Notification settings gear inside dropdown header → `/notifications/settings`.
  - [x] "View all notifications" → `/notifications` (full log page with All/Unread filter, mark-all-read).
  - [x] Clicking any notification navigates to the related request.
- [x] **Admin Pages — Audit Trail:** Page at `/admin/audit-trail` showing all system events (request creation, status changes, comments, task activity). Filter by category + search.
- [x] **Admin Pages — Database:** Page at `/admin/database` with:
  - [x] **Backup** — one-click JSON download of all localStorage stores (requests, tasks, feedback, notifications, config).
  - [x] **Restore** — upload backup JSON file to restore all data; warns before overwriting.
- [x] **Role Permissions Updated:**
  - [x] `Administration Team` role: added `page:feedback-reports`, `page:hr-new` permissions.
  - [x] `Full Access` role: added `page:admin-audit`, `page:admin-database` permissions.
  - [x] `ADMIN_TEAM_ROLES` in taskService updated to `["Administration Team", "Full Access"]`.
- [x] **Task Assignee Dropdown:** Fetches real users from `/api/users/assignable` filtered by `page:tasks` permission. Shows only "Administration Team" members. Role validation check removed (dropdown already restricts).
- [x] **Feedback & Reports:** Stats show `—` instead of `0` when no feedback data exists.
- [x] **Maintenance Module:** "Coming soon" banner removed.
- [x] **All Requests Page:** Duplicate "Team Tasks Overview" section removed — Active Team Tasks shown once at top.
- [x] **Sidebar:** Added Audit Trail and Database entries under Admin group with correct icons.

## Phase 4: Docker Containerization (Completed — 15 May 2026)
- [x] **Two-Container Deployment (admin-helpdesk):**
  - [x] `admin-helpdesk-app` — Next.js app container on port 3003.
  - [x] `admin-helpdesk-db` — PostgreSQL 16 database container on port 5432.
  - [x] Isolated `helpdesk-net` bridge network (172.25.0.0/16) — app and db only, no external container access.
  - [x] Docker Compose project name: `admin-helpdesk`. Services visible as a group in Docker Desktop.
  - [x] Environment variable configuration via `.env.local`.
  - [x] Health checks on both containers. App served at `http://localhost:3003`.
  - [x] `docker-entrypoint.sh` — waits for DB readiness via netcat, runs `prisma db push`, starts `next start`.
- [x] **Docker Desktop Windows Fix:**
  - [x] Disabled `UseContainerdSnapshotter` in Docker Desktop settings — was causing gRPC EOF errors during layer export.
  - [x] Build strategy: run `npm run build` locally first (outputs to `.next-dev`), then COPY pre-built output into image — avoids long build steps inside Docker that trigger pipe timeouts.
  - [x] Removed `.next-dev` from `.dockerignore` so pre-built output is included in build context.
  - [x] Copied `next.config.ts` into container so `next start` picks up `distDir: ".next-dev"` at runtime.
  - [x] Entrypoint uses `next start` directly (not `npm start`) to respect `next.config.ts` at runtime.
- [x] **Cloudflare Tunnel (ready, not activated):**
  - [x] `tunnel` service added to `docker-compose.yml` under `profiles: [tunnel]`.
  - [x] Start with: `docker compose --profile tunnel up -d` after setting `CLOUDFLARE_TUNNEL_TOKEN` in `.env.local`.
- [x] **Ubuntu Deployment Notes:**
  - [x] On Linux, `UseContainerdSnapshotter` is not an issue — standard `docker compose up --build -d` works.
  - [x] No pre-build step needed on Ubuntu; `npm run build` inside Docker completes without timeout.

## Phase 5: Production v1.1 — CC Recipients, Permissions & Email (Completed — 15 May 2026)
- [x] **CC Recipients Panel:**
  - [x] CC panel visible on Comments tab for all authenticated users (any role).
  - [x] New `manage_cc` permission added to all roles in `data/roles.json`.
  - [x] `manage_cc` toggleable per-role from Admin → Roles UI.
  - [x] CC panel always renders; add/remove gated on `manage_cc` permission + `sessionStatus === "authenticated"`.
- [x] **Role & User Data Fixes:**
  - [x] `data/users.json`: Full Access user role corrected from `super_admin` → `Full Access`; Requester user corrected from `requester` → `Requester`.
  - [x] `fallbackRoles` and `ROLE_COLORS` in admin users page updated to match real role names.
  - [x] Admin users page Change Role submenu now shows only real roles from `roles.json`.
- [x] **Middleware Hardening:**
  - [x] Added missing page permissions: `page:admin-roles`, `page:admin-audit`, `page:admin-database`, `page:admin-notifications`.
  - [x] `isSuperAdmin` check now matches both `"super_admin"` and `"Full Access"` role names.
- [x] **Email Config Persistence:**
  - [x] `src/lib/emailConfig.ts` — reads/writes `data/email-config.json`.
  - [x] `/api/notifications/config` GET+POST endpoint — saves config server-side.
  - [x] `emailService.ts` reads saved UI config first, falls back to `.env.local`.
  - [x] Admin → Notifications page: loads config from server on mount, saves to server on "Save Configuration".
  - [x] Email config survives container restarts (persisted to `data/email-config.json`).
- [x] **API Path Fix:**
  - [x] `src/lib/apiClient.ts`: all comments endpoints now use `API_BASE` constant instead of hardcoded `/api`.

## Phase 5b: UI & Settings Fixes (Completed — 15 May 2026)
- [x] **Form Footer White Box Fix:** Removed `sticky bottom-0` and `pb-12` from all module form wrappers (Shipping, HR ×2, Maintenance, Purchase, Event, Travel). Cancel/Submit bar is now a static `border-t bg-gray-50` footer — no floating white box at scroll end.
- [x] **Separate Logo Management:**
  - [x] Two independent logo slots: Header logo (`arp_logo_header`) and Login page logo (`arp_logo_login`).
  - [x] Each has its own upload block in Admin → Settings with clickable preview, Upload button, and Restore Default.
  - [x] Header logo read by `TopBar.tsx`; login logo read by `login/page.tsx`.
  - [x] Previously both shared one key `arp_custom_logo` — now fully independent.

## Phase 5c: General Request Module (Completed — 18 May 2026)
- [x] **General Request Module:**
  - [x] New module added after HR in sidebar with `Inbox` icon (indigo color theme).
  - [x] List page at `/general` — 5 stat cards, sortable/resizable dark slate table, InlineStatusSelect, RequestActionsMenu, comment counts, row expansion.
  - [x] Statuses: New, In Progress, Completed, Cancelled.
  - [x] Create form at `/general/new` — Title (required) + Description + Attachments (base64 data URLs). Centered `max-w-3xl mx-auto`.
  - [x] Added `"general"` to `RequestModule` union in `engineService.ts`, `MODULE_PREFIX` map (`GEN`).
  - [x] Added to All Requests filters, My Requests filters, Database page backup/restore/clear sections.
  - [x] Permissions `page:general` and `page:general-new` added to middleware and all 4 roles in `data/roles.json`.
  - [x] `isSuperAdmin()` in `access.ts` updated to match `"Full Access"` first (was only matching `"super_admin"`).

## Phase 5d: Dark Mode (Completed — 18 May 2026)
- [x] **Dark Mode & Theme Toggle:**
  - [x] `next-themes@0.4.6` installed. `ThemeProvider` wraps entire app in `layout.tsx`.
  - [x] Sun/Moon toggle button in `TopBar.tsx` (left of bell icon). Theme persists via `localStorage` key `arp_theme`.
  - [x] CSS variables for dark palette in `globals.css` (`.dark` block) — professional navy-gray (`220 16%`) base.
  - [x] Global dark-mode overrides in `globals.css` for all hardcoded Tailwind classes (`bg-white`, `bg-gray-50/100`, `text-gray-900/700/600/500`, `border-gray-*`, colored panels).
  - [x] Dashboard charts (bar + pie) use dynamic `chartAxisColor`, `chartGridColor`, `chartTooltipBg` from `useTheme()`.
  - [x] `tailwind.config.ts` already had `darkMode: ["class"]` — no change needed.
  - [x] Dashboard layout wrapper changed from `bg-gray-50` → `bg-background`; TopBar from `bg-white` → `bg-background`.

## Phase 5e: Admin Company Data (Completed — 18 May 2026)
- [x] **Company Data Admin Page** at `/admin/company-data`:
  - [x] Manages 6 lookup tables: **Suppliers**, **Cost Centers**, **Managers**, **Carriers**, **Departments**, **Sectors**.
  - [x] localStorage store at `src/lib/companyDataStore.ts` — key `arp_company_data`. Defaults seed from previous hardcoded values. Empty arrays are preserved (uses `Array.isArray` check, not `??`).
  - [x] Per-section UI: inline add input, delete button (hover to reveal), Import (.csv/.xlsx/.xls), Export (.csv).
  - [x] CSV import: plain JS split by newline + first column. XLSX import: uses `xlsx` package (already installed). Deduplicates on import, shows status message.
  - [x] Sidebar entry "Company Data" (Building2 icon) added under Admin group, between Notifications and Audit Trail.
  - [x] Permission: reuses `page:admin-database`. Added to `middleware.ts`.
- [x] **All Shipping dropdowns now read from Company Data store (no hardcoded fallback to mockUsers):**
  - [x] `ShippingForm.tsx` — Supplier, Cost Center, Carrier, Direct Manager all load from `getList()`.
  - [x] `mapApprovers()` updated — manager id is now the name string (no mockUsers lookup needed).
  - [x] `shipping/page.tsx` and `shipping/receiving/page.tsx` — carrier filter pills load from `getList("carriers")`.
- [x] **HR Direct Manager dropdowns read from Company Data store:**
  - [x] `HRForm.tsx` — both Onboarding and Offboarding `directManager` changed from free-text Input → Select dropdown, populated from `getList("managers")`.
- [x] **Password Reset fixed:**
  - [x] `api/users/[id]/reset-password/route.ts` — was a stub; now hashes with `bcrypt` and calls `updateUser()`.
  - [x] Verifies current password with `bcrypt.compare` before allowing own-password change.
  - [x] Admin (Full Access) resetting another user's password bypasses current-password check.
  - [x] `account/settings/page.tsx` — sends `currentPassword` in request body.
- [x] **Roles page edit dialog widened** (`max-w-4xl`) — page access in 3-column grid, permissions in 4-column grid, no scroll needed.
- [x] **Audit Trail** — actor column resolves USR-* IDs to real display names via `buildUserMap()`.
- [x] **All `super_admin` references replaced with `Full Access`** across `userRoles.ts`, `rolesStore.ts`, `profile/page.tsx`, `access.ts`.

## Phase 5f: Polish & Branding (Completed — 18 May 2026)
- [x] **App renamed to "Admin Helpdesk Portal":**
  - [x] `src/app/layout.tsx` metadata title + description updated.
  - [x] `admin/settings/page.tsx` DEFAULTS: `platformName`, `loginTitle` both updated to "Admin Helpdesk Portal".
  - [x] Email test route updated.
- [x] **Favicon:** New headset SVG (`public/favicon.svg`) — blue circle with headset icon. Linked via `metadata.icons` in `layout.tsx`.
- [x] **General Request form — CC Notifications:** Added `CcEmailsField` card between Description and Attachments. `ccEmails` state passed into `submitRequest` payload and `createRequestUpdateNotifications`. Restores CC list when editing.
- [x] **Database page — complete backup coverage:**
  - [x] `ALL_BACKUP_KEYS` expanded to include: `arp_company_data`, `arp_platform_settings`, `arp_theme`, `arp_logo_header`, `arp_logo_login`.
  - [x] Backup checklist updated: "All 7 modules", added Company Data, Platform Settings, Logos rows.
  - [x] `OTHER_STORES` (Clear by Data Type) expanded with: Company Data (`arp_company_data`), Platform Settings (`arp_platform_settings`), Header Logo (`arp_logo_header`), Login Logo (`arp_logo_login`).

## Phase 5h: Centralized Data Store Registry (Completed — 19 May 2026)
- [x] **`src/lib/dataStoreRegistry.ts` — new central registry of every localStorage key the app owns:**
  - [x] `STORE_REGISTRY: StoreDefinition[]` — one entry per key with `{ key, label, description, icon, color, bg, border, system? }`.
  - [x] Exports: `STORE_BY_KEY` (lookup map), `ALL_REGISTERED_KEYS`, `USER_FACING_STORES`, `NON_REQUEST_STORES`, `OWNED_PREFIXES = ["arp_", "admin_", "feedback_"]`, `isOwnedKey()`, `discoverAllOwnedKeys()`.
  - [x] `discoverAllOwnedKeys()` returns registry keys ∪ runtime-discovered owned keys, so newly-added stores show up in backup even if a developer forgets to register them.
- [x] **Database admin page refactored** (`/admin/database`):
  - [x] No more hardcoded key lists. Imports `NON_REQUEST_STORES`, `ALL_REGISTERED_KEYS`, `STORE_BY_KEY`, `discoverAllOwnedKeys`, `isOwnedKey` from the registry.
  - [x] `collectBackup()` uses `discoverAllOwnedKeys()` — captures everything the app owns at runtime.
  - [x] `clearAllOwnedKeys()` clears registry keys ∪ any runtime-discovered owned key.
  - [x] Backup checklist UI is now generated from `NON_REQUEST_STORES` — adding a registry entry instantly appears in the user-facing list.
  - [x] Info banner updated: "Every store the app owns is captured automatically".
- [x] **Effect:** Adding any new localStorage key requires one edit to `dataStoreRegistry.ts`. Backup, restore, Clear-by-Data-Type, and Clear All all pick it up. No more silent gaps.

## Phase 5g: Company Data — Departments, Sectors & Searchable Dropdowns (Completed — 19 May 2026)
- [x] **Company Data store extended** (`src/lib/companyDataStore.ts`):
  - [x] Added `departments` and `sectors` keys to `CompanyDataKey` union and `DEFAULTS`.
  - [x] Defaults: Departments seeded with 8 standard departments (Engineering, IT, Finance, HR, Marketing, Sales, Operations, Administration). Sectors seeded with Technology, Operations, Corporate, Commercial.
  - [x] `getCompanyData()` parses both new keys with the same `Array.isArray` empty-array-safe pattern as the others.
- [x] **Admin → Company Data page** (`/admin/company-data`):
  - [x] Two new sections: **Departments** (Briefcase icon, indigo) and **Sectors** (Network icon, pink).
  - [x] Both inherit the existing search box + "Show all (N) / Show N more" collapse behavior, plus CSV/XLSX import + CSV export.
  - [x] Page widened to `max-w-5xl` to give long lists more room.
- [x] **Searchable dropdown component** (`src/components/ui/SearchableSelect.tsx` — new):
  - [x] Self-contained combobox (no extra deps): trigger button, search input, filtered list with "X of Y" footer, click-outside to close, optional clear button.
  - [x] Replaces every native `<Select>` that was sourced from companyDataStore — handles 1000+ items without UX collapse.
- [x] **Forms migrated to SearchableSelect:**
  - [x] **Shipping** — Supplier, Cost Center, Carrier, Direct Manager.
  - [x] **HR Onboarding** — Sector, Department, Direct Manager.
  - [x] **HR Offboarding** — Sector, Department, Direct Manager.
  - [x] **Purchase** — Department.
  - [x] **Event** — Department.
  - [x] **Travel** — Department.
  - [x] **Admin → Users** (Create + Edit dialogs) — Department.
  - [x] Free-text `<Input>` Department/Sector fields removed; all values must now come from Company Data.
- [x] **Database page copy updated** to mention Departments + Sectors under Company Data in the backup checklist and Clear-by-Data-Type list. `arp_company_data` already covered them — no schema changes needed.
- [x] **`.gitattributes` rewritten as UTF-8 LF** with rules for `.ts/.tsx/.sh/.yml/Dockerfile`. Prevents the CRLF bug that broke `docker-entrypoint.sh` on the Linux container.
- [x] **Pre-existing build errors in `src/app/(dashboard)/requests/page.tsx` fixed** — duplicate `STATUS_OPTIONS` block, duplicate `InlineStatusSelect` import, broken JSX paste inside unread-comment badge, duplicate `updateRequestStatus` function. Build was failing before this work; now clean.

## Phase 5i: Ubuntu Deployment + Cloudflare Tunnel + Google OAuth (Completed — 19 May 2026)
- [x] **Ubuntu server deployment** at `192.168.2.212` (user `docker-machine`):
  - [x] `Dockerfile` made cross-platform: detects whether `.next-dev/BUILD_ID` was shipped in the build context. If yes, uses the pre-built output (Windows path, avoids gRPC EOF errors from the containerd snapshotter). If no, runs `npm run build` inside the container (Ubuntu fresh clone path).
  - [x] Drops `--omit=dev` so `next build` has access to dev dependencies when it needs to run.
  - [x] `Dockerfile` healthcheck switched from `wget http://localhost:3003` (which fails once redirects target the public NEXTAUTH_URL) to `nc -z localhost 3003`. Same change applied in `docker-compose.yml`.
  - [x] `docker-entrypoint.sh` saved as LF (was CRLF, which broke `exec` on Linux). `.gitattributes` now pins `.sh text eol=lf`.
- [x] **AUTH_SECRET / NEXTAUTH_URL plumbed as Docker build args:**
  - [x] `next build` validates auth config at build time. Previously only available at runtime via `env_file:`, so the in-container Linux build failed with "Missing required auth secret".
  - [x] `Dockerfile` declares `ARG`/`ENV` pairs for `AUTH_SECRET`, `NEXTAUTH_SECRET`, `AUTH_URL`, `NEXTAUTH_URL`. `docker-compose.yml` passes them via `build.args` block, reading from `.env`.
- [x] **Cloudflare Tunnel** — public access at `https://adminhelpdesk.si-wareapps.com`:
  - [x] `docker-compose.yml` `tunnel` service runs `cloudflare/cloudflared:latest` with the tunnel token from `.env`.
  - [x] Command rewritten as a YAML list (`tunnel / run / --token / value`) — shell-style with the colon-rich JWT was being mangled.
  - [x] Public hostname in Cloudflare points to `app:3003` (docker network service name, not localhost).
- [x] **Server-side redirects build absolute URLs from `NEXTAUTH_URL` instead of `request.url`** to avoid leaking the internal docker host into `Location` headers:
  - [x] `src/app/landing/route.ts` — uses `process.env.NEXTAUTH_URL` as base.
  - [x] `src/middleware.ts` — `getPublicBase()` helper; `callbackUrl` query param uses `pathname + search`, never the full `nextUrl.href`.
- [x] **Google OAuth** wired up:
  - [x] OAuth client registered with redirect URI `https://adminhelpdesk.si-wareapps.com/api/auth/callback/google`. Localhost variants removed once production was confirmed working.
  - [x] `.env` (in the project root) is the file `docker compose` reads for variable substitution. The runtime container reads `.env.local` via `env_file:`. Both must contain the same values; `.env.local` is the source of truth for secrets.
- [x] **`.env` and `docker-compose.yml NEXTAUTH_URL/AUTH_URL`** are now templated as `${NEXTAUTH_URL:-http://localhost:3003}` so the same compose works for local-dev and prod deploys.

## Phase 5j: Feedback Server-Side Store + Survey Reminder + Misc Fixes (Completed — 19 May 2026)
- [x] **Feedback moved from localStorage to a server-side JSON store** (`src/lib/feedbackStore.ts` → `data/feedback.json` on disk). Previously surveys were created with browser-local IDs, so email recipients opening the link on a different device hit "Survey not found".
  - [x] New API routes: `POST /api/feedback/send-survey` (creates server-side survey first, then emails the link), `GET /api/feedback/survey/[id]` (public lookup), `POST /api/feedback/survey/[id]/submit` (public submit), `POST /api/feedback/inline` (auth-gated in-page Submit Feedback button), `GET /api/feedback/responses` (auth-gated list), `DELETE /api/feedback/responses` (auth-gated clear).
  - [x] One-survey-per-request enforcement: `send-survey` short-circuits if a survey already exists for the requestId. `inline` route completes a pending email survey instead of creating a duplicate.
  - [x] `feedback-survey/page.tsx` and `feedback-reports/page.tsx` fetch from the API. `requests/[id]/page.tsx` Submit Feedback button POSTs to `/api/feedback/inline`.
  - [x] Feedback Survey public page now shows the Si-Ware logo above the card (matches the email branding).
- [x] **Survey reminder banner on My Requests** — amber card listing the user's completed/delivered requests that haven't been rated. Up to 5 chip links to each request; dismissible per-session.
- [x] **My Requests inline status dropdown now uses per-module status lists** — previously rendered the generic 6-status list for every row (HR rows showed In Customs / Cancelled, which don't exist). Mirrors All Requests' `MODULE_STATUSES` / `MODULE_STATUS_LABELS` map.
- [x] **HR module: Cancel request action removed from the three-dot menu** — HR has no Cancelled state. Hidden on the HR page and on All Requests when the row is HR, regardless of `cancel_request` permission.
- [x] **Clear All Feedback button removed from `/feedback-reports`** — non-admins shouldn't have a destructive action there. Database admin page is now the only place to clear feedback.
- [x] **IMAP inbound sync filter widened** — the sync was vacuuming up the app's own outbound notification emails (status updates, new-comment alerts) when they bounced back via Gmail filters or account aliasing, storing each as a phantom "user comment" on the matching request. `src/lib/emailReplySync.ts` now inspects the body for distinctive markers (`NEW COMMENT ADDED`, `updated a request in the Admin Helpdesk Portal`, `Open request [https...]`) and skips any message matching them, regardless of subject or sender. Existing phantom comments were purged by a one-off cleanup script.
- [x] **Audit Trail task events** show the real actor — was reading `task.createdBy` / `activity.user`, which don't exist. Fixed to read `assignedBy` / `activity.changedBy`, with backward-compatible fallbacks for older records.

## Phase 5k: Dashboard, Sidebar Badges, Dark Mode, Branding (Completed — 19 May 2026)
- [x] **Dashboard professional redesign** (`src/app/(dashboard)/dashboard/page.tsx`):
  - [x] Default time range is now Last 30 Days (was 7d), with vs-prior-period comparison built into every Hero KPI.
  - [x] Hero KPIs: Active Requests, Overdue (7d+), Avg Resolution, Satisfaction. Each card colors its delta badge by direction-of-good (lower-is-better metrics flip the green/red logic). "no prior data" shown when the previous window had zero requests.
  - [x] Secondary KPI strip: Total / Completed / Cancelled / Completion Rate.
  - [x] Charts have real empty states ("No requests in this period yet").
  - [x] **Module Workload table** — Total / Active / Overdue / Completed / Avg Days per module, with module names clickable to the module page.
  - [x] **Oldest Open Requests** panel — top 5 longest-waiting active requests across the entire dataset.
  - [x] **Recent Feedback** panel — pulls from `/api/feedback/responses` (server-side).
  - [x] Custom date range inputs inline with the preset pills.
  - [x] Subtle animations: `useCountUp` hook for KPI numbers (700ms ease-out cubic), staggered fade-in + slide-up for each card section (60ms apart), small 0.5px lift + shadow on hover. No bounce, no pulse.
- [x] **Sidebar per-page new-request badges** — for Administration Team / Full Access users only:
  - [x] `useNewRequestsAndTasks` hook now returns `newRequestsByModule` (per-module counts of requests with status `new`).
  - [x] Sidebar maps each nav href to a module key and renders a small red count chip (or 99+ overflow) next to the title. Top-level "Administration Team" parent aggregates its children's counts. Collapsed sidebar shows a small red dot on the icon when items are pending.
  - [x] Counts refresh on `storage` event (cross-tab), `focus`, and a 30s interval — plus a new custom `arp:storage` event dispatched by `engineService.writeAll()` and `taskService.saveTasks()` so same-tab status changes update badges instantly without a page reload.
  - [x] Sidebar title spans use `whitespace-nowrap truncate` so titles don't wrap to a second line when the badge appears.
- [x] **Dark mode coordinated palette overhaul** (`src/app/globals.css`):
  - [x] CSS variables (`--background`, `--card`, `--popover`, etc.) repointed to a slate-blue scale (page bg `hsl(222 24% 9%)` → card `hsl(222 22% 15%)` → hover `hsl(222 22% 19%)`).
  - [x] Hardcoded `bg-white` / `bg-gray-50` / `bg-gray-100` / `bg-gray-200` mapped to the same scale.
  - [x] Tailwind opacity-modified variants (`bg-gray-50/40`, `bg-blue-50/30`, `hover:bg-blue-50/30`, etc.) get explicit overrides — they were being missed previously because they're separate class names from `bg-gray-50`.
  - [x] Every `bg-<color>-50` / `bg-<color>-100` / `border-<color>-200` / `text-<color>-{600..900}` used in the app gets a same-hue dark counterpart with proper saturation/lightness. Status pills, stat cards, feedback chips all look intentional in dark mode now.
  - [x] Slate-800 table headers pushed slightly darker so they don't visually clash with the page background.
- [x] **CC fields refreshed** — replaced the inline email input with a searchable user-directory picker + free-typed email input, both rendered side-by-side. Backed by a new `GET /api/users/directory` endpoint (any signed-in user can read; returns `id/name/email/image/role` for active users only). Applied to per-form `CcEmailsField` (HR, Purchase, Event, Travel, General, Shipping) and the on-detail-page `CcPanel`.
- [x] **CC Notifications card moved to the bottom of every form** (right above Cancel/Submit), matching the HR onboarding layout. Shipping and General Request previously had it before Attachments — swapped. Team Tasks "Create New Task" form also got a CC Notifications field.
- [x] **Company Data: Departments + Sectors lookup tables added** to `companyDataStore`. Page widened to `max-w-5xl`. Defaults emptied for production; `ProductionDataWipe` marker bumped to `arp_prod_wipe_v2` to auto-wipe seeded values from existing browsers on next visit.
- [x] **`page:dashboard` permission restricted to Administration Team / Full Access** — already correctly gated in roles.json, middleware, and Sidebar filter (via `canAccessPath`). Other roles cannot see the Dashboard nav item or navigate to `/dashboard`.
- [x] **Favicon replaced** — `public/favicon.svg` (blue headset) deleted in favor of `public/Icon.png` (the new magnifier glyph). `layout.tsx` metadata updated.
- [x] **My Requests filter by actual session user** — was hardcoded to `USR-001`. Now matches by `requesterId`, `requesterEmail`, or `requesterName` against the session.
- [x] **Pre-existing TDZ crash on Sidebar fixed** — `isAdminAudience` was reading `role` before its `const` declaration ran, producing "Cannot access 'A' before initialization" once the page hydrated. Reordered the declarations.

## Phase 5l: Full Backup Coverage Including Server-Side Data (Completed — 19 May 2026)
- [x] **Backups now capture server-side files** (`data/comments.json`, `data/feedback.json`, `data/users.json`, `data/roles.json`) in addition to browser localStorage.
  - [x] New `GET/POST/DELETE /api/admin/server-data` endpoint, auth-gated by `page:admin-database` or `manage_users`. GET returns all `user_data` files. POST writes them back (used by Restore). DELETE wipes the `clearable: true` files (comments + feedback); users + roles are intentionally preserved so admins can't lock themselves out via the Clear All button.
  - [x] `BackupManifest` version bumped to `1.1`, adds a `serverData: Record<string, unknown>` field. Old v1.0 backups (browser-only) are still accepted by Restore.
  - [x] `collectBackup()` and `restoreBackup()` are now async — they `await` the server-data round-trip. `handleBackup()` and the file-upload `onload` handler updated to await accordingly.
  - [x] Clear All now hits both `clearAllOwnedKeys()` (browser) and `DELETE /api/admin/server-data` (server) and reports both counts in the success message.
  - [x] Backup checklist UI lists the new server-side rows so the admin sees what's covered.
  - [x] Info banner copy updated: "browser data + server-side data, downloaded as one JSON file (version 1.1)".

## Phase 5m: Multi-User Foundations (Completed — 20 May 2026)
- [x] **Server-side request store** (`src/lib/requestStore.ts` → `data/requests.json`):
  - [x] `GET /api/requests` — any signed-in user reads every request. `POST` — upserts one. `DELETE` — removes one or wipes all.
  - [x] Client `engineService` keeps the existing **sync** API (`getRequests()`, `submitRequest()`, etc.) so 100+ call sites don't need refactoring. Reads stay local; writes mirror to the server via `pushToServer()`.
  - [x] `useEngineSync` hook (mounted in the dashboard Shell) pulls server state on mount, on focus, on visibility change, and every 30s — overwriting the local cache so other users' submissions appear without a page reload.
  - [x] **One-shot migration** on first visit pushes any pre-existing local-only requests up to the server so historical data isn't lost.
  - [x] Auto-assignment cascade: when `POST /api/requests` sees a brand-new non-Finance request with no explicit assignee, it stamps on the configured default assignee server-side, returns the populated record, and the client mirrors it back into localStorage. Finance requests are intentionally excluded; see the Finance ownership policy below.
  - [x] Comment cascade-cleanup: every `submitRequest` calls `DELETE /api/requests/comments?requestId=…` so a recycled ID can't inherit ghost comments from a deleted predecessor.
- [x] **Server-side Company Data store** (`src/lib/companyDataServerStore.ts` → `data/company-data.json`):
  - [x] `GET /api/company-data` — any signed-in user reads (so every form's dropdowns populate for every user). `PUT` — requires `page:admin-company-data`, `settings`, `manage_users`, or Full Access.
  - [x] Client `companyDataStore` wraps localStorage but also pushes every write up to the server and pulls on the same 30s cadence as requests.
  - [x] One-shot backfill pushes existing localStorage values up to the server the first time.
- [x] **Sub-pages for Shipping** with direction discriminator. `shipping.schema.ts` adds `direction: "sending" | "receiving"`. ShippingForm takes a `direction` prop, Receiving and Sending list pages each filter by their bucket. Direction badge (blue / purple) shown on every shipping row in All Requests + My Requests so users can tell them apart at a glance.

## Phase 5n: Assignee Feature (Completed — 20 May 2026)
- [x] **EngineRequest** gains `assignedToId / assignedToName / assignedToEmail` (nullable).
- [x] **`assignRequest()` mutator** in `engineService.ts` — writes locally + pushes to server + fires the in-app + email assignment notification.
- [x] **`assign_requests` permission** added to `access.ts` type union and `data/roles.json` (granted to Administration Team + Full Access). Surfaces as "Assign Requests" in the Admin → Roles dialog.
- The Assigned To picker uses the stored request module in request details and queues. HR Letters use the People Team roster, Finance requests use Finance, and Administration requests use Administration. A saved assignee remains visible while the roster loads and after a team member becomes inactive. After a status change, the detail card reflects the assignment saved by the server.
- [x] **Request detail page** has an "Assigned To" card in Details with the picker, gated by `assign_requests`.
- [x] **All Requests page** has an "Assigned To" column with the same inline picker.
- [x] **Default Assignee**: `StoredUser.defaultAssignee?: boolean`. Only one user holds it. New API `GET/POST /api/users/default-assignee` (read open, write admin-only). Admin → Users Edit dialog shows a blue panel with a checkbox when the chosen role is Administration Team. Auto-assignment runs server-side in `POST /api/requests` for brand-new requests that have no explicit assignee.
- [x] **Assignment notifications** — `createAssignmentNotifications` in notificationStore fires in-app + email to the assignee. Self-assignment skips the email; default-assignment is silent (the assignee is already on the new-request To: line, so a second email would just trigger Gmail throttling).

## Phase 5o: Email Delivery Reliability (Completed — 20 May 2026)
- [x] **SMTP connection pooling**: `nodemailer.createTransport({ pool: true, maxConnections: 1, rateLimit: 1, rateDelta: 2000 })`. One persistent connection serves every request, queued by nodemailer. Eliminates the Gmail `421 Try again later (EHLO)` throttling that happened when each notification opened its own SMTP connection.
- [x] **Singleton transporter** keyed by config — only torn down and rebuilt when Admin → Notifications changes the saved settings.
- [x] **Smarter retry backoff**: 3 attempts; on `421` throttle responses, waits 6s then 18s instead of 2s/4s.
- [x] **`/api/users/admin-team`** now returns only **Administration Team** members (Full Access excluded by design — it's a super-admin role, not a working queue).
- [x] **`createNewRequestNotifications`** recipient model finalized:
  - **To:** every Administration Team member + the requester + adminhelpdesk@si-ware.com.
  - **Cc:** form-provided CC emails + the selected Direct Manager (resolved via Company Data managers list).
  - De-duped case-insensitively; anyone on the To: line is dropped from Cc.
- [x] **Managers store upgrade**: `companyDataStore` now persists managers as `Array<string | { name, email }>`. Admin → Company Data → Managers section takes both name and email fields. `getManagerEmail(name)` resolves the email for auto-CC. Every Shipping + Purchase + HR form auto-CCs the selected Direct Manager.
- [x] **Direct Manager added to Purchase form** (required), matching the Shipping pattern.
- [x] **Module list page bug fix**: shipping list pages were looking up the requester via `mockUsers.find(by name)` which fails for Google-auth users — now reads `requesterEmail` directly from the stored request so the requester always gets the email.

## Phase 5p: Attachments — Multi-User Viewing (Completed — 20 May 2026)
- [x] **`src/lib/attachments.ts`** — shared `filesToAttachments()` helper converts uploaded files to base64 `data:` URLs at submit time. Used by Shipping, Purchase, HR (both), Maintenance, Event, Travel, General. Replaces `URL.createObjectURL()` (`blob:` URLs only exist in the original uploader's browser tab).
- [x] **Schemas updated** for every module to accept the attachment object shape `{ id, name, url, mimeType, sizeBytes, uploadedAt }` instead of `z.array(z.string())`.
- [x] **Attachment-proxy route** `GET /api/requests/:id/attachments/:idOrIndex`:
  - Decodes the base64 `data:` URL server-side and serves the bytes back with the correct `Content-Type` and `Content-Disposition: inline`.
  - Why: Chrome blocks top-level navigation to `data:` URLs as a phishing protection — proxying lets us preview images / PDFs in a new tab with a normal HTTPS URL.
  - Index parameter accepts either a numeric position OR the attachment's `id` field, so it disambiguates request-level attachments from comment-level attachments.
- [x] **Detail page Attachments tab**:
  - Click the row → **opens preview in a new tab** via the proxy URL.
  - "Download" button → uses the original data URL so the browser saves the file with its real name.
  - Legacy `blob:` URLs show an amber notice asking the user to re-upload.

## Phase 5q: UX Polish (Completed — 20 May 2026)
- [x] **Status label normalization**: every status code maps to a canonical label via `src/lib/statusPalette.ts`. "In Progress" is always blue, "Completed" always emerald, etc. — regardless of which module's underlying code (`on_hold`, `in_progress`, `in_transit`) feeds it. Dashboard chart and Travel stat card relabeled from "On Hold" → "In Progress" to match.
- [x] **Direction badge** (Receiving / Sending) on shipping rows in All Requests + My Requests.
- [x] **Mobile-first responsiveness**: globals.css collapses fixed multi-col grids to 1-col below 768px (catches every stat-card row across pages without per-page edits). `.form-footer` class on every module form stacks Cancel/Submit full-width on mobile. Dialogs clamp to viewport with `max-width: calc(100vw - 1.5rem)`. Shell adds a hamburger drawer below `lg` and slimmer padding (`p-3 sm:p-4 md:p-6`).
- [x] **Hamburger on desktop**: TopBar hamburger toggles the sidebar between expanded (256px) and collapsed (64px) via a custom `arp:toggle-sidebar` event. Below `lg` the same button opens the mobile drawer.
- [x] **Collapsed sidebar parent click**: clicking a parent icon expands the sidebar, opens the section's submenu, and soft-navigates (`router.push`) to the first child page. No reload, no flyout race condition.
- [x] **Login page dark mode**: card / background / text / divider all have dark-mode variants. Matches the rest of the app.
- [x] **General Request form footer** sits on the right (`justify-end`) matching the rest of the forms.
- [x] **Comment cascade-cleanup**: ghost comments from a recycled request ID are evicted on each new submit (see Phase 5m).
- [x] **Per-page request scoping**: a Requester (with only `read_own`) now sees only their own submissions on Shipping (both directions), HR, Maintenance, Purchase, Event, Travel, General. Implemented via `scopeRequests()` in `access.ts`. Administration Team and Full Access still see everything.
- [x] **Database admin page checklist**: shows Server Requests, Server Company Data, Server Comments, Server Feedback, plus Users & Roles (preserved on Clear All).
- [x] **`/api/admin/server-data`** now backs up + restores `data/requests.json` and `data/company-data.json` alongside comments / feedback / users / roles.

## Phase 5r: Purchase Approval Workflow (Completed — 20 May 2026)
- [x] **`awaiting_approval` status** added to RequestStatus. Replaces `in_customs` for Purchase semantics. List page, stat card, status pill, and detail-page dropdown all use the new code. Color stays amber.
- [x] **Status code normalisation**: every module's STATUS_LABELS / STATUSES / MODULE_STATUSES maps now use codes that match the UI label 1:1 — `in_progress` not `on_hold`, `in_transit` not collision-mapped, `awaiting_approval` for Purchase, `in_customs` only for Shipping. Legacy `on_hold` is kept in palette maps so historical data still renders as "In Progress" (blue).
- [x] **Approval email** (`src/lib/emailService.ts` → `sendPurchaseApprovalEmail`):
  - Fired automatically when a Purchase request moves to `awaiting_approval`.
  - To: the selected Direct Manager. Cc: requester + helpdesk + form CC + admin CC. Administration Team is intentionally excluded from the approval request and receives the eventual approval decision instead.
  - Renders every field needed to decide (item, description, category, platform, supplier, product URL, quantity, estimated price, business justification, requester info).
  - Includes one-click Approve / Reject buttons.
- [x] **Signed approval tokens** (`src/lib/approvalToken.ts`):
  - HMAC-SHA256 over `{rid, act, mgr, exp}` using `AUTH_SECRET`.
  - Token is bound to the request id AND the manager's email — the route verifies both before applying any state change.
  - 14-day expiry.
- [x] **API**:
  - `POST /api/requests/:id/send-approval-email` — server-side trigger; resolves manager email from `data/company-data.json`, signs the tokens, sends the email.
  - `GET /api/requests/:id/approve?token=…` — verifies signature + matches current Direct Manager via `resolveRequestManagerEmail` (`src/lib/approvalNotify.ts`). On success: flips status to `in_progress`, adds a system comment "Approved" authored as "Direct Manager", fans out a decision email to admin team + requester + helpdesk + manager + payload CCs.
  - `GET /api/requests/:id/reject?token=…` — same, but → `cancelled` and comment "Rejected".
  - Returns styled HTML pages (not JSON) since the user lands here from an email client.
- [x] **Direct Manager auto-CC on every email** for the request: `getAllCcEmails()` now resolves both Shipping `approvers.directManager.email` and Purchase/HR `payload.directManager` (via Company Data manager lookup) and includes them in the CC list automatically. Manager stays in the loop on status changes, comments, etc.

## Phase 5s: Data Hygiene + System Controls (Completed — 21 May 2026)
- [x] **Per-page Clear All wipes the server too**:
  - Admin → Database "Clear All Data" now requires the user to type `CLEAR` in a confirm box.
  - Hits `DELETE /api/admin/server-data` which wipes every `clearable: true` file: `requests.json`, `comments.json`, `feedback.json`, `company-data.json`. `users.json` / `roles.json` are intentionally `clearable: false` so admins can't lock themselves out.
  - Wipes all owned localStorage keys for the clicking user and broadcasts an `arp_global_clear_broadcast` storage event so every other open tab follows.
- [x] **Per-module Clear** now wipes the server: `DELETE /api/requests?module=<id>` so clearing e.g. Shipping actually removes shipping rows from `data/requests.json` and the next sync doesn't re-populate.
- [x] **Per-store Clear** hits the right server endpoint when applicable (`arp_requests` → DELETE /api/requests; `arp_company_data` → PUT empty shape; `feedback_*` → DELETE /api/feedback/responses).
- [x] **Permanent delete per row** (`RequestActionsMenu.showDeleteOption`):
  - Red "Delete permanently" item visible only to Full Access / `manage_users` / wildcard.
  - Wired into All Requests + every module list (Receiving, Sending, HR, Maintenance, Purchase, Event, Travel, General).
  - Calls `deleteRequestPermanently(id)` → wipes locally + server + comment cascade.
- [x] **Maintenance Mode**:
  - `data/maintenance.json` stores `{ maintenance, maintenanceMessage, sessionMinVersion }`.
  - `GET/PUT /api/admin/maintenance` — toggle + edit message (admin-only).
  - Auth jwt callback stamps `maintenance` flag onto every token; middleware reads it and redirects non-admins to `/system-maintenance` (a centred "We'll be right back" page).
  - Full Access / wildcard users keep access so they can flip the flag back off.
  - Admin → Database → "System Controls" section exposes the toggle + editable message.
- [x] **Force sign-out all users**:
  - `POST /api/admin/maintenance` bumps `sessionMinVersion` to the current epoch.
  - Auth jwt callback stamps an explicit `issuedAtSec` on each fresh sign-in. When `sessionMinVersion > issuedAtSec`, the token is marked `stale: true`.
  - Middleware sees `stale` and redirects to `/api/auth/signout?callbackUrl=/login` — NextAuth properly clears the cookie, no infinite loop on `/login`.
  - Brand-new sign-ins always succeed because their `issuedAtSec` is current.
  - Admin → Database → "System Controls" → "Sign out everyone" with single-click confirm-then-do.
- [x] **Unauthorized page** rewritten: fixed full-viewport positioning, dark-mode aware card, icon, and a "Sign in with another account" button that links to `/api/auth/signout?callbackUrl=/login` so users can switch accounts without manually clearing cookies.

## Phase 5t: Team Requests Page (Completed — 02 Jun 2026)
- [x] **Team Requests page** at `/team-requests` — shows all requests where the logged-in user is the selected Direct Manager, regardless of who submitted the request or which module it belongs to.
  - [x] Covers both storage formats: Shipping (`payload.approvers.directManager.{name,email}`) and HR/Purchase/others (`payload.directManager` name string, resolved to email via Company Data).
  - [x] Feature parity with My Requests: stat cards, module + status filter pills, search, sortable/resizable dark slate table, unread comment badges, inline status editing.
  - [x] Requester Name column added so the manager can see whose request it is.
  - [x] `page:team-requests` added to `pageRegistry.ts`, `access.ts` (`permissionForPath`), and all roles except Requester in `data/roles.json`.
  - [x] Sidebar entry (UsersRound icon) added after My Requests.

## Phase 5u: Feedback Survey Admin Controls (Completed — 02 Jun 2026)
- [x] **Admin → Settings → "Feedback Survey" card** — new section at the bottom of the settings page:
  - [x] **Enable/Disable toggle** — when off, `POST /api/feedback/send-survey` skips silently (`surveys_disabled` reason). Re-enable anytime.
  - [x] **Email Subject** field — editable, supports `{{requesterName}}`, `{{requestTitle}}`, `{{requestId}}`, `{{module}}` template variables.
  - [x] **Email Body / greeting paragraph** textarea — replaces the default "Hi … your request has been completed" text in the survey email. Same variables apply.
  - [x] **Reset to default text** link — restores both fields in one click.
  - [x] Settings persisted to `data/platform-settings.json` server-side via `GET/POST /api/admin/settings` so they survive container restarts.
  - [x] Settings page loads server values on mount (merges over localStorage so the toggle always reflects the real server state).
  - [x] `src/lib/settingsServer.ts` — server-side read/write for `data/platform-settings.json`.

## Phase 5v: Scheduled Automatic Backups (Completed — 02 Jun 2026)
- [x] **Scheduled Backups card** in Admin → Database — full UI to configure and trigger backups:
  - [x] Enable/Disable toggle.
  - [x] Frequency: Hourly / Daily / Weekly / Monthly.
  - [x] Time (24h), Day of Week (weekly), Day of Month (monthly).
  - [x] Retention: keep last N files (0 = keep all); oldest files pruned automatically.
  - [x] **Save Schedule** button — persists to `data/backup-schedule.json`.
  - [x] **Run Backup Now** button — triggers an immediate server-side backup.
  - [x] Live file list showing all backups in `~/admin-helpdesk-Backup` with filename, size, and timestamp.
- [x] **Backup files saved to `~/admin-helpdesk-Backup`** on the Ubuntu host via Docker bind mount (`~/admin-helpdesk-Backup:/app/backups` in `docker-compose.yml`).
- [x] **Background scheduler** — `src/instrumentation.ts` starts `backupCron.ts` on server boot. Checks every 5 minutes; runs `runBackup()` when schedule is due.
- [x] Each backup is a full `v1.1` JSON snapshot of all `data/*.json` server files (requests, comments, feedback, users, roles, company-data, platform-settings, email-config, backup-schedule).
- [x] New API routes: `GET/POST /api/admin/backup-schedule`, `POST /api/admin/backup-now`.
- [x] `next.config.ts`: `experimental.instrumentationHook: true` to enable the instrumentation file.
- [x] Database page info banner updated: clarifies Team Requests is a filtered view (no separate data — covered by All Requests backup).

## Phase 5w: Event Module — Live Form (Completed — 11 Jun 2026)
- [x] **Event Request module fully live** (was "Coming Soon"):
  - [x] Removed Coming Soon button/banner from event list page and form footer.
  - [x] `event.schema.ts` rewritten: removed `eventName`, `eventType`, `location`; added `eventLocationType: "internal" | "external"`, `floorNumber`, `roomArea`, `addressOrUrl`. `superRefine` enforces location fields based on type.
  - [x] `EventForm.tsx` rewritten: Internal/External mutually-exclusive styled checkbox toggle. Internal → Floor Number (from `FLOOR_NUMBERS` in maintenance schema) + free-text Room/Area input. External → Address / Location URL text input.
  - [x] Removed Organizer Name and Budget (EGP) fields.
  - [x] `event/new/page.tsx` replaced Coming Soon placeholder with real `<EventForm>`.

## Phase 5x: Bug Fixes & Performance (Completed — 11 Jun 2026)
- [x] **Form submission error fixed (all 6 module forms):**
  - [x] `router.push()` / `router.refresh()` moved outside try/catch in ShippingForm, HRForm, PurchaseForm, MaintenanceForm, TravelForm, EventForm.
  - [x] Root cause: Next.js 15 `router.push()` throws a navigation signal internally that was being caught and shown as "Failed to create request".
- [x] **QuotaExceededError fixed** (`engineService.ts` `writeAll()`):
  - [x] On `QuotaExceededError`, strips base64 attachment data from local cache and retries. Attachments are already on the server via `pushToServer()`.
  - [x] If still full after stripping, clears cache entirely — `syncFromServer()` restores on next load.
- [x] **Navigation performance** (`useEngineSync`):
  - [x] Polling interval increased from 30s → 60s.
  - [x] Module-level dedup guard: only one pull in-flight at a time.
  - [x] 20s minimum gap between pulls — rapid tab-switching no longer stacks concurrent fetches.
  - [x] `syncFromServer` + `syncCompanyDataFromServer` run in parallel (`Promise.all`) instead of sequentially.
- [x] **SearchableSelect — full UX overhaul** (`src/components/ui/SearchableSelect.tsx`):
  - [x] Deduplicates options case-insensitively (fixes duplicate entries like "Administration × 2").
  - [x] Highlights matching text in results (bold orange mark via `<Highlight>` component).
  - [x] Smart ranking: starts-with matches ranked above contains matches.
  - [x] Full keyboard navigation: `↑`/`↓` to move, `Enter` to select, `Escape` to close; active item auto-scrolls.
  - [x] Chevron rotates on open; trigger shows ring focus state.
  - [x] Clear query button (X) inside search input.
  - [x] Better empty state: icon + "No results for '…'" message.
  - [x] Footer shows result count with query context + currently selected value.

## Phase 5y: Timestamps & Audit Trail (Completed — 11 Jun 2026)
- [x] **Shared date utilities** (`src/lib/utils.ts`):
  - [x] `fmtDate(iso)` → `"10 Jun 2026"` — used for Submission Date / createdAt columns.
  - [x] `fmtDateTime(iso)` → `"10 Jun 2026 — 11:05 AM"` — used for Last Update Date / updatedAt columns.
  - [x] All 17 pages/components migrated from inline `toLocaleDateString()` to `fmtDate`/`fmtDateTime`.
- [x] **Audit Trail enhancements** (`/admin/audit-trail`):
  - [x] Actor IDs resolved to real names: `buildUserMap()` now fetches `/api/users` first, covering Google OAuth long numeric IDs. Falls back to localStorage requests + tasks.
  - [x] `buildAuditLog()` fetches requests from `/api/requests` (server-side) so all users' activity appears, not just the current browser's local cache.
  - [x] **Deletions tracked**: `deleteRequestPermanently()` logs a `request_deleted` audit event via `src/lib/auditLog.ts`.
  - [x] **Edits tracked**: `updateRequest()` logs a `request_edited` audit event.
  - [x] `src/lib/auditLog.ts` — new localStorage audit event store (`arp_audit_log`), keeps last 500 events, never throws.
  - [x] Timestamps use `fmtDateTime()` format.

## Phase 5z: Permissions, Purchase Total & Registry (Completed — 11 Jun 2026)
- [x] **Missing `page:event-new` and `page:travel-new` permissions added:**
  - [x] `pageRegistry.ts` — two new entries auto-wire middleware + Admin → Roles dialog UI.
  - [x] `access.ts` — added to Permission union + `permissionForPath()`.
  - [x] `roles.json` — granted to Full Access and Administration Team.
- [x] **Purchase form — live Total Estimated Price:**
  - [x] Watches `quantity × estimatedPrice` in real time; green box within budget, red + warning when > 3,000 EGP.
  - [x] "Estimated Price" label renamed → "Unit Price"; hard 3,000 EGP cap removed from unit field.
  - [x] Purchase list page "Estimated Price" column → "Total Price" (qty × unit price); sort + expanded row updated.
- [x] **Data Store Registry updated** (`src/lib/dataStoreRegistry.ts`):
  - [x] `arp_audit_log` registered — backup/restore/clear now includes audit events.
  - [x] `arp_requests_server_migration_v1` and `arp_company_data_server_migration_v1` registered as system markers so Clear All wipes them.

## Phase 6a: Recycle Bin, Session Tracking & Audit Completeness (Completed — 11 Jun 2026)
- [x] **Deleted Requests recycle bin** (`Admin → Database → Deleted Requests`):
  - [x] `src/lib/deletedRequestStore.ts` — server-side `data/deleted-requests.json`, keeps last 200 full snapshots with `deletedAt` + `deletedBy`.
  - [x] `DELETE /api/requests` single-id path saves full snapshot before removing.
  - [x] `engineService.deleteRequestPermanently()` also fires `POST /api/requests/deleted` immediately for belt-and-suspenders coverage.
  - [x] `POST /api/requests/restore` — restores a deleted request back into `requestStore`, removes from bin.
  - [x] `DELETE /api/requests/deleted` — purge one or all from bin.
  - [x] Database page card: table with Request ID, Title, Module badge, Status at deletion, Deleted At, Deleted By. Per-row Restore (green) + Purge (red). "Purge All" with type-CLEAR confirm.
- [x] **Online session indicator** (`Admin → Users`):
  - [x] `src/lib/sessionStore.ts` — server-side `data/sessions.json`, tracks `lastSeen` per user; prunes records > 7 days.
  - [x] `POST /api/session/heartbeat` — any signed-in user pings every 60s; `GET` returns online list (admin-only).
  - [x] `src/hooks/useHeartbeat.ts` — pings every 60s while authenticated; mounted in Shell.
  - [x] Users page: new "Online Now" stat card (pulsing green dot) + "Offline" stat card replacing "Admins". Session column: pulsing green "Online" or gray "Offline" badge per row.
- [x] **Server-side Audit Log** (`src/lib/serverAuditLog.ts` → `data/audit-log.json`):
  - [x] `GET /api/admin/audit-log` — admin-gated endpoint; Audit Trail page fetches and merges entries.
  - [x] **User events logged**: `user_created` (name, email, role), `user_updated` (field-level diff), `user_role_changed` (before → after), `user_deleted`, `user_password_reset` (admin vs self-change).
  - [x] **Role events logged**: `role_created`, `role_updated` (permission diff: +N added / −N removed), `role_deleted`.
  - [x] **Company Data events logged**: `company_data_updated` — per-section diff showing Added/Removed items for Suppliers, Cost Centers, Managers, Carriers, Departments, Sectors.
  - [x] Audit Trail page User + Role filter tabs now show real data from these server-side events.
- [x] **Attachment upload zones** — removed misleading "drag and drop" hint (drag events were never wired); all 7 forms now show "Click to browse files".
- [x] **CC Notifications field** — clear two-column layout: "Portal Users" (left, existing accounts) + "External Recipients" (right, free-type email). Empty state hints to use external field. Footer note updated.
- [x] **Users page "Joined" column** — now shows full timestamp (`fmtDateTime`) instead of date only.

## Phase 6: Advanced Functionality (Pending)
- [ ] **Email Notifications:** SMTP ports 465/587 may be blocked by corporate firewall. Configure a supported SMTP account in Platform Administration and verify outbound connectivity from the sending server.
- [ ] **Audit Trail Enhancement:** Server-side audit log now covers user/role/company-data changes. Future: extend to cover all request status changes server-side for cross-browser completeness.
- [ ] **Database Backup:** Currently localStorage + data/*.json. Future: server-side PostgreSQL dump endpoint.

## Phase 6b: Audit Trail & UX Improvements (Completed — 11 Jun 2026)
- [x] **Audit Trail — Assignments category**: removed Task/Auth filter pills; added sky-blue "Assignments" category. `assignRequest()` logs `request_assigned` event showing "Assigned to [name]" or "Assignment cleared". Task created/status events folded into Request/Status categories.
- [x] **Audit Trail — Company Data category**: indigo `Building2` icon filter pill; `company_data_updated` events now have their own category separate from User.
- [x] **Audit Trail — Company Data tracking**: `PUT /api/company-data` diffs each list before/after and logs one entry per changed section (Added/Removed items).
- [x] **Audit Trail — User & Role tracking** (`src/lib/serverAuditLog.ts`): all user creation, update, role-change, deletion, password-reset, and role CRUD events logged server-side to `data/audit-log.json`.
- [x] **Users page**: "Joined" column now shows full `fmtDateTime` timestamp. "Admins" stat card replaced with "Offline" count.
- [x] **SearchableSelect**: full UX rewrite — deduplication, highlighted matches, keyboard navigation, smart ranking, clear button, better empty state.
- [x] **Purchase form**: live Total Estimated Price (qty × unit price), green/red budget indicator.
- [x] **Event form**: Internal/External location toggle live; Floor Number from maintenance schema; free-text Room/Area.

## Phase 6c: Performance Optimisations (Completed — 11 Jun 2026)
- [x] **Sidebar** (`src/components/layout/Sidebar.tsx`):
  - [x] `visibleNavItems` wrapped in `useMemo` — only recomputes when permissions/role change.
  - [x] `badgeCountForHref`, `isActive`, `canSee`, `moduleForHref` all wrapped in `useCallback`.
  - [x] `allRequestsTotal` memoized — badge sum computed once per state change, not per call.
  - [x] Result: eliminates 100+ redundant function calls per sidebar render.
- [x] **`useNewRequestsAndTasks`** (`src/hooks/useNewRequestsAndTasks.ts`):
  - [x] Module-level raw-string cache — skips `JSON.parse` entirely when localStorage content unchanged.
  - [x] Interval increased 30s → 60s.
  - [x] `focus` + cross-tab `storage` events debounced 500ms; same-tab `arp:storage` still fires immediately.
- [x] **`engineService.readAll()`** (`src/services/engineService.ts`):
  - [x] In-memory cache keyed on raw string — repeated calls within a write cycle return cached array without re-parsing JSON.
  - [x] `writeAll()` invalidates cache on every write.
- [x] **`useViewedComments`** (`src/hooks/useViewedComments.ts`):
  - [x] `localStorage.setItem` debounced to 1s — previously fired on every comment view, triggering `arp:storage` cascade each time.

## Phase 6d: Audit Trail — Database & Maintenance Tracking (Completed — 11 Jun 2026)
- [x] **Audit Trail — Database category**: rose-red `Database` icon filter pill; all Database admin page actions now tracked under a dedicated "Database" category.
- [x] **Database page actions tracked** (`src/app/(dashboard)/admin/database/page.tsx`):
  - [x] **Backup downloaded** — manual "Download Backup" button; logs filename + store counts.
  - [x] **Scheduled backup (Run Now)** — logs filename + size.
  - [x] **Restore from file** — logs backup date + number of stores restored/skipped.
  - [x] **Clear All Data** — logs browser store count + server file count wiped.
  - [x] **Clear by Module** — logs module name + request count removed.
  - [x] **Clear by Store** (localStorage) — logs store label.
  - [x] **Clear Server File** — logs server file label.
  - [x] **Maintenance mode toggled ON/OFF** — logs new state + message.
  - [x] **Maintenance message updated** — logs first 80 chars of new message.
  - [x] **Force sign out all users** — logs session invalidation event.
- [x] **Audit Trail actor resolution** (`/admin/audit-trail`): actor column now resolves Google OAuth numeric IDs to display names via `/api/users`; falls back to local cache.
- [x] **Audit Trail user email in targetId**: all user API audit events (`user_created`, `user_updated`, `user_role_changed`, `user_deleted`, `user_password_reset`) now use `user.email` as `targetId` instead of raw internal IDs (e.g. `USR-1779286151583`).
- [x] **`src/lib/auditLog.ts`** extended: new action types `database_backup`, `database_restore`, `database_clear`, `maintenance_toggled`, `maintenance_message_updated`, `force_signout_all`.
- [x] **`useSession`** added to DatabasePage component — actor name/email stamped on every log entry.

## Phase 6e: Backup Improvements (Completed — 14 Jun 2026)
- [x] **Scheduled & Run Now backups now capture full browser data (~11 MB parity with Download Backup):**
  - [x] New `POST /api/admin/browser-data` route — accepts browser localStorage snapshot, writes to `data/browser-data.json`.
  - [x] `collectBackup()` pushes browser data to server before downloading — keeps server in sync on every manual backup.
  - [x] `runBackupNow()` pushes browser data to server first, then triggers `/api/admin/backup-now` — server backup includes tasks, notifications, audit log, logos, theme, viewed comments.
  - [x] `backupRunner.ts` includes `browser-data.json` in `SERVER_FILES` list.
  - [x] Backup checklist UI shows new "Browser Data Snapshot" row.
  - [x] Info banner updated to explain the sync behaviour.
- [x] **Multi-frequency scheduled backups** — previously only one frequency active at a time:
  - [x] `BackupSchedule.frequencies: BackupFrequency[]` replaces single `frequency` field; old saved schedules auto-migrated on first read.
  - [x] `shouldRunNow()` fires if ANY active frequency is due.
  - [x] UI frequency buttons are now multi-select toggles (e.g. Hourly + Daily simultaneously).
  - [x] Time / Day of Week / Day of Month fields shown when any non-hourly frequency is active.
- [x] **Backup filename format** — human-readable 12-hour format with seconds:
  - [x] Old: `backup-2026-06-14-07-04-24.json`
  - [x] New: `Backup-14-06-2026 - 07.04.24 AM.json`
  - [x] `makeBackupFilename(date)` helper exported from `backupRunner.ts` — used by both server-side scheduler and browser download handler.

## Phase 6f: Data Loss Protection & Fresh-Browser Sync (Completed — 14 Jun 2026)
- [x] **`restart: always`** in `docker-compose.yml` (was `unless-stopped`) — containers now auto-start after a power cut or VM reboot.
- [x] **Bind-mount `data/` to host filesystem** — `~/admin-helpdesk-data:/app/data` replaces opaque Docker named volume `app_data`. Data survives container recreation and is directly visible/copyable on the host.
- [x] **Removed unused `app_data` named volume** from `docker-compose.yml`.
- [x] **`TZ: Africa/Cairo`** added to app service environment — server `new Date()` always returns Cairo time; fixes backup filename timezone mismatch (was 3 hours behind).
- [x] **`useEngineSync` always pulls on mount** — `lastPullAt` reset to 0 on every mount so a fresh browser (cleared cookies/localStorage) immediately syncs all requests from the server without waiting for the 60s interval.

## Phase 6g: Markdown Description Fields (Completed — 14 Jun 2026)
- [x] **`MarkdownEditor` component** (`src/components/ui/MarkdownEditor.tsx`):
  - [x] Toolbar: Bold, Italic, Heading, Bullet list, Numbered list, Link, Divider buttons.
  - [x] **Preview toggle** — click "Preview" to see rendered markdown before submitting; click "Edit" to go back.
  - [x] Uses `react-hook-form` `Controller` so Zod validation still applies.
  - [x] Applied to description fields in: **Maintenance**, **Purchase**, **Event**, **Shipping**, **General** forms.
- [x] **`MarkdownDisplay` component** (`src/components/ui/MarkdownDisplay.tsx`):
  - [x] Renders markdown via `react-markdown` + `@tailwindcss/typography` prose classes.
  - [x] Dark-mode aware (prose color overrides for dark palette).
  - [x] Applied to: **Request detail page** (`requests/[id]`) description section; **inline row expansions** on General, Maintenance, Purchase list pages.
- [x] **Dependencies added**: `react-markdown`, `@tailwindcss/typography` — typography plugin registered in `tailwind.config.ts`.
- [x] **Backward compatible** — existing plain-text descriptions render unchanged (plain text is valid markdown).

## Phase 6h: Multi-Device Sync & Missing Requests Fix (Completed — 14 Jun 2026)
- [x] **All pages re-render when server sync completes** — fixes mobile/fresh-browser showing 0 requests:
  - [x] Root cause: pages called `setRequests(getRequests())` once on mount with no listener for `arp:storage` event that `useEngineSync` dispatches after pulling from the server.
  - [x] Fix: added `storage` + `arp:storage` event listeners to all 10 affected pages: All Requests, My Requests, HR, Maintenance, Purchase, General, Shipping Receiving, Dashboard, Event, Travel.
  - [x] HR, Maintenance, Purchase, General, Shipping Receiving: load logic converted to `useCallback` so the same function is reused as the storage listener.
- [x] **`useEngineSync` re-syncs immediately after login** — fixes cookie-clear showing 0 requests:
  - [x] Root cause: sync hook depended only on `[intervalMs]`, never re-fired when session changed from unauthenticated → authenticated.
  - [x] Fix: `useSession()` added to `useEngineSync`; effect now depends on `status`. Skips while unauthenticated; re-runs + resets `lastPullAt = 0` the moment session becomes `authenticated`.
- [x] **Missing requests fix — `pushToServer` reliability**:
  - [x] Root cause: `pushToServer()` was fire-and-forget (`void async`). Silent failures left requests only in the submitter's localStorage; other users never saw them via server sync.
  - [x] Fix: 3 retries with exponential backoff (2s, 4s). Failed requests tracked in `_pendingPush` Map.
  - [x] Pending pushes persisted to `arp_pending_push` in localStorage — survive page reloads.
  - [x] `retryPendingPushes()` called by `useEngineSync` on every mount — failed pushes from previous sessions are retried automatically.
  - [x] `syncFromServer()` changed from wholesale overwrite to merge — preserves local-only pending records so a slow network doesn't cause a user to lose their own just-submitted request during sync.
  - [x] `arp_pending_push` registered in `dataStoreRegistry.ts` (system: true).

## Phase 6i: Critical Bug Fixes — Sync, Crashes & URL Linking (Completed — 14 Jun 2026)
- [x] **All pages fetch directly from server on mount** (no localStorage dependency):
  - [x] All Requests, My Requests, HR, Maintenance, Purchase, General: `setRequests(json.data)` directly from `fetch("/api/requests")` response — bypasses `getRequests()` and in-memory cache entirely.
  - [x] Dashboard: same direct fetch in `sync()` function.
  - [x] Shipping Receiving: same direct fetch, transforms and sets shipments state directly.
  - [x] Request detail page (`requests/[id]`): fetches from server if localStorage is empty — fixes "Request not found" on fresh browser.
- [x] **HR onboarding/offboarding crash fixed** (`useCallback is not defined`):
  - [x] `useCallback` was used in `loadRequests` but missing from React import in `hr/page.tsx`.
  - [x] `react-markdown` ESM crash fixed: added all ESM-only deps to `transpilePackages` in `next.config.ts`.
  - [x] Replaced `remark-gfm` (ESM-only, caused persistent crash) with a regex-based URL auto-linker in `MarkdownDisplay.tsx` — no extra package needed.
- [x] **Assignment reverts to "Unassigned" after sync — fixed**:
  - [x] Root cause: `syncFromServer()` treated server as absolute authority for existing records. If the 60s sync fired before `pushToServer()` completed, it pulled the server's stale version (no assignee) and overwrote the local optimistic update.
  - [x] Fix: during merge, any record in `_pendingPush` keeps its **local** version (guaranteed newer). Once push completes, record removed from pending and future syncs use server version normally.
- [x] **Bare URLs auto-linked in description fields** (all pages):
  - [x] `MarkdownDisplay.tsx`: `autoLinkUrls()` regex pre-processor converts bare `https://...` URLs to markdown links before rendering.
  - [x] All links open in new tab (`target="_blank"`, `rel="noopener noreferrer"`) with `break-all` for long URLs.
  - [x] Applies everywhere `MarkdownDisplay` is used: request detail page, inline row expansions.

## Phase 6j: Assignment & Status Persistence Fix (Completed — 14 Jun 2026)
- [x] **`assignRequest()` and `updateStatus()` made async** — both now `await pushToServer()` so the server is guaranteed to have the latest data before the function returns. All 11 call sites updated with `void` prefix.
- [x] **`_pendingPush` loaded on module init** — `loadPending()` called immediately when `engineService` module loads (client-side) so `syncFromServer()` merge logic has the pending map populated from the first render.
- [x] **`syncFromServer()` merge prefers local pending version** — for any record in `_pendingPush` (including updates like assignments), the local version wins over the server version during merge, since local is guaranteed newer. Only removed from pending after push succeeds.
- [x] **Pages re-render from the merged engine cache** — `arp:storage` listeners read `getRequests()` after `syncFromServer()` finishes, rather than bypassing pending-write protection with direct server fetches.
- [x] **`writeAll()` suppresses `arp:storage` while pushes are in flight** — prevents listeners from rendering stale server data before `pushToServer()` completes.

## Phase 6k: Request Identity, Sync Ordering & Database Counts (Completed — 15 Jun 2026)
- [x] **Server-authoritative request IDs for every module** — new Shipping, Maintenance, Purchase, Event, Travel, HR, and General requests use atomic server-side sequential IDs. Concurrent submissions can no longer overwrite another user's request.
- [x] **Idempotent request creation** — each create has a stable `clientRequestId`, so network retries return the original request instead of creating duplicates.
- [x] **Collision protection for legacy upserts** — an existing request ID with a different creation timestamp returns `409` rather than replacing the stored request.
- [x] **Pending writes registered before local events** — status, assignee, edit, comment-activity, CC, and draft mutations enter `_pendingPush` before `writeAll()`, closing the navigation/refresh race.
- [x] **Out-of-order update protection** — stale client responses cannot clear newer pending records, and the server ignores writes whose `updatedAt` is older than the stored version.
- [x] **Cache invalidation fixed after sync** — `syncFromServer()` now writes through `writeAll()`, ensuring the in-memory read cache and page listeners see the merged result.
- [x] **Shipping pages use persisted engine data** — overview, Sending, and Receiving re-render from the shared request cache instead of mock or raw stale server data.
- [x] **Database Clear-by-Module counts are server-backed** — module cards now show the authoritative current counts, with automatic refresh after clear, restore, focus, sync, and cross-tab changes.

## Phase 6l: Module Request JSON Import (Completed — 15 Jun 2026)
- [x] **Import Requests card added to Admin → Database** — administrators select Shipping, Maintenance, Purchase, Event, Travel, HR, or General before choosing a JSON file.
- [x] **Single and multiple request import** — accepts a direct request object, request array, `{ request }`, `{ requests }`, `{ data }`, or a backup wrapper containing `data.arp_requests`.
- [x] **Selected-module enforcement** — every imported record must already belong to the selected module; mixed or mismatched module files are rejected.
- [x] **Required-field and date validation** — server validates IDs, title, status, requester identity, payload, status history, and timestamps before persistence.
- [x] **Strict no-overwrite protection** — live request IDs, repeated IDs within the uploaded file, and IDs retained in the recycle bin are rejected.
- [x] **Atomic multi-record persistence** — all records are validated before `requestStore.importMany()` writes to `data/requests.json`; one invalid or duplicate record rejects the entire import with no partial save.
- [x] **Post-import synchronization** — the browser refreshes the authoritative request list, updates `arp_requests`, dispatches `arp:storage`, and refreshes Database module counts.
- [x] **Audit Trail integration** — successful imports appear under the Database category with module, filename, and imported record count.
- [x] **Import authorization** — restricted to Full Access, wildcard, `manage_users`, or `page:admin-database` permissions.
- [x] **Import size limit** — one operation accepts up to 1,000 request records.

## Phase 6m: Attachment Visibility Across All Request Pages (Completed — 15 Jun 2026)
- [x] **Root cause fixed in the shared request-detail page** — localStorage may intentionally strip base64 attachment data after `QuotaExceededError`, so cached requests cannot be authoritative for the Attachments tab.
- [x] **Server-first request detail loading** — `/requests/[id]` now fetches the complete request from the server before rendering; localStorage is used only as an offline/pending-request fallback.
- [x] **Direct request lookup added** — authenticated `GET /api/requests?id=<requestId>` returns one full server-persisted request without downloading the entire request list.
- [x] **All module forms covered** — Shipping, Maintenance, Purchase, Event, Travel, HR onboarding/offboarding, and General already persist uploaded files in `payload.attachments` as base64 data URLs.
- [x] **Existing server attachments restored in the UI** — records whose browser cache omitted attachments now display them after the detail page refreshes from the server.
- [x] **Attachment preview response typing fixed** — decoded file buffers are returned as `Uint8Array`, compatible with the current `NextResponse` body definitions.

## Phase 6n: Purchase Approval Email Reliability (Completed — 15 Jun 2026)
- [x] **Automatic Awaiting Approval trigger made reliable** — `updateStatus()` now awaits the Purchase approval-email API when a request first enters `awaiting_approval`.
- [x] **Email failures are visible** — missing manager email, SMTP failures, and API errors are returned to Request Details, Purchase, and All Requests instead of being silently discarded.
- [x] **Resend Approval Email action added** — Purchase requests already in Awaiting Approval show a resend button with sending, success, and error states.
- [x] **Manager email stored on Purchase requests** — new and edited requests persist `directManagerEmail` alongside the selected manager name.
- [x] **Recipient resolution strengthened** — approval email lookup checks the stored request email, Company Data manager records, active users by name/email, and legacy email-as-name values.
- [x] **Approval links use a valid portal origin** — falls back to the incoming request origin when `NEXTAUTH_URL` and `AUTH_URL` are not configured.
- [x] **Existing stuck requests recoverable** — admins can reopen a request in Awaiting Approval and resend without changing its status again.

## Phase 6o: CC Visibility Across Module Pages (Completed — 23 Jun 2026)
- [x] **CC Request Discovery across all module pages:**
  - [x] New `useCcVisibility()` hook — manages checkbox toggle state via sessionStorage (`arp_show_cc_requests`).
  - [x] New `CcVisibilityToggle` component — blue Mail icon with checkbox, shows "Show requests I'm CC'd on".
  - [x] New `isUserInCc(request, userEmail)` function in engineService — checks if user is in CC list (case-insensitive).
  - [x] All 9 module list pages now have CC toggle:
    - [x] General Requests
    - [x] Shipping (base) + Shipping Sending + Shipping Receiving
    - [x] HR
    - [x] Maintenance
    - [x] Purchase
    - [x] Event
    - [x] Travel
  - [x] `allVisibleRequests` useMemo on each page:
    - [x] When toggle OFF: shows only user's own requests (requester).
    - [x] When toggle ON: includes requests where user is CC'd but is NOT the requester.
    - [x] Deduplicates to avoid showing same request twice.
  - [x] Toggle placed after status/filter pills, before result counter.
  - [x] Result counter text updates: "Showing N requests (including CC'd requests)" when ON.
  - [x] My Requests and Team Requests pages **unchanged** — keep role-specific filtering.

## Phase 6: Optimization & Scaling
- [ ] Add Redis caching for frequently accessed dashboard data.
- [ ] Implement file upload storage service for AWB/Invoices/Receipts.
- [ ] Performance audit on polymorphic JSONB queries.
- [ ] Load testing and optimization for high-volume request processing.

---

## UI Design System (All Pages — Consistent Pattern)
Every module page follows the same formal layout:
1. **Header** — page title + subtitle + action button (blue-600).
2. **Stat cards** — clickable `rounded-xl border-2 p-5` cards with `h-11 w-11` icon, `text-sm` label, `text-2xl font-bold` value; active card fills in its color; synced with status filter.
3. **Table card** — `<Card>` with `-mx-6 px-6 -mb-6` wrapper; `<CardHeader>` containing search input + status filter pills.
4. **Table** — native `<table>` with `tableLayout: auto` by default (columns size to content), switches to `tableLayout: fixed` after user manually resizes; `<thead className="bg-slate-800">` + filler `<col /><th className="bg-slate-800" />` ensures full-width dark header; drag handles on each `<th>` for resizing; zebra rows; dot + badge status indicators; footer count.
5. **Inline actions** — three-dot `RequestActionsMenu` on each row: View Details (expands row in-place) + Edit (links to form).
6. **Inline status editing** — `InlineStatusSelect` badge on Status column; dropdown shows module-specific allowed statuses; updates optimistically + persists via `updateStatus()`.

## Standardized Table Column Structure (All Modules)
All module pages follow a consistent column ordering for professional appearance:
| Column | Type | Notes |
|--------|------|-------|
| Request ID | Primary Key | Unique identifier for each request |
| Request Title | Text | User-entered request title/description |
| Submission Date | Date | createdAt timestamp, formatted DD-MMM-YYYY |
| Requester Name | Text | Name of the user who submitted the request |
| Module-Specific Cols | Varies | Supplier (Purchase), Priority (Maintenance), Event Date (Event), Destination (Travel), Employee ID (HR), etc. |
| Status | Badge | Color-coded status with dot indicator (only non-formal styling) |
| Last Update Date | Date | updatedAt timestamp, formatted DD-MMM-YYYY |

All data cells use: `text-sm font-medium text-gray-700` for formal, consistent appearance.
Status column preserves color styling with dot indicators; other columns use neutral gray text.

## Unified Status Model (All Modules)
| Status | Color | Meaning |
|--------|-------|---------|
| New | Sky | Submitted, awaiting action |
| On Hold | Amber | Blocked / awaiting external input |
| In Progress | Blue | Actively being processed |
| Delivered | Green | Item/service delivered |
| Completed | Emerald | Fully resolved and closed |
| Cancelled | Red | Cancelled by user or admin |

**Module-Specific Status Variations:**
- **Shipping:** new, in_progress, in_customs, delivered, cancelled
- **HR:** new, on_hold, completed
- **Maintenance:** new, on_hold, completed, cancelled
- **Purchase:** new, in_customs, on_hold, delivered, cancelled (with "awaiting_approval" as on_hold variant)
- **Event/Travel:** new, on_hold, in_transit, delivered, completed, cancelled

## Statistics & Metrics Tracked on Dashboard
- **Total Requests:** Count across all modules and statuses.
- **Active Requests:** Count of requests in New, On Hold, or In Transit status.
- **Completed Requests:** Count of requests in Completed status.
- **Average Resolution Time:** Mean days from creation to completion.
- **On-Time Completion Rate:** % of completed requests (baseline metric).
- **Pending Approvals:** Count of New + On Hold requests.
- **Overdue Items:** Count of requests pending for 7+ days (not Completed/Cancelled/Delivered).
- **Cancellation Rate:** % of cancelled requests out of total.
- **Module Breakdown:** Count per module (Shipping, Maintenance, Purchase, Event, Travel, HR).
- **Status Distribution:** Count per status across all modules.

## Key Files & Services

### Core Services
| File | Purpose | Key Features |
|------|---------|--------------|
| `src/services/engineService.ts` | Core request engine | Mock data seed (v7), polymorphic JSONB payload, CRUD operations |
| `src/services/feedbackService.ts` | Employee feedback surveys | FeedbackSurvey lifecycle, auto-send with 1-hour delay, rating collection |
| `src/services/taskService.ts` | Team task management | Task CRUD, comment threading, attachments, activity logging |

### Dashboard & Analytics
| File | Purpose | Key Features |
|------|---------|--------------|
| `src/app/(dashboard)/dashboard/page.tsx` | Main analytics dashboard | KPIs, charts, alerts, trend indicators, feedback section |
| `src/app/(dashboard)/feedback-reports/page.tsx` | Feedback analytics | Summary stats, module performance, date/rating filters |

### Request List Pages
| File | Purpose | Key Features |
|------|---------|--------------|
| `src/app/(dashboard)/requests/page.tsx` | My Requests unified view | User-scoped requests, status/module filters, sortable table |
| `src/app/(dashboard)/team-requests/page.tsx` | Team Requests — Direct Manager view | Filters all requests where session user = Direct Manager; covers Shipping approvers and HR/Purchase name-string format |
| `src/app/(dashboard)/admin/all-requests/page.tsx` | All Requests admin view | All team requests, search, filters, team tasks integration |

### Module Pages
| File | Purpose | Key Features |
|------|---------|--------------|
| `src/app/(dashboard)/shipping/page.tsx` | Shipping module | Status: new/in_progress/in_customs/delivered/cancelled; CC visibility toggle |
| `src/app/(dashboard)/shipping/sending/page.tsx` | Shipping Sending submodule | Sending-specific workflow; CC visibility toggle |
| `src/app/(dashboard)/shipping/receiving/page.tsx` | Shipping Receiving submodule | Receiving-specific workflow; CC visibility toggle |
| `src/app/(dashboard)/general/page.tsx` | General Request module | Statuses: new/in_progress/completed/cancelled; indigo color theme; CC visibility toggle |
| `src/app/(dashboard)/general/new/page.tsx` | General Request form | Title + Description + Attachments (base64); centered max-w-3xl |
| `src/app/(dashboard)/hr/page.tsx` | HR module (list + tabs) | Onboarding/Offboarding tabs, status: new/on_hold/completed; CC visibility toggle |
| `src/app/(dashboard)/hr/new/page.tsx` | HR form page | Form with type query param support |
| `src/app/(dashboard)/maintenance/page.tsx` | Maintenance module | Priority filtering, status: new/on_hold/completed/cancelled; CC visibility toggle |
| `src/app/(dashboard)/purchase/page.tsx` | Purchase module | Supplier/price display, status: new/in_customs/on_hold/delivered/cancelled; CC visibility toggle |
| `src/app/(dashboard)/event/page.tsx` | Event module | Event date/attendees display, full status lifecycle; CC visibility toggle |
| `src/app/(dashboard)/travel/page.tsx` | Travel module | Destination/date display, full status lifecycle; CC visibility toggle |

### Admin Tools
| File | Purpose | Key Features |
|------|---------|--------------|
| `src/app/(dashboard)/tasks/page.tsx` | Team Tasks management | Administration Team role only, real assignee from API, comment attachments, activity tracking |
| `src/app/(dashboard)/admin/audit-trail/page.tsx` | Audit Trail | Reads localStorage, resolves USR-* IDs to names, category filter + search |
| `src/app/(dashboard)/admin/database/page.tsx` | Database Backup/Restore, Request Import + Scheduled Backups | Module-aware single/multiple request JSON import with no-overwrite validation; imports central registry; auto-discovers all owned keys; Scheduled Backups card with frequency/time/retention controls + Run Now + file list |
| `src/lib/dataStoreRegistry.ts` | Central localStorage registry | Single source of truth for every owned key. Adding a `StoreDefinition` here makes it appear in Database backup/restore/clear automatically |
| `src/lib/backupScheduleStore.ts` | Backup schedule config store | Reads/writes `data/backup-schedule.json`; `listBackupFiles()` and `pruneOldBackups()` |
| `src/lib/backupRunner.ts` | Backup execution logic | `runBackup()` — collects all data/*.json and writes timestamped JSON to `/app/backups/`; `shouldRunNow()` schedule evaluator |
| `src/lib/backupCron.ts` | Background backup scheduler | Started by `instrumentation.ts` on boot; `setInterval` every 5 min; calls `runBackup()` when due |
| `src/instrumentation.ts` | Next.js server startup hook | Starts `backupCron` in Node.js runtime only |
| `src/lib/settingsServer.ts` | Platform settings server store | Reads/writes `data/platform-settings.json`; used by feedback survey send route and admin settings API |
| `src/app/(dashboard)/admin/company-data/page.tsx` | Company Data lookups | Manages Suppliers, Cost Centers, Managers, Carriers, Departments, Sectors — searchable + collapsible lists, CSV/XLSX import + export |
| `src/components/ui/SearchableSelect.tsx` | Searchable dropdown | Self-contained combobox: filter input, click-outside close, used by all form dropdowns sourced from companyDataStore |
| `src/lib/companyDataStore.ts` | Company Data store | localStorage key `arp_company_data`; `getList()`, `saveList()`; Array.isArray empty-array safe |
| `src/app/(dashboard)/notifications/page.tsx` | Notification log | All/Unread filter, mark-all-read, click to navigate to request |
| `src/app/(dashboard)/notifications/settings/page.tsx` | Notification preferences | Per-user email/in-app toggle settings |
| `src/app/api/users/assignable/route.ts` | Assignable users API | Returns users whose role has `page:tasks` permission |
| `src/components/layout/ProductionDataWipe.tsx` | Production data wipe | Clears stale localStorage on first boot (key: `arp_prod_wipe_v1`) |

### Components & Utilities
| File | Purpose | Key Features |
|------|---------|--------------|
| `src/components/layout/Sidebar.tsx` | Navigation sidebar | Module nav, active state highlighting, collapsible groups |
| `src/components/layout/ThemeProvider.tsx` | Dark mode provider | next-themes wrapper; `attribute="class"`, `storageKey="arp_theme"` |
| `src/components/ui/InlineStatusSelect.tsx` | Inline status dropdown | Module-aware status list, optimistic update, chevron indicator |
| `src/components/ui/RequestActionsMenu.tsx` | Three-dot row action menu | View Details (expand), Edit (form link) |
| `src/components/ui/CcVisibilityToggle.tsx` | CC request discovery toggle | Checkbox with Mail icon, placed on all module list pages |
| `src/hooks/useExpandedRows.ts` | Row expansion state hook | `toggleRow()`, `isExpanded()` per request ID |
| `src/hooks/useCcVisibility.ts` | CC visibility toggle state | Persists to sessionStorage (`arp_show_cc_requests`), survives page reloads within session |
| `src/hooks/useCommentSearch.ts` | Comment text search hook | Debounced 300ms, fetches `/api/requests/comments/search?q=`, returns `Set<string>` of matching request IDs; used by all 12 module/list pages |
| `src/hooks/useNotifications.ts` | Notification hook | Subscribes to localStorage + polls `/api/notifications/inapp` every 30s + on focus; merges server notifications for cross-user real-time delivery |
| `src/hooks/useNotificationSound.ts` | Notification sound hook | Plays a two-tone Web Audio chime when `unreadCount` increases; skips on page load; no audio file required |
| `src/lib/serverNotificationStore.ts` | Server-side notification store | Reads/writes `data/notifications.json`; max 2000 entries; used by `/api/notifications/inapp` |
| `src/app/api/notifications/inapp/route.ts` | In-app notification API | `GET ?since=<iso>` incremental poll; `POST` mirror from client; `PATCH` mark read/all-read |
| `src/app/api/users/full-access/route.ts` | Full Access users API | Returns active Full Access users for in-app notification fan-out (excluded from email queue) |
| `src/app/api/requests/comments/search/route.ts` | Comment search API | `GET ?q=` — delegates to `commentsStore.searchByContent()`; returns `{ requestIds: string[] }` |
| `src/app/api/requests/[id]/attachments/route.ts` | Attachment list API | `GET` — returns all `attachmentStore` entries for a request; used by detail page to show disk-stored files independent of payload |
| `src/app/api/admin/recover-attachments/route.ts` | Attachment recovery API | `POST` — admin-only; scans `data/attachments/` and registers orphaned files into `attachmentStore` |
| `src/modules/hr/HRForm.tsx` | HR create form | Toggle-based type selection, checkbox items, Direct Manager Select from companyDataStore |
| `src/modules/shipping/ShippingForm.tsx` | Shipping form | All dropdowns (Supplier, Cost Center, Carrier, Manager) read from companyDataStore |
| `src/modules/travel/TravelForm.tsx` | Travel create form | Request type toggle (Visa / Hotel & Flight), conditional fields, attachment validation, auto-CC Ap@si-ware.com |
| `src/app/(dashboard)/system/notices/page.tsx` | System Notices & Feedback | Two-tab page: System Updates display + User Feedback submission with ratings |
| `src/lib/noticeStore.ts` | System Notices persistence | Server-side storage of system announcements to `data/notices.json` |
| `src/lib/userFeedbackStore.ts` | User Feedback persistence | Server-side storage of user comments to `data/user-feedback.json` |
| `src/modules/travel/travel.schema.ts` | Travel request schema | Two discriminated request types: VisaTravelRequestSchema + HotelFlightTravelRequestSchema; conditional field validation via superRefine |
| `src/modules/travel/TravelForm.tsx` | Travel create form | Request type toggle (Visa / Hotel & Flight), conditional form fields based on type, required attachment validation, SearchableSelect for manager/cost center |

## Phase 6h-Database: Announcements (Completed — 22 Jun 2026)
- [x] **Database page integration:**
  - [x] Server Announcements listed in backup checklist: `data/announcements.json` (sent history, drafts, templates, scheduled content)
  - [x] "Clear by Data Type" section includes clearable "Server Announcements" card with Mail icon (indigo color)
  - [x] Clear All Data removes announcements from both browser and server
  - [x] Backup/Restore automatically captures announcements in the JSON manifest

- [x] **Notification system integration:**
  - [x] Announcements read/unread tracked in `arp_announcements_read` localStorage key (per-user)
  - [x] `markNotificationAsRead()` format: `announcement-{userId}-{announcementId}`
  - [x] Unread announcement count displayed in bell icon notifications
  - [x] All/Individual announcements marked as read with update handler
  - [x] Notifications persist across sessions

- [x] **Data Store Registry:**
  - [x] `arp_announcements_read` registered with Bell icon (blue color)
  - [x] Appears in Database backup checklist automatically
  - [x] Included in backup/restore/clear operations
  - [x] Backed up when admin clicks "Download Backup" or "Run Backup Now"

## Phase 6h-Scheduler: Background Scheduled Announcements (Completed — 22 Jun 2026)
- [x] **Created `src/lib/announcementScheduler.ts`:**
  - [x] Background cron job checks every 1 minute for due scheduled announcements
  - [x] Compares `template.scheduledAt` against current time
  - [x] Sends emails to configured recipients when scheduled time <= now
  - [x] Records sent announcement in history with timestamp
  - [x] Marks template with `lastScheduledSentAt` to prevent duplicate sends
  - [x] Supports one-time, weekly (on day), and monthly (on date) frequencies
  - [x] Graceful error handling with console logging
  - [x] **In-memory dedup**: `sentThisSession` Set tracks sent announcements per session
  - [x] **File state check**: Verifies `store.sent` before sending to prevent re-sends on restart
  - [x] **Store-level prevention**: `saveSentAnnouncement()` checks before adding duplicates

- [x] **Deduplication at 3 layers:**
  - [x] **Scheduler layer** (`announcementScheduler.ts`): In-memory tracking + file state check
  - [x] **Feed layer** (`/api/announcements/feed`): Deduplicates by ID before returning to client
  - [x] **Store layer** (`announcementStore.ts`): `saveSentAnnouncement()` prevents store duplicates

- [x] **Notification Cleanup:**
  - [x] `deduplicateAnnouncementNotifications(userId)` in notificationStore
  - [x] Removes old duplicate notification entries, keeps latest only
  - [x] Returns count of removed duplicates
  - [x] "Clean X duplicates" button on Notifications page (shows if duplicates detected)
  - [x] One-click cleanup with success confirmation
  - [x] Real-time duplicate count detection

- [x] **Server Integration:**
  - [x] Auto-starts on boot via `instrumentation.ts` (Node.js runtime only)
  - [x] Runs independently of user actions or browser activity
  - [x] Handles missing data and edge cases without crashes
  - [x] Logs to console for visibility in server output

- [x] **UI Enhancements:**
  - [x] Scheduled tab shows green pulsing dot for upcoming announcements
  - [x] Displays "Was scheduled for" when past due (never sent)
  - [x] Shows "Last sent:" timestamp in emerald color when already sent
  - [x] Creator name + creation date visible for audit trail
  - [x] Next scheduled send time clearly labeled
  - [x] Full creator name visible (not abbreviated)

## Phase 6p: System Notices & User Feedback (Completed — 23 Jun 2026)
- [x] **System Notices tab** at `/system/notices`:
  - [x] Two sub-tabs: System Updates (read-only) + Your Feedback (submit + view history)
  - [x] System Updates shows 6 pre-populated notices (Features + Bug Fixes):
    - [x] Event Module is ready
    - [x] Announcements Page
    - [x] CC'd Requests Visibility
    - [x] Travel Module
    - [x] Bug: Duplicate Shipping IDs fixed
    - [x] Bug: Attachments disappear fixed
  - [x] Notice type badges (Feature=green, Bug Fix=blue, Update=gray)
  - [x] Expandable descriptions
  - [x] Posted dates

- [x] **User Feedback Collection:**
  - [x] Submit Feedback form with:
    - [x] Category dropdown (General, Bug Report, Feature Request, UI/UX)
    - [x] Star rating selector (1-5 stars)
    - [x] Title field (max 100 chars)
    - [x] Comment field (max 1000 chars)
    - [x] Real-time character counters
  - [x] Feedback History section showing:
    - [x] All user's submitted feedback
    - [x] Status badges (New, Reviewed, Resolved)
    - [x] Star ratings displayed
    - [x] Category color-coded
    - [x] Submitted dates

- [x] **Server-side Storage:**
  - [x] `src/lib/noticeStore.ts` — notices persistence to `data/notices.json`
  - [x] `src/lib/userFeedbackStore.ts` — feedback persistence to `data/user-feedback.json`

- [x] **API Routes:**
  - [x] `GET /api/notices` — public notice listing
  - [x] `POST/PUT/DELETE /api/admin/notices` — admin notice management (Full Access only)
  - [x] `GET /api/feedback/user-feedback` — fetch user's feedback
  - [x] `POST /api/feedback/user-feedback` — submit new feedback

- [x] **Database Admin Page Integration:**
  - [x] System Notices added to Clear & Backup sections
  - [x] User Feedback added to Clear & Backup sections
  - [x] Both included in Download Backup
  - [x] Both included in Restore Backup
  - [x] Both included in Auto-Backups
  - [x] Both clearable in "Clear All Data" and "Clear by Data Type"
  - [x] Updated `src/app/api/admin/server-data/route.ts` with both files

- [x] **Permissions & Access Control:**
  - [x] Added `page:system-notices` permission to `access.ts` RoutePermission type
  - [x] Added route mapping: `/system/notices` → `page:system-notices`
  - [x] Updated all 4 roles in `data/roles.json`:
    - [x] Full Access: all permissions (view + manage notices)
    - [x] Administration Team: can view + manage notices
    - [x] People Team: can view system notices
    - [x] Requester: can view system notices
  - [x] All users can submit feedback with ratings
  - [x] Full Access only can add/edit/delete system notices

- [x] **UI Features:**
  - [x] Full dark mode support
  - [x] Mobile responsive design
  - [x] Loading states (Loader2 spinner)
  - [x] Success messages (green notifications)
  - [x] Real-time validation
  - [x] Expandable notice descriptions
  - [x] Star rating visual feedback
  - [x] Tab navigation with counts

## Phase 6q: System Notices Integration & Role Permissions Audit (Completed — 23 Jun 2026)
- [x] **System Notices Page Fixes:**
  - [x] Fixed sidebar navigation link: `/notifications/notices` → `/system/notices`
  - [x] Registered `system-notices` page in `src/lib/pageRegistry.ts`
  - [x] Added route mapping in `access.ts`: `/system/notices` → `page:system-notices`
  - [x] Middleware now properly gates the page based on permissions

- [x] **Complete Role Permissions Audit & Update:**
  - [x] **access.ts: Added 9 missing operation permissions to RoutePermission type:**
    - [x] Page permissions: page:system-notices (and all 40 other pages)
    - [x] Operation permissions: create, read, read_own, update, delete, activity, view_details, manage_cc, manage_tasks
  - [x] **data/roles.json: Updated all 4 roles with complete permission sets:**
    - [x] **Full Access**: 35/35 pages, 16/16 operations (complete coverage)
    - [x] **Administration Team**: 34/35 pages, 15/16 operations (all non-restricted pages)
    - [x] **People Team**: 23/35 pages, 12/16 operations (collaboration scope: all modules, no admin)
    - [x] **Requester**: 23/35 pages, 5/16 operations (own requests only, read_own scoped)
  - [x] Clear permission hierarchy: Full Access > Admin Team > People Team > Requester
  - [x] All 41 pages from pageRegistry.ts covered by at least one role
  - [x] All operation permissions properly distributed across role levels
  - [x] Permission type union fully defined and enforced

## Phase 6r: Bug Fixes & UI Polish (Completed — 23 Jun 2026)
- [x] **Feedback Attachment Downloads Fixed:**
  - [x] Issue: Attachment links used base64 data URLs which fail in many email clients
  - [x] Solution: Changed to use API proxy route `/api/feedback/attachments/{feedbackId}--{attachmentId}`
  - [x] Applied to both "Your Feedback" and "All Users Feedback" tabs
  - [x] Users can now download attachments with proper file names and types
  - [x] Works across all browsers and email clients

- [x] **Travel Module "New Request" Button Fixed:**
  - [x] Issue: Clicking "New Travel Request" opened a new browser tab instead of navigating in-app
  - [x] Root cause: Used `window.open('/travel/new', '_blank')` instead of `router.push()`
  - [x] Solution: Added `useRouter` hook and changed to `router.push('/travel/new')`
  - [x] Now navigates in same tab like all other modules
  - [x] Consistent user experience across application

- [x] **Travel Form Submit Button Not Working Fixed:**
  - [x] Issue: Submit button was disabled/not responding when users tried to create travel requests
  - [x] Root cause: Zod schema required attachment objects but files were in separate React state
  - [x] Validation was failing before `onSubmit` could run, blocking form submission
  - [x] Solution: Made attachment fields optional in form schema (validated at submit time)
  - [x] Added `attachmentError` state for user-friendly error messages
  - [x] Added red error box showing what attachments are missing
  - [x] Form can't submit without required files, but users see WHY
  - [x] Clear validation messages: "Aman Sticker and Passport are required for Visa Application"
  - [x] Files: `src/modules/travel/TravelForm.tsx`, `src/modules/travel/travel.schema.ts`

- [x] **Approval Email Color Standardization:**
  - [x] Issue: Approval emails had inconsistent header colors across modules
  - [x] Previous state:
    - [x] Purchase: Blue gradient (#1e40af to #2563eb) ✅
    - [x] Shipping: Cyan gradient (#0369a1 to #06b6d4) ❌
    - [x] Travel: Teal gradient (#0d9488 to #14b8a6) ❌
  - [x] Solution: Standardized all approval emails to use Purchase blue gradient
  - [x] Updated Shipping approval email header: cyan → blue
  - [x] Updated Travel approval email header: teal → blue
  - [x] Updated all accent links and buttons to blue (#2563eb)
  - [x] Result: Consistent professional appearance across all approval workflows
  - [x] File: `src/lib/emailService.ts`

## Phase 6s: Feedback System Cleanup & Simplification (Completed — 23 Jun 2026)
- [x] **Removed Admin Team Survey from Database management:**
  - [x] Removed "Admin Team Survey" entry from SERVER_FILE_STORES in Database admin page
  - [x] Removed admin-survey.json from FILES array in `/api/admin/server-data`
  - [x] Removed admin-survey clear handler from handleClearServerStore function
  - [x] API and store files remain available (`src/app/api/feedback/admin-survey/route.ts`, `src/lib/adminSurveyStore.ts`) for future use
  - [x] Simplified Database page "Clear by Data Type" section — focused on critical data only

- [x] **Database page now shows 10 clearable data stores:**
  1. Server Requests (data/requests.json)
  2. Server Comments (data/comments.json)
  3. Requests Feedback (data/feedback.json) — employee satisfaction responses
  4. Server Announcements (data/announcements.json)
  5. Server Company Data (data/company-data.json)
  6. Platform Settings (data/platform-settings.json)
  7. Backup Schedule (data/backup-schedule.json)
  8. Email Configuration (data/email-config.json)
  9. System Notices (data/notices.json)
  10. System Notices Feedback (data/user-feedback.json) — user feedback on system updates

- [x] **Updated CLAUDE.md documentation:**
  - [x] Renamed "Server Feedback" to "Requests Feedback" — clarity that it's employee satisfaction on requests
  - [x] Confirmed "System Notices Feedback" is user feedback on system notices and updates
  - [x] Documented that Admin Team Survey was intentionally removed as not important to current platform needs

## Phase 6t: Travel Form UX Improvements (Completed — 25 Jun 2026)
- [x] **Currency restricted to USD and EUR only** — removed EGP, GBP, AED, SAR from `CURRENCIES` constant in `travel.schema.ts`. Default changed from EGP → USD.
- [x] **Currency picker moved to top of Trip Costs** — user selects currency before entering any amounts. All cost fields show a live inline badge (e.g. `USD`) on the right that updates instantly when currency changes.
- [x] **Currency auto-syncs to Advance Payment** — `paymentCurrency` always mirrors `currency`; no separate currency picker in the payment section.
- [x] **Advance Payment section renamed** from "Payment Method". Subtitle: "If needed — specify how you'd like to receive the advance".
- [x] **Advance amount is a free-input field** — no longer locked/synced to Estimated Total Costs. Users may enter any amount. Helper note below the field explains this.
- [x] **Split validation note removed** — "Amounts can be less than, equal to, or greater than the estimated total costs." hint removed from the Both split UI.
- [x] **Aman Sticker removed from Hotel & Flight Reservation** — upload zone and required validation now gated on `travelType === "visa_application"` only.
- [x] **Hotel and Flight pre-selected by default** — `tripServices` default changed from `[]` to `["Hotel", "Flight"]` so both detail panels open immediately on the Hotel & Flight form.
- [x] **Trip Costs and Advance Payment hidden on Visa Application** — both cards wrapped in `travelType === "hotel_flight_reservation"` conditional.
- [x] **Division and Description added to Visa Application Basic Information** — shown after Cost Center, visa-only. Division uses existing `SearchableSelect` from company data; Description reuses `purposeOfTrip` field (required, 500-char max).
- [x] **Division and Purpose of Trip in Trip Details now Hotel & Flight only** — wrapped in `travelType === "hotel_flight_reservation"` to avoid duplication.

## Phase 6u: Comment Search Across All Pages (Completed — 30 Jun 2026)
- [x] **Comment text included in every search box** — searching any module page or request list now matches against comment content, not just request ID/title/requester.
  - [x] `searchByContent(query)` method added to `CommentsStoreManager` (`src/lib/commentsStore.ts`) — scans all request threads for matching text.
  - [x] New API endpoint `GET /api/requests/comments/search?q=` — returns array of matching `requestId`s; never throws.
  - [x] New `useCommentSearch(query)` hook (`src/hooks/useCommentSearch.ts`) — debounced 300ms, returns `Set<string>` for O(1) lookup, silent fallback on error.
  - [x] All **12 module/list pages** updated: Shipping, Shipping Sending, Shipping Receiving, HR, Maintenance, Purchase, Event, Travel, General, My Requests, All Requests, Team Requests.
  - [x] `commentMatchIds` added to each page's `useMemo` deps array — results update as comment search resolves.
  - [x] Search placeholder text on all pages updated to include "or comments…".
  - [x] Maintenance and Event pages also gained `requesterName` search (were only searching ID + title before).

## Phase 6v: Attachment Category Labels & Missing Attachment Recovery (Completed — 30 Jun 2026)
- [x] **Attachment type labels on request detail page** (`src/app/(dashboard)/requests/[id]/page.tsx`):
  - [x] Blue badge displayed next to each attachment showing its document type.
  - [x] Shipping attachments: **Commercial Invoice**, **AWB**, **Other** (from `attachment.category` stored at upload time).
  - [x] Travel attachments: **Aman Sticker**, **Passport**, **Hotel Photo**, **Flight Photo / Booking**, **Travel Request Form**, **Visa Document** (from `attachment._fieldLabel` set in `extractRequestAttachments`).
  - [x] Comment attachments: gray "From comment by [name]" badge unchanged.
  - [x] Unknown/recovered files: no badge — clean fallback.
- [x] **Missing attachment recovery system** — files on disk not in `attachments.json` now auto-register:
  - [x] `scanOrphanedFiles()` added to `attachmentStore.ts` — walks `data/attachments/<year-month>/<requestId>/` tree.
  - [x] `AttachmentStore` constructor calls `scanOrphanedFiles()` on every server boot; recovers and persists any orphaned files automatically.
  - [x] New `GET /api/requests/[id]/attachments` endpoint — returns all `attachmentStore` entries for a request (independent of `payload.attachments`).
  - [x] Request detail page now fetches this endpoint and **merges** server-stored attachments with payload attachments — attachments appear even if `pushToServer()` missed saving them in the request payload.
  - [x] New `POST /api/admin/recover-attachments` endpoint — admin-only scan that registers all untracked disk files.
  - [x] **"Recover Missing Attachments" button** added to Admin → Database → System Controls — triggers immediate scan without container restart.
  - [x] All `filePath` values stored with forward-slash separators (`/`) for cross-platform consistency (Linux container reads paths written on any OS).

## Phase 6w: Notifications, Permissions & Travel CC (Completed — 01 Jul 2026)
- [x] **Travel auto-CC on In Progress:**
  - [x] When a Travel request status changes to `in_progress` (manually via `updateStatus()` or via manager approval link), `ap@si-ware.com` is automatically added to `adminCc`.
  - [x] Handled in both `engineService.ts` (client path) and `src/app/api/requests/[id]/approve/route.ts` (server path).
  - [x] Travel module only — no other modules affected.
- [x] **Notification sound:**
  - [x] `src/hooks/useNotificationSound.ts` — new hook plays a two-tone Web Audio API chime (880 Hz → 660 Hz) when `unreadCount` increases.
  - [x] Skips sound on page load (baseline recorded on first render, no sound for pre-existing notifications).
  - [x] Wired into `TopBar.tsx` — no audio file required, works in all browsers.
- [x] **Full Access users now receive in-app notifications:**
  - [x] Root cause: `/api/users/admin-team` deliberately excludes Full Access (not a working queue), so `fetchAdminUsers()` never returned them for in-app delivery.
  - [x] Fix: new `GET /api/users/full-access` endpoint + `fetchFullAccessUsers()` cache in `notificationStore.ts`.
  - [x] Both `createRequestUpdateNotifications` and `createNewRequestNotifications` now fan out to Administration Team + Full Access (deduped).
  - [x] Email queue unchanged — Full Access stays off the email list by design.
- [x] **CC'd portal users receive in-app notifications:**
  - [x] `fetchUserDirectory()` + `resolveCcUserIds()` helpers in `notificationStore.ts` — maps CC email list to portal user IDs via `/api/users/directory`.
  - [x] Both `createRequestUpdateNotifications` and `createNewRequestNotifications` now also notify CC'd portal users in-app.
  - [x] External emails (non-portal users) unaffected — email only.
- [x] **Real-time cross-user bell notifications (server-side polling):**
  - [x] `src/lib/serverNotificationStore.ts` — server-side `data/notifications.json` store (max 2000 entries).
  - [x] `POST /api/notifications/inapp` — `addNotification()` mirrors every in-app notification to the server so other users' browsers can receive it.
  - [x] `GET /api/notifications/inapp?since=<iso>` — incremental poll; returns only notifications newer than last poll timestamp.
  - [x] `useNotifications` hook polls server every 30s + on tab focus; merges new notifications into localStorage via `addNotification()` (deduped by id) → triggers subscriber → `unreadCount` rises → sound plays.
  - [x] `data/notifications.json` added to backup (`backupRunner.ts`) and server-data API (`/api/admin/server-data`).
- [x] **Permission fixes — Administration Team:**
  - [x] **Delete permanently** was incorrectly shown for Administration Team: `canPermanentDelete` was gated on `manage_users` (which Admin Team has). Now gated on `delete` permission only (wildcard `*` or explicit `delete`). Fixed across all 9 module/list pages + All Requests.
  - [x] **Audit Trail** sidebar entry was visible even when `page:admin-audit` was unchecked in the role: `canAccessPath` had a fallback granting access via `manage_users`. Removed the fallback — access now driven purely by `page:admin-audit` in `roles.json`.
- [x] **System Notices updated** (`data/notices.json`) with 4 new entries dated 01 Jul 2026: Real-Time Notifications, Full Access Notifications fix, CC'd User Notifications, Travel Auto-CC.

## Phase 6x: Search Enhancements — Payload Fields & Space Normalization (Completed — 20 Jul 2026)
- [x] **Search now includes module-specific payload fields:**
  - [x] **New utility functions** in `src/lib/utils.ts`:
    - [x] `normalizeSearchText(text)` — removes spaces and lowercases for comparison
    - [x] `getSearchablePayloadText(request)` — extracts searchable fields from request payload based on module type
  - [x] **Payload field coverage per module:**
    - [x] **Shipping**: Tracking Number, Supplier, Carrier
    - [x] **Purchase**: Supplier, Product URL, Item Name
    - [x] **HR**: Employee ID, Employee Name (payload already searched, now normalized)
    - [x] **Travel**: Destination (payload already searched, now normalized)
    - [x] **Event**: Location (internal floor number / external URL)
    - [x] **Maintenance**: Priority
    - [x] **General**: N/A (no payload-specific fields)
  - [x] **Space normalization applied:**
    - [x] Searching `30 95 05 1 595` now matches tracking number `3095051595`
    - [x] Spaces automatically removed from both query and field values during comparison
    - [x] Case-insensitive matching (existing behavior preserved)
- [x] **Updated search logic on all 12 list pages:**
  - [x] `/admin/all-requests` — All Requests (admin view)
  - [x] `/requests` — My Requests
  - [x] `/team-requests` — Team Requests
  - [x] `/shipping` — Shipping base
  - [x] `/shipping/sending` — Shipping Sending (submodule)
  - [x] `/shipping/receiving` — Shipping Receiving (submodule)
  - [x] `/hr` — HR module
  - [x] `/maintenance` — Maintenance module
  - [x] `/purchase` — Purchase module
  - [x] `/event` — Event module
  - [x] `/travel` — Travel module
  - [x] `/general` — General Request module
- [x] **Search continues to include:**
  - [x] Request ID
  - [x] Request Title
  - [x] Requester Name
  - [x] Comment content (via `useCommentSearch` hook)
  - [x] All of the above, **now with space normalization**

## Phase 6y: Module-Level Access Control — Granular Read Permissions (Completed — 20 Jul 2026)
- [x] **Flexible module-level permissions system:**
  - [x] **New fields in `StoredUser`**:
    - [x] `readModules?: string[]` — which modules a user can access
    - [x] `readAllModules?: string[]` — which modules they see ALL requests from (subset of readModules)
  - [x] **Example use case**: Finance user with:
    - [x] `readModules: ["travel", "maintenance"]` — can access Travel and Maintenance pages
    - [x] `readAllModules: ["travel"]` — sees all Travel requests
    - [x] For Maintenance: only sees their own requests (read_own scope applies)
- [x] **New access control functions** in `src/lib/access.ts`:
  - [x] `canAccessModule(user, module)` — check if user can view a module page
  - [x] `canReadAllInModule(user, module)` — check if user sees all vs own-only requests
  - [x] `getAccessibleModules(user)` — get list of allowed modules
  - [x] `scopeRequestsByModuleAccess(requests, user, session)` — filter requests by both module access + read scope
- [x] **Admin UI in Roles page** (`/admin/roles`):
  - [x] New "Module Access Control" section below Page Access
  - [x] **Accessible Modules** (blue box) — multi-select which modules users can access
  - [x] **View ALL Requests From** (green box) — multi-select which modules show all requests
  - [x] Smart UX: "View ALL" checkboxes disabled for unselected modules
  - [x] Helper text explains the difference (all vs own)
  - [x] **Auto-sync page permissions** — selecting a module automatically enables corresponding page access (e.g., "travel" → "page:travel", "page:travel-new")
  - [x] **Simplified UX** — users only interact with Accessible Modules; Page Access is managed automatically in background
- [x] **All Requests page integration**:
  - [x] Apply `scopeRequestsByModuleAccess()` on page load
  - [x] Users see only requests from modules they have access to
  - [x] Scope varies by module: all requests vs own requests
  - [x] Works seamlessly with existing status/search filters
- [x] **Demo user added** to `data/users.json`:
  - [x] Email: `finance.travel@si-ware.com`
  - [x] Role: Administration Team
  - [x] `readModules: ["travel", "maintenance"]`
  - [x] `readAllModules: ["travel"]` — shows all travel requests but only own maintenance
- [x] **Backward compatibility**:
  - [x] Users without `readModules` set default to full access (super admin behavior)
  - [x] No breaking changes to existing permissions system
  - [x] Works with existing `read_own` scope restriction
- [x] **Module filtering applied to all 12 list pages:**
  - [x] All list pages now filter requests by `scopeRequestsByModuleAccess()`
  - [x] Pages updated: Shipping (base, sending, receiving), HR, Maintenance, Purchase, Event, Travel, General, My Requests, Team Requests
  - [x] Module access + read scope combined: users see only allowed modules AND only own vs all requests
  - [x] Filter applied during `useEffect` load to ensure fresh data
- [x] **Sidebar navigation respects module restrictions:**
  - [x] `canSee()` function updated to check `canAccessModule()`
  - [x] Modules hidden from sidebar if user's `readModules` doesn't include them
  - [x] Smart submodule handling: hr-onboarding, shipping-receiving map to base modules
  - [x] Example: Finance user sees only Travel & Maintenance nav items
- [x] **Future improvements** (Deferred):
  - [ ] Add module filter pills to list pages showing only user's accessible modules
  - [ ] Enforce module access on API routes (`/api/requests`, etc.) server-side
  - [ ] Dashboard aggregates only from user's accessible modules

## Phase 6y Summary — Module-Level Access Control Complete ✅

**Status:** Fully implemented, tested, and UX simplified (20 Jul 2026)

**Latest Update:** Auto-sync page permissions based on module selection — eliminates redundant dual-selection requirement.

**Key Features Delivered:**
1. ✅ Granular module-level permissions (`readModules`, `readAllModules`)
2. ✅ Admin UI in Roles page with simplified single-selection workflow
3. ✅ **Auto-sync page permissions** — selecting a module automatically enables/disables related page access
4. ✅ Module filtering applied to all 12 list pages
5. ✅ Sidebar navigation respects module restrictions
6. ✅ Backward compatible with existing permission system
7. ✅ Works seamlessly with `read_own` scope restriction

**UX Improvement (20 Jul 2026):**
- Removed redundancy: users no longer need to select modules in BOTH Page Access AND Accessible Modules
- Auto-sync workflow: selecting "Travel" in Accessible Modules automatically checks "page:travel" and "page:travel-new"
- Cleaner admin experience: Page Access permissions are managed automatically in the background
- Single source of truth: Accessible Modules is the primary control point

**Real-World Use Case:**
Finance user with `readModules: ["travel", "maintenance"]` and `readAllModules: ["travel"]` can:
- View ALL travel requests (financial tracking)
- View only THEIR OWN maintenance requests
- See only Travel & Maintenance in sidebar
- Cannot access Shipping, Purchase, HR, Event, or General modules

**Build Status:** ✅ All 12 pages compile successfully  
**Test Coverage:** Demo user pre-configured and ready to test  
**Git Commits:** 5 commits (Phase 6x search + Phase 6y module access control)

---

## Phase 7 — Login Polish, HR Form Consistency, Shipping Import/Export Rebrand (07 Aug 2026)

**Status:** Fully implemented and verified against `tsc --noEmit` (no new errors vs. baseline)

**Login Page (`src/app/login/page.tsx`):**
- [x] "Continue with Google" button restyled to the standard white/bordered Google button pattern.
- [x] Email field relabeled "Email address" with placeholder `you@si-ware.com`.
- [x] "Sign in" button restyled to bold blue (`#337ab7` / hover `#2e6da4`).
- [x] "Admin Helpdesk Portal" title, "Sign in securely" card title, and the "Email address"/"Password" labels unified to the same navy (`#1b3a5c`); "Email address"/"Password" set to bold.

**HR Module (`src/modules/hr/hr.schema.ts`, `src/modules/hr/HRForm.tsx`):**
- [x] **Sector** and **Direct Manager** are now required (with validation + red asterisk + error state) in both Onboarding and Offboarding forms — previously only Department was consistently required across both.
- [x] Added **Cancelled** as a 4th status (alongside New / In Progress / Completed) for HR requests in `src/app/(dashboard)/hr/page.tsx`, using the shared red "Cancelled" palette from `src/lib/statusPalette.ts`.

**Shipping Rebrand — "Sending"/"Receiving" → "Export"/"Import" (display-only):**
- [x] Sidebar labels, list-page headers, "Add … Request" buttons, "New Request" page titles/back-links, direction badges (All Requests / My Requests), global search/command-palette labels (`src/lib/pageRegistry.ts`), and the shipping notification email's "Direction" field all now read Export/Import.
- [x] Routes (`/shipping/sending`, `/shipping/receiving`), the underlying `direction: "sending" | "receiving"` schema/database values, and internal function/variable names were deliberately left unchanged — only user-facing text changed, so no existing data or links were affected.

**Import Request Type — Supplier Will Ship vs. Si-Ware Will Ship (`src/modules/shipping/shipping.schema.ts`, `ShippingForm.tsx`):**
- [x] New "Import Request Type" selector on the Import (`/shipping/receiving/new`) form only, mirroring the Travel form's type-toggle pattern.
- [x] **Supplier Will Ship** (default): unchanged fields, but **AWB attachment is now mandatory** (previously optional).
- [x] **Si-Ware Will Ship**: **Carrier** and **Tracking Number** fields are hidden/not required; **AWB is removed**; a mandatory **Packing List** attachment is added instead.
- [x] Export (`/shipping/sending/new`) form is completely unaffected — Carrier/Tracking Number still required, AWB still optional.
- [x] `importType` persisted on the shipping payload (`supplier_ship` | `siware_ship`), restored correctly when editing.
- [x] New **Type** filter pill row added to the Import list page (`src/app/(dashboard)/shipping/receiving/page.tsx`), alongside the existing Carrier filter — requests created before this feature default to "Supplier Will Ship" for filtering purposes.

**Verified untouched:** Database/backup/restore admin page (`src/app/(dashboard)/admin/database/page.tsx`) — no references to Sending/Receiving existed there and it was not modified.

## Phase 7a: Comprehensive Search Fix — All List Pages (Completed — 17 Aug 2026)

**Status:** All 12 list pages now use unified comprehensive search with `normalizeSearchText()` + `getSearchablePayloadText()`

**Issue Fixed:**
- Shipping module list pages were not searching tracking numbers or other payload fields consistently with All Requests page
- Search queries with spaces (e.g., "873 57 521 5854") were not being normalized to match stored data

**Solution Applied:**

**Pages Already Had Correct Search (9 pages — no changes needed):**
- ✅ All Requests (`/admin/all-requests`)
- ✅ My Requests (`/requests`)
- ✅ Team Requests (`/team-requests`)
- ✅ HR (`/hr`)
- ✅ Maintenance (`/maintenance`)
- ✅ Purchase (`/purchase`)
- ✅ Event (`/event`)
- ✅ Travel (`/travel`)
- ✅ General Request (`/general`)

**Pages JUST FIXED (3 pages — Shipping submodules):**
- [x] **Shipping (Export)** — `/shipping/sending`
  - [x] Now uses `normalizeSearchText()` for space-removal normalization
  - [x] Now uses `getSearchablePayloadText()` to extract all payload fields
  - [x] Added title field to search checks
  - [x] Maintains original request map for comprehensive payload search
  
- [x] **Shipping (Import)** — `/shipping/receiving`
  - [x] Same comprehensive search implementation as Export
  - [x] Works with Import Type filter (Supplier Will Ship / Si-Ware Will Ship)
  
- [x] **Shipping (Base)** — `/shipping`
  - [x] Same comprehensive search implementation
  - [x] Works with direction filter

**Key Improvements:**
- ✅ **Space Normalization** — `normalizeSearchText()` removes all spaces: "873 57 521 5854" → "87357215854"
- ✅ **Module-Specific Payload Search** — `getSearchablePayloadText()` extracts per-module fields:
  - Shipping: Tracking Number, Supplier, Carrier
  - Purchase: Supplier, Product URL, Item Name
  - HR: Employee ID, Employee Name
  - Travel: Destination
  - Event: Location
  - Maintenance: Priority
- ✅ **Unified Approach** — All 12 pages now check: ID, Title, Requester Name, Payload Fields, Comments
- ✅ **Case Insensitive** — All searches via `toLowerCase()`

**Files Modified:**
- `src/app/(dashboard)/shipping/page.tsx`
- `src/app/(dashboard)/shipping/sending/page.tsx`
- `src/app/(dashboard)/shipping/receiving/page.tsx`

**Impact:** Tracking number search (with or without spaces) now works consistently across all Shipping pages, matching the behavior of All Requests page.

---
## Phase 7a — Company-Scoped Data for Si-Ware and BUCHI (01 Sep 2026)

**Status:** Implemented with Si-Ware backward compatibility preserved.

- [x] Renamed the existing admin navigation entry to **Company Data - Si-Ware** and kept its route at `/admin/company-data`.
- [x] Added **Company Data - BUCHI** at `/admin/company-data/buchi`, protected by the existing Company Data admin permission.
- [x] Added shared company resolution (`src/lib/company.ts`): `@buchi.com`, BUCHI subdomains, and `@buchigroup.com` resolve to BUCHI; all other users safely default to Si-Ware.
- [x] Split server persistence by company: existing Si-Ware data remains in `data/company-data.json`; BUCHI data is isolated in `data/company-data-buchi.json` and is created on first use.
- [x] Split browser caches (`arp_company_data` / `arp_company_data_buchi`) and made normal request forms automatically use the signed-in user's company data.
- [x] Made approval and Team Requests manager-email resolution use the original requester's company, preventing cross-company manager lookups when an admin handles a BUCHI request.
- [x] Added a color-coded **Company** column to Admin → Database → Deleted Requests, with fallback classification for legacy deleted records.
- [x] Company Data audit entries now include the company name.
- [x] Added BUCHI Company Data to scheduled/manual backup, restore, clear-by-data-type, cross-tab clearing, and production data-wipe handling.
- [x] Verified all modified integration files against TypeScript diagnostics with no new errors; the repository still contains unrelated baseline TypeScript errors outside this change.

---
### Development Loop (Repeat for each module)
1. **Sync Plan:** Update this `CLAUDE.md`.
2. **Define Schema:** Create/Update `Zod` schemas.
3. **Execute:** Write NestJS code & DB migrations.
4. **Verify:** Test against Audit Logs and JSONB validation.

## Phase 7b: Multi-Company User and Request Classification (Completed — 01 Sep 2026)

- [x] Users are classified by email domain: `@si-ware.com` → **Si-Ware Systems**, `@buchi.com` → **BUCHI**.
- [x] Local account creation accepts only the two supported company domains.
- [x] Admin Users displays a Company badge for every user, including legacy users classified at read time.
- [x] New requests store stable `companyId` and `companyName` snapshots; Shipping always stores Si-Ware Systems.
- [x] The requests API derives company from the authenticated requester and does not trust a client-editable form field.
- [x] Imported requests are classified consistently; Shipping defaults to Si-Ware Systems.
- [x] Legacy requests are classified at read time without a destructive migration.
- [x] Request Details displays Company Name across every module, including Shipping.
- [x] Shipping is always classified as **Si-Ware Systems**, regardless of the requester's account company.
- [x] Company badges are visible on General, Maintenance, Purchase, Event, Travel, HR, My Requests, Team Requests, and Admin All Requests list pages.
- [x] General and Admin All Requests include All Companies / Si-Ware Systems / BUCHI filters.
- [x] Shipping requests are always shown as **Si-Ware Systems** in All Requests and are included in the Si-Ware company filter.
- [x] Shipping rows also display the Si-Ware Systems badge in My Requests and Team Requests.
- [x] Existing Requester role renamed to **Requester - Si-Ware**; legacy Requester users auto-migrate by email domain.
- [x] Added **Requester - BUCHI** with Shipping page permissions and Shipping module access removed.
- [x] New local users automatically receive Requester - Si-Ware or Requester - BUCHI based on email domain; Google OAuth remains Si-Ware-only.
- [x] Persistent Ubuntu `roles.json` and `users.json` stores migrate idempotently when read after deployment.
- [x] Admin Users supports bulk local-account creation from CSV with a downloadable `name,email,password,department` template.
- [x] CSV imports validate every row before creation, reject duplicates, support up to 500 users, hash passwords, send welcome emails, and assign the company requester role from the email domain.

## Phase 7c: Company-Scoped Role Administration (Completed — 01 Sep 2026)

- [x] Split Admin navigation into **Roles - Si-Ware Systems** (`/admin/roles`) and **Roles - BUCHI** (`/admin/roles/buchi`).
- [x] Added persistent `companyId` ownership to roles while preserving globally unique role names and existing user assignments.
- [x] Existing roles migrate safely: BUCHI-named roles belong to BUCHI; all other legacy roles default to Si-Ware Systems.
- [x] Roles API supports company-filtered administration while its unfiltered endpoint remains backward compatible for the Admin Users role selector.
- [x] New roles inherit the company of the administration page where they are created.
- [x] Both role pages remain protected by the existing `page:admin-roles` permission.
- [x] Admin → Users now includes an **All Companies / Si-Ware Systems / BUCHI** filter beside search; both filters combine and update the displayed row count while summary cards retain platform-wide totals.
- [x] Added an idempotent built-in **Manager - BUCHI** role derived from the existing manager role, with Shipping permissions removed, BUCHI module scope applied, and Admin Users assignment support.
- [x] Added independent Page Access permissions for **Roles - BUCHI (Admin)** and **Company Data - BUCHI (Admin)** so access to BUCHI administration pages can be granted separately from Si-Ware pages.
- [x] Fixed the Docker PostgreSQL health check to pass `-d ${DB_NAME:-admin_request_platform}`, preventing repeated `database "admin" does not exist` errors without changing or recreating database volumes.
- [x] Enforced BUCHI request isolation: **View ALL Requests** now means all requests in the selected module for BUCHI only; Si-Ware records are excluded in both shared client scoping and `/api/requests`, while Full Access remains cross-company.

## Phase 7d: Company Filters and Local-Account Onboarding (Completed — 02 Sep 2026)

- [x] Added reusable **All Companies / Si-Ware Systems / BUCHI** filters to HR, General, Maintenance, Purchase, Event, and Travel list pages; Shipping remains intentionally excluded and always belongs to Si-Ware Systems.
- [x] Company filters scope visible rows, summary/status totals, and displayed result counts consistently.
- [x] Added a persistent per-user `mustChangePassword` flag for local credential accounts; existing users default safely to no forced change.
- [x] New manually created local users and admin password resets require a password change on the next login by default.
- [x] Users with a required password change are redirected to Account Settings until they successfully replace the temporary password; completing the change clears the requirement.
- [x] Admin → Users exposes **Require password change on next login** for each local user, allowing an administrator to enable or disable the requirement independently.
- [x] Welcome emails state clearly when the supplied credential is a temporary, first-login-only password; accounts without the requirement receive a normal confidentiality notice.
- [x] Expanded the downloadable CSV template to `name,email,password,department,company,role,require_password_change` with BUCHI and Si-Ware examples.
- [x] CSV import accepts common boolean representations for `require_password_change` (`TRUE/FALSE`, `Yes/No`, `1/0`, `X`, `Checked/Unchecked`); legacy templates without the column default to requiring a password change.
- [x] CSV imports require an explicit company and role, validate company against the email domain, validate that the role exists, and reject roles owned by a different company.
- [x] CSV imports support company-specific custom roles in addition to the built-in Requester and Manager roles.

## Phase 7e: Company Dashboard and Fair Team-Effort Analytics (Completed — 02 Sep 2026)

- [x] Added **All Companies / Si-Ware Systems / BUCHI** scope to Dashboard analytics, with BUCHI consistently displayed in green and Shipping retained as Si-Ware-only.
- [x] Company selection scopes current and prior KPIs, status and module charts, module workload, oldest open requests, recent activity, and satisfaction feedback.
- [x] Unified historical `delivered` and `completed` values as one **Completed** outcome in dashboard totals, rates, charts, workload calculations, and status labels.
- [x] Added an explanatory resolution insight that identifies the module with the largest period-over-period change (for example, `Shipping resolution 7.1d → 3.2d`).
- [x] Added a Team Effort section with contributors, assigned workload, active and overdue work, completed output, average resolution, unassigned active requests, and assignment coverage.
- [x] Replaced raw-completion ranking with a **module-balanced contribution** score: every represented module receives equal weight, preventing high-volume Shipping work from hiding strong performance in Travel, HR, Event, Maintenance, Purchase, or General.
- [x] Preserved raw completed totals and added each contributor's completed module mix for transparent context; the balanced score is not presented as a standalone employee-performance judgment.

## Phase 7f: Formal Operational and SLA Dashboard (Completed — 02 Sep 2026)

- [x] Added root-cause notes to **Active Requests** and **Overdue (7d+)**, identifying the module with the largest current-versus-prior count change; Average Resolution retains its module driver explanation.
- [x] Added an **All Time** date option and separated **All Requests** from **Created in Period**, eliminating ambiguity between database totals and date-filtered analytics.
- [x] Added formal service-delivery KPIs for **SLA Compliance** and **SLA Exceptions**.
- [x] Established initial module SLA defaults: Shipping 14 days; Purchase and Travel 7 days; HR, Event, and General 5 days; Maintenance varies by priority (Critical 1, High 2, Medium 5, Low 7 days).
- [x] Completion timestamps use the first `completed` or `delivered` status-history event when available, with `updatedAt` retained as a safe fallback for legacy completed records.
- [x] Extended Module Workload with SLA compliance and active SLA-exception columns, while preserving total, active, overdue, completed, and average-resolution context.
- [x] Added an operational data-quality notice for active requests without ownership and legacy records missing company-identifying data or status history.
- [x] Kept performance reporting professional and non-gamified: balanced contribution, raw output, module mix, workload, SLA, overdue exposure, and resolution time are presented together rather than as a simplistic employee leaderboard.
- [x] All new analytics respect the selected company; Shipping continues to be classified as Si-Ware Systems only.
- [x] SLA Compliance and SLA Exceptions KPI cards are interactive and open request-level drill-downs with request links, module, company, owner, target, actual elapsed time, and SLA outcome.
- [x] Added a visible **View SLA Policy** control for the Admin Team, documenting all module targets, Maintenance priority targets, timing rules, legacy fallbacks, exception criteria, and company scope.
- [x] Standardized the selected BUCHI filter color to green on Dashboard, module pages, General Requests, and Admin All Requests.

## Phase 7g: Company Portal Landing, Department Hubs & HR Team Workspace (Completed — 04 Sep 2026)

- [x] **Login always lands on `/landing` first:**
  - [x] `login/page.tsx` — `callbackUrl` is now hardcoded to `/landing` for both Google and credentials sign-in, ignoring any deep-linked destination (e.g. a session that expired while viewing a specific request no longer returns the user there — they land on the Company Portal selector and navigate from there).
- [x] **`/landing` (Company Portal selector) polish:**
  - [x] New `LandingTopBar` client component (`src/components/layout/LandingTopBar.tsx`) — theme toggle, user avatar + name/role dropdown (Profile/Settings/Log out), and a standalone logout icon, mirroring `TopBar.tsx` minus the notification bell and "Switch Department" button (not relevant on this page).
  - [x] Positioned `absolute right-4 top-4` inside a `relative` `<main>` so it sits in the top-right corner without pushing the logo/header content down.
  - [x] Fixed a leftover bug where `functions.map` referenced an undefined `adminPath` variable (dead code from an earlier redirect scheme) and a TS `external` property type error on the `functions` array (now typed via an explicit `SupportFunction` interface instead of `as const`).
  - [x] Administration Team tile now routes to `/departments/admin` (a new intro/hub page) instead of jumping straight into the dashboard.
  - [x] HR Team tile routes to `/departments/hr/services` (the HR Team Services hub) — not `/departments/hr`, which is now the HR analytics Dashboard.
- [x] **New `/departments/admin` — "Administration Team Services" hub:**
  - [x] Mirrors the HR/Finance department pattern: header card (icon, title, description) + a single "Service Modules" section listing every module the signed-in user has permission for (HR — Onboarding, HR — Offboarding, General Request, Shipping — Import, Shipping — Export, Maintenance, Purchase, Event, Travel), filtered server-side via `canAccessPath` + `canAccessModule`.
  - [x] Added "Administration Team Services" as a standalone top-level Admin sidebar entry (above the "Administration Team" group).
- [x] **Finance department restyled to match HR/Admin:**
  - [x] `/departments/finance` rewritten to the same header-card pattern (icon, title, description) with an empty-state notice ("No Finance services are available yet") instead of the old bare "coming soon" placeholder.
  - [x] `Shell`/`Sidebar` `portal` prop extended to `"admin" | "hr" | "finance"`; new `financeNavItems` (`Finance Portal` brand name, single "Finance Team Services" nav item).
- [x] **HR portal restructured into a full team workspace** (mirroring the Admin portal's Dashboard/All Requests/Team Tasks pattern):
  - [x] Sidebar: collapsible **HR Team** group — Dashboard, Team Tasks, All Requests (in that order) — plus two standalone top-level items: **HR Team Services** and **General Request** (both live outside the group, same as "General Request" sits outside "Administration Team" in the Admin sidebar).
  - [x] **`/departments/hr` is now a real analytics Dashboard** — reuses the main `DashboardPage` component (`src/app/(dashboard)/dashboard/page.tsx`) instead of a static tile page, scoped to HR's modules only.
    - [x] `DashboardPage` generalized with new optional props: `moduleScope` (restricts every KPI/chart/table to the given module ids), `title`, `detailBasePath` (request-detail link prefix), `moduleLinks` (per-module override for the Module Workload row link).
    - [x] `moduleCountDriver()` helper now accepts an optional `modules` list instead of always using the hardcoded 7-module `MODULES` constant; `moduleWorkload` and `resolutionDriver` iterate the scoped list too.
    - [x] Added `hr_general` to `MODULE_COLORS` and `MODULE_SLA_DAYS` so it renders correctly in charts/SLA calculations once included in a module scope.
    - [x] Titled **"HR Team - Dashboard"**; request-detail links point to `/departments/hr/requests/...` and the "General" module-workload row links to `/departments/hr/general`.
  - [x] **`/departments/hr/all-requests`** — new staff-facing aggregate view covering every id in `HR_MODULE_IDS`, reusing `GeneralRequestPage` in a new `aggregateModules` mode (see below). Full Access / HR Team / People Team see everything; anyone else falls back to their own requests only. No "New Request" button (`hideCreateButton`) since it's a review page. Titled **"HR Team - All Requests"**.
  - [x] **`/departments/hr/tasks`** — thin wrapper re-exporting the shared `TasksPage` component so Team Tasks stays inside the HR portal's Shell/sidebar instead of forcing the Admin sidebar (which the shared `/tasks` route always renders).
  - [x] **`/departments/hr/services`** — the restored "HR Team Services" hub (header card + "Service Modules" section), now listing only requester-facing HR services: currently just **General Request**. HR — Onboarding/Offboarding are deliberately excluded — those are requests *other* departments submit *to* the HR Team via the Admin Portal's Admin Team Services page, not something the HR Team requests for itself.
  - [x] New shared constant `src/modules/hr/hrModules.ts` → `HR_MODULE_IDS = ["hr", "hr_general"]` drives both the Dashboard scope and the All Requests aggregation from one place — add a future HR module's id here and it automatically appears in both.
- [x] **`GeneralRequestPage` (`src/app/(dashboard)/general/page.tsx`) generalized for aggregate/staff views:**
  - [x] New `aggregateModules?: string[]` prop — when set, filters by `moduleFilter.includes(r.module)` across multiple module ids instead of a single `moduleId`, with the same Full Access/HR Team/People Team-sees-all-else-own-only safety check previously hardcoded to the `hr_general` special case.
  - [x] New `hideCreateButton?: boolean` prop — hides the "New Request" button for review-only aggregate pages.
  - [x] Status-change notifications now pass `request.module` (the actual module of the affected record) instead of a hardcoded module id, since one page instance can now span multiple modules.
- [x] **Page-title convention — support function name prefixed to every module page:**
  - [x] Admin portal: "Administration Team - General Requests", "- Maintenance", "- Purchase", "- Event", "- Travel", "- Shipping", "- Shipping Export", "- Shipping Import", "- HR Requests", "- All Requests" (the last one was already in place).
  - [x] HR portal: "HR Team - Dashboard", "HR Team - General Requests", "HR Team - All Requests".
  - [x] Finance has no module pages yet — convention will apply automatically once a real Finance service is built.
- [x] **`data/roles.json` seed** — added `page:tasks` to the "People Team" role so that role can open Team Tasks once assigned. Note: the locally running `company-portal` container reads its live role/permission data from a host bind mount (`~/admin-helpdesk-data`, a fresh/simplified role set — Full Access / admin / manager / viewer) rather than this repo's seed file, so this change is a documentation/seed-consistency fix and doesn't affect local testing under the "Local Full Access" test account.

## Phase 7h: Function Confidentiality Model, Finance Function, HR Letter Request & Global Admin Panel (Completed — 05 Sep 2026)

- [x] **`src/lib/functionRegistry.ts` — single source of truth for cross-function data confidentiality:**
  - [x] `MODULE_REGISTRY: Record<string, { owner: FunctionId; sharedWith?: FunctionId[] }>` — every module id is registered with the one function that owns/executes it, plus an optional list of other functions that legitimately also need visibility (e.g. `hr` is `{ owner: "admin", sharedWith: ["hr"] }` — HR Team is the requester informing Administration Team about a new hire/leaver, and Administration Team executes the operational items, so both need it; `hr_general`, `hr_letter`, and `finance_reimbursement` are exclusively owned by HR/Finance with no sharing).
  - [x] **Fail-closed by design**: `isModuleVisibleToFunction()` returns `false` for any unregistered module id — a newly-added module is invisible to every function until someone explicitly registers its owner, so nobody can forget to exclude it from other functions' views (the old pattern was an exclusion blocklist that had to be remembered on every new module).
  - [x] `modulesVisibleToFunction(fn)` — the full allowlist for a function; passed as `moduleScope`/`aggregateModules` into that function's Dashboard, All Requests, and Feedback & Reports pages.
  - [x] `functionForModule(moduleId)` — which function's email account should send notifications for a module (used by the multi-account email routing below).
  - [x] `FUNCTION_TEAM_ROLE`, `ownerTeamRoleForModule()`, `teamRolesForModule()`, `roleToFunctionId()` — map a function id to its real role name ("Administration Team" / "People Team" / "Finance Team") for notification/CC audience resolution.
  - [x] `isRequestVisibleToViewer()` — per-request visibility check (Full Access sees everything; otherwise a viewer sees admin-visible modules, their own team's modules, or any request they're the requester/CC on) — enforced server-side in `GET /api/requests`.
- [x] **Cross-function leak audit — found and fixed real leaks beyond what the UI already hid:**
  - [x] **`GET /api/requests` was returning the full unfiltered dataset over the network** regardless of role — the UI only *hid* what it shouldn't show, but the raw data was inspectable via the network tab. Now filtered server-side via `isRequestVisibleToViewer()` before the response leaves the API.
  - [x] **Notifications** (`src/lib/notificationStore.ts`) fanned out to Administration Team (in-app + email) for *every* new/updated request company-wide, including HR/Finance-exclusive modules. Recipients are now resolved per-module via `teamRolesForModule()`/`fetchUsersForModule()`.
  - [x] **`src/lib/approvalNotify.ts`** (`notifyDecision`) and **`send-approval-email/route.ts`**'s CC-audience logic both hardcoded "Administration Team" — generalized to `teamRolesForModule()` so Reimbursement CCs Finance Team, not Admin Team.
  - [x] **Audit Trail** (`/admin/audit-trail`) — Administration Team (not just Full Access) could see every module's request/status/comment history. Now filtered per-viewer via `isModuleVisibleToFunction`, bypassed only for Full Access.
  - [x] **Sidebar "All Requests" badge count** — summed every module's new-request count into the badge regardless of portal, leaking the existence of another function's exclusive requests via a number. Now scoped via `modulesVisibleToFunction(portal)`.
  - [x] **`/admin/database`** (backup/restore/import) — confirmed intentional, not a leak: gated on `manage_users`/`page:admin-database`, and Full Access / Administration Team are the platform's designated backup/ops team by design.
  - [x] **"My Requests"** (`/requests`, Admin-portal-only) — now scoped to `modulesVisibleToFunction("admin")` so a user's own Finance/HR-exclusive submissions don't surface there.
  - [x] **"Team Requests"** deliberately left unscoped — it shows requests where you're the Direct Manager, which is an org-chart relationship, not a department boundary; a manager in Admin approving a report's Finance Reimbursement request is correct behavior, not a leak.
- [x] **HR Letter Request — second HR module, proving out the confidentiality model + reusable patterns:**
  - [x] `/departments/hr/letter` (+ `/new`) — same shape as General Request (Title + Description + Attachments), reusing the now-generalized `GeneralRequestPage`/`NewGeneralRequestPage` components via `moduleId`/`requestLabel`/`formSubtitle`/`createButtonLabel` props (no new list/form component needed for a "simple" module).
  - [x] `GeneralRequestPage` gained `hasApprovalStep?: boolean` — splices "Awaiting Approval" into the status set/stat cards/filter pills for modules with a manager-approval gate, reused by Reimbursement's aggregate view.
  - [x] Added to `MODULE_REGISTRY` as HR-exclusive; added to HR's Dashboard/All Requests/Services hub and the HR sidebar as a standalone item next to General Request.
- [x] **HR Team — Feedback & Reports:**
  - [x] `FeedbackReportsPage` (`src/app/(dashboard)/feedback-reports/page.tsx`) generalized with a `moduleScope` prop — without it (Admin's own page), defaults to `modulesVisibleToFunction("admin")` instead of showing every module's feedback unfiltered.
  - [x] `/departments/hr/feedback` — "HR Team - Feedback & Reports", scoped to `modulesVisibleToFunction("hr")`, added to the HR sidebar's "HR Team" group between Dashboard and Team Tasks.
  - [x] Module badge labels fixed to render "HR General" / "HR Letter" via a proper label map instead of naive capitalization (was literally rendering "Hr_general").
- [x] **`AssigneeSelect` dropdown-clipping fix** — the picker was `position: absolute` inside the table cell, so a horizontally-scrolling table clipped it (search box and member list got cut off, looking like "no users available" even though the API returned them correctly). Rewritten to `position: fixed` at coordinates computed from `getBoundingClientRect()` on open — same technique as the Sidebar's collapsed-flyout — so it escapes any ancestor's overflow clipping and flips upward when there isn't room below.
- [x] **Finance Function — first real module, full portal built out to match HR's structure:**
  - [x] **Reimbursement Request** — `src/modules/finance/reimbursement.schema.ts` + `ReimbursementForm.tsx`: Amount, Currency (USD/EUR/EGP), Expense Category, Date of Expense, Description/Justification, required Receipt upload (client-side validated at submit — files aren't part of the Zod schema since they don't exist as `Attachment` objects until after the request is created), optional additional attachments, Direct Manager (SearchableSelect from Company Data), notes, CC.
  - [x] **Manager approval workflow** — moving an eligible reimbursement to Awaiting Approval sends the Direct Manager a Finance email with signed Approve and Reject links. AP, the requester and eligible saved request CCs receive an informational copy.
  - [x] **Dedicated list page** (`/departments/finance/reimbursement`) — NOT the generic `GeneralRequestPage`; a full page mirroring Purchase's own list (own STATUSES including `awaiting_approval`, 5 stat cards, Category + Amount as real columns, row expansion) since Reimbursement has structured fields worth their own columns, matching how Purchase/Maintenance/Event/Travel/Shipping each have dedicated list pages while `GeneralRequestPage` stays reserved for genuinely simple modules.
  - [x] **Full Finance portal scaffolding**, mirroring HR: `/departments/finance` is now the real Dashboard (was a static placeholder), `/departments/finance/services` (hub, moved the old placeholder content here), `/departments/finance/all-requests` (staff aggregate), `/departments/finance/tasks` (Team Tasks inside the Finance shell), `/departments/finance/requests/[id]` (re-exports the shared detail page). Sidebar: "Finance Team Services" (standalone) + "Finance Team" group (Dashboard, Team Tasks, All Requests) + standalone "Reimbursement Request".
  - [x] New **Finance Team** role added to `data/roles.json`; new `/api/users/finance-team` endpoint (mirrors `/api/users/hr-team` from the previous phase) supplies the assignee pool for Reimbursement requests.
  - [x] `/landing`'s Finance tile now points to `/departments/finance/services` and shows "Available" instead of "Coming next week".
- [x] **Global/Platform Admin Panel — decoupled platform superadmin tools from the Administration Team's business sidebar:**
  - [x] Moved `/admin/{users,roles,roles/buchi,settings,notifications,company-data,company-data/buchi,audit-trail,database}` from `src/app/(dashboard)/admin/*` into a new `src/app/(platform-admin)/admin/*` route group with its own `layout.tsx` (same `canAccessPath` permission gate, same URLs — route groups don't affect the URL) and its own flat Sidebar (`platformAdminNavItems`, no business-function nav). `/admin/all-requests` and `/admin/announcements` stayed in `(dashboard)` — those are Administration Team's own business actions, not platform tools.
  - [x] Administration Team's sidebar lost its "Admin" children group entirely — now purely Dashboard/Feedback & Reports/Team Tasks/All Requests/Send Announcements + business modules, matching HR's and Finance's sidebars.
  - [x] **Two entry points**, both gated by `hasPlatformAdminAccess()`/`getFirstAllowedPlatformAdminPath()` (new helpers in `src/lib/access.ts`, checking `manage_users`/`settings`/`page:admin-roles`/`page:admin-audit`/`page:admin-database`): a Shield icon in the `TopBar` (visible from any portal — Admin, HR, or Finance) and a 5th "Platform Administration" tile on `/landing`, shown only to users who actually have access (unlike the four department tiles, which are open to everyone).
- [x] **Per-function outgoing email accounts** — replaces the single global SMTP account with three independent ones:
  - [x] `src/lib/emailConfig.ts` — `data/email-config.json` now stores `{ accounts: { admin, hr, finance } }`; reads fall back to the old flat single-account shape (treated as "admin") for any function not yet configured, so existing deployments keep sending mail without re-entering credentials until each function's account is set up.
  - [x] `emailService.ts` — `createTransporter()`/`resolveFromAddress()` take an `EmailFunctionId` (default `"admin"`); the SMTP connection pool is now a `Map` keyed by function instead of one singleton. Every module-agnostic send function (`sendRequestUpdateEmail`, `sendFeedbackSurveyEmail`) derives the function from `functionForModule(params.module)`; module-specific ones (`sendReimbursementApprovalEmail`) hardcode `"finance"`; company-wide ones (`sendAnnouncementEmail`, `sendWelcomeEmail`) stay on `"admin"`.
  - [x] `/admin/notifications` (now under the Platform Admin Panel) — three account tabs (Administration Team / HR Team / Finance Team), each with the full method selector (Gmail App Password, OAuth2, SMTP Relay, SES) and independent Save/Test, backed by `GET/POST /api/notifications/config?functionId=`.
  - [x] Fixed a pre-existing bug found while touching this code: `sendFeedbackStatusChangeEmail` called a nonexistent `getTransporter()` (typo for `createTransporter()`), which crashed that email every time it fired.

## Phase 7i: Travel → HR Letter Cross-Function Auto-Creation (Completed — 09 Sep 2026)

- [x] **Travel form — optional HR Letter request:**
  - [x] `TravelForm.tsx` — new "Additional Requirements" card with a checkbox: "I need an HR Letter for this business trip". When checked, a required **Invitation Letter** upload zone appears inline (client-side validated at submit, same pattern as the existing Aman Sticker/Passport checks) — HR needs the host organization's invitation to prepare the letter.
  - [x] `travel.schema.ts` — added `needsHrLetter: boolean` (default `false`), `invitationLetter` (optional attachment), and `linkedHrLetterRequestId` (set once the HR Letter is auto-created) to both Visa and Hotel & Flight payload/form schemas.
- [x] **`src/lib/hrLetterAutoCreate.ts` — shared, idempotent auto-creation logic:**
  - [x] `autoCreateHrLetterFromTravel(request)` — no-ops unless `module === "travel"`, `payload.needsHrLetter` is true, and the Travel request doesn't already have a `linkedHrLetterRequestId` (so it can safely be called from multiple triggers without double-creating).
  - [x] Creates a new `hr_travel_letter` request pre-filled with Travel metadata (purpose, destination, dates, cost center, direct manager name) plus the Passport and Invitation Letter attachments **copied by reference** (same stored `url`, not re-uploaded) from the Travel payload; links both requests bidirectionally; fires the HR Team notification.
  - [x] **Wired into two triggers** so both the real production path and manual/local testing work identically: the manager email-approval route (`src/app/api/requests/[id]/approve/route.ts`, when a Travel request is approved → `in_progress`) and a new `POST /api/requests/[id]/create-hr-letter` route called from `updateStatus()` in `engineService.ts` whenever a Travel request is manually flipped to `in_progress` from the status dropdown.
  - [x] Fixed a field-name mismatch from the original draft — the extraction previously read `payload.travelDates.from/to` and `payload.directManager`, which don't exist on the real Travel schema (`dateFrom`/`dateTo` and `authorizedManager`); the HR Letter's Travel Reference card would otherwise have shown blank dates and no manager.
- [x] **`src/modules/hr/hrTravelLetter.schema.ts`** — `HrTravelLetter` payload shape: read-only Travel reference fields (`linkedTravelRequestId`, `travelRequestCreatedAt/UpdatedAt`, `travelPurpose`, `destination`, `travelDateFrom/To`, `costCenter`, `directManagerName`) + required `passportAttachment`/`invitationLetterAttachment` + optional `visaDocumentAttachment[]`. Registered in `MODULE_REGISTRY` as `{ owner: "hr" }` (HR-exclusive, same confidentiality model as `hr_general`/`hr_letter`).
- [x] **`src/app/departments/hr/requests/[id]/page.tsx`** — specialized HR Travel Letter detail view (routes every other HR module through the existing shared `/requests/[id]` detail page):
  - [x] Lives under the non-route-grouped `departments/hr/` tree (not `(dashboard)`) so it inherits `departments/hr/layout.tsx`'s `<Shell portal="hr">` — an earlier draft placed it under `(dashboard)`, which defaults to the Admin Portal shell, so HR staff saw the Administration Team sidebar while viewing an HR-exclusive request.
  - [x] Read-only blue "Travel Request Reference" card (linked Travel request id, requester, created/modified dates, purpose, destination, dates, cost center, direct manager) and a "Required Documents" card (Passport + Invitation Letter required, Visa Document optional; red/green status per document) with a "Mark as Completed" action gated on both required documents being present.
  - [x] No in-app letter drafting — the "HR Letter Preparation" editable section (letter content / prepared-by / approved-by / special notes) from the original draft was removed; the physical letter is handled outside the app.
  - [x] **Attachment preview/download bug fixed**: Passport/Invitation Letter files are uploaded and registered on disk under the *original Travel request's ID* (they're referenced by pointer into the HR Letter's payload, not re-uploaded), so building links from the HR Letter's own id 404'd. Links now use each attachment's own stored `url` directly. The shared attachment-proxy route (`/api/requests/[id]/attachments/[index]/route.ts`) also had its `collectPayloadAttachments()` extended to recognize `passportAttachment`/`invitationLetterAttachment`/`visaDocumentAttachment` (HR Travel Letter) and `invitationLetter` (Travel), so its data-URL/legacy fallback path resolves them too.
  - [x] **Completion notifies the Travel side**: marking the HR Letter "Completed" posts a comment — "HR Letter is ready. Please contact the HR Team to collect your business trip letter." — directly on the *original Travel request's* thread (via `commentsAPI.create`), and fires `createRequestUpdateNotifications` to Administration Team + the requester + the Direct Manager (email resolved from the stored `directManagerName` via Company Data, added as CC), matching where Admin/the requester are already watching for updates rather than a page they'd have no reason to visit.
- [x] `pageRegistry.ts` — added `hr-letter` (`/hr/letter`) and `hr-travel-letter` (`/departments/hr/requests/[id]`) entries.

## Phase 7j: Sidebar Portal Switcher (Completed — 10 Sep 2026)

- [x] **"Switch Department" moved from `TopBar` into a fixed `Sidebar` footer item, renamed "Switch Portal":**
  - [x] Removed from `TopBar.tsx` — was competing for space next to the logo/notification bell; also removed the now-unused `Building2` icon import.
  - [x] Added to `Sidebar.tsx` as a fixed row above the collapse-toggle button, so its position never moves regardless of nav-list scroll or which portal (Admin/HR/Finance/Platform Admin) is active. Icon-only with a tooltip when the sidebar is collapsed.
  - [x] Renamed **"Switch Department" → "Switch Portal"** — the app calls these "support functions"/"portals" everywhere else (Admin Portal, HR Portal, Finance Portal brand names; `/landing`'s own heading is "Select a support function"), so "Department" was the odd one out.
- [x] **Clicking it now opens a dropdown instead of navigating straight to `/landing`** — lets the user jump directly to another portal without going through the full picker page first:
  - [x] `PORTAL_SWITCHER_ITEMS` constant lists Administration Team (`/departments/admin`), HR Team (`/departments/hr/services`), Finance Team (`/departments/finance/services`) — mirrors `src/app/landing/page.tsx`'s `baseFunctions` list.
  - [x] **Platform Administration** entry only appears if `getFirstAllowedPlatformAdminPath(permissions, role)` (from `src/lib/access.ts`, same helper the TopBar Shield icon already used) resolves to a path — not shown to users without platform-admin permissions, matching `/landing`'s own gating.
  - [x] **IT Team** entry is always visible; it opens `NEXT_PUBLIC_IT_SERVICE_DESK_URL` in a new tab when configured, otherwise it returns to the Company Portal's IT card.
  - [x] Current portal's entry is highlighted (`bg-accent`) in the list.
  - [x] "View all support functions" item at the bottom still routes to `/landing` for the full picker with descriptions, for anyone who wants the fuller view.
  - [x] Built with the existing Radix-based `DropdownMenu` components (`src/components/ui/dropdown-menu.tsx`) — same ones used for the TopBar user-avatar menu. Its content renders through a Radix Portal, so it isn't clipped by the sidebar's fixed positioning/overflow (the same clipping problem `AssigneeSelect` had to work around in Phase 7h with `position: fixed` doesn't apply here, since Radix already portals the content to `document.body`).

## Phase 7k: Formal Intranet Portal (Completed — 10 Sep 2026)

- [x] **New 5th peer portal — Intranet** — same pattern as Admin/HR/Finance/Platform Admin (own `Shell portal="intranet"`, own flat `Sidebar` nav array, own tile on `/landing`):
  - [x] `src/app/departments/intranet/layout.tsx` mirrors `departments/hr/layout.tsx`. `Shell`/`Sidebar` `portal` prop union widened to include `"intranet"` in `Shell.tsx` and `Sidebar.tsx`.
  - [x] `PORTAL_SWITCHER_ITEMS` gains an "Intranet" entry (`Globe` icon); `/landing`'s `baseFunctions` gains an "Intranet" tile (`bg-emerald-600` accent, ungated — open to everyone, same as the other department tiles).
  - [x] Sidebar nav: Intranet Home, Company News, Send Announcements, Quick Links, Employee Directory, Document Library — flat, no nested "Team" group since Intranet has no request workflow.
- [x] **Ownership model for shared content** — `src/lib/functionRegistry.ts`:
  - [x] `IntranetOwner = "company" | FunctionId` ("company" = Administration Team's Intranet-wide bucket; "admin"/"hr"/"finance" = that function's own bucket).
  - [x] `canManageIntranetContent(owner, role, intranetOwners?)` — the single authorization rule reused everywhere content ownership matters (see Phase 7m for the `intranetOwners` override param). Baseline: Full Access always passes; "company" → Administration Team; "admin"/"hr"/"finance" → that function's team role via `roleToFunctionId()`.
  - [x] This is an **attribution/ownership** rule, not a confidentiality boundary — every owner's content is readable by any signed-in user; only create/edit/delete is gated per owner.
- [x] **Quick Links** (`src/lib/quickLinksStore.ts` → `data/quick-links.json`) and **Document Library** (`src/lib/intranetDocumentsStore.ts` → `data/intranet-documents.json`, files on disk via the existing generic `uploadFile()`/`downloadFile()` from `fileStorage.ts`):
  - [x] Both list pages (`/departments/intranet/quick-links`, `/departments/intranet/documents`) group items by owner (Company-wide / Administration Team / HR Team / Finance Team) with a per-section "+ Add" gated by `canManageIntranetContent`.
  - [x] New API routes `POST/PATCH/DELETE /api/quick-links[/:id]` and `/api/intranet-documents[/:id]` (+ a dedicated `/api/intranet-documents/:id/download` proxy) — every mutation re-derives and re-checks the real owner server-side; GET is open to any signed-in user.
- [x] **Employee Directory** (`/departments/intranet/directory`) — thin search UI over the existing `/api/users/directory` endpoint; no new backend.
- [x] **Permissions**: `page:intranet-home` / `-news` / `-quick-links` / `-directory` / `-documents` added to `pageRegistry.ts` + `access.ts`, granted to every role (read is company-wide by design; real content-mutation gating is `canManageIntranetContent`, not page permissions).
- [x] **Backup coverage**: `quick-links.json` and `intranet-documents.json` added to the `FILES` array in `/api/admin/server-data/route.ts`.

## Phase 7l: Multi-Department Announcements & Standalone Per-Portal News Feeds (Completed — 10 Sep 2026)

- [x] **Announcements are no longer Administration-Team-exclusive** — HR Team and Finance Team can now compose/send their own, and the Intranet has its own compose entry point too:
  - [x] `src/lib/announcementStore.ts` — `AnnouncementMessage`/`AnnouncementTemplate` gain an `owner?: IntranetOwner` field (normalized to `"company"` for every pre-existing record — non-breaking).
  - [x] Compose/manage UI extracted from the old `admin/announcements/page.tsx` into a shared `src/components/announcements/AnnouncementComposer.tsx` (`fixedOwner?: IntranetOwner` prop). Mounted at four thin wrapper pages: `/admin/announcements` (`fixedOwner="admin"`), `/departments/hr/announcements` (`"hr"`), `/departments/finance/announcements` (`"finance"`), `/departments/intranet/announcements` (no fixed owner — shows a "Post as" selector populated from whichever owners `canManageIntranetContent` allows the signed-in user).
  - [x] `src/app/api/announcements/route.ts` rewritten: GET/POST/DELETE all resolve an `effectiveOwner` — trusted from the client only for Full Access (or anyone the role's `intranetOwners` override covers), otherwise forced server-side from `roleToFunctionId(role)` — so a Finance user can never tamper with the request to post as HR. DELETE looks up the record's real stored owner before authorizing.
  - [x] `sendAnnouncementEmail()` (`src/lib/emailService.ts`) gained a `functionId?: EmailFunctionId` param, forwarded to `createTransporter()`/`resolveFromAddress()` — HR and Finance messages require a dedicated sending account.
  - [x] Sidebar: "Send Announcements" added inside the HR Team / Finance Team groups, and as a standalone Intranet item; hidden per-role via `canManageIntranetContent` (these `/departments/*` routes aren't permission-gated by path, matching the existing convention — visibility is a client-side courtesy, real enforcement is server-side).
- [x] **Each portal's read feed is fully standalone — no aggregation between teams**:
  - [x] Read-only feed extracted into `src/components/announcements/AnnouncementsFeed.tsx` (`scope?: IntranetOwner` prop). `GET /api/announcements/feed?scope=<owner>` filters strictly to `announcement.owner === scope` (omitting `scope` returns everything — used only by the global notification-bell hook, which intentionally needs company-wide awareness).
  - [x] `/announcements` (Admin Portal) → `scope="admin"`. New `/departments/hr/news` → `scope="hr"`. New `/departments/finance/news` → `scope="finance"`. `/departments/intranet/news` (+ the Intranet Home page's Company News teaser) → `scope="company"` — the Intranet's own bucket only, not a combined view of every team's announcements.
  - [x] Feed header subtitle is scope-aware (`subtitleForScope()`), e.g. "Official communications from the HR Team" vs "...from the Intranet".

## Phase 7m: Intranet Content Control — Per-Role Override (Completed — 10 Sep 2026)

- [x] **Replaced the hardcoded "Full Access or People Team gets everything" rule with a real, editable per-role setting**, added to Admin → Roles as a new **"Intranet Content Control"** section (mirrors the existing "Module Access Control" section's UX):
  - [x] `StoredRole` (`src/lib/rolesStore.ts`) gains `intranetOwners?: IntranetOwner[]` — extra owner buckets (beyond the role's baseline) it can manage across Quick Links, Document Library, and Announcements.
  - [x] `canManageIntranetContent(owner, role, intranetOwners?)` checks the override list before falling back to the baseline per-function rule; Full Access still always passes.
  - [x] `src/auth.ts` session callback copies `role.intranetOwners` onto `session.user.intranetOwners`, same pattern as the existing `readModules`/`readAllModules`.
  - [x] `POST /api/roles` and `PATCH /api/roles/:id` accept/persist `intranetOwners` (zod-validated against the four owner values). Admin → Roles dialog has four checkboxes (Company-wide / Administration Team / HR Team / Finance Team) backed by `formData.intranetOwners`.
  - [x] All 12 call sites of `canManageIntranetContent` (3 client pages, Sidebar, AnnouncementComposer, and 8 API route handlers) updated to pass the signed-in user's `intranetOwners` through.
- [x] **Added a real "People Team" role** — it existed only as a *name* the code already special-cased, but neither the repo seed nor the live deployment's `data/roles.json` actually had a role by that name (the live site only had `admin`/`manager`/`viewer`). Added with `intranetOwners: ["company","admin","hr","finance"]` to preserve the same effective access now that the hardcoded name check is gone.

## Phase 7n: Finance Team — Reimbursement Split into 3 Modules + Approval Enhancements (Completed — 14 Sep 2026)

- [x] **Finance's single "Reimbursement Request" module split into three** (module ownership, ids, and confidentiality all driven by `src/lib/functionRegistry.ts`'s existing `MODULE_REGISTRY` pattern — three-line addition, no other confidentiality-layer changes needed):

  | | Module id | Route | ID prefix | Approval |
  |---|---|---|---|---|
  | General Reimbursement | `finance_reimbursement` (unchanged — relabel of the original module, no data migration) | `/departments/finance/reimbursement` | `REI` | Conditional (No PO only) |
  | Travel Reimbursement | `finance_travel_reimbursement` (new) | `/departments/finance/travel-reimbursement` | `TRE` | Always (Authorized Manager) |
  | Invoices Payment | `finance_invoice_payment` (new) | `/departments/finance/invoices` | `INV` | Optional, Finance-Team-gated |

- [x] **Bug fixed along the way**: the original Reimbursement list page scoped visibility via the legacy `scopeRequestsByModuleAccess()`/`readModules` array system (built for cross-function grants like Phase 6y's Finance-reads-Travel demo). The "Finance Team" role never had a `readModules` entry, so a real Finance Team user opened the page and saw **zero requests, including their own**. Fixed by adding `canViewAllInOwnFunctionModules(moduleIds, role)` to `functionRegistry.ts` — grants a function's own team full visibility into its own exclusive modules directly via `roleToFunctionId()`/`isModuleVisibleToFunction()`, no per-role array needed. Backs all 3 Finance list pages and replaced the same hardcoded `role === "People Team"` escape hatch inside `GeneralRequestPage`'s aggregate-view branch (`src/app/(dashboard)/general/page.tsx`), fixing Finance's own "All Requests" aggregate page too. The legacy `readModules` system itself (Shipping/Maintenance/Purchase/Event/Travel/HR/General) was deliberately left untouched — out of scope.
- [x] **`MANAGER_APPROVAL_MODULES`** — new exported array in `functionRegistry.ts`, single source of truth replacing 3 previously-separate hardcoded module lists in `engineService.ts` (the awaiting-approval email trigger), `send-approval-email/route.ts` (gate + dispatch), and `requests/[id]/page.tsx` (approval banner).
- [x] **General Reimbursement** (`src/modules/finance/reimbursement.schema.ts` + `ReimbursementForm.tsx`):
  - [x] **Purchase Order toggle** — "Has PO" / "No PO". Has PO → required `poNumbers` (add/remove chip list, min 1). No PO → required `directManager` (SearchableSelect from Company Data) so Finance can route it for Direct Manager approval.
  - [x] **"Awaiting Approval" only offered as a status option on No-PO rows** — PO-based rows go straight New → In Progress → Completed/Cancelled (per-row `rowStatuses` computed from `payload.poOption` in the list page's `InlineStatusSelect`).
  - [x] Added required **Cost Center** (Company Data). Dropped Expense Category, Date of Expense, Description, Notes (kept Request Title — used as the list/table display name everywhere).
  - [x] "Receipt" renamed **"Attach Supporting Documents"**.
  - [x] Approval email (`sendReimbursementApprovalEmail` in `emailService.ts`) updated to show Cost Center instead of the dropped category/date/description fields.
- [x] **Travel Reimbursement** (new `src/modules/finance/travelReimbursement.schema.ts` + `TravelReimbursementForm.tsx`, `src/app/departments/finance/travel-reimbursement/{page.tsx,new/page.tsx}`):
  - [x] Fields: Cost Center, Amount, Currency (USD/EUR/EGP), Authorized Manager (always required — approval is unconditional for this module, unlike General's PO/No-PO split), Attach Supporting Documents (required), Additional Attachments. Dropped Destination, Trip Dates, Linked Travel Request, Expense Category, Description, Notes from the original draft.
  - [x] **Approval card moved to sit right after Priority, before Cost Center** in the form — Finance wanted the approver picked early, not buried after Amount.
  - [x] New `sendTravelReimbursementApprovalEmail` in `emailService.ts`.
- [x] **Invoices Payment** (new `src/modules/finance/invoicePayment.schema.ts` + `InvoicePaymentForm.tsx`, `src/app/departments/finance/invoices/{page.tsx,new/page.tsx}`):
  - [x] Fields: **Supplier** (Company Data), **PO Number(s)** (multi, required), Amount, **Currency — full active ISO 4217 list** (~154 codes, only module using the full list; others stay on curated USD/EUR/EGP), **Payment Terms** (free text), **Method** (Wire Transfer / Ramp / Cash / Cheque, single-select), **Attach Invoice** (required), Additional Attachments.
  - [x] **No approval step by default** — statuses New → In Progress → Completed/Cancelled, matching the original ask that this module needs no manager sign-off.
  - [x] **Finance-Team-only optional "Approval" section** — gated on `role === "Finance Team" || role === "Full Access" || permissions.includes("*")`, invisible to regular requesters submitting an invoice. Lets Finance pick **any portal user or a free-typed email address** (new `src/modules/finance/ApproverField.tsx` — single-value picker sourced from `/api/users/directory`, same endpoint `CcEmailsField` uses, but holds exactly one value instead of a list).
  - [x] Setting an approver stamps the request's `directManagerEmail`/`directManager` fields — reuses the existing generic `resolveRequestManagerEmail`/`resolveRequestManagerName` resolution in `approvalNotify.ts` with **zero changes** to that file. Unlocks "Awaiting Approval" as a status option on that specific request only (same per-row `rowStatuses` pattern as General Reimbursement); approver is auto-CC'd. New `sendInvoicePaymentApprovalEmail` in `emailService.ts` + dispatch branch in `send-approval-email/route.ts`.
- [x] **Personal Credit Card** — added to both General and Travel Reimbursement (not Invoices Payment): checkbox "Paid by Personal Credit Card?" → reveals required **Account Number** + required **Credit Card Statement** upload. Validated in each form's `onSubmit` (not zod `superRefine` — conditional-field zod validation has previously blocked submission entirely for other forms in this app, see Phase 6r).
- [x] **Priority & SLA** — new shared `src/modules/finance/financeSla.ts` (`FINANCE_PRIORITIES`, per-priority working-day SLA, note text) + `FinancePriorityField.tsx` component, added to **all three** Finance forms right after Request Title:
  - [x] Toggle: **Normal** (4 working days) / **Urgent** (2 working days), each with its own icon, day-count caption, and a colored SLA banner that changes color per priority (amber for Normal, red for Urgent) once selected.
  - [x] The forms explain how the [Missing Documents workflow](#finance-missing-documents) pauses the Finance SLA.
  - [x] `priority` added to all 3 list pages as a sortable column + row color coding (red text for Urgent).
- [x] **Shared components extracted** (all under `src/components/ui/` or `src/modules/finance/` — reused across 2–3 Finance forms instead of duplicated): `PoNumbersField.tsx` (add/remove multi-value text list), `FinancePriorityField.tsx`, `ApproverField.tsx`, `financeSla.ts`.
- [x] **Sidebar hydration-warning fixes** — two `bis_skin_checked` false-positive hydration mismatches (browser extension — Bitdefender Anti-tracker or similar — injects this attribute before React hydrates) patched with `suppressHydrationWarning` on the specific flagged elements: the branding-link inner `<div>` (`Sidebar.tsx` ~416) and the "Switch Portal" footer `<div>` (`Sidebar.tsx` ~614). Purely cosmetic console noise, not a functional bug — some extension-injected nodes have no attributable source and can't be patched from app code.
- [x] **Local dev environment note**: this branch's `npm run dev` reads `data/users.json`/`data/roles.json` from the repo's own `./data` folder (not the `company-portal-app` Docker container's bind-mounted `~/admin-helpdesk-data`, and not the same file at all) — the two are independent user/role stores. `DATABASE_URL` in `.env.local` was pointed at a closed local port (`127.0.0.1:59999`) for local dev only, so the existing "try Prisma, fall back to the JSON file store" path in `auth.ts`'s `lookupUser()` fails fast (ECONNREFUSED) instead of hanging on an unresolvable Docker-only hostname (`db:5432`) for 5–8 seconds per request.

## Phase 7o: Finance Follow-Up Refinements — Invoices Payment PO/Contract/Other, Reimbursement Form Templates (Completed — 14 Sep 2026)

- [x] **Payment Method: "Cheque" → "Check"** in Invoices Payment's `PAYMENT_METHODS` (`invoicePayment.schema.ts`) — no other file referenced the old spelling.
- [x] **Personal Credit Card simplified** — removed the "Account Number" field from both General and Travel Reimbursement's Personal Credit Card section (`ReimbursementForm.tsx` / `TravelReimbursementForm.tsx` + both schemas). Checking "Paid by Personal Credit Card" now only requires the Credit Card Statement upload — no account number text field.
- [x] **SLA note is now approval-aware** — `financeSlaNote(priority, hasApproval)` in `financeSla.ts` appends "after receiving approval" when the specific request goes through an approval cycle, otherwise the note applies as-is from submission. `FinancePriorityField` takes a new `hasApproval` prop; each form computes it live from its own state:
  - General Reimbursement: `hasApproval={poOption === "no_po"}` — reflects the toggle in real time even though Priority is rendered before the PO/No-PO section.
  - Travel Reimbursement: always `true` (approval is unconditional there).
  - Invoices Payment: `hasApproval={!!approverEmail}` — true only once Finance has picked an approver.
- [x] **Invoices Payment: "PO or Contract" replaces the always-required PO Number(s) field** (`invoicePayment.schema.ts`, `InvoicePaymentForm.tsx`):
  - [x] Three-way toggle — **PO** (existing multi-entry PO Number(s) field), **Contract** (no extra field at all — just the choice itself), **Other** (optional free-text "Details" box, no validation).
  - [x] **Finance-Team-only** — regular requesters never see the toggle at all; they just get the plain PO Number(s) field, identical to before Contract/Other existed. `onSubmit` also force-resets `poOrContract` to `"po"` for non-Finance submitters as a defensive measure, not just a UI hide.
  - [x] List page (`invoices/page.tsx`) row-expansion shows PO Number(s) or the Other "Details" text depending on which was picked (nothing shown for Contract, since it has no extra field).
- [x] **New required "Reimbursement Form" attachment** on General and Travel Reimbursement, backed by real template files at `public/Finance - Forms/Reimbursement Form - {General,Travel}.xls`:
  - [x] Each form gets a "Reimbursement Form - General/Travel" card with a **Download Template** link (`encodeURI()`-escaped href for the spaces in the filename, `download` attribute) followed by a required upload dropzone for the filled-in copy.
  - [x] Positioned directly before "Attach Supporting Documents" (after Personal Credit Card), grouping all attachment-type sections together near the end of the form rather than up near the top.
  - [x] New `reimbursementForm` field on both schemas (`reimbursement.schema.ts` / `travelReimbursement.schema.ts`), validated as required in `onSubmit` (not zod) the same way `supportingDocument`/`creditCardStatement` already are.
- [x] **Bug fixed: Finance modules' named attachments never appeared in the Attachments tab or the preview/download proxy.** `extractRequestAttachments()` (client, `requests/[id]/page.tsx`) and `collectPayloadAttachments()` (server, `attachments/[index]/route.ts`) only ever recognized `payload.attachments[]`, Travel's `amanSticker/passport/hotelPhoto/flightPhoto`, and `additionalAttachments[]` — every Finance module's own named singular fields (`supportingDocument`, `creditCardStatement`, `invoiceFile`, and the new `reimbursementForm`) were silently invisible in the UI even though they were being saved correctly. Both functions now also check those four field names; `CATEGORY_LABELS` gained matching human-readable badges ("Supporting Document", "Credit Card Statement", "Reimbursement Form", "Invoice File").
## Phase 7p: Administration Team Email Noise Reduction (Completed — 19 Sep 2026)

- [x] Administration Team members now receive request-lifecycle emails only for **new request submissions** and **approval decisions**.
- [x] New-request emails remain addressed to Administration Team + requester + `adminhelpdesk@si-ware.com`, with form CCs and the selected Direct/Authorized Manager on Cc.
- [x] Approval-decision emails remain addressed to Administration Team + requester + helpdesk + manager + request CCs.
- [x] Administration Team members were removed from ordinary request status-change emails. Those emails now go to the requester, helpdesk, and request-specific CC recipients.
- [x] Administration Team members were removed from approval-request Cc lists. Approval requests now go to the selected Direct/Authorized Manager, with requester, helpdesk, and request-specific CC recipients copied.
- [x] Comment emails continue to exclude Administration Team members and go only to the requester, helpdesk, and request-specific CC recipients.
- [x] In-app Administration Team notifications remain unchanged; this adjustment affects email delivery only.
- [x] An Administration Team member can still receive a status, comment, or approval-request email when their address is explicitly included in that request's CC list.

## Phase 7q: Notification Timestamps and Description Formatting (Completed — 19 Sep 2026)

- [x] Added each notification's creation date and time to the shared top-bar notification dropdown, making timestamps visible consistently to every user role.
- [x] Reused the platform's standard `fmtDateTime()` formatter so dropdown timestamps match the full Notifications page and other request dates.
- [x] Request descriptions now preserve user-entered line breaks and intentional spacing after submission.
- [x] Applied preserved whitespace and safe long-word wrapping to shared Markdown description displays and request payload detail fields.
- [x] Printed request summaries also preserve the original description layout with `white-space: pre-wrap` and safe overflow wrapping.

## Phase 7r: Company Portal Session Parity and Intranet Removal (Completed — 19–20 Sep 2026)

- [x] Removed the Intranet tile from the Company Portal landing page and removed Intranet from the sidebar's portal switcher.
- [x] Removed the Intranet pages, API routes, content stores, page permissions, and role-level Intranet content controls. Company announcements remain available through Administration.
- [x] Ported the Users session controls to Platform Administration: presence refreshes every 30 seconds and on window focus, with Online First, Offline First, Online Only, and Offline Only options.
- [x] Standardized company and role badges across Platform Administration, profiles, request details, and shared company badges: BUCHI is green, Si-Ware is blue, and Full Access is yellow.

## Phase 7s: Function-Scoped Notifications (Completed — 19 Sep 2026)

- [x] Notification bells and unread counts are scoped to the active Administration, HR, or Finance portal; switching portals shows only that function's request and announcement activity.
- [x] Added dedicated Administration, HR, and Finance notification lists, all displaying the notification creation date and time.
- [x] Request notifications persist their owning/visible function metadata in both browser and server stores. Modules intentionally shared between Administration and HR appear in both legitimate scopes, while exclusive modules cannot leak into another function.
- [x] Legacy notifications are classified from their request ID prefix, defaulting unknown records to Administration so old data cannot leak into HR or Finance.
- [x] Notification links open request details inside the currently active function portal, including shared Administration/HR requests.

## Phase 7t: Request Text Formatting Across All Functions (Completed — 19 Sep 2026)

- [x] Preserved user-entered line breaks and spacing for every scalar request payload value shown by the shared Administration, HR, and Finance request-detail page, including nested and list values.
- [x] Applied preserved whitespace to specialized HR Travel Letter details, HR request notes, and Finance Invoice Payment free-text fields shown in expanded list rows.
- [x] Printed request summaries now preserve multiline formatting for every payload field, safely wrap long text, escape HTML, and no longer truncate values to 100 characters.
- [x] The shared Markdown toolbar keeps selected spaces outside bold, italic, and link markers. It inserts headings, lists, and dividers as separate blocks. Preview, request details, and the shared print layout use the rendered description. Older descriptions with spaces inside emphasis markers display their formatting without a data migration.

## Phase 7u: Administration-Only Announcements (Completed — 19 Sep 2026)

- [x] Removed both Announcements and Send Announcements from the HR and Finance sidebars and removed their four function-specific feed/composer routes.
- [x] HR and Finance notification bells no longer poll announcement feeds or show previously generated announcement notifications.
- [x] Announcement API ownership is restricted to Administration-owned `admin` and archived `company` buckets; HR/Finance announcement creation and management are no longer accepted.
- [x] Disabled automatic sending of existing HR/Finance scheduled announcement templates without deleting their stored history, drafts, or templates.
- [x] Administration retains its Announcements feed and Send Announcements composer unchanged.
- [x] Announcement branding has one logo source: the template email header. The optional signature-logo upload, persistence, and delivery path were removed; legacy saved signature-logo values are ignored so they cannot produce a duplicate or broken image.

## Phase 7v: IT Team in Portal Switcher (Completed — 20 Sep 2026)

- [x] IT Team is always visible in the sidebar's Switch Portal menu alongside Administration, HR, and Finance.
- [x] When `NEXT_PUBLIC_IT_SERVICE_DESK_URL` is configured, IT Team opens the external SolarWinds Service Desk in a new tab.
- [x] When the URL is not configured, IT Team opens the Company Portal's IT card, where the missing configuration is shown instead of hiding the function completely.

## Phase 7w: Department Email Routing, Credential Validation, and Scale Readiness Review (20 Sep 2026)

- Request submission, status, assignment and comment emails originate at the server save. An unchanged sync does not dispatch email. The session identifies the actor and comment attachments come from the newly saved comment. Completing a linked travel letter records its ready comment on the parent Travel request.
- All three portals support Gmail App Password, Gmail OAuth2, Google Workspace SMTP relay and Amazon SES SMTP. Save the portal account before using **Send Test Email**. The button uses the live sender and mail transport and addresses the signed-in tester. Accounts with a retired method require a replacement before sending.


- [x] Each portal includes the requester in To alongside its department mailbox and active team members. Administration uses adminhelpdesk@si-ware.com and Administration Team, People uses human.resources@si-ware.com and People Team - Si-Ware Systems, and Finance uses ap@si-ware.com and Finance Team. The server copies saved form CCs and the selected manager or approver. Personally named participants can belong to another portal.
- [x] Finance uses its own sending account when an eligible request enters Awaiting Approval or a user selects Resend Approval Email. General Reimbursement without a PO and Contract/Other invoices go to the direct manager. Travel Reimbursement goes to the authorized manager. A PO invoice uses its explicitly selected approver when supplied. The approver receives the signed actions, while AP, the requester and eligible request CCs receive a read-only copy. Approval moves the request to In Progress. Rejection requires a reason, moves it to Cancelled and includes the reason in the decision notice.
- [x] Portal email audiences apply to status, comment, assignment, approval, decision, SLA, survey and renewal delivery. Shared inbox checks include configured sending accounts and plus-address aliases. Request email actions use saved request access. Personal surveys verify their requester again on retry. Live renewal delivery checks the manager and HR recipients before recording or sending the email. Platform announcements, backup alerts and personal tests retain their explicit delivery settings.
- [x] Administration Travel retains AP on entry to In Progress and on approval. Checking the HR Letter box adds the HR mailbox and active Si-Ware People Team role members to Travel submissions, read-only approval copies, decisions, status and comment emails. Personal assignments and feedback surveys retain their individual recipients. Linked HR letters use People submission routing. Finance and People request replies use their respective shared mailbox aliases.
- [x] Finance-owned requests use `ap@si-ware.com` as the department mailbox. HR-owned requests use `human.resources@si-ware.com`. Administration-owned requests retain `adminhelpdesk@si-ware.com` and their existing Administration Team email behavior.
- [x] Finance and HR request submissions, status updates, comments, and approval routing use their function mailbox and continue including request-specific/form CC recipients. Finance Team-wide email is not added to routine Finance messages; HR Team-wide email is not added to routine HR messages. Approval decisions follow the owner function's recipient policy.
- [x] The Finance Invoice Payment request submission passes its selected approver into the new-request CC list.
- [x] Notification Configuration uses the following default department addresses.
  - Administration: `adminhelpdesk@si-ware.com`
  - HR: `human.resources@si-ware.com`
  - Finance: `ap@si-ware.com`
- [x] Gmail App Password and Workspace SMTP relay configurations require a 16-character alphanumeric App Password (spaces are stripped). The server rejects a password reused by another function and validates before both saving and test sends. Each function has its own stored account; HR and Finance cannot fall back to the legacy Administration account.
- [x] Notification configuration save failures are shown to the administrator instead of being reported as a successful save. Test Email continues to verify actual SMTP authentication and delivery.
- [x] Production build completed after these changes. Existing warnings remain: `next.config.ts` skips type/lint checks, the feedback user-feedback API imports a missing `notificationStore` export, and the repository has other existing TypeScript issues.
- [ ] **Scale readiness — target: 15 functions, 1,000 users, ~500 new requests/day.** Current architecture is not ready for this target. The following work is required before growing function count or onboarding at that scale:
  - [ ] Move requests, users, roles, comments, notifications, audit history, sessions, function configuration, and default assignees from JSON files into PostgreSQL with migrations, constraints, and transactions. The Prisma schema exists, but the JSON stores remain active sources of truth in production paths.
  - [ ] Replace full request list downloads and whole-list browser `localStorage` synchronization with server-side filtering, cursor pagination, and incremental updates. Current clients fetch the full accessible request dataset on a 60-second sync interval.
  - [ ] Add server-side ownership and permission checks to each request read/write operation. The request upsert endpoint must not accept arbitrary edits from any authenticated user.
  - [ ] Restrict notification creation to validated server events and authorized recipients; do not trust arbitrary recipients/function scopes posted by a browser.
  - [ ] Restrict Notification Configuration APIs to Platform Administration and move SMTP/API secrets out of browser `localStorage` and plaintext JSON backups into encrypted server-side secret storage.
  - [ ] Make functions, module ownership, memberships, email accounts, navigation, notifications, and default assignees data-driven. Function ids and UI/configuration lists are currently hardcoded for Administration, HR, and Finance.
  - [ ] Add database-backed pagination/search to Users, Audit Trail, and other administration screens; avoid embedding large avatar data URLs in the user list response.
  - [ ] Move email/notification fan-out to a durable queue with retries and idempotency; add monitoring for failed sends and jobs.
  - [ ] Move attachments to durable object storage with signed access links. Ensure backups include attachments and all required operational data, use off-host storage, encrypt secrets, and test restore procedures.
  - [ ] Remove production TLS certificate-validation bypasses, then enable TypeScript, lint, and automated checks in the production build before deployment.
- [ ] A PostgreSQL-based single application deployment is sufficient as the first scaling step; separate microservices are not a prerequisite. Benchmark database query patterns and notification load after pagination and migration before adding infrastructure.

## Phase 7x: Function Request Coverage in Database Administration (20 Sep 2026)

- [x] Platform Administration's Database page now lists request modules from Administration, HR, and Finance in its per-module counts and clear controls.
- [x] HR modules covered: General Request, Letter Request, and Travel Letter. Finance modules covered: Reimbursement, Travel Reimbursement, and Invoice Payment.
- [x] Request JSON import validation derives allowed module IDs from `MODULE_REGISTRY`, keeping imports aligned with registered function modules as the platform grows.
- [x] Full backup and restore capture the shared request dataset (all functions); Clear All clears that shared dataset. Per-module clearing deletes the selected module's requests from both the browser cache and server store.
- [ ] When adding a request module, ensure it is registered in `src/lib/functionRegistry.ts` and represented in the Database page's module metadata so counts, imports, and clear-by-module actions stay complete.

## Phase 7y: Finance Expense Tables, Standardized Invoices & SLA Reminders (Completed - 21 Sep 2026)

- [x] **Finance processing notice standardized across all three request forms:**
  - Removed the requester-facing Normal/Urgent selection and replaced it with a single **Processing Time & Requirements** notice.
  - The standard SLA is 4 working days. Requests without an approval cycle count from submission; requests with an approval cycle count from the timestamp when approval is received.
  - The notice describes the [Missing Documents workflow](#finance-missing-documents) and how the SLA resumes.
- [x] **General Reimbursement expense table:**
  - Replaced the single amount/currency/cost-center inputs with repeatable required rows: PO (only when **Has PO** is selected), Description, Cost Center, Currency, and Amount.
  - Cost Center values come from Company Data; currencies are USD, EUR, and EGP; users can add/remove rows; the final row always shows every currency total, including zero totals.
  - **No PO** removes the PO column and continues to require Direct Manager approval. The old downloadable/uploaded General Reimbursement Form section was removed.
- [x] **Travel Reimbursement expense table:**
  - Added repeatable Description / USD / Euro / EGP rows with totals for all three currencies.
  - Default descriptions are Uber, Air Ticket, Hotel, Roaming, Train, Breakfast, and Others. Selecting Others requires free text.
  - Travel descriptions are editable in Platform Administration -> Company Data - Si-Ware and are included in Company Data server sync, backup, restore, and clear operations.
  - Removed the old downloadable/uploaded Travel Reimbursement Form section.
- [x] **Invoice wording and behavior:**
  - Every Finance request now uses the exact attachment heading **Attach Invoice** and shows: "If you have a hard copy, please provide it to the Finance Team."
  - Removed the sentence prohibiting a full bank/credit-card statement from the personal-card evidence instructions.
  - Renamed payment method **Ramp** to **Company Credit Card**, while displaying the new label for legacy Ramp records.
  - PO / Contract / Other is visible to every Invoices Payment requester. The optional approval selector remains restricted to the exact Finance Team role.
- [x] **Finance list and approval-email compatibility:** General and Travel list expansions show their row tables and per-currency totals; approval emails display per-currency totals when present; legacy single-amount records remain readable.
- [x] **Automatic third-working-day SLA reminders:**
  - `src/lib/financeSlaReminderScheduler.ts` runs hourly in the Node instrumentation process and creates one persistent in-app reminder per qualifying request for every active Finance Team member.
  - For requests without approval, the SLA starts at submission. For requests requiring approval, no reminder is produced until approval is received, and the clock starts at that approval timestamp.
  - Egypt working days are used (Friday and Saturday excluded). Completed, cancelled, delivered, and rejected requests are skipped. Deterministic reminder IDs prevent duplicates.
  - The reminder states that one working day remains, includes the calculated deadline, and links directly to the Finance request.
- [x] **SLA reminder history page:** `/departments/finance/sla-reminders` is listed under **Finance Team** in the sidebar and shows request, service, requester, SLA basis/start, deadline, reminder time, and current status. Both Finance Team and Full Access can view the page; other roles are redirected server-side. Reminder delivery remains Finance-Team-only.
- [x] **Persistence and deployment:** reminder history is stored in `data/finance-sla-reminders.json` under the existing Docker `/app/data` bind mount. `.next-dev` is excluded from the Docker context so the image builds the current source instead of copying a stale host build. The production build passed, the Docker image was rebuilt, the container is healthy at `http://localhost:3003`, and scheduler startup was confirmed in container logs.

## Recent Runtime Update (2026-09-20)
- [x] Database page: added "Select Function" UI (Administration Team / HR Team / Finance Team) and function-filtered request pages — deployed to the running container at http://localhost:3003. Change was observed in the running instance but applied directly to the container rebuild and had not been committed at the time of deployment; committed note added to repository on 2026-09-20.

## Phase 7z: Finance Request Experience, People Function Isolation & Travel HR Letters (Completed — 22 Sep 2026)

- [x] **Finance Request Details and print output:**
  - Reworked Finance request details into clear field cards and dedicated expense/invoice tables.
  - Removed redundant standalone Amount and Priority cards where the information is represented by the relevant detail table.
  - Supporting documents in request details now show filenames only; attachments remain on the Attachments tab and in **Print with Attachments**, not on the first printed sheet.
  - Print output includes the Finance detail tables, with currency totals rendered in black and bold.
- [x] **Standardized Finance expense tables:**
  - General and Travel Reimbursement use matching repeatable expense-row tables and matching **Refund totals** rows: USD, EUR, and EGP shown in black/bold, including zero values.
  - Request Details mirrors the submitted expense table and its totals rather than flattening values into unrelated cards.
  - Invoices Payment now uses repeatable invoice rows with Supplier, PO Number when PO is selected, Invoice Amount, Currency, Payment Terms, and Payment Method.
  - Contract removes the PO Number column; Other replaces it with an optional Description column. Invoice Amount totals are shown by currency and tables use the full available form width without nested scrollbars.
- [x] **Finance SLA communication:**
  - Request-facing SLA messaging states the working schedule: Sunday–Thursday, 9:00 AM–6:00 PM.
  - This prevents after-hours submissions from being interpreted as if they started processing outside Finance working hours.
- [x] **Function naming, navigation, and role model:**
  - Renamed the dedicated HR function UI to **People Team / People Portal** to distinguish it from Administration's legacy HR onboarding/offboarding module; stable route and module IDs remain `hr` where required for compatibility.
  - Added Finance and People navigation entries for My Requests and Team Requests after their team groups.
  - Added function page registry entries for Finance Feedback & Reports and all Finance/People team pages.
  - Roles support Finance Team, People Team, Administration Team, Full Access, Manager, Requester - Si-Ware, and Requester - BUCHI; the roles editor separates **Accessible Modules** (own-request visibility) from **View ALL Requests From** (all-request visibility).
  - Removed legacy HR Letter and HR Travel Letter entries from the Administration role editor; they are People-only request channels.
- [x] **Three-function request confidentiality:**
  - `MODULE_REGISTRY` is the authoritative ownership model: Administration owns operational modules (including Travel), Finance owns its three finance modules, and People owns People General, HR Letter, and Travel-created HR Letter records.
  - My Requests, Team Requests, All Requests, dashboards, feedback, notifications, request details, and sidebars are scoped by active function and enforced server-side for non-Full-Access users.
  - Administration pages show Administration modules; People pages show People modules; Finance pages show Finance modules. A Full Access user can still use a direct URL by design, but each selected portal renders only its own function data.
  - Team-role variants created in Roles (for example `People Team - Payroll` or legacy dash-suffixed People roles) retain their function identity while their explicit Read / Read Own permissions continue to determine data visibility.
- [x] **Feedback and email function routing:**
  - Feedback surveys and responses derive the request module/function from the stored request on the server rather than trusting browser input.
  - Feedback stays inside its owning function's Feedback & Reports page and uses the corresponding function mailbox: Administration, People, or Finance.
  - Function-specific fallback display names are Si-Ware Administration Team, Si-Ware People Team, and Si-Ware Finance Team.
  - Feedback report isolation is enforced twice: the API verifies every response against the authoritative stored request(s), and the portal report fails closed if a covered request cannot be verified as owned by that portal. Full Access users pass the active portal's function explicitly, so opening Finance never falls back to Administration-wide feedback.
- [x] **Travel → People HR Letter integration:**
  - A Travel request that requests an HR letter creates one People-owned `hr_travel_letter` record when it enters processing.
  - Standard and Travel-created HR Letters share the readable sequential ID series `HRLTR-YYYY-####`; the Travel request stores the generated HR Letter ID as its link.
  - Legacy timestamp-style HR Letter IDs are migrated idempotently to the sequential series, their Travel link is repaired, and the old record is removed so it cannot appear twice.
  - Travel-created HR Letters appear in both People Team → HR Letter Requests and People Team → All Requests. HR Letter permissions include the linked Travel-letter queue so People staff can work all letters assigned to their function.
  - The People HR Letter detail view displays the original Travel ID and copied reference data as read-only. It no longer links People users to Administration → All Requests; it explicitly states that the source Travel request is restricted to the Administration Team.
- [x] **Verification and deployment:**
  - Targeted TypeScript checks and `git diff --check` were run for the changed files.
  - The Docker application was rebuilt after the changes and `company-portal-app` is healthy on `http://localhost:3003`.

## Phase 8: Function-Scoped Request Access and People HR Letter Workflow (Completed - 23 Sep 2026)

- [x] **Function-scoped All Requests:**
  - The three work queues are independently permissioned: **Administration All Requests**, **Finance All Requests**, and **People All Requests**.
  - Opening a function-level All Requests page requires its matching Page Access permission. Data shown in that page is then limited per request module by the role's **View ALL Requests From** grants.
  - The role editor now labels the Administration page explicitly as **Administration All Requests**, beside the existing People and Finance equivalents.
  - Aggregate queues evaluate each request module separately. A missing grant to an unrelated shared module can no longer hide an otherwise permitted People or Finance request.
- [x] **Confidentiality enforcement:**
  - Request details, comments, attachments, attachment downloads, and direct request API access all enforce the same server-side function/module visibility rule.
  - Unauthorized direct links return an access-restricted response without exposing request contents. Requesters can view only their own requests (or requests on which they are explicitly CC'd); cross-function team members cannot view another function's data unless granted access.
- [x] **Travel-created People HR Letters:**
  - Travel-created HR Letters are People-owned and visible to the requester and authorized People Team members, while the originating Administration Travel request remains protected.
  - HR Letter details use the standard status selector with New, In Progress, Completed, and Cancelled; creation activity is recorded as a system creation event rather than a status change.
  - Authorized requesters and People Team members can use Activity, Comments, Attachments, and CC recipients on the HR Letter record.
- [x] **Local deployment:**
  - The Docker image was rebuilt and the local application container was recreated successfully and passed its health check.

## Phase 9: Security Audit Logging (Implemented - 23 Sep 2026)

- [x] **Durable security event log:**
  - Server audit records persist in `data/audit-log.json` (inside the Docker data volume) with UTC timestamps, actor identity, action, target, outcome, route context, and available client IP/user-agent information.
  - Each new record stores the prior record checksum and its own SHA-256 checksum, providing a tamper-evidence chain for audit review. Retention is capped at 10,000 records; production evidence requirements must define retention and export/centralized-log policy.
- [x] **Authentication and access events:**
  - Records credential and Google login success/failure, inactive-account denial, rate limiting, sign-out, denied-page access, and authenticated page navigation.
  - Page navigation is recorded for Administration, Finance, People, and Platform Administration. Raw mouse clicks and form values are intentionally not logged: they create excessive noise and could capture confidential information without providing meaningful security evidence.
- [x] **User and system actions:**
  - Request create/update/delete, bulk imports/deletes, user and role changes, password resets, company-data changes, and existing database/maintenance operations are shown in the Audit Trail.
  - Audit Trail adds Authentication, Access, and System categories and presents outcome, route, and IP context where available.
- [ ] **Operational control required outside code:**
  - Configure centralized, access-controlled log forwarding/SIEM, retention and review cadence, time synchronization, alert thresholds, incident response ownership, and tested backup/restore procedures. These are organizational controls needed to evidence ISO/IEC 27001:2022 Annex A 8.15/8.16; this application logging alone does not certify compliance.

### Phase 9 Completion Addendum (23 Sep 2026)

- [x] **Audit dimensions and review filters:**
  - Every Audit Trail record displays and can be filtered by **Function** (Administration, People, Finance, Platform Administration, or System) and **Company** (Si-Ware Systems, BUCHI, System / Not applicable, or Not specified).
  - New events retain structured Function data; legacy events are classified safely from their request/module, route, actor, and event context so no record is left without a visible classification.
- [x] **Email delivery evidence:**
  - The central mail sender logs every successful or failed system email in the **Email** Audit Trail category with Function, linked Request ID when available, From, To, CC, subject, and delivery outcome. Bodies and attachments are never logged.
  - A manual **Resend Approval Email** creates both the delivery event and a distinct **Approval email resent** event identifying the actor, request, manager recipient, and CC list.
  - Newly recorded Administration and Finance manager decisions commit the outcome email job in the same atomic write as the request status. A startup worker recovers pending jobs. Each attempt intersects the original audience with the current request's portal routing rules and uses the owning portal's sender.
  - On the request detail page, the owning team and Full Access users can inspect the mail server's result for each recipient. Confirmed temporary failures retry after 15 minutes and then one hour. Permanent failures and exhausted retries show **Email needs attention**. An interrupted attempt with unknown acceptance shows **Delivery unconfirmed** after its lease expires. Resending to that address requires explicit confirmation.
  - **Retry email** attempts delivery only to the selected eligible address and records the operator in the audit. Existing approvals from before this feature have no delivery job. The shared SMTP audit distinguishes recipient acceptance from rejection or uncertain delivery.
- [x] **Logging hardening:**
  - Audit values are sanitized and bounded before persistence to prevent log injection through carriage returns, line feeds, or null characters.
  - The protected Audit Log API verifies the SHA-256 chain and returns the verification result for monitoring/integration use.
  - Production build validation passed and the Docker app was rebuilt and restarted successfully after the audit enhancements.

## Phase 10: Permission-Aware Support Functions (Implemented - 23 Sep 2026)

- [x] **Landing-page function visibility:** Administration, People, and Finance function cards are rendered only when the signed-in role has access to at least one page in that function. The card opens the first permitted page, preventing an unavailable function from appearing as selectable.
- [x] **IT Team integration:** Added **IT Team Services** to the role editor under its own **IT** Page Access group. Granting `page:it-services` shows the IT Team landing card; removing the permission hides it. The card opens the configured external SolarWinds Service Desk URL, and the reserved `/departments/it` path is protected by the same permission for future in-portal use.
- [x] **Full Access behavior:** Roles with the wildcard permission retain visibility of all support functions, including IT.
- [x] **Verification and local deployment:** Production build passed; the Docker image was rebuilt and `company-portal-app` passed its health check.

### Corporate Landing-Page Visual Refresh (23 Sep 2026)

- [x] **Support-function cards:** Replaced bright, app-style icon blocks with a consistent enterprise visual system: restrained outlined icon containers and professional line icons for Administration (briefcase), People (team), Finance (institution), IT (headset), and Platform Administration (shield). The change preserves card behavior, permissions, and external-link handling.
- [x] **Verification and local deployment:** Production build passed; the local Docker image was rebuilt and the portal health check passed.

### Company Portal Landing, Guidance, and Finance Currency Enhancements (24 Sep 2026)

- [x] **Help and first-request guidance:** Added central module/function guidance, a Help journey manual, and first-request instructions across request forms. The Help entry remains available from the portal chrome and guidance is scoped to the user’s accessible module.
- [x] **Finance currency consistency:** Invoice currency fields use the shared global currency set throughout Finance. Refund Currency remains intentionally restricted to its existing currency list.
- [x] **Landing-page organization:** The landing page now presents authorized Support Functions first, including the external IT Service Desk, with an optional Platform Administration shortcut only for users with platform permissions. Configurable Main Apps appear below in a single responsive desktop row without horizontal scrolling.
- [x] **Platform-managed applications and logos:** Platform Settings supports up to nine Main Apps with names, URLs, built-in icons, custom PNG/JPG icon assets, and enablement controls. Support Function cards also support configurable PNG/JPG logos for Administration, People, Finance, and IT. Uploaded assets are stored server-side and served to all portal users.
- [x] **Brand and accessibility polish:** Landing-card accent lines use Si-Ware navy (`#263d8b`). Typography, card alignment, status treatment, hover states, and focused layout were refined while retaining the approved background. The landing dark-mode switch uses the resolved theme and has an explicit top-layer stacking order so it remains clickable.
- [x] **Verification and local deployment:** Production builds passed for the final changes. The compiled application was copied to `company-portal-app`, restarted, and confirmed healthy at `http://localhost:3003`.

### Dark-Mode Contrast Refinement (24 Sep 2026)

- [x] **Clear Si-Ware dark theme:** Strengthened landing-page dark-mode contrast with navy panel surfaces, distinct card layers, readable secondary text, cyan action states, and visible icon containers. The Si-Ware logo uses a high-contrast dark treatment while the landing background remains consistent with the approved design.
- [x] **Interactive feedback:** Support and Main App cards retain their motion but now provide clearer dark-mode borders and cyan hover feedback. The top bar stays above page content so the theme switch remains clickable.
- [x] **Verification and local deployment:** Production build passed; `company-portal-app` was restarted and passed its health check.

### Company Portal UX, Branding, and Responsive Refinement (24 Sep 2026)

- [x] **Per-module onboarding:** Every authenticated user receives the one-time Company Portal guidance when opening their first new request in each module. Completion is saved independently by user and module, so viewing Shipping guidance does not suppress Travel, People, or Finance guidance. Existing users receive the updated guidance version on their next first use of each module.
- [x] **Configurable support-function branding:** Uploaded Administration, People, Finance, and IT logos are used consistently on landing cards, the Switch Portal menu, and each in-portal service hub header. Built-in icons remain as accessible fallbacks if no custom logo is configured.
- [x] **Landing visual consistency:** The IT Team card uses the same Si-Ware navy status, logo-frame, and card treatment as the other Support Functions while retaining its SolarWinds label. Main App cards use a wider background-colour hover halo and soft shadow; the grid allows the effect to extend on every side without clipping.
- [x] **Responsive Users management:** Create User and Edit User dialogs use the shared portal dialog layer, remain within the viewport on mobile, and scroll internally when their content exceeds the screen height. The Create User flow includes selectable Company and Role fields.
- [x] **Verification and local deployment:** Production builds passed for these changes. The compiled application was copied to `company-portal-app`, restarted, and confirmed healthy at `http://localhost:3003`.

## Phase 11: Synology Recovery Backup Handoff (27 Sep 2026)

- [x] **Production topology confirmed:** The Company Portal production host is Ubuntu at `192.168.1.184`; the Synology NAS is `192.168.2.204`. Recovery backups are intended for the NAS shared-folder destination `//192.168.2.204/Si-Ware Apps/Company Portal`.
- [x] **Platform Administration controls:** The Database page includes Synology Recovery Backup controls for enablement, destination, daily backup time, retention, retention pruning, and an on-demand backup request. Runtime success/failure status is written by the host backup worker, not trusted from the browser.
- [x] **Backup method:** Each run creates a PostgreSQL logical `pg_dump` and synchronizes the Portal `/app/data` content to the NAS without deletion mirroring. Retention prunes only old PostgreSQL dumps and manifests; it never automatically deletes Portal data from the NAS.
- [x] **Ubuntu host automation prepared:** `scripts/install-synology-backup-ubuntu.sh` installs a systemd mount service and five-minute backup timer; `scripts/synology-company-portal-backup.sh` is the host worker. The one-time deployment must be performed on Ubuntu after confirming the host data-volume path and Docker database container name.
- [x] **Secret handling:** NAS credentials must remain outside the Portal database, browser storage, audit data, and backups. On Ubuntu they belong in the root-owned `/etc/company-portal/synology-credentials` file (mode `0600`); a future GUI credential-update feature requires a separate secured host-side service.
- [x] **Recovery history:** Synology Snapshot Replication is configured at the shared-folder level, so it can retain historical file states efficiently alongside the daily recovery backup. It is separate from the PostgreSQL-dump retention policy.

### Dark-Mode Landing Experience Refinement (27 Sep 2026)

- [x] **Premium dark visual system:** The landing page now uses layered deep-navy surfaces, subtle blue/cyan ambient lighting, softer section depth, and high-contrast typography while retaining Si-Ware branding.
- [x] **Interactive polish:** Support Function and Main App cards have clearer borders, richer dark surfaces, restrained glow treatment, and more visible hover/focus feedback. The Platform Administration shortcut, top-bar actions, account control, and feedback call-to-action use matching dark-mode states.
- [x] **Unified, formal landing hierarchy:** The landing title and the Support Functions/Main Apps headings use one solid Si-Ware blue (`#173f91`) in light mode and white in dark mode. This removes decorative heading gradients and keeps the hierarchy easy to scan.
- [x] **Shared icon and action pattern:** Support Function and Main App icon tiles use the same filled blue treatment with a restrained shadow. Action labels remain formal text links with clear arrows and hover contrast instead of decorative button pills; app logos retain padding so the tile colour remains visible.
- [x] **Discoverable release control:** The What’s New launcher has standard hover lift, press feedback, keyboard-focus outline, and a subtle sparkle motion. Its existing click action opens the releases dialog, while the landing top-bar and feedback launcher use matching light/dark hover states.
- [x] **Verification and local deployment:** Production build completed successfully. The compiled build was copied to `company-portal-app`, the container was restarted, and it passed its health check; `/landing` responds with its expected authentication redirect.

### Approval Authorization Coverage (27 Sep 2026)

- [x] **Supported approval modules:** Administration approvals apply to Shipping, Purchase, and Travel. Finance approvals apply to No-PO Reimbursement, Travel Reimbursement, and non-PO Invoice Payment. PO-backed Invoice Payment normally bypasses manager approval because Purchasing provides the approval path, but Finance Team or Full Access may optionally select an additional approver (see Phase 26). People requests currently have no defined approval workflow; IT requests remain in SolarWinds.
- [x] **Approval-link authorization:** Approve/reject actions use an HMAC-signed, 72-hour token bound to the request, action, and assigned Direct/Authorized Manager. The assigned manager must sign in afresh using the same email address; the server also checks the request is Awaiting Approval, has not already been decided, and records successful and denied attempts. Rejection requires a reason.
- [ ] **Required hardening:** The normal Portal status-update path must enforce manager approval server-side so a team user cannot manually transition an approval-required request from Awaiting Approval to In Progress without a recorded manager decision. This is required before describing approval authorization as complete. People approval policy must also be defined if People requests require approval.

## Phase 12: Portal Experience, Feedback Delivery, and Formal Email System (Completed - 28 Sep 2026)

- [x] **Unified portal chrome and landing visual language:**
  - The landing page and all portal shells use a coordinated Si-Ware light/dark visual system: deep navy and restrained blue/cyan ambient gradients in dark mode, with readable card layers, controls, borders, and focus states.
  - The top-bar logo is fixed at the true visual center, remains clickable to `/landing`, and keeps the existing icon set unchanged. The landing-page gradient is independent from the sidebar so portal branding does not visually bleed into navigation.
  - Collapsed sidebars use a frameless Home icon that returns to `/landing`; the full Si-Ware mark remains available in the centered top bar.
  - Breadcrumbs route to the active function's service hub (Administration, People, or Finance) rather than a generic dashboard.
- [x] **Per-function sidebar branding:**
  - Platform Administration -> Settings lets an administrator edit Brand Name and Brand Subtitle independently for Administration, People, and Finance.
  - Settings retain the legacy Administration name migration (`Admin Portal` becomes `Administration Team`) and are applied by `Sidebar.tsx` according to the active portal. Defaults are Administration Team, People Portal, and Finance Portal with the Si-Ware Systems subtitle.
- [x] **Request guidance and submission experience:**
  - `helpGuidance.ts`, `JourneyManual.tsx`, and `FirstRequestGuide.tsx` provide module-specific instructions, field notes, required-document reminders, and post-submission expectations for every supported function/module.
  - Guidance no longer tells users to update an existing request; it directs them to submit a new request and use comments only for follow-up information where appropriate.
  - Invoice Payment guidance was corrected to refer only to fields that exist in the form. Guidance panels retain readable emerald/blue contrast in dark mode.
  - A reusable `RequestSubmissionSuccess` toast appears after every successful request submission with the generated request ID and a My Requests follow-up route.
- [x] **Reliable feedback-survey delivery for every function:**
  - Completion/delivery transitions are handled by the authoritative server request-upsert route, not a best-effort browser fetch. This covers Administration, People, and Finance request modules even if the user navigates away or closes the tab.
  - `feedbackSurveyDelivery.ts` creates one server-persisted survey per request, honours per-function enablement/templates, sends through the owning function's SMTP account, and prevents duplicate sends. A pending survey is retained after a delivery error so the authenticated survey endpoint can retry it without creating a second survey.
  - The server response exposes a delivery outcome (`sent`, `skipped`, or `failed`); every survey mail carries `X-ARP-Request-ID` so the central email audit can tie delivery evidence to the request.
  - The browser-local feedback-survey simulation and duplicate request-detail fetch trigger were removed. The feedback card remains available after completion for in-portal feedback.
- [x] **Feedback survey page and email redesign:**
  - `/feedback-survey` uses the same Si-Ware navy/blue landing style, a high-contrast logo tile, request summary, accessible rating controls, explicit dark-mode form surfaces, and unified steel-blue outer border in both themes.
  - Feedback survey mail uses a formal Si-Ware header with a larger logo, structured completed-request summary, introductory panel, color-coded rating choices, clear comment call-to-action, and audit-linked delivery headers.
- [x] **Formal transactional email system:**
  - Request status, new-request, and comment notifications share the formal Si-Ware structure: larger branded logo, navy/blue header, structured request summary, clear primary action, professional spacing, and formal footer.
  - The same delivery-layer styling normalizes legacy approval templates for Administration, People, and Finance. Welcome, announcement, feedback-survey, and feedback-status emails use the same visual language and function-appropriate sender account.
  - New request, comment, and status notifications continue to use the existing `sendRequestUpdateEmail` routing, so their module determines the correct Administration, People, or Finance mailbox.
- [x] **Comment-only email attachments and secure portal links:**
  - Files attached to a comment are included as real attachments only on that comment's notification email; regular request attachments and unrelated notification emails are intentionally unchanged.
  - The browser sends only comment attachment IDs to the notification endpoint. The server resolves the files from `commentsStore`, validates base64 payloads, applies per-file (10 MB) and total (20 MB) email limits, and attaches only those stored files.
  - Comment emails list each attachment with an `Open <filename> in the portal` link. The new authenticated route `/api/requests/[id]/comments/attachments/[attachmentId]/open` verifies normal request access before serving the file inline, so an emailed link never bypasses function, requester, or CC visibility rules.
- [x] **Verification and local deployment:**
  - Production builds completed successfully after the portal, feedback, email, and comment-attachment changes (the project build intentionally skips type and lint validation).
  - Compiled `.next-dev` output was copied to `company-portal-app`, the container was restarted, and `http://localhost:3003/feedback-survey` returned HTTP 200 after the health check passed.

## Phase 13: Request Details, CC Traceability, Attachments, and Print Consistency (Completed - 28 Sep 2026)

- [x] **Unified request-detail attachments:**
  - The shared request detail page now detects attachment metadata by its persisted `{ id, name/fileName, url }` shape rather than relying on a fixed list of module field names. New form upload fields are therefore included automatically.
  - Raw attachment metadata (storage URLs, checksums, uploader data, and JSON) is suppressed from Request Details. Attachments are presented once in a dedicated **Attachments** card as hyperlinks using their actual filenames.
  - Attachments are grouped into **Attachments from Form** (retaining the source field label, such as Invitation Letter, Passport, or Supporting Document) and **Comment Attachments**.
  - Every comment attachment identifies the comment author and the parent comment's date/time in both the request detail page and printed summary.
- [x] **Print-summary parity for every request module:**
  - The central shared print renderer now uses one standardized Request Information order: Requester, Assigned To, Created, Last Updated, and a single combined **CC Recipients** field.
  - The primary request narrative appears once as the first standard label/value field in **Request Details**. It resolves `Description`, `requestDescription`, `Purpose of Trip`, or `Purpose` as applicable; Travel retains the exact **Purpose of Trip** label.
  - The same primary narrative keys are excluded from the remaining payload grid, preventing duplicate descriptions. Attachment metadata is likewise excluded from the payload grid and rendered once under grouped attachments.
  - Printed attachment groups use real file-name links, form-field labels, comment author/date/time, and file sizes. This applies to every module using the shared request detail/print route.
  - Finance Reimbursement print and on-screen expense tables show separate, correct **Invoice totals** and **Refund totals** by USD, EUR, and EGP; persisted totals remain a fallback for legacy data.
  - When a Finance printout includes the expense table, currency totals appear in its footer. Both print options omit the duplicate currency summaries from Request Details.
- [x] **CC recipients: unified display, attribution, and audit behavior:**
  - Shared request details, including Finance invoices, show **CC Recipients** beside **Assigned To**. Details and Comments use the same saved list and identify the form and Comments CC sources for each address. **Open Comments** leads to the existing permission-controlled editor.
  - Each portal’s All Requests, My Requests, Team Requests and module queues show a **CC recipients** count on each request row. Expand it to see the saved addresses and their sources. The HR Travel Letter detail page shows the letter’s own CC list.
  - The Request Details page separately explains provenance: form recipients are attributed to the requester, while Comment-added recipients record the actor and timestamp. Existing recipients without historical attribution are explicitly marked as legacy.
  - `EngineRequest.commentCcRecipients` persists email, actor name/email, and addition time. `updateAdminCc()` tracks additions/removals, preserves attribution for retained recipients, and sends a named audit action.
  - The request upsert API no longer writes false `request_edited` audit records for ordinary background synchronization. Explicit CC changes record `cc_recipients_updated`; the Audit Trail labels these as **CC Recipients updated** and ignores legacy sync-only edit noise.
  - The specialized HR Travel Letter detail page uses the same CC-attribution update path.
- [x] **Verification and local deployment:**
  - Production builds completed successfully after the shared request detail, print, CC, attachment, and audit updates (the configured build intentionally skips type and lint validation).
  - The compiled `.next-dev` output was deployed to `company-portal-app`; after restart the container was healthy and the portal feedback route returned HTTP 200.

## Phase 14: Finance SLA Visibility, Export Traceability, Native Google Sheets, and Mobile Refinement (Implemented - 28 Sep 2026)

- [x] **Finance SLA reminders are visible where Finance works:**
  - The Finance sidebar displays an amber/pulsing count badge beside **SLA Reminders**. The Finance dashboard displays a prominent, clickable SLA alert when open reminders exist.
  - Each Finance request-list table receives a full-width SLA notice immediately above the table without altering table columns or table width. The notice is scoped to the active queue: Finance All Requests sees all Finance reminders, while Reimbursement, Travel Reimbursement, and Invoices Payment see only their own module's reminders. It links directly to `/departments/finance/sla-reminders`.
  - The scheduler includes active **Full Access** users as the operational fallback when no dedicated Finance Team user exists, so reminders are not silently suppressed during roster setup.
- [x] **Request-thread reminder evidence:**
  - Each SLA event creates one idempotent system comment from **Finance SLA Monitor** in the affected request's Comments tab. The comment includes the working-day basis and calculated deadline.
  - SLA comments use a distinct amber card, monitor avatar, and **SLA reminder** badge so they cannot be mistaken for routine comments.
  - Existing persisted reminder records are backfilled with the request-thread comment exactly once; scheduler reruns do not duplicate comments, notifications, or reminder records.
- **People Team open-request SLA.** Platform Administration -> Settings -> People Team SLA controls the deadline (2-60 working days, default 4) and reminder (default day 3, always earlier than the deadline). The Cairo calendar counts Sunday through Thursday, starting after submission. The hourly worker covers People Team General Requests, HR Letters and HR Travel Letters. Drafts, terminal requests, Administration onboarding and contract renewals are outside this policy.
  - At the first working-day check on or after the reminder date, the worker records a request comment and a pending HR reminder. Email goes only to `human.resources@si-ware.com` through the People Team sender. A missing sender or failed delivery stays pending for retry on subsequent working-day checks while the request remains open. Existing reminders retain their recorded policy. HR reminder history is stored separately from Finance in `hr-sla-reminders.json`.
- [x] **Finance SLA email delivery:**
  - Each qualifying reminder sends one formal, actionable email exclusively to `ap@si-ware.com`. The email contains the request title/ID, module, requester, current status, SLA basis/day, deadline, and an authenticated direct link to `/departments/finance/requests/[id]`.
  - `data/finance-sla-reminders.json` persists `emailSentAt`; delivery is marked only after SMTP accepts the message. Failed delivery remains eligible for a later scheduler retry, while accepted deliveries are never resent.
  - Finance SLA email requires a dedicated Finance sending account and goes only to `ap@si-ware.com`. An open request with a recorded, undelivered reminder is retried at the hourly check on Cairo working days, including after the original reminder date. Completed, cancelled, rejected and delivered requests are skipped.
  - The shared transactional mailer supports dedicated Gmail App Password, Gmail OAuth2, Workspace SMTP relay and Amazon SES SMTP accounts. For HR and Finance, selecting an HTTP-only provider in the configuration test screen leaves transactional delivery unavailable until a supported sender is configured.
- [x] **Explicit SLA and export audit trail:**
  - Reminder records persist audit markers so Audit Trail receives one **Finance SLA reminder raised** System event and one **Finance SLA email delivered** Email event per reminder, including request context, deadline, recipient, Finance function, actor, and timestamp. Existing active reminders are backfilled once.
  - The common mail delivery layer accepts audit-title/context headers, allowing Finance SLA mail to appear as **Finance SLA reminder email** rather than an ambiguous generic message.
  - Every future request export is captured as **Request export** in the System Audit category with the authenticated actor, timestamp, export scope, modules, output type, and number of request rows. Historical downloads that predate this feature cannot be reconstructed.
  - Audit action names include `request_exported`, `finance_sla_reminder_raised`, and `finance_sla_email_delivered`. `serverAuditLog` continues to protect all records with the existing chained SHA-256 integrity evidence.
- [x] **Request export placement and formats:**
  - `RequestExportMenu` is injected immediately above request-list tables rather than the global top bar, keeping the control contextual and preserving all existing table dimensions.
  - Supported Administration, People, and Finance request-list routes export a normalized common column set plus module-prefixed payload columns. This makes combined All Requests exports unambiguous while preserving each module's fields.
  - CSV export remains available for Excel/Sheets compatibility. Browser-only clipboard/paste export was removed.
- [x] **Native Google Sheets export:**
  - **Create Google Sheet** posts the filtered table to a short-lived, single-use server job, starts the user-owned Google OAuth Sheets authorization flow, creates a spreadsheet through the Google Sheets API, writes the complete table, then redirects the browser directly to the created Sheet in the user's Google Drive. It never downloads an `.xlsx` file.
  - OAuth export jobs are stored temporarily in `data/google-sheets-exports.json`, bound to the initiating portal user, expire after 15 minutes, and are consumed when the callback is used. The job contains the export data only while Google authorization is in progress.
  - Required Google configuration: enable **Google Sheets API** in the Portal OAuth project and register `${NEXTAUTH_URL}/api/google-sheets/callback` (for local development, `http://localhost:3003/api/google-sheets/callback`). `GOOGLE_SHEETS_REDIRECT_URI` may override the derived callback address for production deployments.
  - The callback validates portal session and single-use state, exchanges the authorization code server-side, creates/writes the Google Sheet under the user's Google account, records the completed export in Audit Trail, and redirects to Google. Export data is bounded to 5,000 request rows, 300 columns, and 45,000 characters per cell.
- [x] **Responsive portal refinements:**
  - The global mobile top bar keeps every existing header action visible in a dedicated top row while placing the centered Si-Ware logo below it; no action icons are hidden on supported mobile widths.
  - Landing-page **Support Functions** and **What’s New** no longer overlap on mobile: the update control stacks beneath the heading on small screens and returns to its right-aligned desktop position from the `sm` breakpoint.
- [x] **Verification and local deployment:**
  - Production builds completed successfully after the SLA, audit, export, mobile, and Google Sheets changes (`npm run build`; the project configuration intentionally skips separate type/lint validation).
  - Compiled `.next-dev` output was copied to `company-portal-app`, the container was restarted, and it passed its health check. The secured Google Sheets export endpoint correctly rejects unauthenticated calls; the full Google creation flow requires the signed-in browser user to complete Google authorization.

## Phase 15: Unified Operational Request Queues (Completed - 28 Sep 2026)

- [x] **Shared Finance-style queue pattern:**
  - Added `OperationalPageHeader` and `OperationalStatusGrid` as reusable UI primitives. They provide the approved operational hierarchy: eyebrow/title/description/actions, compact status summaries, active-state indication, keyboard focus treatment, dark-mode contrast, and responsive six/seven-card grids.
  - Finance Travel Reimbursement, Invoice Payment, and General Reimbursement use the same status-summary system. People’s reusable General/All Request views, Administration Travel, Event, Purchase, Maintenance, HR, Shipping, Import, Export, and Administration All Requests now use the same visual language instead of module-specific card designs.
  - Administration and People request queues retain their module-specific fields and workflow behavior; the work standardizes presentation and navigation controls only.
- [x] **Formal queue toolbar and table surfaces:**
  - Request-list cards use one compact structure: search/status controls in the first row; contextual filters on the left and result count plus Export on the right in the second row. The table width, columns, sorting, and row actions are unchanged.
  - Request export uses an explicit `data-request-export-slot` target in supported queue toolbars. This makes Export appear once in the intended location and prevents the former duplicate/local-menu placement on Administration queues.
  - CC visibility remains available where users need it. In Administration team queues it is intentionally positioned beside the Company/queue filters on the left, while the live count and Export action remain aligned on the right, matching Finance.
  - Shipping queues retain carrier filters; Shipping Import additionally retains its import Type filter (Supplier Will Ship / Si-Ware Will Ship).
- [x] **Permissions and navigation consistency:**
  - `export_requests` is a role permission with an **Export Requests** label. The common export menu checks this permission, while Full Access roles retain export access.
  - System Notices is registered under Platform Administration rather than Administration, so the role editor and navigation no longer expose it in the wrong function.
- [x] **Interaction and responsive polish:**
  - The What’s New launcher has visible hover, press, and focus feedback in dark mode.
  - Queue headers, primary actions, status cards, filters, counters, and export controls remain usable at desktop and mobile breakpoints without hiding controls.
- [x] **Verification and local deployment:**
  - Production builds passed after the queue consistency and CC-placement changes (`npm run build`; project configuration intentionally skips separate type/lint validation).
  - To avoid Docker compiler-cache copy failures, only the production runtime build output (`server`, `static`, build ID, and manifests) was copied to `company-portal-app`; the container was restarted and confirmed healthy.

## Phase 16: Complete Queue Status Coverage and Strict Role Page Access (Implemented - 28 Sep 2026)

- [x] **Complete status summaries for Administration queues:**
  - **Administration All Requests** now has the same operational card set as the approved Finance pattern: Total Requests, New, Awaiting Approval, In Progress, Completed, and Cancelled. Each card filters the table and the Total card restores the full queue.
  - **Administration HR** now summarizes actual workflow status (Total, New, In Progress, Completed, Cancelled) instead of mixing request-type totals into status cards. Onboarding and Offboarding remain available through their table tabs.
  - Every other request-list module was audited. Each shows every status that belongs to its workflow: Finance and Travel include Awaiting Approval; Shipping includes In Customs and Delivered; Purchase/Event expose Delivered where it is their terminal workflow state; modules without an approval/cancellation state do not invent one.
- [x] **Central page registry is the permission authority:**
  - `permissionForPath()` now derives exact and dynamic page permissions from `pageRegistry.ts`, the same source that renders the role-editor checkboxes. This covers Administration, People, Finance, and Platform Administration routes consistently, including Portal Updates, Portal Feedback, and System Notices.
  - Nested module action/detail URLs retain their parent module-page permission where no separate Role checkbox exists. Dynamic request-detail routes resolve to their exact registered detail permission.
  - Sidebar visibility, middleware direct-URL protection, and dashboard/platform layouts all use the same `canAccessPath()` rule. An unchecked page is hidden from navigation and direct access redirects to `/unauthorized`.
  - Legacy broad fallbacks were removed: `settings`, `manage_users`, or similar operational permissions no longer make an unchecked Platform page visible. Full Access / `*` remains the deliberate, explicit all-pages exception.
- [x] **Role changes persist without silent restoration:**
  - `rolesStore` no longer auto-adds page permissions, request permissions, or module access to existing Finance Team, People Team, Requester, or Manager roles whenever roles are read. A saved unchecked permission remains unchecked.
  - The role editor's module synchronization now removes all linked child pages for Administration Shipping (main, new, import, export) and Administration HR (main, new, onboarding, offboarding) when its module is unchecked.
  - Role validation expectation: test with a user assigned to the restricted role. A **Full Access** user intentionally retains every page through the wildcard permission and is not a valid restricted-access test account. After a role save, affected users should refresh their session or sign out/in.
- [x] **Platform Administration navigation and System Notices retirement:**
  - The TopBar Platform Administration shield and Landing shortcut appear only if the user can access at least one permitted Platform Administration page. Its eligible route set includes Users, Roles, Settings, Notifications, Whatâ€™s New & Releases, Portal Feedback, Company Data, Audit Trail, and Database.
  - **System Notices is retired.** It is removed from role permissions, the Platform Administration sidebar, and platform-navigation eligibility. Existing `page:system-notices` grants are automatically removed when roles are read, and `/system/notices` permanently redirects to `/admin/portal-updates`.
  - No release data is lost or duplicated: `data/notices.json` is already the shared source for **Whatâ€™s New & Releases**. User feedback remains in `data/user-feedback.json`, and its notification-email links now open **Portal Feedback**.
- [x] **Verification:**
  - Repeated `npm run build` production compilation completed successfully after the queue and permission work (the project intentionally skips separate type/lint validation).
  - The changes are source-controlled locally and require the normal commit, push, and Ubuntu Docker deployment before the remote portal reflects them.

## Phase 17: Finance Access to Administration Travel (Implemented - 29 Sep 2026)

- [x] **Persistent cross-function Travel access:**
  - Finance Team is the designated processing audience for Administration Travel requests. Legacy Finance Team roles without module-access configuration are bootstrapped once with the **Travel** page, `travel` module visibility, and View All access, preventing the Travel page from opening with an empty request table.
  - The bootstrap never overwrites an explicit `readModules` selection. An administrator can still remove Travel in Roles and that saved decision remains authoritative.
  - The Travel queue now re-applies its request scope when the authenticated session's module grants change, preventing an initial session render from leaving a correctly authorized user with an empty table.

## Phase 18: Searchable Finance Cost Centers (Implemented - 29 Sep 2026)

- [x] **Reimbursement expense rows:**
  - Each Cost Center selector now uses the shared keyboard-accessible searchable selector. Users can type to filter cost-center names, select with mouse or keyboard, and retain the existing validation and compact table layout.

## Phase 19: Ubuntu Synology Backup Installer Compatibility (Implemented - 29 Sep 2026)

- [x] **Systemd mount path:**
  - The Ubuntu Synology installer now generates its CIFS mount unit with `/usr/bin/mount`, the location supplied by Ubuntu's merged `/usr` layout. This prevents systemd `status=203/EXEC` failures before any NAS authentication or network connection is attempted.
  - Production validation confirmed the NAS share is reachable through SMB. The protected Ubuntu credential file must use the exact Synology account name (`company portal`, with a space, for this deployment) and `domain=WORKGROUP`; no NAS credentials are committed to the repository.
  - Once the CIFS mount reports `active`, rerunning the installer creates the five-minute systemd timer. The Portal Database page then controls whether a daily recovery copy runs, its time, destination below the protected mount, and retention.

## Phase 20: Administration HR Queue Render Fix (Implemented - 29 Sep 2026)

- [x] **HR Onboarding and Offboarding routes:**
  - Restored the missing Lucide `Clock` import used by the In Progress status card. This removed the production `ReferenceError: Clock is not defined` that caused `/hr/onboarding` and `/hr/offboarding` to fall into the global page error boundary.

## Phase 21: Role Deletion Persistence (Implemented - 29 Sep 2026)

- [x] **No silent role recreation:**
  - Once `data/roles.json` exists, it is administrator-owned. Reading roles no longer recreates deleted Manager, Manager - BUCHI, Requester - Si-Ware, or Requester - BUCHI entries. Deleting a role in Platform Administration now persists after refresh and restart.
  - Default roles are still seeded only when the role store does not exist at all, preserving first-install behavior without overriding deliberate role administration.

## Phase 22: Administrator-Owned Roles Only (Implemented - 29 Sep 2026)

- [x] **No hardcoded role definitions or recovery seeding:**
  - `data/roles.json` is the sole source of roles. An absent or invalid store is initialized as an empty array; it never receives predefined Full Access, Administration, Manager, Requester, or Viewer roles.
  - Removed name-based permission/module upgrades so role names never imply access. Roles, permissions, module visibility, and company scope must be explicitly created or restored by a Platform Administrator.
  - Operational note: restore a verified backup containing at least one Platform Administrator role and a user assigned to it before relying on a rebuilt environment, otherwise no one will have permission to create the initial role.

## Phase 23: Function-Owned Request Links (Implemented - 29 Sep 2026)

- [x] **Email links preserve request function context:**
  - Added a single module-to-detail-route resolver. Finance request emails now open `/departments/finance/requests/[id]`; People request emails open `/departments/hr/requests/[id]`; Administration requests retain `/requests/[id]`.
  - Applied this routing to generic request updates, Finance SLA notices, approval emails, in-portal notifications, and shared My Requests links. A Finance or People request can no longer be opened from email or these shared entry points in the Administration Team shell.
  - Replaced internal module IDs in email with formal service labels. For example, `finance_reimbursement` is displayed as **General Reimbursement**.
  - Request-detail return navigation is resolved from one source map. Administration module queues, Finance reimbursement/travel/invoice/SLA/team queues, People general/letter/team queues, and Shipping import/export queues return to their exact originating page. Direct Finance and People detail links fall back to their own My Requests page rather than Administration.

## Phase 24: Historical Request Feedback (Implemented - 29 Sep 2026)

- [x] **Requester-owned feedback, including older requests:**
  - Removed the incorrect Administration Team role exclusion from the completed-request feedback card. A requester can rate their own completed or delivered Administration request even if it predates automated survey emails.
  - The server now verifies that the request exists, is complete, and belongs to the signed-in requester. This prevents a privileged user from submitting feedback for someone else's request while retaining the one-response-per-request rule.
  - Audited all functions: Administration, Finance, and People General/Letter use the shared request-detail feedback card. The specialised People HR Travel Letter detail now uses the same requester-only feedback policy and submission endpoint.
  - Restored **Feedback & Reports** to the Administration Team sidebar. Administration, Finance, and People Team navigation now each expose their function-scoped feedback reporting page when the role grants the corresponding permission.
  - Restored the **Active** status quick filter to the shared Finance and People All Requests queues. Active means New, Awaiting Approval, or In Progress; it excludes Completed, Delivered, and Cancelled requests.

## Phase 25: Function-Owned HR Request Queues (Implemented - 29 Sep 2026)

- [x] **Administration and People request boundaries:**
  - Administration HR onboarding and offboarding requests (`hr`) are Administration-owned workflows. They are no longer shared with the People function, so they cannot appear in People Team **All Requests**.
  - People Team All Requests is limited to its own service modules: General Requests (`hr_general`), HR Letters (`hr_letter`), and HR Travel Letters (`hr_travel_letter`).
  - The Administration HR routes (`/hr`, `/hr/onboarding`, and `/hr/offboarding`) remain Administration Team operational pages and are distinct from the People Team request pages under `/departments/hr`.

## Phase 26: Optional PO Invoice Approver (Implemented - 30 Sep 2026)

- [x] **Finance-controlled selection:** On a PO-backed Invoice Payment, Finance Team and Full Access users may select one approver from the portal user directory or enter an email address. The field is optional; leaving it blank preserves the normal PO flow without an additional approval step. The request API rejects unauthorized or invalid approver changes and locks the selection once approval starts or is recorded.
- [x] **Selected-approver workflow:** When a PO invoice is submitted with an approver, its required invoice attachment is saved before the request moves to Awaiting Approval. The existing signed Approve/Reject email is then sent to the selected address. The recipient must sign in with that same email to decide; approval advances the request to In Progress. Adding an approver while editing a New PO invoice starts the same workflow.
- [x] **Clear status and failure handling:** Request details identify the selected approver rather than a Direct Manager. If submission creates a request but saving or sending approval fails, the form shows the error and links to the created request instead of permitting a duplicate submission.
- [x] **Verification:** `npm run build` and `git diff --check` passed locally. The standalone `tsc --noEmit` check still reports pre-existing project-wide errors; the production build intentionally skips that separate validation.

## Phase 27: Durable Request Purge (Implemented - 30 Sep 2026)

- [x] **Prevent purged requests from reappearing:** Server-side request tombstones record IDs deleted through the request and database-admin APIs. Request synchronization and restore paths respect those IDs instead of importing an old browser or backup copy into the live queue again.
- [x] **Backup compatibility:** Tombstones are included with server data backups and restores so a restored environment preserves the deletion boundary. This does not delete unrelated user, role, or company data.

## Latest Runtime Update (5 Oct 2026): Proxy-Safe Email Decisions and Navigation Performance

- [x] **Public approval-login redirects:** Signed Approve and Reject routes use the configured public `NEXTAUTH_URL` / `AUTH_URL` origin instead of the incoming request host. This prevents Cloudflare Tunnel's internal `localhost:3003` origin from leaking into managers' browsers.
- [x] **Approval callback continuity after sign-in:** The login page passes the signed decision path through Auth.js using both the production-beta-compatible `callbackUrl` and current `redirectTo` options. As an OAuth-safe fallback, the browser temporarily stores only a validated, signed `/api/requests/:id/(approve|reject)?token=...&fresh=1` callback. If an OAuth provider returns the manager to `/landing`, the root client provider immediately resumes that one pending decision. The callback expires after ten minutes, is removed before credential-route navigation, and cannot target arbitrary paths or origins.
- [x] **Proxy-safe Auth.js redirects:** The Auth.js redirect callback rebuilds same-application destinations using the configured public origin, while rejecting destinations outside the internal or public portal origin. This preserves deep links through Cloudflare Tunnel without creating an open redirect.
- [x] **Hot server-store reads:** `requestStore`, `userStore`, and `rolesStore` retain their parsed in-memory data until their backing JSON file modification time changes. Writes refresh the cache immediately; another Next.js process sharing the data volume is detected on the next read. This removes repeated synchronous read-and-parse work from list, detail, session, and background-sync requests without weakening shared-volume consistency.
- [x] **Auth lookup burst control:** Database-first account lookups made by Auth.js are coalesced for concurrent requests and cached for five seconds per email. This eliminates repeated Prisma lookups from one page transition while limiting role or account-active-state propagation delay to a few seconds.
- [x] **Production Google OAuth recovery:** The Google button is backed by server-side provider registration, which requires non-empty `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` in the Docker Compose interpolation environment (`.env` for this deployment). `NEXT_PUBLIC_ENABLE_GOOGLE_AUTH` controls only whether the browser displays the button; it must not be treated as proof that the provider is configured. Verify with `curl -s https://adminhelpdesk.si-wareapps.com/api/auth/providers`, which must list both `google` and `credentials`.
- [x] **Tunnel recovery procedure:** A healthy app can still yield a public `502` when the Cloudflare Tunnel has a stale upstream connection. Verify locally through `http://127.0.0.1:3003/api/auth/providers`; if it returns providers while the public URL fails, run `docker compose restart tunnel` and retry the public endpoint. Never print OAuth secrets with `docker exec ... printenv`; rotate any secret accidentally exposed in a terminal, log, or chat transcript.
- [x] **Verification:** `git diff --check` passed. Targeted `tsc --noEmit` output contained no errors in the changed approval, authentication, login, or store files; unrelated project-wide type errors remain outside this work. Deploy with `docker compose --env-file .env.local up -d --build --force-recreate app`, then restart `tunnel`.

## Administration Email Notification Policy (Updated - 15 Oct 2026)

- [x] **Shared Administration mailbox:** For Administration-owned modules, `adminhelpdesk@si-ware.com` receives **New Request Added**, the read-only **Approval Mail CC** copy, and **Approval Decision** email. These three workflows are intentionally retained.
- [x] **Comments:** `adminhelpdesk@si-ware.com` is removed server-side from both To and CC before any request-comment email is sent. This is enforced in `/api/notifications/email`, so old browser tabs cannot reintroduce the mailbox. Other explicitly addressed recipients retain their normal delivery.
- [x] **Routine status updates:** Email goes to the requester and request-specific CC/Admin CC recipients. It does not automatically add the shared Administration mailbox, assigned user, manager, or all Administration users.
- [x] **Administration team members:** The portal does not automatically fan out routine request email to every Administration Team member. Individual members retain email when they are explicitly addressed—for example as requester, assignee, manager/approver, form CC/Admin CC recipient, announcement recipient, Full Access backup-alert recipient, or newly created portal user. In-app notifications remain available to the relevant team.
- [x] **Direct assignment exception:** When a request is assigned, email only the assigned individual (unless the assignment is to the actor themself); the shared mailbox and other Administration members do not receive that assignment email.

## Overall Satisfaction Feedback (Implemented - 13 Oct 2026)

- [x] **Two feedback paths are retained:** A requester may rate each completed/delivered request individually, or choose **Rate all completed requests** in **My Requests** for one overall satisfaction rating and optional comment. The two paths are mutually exclusive for every covered request.
- [x] **One response, clear coverage:** An overall response stores the exact completed request IDs it covers and the report displays those IDs. It is reported once as **All completed requests**; it does not clone the same rating onto every request or inflate response totals.
- [x] **No duplicate ratings:** Overall feedback clears the reminder only for request IDs included at submission time and prevents an individual rating for each of them. The detail-page control, inline API, automatic survey delivery, and previously emailed survey links all enforce that rule. Later completed requests remain eligible for either feedback path.
- [x] **Server-side safeguards:** The overall-feedback endpoint requires authentication, validates the 1-to-5 rating, accepts at most 200 request IDs, verifies requester ownership and completed/delivered status, rejects mixed-function submissions, honours the function's feedback setting, and prevents duplicate coverage.
- [x] **Server-side safeguards:** The overall-feedback endpoint requires authentication, validates the 1–5 rating, accepts at most 200 request IDs, verifies requester ownership and completed/delivered status, rejects mixed-function submissions, honours the function's feedback setting, and prevents duplicate coverage.
- [x] **Privacy and reporting:** Requesters can retrieve only their own submitted feedback to restore feedback state across devices. Function teams continue to receive their scoped report feed, including their own function's overall-satisfaction responses.

## Phase 28: Pre Paid Invoice Service and Separate SLA (Implemented - 30 Sep 2026)

- [x] **Service name and form:** The Finance Invoice Payment service is displayed as **Pre Paid Invoice** across navigation, queues, request details, exports, feedback, and email labels. The stored module key remains `finance_invoice_payment` for existing requests and integrations. Payment Terms was removed from the PO, Contract, and Other invoice-row tables and new submissions; older stored request data remains readable.
- [x] **Independent processing policy:** Platform Administration → Settings has a dedicated **Pre Paid Invoice SLA** card with an SLA working-day target and an earlier reminder working day. It defaults to 4/3 working days independently of the General and Travel Reimbursement Finance policy. The Pre Paid Invoice form note and hourly reminder scheduler read this policy; other Finance requests continue using the original Finance SLA settings. The reminder history identifies the policies separately.
- [x] **Validation and verification:** The settings API requires a 2–60 working-day SLA and a reminder day from 1 to the day before the deadline. `npm run build` and `git diff --check` passed locally. Deployment still requires the usual Ubuntu pull and app rebuild.

## Phase 29: Production Startup Reliability and Landing Accessibility (Implemented - 14 Oct 2026)

- [x] **Reliable application startup:** The Docker image already generates the Linux Prisma client during its build. `docker-entrypoint.sh` now reuses that generated client at runtime and only runs `prisma generate` if the client is genuinely missing. Prisma migrations still run on every deployment. This prevents a redundant, multi-minute generation step from holding port 3003 offline and causing a Cloudflare 502 after an application recreate.
- [x] **Landing-page Main Apps visibility:** Removed the desktop-only fixed viewport height and hidden overflow from `/landing`. The page now uses its existing natural minimum height and browser scrolling, so configured Main Apps remain reachable at normal 100% browser zoom when Support Function cards and Main App shortcuts exceed the available viewport height.
- [x] **Retired JSON-backup UI removed:** Platform Administration → Database no longer displays, polls, queues, or offers cleanup controls for the legacy attachment-heavy JSON scheduler. Its stale last-success timestamp and saved-file list can no longer be mistaken for the active recovery method. Download Backup and Restore remain available for portable on-demand archives; Synology Recovery Backup is the visible automated recovery control and history.
- [x] **Verification:** `git diff --check` passed. The production build compiled the updated landing page successfully; the repository configuration intentionally skips standalone TypeScript and lint validation during production builds.

## Phase 30: Guarded Synology Point-in-Time Recovery (Implemented - 15 Oct 2026)

- [x] **Complete recovery versions:** Each new verified Synology backup now includes a versioned, gzip-and-tar-validated portal-data archive as well as the separately validated PostgreSQL dump. The prior mutable `data/` mirror remains non-deleting for file safety, but is not used to claim historical point-in-time recovery. Matching archives, dumps, and manifests follow the configured retention period.
- [x] **Truthful history:** Existing v2 backup entries remain visible in Platform Administration, but are deliberately ineligible for live restore because they have no immutable historical attachment archive. Queue one new backup after deploying this version to create the first complete, restorable v3 point.
- [x] **Guarded live restore:** A Full Access or `restore_backups` administrator must reauthenticate, select a verified complete version, acknowledge the safeguard, and type the exact confirmation phrase. The browser queues only a JSON request; it never receives NAS credentials or Docker control.
- [x] **Host-only safety sequence:** The Ubuntu restore service locks out concurrent recovery work, creates and verifies a fresh Synology backup first, validates SHA-256, size, gzip, and tar integrity of both the selected and fresh points, then stops the app and restores the historical data and PostgreSQL dump. Any failure triggers automatic rollback to the fresh safety point; the app must pass its Docker health check before success is published.
- [x] **Ubuntu deployment:** Re-run `sudo ./scripts/install-synology-backup-ubuntu.sh` after pulling this release. It installs the guarded restore worker and a one-minute request timer alongside the existing five-minute backup timer. Verify with `systemctl list-timers 'company-portal-synology-*'`.

## Phase 31: Finance Printed Review Signatures (Implemented - 15 Oct 2026)

- Administration, Finance, and People request details, including HR Travel Letters, share **Print** and **Print with Attachments**. Both start with the Si-Ware header, request information, and request details. Pre Paid Invoice, General Reimbursement, and Travel Reimbursement include their invoice or expense table when applicable.
- **Print** lists attached files in the summary. **Print with Attachments** places form and comment attachments on separate pages after the summary, including authorized HR Travel Letter documents. The packet renders images and PDF pages and provides a named fallback link for unsupported or unavailable files.
- **Include signature lines** defaults on for Finance Team and Full Access users printing Finance requests. It adds blank **Reviewed by** and **Approved by** lines below the financial details.

## Phase 32: Secure Comment-Attachment Opening (Implemented - 15 Oct 2026)

- [x] **Authenticated file streaming:** Comment attachments no longer open their stored `data:` URL directly in a browser tab. The Comments tab uses the existing authenticated attachment-open endpoint instead, which verifies request access and streams the decoded file with its original MIME type.
- [x] **Finance compatibility:** This fixes blank new tabs for Finance PDF comment attachments while preserving Finance request-access boundaries. The same safe opening behavior applies consistently to every request function.

## Phase 33: Multi-Invoice Finance Attachments (Implemented - 15 Oct 2026)

- [x] **All Finance request forms:** Pre Paid Invoice, General Reimbursement, and Travel Reimbursement invoice selectors accept multiple files in one or more selections. The selected files are listed individually and can be removed before submission.
- [x] **Durable request record:** Every uploaded invoice is stored in `invoiceAttachments`; the first is also retained in each form's historic single-file field (`invoiceFile` or `supportingDocument`) for backward compatibility with old views, email, print, and restore data.
- [x] **Safe edits and visibility:** Editing Finance request fields preserves existing attachments. Invoice attachments are shown in the shared Attachments card with an `Invoice Attachments` label.

## Phase 34: Reliable Attachment Printing (Implemented - 15 Oct 2026)

- [x] **PDF pages in Print with Attachments:** The generated print window no longer embeds PDFs with the browser plugin, because Chrome can display the fallback link but leave the print page blank. PDF.js renders each authenticated PDF page to a print-safe image before the window opens.
- [x] **Safe fallback:** A PDF over 20 MB or over 50 pages is not rasterized in the browser; the print document shows the existing secure open link instead of a misleading empty page. Images remain embedded directly as before.

## Latest Runtime Update (19 Oct 2026): Faster Request Navigation and Reliable Synology Scheduling

- [x] **Faster request navigation:** The legacy browser-request migration is now explicitly one-time, so opening a dashboard no longer serially re-posts every cached request after its migration marker is set. Request details render the core request as soon as it is available, then load attachments, comments, settings, feedback, and user-name resolution independently. Detail API reads retrieve the requested record directly, while unchanged request-sync payloads no longer rewrite local storage or trigger needless browser re-renders.
- [x] **Correct feedback eligibility for staff requesters:** Requester-facing feedback checks explicitly retrieve the signed-in person's own responses, rather than a role-scoped function report feed. A user who is also a Finance/People/Administration team member or has Full Access can no longer be prompted to rate a request that they already rated.
- [x] **Responsive attachment printing:** Print with Attachments opens an explanatory preparation tab within the user click, returns focus to the request immediately, and yields between rendered PDF pages. The file heading and first preview page are kept together in print output by reserving space for both on one physical page.
- [x] **Daily, weekly, monthly, and yearly recovery schedules:** Platform Administration -> Database -> Synology Recovery Backup now lets an administrator select the frequency, time, weekly weekday, monthly day, and yearly month/day. The host worker considers a run due at or after the selected time/date and records the completed schedule period. It therefore does not rely on its five-minute systemd poll landing on the exact configured minute. Monthly and yearly dates safely clamp to the last valid day in short months.
- [x] **Portal-to-host confirmation:** Every schedule save has a version timestamp. The Ubuntu worker records the applied schedule version after reading it, and the portal shows whether its current configuration has been acknowledged by the host. Starting the backup service manually is sufficient to force this acknowledgement; it only creates a backup if the schedule is due or a backup was explicitly queued.
- [x] **Ubuntu deployment:** Keep the existing `company-portal-synology-backup.service` and `.timer`; replace only `/usr/local/sbin/company-portal-synology-backup` with the current `scripts/synology-company-portal-backup.sh`, validate it with `sudo bash -n`, then start the service once to acknowledge the new configuration. The confirmed live portal-data path is `/home/docker-machine/admin-helpdesk-data`.
- [x] **Verification:** `npm.cmd run build` and `git diff --check` passed locally. Run the Bash syntax check on Ubuntu because the local Windows environment cannot execute the script reliably through WSL.

## Latest Finance Ownership and Public Email-Link Update (24 Oct 2026)

- [x] **Finance work is claimed through status changes, not a default assignee:** New Finance requests (General Reimbursement, Travel Reimbursement, and Pre Paid Invoice) are saved unassigned even if a legacy Finance default assignee remains configured. When an active Finance Team member changes a request to `in_progress`, the server assigns that member. When an active Finance Team member changes it to `completed`, the server transfers the assignment to that completing member. The server derives the assignee from the authenticated session, never from browser-supplied assignment fields.
- [x] **Assignment audit evidence:** Every automatic Finance reassignment writes a chained server-audit entry (`request_auto_assigned`) with the authenticated actor, prior and new assignee, and the triggering status transition. The request status history remains the authoritative timeline of status changes.
- [x] **Public email links:** Transactional links use the configured public `NEXTAUTH_URL` / `AUTH_URL` origin (`https://adminhelpdesk.si-wareapps.com` in production), rather than Docker's internal `localhost:3003` origin. This applies to request action links and comment-attachment "Open in the portal" links, so recipients can open them from mobile devices and external networks after deployment.
- [x] **Finance comment-email policy:** `ap@si-ware.com` is stripped server-side from both To and CC for every request-comment email, just as `adminhelpdesk@si-ware.com` is for Administration comments. It continues to receive Finance new-request, approval, approval-decision, and SLA reminder emails. Comment notifications continue to go to the requester and any explicitly configured request CC recipients.

## Contract Renewals — People Team (Implemented — 06 Dec 2026)

- [x] **Required employees only:** People Team → Contract Renewals lists and processes only Google Workspace Directory users whose configurable `Contract_Renewal_Required` field is true. Suspended users are excluded from cycle creation and notices; renewal-required users with no manager remain visible for People Team follow-up and never receive a notice.
- [x] **Directory sync and cycles:** The server syncs the configured Google Directory custom schema into `data/contract-renewals.json`, derives annual renewal cycles from Last Renewal Date or Start Date, uses Cairo calendar dates with month-end clamping, and records missed-before-portal, scheduled, notice, and overdue states idempotently.
- The working window is 09:00–17:00 Africa/Cairo, Sunday–Thursday. The scheduler runs at 09:00 and 15:00 and syncs Directory at each run. It uses a timer for the next scheduled run and a persisted slot to avoid repeated automatic processing after restarts. Startup catches up only the latest due slot during that working window. Automatic live mail and manual live retries are deferred or blocked outside working hours; saved manager decisions are picked up at the next run. It refreshes cycles, processes due notices and HR follow-ups, and marks overdue cycles. Live email uses the People Team mailbox. With `NOTIFICATIONS_DRY_RUN=true` or a configured `NOTIFICATIONS_REDIRECT_TO`, manual and scheduled batch previews write only a Dry Run delivery audit entry. Email and bell delivery require live mode. Previewed stages remain eligible for a later live run while due.
- [x] **Google access configuration:** Directory access is exclusively through a domain-wide-delegated service account configured by `GOOGLE_SA_KEY_JSON` or `GOOGLE_SA_KEY_FILE` and `GOOGLE_ADMIN_SUBJECT`. No key is stored in source control. Read-only operation needs only `admin.directory.user.readonly`; write-back is disabled until the write scope is approved and `GOOGLE_WRITEBACK_ENABLED=true`.
- [x] **RBAC and UI** — People Team roles need the Contract Renewals page permission, and renewal writes also require `update_status`. Full Access can use the page and API. Use **Sync directory** to refresh Directory data on demand and **Run delivery** to process due notices on demand. The automatic schedule includes both operations.
- Live renewal reminders and outcome emails copy active members of the Si-Ware People Team role. The portal looks up membership at send time and records the CC list in the notification audit. A recipient already in To receives one copy. Personal tests remain exclusive to Marwan. In People Team → Contract Renewals, Notifications defaults to Awaiting decision. Approved, rejected and signed renewals leave that default queue while remaining available through status filters and Decisions. Historical personal decisions stay labeled in Decisions. A directory employee’s live queue status follows the live cycle. Both tabs support department/manager filters, inclusive date ranges, employee/date sorting, direction controls, search, and filter reset. Reminder date filtering includes actual sent dates in Cairo or planned dates. Awaiting manager counts live notice deliveries. Records refresh every 30 seconds and on focus. Notification history and the audit are preserved. Decisions lists completed approvals and rejections with employee search, department/manager sorting, decision filters, comments, decision times, and HR follow-up. Decision outcome emails open the Decisions tab.
- The delivery queue shows Employee ID in its own column, the employee's start and last renewal dates, contract end, and all three planned notice dates. The Notification audit tab shows email recipients, HR copies and delivery results, newest first, ten per page. Clear test logs removes visible personal-test and dry-run email entries across all pages after confirmation. Live deliveries, retries and renewal decisions retain their history.
- To record a live approval for a cycle with an existing personal decision, pass both the exact `--retire-test` and `--approve` selections for that employee in one reconciliation. The command archives the simulation and records a fresh HR decision awaiting signing in one write. Simulated signing dates stay in the audit. The wrapper uses the checked-out script in the app container.
- The contract end is the final covered calendar day. Count the configured term in months from the last renewal (or the start date for a first contract), then subtract one day. A 12-month term starting 2026-01-01 ends 2026-12-31. The portal converts existing cycles on read and persists the corrected ends on the next store write. Overdue status begins the day after contract end.
- For onboarding existing approvals, deploy the current app and use `bash scripts/reconcile-contract-renewals.sh` on the Compose host. Pass `--actor EMAIL`, repeatable `--approve YYYY-MM-DD=ID,ID` groups keyed by cycle start, and optional `--retire-test ID=DECISION@UTC_TIMESTAMP` entries. The default previews each change. A leading `--apply` briefly stops the app, revalidates the batch, backs up the original store, applies it in one write, and restarts the app. HR-recorded approvals open signing follow-up and retain the operator and timestamp in Decisions. They skip the manager outcome announcement and remain eligible for normal HR signing reminders. Retiring a personal decision preserves its details in the audit.
- New cycles default to a first notice nine months after the cycle starts and reminders seven and ten calendar days after the planned first notice. Weekend adjustment defaults to moving Friday and Saturday notices to Sunday. Existing cycles retain their planned manager notice dates and delivery history.
- HR can sort the queue by Manager or Department and pause an employee's scheduled and manual batch reminders using Delivery. This preference survives directory syncs and applies across cycles. Switching back to Automatic makes due notices eligible on the next Sunday–Thursday run.
- Only `marwan.elafifi@si-ware.com` can run the personal delivery test. It targets that account's bell and email. In Notifications, Add test employee collects a unique employee ID, name, department, start date and optional last renewal. Manual records are stored separately from Directory sync, live jobs and Google writeback. HR can delete a manual employee from Notifications or delete just its decision in Decisions to test again. Delivery audit entries remain available. One personal test immediately sends all three manager emails and bell alerts for one manually added test employee to Marwan, using the stored contract and reminder dates. The latest manual employee test decision appears for HR on the Decisions tab, with filters for Test approved and Test rejected. Test deliveries appear on Notifications. Starting a new test for that cycle supersedes its previous links. The three emails share one test decision. The signed Approve and Reject links use the travel approval sign-in flow and a confirmation form. Approval accepts an optional comment and rejection requires a reason. Confirming a test sends the corresponding sample HR outcome only to Marwan. The post-decision screen shows the employee, actor, note for the People Team or rejection reason, and the notification delivery status. The personal test uses the live confirmation layout and outcome heading, identifies the tester as the only test recipient, and links to Decisions. Live confirmations identify the People Team as the audience. Reopening a decided employee link displays the stored result. Live decisions record the manager, time, and reason in Contract Renewals, stop reminders, and email the configured HR recipients. For each approved live cycle, HR uses Contract signed / renewed and must enter the signing/renewal date. Completion requires GOOGLE_WRITEBACK_ENABLED=true and Google service-account write permissions. The server records a pending operation, writes and reads back the Google field, then saves the portal Last Renewal Date, closes the cycle, and creates the next cycle. Failures remain pending with a retry using the same date. Completed rows show the renewal date, HR actor and completion timestamp in Africa/Cairo. Approved personal tests offer Test contract signed / renewed, allowing Marwan to save a simulated signing date, completion timestamp, and actor in the test record. This test action is restricted to Marwan and leaves the live cycle, employee dates, and Google Directory untouched. Older portal-only saved renewals require Google confirmation to show as complete. At server startup the portal withdraws legacy dry-run bell entries for other known recipients using the matching cycle and stage in the email audit. Each user's next inbox poll also removes matching entries from their browser cache. The renewal audit remains available to HR.

- Delivery recovery uses durable attempts, last-attempt timestamps, and retry times. Failed live notices, decision emails, escalations, and HR reminders receive up to three application-level automatic attempts, with failures retried at the next 09:00 or 15:00 workday run. The SMTP helper retains its transport retries. Sent records are idempotent, and concurrent sends share a per-process delivery guard. Pending deliveries are kept for review. Failed notices are shown in Renewal alerts with a manual retry action, which requires live mode and working hours. Paused, superseded, decided, and resolved follow-ups are checked before retry.
- Manager emails identify the First, Second, and Third Notification and address the manager by name when available. **Action Required** shows the decision deadline and the calendar days remaining. The third email identifies itself as final. For live notices, the decision deadline is three calendar days after the later of the scheduled third-notice date and actual delivery date. Pending manager links close after that deadline. Personal test emails use the tester's name and the planned dates.
- Unanswered renewals escalate to HR on the first workday after the decision deadline. If the final notice never sends, escalation is due on the first workday after the contract ends. If the manager changes, the current manager can receive a new final notice while the cycle remains eligible. A paused cycle is excluded from escalation.
- Drag the handle at the edge of a Notifications table column heading to resize it. **Clear test logs** clears personal test and dry-run entries from the audit. Live delivery and decision history stay available.
- Approved and rejected live renewals still awaiting HR completion receive one HR action reminder seven calendar days before contract end. Friday/Saturday due dates move back to Thursday, preserving at least a week of planned notice. Late catch-up runs process overdue reminders on the next workday. Sent reminders are audited and create HR bell alerts. Signing or rejection closure stops the corresponding follow-up.
- Rejected renewals have a Close rejected renewal action requiring final HR action and effective date. The portal records closure timestamp, actor, and audit entry, and changes the cycle to closed_not_renewed. Marwan can rehearse rejection closure on his personal test without changing live records.
- Production defaults to live delivery. Explicit dry-run or redirect settings still enable a silent batch preview. On Ubuntu set NOTIFICATIONS_DRY_RUN=false and clear NOTIFICATIONS_REDIRECT_TO in the app environment, then recreate the app container. Personal test mail continues to target Marwan only.
- The employee under review is excluded from all contract renewal email and bell recipients, including manager and HR roles, configured HR recipients, Full Access bell alerts, retries, and personal tests. Delivery checks the employee's primary address, synced Google aliases and plus-address variants. New personal tests use fictional manual employee records. An employee listed as their own manager receives no reminder or decision link.

## People Team Status-Change Ownership (Implemented — 06 Dec 2026)

- [x] **People work is claimed through status changes:** When an active People Team member changes the status of a People-owned request, the server assigns that request to the authenticated team member. This applies to People General (`hr_general`), HR Letter (`hr_letter`), and HR Travel Letter (`hr_travel_letter`) requests, for every real status transition.
- [x] **Server-authoritative assignment:** The assignee is resolved from the signed-in session and active user record in `POST /api/requests`; it is never accepted from browser-supplied assignment fields. The existing `request_auto_assigned` audit event records the actor, prior assignee, new assignee, and status transition.

## Administration SLA Reminders (24 Oct 2026)

- [x] Administration-owned requests have an independently configurable calendar-day reminder threshold in Platform Administration → Settings, defaulting to **7 days**. Approval-required requests begin their timer after recorded approval; all other Administration requests begin at submission.
- [x] Open requests reaching that threshold create one durable Administration SLA reminder, visible at **Administration Team → SLA Reminders**, delivered to `adminhelpdesk@si-ware.com`, and sent as an in-app notification to active Administration Team and Full Access users.
- [x] Administration SLA reminders are operational-only: they never create a request-thread comment or user-facing SLA note. Completed, cancelled, delivered, and rejected requests are excluded. Reminder history is included in backups and its creation/email delivery is recorded in the chained server Audit Trail.
- [x] **Administration dashboard uses real SLA attention, not a generic ageing rule:** its headline, workload table, team analysis, drill-down, and SLA policy view source attention from active Administration SLA reminder records. Long-running Shipping customs work remains visible as workload without being labelled overdue merely because of its age.
- [x] **Operational dashboard flow:** a visible attention state links directly to the Administration SLA reminder queue when action is required; otherwise it confirms that no follow-up is open. The oldest-open list presents request age as operational context and reserves attention colour for genuine SLA reminders. Finance and People dashboard behaviour remains unchanged.
- [x] **Strict internal audience:** Administration SLA reminders, their queue, dashboard/link cues, module-queue notices, request-detail banner, API response, and in-app notifications are visible only to active Administration Team members (including configured Administration Team variants) and Full Access users. Notification reads re-check the holder's current role, so former team members cannot retain a stored reminder after access changes. They remain unavailable to requesters and every other function.
- [x] **Role-controlled reminder page:** Administration SLA Reminders now appears in the Administration section of Platform Administration â†’ Roles as a page permission. It can be enabled or removed for Administration Team roles and Administration Team variants; removing it also stops that role's server-delivered in-app reminders and SLA cues. Full Access remains permanently authorized, while the permission cannot be granted to other functions or requester roles.
- [x] **Recovery coverage:** Administration SLA reminder history (`admin-sla-reminders.json`) and the Roles configuration that controls its page permission (`roles.json`) are both in the shared on-demand and scheduled backup/restore allow-list. Platform Administration â†’ Database explicitly lists Administration SLA Reminder History alongside the Finance history, so the coverage is visible before a recovery operation.
- [x] **Live-volume recovery guard:** Before a Synology backup or restore proceeds, the host worker now resolves Docker's live `/app/data` bind mount and requires it to match `APP_DATA_PATH`. A stale service configuration therefore fails safely instead of creating a successful-looking backup of an unused folder or restoring into one.
- [x] **Protected host recovery:** Each new Synology recovery point also stores an exact source snapshot and an AES-256-GPG encrypted archive of production `.env` files and `/etc/company-portal` configuration. The encryption key is generated only on Ubuntu at `/etc/company-portal/recovery-config.key` with root-only permissions; it is excluded from both Git and Synology. `company-portal-synology-restore-host-config` decrypts a verified selected archive into a root-only staging directory for deliberate host rebuild recovery.
- [x] **Shell-safe Synology service configuration:** `/etc/company-portal/synology-backup.env` now quotes every value, including the Synology destination containing `Company Portal`. The same file can therefore be consumed safely by both systemd and a deliberate shell-sourced manual recovery run.
- [x] **Staff-visible reminder cues:** open Administration SLA reminders are highlighted in Administration All Requests and display an actionable SLA attention banner in the corresponding request detail. These cues use the persisted reminder record rather than request age.
- [x] **Module-queue coverage:** each Administration module queue displays the same linked SLA attention notice for its own open reminder records, including General, Travel, Maintenance, Purchase, Event, Shipping, and HR. The notice is scoped by module and never marks normal long-running Shipping work merely by age.

## Phase 35: Permission-Scoped Smart Search (Implemented - 25 Oct 2026)

- [x] **Scope â€” every request-list experience:** the matcher is active in Administration All Requests, My Requests, Team Requests, General, HR, Maintenance, Purchase, Event, Travel, Shipping, Shipping Sending, Shipping Receiving, Finance General Reimbursement, Finance Travel Reimbursement, and Finance Pre Paid Invoice. It therefore serves Administration, Finance, People, Full Access, requesters, CC recipients, and permitted module users through the same search behaviour rather than a Finance- or Administration-only implementation.
- [x] **Word-aware matching semantics:** `searchTerms()` breaks the entered query into distinct normalized words. `textMatchesSearch()` requires every entered word to occur somewhere in the same request record, but words may be distributed across fields. For example, `Nahla BUCHI`, `ADM-GEN-2026-10-0011`, `USD 1250`, and `Ahmed supplier` can match requester/company, ID, amount/currency, or assignee/form data respectively. Matching remains case-insensitive and whitespace-insensitive for IDs and numbers.
- [x] **Complete request-field index:** `getSearchableRecordText()` safely traverses all human-readable primitive values in an `EngineRequest`, including request ID, title, module, current status, requester ID/name/email, company, assignee ID/name/email, request-specific and comment CC recipients, status/comment activity history, and every current or future dynamic payload field. This removes the fragile per-module allow-list; Finance amounts, currencies, PO numbers, cost centres, suppliers, descriptions, managers, and row values are automatically indexed along with fields from all other modules.
- [x] **Shipping row coverage:** `recordsMatchSearch()` combines the visible shipping table row and its underlying request before applying the all-word rule. Tracking details, carrier, destination, direction-specific fields, and the full request payload therefore remain searchable in Shipping, Sending, and Receiving queues.
- [x] **Attachment filename search:** request-form attachments from `attachmentStore` and comment attachments from `commentsStore` are searched by file name. A search for either `invoice.pdf` or `invoice` returns the owning request when authorized. File contents, base64 payloads, and storage paths are never copied into the search index or sent to the browser.
- [x] **Comment and file lookup:** `useCommentSearch()` remains debounced by 300 ms. Its `GET /api/requests/comments/search?q=` endpoint now returns the union of comment-text matches, comment-attachment-name matches, and request-attachment-name matches. The client receives only matching request IDs, never comment text, attachment metadata, paths, or file bytes from this search call.
- [x] **Server-enforced confidentiality:** `getVisibleRequestIds()` in `src/lib/requestAccess.ts` is the server-side authorization gate for search and request subresources. It applies Full Access, function ownership/shared-module rules, `read`/`read_own`, explicit `readAllModules`, BUCHI company boundaries, requester identity, and CC-recipient access before a result is released. The existing attachment/comment access gate now uses this same company-aware scope.
- [x] **No identifier or count side-channel:** both `GET /api/requests/comments/search` and `POST /api/requests/comments/batch` require a signed-in session and intersect their results with `getVisibleRequestIds()`. Requests that a user cannot open do not appear in search results and do not return a comment count, even if a browser manually submits their request ID.
- [x] **Performance and page size:** Administration All Requests retains a 50-row page size. `useCommentCounts()` now keys its cache by the actual request IDs, cancels obsolete requests during rapid pagination/filtering, and fetches counts only for the 50 rows currently displayed rather than all organization requests. Previously visited rows are served from the in-memory count cache.
- [x] **UX copy and implementation files:** every affected request queue now identifies that it can search all fields, form details, emails, comments, and file names; Finance copy explicitly calls out amounts and currencies. Core implementation is in `src/lib/utils.ts`, `src/lib/requestAccess.ts`, `src/lib/commentsStore.ts`, `src/hooks/useCommentCounts.ts`, and the comments search/count API routes. All affected list pages call `requestMatchesSearch()` or `recordsMatchSearch()`.
- [x] **Verification and release:** `git diff --check` and `npm.cmd run build` passed. A standalone `npx tsc --noEmit` remains blocked by pre-existing project-wide route and form type errors outside this change; the production build compiles this release successfully. Deploy by pulling commit `da2b5eb` or newer and rebuilding the `app` service.

## Phase 36: Production Performance Baseline and Guardrails (Verified - 25 Oct 2026)

- [x] **Root cause of the prolonged restart/502 incident:** `docker-entrypoint.sh` repairs ownership of the live `/app/data` bind mount before Node starts. The prior local legacy JSON backup archive directory had grown to approximately **15 GB**, so recursive ownership repair delayed port binding and made Docker health checks fail. Cloudflare then correctly reported a 502/1033 because no healthy application upstream was available.
- [x] **Live-data cleanup and safe recovery boundary:** after successful verified Synology recovery points were created, the obsolete local `data/backups` history was removed. The live application data mount reduced from approximately **16 GB** to **436 MB**; attachments account for approximately **373 MB**. Current production recovery remains Synology's verified data archive, PostgreSQL dump, source snapshot, and encrypted host-configuration archiveâ€”not the retired JSON snapshots.
- [x] **Startup safeguards:** `.next-dev` is never recursively `chown`ed at runtime; the Docker image assigns its ownership during build. Prisma generation is skipped at boot when the generated Linux client is present. The entrypoint continues to repair ownership only for the real host data mount, wait for PostgreSQL, apply safe Prisma migrations, and then bind the app on port 3003.
- [x] **Measured healthy baseline:** after cleanup, `company-portal-app` used approximately **0.01% CPU / 243 MiB RAM**, PostgreSQL approximately **0.00% CPU / 38 MiB RAM**, and `GET http://127.0.0.1:3003/api/health` returned **200 in about 12 ms**. The same health call through Cloudflare returned **200 in about 665 ms**, which is expected public tunnel/network overhead rather than an application or database bottleneck.
- [x] **How to interpret future delays:** slow local health indicates the app, database, CPU, memory, or disk; fast local health combined with a slow public response indicates the Cloudflare tunnel or network; a healthy health endpoint with one slow screen indicates page-specific browser/API work. Use `docker stats --no-stream company-portal-app company-portal-db`, local/public health curls, and `docker compose logs --since=30m app` from the repository directory to isolate the layer.
- [x] **Request-list guardrail:** Administration All Requests is paged at 50 rows. It no longer asks `/api/requests/comments/batch` for every organization request (627 were observed); it asks only for the 50 visible rows, caches prior pages by their actual IDs, and aborts superseded requests during rapid pagination/filter changes. This prevents a needless Cloudflare round trip and keeps comment badges accurate when two pages have the same row count.
- [x] **Validation:** the affected production build passed after the request-list optimization and again after the secured all-function search release. Deployment remains `git pull`, `docker compose --env-file .env up -d --build --force-recreate app`, `docker compose ps`, then the local health curl.

## Phase 37: Sunday–Thursday SLA Working Calendar (Implemented - 25 Oct 2026)

- [x] **One working-week rule:** Administration, People Team and Finance open-request SLA reminders calculate working days in `Africa/Cairo` from Sunday through Thursday. Friday and Saturday are excluded from both the reminder count and the due-date calculation; the starting submission/approval date is not itself counted.
- All three workers skip Friday and Saturday in Cairo, including delivery retries. When the worker resumes, it raises any missed reminder for a still-open, eligible request once, even if there was no earlier reminder record. Existing deadlines and per-portal email audiences apply.
- [x] **Administration aligned with Finance:** the Administration scheduler now waits for the configured number of working days after submission or recorded approval, rather than elapsed 24-hour calendar days. Its email, in-app notification, settings control, SLA page, and audit detail explicitly describe the Friday/Saturday exclusion.
- [x] **Correct live cutover with audit preservation:** legacy calendar-day Administration reminder records and their audit entries are retained for evidence, but are no longer shown as active SLA attention or delivered as in-app notifications. A new `working_days` record is issued, audited, and emailed only when the request reaches the real working-day threshold. This prevents a request that was flagged early under the retired calendar rule from remaining incorrectly highlighted.
- [x] **Visible Finance confirmation:** the Finance SLA reminder page now explicitly states its Sunday–Thursday calendar, matching its existing scheduler behaviour. For example, a Pre Paid Invoice submitted Tuesday 20 Oct reaches working day 2 on Thursday 22 Oct, skips Friday/Saturday, and reaches working day 3 on Sunday 25 Oct.

## File uploads across the portals (9 December 2026)

Use `FileDropArea` around each attachment field and its file picker, with one native file input per area. Desktop drops use the same change handler as browsing. Multiple-file fields append attachments across selections. Single-file fields accept one file per drop and keep the current selection when a drop is invalid.

Request and task comments stage dropped files until the user posts the comment. The request composer also accepts drops on its text area. People General and HR Letter inherit the shared General Request upload fields.

## Request workflows and portal access (15 December 2026)

- **Duplicate Request** appears in My Requests for the requester's own submitted Purchase, Event, Maintenance, Shipping, Travel, and General requests. It prefills the new form, clears the title and attachments, and requires a different title. Onboarding and offboarding are excluded. The existing New Request entry point keeps its usual defaults.
- Request visibility and write permissions are checked separately in `src/lib/requestAccess.ts` and `src/lib/requestWritePolicy.ts`. Comment edits and deletes enforce request access and the relevant author or moderator permission. Recycle bin records follow the caller's request visibility.
- Pre Paid Invoice, General Reimbursement, Travel Reimbursement, Administration Travel, and Shipping use drafts to upload required documents before they enter the queue. Attachment upload and deletion check request permissions. Request and comment previews serve allowed inline file types and download other types as attachments.
- Finance request details and attachments lock after approval starts. The Pre Paid Invoice queue displays separate totals per currency.
- Linked HR Travel Letters use dedicated routes for the passport and invitation. These routes check access to the letter and verify the documents belong to its linked Travel request.
- Delegated user managers have role assignment limits. Password changes revoke sessions. Temporary credentials are limited to account setup until the password changes. Keep the runtime user store outside Git. Initialize an empty installation using `scripts/bootstrap-owner.cjs` as described in [README.md](README.md).
- Renewal history lives in `data/contract-renewals.json`. The full application-data backup captures this file. The portal's JSON backup inventory currently omits it. An unreadable renewal store blocks writes until the store can be read.

### Ubuntu release and verification

- Pull the release with `git pull --ff-only` and rebuild the app with `docker compose up -d --build app`. Existing production data uses the `/app/data` bind mount and a persistent PostgreSQL volume. The app applies Prisma migrations at startup, including `20261215000000_credential_session_revocation`. Check `docker compose ps app` and `docker compose logs --tail=100 app` after the rebuild.
- `node --test tests/*.test.mjs tests/*.cjs` passed all 57 regression tests with local fixtures and mocked delivery. Run `npx tsc --noEmit` independently when checking types because the Next.js build ignores TypeScript diagnostics.

## Request status changes (17 December 2026)

- Portal agents with `update_status` permission can move requests through their applicable operational statuses before manager approval. A manual status change preserves the manager decision history. The signed approve and reject links require the request to be in `awaiting_approval`.
- Request lists and detail pages use `updateStatus()` in `src/services/engineService.ts`. It posts `operation: "update_status"` with the request ID, previous status, and target status. The server applies the change to the saved record and checks request visibility and permissions. A stale status produces a conflict, and an ordinary edit cannot overwrite a newer status.
- The server attempts approval email delivery after saving a transition into `awaiting_approval`. The automatic send and **Resend Approval Email** share `src/lib/requestApprovalEmail.ts`. The existing manager validation, templates, signed links, and decision routes apply. If delivery fails after the status is saved, the portal reports both outcomes so the agent can resend the email.
- The server handles status notifications, completion surveys, and linked HR Travel Letter creation. Request lists show the new status after the server confirms the save.
- All 57 regression tests passed. Focused checks covered the six approval email templates, status permissions, stale edits, notification recipients, and completion surveys using mocked delivery.

## Finance Missing Documents

- Finance staff can set a submitted Pre Paid Invoice, General Reimbursement, or Travel Reimbursement request to **Missing Documents**. Finance lists the missing items in **Comments**. The status sends an **Action required** email and portal notification to the requester, with a link to the Comments tab.
- Finance SLA reminders and reporting exclude the Cairo working days spent in **Missing Documents**. The SLA resumes when the requester adds a file in Comments or Finance changes the status. A requester attachment restores the prior workflow status. A text-only comment leaves the SLA paused.
- The portal, activity history, notifications, and exports display **Missing Documents**. Stored requests and status history use the existing `required_documents` code.

### Finance status order and approval

- Finance displays statuses in the order **New**, **Missing Documents**, **Awaiting Approval**, **In Progress**, **Completed**, **Cancelled**.
- **Missing Documents** is available to Finance staff for all three request types, including requests that skip approval.
- **Awaiting Approval** appears in a request’s status menu only when that request requires approval. The server applies the same eligibility rule to manual status changes and approval emails.
- **General Reimbursement** without a PO goes to the Direct Manager. **Travel Reimbursement** goes to the Authorized Manager.
- **Pre Paid Invoice** requests of type **Contract** or **Other** go to the Direct Manager. A **PO** invoice goes to its Selected Approver when a valid approver email is present.

## Contract renewal confirmation (30 December 2026)

- After HR submits the signing date, the decision shows **Awaiting Google Directory confirmation** until the portal reads back the same date. HR can retry with the saved date.
- The decision shows one error identifying the failed step. The portal distinguishes an employee record read failure, a write failure, a read-back failure, and a different or missing date in the read-back.
