# MidPointLink project context

## 2026-12-01 · First property portal pilot

| Stage | Evidence and status |
| --- | --- |
| Reference analysis | Static inspection of supplied My Estate Life 4.2.0 APK, SHA-256 `3e188a7ee6155d1bbf6f7b21e71ff620bcc2db5e904fba8b3a3fb36173d59368`. Decoded Android manifest identifies `com.myestatelife.android`, version code 116 and required `base__abi` and `base__density` splits. DEX strings identify .NET MAUI and `MEL_Bookings.Contracts.dll`. Resource names reference visitor arrivals, directory icons and a ticket asset. The supplied archive has no native libraries or managed assembly payload. REA's JADX provider was unconfigured. Public vendor docs establish the workflow categories. Full runtime and backend behavior remain unverified. |
| Implementation | Original Next.js PWA backed by PostgreSQL with resident, concierge and manager roles. Visitor passes and manual arrival/departure, site notices, booking and cancellation of hourly slots, service requests and status updates, directory calls, credential provisioning and a private Docker database. Traefik serves the development stack and has a production TLS override. |
| Testing | `npm run build`, local Docker image build, production Compose config validation, and `npm audit --omit=dev --audit-level=high` passed. Playwright on Edge passed against Traefik and real PostgreSQL with synthetic accounts at two properties. Verified role sign-in, notice publication and visibility, visitor isolation across properties and residents, single arrival/departure, facility conflict and cancellation, request status, contact link, offline fallback, and sign-out. Reviewed desktop and mobile browser screenshots. |
| Commit and push | Pushed bootstrap commit `d8e5e8ae0123bde2e556aa3d391495c7b8628dc1` to `blendproperty/MidPointLink`. Fetched `origin/main`, checked that it matched the local checkout, confirmed `main` was GitHub's default branch, and read the canonical context from that ref. |
| Merge | Initial repository bootstrap directly on the previously empty default branch. |
| Deployment and configuration | Local Docker preview is running on loopback port 18721 with a synthetic property and verified sign-in for the resident, concierge and manager demo accounts. An isolated production-mode test passed for Traefik host routing, HTTP-to-HTTPS redirect, readiness, sign-in and secure HTTP-only SameSite=Lax cookies using a local certificate. Public deployment awaits the Hostinger VPS and public hostname. |
| Live production verification | Pending public deployment, public certificate issuance and approved live pilot accounts. |

### Outstanding gates

- Verify VPS ownership, ports and routing, DNS, TLS renewal, secure cookies and off-host backup restoration.
- Approve property and unit data, user onboarding, access procedures, retention rules, facility hours and the emergency contact directory. Complete resident, concierge and manager training and UAT on real phones.
- Confirm any required gate hardware, automated guest notification and web push providers. The pilot uses staffed check-in, device sharing and in-app notices.
- Full APK behavior requires the matching splits or an authorised runtime session if broader parity is needed. No third-party services were contacted using the APK or its data.
