# MandiLens — Agricultural Market Intelligence, Collective Selling & Digital Warehouse Platform

MandiLens is a full-stack, mobile-first agricultural market intelligence web application designed for small and marginal farmers, Farmer Producer Organizations (FPOs), agricultural buyers, and warehouse operators in **Maharashtra, India**.

---

## Key Capabilities & Modules

1. **Nearby Mandis & Net Profit Calculator (`/mandis`)**
   - Compares Maharashtra APMC mandis (**Pune Market Yard, Lasalgaon, Baramati, Ahmednagar**) and simulated direct buyers using distance-based transport rates (`Own Vehicle`, `Mini-Truck`, `Shared FPO Truck`), Hamali, Tolai, and Adat/Mandi fees.
   - Ranks options by **Highest Net Take-Home**, **Nearest Distance**, or **Highest Headline Price**.
   - Highlights Net Take-Home vs Headline Price and provides `Listen` voice readout.

2. **Farmer Groups & Collective Selling (`/groups`)**
   - Discover nearby village groups, filter by crop, create new groups, join with pledged quintals, inspect solo vs shared FPO truck savings, view transparent member payout split (summing to 100%), and **Publish Combined Lot for Buyer Bids** directly to Live Bidding.

3. **Live Bidding & Bargaining (`/bidding`)**
   - Real-time Server-Sent Events (SSE) updates for incoming bids and counter-offers.
   - Compare bids against reference mandi prices, send counter-offers with negotiation history, decline bids, or accept a bid (transaction-safe backend lock + automatic order creation in Trade Tracker).

4. **Trade & Payment Tracker (`/orders`)**
   - 4-stage visual transaction timeline: `Lot Pledged` → `Graded & Weighed` → `Truck Dispatched` → `Payment Confirmed (Simulated)`.
   - Generates a **Digital Weighing Slip** with weight difference and final agreed amount.

5. **Simple Crop Grading Guide (`/grading`)**
   - Illustrated visual guide for Grade A, Grade B, and Grade C in plain language (general illustrative guide, not official grading rules).

6. **Voice Assistant — Bolkar Chalao (Floating Bottom-Center Mic)**
   - Supports **English (`en-IN`)**, **Hindi (`hi-IN`)**, and **Marathi (`mr-IN`)** via Web Speech API (`SpeechRecognition`) and `window.speechSynthesis`.
   - Includes clickable sample voice command chips as fallback when microphone/SpeechRecognition is unavailable.

7. **Smart Reminders & Price Alerts (`/reminders`)**
   - Create/edit/delete target price alerts, pickup alerts, and warehouse expiry alerts with simulated SMS/WhatsApp/Voice Call preferences, plus one-click target price checking against illustrative market data.

8. **Impact & Outcomes Dashboard (`/impact`)**
   - All four KPIs (**Price Discovery Improvement**, **Collective Lots Matched**, **Payment Cycle Time**, **Pledged Produce Matched Before Deadline**) are dynamically calculated from SQLite records via `GET /api/impact-metrics`.

9. **Store Now, Sell Later (`/storage`)**
   - Discover Maharashtra warehouses/cold storages (clearly labeled demo listings), run **Sell Today vs. Store & Wait** comparisons, book storage to get a **Digital Demo Warehouse Receipt**, simulate warehouse deposit confirmation, check **70% LTV Pledge-Loan Estimates** (enquiry only—no Aadhaar/banking credentials collected), and **List Stored Crop for Live Bidding** with double-selling protection.

---

## Tech Stack

- **Frontend:** React 19, Vite, Tailwind CSS v4, React Router, Axios, Lucide React, Recharts, `@simplewebauthn/browser`
- **Backend:** Node.js (v22.5+/v24+ built-in `node:sqlite`), Express.js, `@simplewebauthn/server`, Server-Sent Events (SSE)
- **Database:** Persistent SQLite at `data/mandilens.db` with automatic schema creation, migration tracking, and idempotent Maharashtra seed data.

---

## Quick Start

From the project root (`mandilens/`):

```bash
npm install
npm --prefix server install
npm --prefix client install
cp .env.example server/.env
npm run dev
```

- **Frontend (Vite):** `http://localhost:5173`
- **Backend API:** `http://localhost:5001`
- **Database File:** `data/mandilens.db` (automatically initialized and seeded on first startup; existing records are preserved across restarts).

For production build:
```bash
npm run build
npm start
```

---

## Demo Accounts & Authentication

On startup, MandiLens automatically signs into the default demo farmer (**Ramesh Patil (Demo)**) so all features work immediately. You can switch accounts, register a new farmer, or configure a **WebAuthn Passkey** (device fingerprint, face recognition, or device PIN where supported by your browser/OS) via the **Sign In / Switch Farmer** button in the top header.

| Name | Role | Village / District | Phone |
| --- | --- | --- | --- |
| **Ramesh Patil (Demo)** | `FARMER` | Niphad, Nashik | `9876543210` |
| **Sunita Deshmukh (Demo)** | `FARMER` | Baramati, Pune | `9876543211` |
| **Prakash Kale (FPO Demo)** | `FPO_ADMIN` | Rahuri, Ahmednagar | `9876543212` |
| **Vitthal Shinde (Demo)** | `FARMER` | Shirur, Pune | `9876543213` |

---

## Responsible Design & Simulated Data Notice

- Market prices, direct buyers, warehouse WDRA statuses, digital warehouse receipts, SMS/WhatsApp/voice alerts, and payment confirmations are **clearly labeled illustrative/simulated demo integrations**.
- Future price comparisons and pledge-loan estimates are indicative estimates only—not financial guarantees or loan approvals.
- MandiLens never collects Aadhaar numbers, bank passwords, UPI PINs, or raw biometric data.
