# MidPointLink

MidPointLink is an installable property portal for residents, concierge staff and property managers. It uses Next.js, PostgreSQL, Docker Compose and Traefik.

| Role | Pilot workflows |
| --- | --- |
| Resident | Create, share and revoke time-limited visitor passes. View visit status, reserve an hourly facility slot, log service requests, read notices and call listed property contacts. |
| Concierge | Validate a visitor code at the desk and record a single arrival and departure. View that property's recent passes, notices and contacts. |
| Manager | Publish notices, update service request statuses, review facility bookings and perform concierge actions at the assigned property. |

The visitor flow records activity at a staffed desk. Each property has its own records. An account belongs to one property, and facilities use fixed one-hour slots in South African time. Provision accounts, facilities and directory entries with the setup tool.

## Run locally

Copy `.env.example` to `.env`, generate a 64-character hexadecimal value for `DB_PASSWORD`, keep `COOKIE_SECURE=false` and set `HTTP_PORT=18721` if running browser tests. Then run:

```sh
docker compose -p midpointlink up -d --build --wait
docker compose -p midpointlink --profile tools build setup
docker compose -p midpointlink --profile tools run --rm -T setup site "Example Property"
docker compose -p midpointlink --profile tools run --rm -T setup facility "Example Property" "Meeting room"
docker compose -p midpointlink --profile tools run --rm -T setup contact "Example Property" "Concierge desk" "+27 11 555 0100"
```

Pipe a unique 16–256 character initial password to the account command on standard input. For example, from Bash:

```bash
read -rsp 'Initial password: ' setup_password
printf '%s\n' "$setup_password" | docker compose -p midpointlink --profile tools run --rm -T setup account "Example Property" "Example Resident" resident@example.com resident 101
unset setup_password
```

Use `manager` or `concierge` for staff accounts and omit the unit. Open `http://localhost:18721` if you used the test port. Android and Chromium can install from the app or browser menu when the browser allows it. On iOS, use Safari's Add to Home Screen. The offline screen contains no saved property or account data.

## Validate

```sh
npm ci
npm run build
npx playwright install chromium
npm test
```

Run the browser suite against the local Docker stack on port 18721 with the setup image built. The suite creates uniquely named synthetic test properties. Set `PLAYWRIGHT_CHANNEL=msedge` to use installed Edge instead of the bundled Chromium.

## Deploy on Hostinger VPS

Use a Linux VPS with Docker Engine and Compose v2.24.4 or later. The production override is for a VPS where MidPointLink's Traefik can bind ports 80 and 443. On a shared VPS with an existing proxy, route MidPointLink through that proxy instead of binding a second instance to those ports.

Point the intended hostname to the VPS, allow ports 80 and 443, and keep PostgreSQL on its private Docker network. Set `APP_HOST` to the hostname, `ACME_EMAIL` to an operations address, and `DB_PASSWORD` to a private 64-character hexadecimal value. Set restrictive permissions on `.env`. TLS and secure cookies are enabled by the production override.

```sh
docker compose -p midpointlink -f compose.yaml -f compose.production.yaml config --quiet
docker compose -p midpointlink -f compose.yaml -f compose.production.yaml up -d --build --wait
docker compose -p midpointlink -f compose.yaml -f compose.production.yaml --profile tools build setup
curl --fail "https://$APP_HOST/api/health"
```

Use the production Compose arguments with provisioning commands. Verify the real HTTPS sign-in and role workflows with approved pilot accounts. Configure scheduled encrypted off-host PostgreSQL backups and test restoration before onboarding residents. Confirm the property roster, facility hours, contact details and the concierge operating procedure with management.

## Reference evidence

[My Estate Life resident app](https://www.myestatelife.com/resident-app) · [My Estate Life help centre](https://myestatelife.zendesk.com/hc/en-us) · [Manager panel](https://www.myestatelife.com/manager-panel)
