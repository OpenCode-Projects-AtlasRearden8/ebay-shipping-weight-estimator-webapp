# Parcel Prep

A local-first shipping weight estimator for eBay sellers and resellers.

Parcel Prep helps you answer a practical question before you list an item:
**what weight will the carrier actually bill?** Enter the contents, the box,
and a packing buffer. The app estimates:

- actual parcel weight (contents + box + supplies + buffer)
- dimensional (DIM) weight from the box size and carrier divisor
- billable weight, rounded up the way many carriers round

Everything runs in the browser. There is no account, no server, no analytics,
no external CDN, and no build step. Saved presets and the current draft stay in
`localStorage` on your device.

Built by **Asdale Dynamics, LLC**.

## Features

- Live calculations as you type
- Multiple items with quantities and mixed weight units
- US and metric unit toggle with automatic conversion
- USPS (166) and UPS/FedEx (139) DIM divisor presets, plus a custom divisor
- Optional DIM comparison, with the billable weight always visible
- Packing buffer percentage for filler, tape, label, and scale differences
- Box volume in cubic inches/cubic feet or cubic centimeters/liters
- Named presets stored in `localStorage`
- Automatic draft saving, so a refresh does not lose your work
- Copyable plain-text estimate summary
- Responsive layout, keyboard-friendly controls, and reduced-motion support
- Zero external runtime dependencies

## Run it

Requires Node.js 20 or newer for the included static server and tests.

```bash
npm start
```

Open <http://127.0.0.1:4173> in your browser.

You can also serve the folder with any static file server. The app is plain
`index.html`, `styles.css`, and ES modules under `src/`.

## Test it

```bash
npm test
```

The tests use Node's built-in test runner and cover:

- weight and dimension conversions
- mixed-unit content totals
- actual weight with box, supplies, and packing buffer
- dimensional weight and billable-weight selection
- metric/imperial equivalence
- custom divisor conversion
- input validation
- preset and draft storage behavior, including corrupt data

No test framework or third-party package is required.

## How the math works

### 1. Actual weight

```text
contents = sum(item weight × quantity)
buffer   = contents × buffer percent
actual   = contents + empty box + packing supplies + buffer
```

The buffer is a percentage of contents only. It is a practical allowance, not
a carrier fee. If you have already weighed every supply, set the buffer to `0`
and enter the supplies directly.

### 2. Dimensional weight

```text
volume = length × width × height
DIM    = volume ÷ divisor
```

Parcel Prep converts dimensions to inches internally for imperial divisors.
The standard presets are:

| Carrier     | Imperial divisor | Metric equivalent |
| ----------- | ---------------- | ----------------- |
| USPS        | 166 in³/lb       | 6,000 cm³/kg      |
| UPS / FedEx | 139 in³/lb       | 5,000 cm³/kg      |

Custom divisors are supported. Different services and label providers may use
different rules, thresholds, or rounding.

### 3. Billable weight

```text
billable = ceil(max(actual, DIM) ÷ rounding increment) × rounding increment
```

The DIM comparison can be turned off. The DIM value remains visible for
reference, but the actual weight is used for the billable estimate.

## Useful details

- **Units:** switch between US and metric in the header. Current values convert
  automatically. Individual item weights can be entered in ounces or pounds
  (grams or kilograms in metric).
- **Presets:** save the current box and packing setup with a name. Presets never
  leave your browser. Deleting a preset asks for confirmation.
- **Draft saving:** the current form state is saved automatically after a short
  delay. The saved draft is restored on the next visit.
- **Reset:** resets the calculator to the sample parcel. Saved presets are kept.
- **Copy:** copies a plain-text summary of the visible estimate.

## Project structure

```text
index.html             Page structure and static content
styles.css             Responsive visual design
favicon.svg            Local favicon
src/app.js             UI behavior, rendering, presets, draft saving
src/shipping.js        Pure shipping math and validation
src/format.js          Human-readable weight, volume, and count formatting
src/storage.js         localStorage presets and draft helpers
scripts/serve.mjs      Zero-dependency local static server
tests/                 Node test-runner suites
```

The shipping module is deliberately independent of the DOM so the math can be
tested directly in Node.

## Privacy

- No network requests from the app
- No accounts, cookies, analytics, or tracking
- No item data is uploaded anywhere
- Presets and drafts are stored only in this browser's `localStorage`
- Clearing site data removes saved presets and the draft

## Limitations

Parcel Prep is an estimating tool, not a carrier quote. Actual charges depend on
the carrier, service level, zone, package dimensions, DIM thresholds, rounding
rules, label provider, and other details that can change. Verify final weight
and postage with your scale and shipping platform.

This project does not connect to eBay, a carrier API, a label service, or a
payment system. It does not include barcode scanning, box-fit optimization, or
international customs calculations.

## License

MIT. See [LICENSE](./LICENSE).

Copyright (c) 2026 Asdale Dynamics, LLC.
