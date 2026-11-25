# Status

## What was built

Parcel Prep is a complete local-first static web app for eBay sellers and
resellers. It estimates:

- contents weight from multiple items, quantities, and mixed units
- actual parcel weight including empty box, packing supplies, and a
  percentage-based packing buffer
- dimensional weight from outside box dimensions and a carrier divisor
- billable weight using either actual-only or actual-vs-DIM comparison, rounded
  up to the selected increment
- box volume in imperial or metric units

The app includes:

- responsive HTML/CSS/JS interface with no build step
- US and metric units with automatic value conversion
- USPS (166), UPS/FedEx (139), and custom DIM divisors
- named presets saved in `localStorage`
- automatic draft saving and restore
- copy-to-clipboard estimate summary
- inline validation, accessible labels, reduced-motion support
- pure shipping math module with Node test coverage
- zero-dependency local static server
- MIT license and Asdale Dynamics, LLC credit

No external CDN, no third-party runtime packages, no analytics, and no network
requests from the app.

## How to run

```bash
npm start
```

Open <http://127.0.0.1:4173>.

The app can also be served by any static file server. It requires a modern
browser with ES module support.

Run the tests with:

```bash
npm test
```

## Verification results

Verified on 2026-11-25 with Node.js v20.19.2 and headless Google Chrome 156.

- `npm test`: **25 tests passed, 0 failed**
  - shipping conversions, actual weight, DIM weight, billable rounding,
    metric/imperial equivalence, validation
  - formatting behavior
  - localStorage presets, draft saving, corrupt-data handling
- `node --check` passed for all JavaScript modules and the static server.
- Static server: served the page and every local asset with HTTP 200.
  The final isolated smoke run used `PORT=4180` because another project in the
  development environment was already using the default port 4173.
- Headless Chrome smoke test passed:
  - initial sample estimate rendered correctly
  - US/metric toggle converted dimensions and weights correctly
  - DIM comparison toggle changed the billable-weight behavior
  - adding and filling a second item updated the estimate
  - saving a preset wrote it to `localStorage`
  - loading the preset restored its unit system, items, and estimate
  - custom divisor field appeared and populated correctly
  - no runtime JavaScript errors were captured

## Known gaps

- Estimates are not carrier quotes. Service levels, zones, DIM thresholds,
  rounding rules, and label-provider behavior can change the final charge.
- DIM threshold rules are not modeled automatically. Users can turn the DIM
  comparison off, but there is no per-service threshold logic.
- Metric divisor values are presented as common equivalents of the imperial
  presets. Custom divisors can be used when a provider publishes a different
  value.
- Presets and drafts are local to one browser profile. Clearing site data
  removes them. There is no import/export or cross-device sync.
- No box-fit calculation, barcode scanning, carrier API integration, label
  purchase, or eBay integration.
- Automated tests cover the shipping math, formatting, and storage layers.
  UI coverage is currently a headless-browser smoke check rather than a
  committed end-to-end test suite.
- No formal screen-reader audit has been performed, although the interface
  includes semantic labels, focus states, error announcements, and responsive
  layouts.

## Credit

Built by Asdale Dynamics, LLC.

Copyright (c) 2026 Asdale Dynamics, LLC. Licensed under the MIT License.
