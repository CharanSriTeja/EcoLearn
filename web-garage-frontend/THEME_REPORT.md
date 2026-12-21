# EcoLearn Light & Dark Mode Report (`THEME_REPORT.md`)

## Summary
- **Tailwind strategy**: `darkMode: ['selector', '[data-theme="dark"]']` (Tailwind CSS `^3.4.17`).
- **Modes**: `Light`, `Dark`, and `System` (default: `System`).
- **Persistence**: `localStorage` under key `ecolearn-theme` (`"light" | "dark" | "system"`), wrapped in `try/catch` so blocked storage safely falls back to `system`.
- **Zero-flash boot**: Synchronous inline script in `index.html` sets `data-theme`, `style.colorScheme`, and `<meta name="theme-color">` before first paint.
- **Live updates**: `ThemeProvider` listens to both OS `matchMedia('(prefers-color-scheme: dark)')` changes and cross-tab `storage` events.
- **Motion**: Surface color transitions (`150ms`) are enabled only under `prefers-reduced-motion: no-preference` and only after initial paint (`data-theme-ready="true"`).
- **Accessibility**: `ThemeToggle` uses `role="radiogroup"` / `role="radio"`, arrow-key navigation, `min-h-11 min-w-11` (44×44px) targets, visible focus rings, and `forced-colors` support.

## Automated Contrast Check (WCAG 2.2 AA)
- **LIGHT (`:root[data-theme='light']`)**: **26 / 26 pairs PASS** (`0` failures)
- **DARK (`:root[data-theme='dark']`)**: **26 / 26 pairs PASS** (`0` failures)
  - Body & muted/subtle text: ≥ 4.5:1
  - On-primary / on-accent / on-status / soft badge pairs: ≥ 4.5:1
  - Borders, focus ring, and 6-color chart palette (`chart-1`..`chart-6`): ≥ 3.0:1

## Changed Files (Logic-Safety Classification)

### New Theme Code
- `src/context/themeUtils.js` — pure mode normalization, resolution, and safe storage helpers
- `src/context/ThemeContext.jsx` — `ThemeProvider` & `useTheme` hook
- `src/components/ui/ThemeToggle.jsx` — accessible 3-way segmented control
- `src/context/__tests__/theme.test.mjs` — unit tests for resolution, persistence, and blocked storage

### Styling & Theme Configuration
- `tailwind.config.js` — switched to `darkMode: ['selector', '[data-theme="dark"]']`, added `surface-raised`, `surface-sunken`, `border-strong`, `text-subtle`, `scrim`, `*-border`, and `chart-1`..`chart-6`
- `src/index.css` — converted to `:root[data-theme='light']` / `:root[data-theme='dark']` + no-JS fallback, native control/selection/placeholder/disabled styles, `paper-plate` helper for light textbook figures, `forced-colors` focus ring, and CSS-only overrides for frozen files
- `index.html` — added light/dark `meta[name="theme-color"]` and inline no-flash bootstrap script
- `src/main.jsx` — wrapped `<App />` in `<ThemeProvider>`
- `src/components/ui/index.js` — exported `ThemeToggle`
- `src/components/layout/AppShell.jsx` — added `<ThemeToggle compact />` in header + `<ThemeToggle />` in mobile menu; replaced `bg-black/25` backdrop with `bg-scrim/50`
- `src/components/ui/Modal.jsx` — replaced `bg-black/55` with `bg-scrim/60`
- `src/components/SchoolDashboard/SchoolDashboard.jsx` — added `<ThemeToggle />` in sidebar; replaced `bg-black/50` with `bg-scrim/55`
- `src/games/smog-sleuth/PollutionChart.jsx` — replaced 14 hard-coded Tailwind palette / `dark:` classes with semantic colorblind-safe `chart-1`..`chart-5` tokens
- `package.json` — included `src/context/__tests__/theme.test.mjs` in `npm test`

## Exception List (Documented)
- `src/components/StudentDashboard/StudentDashboard.jsx` — translucent dark tint (`bg-black/20`, `bg-black/15`) layered directly over the primary hero banner gradient
- `src/components/ui/Alert.jsx` — subtle hover tint (`hover:bg-black/10`) on dismiss button
- `src/pages/tasks/PrivatePhotoViewer.jsx` — high-contrast photo caption overlay pill (`bg-black/75 text-white`)
- Frozen files styled only via CSS overrides in `src/index.css`:
  - `src/components/ChatBot/ChatPanel.jsx` (1 prose/markdown rule set)
  - `src/components/ChatBot/ConversationSidebar.jsx` (`bg-black/50` scrim override)
  - `src/components/SubmissionModal/SubmissionModal.module.css` (existing token overrides updated to `surface-raised` and `scrim`)

## Frozen Files — Manual Follow-Up Notes
- `ChatPanel.jsx` / `ConversationSidebar.jsx`: when unfrozen, swap `bg-black/50` directly to `bg-scrim/60` and remove the temporary rules from `src/index.css`.

## Needs Your Decision
1. **Sync theme preference to user profile** (backend change — currently local-only in `localStorage`).
2. **Dark-mode variants of illustrations** (textbook figures can use `.paper-plate` as-is).
3. **Dev-only `/styleguide` route** (not added yet, as requested to ask first).
4. **Manual visual QA**: screenshots at `360px` / `768px` / `1280px` in light & dark mode (Playwright/axe-core are not installed).
