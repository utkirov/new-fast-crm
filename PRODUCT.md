# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Internal CRM for INSAFF, a print shop in Tashkent. Four roles, all staff, no external
self-service signup:

- **Director** — sees everything, sets individual discounts, manages users and price,
  can move an order status backward, approves the business decisions this session
  flagged as open (order cancellation, refunds, undoing a bonus redemption).
- **Finance** — sees money (payments, expenses, profit, margin) but not the order
  board's day-to-day editing; no price editing.
- **Manager (×2)** — creates and edits orders, moves status forward only, sees
  contract total/paid/due but never cost, profit, or margin.
- **Production floor** — no login of their own; works off the manager/director's
  board and card view, mostly from a phone in-hand. Ticks checklist items, moves
  status with step buttons (no drag-and-drop on touch).
- **Client** (separate, lower-privilege session type) — logs in with phone + a
  password the director sets, sees only their own orders, accumulated spend,
  discount, bonus balance, and can download their own receipt.

Primary work happens on office desktops in Chrome; phone use is real but secondary
(checking/marking progress from the shop floor), not a distinct app.

## Product Purpose

Runs the full order lifecycle for a small print shop: intake → pricing → production
tracking → payment → receipt, plus the loyalty mechanics (cumulative-spend discount
tiers and a 1%-of-payment bonus wallet) built on top of it. Volume is modest and
known — 50–150 orders/month, one shop, no branches — so the product optimizes for
a small crew moving fast through routine cases, not for scale.

## Positioning

Not a general CRM adapted to printing — the schema and workflow are shaped by this
one shop's actual rules: price-per-quantity-tier lookup identical between the price
catalog, order composition, and a deviation report; discount frozen permanently at
order creation regardless of the client's current tier; a bonus wallet earned from
payments (not order value) and spendable later on any order; strict role/column
separation so a manager's screen and API responses never contain cost or profit.

## Operating Context

- A manager builds an order from the price catalog, quantities drive tiered pricing
  automatically, price stays editable per line.
- The board (Kanban, three active columns — delivered orders roll off it) is the
  default view; a plain filterable/sortable list is the alternative for finding
  anything that already left the board.
- Money is entered as payments and expenses against a specific order; a PDF receipt
  (bilingual RU/UZ per client) is generated server-side and sent to the client over
  messaging apps — there is no public order link.
- A daily Telegram digest covers what's due tomorrow, what's overdue, and (as of
  this session) upcoming client birthdays; per-event Telegram messages fire on order
  creation and on payment.
- The client-portal login is entirely separate from the staff login (different
  session key), so a staff member can never end up inside the client view or vice
  versa by accident.

## Capabilities and Constraints

- Money is stored and displayed as whole Uzbek som — `numeric(14,0)`, no float, ever.
  Currency word is fixed "сум" regardless of interface language (a known, deliberate
  gap — not solved this session, see CLAUDE.md).
- Interface is bilingual, Russian and Uzbek (Latin script, correct ʻ U+02BB glyph),
  toggle lives in the side navigation. PDF receipt language follows the *client's*
  stored language preference independently of whoever is looking at the screen.
  Identifiers in code stay English regardless of interface language.
- "Today" is always Asia/Tashkent time via one server function (`app_today()`);
  never the browser clock or bare UTC — this is a correctness requirement, not a
  style preference, because it decides whether an order is shown as overdue.
  
- Role-based data hiding happens server-side via separate SQL views/route
  responses, never by hiding a client-side element — this is a completed
  architectural decision, not something to route around for the redesign.
- Explicitly undecided (this session added a mechanism as a placeholder default,
  not a resolved product decision — see CLAUDE.md "Открытые вопросы"): whether an
  order cancellation, a money refund, and undoing a bonus redemption should exist
  at all in the client's eventual workflow, and if so what they should do to
  reports and the loyalty numbers. Preserve the current UI for these; do not treat
  their presence as settled product truth to build further on without asking.
- Out of scope, confirmed by the client, do not reintroduce: inventory/materials
  stock, cost-by-consumption-norms calculation, print imposition, machine/press
  scheduling, design/print/post-print sub-stages, a public (no-login) order link,
  1C integration, automatic e-invoice (ESF) export, multi-currency, true refund/
  cancellation flows beyond this session's placeholder.

## Brand Commitments

- Name: **INSAFF**. Tagline: "Типография" / "Tipografiya" (print shop).
- No logo file exists — the only mark today is a generated two-letter monogram
  ("IN") in a rounded square, plain CSS, no artwork to preserve or match.
- Current look (name: "Тихий" / "Quiet") is the *third* full palette/theme this
  product has had — "Разворот" and "Bloom" both preceded it and were fully
  replaced, not evolved, each time at the client's explicit request. That history
  is evidence the visual world is genuinely open to full replacement, not a
  brand identity to protect.
- Font is Manrope Variable (interface) and IBM Plex Sans (PDF receipt only, must
  render the Uzbek `ʻ` glyph correctly — do not touch the receipt in this
  redesign).
- Icon set is Phosphor via `@nuxt/icon`, bundled locally (no network icon
  requests) — a constraint on tooling, not obviously binding on which icon
  style continues.

## Evidence on Hand

- `docs/mockup.html` — an interactive, non-build mockup with the full previous
  screen set and mock data; the project's own stated tie-breaker ("при
  расхождении макета и документа — прав документ") is CLAUDE.md, not the mockup,
  so treat the mockup as one more piece of incumbent evidence, not an authority.
- CLAUDE.md itself is the authoritative, continuously-maintained product/design
  record for this project (business rules, schema, every UI decision's rationale,
  accessibility contrast numbers for the current palette). Read it before
  proposing anything that would contradict a documented rule.
- No customer testimonials, logos, press, or marketing copy exist or are needed —
  this is an internal tool, never shown to anyone outside the four roles above
  plus the client portal.

## Product Principles

1. **Correctness over cleverness in money and dates** — integer sums, row-level
   rounding, one shared price function, one shared "today" function. The redesign
   must not introduce a component that recomputes any of these independently.
2. **Server decides who sees what; the UI reflects it, never enforces it** — hiding
   an element for a role is a courtesy, not the mechanism. Don't design a screen
   that implies otherwise.
3. **Low-frequency actions may have weight; the hundred-times-a-day ones must stay
   instant** — the existing motion rules (a documented allow-list of exactly what
   animates and why) exist for this reason and are a real constraint, not
   decoration to discard.
4. **Built for the same eyes all day** — the director/managers/finance staff look
   at this screen for a full workday; the existing theme's lower-contrast paper
   background and larger radii were a deliberate response to that, not an
   accident. A replacement world should have its own considered answer to the
   same problem, not ignore it.
5. **One phone-friendly layout, not a second app** — responsive breakpoints, not a
   parallel mobile design; touch never depends on drag-and-drop.

## Accessibility & Inclusion

Every text/background pairing in the current theme is documented against WCAG
contrast minimums (4.5:1 body text, computed and listed per token in CLAUDE.md) —
this was treated as a hard requirement for the current theme, not a nice-to-have,
because staff read this screen for a full workday. A replacement visual world
needs its own equally deliberate contrast pass, not an assumption that "it looks
fine." `prefers-reduced-motion` is already respected (softens, does not remove,
per the existing motion rules) and should stay that way.
