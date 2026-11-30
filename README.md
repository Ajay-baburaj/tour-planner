# Kasavu Journeys

Astro site for a Kochi-based travel operator. This branch renders pages on demand with a Node server and reads published CMS content from Firestore. Interaction code runs in the browser using TypeScript, GSAP, Lenis and a single optional OGL water scene. The homepage films are included in the project and play from the same origin.

## Run locally

Use Node.js 24 LTS and npm.

```sh
npm ci
npm run start
npm run build
HOST=127.0.0.1 PORT=4321 node dist/server/entry.mjs
```

The Node build is in `dist/`.

## Project structure

| Path | What to edit |
| --- | --- |
| `src/site.config.ts` | Brand, business phone, WhatsApp, email, address, map query, hours, socials, team, verified business figures and approvals |
| `src/data/packages.json` | Kerala, domestic and international tour packages |
| `src/data/destinations.json` | Destination pages, route identifiers, road distances and editorial content |
| `src/data/vehicles.json` | Fleet, seats, luggage, day/km rates, minimum kilometres and driver bata |
| `src/data/houseboats.json` | Boats, operating locations, capacity, price and cruise types |
| `src/data/campaigns.json` | Three paid campaign landing pages, indicative offers and FAQs |
| `src/data/reviews.json` | Clearly labelled illustrative reviews. Replace with approved traveller reviews and appropriate media before commercial use. |
| `src/content/blog/` | Markdown travel journal, with schema in `src/content.config.ts` |
| `src/pages/` | Server-rendered public pages and protected editor routes |
| `src/components/`, `src/layouts/` | Shared layout, cards, navigation and forms |
| `src/styles/site.css`, `src/scripts/` | Design tokens and responsive CSS, motion and browser interactions |
| `public/images/`, `public/films/` | Responsive WebP images and muted, self-hosted films |
| `src/data/credits.json` | Individual media credits shown at `/credits/` |

## Edit and publish content

Open `/admin/`, sign in with a verified admin account, and select a content section. The dashboard manages categories, packages and base prices, destinations, the taxi fleet, houseboats, campaign pages, traveller stories, the journal, homepage essentials and business contact information.

The existing catalogue is the starting point. Editing a default record creates a Firestore override. Save a draft to continue editing without changing the public pages. Publish promotes that version to public use and adds an audit record. When creating a new linked page, use the same value for Record ID and Slug. Existing slugs stay fixed so public links keep working.

Package prices appear in the listing, detail, homepage offer and printable itinerary. Hotel tier prices derive from the existing multipliers. Match itinerary entries to the number of days and route entries to place labels. The homepage editor manages hero copy, bundled film selection, featured records and the offer window. Journal bodies support paragraphs, second- and third-level headings, and unordered lists. New image uploads and design template changes still require a source change.

Unfiltered public pages use the agreed CDN TTLs of five minutes for the homepage, destinations and journal and 30 seconds for packages. Public Firestore reads also have a 20-second per-instance cache. Admin routes stay private and uncached.

## Configure enquiries

1. Enter confirmed contact details in the Business and contact settings editor. Use a full international phone number, including country code, for WhatsApp. Use your own receiving number and email address.
2. Copy `.env.example` to `.env`. Create a form in [Formspree](https://formspree.io/), verify the receiving address and set `PUBLIC_FORMSPREE_ENDPOINT` to the full form endpoint. Optionally set a separate verified `PUBLIC_NEWSLETTER_ENDPOINT`. These public endpoints identify forms and must contain no secret keys.
3. Set the endpoint on the deployed Node service and send a test submission with business-approved test details. Confirm receipt, reply routing, failed-send feedback, WhatsApp prefills and the campaign thank-you route. When a submission succeeds, the thank-you page emits a `kasavu:lead` event without personal information. The examples in its source show where to connect GA4 or Meta Pixel after consent.
4. Empty contact fields suppress the corresponding public contact links. Without a Formspree endpoint, forms validate and prepare a message for copying. They clearly indicate that no online delivery occurred.

Sample prices, availability, reviews, vehicle photos, policies and business claims need confirmation before accepting paid bookings. Replace stock pictures with exact fleet or cabin photos if that distinction matters for quotes. Keep the licensed credits for any stock media you retain.

## Content administration and server hosting

The production CMS branch builds an Astro Node app. The public assets are in `dist/client` and the server entry point is `dist/server/entry.mjs`. The bundled JSON and Markdown provide the initial content. Firestore stores drafts and published edits.

For local public development, run `npm run start`. A public request uses the bundled content defaults with no Firebase project configured. For admin development, use the Firebase Auth and Firestore emulators with a demo project ID. Set `SITE_URL` to the exact dev origin, `TOUR_FIREBASE_PROJECT_ID` to the demo project, `TOUR_FIREBASE_WEB_API_KEY` to a dummy value, and `FIREBASE_AUTH_EMULATOR_HOST` and `FIRESTORE_EMULATOR_HOST` to their loopback addresses before starting Astro. Create a verified test user with an `admin: true` custom claim using the Admin SDK connected to that emulator project.

For staging, enable email/password in Firebase Auth and create the first verified operator account. Set its `admin: true` custom claim through the Admin SDK in an authorised environment. Set both `TOUR_FIREBASE_PROJECT_ID` and `TOUR_FIREBASE_WEB_API_KEY` on Cloud Run and use Application Default Credentials from its dedicated service account. Keep emulator variables unset on the hosted service. Sign in at `/admin/`. Category keys stay stable when labels change. Hiding a category removes it from navigation and filters while retaining its package pages.

Build the container with the final Hosting origin as the `SITE_URL` build argument. The Hosting configuration serves `dist/client` and rewrites page requests to `tour-planner-web` in `asia-south1`. Build the same commit for the container and Hosting assets. Deploy and verify against staging before switching production Hosting. Review the included Firestore rules in the context of the target database before deploying them. They deny direct client access, while the Cloud Run service reaches Firestore via its server identity.

## Pre-release verification

Build and run the automated CMS integration checks with the Firebase Auth and Firestore emulators. They use synthetic identities and a local demo project.

```sh
SITE_URL=http://127.0.0.1:4329 npm run build
npx firebase-tools emulators:exec --only auth,firestore --project demo-tour-cms 'node scripts/test-cms.mjs'
```

On staging, review the site on desktop and mobile, confirm the CDN behaviour, test the enquiry delivery pipeline with approved values, and run Lighthouse for the homepage and representative package routes.
