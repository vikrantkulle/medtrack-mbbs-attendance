# 🩺 MedTrack — Offline-First MBBS Attendance Tracker & Safe Bunk Planner

[![React 19](https://img.shields.io/badge/React-19.1-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-6.4-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![PWA](https://img.shields.io/badge/PWA-Offline--Ready-12D6A0?logo=pwa&logoColor=white)](https://web.dev/progressive-web-apps/)
[![Vitest](https://img.shields.io/badge/Vitest-24%20Passing-729B1B?logo=vitest&logoColor=white)](https://vitest.dev/)
[![Design](https://img.shields.io/badge/Design-Tactile%20Claymorphism-8B5CF6)](https://github.com)

> **Know how many classes you can skip, before you skip them.**
> Built specifically for Indian MBBS students navigating the National Medical Commission (NMC) mandatory **80% Theory** and **75% Practical** attendance rules.

---

## 🌟 Why MedTrack?

MBBS timetables are notoriously demanding. Missing just one 2-hour clinical posting or biochemistry practical can instantly drop your cumulative percentage below the NMC eligibility threshold for university examinations.

MedTrack removes the guesswork:
- **Exact Integer Math:** No rounding errors. Computes precise class-by-class margins.
- **Safe Bunk Counter:** Tells you exactly how many upcoming lectures or labs you can safely skip while remaining above threshold.
- **Deficit Recovery Calculator:** If you fall into the danger zone, it calculates the minimum consecutive classes you must attend to restore compliance.
- **Trip & Leave Simulator:** Plan festive breaks and clinical study leaves. Automatically skips Sundays, gazetted college holidays, and 2nd/4th Saturdays.
- **100% Offline-First:** Runs entirely inside basement lecture halls and anatomy dissection labs without cell service.
- **Tactile Multi-Color Claymorphism:** Crafted with soothing pastel-light and plush-dark clay cards, pill tags, and thumb-friendly touch targets (min 46–54px).

---

## ✨ Features

| Feature | Description |
| :--- | :--- |
| **🛡️ NMC 80/75 Compliance Engine** | Tracks Theory (80%) and Practical (75%) separately across Anatomy, Physiology, Biochemistry, Pathology, Pharmacology, and clinical subjects. |
| **🎨 Multi-Color Claymorphism** | Deep ink plush dark (`#0D1226`) and warm pastel light (`#FFF6EC`) themes with soft multi-layered inset and drop shadows. |
| **⚡ Rapid 1-Tap Logging** | Interactive daily session cards with distinct tactile status buttons: **Present (P)**, **Absent (A)**, **On Duty / Medical (OD)**, and **Class Off (Off)**. |
| **📅 Leave & Holiday Simulator** | Enter departure and return dates; instantly projects post-leave percentages across every subject. |
| **📊 Single-Page Vector PDF Report** | Generates an executive 1-page vector attendance certificate with compliance color badges, ready to print or share with parents/college administration. |
| **📗 Multi-Sheet Excel Workbook** | Exports clean `.xlsx` backups featuring a summary tab, daily chronological audit log, and raw timetables. |
| **☁️ Google Apps Script Sync** | Optional silent queue that backs up logs to your private Google Sheet when internet connectivity is detected. |
| **🔒 4-Digit Local PIN Security** | Secures attendance logs against accidental peer edits with client-side SHA-256 PIN hashing and biometric lockout prevention. |

---

## 📱 Mobile-First Claymorphism Architecture

MedTrack is designed from the ground up for 360px–412px Android smartphones:
- **Floating Tactile Dock:** 5 thumb-friendly navigation tabs (`Today`, `Status`, `Leave`, `Calendar`, `Setup`).
- **Zero Horizontal Overflow:** Strict fluid layout sizing with `clamp()`, `env(safe-area-inset-*)`, and native gesture bar margins.
- **High-Contrast Dropdowns:** Windows- and Android-compliant `<select>` styling ensuring readable options across both dark and light modes.
- **Motion Safety:** Automatically respects `prefers-reduced-motion` settings for users sensitive to motion.

---

## 🛠️ Tech Stack

- **Framework:** [React 19](https://react.dev/) + [TypeScript 5.8](https://www.typescriptlang.org/)
- **Bundler:** [Vite 6.4](https://vitejs.dev/) with `@vitejs/plugin-react`
- **Styling:** [Tailwind CSS v4](https://tailwindcss.com/) + Custom Claymorphism Utility Suite
- **PWA Runtime:** `vite-plugin-pwa` with [Workbox](https://developer.chrome.com/docs/workbox/) Service Worker (CacheFirst + StaleWhileRevalidate)
- **Local Storage:** [IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API) via `idb` with automatic fallback to `localStorage`
- **PDF Generation:** [jsPDF](https://github.com/parallax/jsPDF) vector engine (strictly calibrated to a single A4 page)
- **Excel Generation:** [write-excel-file](https://github.com/catamphetamine/write-excel-file)
- **Icons:** [Lucide React](https://lucide.dev/)
- **Testing:** [Vitest 3.2](https://vitest.dev/) + [Testing Library](https://testing-library.com/)

---

## 🚀 Quick Start

### Prerequisites
- Node.js `18.x` or higher
- npm `9.x` or higher

### 1. Clone the repository
```bash
git clone https://github.com/VIKRANT392000/medtrack-mbbs-attendance.git
cd medtrack-mbbs-attendance
```

### 2. Install dependencies
```bash
npm install
```

### 3. Start development server
```bash
npm run dev
```
Open your browser at `http://localhost:5173`.

### 4. Run tests
```bash
npm run test:run
```

### 5. Build for production
```bash
npm run build
```

---

## 🌐 Environment Variables

Create a `.env` file in the project root:

```env
# Optional: Google Apps Script Web App Endpoint for central backup
VITE_GOOGLE_SHEET_URL="https://script.google.com/macros/s/YOUR_APPS_SCRIPT_ID/exec"
```

If left blank, MedTrack continues to work completely offline, relying on IndexedDB and JSON/Excel manual exports.

---

## ☁️ Deploying to Vercel

1. Push your repository to GitHub.
2. Go to [Vercel](https://vercel.com/) and click **Add New Project**.
3. Import the `medtrack-mbbs-attendance` repository.
4. Set Build and Output Settings:
   - **Framework Preset:** Vite
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
5. (Optional) Add `VITE_GOOGLE_SHEET_URL` under **Environment Variables**.
6. Click **Deploy**.

The included `vercel.json` automatically handles Single Page Application (SPA) rewrites and PWA cache-control headers.

---

## 📲 Installing as a PWA

### On Android (Chrome)
1. Navigate to the live URL.
2. Tap the three dots menu (⋮) in the top-right corner.
3. Tap **Add to Home screen** (or **Install app**).
4. MedTrack will appear on your app drawer and operate completely offline.

### On iOS (Safari)
1. Open the URL in Safari.
2. Tap the **Share** button (box with an upward arrow) at the bottom.
3. Scroll down and tap **Add to Home Screen**.

---

## 📄 License

MIT License. Designed with care for medical students.
