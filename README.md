# Hisabi - Vyapar Clone

Hisabi is a local-first mobile accounting app for small businesses. It is inspired by apps like Vyapar and focuses on fast billing, inventory, payments, expenses, reports, and backup from an Android phone.

The app is built as an offline-first demo product. Data is stored locally with SQLite, and the codebase already has a sync-ready structure for connecting a backend later.

## Features

- PIN-based business registration and login
- Business dashboard with sales, purchases, expenses, receivable, payable, stock, and cash summaries
- Customer and supplier management with balance tracking
- Sales invoices, estimates, sale orders, delivery notes, and sale returns
- Purchase bills, purchase orders, purchase returns, and payment out
- Inventory items, categories, units, stock adjustment, and low-stock tracking
- Payment in/out, expenses, cash and bank accounts, loans, and cheques
- Profit/loss, balance sheet, cashflow, sales, purchase, stock, expense, and party ledger reports
- PDF, Excel, CSV, and JSON export support
- Invoice sharing and print-ready export flow
- Encrypted local backup and restore
- Role and permission-based module access
- Multi-language setup with i18next
- Optional cloud-sync architecture with queue and conflict states

## Tech Stack

- React Native 0.81
- Expo SDK 54
- TypeScript
- React Navigation
- Expo SQLite
- Zustand
- i18next
- XLSX export
- Expo Print, Sharing, File System, Image Picker, and Media Library
- Android native project with Gradle release build support

## Project Structure

```text
.
|-- App.tsx
|-- app.json
|-- assets/
|-- android/
|-- scripts/
|-- src/
|   |-- api/
|   |-- components/
|   |-- config/
|   |-- constants/
|   |-- database/
|   |-- hooks/
|   |-- i18n/
|   |-- navigation/
|   |-- offline/
|   |-- permissions/
|   |-- printing/
|   |-- reports/
|   |-- repositories/
|   |-- screens/
|   |-- services/
|   |-- store/
|   |-- sync/
|   |-- types/
|   `-- utils/
|-- .env.example
|-- package.json
`-- tsconfig.json
```

## Getting Started

Install dependencies:

```bash
npm install
```

Create a local environment file:

```bash
cp .env.example .env
```

For a fully offline demo, keep `EXPO_PUBLIC_API_URL` empty. When the API URL is empty, the app stores data locally and the sync engine stays offline.

Start Expo:

```bash
npm start
```

Run on Android:

```bash
npm run android
```

Type-check the project:

```bash
npm run typecheck
```

## Android APK Build

Build a release APK locally:

```bash
npm run android:apk
```

The generated APK is expected at:

```text
android/app/build/outputs/apk/release/app-release.apk
```

For public release, replace the current debug signing setup with a proper release keystore before publishing to Google Play or distributing widely.

## Demo Distribution

For private demo testing, Firebase App Distribution is a good fit:

1. Create a Firebase project.
2. Add the Android app package from the native Android config.
3. Upload the release APK.
4. Add tester emails or create an invite link.
5. Share the invite link with selected users.

For a public one-click APK download, GitHub Releases or Google Drive can be used instead.

## Suggested Screenshots

Use these screens for a portfolio post or GitHub release:

1. Launch or login screen
2. Business dashboard
3. Sales invoice screen
4. Inventory/items screen
5. Reports screen
6. Backup/export screen

## Notes

- This repository intentionally excludes `node_modules`, Expo local state, Android build outputs, and generated APK files.
- The Android native project is included so release APK builds can run locally.
- This is a demo portfolio project and can run offline without a backend.

## License

This project is currently shared as a demo portfolio project. Add a license before allowing reuse or redistribution.
