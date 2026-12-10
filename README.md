# Cool Media Remote Workspace

In collaboration with **Micro1**. Members get a membership card, guidance, tools and training to prepare for remote jobs. Hiring decisions stay with the platforms; no job is guaranteed.

## Pages
| File | What it does |
|---|---|
| `index.html` | Landing, collaboration (what Cool Media is / what Micro1 is), animated explainer video, partners (Micro1, Mercor, Outlier, Handshake, CrowdGen), membership card, testimonials |
| `login.html`, `signup.html` | **Google sign-in only**. Admin goes to `admin.html`, members to `dashboard.html` |
| `dashboard.html` | Each member's own dashboard: vin scores (Growth rate, Integrity, Discipline, Promotion potential), membership card, track record in $, admin feedback. Everything starts at vin0 / $0 |
| `admin.html` | Membership requests (approve/decline), users by email with inline vin editing, per-user prices, testimonials manager |
| `membership.html` | USD 206 package and application message |

## Setup (5 minutes)
1. Firebase Console: create a **new** project for this site.
2. Authentication: enable **Google**. Add your live domain under Settings, Authorized domains.
3. Firestore: create the database, then paste `firestore.rules` (Rules tab, Publish).
4. Paste your web app config into `js/firebase-config.js`.
5. Set your admin Gmail in **two places**: `ADMIN_EMAIL` in `js/firebase-config.js` and `isPrimaryAdmin()` in `firestore.rules`.
6. Sign in with that Google account: you land on the admin dashboard.

## How membership approval works
A member signs in with Google and their profile is created at vin0 / $0. If a profile could not be created, their dashboard shows **Approve my membership**; the request appears live in the admin page.

## Explainer video
`js/explainer.js` plays six animated scenes with captions and optional browser voice-over. The full script is under the video on the home page; use it in any AI video tool (HeyGen, Synthesia, etc.) if you want a rendered MP4.

## Notes
Smartsupp live chat stays on every page. Testimonials are added by the admin only; the section stays hidden until one exists.

## Customer Care chat
Customers use the **Customer Care** button (bottom-left on the home, membership and dashboard pages) after Google sign-in. Admin replies in **Customer Care inbox** on `admin.html`. Text, photos, files (up to 8 MB) and voice notes (up to 3 minutes) work both ways.
Publish the new `firestore.rules` before testing. Attachments are stored in Firestore, so they count against its storage and daily quotas; delete large old messages from the inbox when needed.
