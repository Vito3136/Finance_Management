# Finance Management — System Architecture & Technical Documentation

> **Document Version:** 1.0.0  
> **Target Audience:** Large Language Models (LLMs), AI Agents, and Software Engineers.  
> **Application Type:** Progressive Web Application (PWA) / Single Page Application (SPA).  
> **Author & Owner:** Vito Ditrani  
> **Deployment Target:** GitHub Pages (`https://vito3136.github.io/Finance_Management/`).  
> **Backend Infrastructure:** Supabase (PostgreSQL, Auth, Row Level Security, Edge Functions with Deno & Resend API).

---

## 1. Executive Summary & Product Vision

**Finance Management** is a high-performance, mobile-first Progressive Web Application designed with native iOS look-and-feel (Apple Human Interface Guidelines). The application serves as a unified financial hub providing:

1. **Gestione Spese (Expense Management Mode):** Tracking salary credits, supplementary incomes, day-to-day categorized expenses, automated FIFO budget allocation (handled vs. unhandled expenses), cumulative savings tracking, and historical career salary growth (RAL - *Retribuzione Annua Lorda*).
2. **Gestione Investimenti (Investment Management Mode):** Tracking incoming bank transfers to brokerage/investment accounts, asset allocations (ETFs, stocks, funds), portfolio movements (fees, dividends, interest), highlighted yield metrics, and available liquidity.
3. **Advanced Biometric Security:** Native Apple Face ID / Touch ID login powered by **passkeys (WebAuthn) verified server-side by Supabase Auth**. No password, key or token is ever stored on the device for Face ID.
4. **Active Threat Mitigation:** Real-time 24-hour lockout mechanism on brute-force attempts and automated security alert dispatching to the owner via Supabase Edge Functions and the Resend API.
5. **Full Offline & Demo Simulation:** Complete in-memory mock database with an embedded query builder replicating Supabase behavior for zero-backend offline evaluation.
6. **Bilingual Internationalization (i18n):** Real-time client-side switching between Italian (`it`) and English (`en`).

---

## 2. High-Level System Architecture

```mermaid
graph TD
    User["📱 User (Mobile Browser / PWA)"] --> UI["UI Layer (HTML5 / Vanilla CSS3 / Phosphor Icons / Chart.js)"]
    
    subgraph Client Application ["Client Layer (ES Modules)"]
        UI --> Main["js/main.js (Core Controller & State Machine)"]
        Main --> I18n["js/translations.js (Bilingual Dictionary)"]
        Main --> FaceID["js/faceid.js (Passkey / WebAuthn ceremonies)"]
        Main --> Demo["js/demo_data.js (In-Memory Mock DB & Query Builder)"]
        Main --> SWReg["sw.js (Service Worker & Cache Storage)"]
    end

    subgraph Backend Infrastructure ["Cloud & Backend Services (Supabase)"]
        Main -->|Supabase JS 2.119.2 Client| Auth["Supabase Auth (JWT, Sessions & Passkey verification)"]
        Main -->|PostgREST + RLS| DB[(PostgreSQL Database)]
        Main -->|Edge Function Invocation| EdgeFunc["Edge Function: security-alert (Deno)"]
        EdgeFunc -->|REST API| Resend["Resend API (Email Alerts)"]
    end
```

---

## 3. Repository File Structure & Module Directory

```
Finance_Management/
├── index.html                           # Single-page DOM structure, view containers, modals, SVG icons
├── manifest.json                        # PWA standalone manifest, icons, theme colors
├── sw.js                                # Service Worker: cache storage, network-first strategy, cache busting
├── icon.png                             # Application icon (192x192 & 512x512)
├── css/
│   └── style.css                        # Complete iOS Design System, Dark/Light modes, animations
├── js/
│   ├── main.js                          # Core application logic, event orchestrator, state management
│   ├── faceid.js                        # Face ID via Supabase passkeys (WebAuthn ceremonies, no stored secrets)
│   ├── access_history.js                # Sign-in history modal (rendering and device labels)
│   ├── translations.js                  # Internationalization dictionary (Italian & English)
│   └── demo_data.js                     # Mock fixtures and in-memory Supabase Query Builder
├── vendor/                              # Pinned third-party libraries served same-origin (see vendor/README.md)
│   ├── supabase-js-2.119.2/
│   ├── chart.js-4.6.2/
│   └── phosphor-icons-2.1.2/
└── supabase/
    ├── expense_suggestions.sql          # DDL & RLS policy for expense suggestions
    ├── movement_suggestions.sql         # DDL & RLS policy for investment movement suggestions
    ├── ral_history.sql                  # DDL & RLS policy for gross salary increases history
    ├── security_logs.sql                # DDL & RLS policy for intrusion/lockout tracking
    ├── access_logs.sql                  # Sign-in history: trigger on Supabase Auth, get_access_history() RPC
    ├── security_checks.sql              # Read-only RLS / access audit queries + global logout statement
    └── functions/
        └── security-alert/
            └── index.ts                 # Deno serverless edge function for security email alerts
```

---

## 4. Module Specifications & Responsibilities

### 4.1. `index.html`
- **Role:** Master document and declarative structure of all application views and dialogs.
- **Key Sections:**
  - **Splash Screen (`#splash-screen`):** Transient screen preventing flash of unauthenticated content.
  - **Login Screen (`#login-screen`):** Email/password credentials, Face ID quick-login button, privacy toggle, and demo mode trigger.
  - **Modals (`.custom-modal`):**
    - `#faceid-setup-modal`: Post-login prompt to activate hardware biometrics.
    - `#security-alert-modal`: Critical security intrusion warning display.
    - `#add-salary-modal`: Salary deposit form with monthly auto-suggestion chip.
    - `#add-various-modal`: Supplementary accreditation form.
    - `#add-expense-modal`: Expense entry form with dynamic chip suggestions.
    - `#add-bonifico-modal`: Bank transfer to investment portfolio form.
    - `#add-investimento-modal`: Investment purchase form with single last-used-asset chip.
    - `#add-movimento-modal`: Investment movements/fees/dividends form with custom chips.
    - `#suggestions-modal`: Expense suggestion manager (add/delete chips).
    - `#movement-suggestions-modal`: Movement suggestion manager (add/delete chips).
    - `#ral-modal`: Gross salary progression manager (add/delete RAL increments).
  - **Top Navigation Bar (`nav.top-bar`):** Hamburger menu trigger, dynamic view title (`#app-title`), and global mode switch button (`#toggle-mode-btn`).
  - **Side Drawer Menu (`#side-menu`):** View routing, language switch (IT/EN), privacy mode toggle, Face ID toggle, scoped suggestion managers, and logout.
  - **Main View Containers (`.mode-container`):**
    - `#home-container`: Expense dashboard (remaining spendable balance, action buttons, recent transactions).
    - `#salary-container`: Salary credit archives with edit/delete triggers.
    - `#various-container`: Supplementary income records.
    - `#expense-container`: Complete expense history with monthly filter selector.
    - `#statistics-container`: Financial statistics with segment toggle (Counters vs. Interactive Charts).
    - `#investment-container`: Investment portfolio dashboard (total transfers, invested sum, liquidity, highlights).
    - `#investment-transfers-container`: History of incoming transfers to the portfolio.
    - `#investments-container`: Holdings list.
    - `#investment-movements-container`: Movement and dividend transactions.

### 4.2. `css/style.css`
- **Design Philosophy:** Native Apple iOS aesthetic.
- **Theming & Color Palettes:**
  - Light mode: Surface `#ffffff`, background `#f0f2f5`, primary text `#1c1c1e`.
  - Dark mode (`prefers-color-scheme: dark`): Surface `#1c1c1e`, background `#000000`, primary text `#ffffff`.
  - Accent colors:
    - Expense / Primary: `#007aff` (iOS System Blue).
    - Salary / Positive Flow: `#61bb61` / `#34c759` (iOS System Green).
    - Investment / Assets: `#5856d6` (iOS Purple).
    - Movements / Transactions: `#FF9500` (iOS Orange).
    - Gross Salary / RAL: `#AF52DE` (iOS Magenta/Purple).
    - Danger / Critical: `#ff3b30` (iOS Red).
- **Responsive Architecture:** Mobile-constrained max-width (`480px` / `600px` for dialogs), dynamic safe-area insets (`env(safe-area-inset-top)` / `bottom`), CSS custom properties, and smooth touch-optimized transitions (`-webkit-tap-highlight-color: transparent`).

### 4.3. `js/main.js`
- **Role:** Central application controller, reactive state store, and database client wrapper.
- **Global Architecture Highlights:**
  - `state`: Monolithic reactive state tracking user sessions, current views, active filters, loaded lists, suggestion caches, and Chart.js instances.
  - `DOM`: Pre-cached dictionary of element references for high-speed DOM manipulation.
  - `VIEWS_CONFIG` & `GLOBAL_MODE_CONFIG`: Declarative routing registries mapping views to titles, containers, and mode contexts.
  - Supabase Transparent Proxy: Automatic routing of DB queries to `createDemoQueryBuilder` when `state.isDemo` is active.

### 4.4. `js/faceid.js`
- **Role:** Face ID / Touch ID sign-in using **Supabase Auth passkeys** (beta API, `auth.passkey.*`, enabled with `auth: { experimental: { passkey: true } }`).
- **Security model:**
  - The private key lives in the iCloud Keychain (Secure Enclave); Supabase stores only the public key.
  - Challenges are generated, stored (single use, 5-minute expiry) and verified by Supabase Auth. A successful verification returns a regular, revocable Supabase session — exactly like `signInWithPassword`.
  - Discoverable credentials: no email and no `allowCredentials` are needed; iOS offers the site's passkey.
  - The client forces `userVerification: "required"` and `authenticatorAttachment: "platform"`.
  - The only local value is `faceid_hint` (`"1"` or absent): a non-secret UI hint that shows the login button. It is re-synced from the server (`auth.passkey.list()`) after every sign-in, so Safari and the Home Screen PWA (separate storage on iOS) converge after one login.
- **iOS gesture handling:** WebAuthn options are fetched ahead of time (`prepareFaceIdSignIn` / `prepareFaceIdRegistration`) and refreshed every 3.5 minutes and on `visibilitychange`, so the tap calls `navigator.credentials.get/create` immediately and Safari opens Face ID without losing user activation.
- **Migration:** on startup `migrateLegacyFaceId()` deletes the legacy keys `faceid_cred_id`, `faceid_bundle`, `faceid_email` (old encrypted-password vault) and the next password login shows the re-enrolment prompt.
- See section 10 for the full flow and setup.

### 4.5. `js/demo_data.js`
- **Role:** Complete mock environment allowing fully functional local testing without network connectivity or a Supabase backend.
- **Features:**
  - `getInitialDemoData()`: Generates dynamic dates relative to current month/year for realistic charts.
  - `createDemoQueryBuilder(getStore, table)`: Implements a fluent Promise-based builder supporting `.select()`, `.insert()`, `.update()`, `.delete()`, `.eq()`, `.order()`, and `.limit()`.

### 4.6. `js/translations.js`
- **Role:** Fully isolated dictionary providing comprehensive bilingual support (`it` and `en`) for every user-facing label, prompt, error, chart title, and notification.

### 4.7. `sw.js`
- **Role:** Progressive Web App Service Worker.
- **Strategy:** Network-First with automatic Cache Fallback, **only for same-origin `GET` requests** (app shell and `vendor/`). Supabase API calls (data, auth, passkeys) bypass the service worker cache entirely, so authenticated financial data is never written to Cache Storage.
- **Lifecycle:** Calls `self.skipWaiting()` on install and `self.clients.claim()` on activate with automatic cache purging of obsolete version tags.

---

## 5. Database Schema & Supabase Architecture

The database runs on PostgreSQL managed by Supabase. Every table has Row Level Security (RLS) enabled to ensure strict tenant isolation (`auth.uid() = user_id`).

```mermaid
erDiagram
    USERS ||--o{ SALARY_CREDITS : owns
    USERS ||--o{ VARIOUS_ACCREDITATIONS : owns
    USERS ||--o{ EXPENSES : owns
    USERS ||--o{ EXPENSE_SUGGESTIONS : owns
    USERS ||--o{ INVESTMENT_TRANSFERS : owns
    USERS ||--o{ INVESTMENTS : owns
    USERS ||--o{ INVESTMENT_MOVEMENTS : owns
    USERS ||--o{ MOVEMENT_SUGGESTIONS : owns
    USERS ||--o{ RAL_HISTORY : owns
    SECURITY_LOGS }o--|| USERS : references

    SALARY_CREDITS {
        uuid id PK
        uuid user_id FK
        numeric total_amount
        numeric spendable_amount
        date credit_date
        text description
        timestamp created_at
    }

    VARIOUS_ACCREDITATIONS {
        uuid id PK
        uuid user_id FK
        numeric total_amount
        numeric spendable_amount
        date credit_date
        text description
        timestamp created_at
    }

    EXPENSES {
        uuid id PK
        uuid user_id FK
        numeric amount
        date expense_date
        text description
        boolean is_handled
        timestamp created_at
    }

    EXPENSE_SUGGESTIONS {
        uuid id PK
        uuid user_id FK
        text text
        timestamp created_at
    }

    INVESTMENT_TRANSFERS {
        uuid id PK
        uuid user_id FK
        numeric amount
        date date
        timestamp created_at
    }

    INVESTMENTS {
        uuid id PK
        uuid user_id FK
        numeric amount
        date date
        text description
        timestamp created_at
    }

    INVESTMENT_MOVEMENTS {
        uuid id PK
        uuid user_id FK
        numeric amount
        date date
        text description
        boolean is_highlighted
        timestamp created_at
    }

    MOVEMENT_SUGGESTIONS {
        uuid id PK
        uuid user_id FK
        text text
        timestamp created_at
    }

    RAL_HISTORY {
        uuid id PK
        uuid user_id FK
        date effective_date
        numeric amount
        text note
        timestamp created_at
    }

    SECURITY_LOGS {
        uuid id PK
        text attempted_email
        int failed_count
        boolean is_locked
        text user_agent
        timestamp created_at
    }
```

### Table Specifications:

| Table Name | Primary Purpose | Key Fields | RLS Policy |
| :--- | :--- | :--- | :--- |
| `salary_credits` | Monthly wages and payroll receipts | `total_amount`, `spendable_amount`, `credit_date`, `description` | `auth.uid() = user_id` |
| `various_accreditations` | Secondary income, refunds, monetary gifts | `total_amount`, `spendable_amount`, `credit_date`, `description` | `auth.uid() = user_id` |
| `expenses` | Routine living expenses | `amount`, `expense_date`, `description`, `is_handled` | `auth.uid() = user_id` |
| `expense_suggestions` | Quick-fill chip options for expense descriptions | `text` | `auth.uid() = user_id` |
| `investment_transfers` | Liquidity transfers from checking to investment | `amount`, `date` | `auth.uid() = user_id` |
| `investments` | Asset acquisitions (ETFs, shares, bonds) | `amount`, `date`, `description` | `auth.uid() = user_id` |
| `investment_movements` | Brokerage movements (trading fees, dividends) | `amount`, `date`, `description`, `is_highlighted` | `auth.uid() = user_id` |
| `movement_suggestions` | Quick-fill chip options for movement descriptions | `text` | `auth.uid() = user_id` |
| `ral_history` | Career gross annual salary progression | `effective_date`, `amount`, `note` | `auth.uid() = user_id` |
| `security_logs` | Audit trail for failed password attempts | `attempted_email`, `failed_count`, `is_locked`, `user_agent`, `ip` | `anon` insert, read via `get_access_history()` |
| `access_logs` | Successful sign-ins (written by a database trigger) | `session_id`, `method`, `ip`, `user_agent` | No direct access, read via `get_access_history()` |

---

## 6. Critical Algorithms & Business Logic

### 6.1. FIFO Ledger Synchronization (`syncLedgerStatus`)
The application implements an automated FIFO (First-In, First-Out) budget allocation algorithm:
1. Calculates `totalSpendable = sum(salary_credits.spendable_amount) + sum(various_accreditations.spendable_amount)`.
2. Queries all `expenses` ordered chronologically: `ORDER BY expense_date ASC, created_at ASC`.
3. Iterates over expenses:
   - If `currentBudget >= expense.amount`: Marks `is_handled = true` and decrements `currentBudget -= expense.amount`.
   - If `currentBudget < expense.amount`: Marks `is_handled = false` (expense marked as pending/unhandled).
4. Persists any state differences to the database and recalculates balance summaries.

### 6.2. Financial Aggregation Mathematics
- **Rimanenti da Spendere (Remaining Spendable):**
  $$\text{Remaining} = \sum (\text{Spendable Incomes}) - \sum (\text{Handled Expenses})$$
- **Risparmi Accumulati (Total Accumulated Savings):**
  $$\text{Savings} = \sum (\text{Total Income} - \text{Spendable Income})$$
- **Liquidità Investimenti (Available Investment Cash):**
  $$\text{Liquidity} = \sum (\text{Transfers}) - \sum (\text{Investments}) + \sum (\text{Movements})$$

### 6.3. The 5 Interactive Statistical Charts (Chart.js)
When the user switches to the **Grafici** tab in the Statistics section:
1. **Incasso Netto Annuale Reply:** Bar chart showing aggregate net income from salary credits per calendar year.
2. **Evoluzione RAL Lorda:** Line chart depicting contractually registered gross annual salary raises (`ral_history`), equipped with an interactive modal to add/edit/delete increments.
3. **Confronto RAL Lorda vs Netta:** Grouped comparative bar chart visualizing the gap between annual gross salary and actual net take-home pay.
4. **Cashflow Mensile (Entrate vs Spese):** Monthly delta comparing total inflows against outflows.
5. **Patrimonio & Risparmio Cumulato:** Area chart charting the compound trajectory of accumulated savings over time.

### 6.4. Dynamic Suggestion Engines
- **Expense Suggestions:** Loaded from database/cache; styled with iOS Blue active state; configurable via modal.
- **Salary Suggestion:** Automatically detects the current month from system time or the form's date picker and generates a single capitalized chip (e.g. `OTTOBRE` / `OCTOBER`).
- **Investment Movements Suggestions:** Scoped strictly to the investment mode; styled in iOS Orange; configurable via `#movement-suggestions-modal`.
- **Investments Suggestion:** Inspects the user's latest recorded investment purchase and outputs a single chip with that exact description for rapid re-purchases (e.g., recurring ETF DCA).

### 6.5. 24-Hour Security Lockout & Threat Alerting
```mermaid
sequenceDiagram
    autonumber
    actor Client as Client / User
    participant App as Application Core
    participant Sec as Security Controller
    participant Cloud as Cloud Security Service
    actor Owner as Administrator

    Client->>App: Submits password credentials
    alt Invalid Credentials (Attempt 1)
        App->>Sec: Record failed attempt & evaluate policy
        Sec->>Cloud: Dispatch threat warning alert
        Cloud-->>Owner: Alert email delivered
        App-->>Client: Display attempt 1/2 warning
    else Consecutive Failure (Attempt 2)
        App->>Sec: Enforce 24h lockout policy
        Sec->>Cloud: Dispatch emergency lockout alert
        Cloud-->>Owner: Immediate intrusion notification
        App-->>Client: Password login disabled (24h countdown)
        Note over App,Client: Biometric Face ID remains authenticated for the owner
    end
```

---

## 7. State Management Lifecycle

The application operates as a reactive single-page state machine managed inside `js/main.js`:

```javascript
const state = {
    isDemo: false,                          // Toggle for in-memory mock environment
    demoData: null,                         // In-memory relational store
    globalMode: 'expense',                  // 'expense' or 'investment'
    currentLanguage: 'it',                  // 'it' or 'en'
    views: {
        expense: 'home',                    // Current active view in expense mode
        investment: 'investment'            // Current active view in investment mode
    },
    isMenuOpen: false,                      // Side menu drawer state
    user: null,                             // Authenticated Supabase user object
    totalRemaining: 0,                      // Computed remaining balance
    expenseViewMode: 'all',                 // 'all' or 'month'
    expenseSelectedMonth: '',               // 'YYYY-MM' filter
    hideValues: false,                      // Privacy blur toggle
    listEditModes: { ... },                 // Delete/edit icon toggles for lists
    editContext: { active: false, ... },    // Context for editing existing transactions
    expenseSuggestions: [],                 // Loaded expense chips
    movementSuggestions: [],                // Loaded movement chips
    lastInvestmentDescription: '',          // Description of most recent investment
    statTab: 'counters',                    // 'counters' or 'charts'
    ralHistory: [],                         // Gross salary increments list
    charts: { ... }                         // Instantiated Chart.js instances
};
```

---

## 8. Deployment, Maintenance & PWA Versioning Protocol

### 8.1. GitHub Pages Hosting
- Assets must be linked using **relative paths** (`./` instead of `/`) because the application is hosted under a GitHub repository sub-path (`/Finance_Management/`).

### 8.2. Cache Busting & Service Worker Updates
When releasing updates:
1. Increment the query parameter version across scripts and stylesheets in `index.html`:
   ```html
   <link rel="stylesheet" href="./css/style.css?v=59">
   <script src="./js/main.js?v=59" type="module"></script>
   ```
2. Increment the cache identifier in `sw.js`:
   ```javascript
   const CACHE_NAME = 'finance-app-v59';
   ```
3. Commit and push changes to `main`. The service worker will automatically fetch the new version, purge old cache stores on activate, and claim clients.

---

## 9. Security & Access Rules for LLMs / Collaborators

1. **Owner Data Privacy:** Maintain strict user data privacy. Never log, hardcode, or disclose administrator email addresses, passwords, or personal credentials.
2. **Face ID Integrity:** Never store passwords, tokens or keys on the device for biometric login. Face ID must always go through a server-verified passkey ceremony (`js/faceid.js`). Never put the Supabase service role key (or any other secret) in client code or in the repository.
5. **No external scripts:** Third-party code is served from `vendor/` with pinned versions. Do not add CDN `<script>`/`<link>` tags; the Content-Security-Policy in `index.html` (`script-src 'self'`) will block them.
3. **Preserve Demo Mode:** Any modification to database queries must also be mirrored in `js/demo_data.js` so offline demonstration functionality never breaks.
4. **Bilingual Requirement:** Every new UI string must be registered in both `it` and `en` blocks in `js/translations.js`.


---

## 10. Face ID with Server-Verified Passkeys

### 10.1. Flow

```mermaid
sequenceDiagram
    participant U as User (iPhone)
    participant App as PWA (js/faceid.js)
    participant iOS as iCloud Keychain / Face ID
    participant SA as Supabase Auth

    Note over App,SA: Enrolment (user already signed in with password)
    App->>SA: passkey.startRegistration() (prefetched)
    SA-->>App: challenge_id + creation options
    U->>App: Tap "Attiva Face ID" / menu toggle
    App->>iOS: navigator.credentials.create()
    iOS-->>App: attestation (public key)
    App->>SA: passkey.verifyRegistration()
    SA-->>App: passkey stored server-side

    Note over App,SA: Sign-in (no session)
    App->>SA: passkey.startAuthentication() (prefetched on login screen)
    SA-->>App: challenge_id + request options (no allowCredentials)
    U->>App: Tap "Accedi con Face ID"
    App->>iOS: navigator.credentials.get()
    iOS-->>App: signed assertion
    App->>SA: passkey.verifyAuthentication()
    SA-->>App: Supabase session (revocable)
```

### 10.2. UX rules
- **Login button** is shown when the device has a platform authenticator and `faceid_hint` is set.
- **Post-login prompt** (`#faceid-setup-modal`) appears after a password login when the server reports **no passkey** for the account (and the user has not tapped "Non ora" in this session). After the migration it shows the re-enrolment text (`faceid_modal_desc_reenroll`).
- **Menu toggle** reflects the server state. Enabling it registers a passkey (no password prompt). Disabling it deletes **all** passkeys of the account on the server.
- If sign-in returns `webauthn_credential_not_found`, the app calls `PublicKeyCredential.signalUnknownCredential()` (where supported) so iOS removes the orphaned passkey (e.g. one created by the legacy implementation). The button stays visible because another valid passkey may exist.
- Passkey sign-in is exempt from the password lockout (section 6.5), as before.

### 10.3. Supabase configuration (Dashboard → Authentication → Passkeys)
- **Enable passkeys.**
- **RP ID:** `vito3136.github.io` — bare host, no scheme or path. Changing it later invalidates every passkey.
- **Allowed origins:** `https://vito3136.github.io` (add `http://localhost:<port>` only for local testing).
- Passkeys are an experimental Supabase Auth feature (beta since May 2026). Passkey sign-in is `aal1` (it does not count as MFA).

### 10.4. Known limitation: shared origin
GitHub Pages serves every project of the account from the same origin `https://vito3136.github.io`. Any other project published there can read this app's `localStorage` (including the Supabase session) and can start WebAuthn ceremonies for the same RP ID. A dedicated custom domain would isolate the app, but passkeys are bound to the RP ID: moving domain requires re-enrolling Face ID.

### 10.5. Content-Security-Policy
Set via `<meta http-equiv="Content-Security-Policy">` in `index.html` (GitHub Pages cannot set headers): scripts, fonts and styles from `'self'` only (`'unsafe-inline'` allowed for styles because of inline `style=""` attributes), network only to the Supabase project. `frame-ancestors` cannot be set via `<meta>`.

---

## 11. Sign-in History ("Cronologia accessi")

Menu item available in both modes. It lists the latest 100 successful sign-ins and 100 failed attempts with method (Face ID / password), date and time, IP, device, browser and session status.

- **Successful sign-ins** are written by the database: the trigger `log_successful_access` on `auth.mfa_amr_claims` copies method, IP and user agent into `public.access_logs`. Clients can neither write nor read that table. An error in the trigger never blocks the sign-in. Rows survive logout.
- **Failed attempts** are reported by the app into `public.security_logs`; the server sets IP and time. `anon` may only `INSERT` four columns. These rows are indicative: attempts made outside the app are not recorded, and anyone holding the public key can send fake ones.
- **Reading** goes only through `get_access_history()`, restricted to `auth.uid()`. Failed attempts made with another email are shown only while the project has a single user; with more users, each sees only those on their own email.
- **Demo mode** uses `getDemoAccessHistory()` in `js/demo_data.js`.
- History starts when `supabase/access_logs.sql` is applied; earlier sign-ins cannot be reconstructed.
