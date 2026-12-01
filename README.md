# pravah

**Responsive neighbourhood waste collection — Monitor. Respond. Coordinate.**

Pravah is an academic Systems Thinking design project. It is a functional, mobile-first prototype of a coordinated waste-collection service for shared public collection points in **Khar** and **Santacruz East**, Mumbai. Collection workers, contractors, municipal officials and a system administrator all work on the same collection system.

> This is a proposed academic design intervention, **not an official BMC application**. All people, contractors, bin locations and records are fictional demonstration data. Sensor readings are **simulated**. The physical ultrasonic demonstrator is a separate prototype and is **not** connected to this app.

## Run it

- **No setup:** open `docs/index.html` in any modern browser. It is a single self-contained file.
- **Development:**
  ```bash
  npm install
  npm run dev      # local dev server
  npm run build    # type-check and build dist/index.html (single file)
  npm test         # 48 engine acceptance tests
  ```

## Demo accounts

All use the password `pravah-demo`. You can also tap a role under **Explore demo accounts** on the sign-in screen.

| Role | User ID | Scope |
|---|---|---|
| Collection worker | `worker@pravah.demo` | Ramesh Patil · Khar Team A |
| Contractor / supervisor | `contractor@pravah.demo` | Greenline Collection Services · Khar |
| Contractor (second area) | `contractor2@pravah.demo` | Sahyog Waste Logistics · Santacruz East |
| Municipal official | `official@pravah.demo` | Khar and Santacruz East |
| Administrator | `admin@pravah.demo` | Configuration and simulator |

Switch roles from **Profile → Switch demo account** (Administrator: **Settings → Profile, demo accounts & sign out**). On a desktop screen, a **Jury demonstration** panel next to the phone runs the eight-step demo with one click per step.

## Jury demonstration flow

1. **Admin → Simulator → Khar Cluster 01.** Readings are normal and there is no demand request.
2. **Preset B** applies 92, 85, 88, 82, 45 and 30%. Four bins reach 80% or more, so exactly one cluster request is generated (e.g. `PRV-REQ-005`).
3. **Contractor → Overview.** The request appears under Priority actions. Review it, then use **Review and assign** to give it to Ramesh Patil.
4. **Worker → Today.** Open the task, then Acknowledge → Start collection → record every bin → record the surrounding area → Confirm.
5. **Contractor → Requests → Completed.** Outcomes, acknowledgement and completion times, and the follow-up decision are shown.
6. **Admin → Preset F** lowers the readings of the bins that were reported collected. The "awaiting updated reading" state clears.
7. **Official → Overview / Reports & history** shows the completed service record, the timeline and the contractor's response.
8. **Admin → Preset C** sets one bin to 97%. The system creates an urgent request, or escalates the active one, without waiting for four bins.

## Collection logic (implemented, configurable)

- **Fill bands:** low 0–49%, medium 50–79%, collection threshold 80–94%, critical 95–100%. These are prototype settings, not BMC standards.
- **Cluster trigger:** a cluster-level request is created when 4 bins have valid readings at or above 80%. This can be set as a count or a proportion, with a per-cluster override, so cluster sizes are not hard-coded.
- **Critical exception:** a bin at 95% or more gets an urgent individual request at once. If an active task already covers that bin, the existing task is escalated instead, and the reason is logged.
- **Duplicate prevention:** new readings update the active request instead of creating another one.
- **Waiting-time safeguard:** a bin that stays at or above the threshold for 120 minutes without being covered gets a timed request.
- **Stale or offline readings:** a reading older than 30 minutes, or from an offline device, is shown as *unknown*, never as empty. Incomplete cluster coverage is flagged, and a maintenance warning is created automatically.
- **Response targets:** 15 minutes to acknowledge and 60 minutes to complete. "Overdue" is calculated from these targets. It is not a task state. Overdue tasks notify the contractor and appear in municipal oversight, and they are never auto-completed.
- **Task state machine:** new → assigned → acknowledged → in progress → completed / partially completed / blocked, or cancelled by a supervisor. Each task records bin-level outcomes and cleanliness separately. A completed task never returns to active; a reopened issue creates a traceable follow-up task instead.
- **Sensor vs worker:** recording a collection is not treated as a new sensor reading. If the next reading is still high, an inspection or discrepancy issue is created and the collection record stays unchanged.

The admin **demo clock** can be advanced (+5, +20, +65 or +125 minutes) to demonstrate overdue targets and the safeguard. While the app is open, online devices send a simulated "heartbeat" every 10 minutes so their readings stay fresh. This can be turned off in Settings.

## What is real, and what is future work

| Capability | Status |
|---|---|
| Four role experiences with shared state | ✅ Working (single device) |
| Role-based permissions | ✅ Enforced in the shared engine on every action, not only by hiding menus |
| Persistence | ✅ Browser localStorage. Survives refresh; reset only by an explicit, confirmed **Reset demo** |
| In-app notifications | ✅ Unread, mark read, filters, links. No push notifications |
| English / हिन्दी / मराठी | ✅ Worker screens, navigation and sign-in. Other screens fall back to English |
| Schematic map | ✅ Illustrative, with demo positions only. A list view is always available |
| CSV export | ✅ Download, or copy to clipboard where downloads are blocked |
| Photo evidence | ✅ Optional file upload (camera on phones that allow it) |
| Multi-device sync and server-side auth | ⏳ Future: needs a backend. Devices do **not** share data today |
| Live sensor ingestion | ⏳ Future: the payload format is defined (`deviceId, binId, timestamp, distanceCm, calibratedDepthCm, fillPercent, batteryPercent, connectionState, dataSource`). Current readings are `seed` or `simulated` |

## Structure

```
src/logic/types.ts    data model (users, areas, clusters, bins, readings, tasks, issues, notifications, activity, settings)
src/logic/engine.ts   collection decision logic, task state machine, permissions, analytics
src/logic/seed.ts     fictional dataset: 4 clusters × 6 bins, 14 days of history
src/logic/store.ts    single shared store + localStorage persistence
src/logic/i18n.ts     translations (en / hi / mr)
src/ui/kit.tsx        design-system components, charts, navigation
src/screens/*.tsx     worker, contractor, official, admin and shared screens
tests/engine.test.ts  acceptance tests for the collection engine
```

Design tokens: forest `#123D30` / `#24634D`, leaf `#A6BE8A`, sage `#E0E9DA`, background `#F6F7F3`. Status colours are always paired with text and icons. Typeface: Inter.
