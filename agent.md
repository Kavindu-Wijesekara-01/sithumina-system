# Sithumina Transport System — Agent Instructions (`agent.md`)

> **MANDATORY RULE FOR ALL AI AGENTS (Claude, Gemini, Antigravity, etc.):**
> **Before making ANY code change, refactoring, or feature addition in this repository, you MUST read this entire `agent.md` file and strictly follow every rule below.**

---

## 1. Repository & System Architecture

This repository contains two connected parts sharing a **single Firebase Firestore database**:

1. **Desktop App (`sithumina-desktop/` wrapping `sithumina/src/app/admin/`) — Admin / ERP**
   - All administrative, dispatch, booking, customer, finance, and reporting (ERP) operations happen **exclusively** in this Desktop App.
   - It runs locally on the admin's Windows PC via Electron (`127.0.0.1`) and is **never** deployed to a public server.
   - During Vercel website builds (`VERCEL=1`), `sithumina/scripts/prepare-web-build.mjs` removes `src/app/admin`.

2. **Public Website (`sithumina/`) — Sithumina Next.js Website**
   - Deployed on Vercel.
   - Customers use it to book vehicles online (`/book-vehicle`) and check their bookings in **My Account** (`/login`).

3. **Shared Firebase Sync (ONLY TWO INTEGRATION POINTS)**
   - **Website -> Desktop App:** When a customer submits an online booking on the website, it writes to Firestore `bookings` and streams directly into the Desktop App via Firebase real-time listeners.
   - **Desktop App -> Website:** Any booking (online or physical/manual) created or updated in the Desktop App is saved to Firestore `bookings` (with normalized `customerPhone`). When the customer opens **My Account** (`/login`) on the website and enters their phone number, they must see all booking details:
     - Booking ID
     - Route (Pickup -> Destination)
     - Driver & Vehicle details
     - Total fare, Advance paid, Remaining balance
     - Extra hour / extra km rates, applied extra charges, and extra charge notes
   - No other coupling exists between the website and desktop app.

---

## 2. Mandatory UI / UX Rules (Desktop App / Admin)

Strictly enforce all four rules across every screen, modal, form, and component in `src/app/admin/` and `src/components/admin/`:

1. **Maximum Simplicity:** Keep the UI as simple, clean, and easy to use as possible.
2. **NO Placeholders:** Do NOT add `placeholder="..."` attributes to any `<input>` or `<textarea>` field. Use clear `<label>` elements instead.
3. **NO Unnecessary Text or Subtitles:** Do NOT add helper paragraphs, filler descriptions, or subtitles under page/section/modal titles. Keep headings clean and concise.
4. **NO Animations:** Do NOT use animations (`animate-pulse`, `animate-spin`, `animate-bounce`, `animate-in`, `fade-in`, `transition-all`, `transition-transform`, `transition-colors`, etc.).

---

## 3. Manual Booking & Customer Management (ERP Core)

### Customer Lookup & Inline Registration
- Every booking requires **Customer Name** and **Phone Number** (mandatory).
- When typing a phone number in the Manual Booking form:
  - **Unregistered number:** Provide an inline **Register Client** action right there in the form so the admin can register the customer immediately without leaving the modal.
  - **Registered number:** Automatically fill in the Customer Name immediately.

### Customer Profile (`View Details`)
- Directly beneath the auto-filled Customer Name, display a small **`View Details`** link/button.
- Clicking **`View Details`** opens the **Customer Profile Modal** showing:
  - Total orders placed by this customer.
  - Unpaid/pending orders count and total pending amount (LKR).
  - **Date Range** (From / To) OR **Year** filter controlling a **Pie Chart** of the customer's revenue (Paid vs Pending) during the selected period.

### Required Manual Booking Form Fields
- Customer Name & Phone Number (mandatory) + optional NIC/ID.
- Route: Pickup Location -> Delivery Destination.
- Distance (`distanceKm`) and Hours (`estimatedHours`).
- Total Amount (`quotedAmount`).
- Extra Charge Rates:
  - Extra charge per additional KM (`extraKmRate`, LKR/km)
  - Extra charge per additional Hour (`extraHourRate`, LKR/hr)
  - Admin must be able to enter either one or both.
- Payment Status:
  - `Paid` (full paid)
  - `Pending` (full pending)
  - `Advance Paid` (partial) — shows Advance Paid (`advanceAmount`) and Remaining Balance (`pendingAmount = quotedAmount - advanceAmount`).
- Assigned Driver and Vehicle (Lorry).
- **Nature of Goods (`cargoNature`):** MUST be a simple **Text Box (`<input type="text">`)**, NOT a dropdown list.
- Helpers needed (`helpersNeeded` + count).
- Additional Notes (`notes`).

---

## 4. Booking List & Lifecycle

- **No Old Ongoing Ride GPS Tracking:** Old online live-tracking / GPS ongoing-ride tracking systems are removed from the Desktop Admin workflow.
- **Lifecycle (decided 2026-12-26):** `Upcoming` -> **Start Ride** -> `Ongoing` -> **Stop Ride** -> `Completed`.
- **One line per booking (decided 2026-12-26, `BookingRow.tsx`):** Dashboard, Ongoing and Completed show only booking ID, customer, phone, route, amount, rider and Paid / Pending on one line. Below it: View Details in the left corner; Edit and Start Ride / Stop Ride in the right corner. Everything else, including Settle Payment, is inside View Details. The line itself is light gray and the buttons below it white; Paid is green and Pending orange. In a narrow window the line wraps to two; names are never cut short.
- **Removed from the admin (decided 2026-12-26):** Individual Bookings, Vehicle Registrations, Outside Employees and Top-up Slips. Their stored records are kept, and outside owners are still read so their fares stay out of company revenue. The website's lorry registration form (`/register-vehicle`), its links and its public endpoints are removed too; the owners' slip upload is still there.
- **Deleted Bookings (decided 2026-12-26, All Bookings > Deleted Bookings, `removed-bookings.ts`):** Every cancelled or deleted booking with its reason. The customer's list and profile show the same rows under Deleted Bookings, never in the booking count or totals. A booking must never appear in one place and be missing from every list. Deleting removes every copy of the booking, or fails.
- **Booking number (decided 2026-12-26, `BookingLink.tsx`):** Wherever a booking number is shown, clicking it opens that booking in the list that holds it (Completed, Ongoing, Dashboard or Deleted) with its details open. New screens must use `BookingLink`.
- **Upcoming:**
  - A new website booking first appears in the **Online Bookings** menu section (count in the menu, banner on other pages), not in Upcoming. **Reject** asks for a reason, which the customer sees. **Accept** opens the Manual Booking form filled with the customer's details; saving keeps the same booking number and moves it to **Upcoming**.
  - Every manual booking and every accepted online booking is listed under **Upcoming** on the Dashboard until its ride is started. It stays there even after its scheduled time passes.
  - **Direct Booking (decided 2026-12-26, `direct-booking.ts`):** For a ride that is already over (past days, or a day the computer was down). It uses the Manual Booking form plus actual start and end times, extra km / hours and payment date, and is saved straight to **Completed**, never to Upcoming or Ongoing. The payment counts as income on the payment date. Schedule overlap is not checked; the same customer, lorry, date and start time cannot be entered twice.
  - **Online booking numbers (decided 2026-12-26):** A booking made on the website is numbered `STO-BK-…` and keeps it when accepted; bookings the office enters are `ST-BK-…`. Both use one counter. Use `isOnlineBooking` to tell them apart: website bookings made before this have an `ST-BK` number and `source: "website"`. **Finance > Online Bookings** compares their income with office bookings.
  - Do not use `window.prompt`: the desktop app does not support it.
  - The customer's My Account page uses the cut-out lorry pictures in `public/vehicles`, never photos uploaded in Admin.
  - Each upcoming booking has a **Start Ride** button (`startRideAction`). It saves `rideStartedAt` and moves the booking to Ongoing.
  - The Dashboard must NEVER show a Stop Ride button.
- **Ongoing (All Bookings > Ongoing Bookings):**
  - Only started rides are listed. Any field can still be edited with **Edit**.
  - **Stop Ride** exists only here. The server refuses to stop a ride that was not started or has already ended.
  - The Stop Ride dialog takes extra km and extra hours with editable rates and a note. **Confirm Extra Charges** adds them to the total; only then can the ride be stopped.
- **Completed (All Bookings > Completed Bookings):**
  - **Stop Ride** saves `rideEndedAt` and the new total, and moves the booking here (`delivered` = payment pending, `completed` = paid).
  - Every completed booking shows start time, end time, duration, customer, driver, lorry, paid and pending amounts and payment status, plus the breakdown below.
  - **Breakdown (decided 2026-12-26), in Completed, Reports, CSV and print, always in separate fields before Paid / Pending:** Booked KM, Extra KM, Total KM, Booked Hours, Extra Hours, Total Hours, Booking Price, Extra KM Charge (km × rate), Extra Hour Charge (hours × rate), Total Price. A field with no extra stays empty (`-`) and the total equals the booking price.
  - Extra km and hours count in the totals: a 5 km booking with 1 extra km is a 6 km trip everywhere (`drivenKm` in `ledger.ts`, `rideUsage` in `stop-ride.ts`).
  - **Edit All Details** can change every field of a completed booking, including ride times, extras, price, paid amount and payment method. The server recalculates totals and Paid / Pending (`paymentAfterEdit`); an edit that does not touch price or paid amount never changes the payment.
  - **Paid** and **Pending** bookings are separated; Pending ones have a quick settle action.
- **Search (`src/lib/booking-search.ts`):**
  - Ongoing, Completed and Reports each have one search box that accepts anything: booking ID, customer, phone, town, driver, lorry, date, km, price, payment status.
  - All words must match and the closest matches come first. Do not write separate search logic per screen.

---

## 5. Finance & Extra Hour / KM Charge Calculation (CRITICAL)

- All financial totals in the **Finance / Revenue** section (`RevenuePanel.tsx` & `src/lib/ledger.ts`) must remain 100% accurate and reconciled at all times.
- `baseTotal` is the current total less extras already added (`baseFare` in `src/lib/stop-ride.ts`), so a fare edited during the ride counts. The dialog and the server share `stopRideTotals`.
- When completing a booking (`Stop Ride`), if the trip exceeded the agreed hours or kilometers, the admin can enter the extra hours and/or extra km with a note (`extraChargeNote`).
- **Exact Calculation Formula:**
  - `extraKmCharge = extraKm * extraKmRate`
  - `extraHourCharge = extraHours * extraHourRate`
  - `extraChargeAmount = extraKmCharge + extraHourCharge`
  - `newTotal = baseTotal + extraChargeAmount`
  - `newBalance = Math.max(0, newTotal - alreadyPaid)`
- **Worked Example (must hold identically):**
  - Original Total = Rs. 5,000
  - Advance Paid = Rs. 2,500 (Initial Balance = Rs. 2,500)
  - Extra Hour/KM Charge = Rs. 250
  - **New Total** = Rs. 5,000 + Rs. 250 = **Rs. 5,250**
  - **New Balance** = Rs. 2,500 + Rs. 250 = **Rs. 2,750**
- **If a booking was previously Paid in full** (e.g., Rs. 5,000 paid) and Rs. 250 extra is added at `Stop Ride`:
  - `advanceAmount` becomes `5000`, `finalPaymentAt` is cleared, `quotedAmount` becomes `5250`, `pendingAmount` becomes `250`, and the booking moves to Completed -> Pending until the Rs. 250 balance is settled.
- Updated totals, extra charges, and notes are persisted to Firestore `bookings` so the customer immediately sees them in **My Account** (`/login`) on the website.

- **Revenue comparisons (decided 2026-12-26, `src/lib/revenue-breakdown.ts`):** Revenue shows which customers, lorries and riders brought in the most, by source, by payment method, and by day or month, as pie and bar charts plus a sortable table (revenue, share, trips, km, fares, extra charges, average fare, pending). They are built from the same payment lines as the totals and must always add up to them. Owner deposits and top-ups belong to no customer, lorry or rider.
- One search box filters the totals, charts, tables, CSV and print of Revenue together.

---

## 6. Reports Section

- Supports **Driver-wise** and **Lorry-wise** reports (plus overall and outside-owner views) filtered by any **Date Range** (From / To).
- One search box filters the hires, totals, chart, CSV and print together.
- Every report clearly displays:
  - Total Trips
  - Total Revenue Earned (Paid / Gross Fare)
  - Total Pending Amount
- Every report includes a **Pie Chart** visualizing the data (Paid vs Pending breakdown) and a **Print** button that prints the summary, Pie Chart, and table cleanly.

---

## 7. Vehicle Maintenance & Spare Parts Management (ERP Module)

- Supports all company fleet vehicles (16+ lorries) individually in `VehicleMaintenanceSection.tsx`.
- Replaces manual paper maintenance books by logging Date, Vehicle Plate, Part/Service Type (Full Service, Brake Drums, Oil Change, Tires, Clutch Plate, Battery, etc., plus custom part entry), Meter Reading (KM), optional Cost, Garage, and Notes.
- **Firestore Sync:** Persisted in the `vehicle_maintenance` collection (`sithumina/src/actions/maintenance.ts` + real-time `onSnapshot`).
- **Auto Kilometer Calculation & Fault Alerts (`sithumina/src/lib/maintenance.ts`):**
  - Automatically calculates `distanceRunKm = currentMeterReading - previousMeterReading` for the same Vehicle + Part Type.
  - Compares each new replacement interval against the previous interval and historical average.
  - Flags a **Low Mileage / Fault Alert** (red warning) whenever a part lasts < 65% of its previous or average lifespan (e.g., 100 km -> 200 km -> 40 km), highlighting possible vehicle misuse or mechanical issues.
- **Visualization & Print:** Displays a zero-dependency SVG **Bar Chart** (`src/components/admin/BarChart.tsx`) with an average KM reference line, color-coded bars, detailed history table, and Print support.

---

## 7b. Fuel (decided 2026-12-26)

- Own sidebar section **Fuel** (`FuelSection.tsx`, `src/lib/fuel.ts`, `src/actions/fuel.ts`, collection `fuel_logs`), one history per lorry.
- The office only enters: Lorry, Date, Meter Reading, Litres, Price per Litre or Total Cost (the other is worked out), Full Tank / Not Full, Notes. Everything else is calculated. The bill amount (`totalCost`) is what counts; always read it with `fuelCost`.
- Figures are always **full tank to full tank**: km = meter difference; litres = every fill after the first full tank, up to and including the second (part fills in between are added). A part fill alone gives no result until the next full tank.
- Shows KM per Litre, Litres per KM and Cost per KM, against the previous interval and all earlier ones, in a table and a bar chart.
- Red **Used more fuel** when km per litre drops more than 10% below the previous interval or the earlier average. Amber **Fuel price went up** when the cost per km rose mainly because of the price: that is not a vehicle problem. The change in cost per km is split into the part from the price and the part from the lorry.
- Everything filled on one meter reading belongs to the distance before it, whatever order it was typed in.
- The meter can never go down between dates; such a record, a future date and the same record twice are refused (`fuelProblem`). An unlikely result asks before saving (`fuelDoubt`).
- `fuel_logs` is read and written only through server actions, so it needs no Firestore client rule.

### Reports (decided 2026-12-26)

- **Fuel > Report** (`FuelReport.tsx`, `src/lib/daily-report.ts`) is the office's daily book for the whole company, one row per day: Fuel Cost, Fuel Cost Total, Fuel (L), Fuel Total (L), Income, Income Total, Hires. Totals are running totals. Days to come stay blank. Opening a day shows its payments, hires and fuel.
- Income is the money received that day, from the same payment lines as Finance (`useRevenue.ts`), so the last Income Total always equals the Finance revenue of those days.
- **Customers, Fleet Lorries and Riders > Report** (`EntityReport.tsx`) show who had the highest revenue, most hires and longest distance, a sortable table, and every hire of the one opened. Lorries also show fuel cost and revenue after fuel.
- All reports share the chosen dates, and every customer, lorry and rider name in them opens that one's report.
- **Simple tables (decided 2026-12-26, `src/lib/business-reports.ts`, `BusinessReports.tsx`).** Reports are plain tables: no coloured bars, no helper text. New ones use `ReportTable.tsx` (sorting, totals, CSV and print).
  - **Finance > Outstanding:** what each customer owes for finished company hires, by age of the hire (0-30, 31-60, 61-90, over 90 days). The total equals Outstanding in Finance for all time.
  - **Finance > Months:** the last 12 months, each against the month before. The current month is compared with the same days of last month. The income target holds from its month until another is set (`settings/income_targets`).
  - **Customers > Not Coming:** hired on 3 or more days, now away more than 30 days and more than twice their usual gap, with no open booking.
  - **Fuel > Lorries:** km per litre side by side, and meter km against hire km between the two meter readings shown. KM without Hire includes empty return runs that were not booked, so it is a figure to ask about, not proof of misuse.
  - **Fuel > Filling Stations:** average, lowest, highest and last price per litre. The station is an optional field of a fuel record.
  - **Fleet Lorries > Report:** Fare per KM and Idle Days (days with no hire, up to today). Company lorries without any hire are listed too.

---

## 8. Data-Model Fields Added for ERP

On `StoredBooking` (`sithumina/src/lib/server-store.ts`):
- `estimatedHours?: number` — Planned/agreed trip hours
- `extraKmRate?: number` — Charge per additional KM (LKR)
- `extraHourRate?: number` — Charge per additional Hour (LKR)
- `baseQuotedAmount?: number` — Original total fare before extra charges
- `extraKm?: number` — Exceeded kilometers at trip completion
- `extraHours?: number` — Exceeded hours at trip completion
- `extraKmCharge?: number` — Calculated extra KM fee (LKR)
- `extraHourCharge?: number` — Calculated extra Hour fee (LKR)
- `extraChargeAmount?: number` — Total extra charges (`extraKmCharge + extraHourCharge`)
- `extraChargeNote?: string` — Note explaining why extra hours/km were charged

---

## 8. Development & Bandwidth Notes

- Do not install heavy new npm dependencies unless strictly required; prefer zero-dependency SVG components for charts (e.g., `src/components/admin/PieChart.tsx`).
- Keep `src/lib/ledger.ts` pure (no Firebase imports) so Finance and Reports always stay in sync.
