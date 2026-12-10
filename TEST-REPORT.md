# Test report

Verified on December 10, 2026 with Node.js 24.5.0, npm 11.5.1, PostgreSQL 16.13 and Playwright Chromium. The API integration suite used a dedicated `ticket_test` database. The browser suite used the built API and SPA with a seeded `ticket_dev` database.

| Command | Observed result |
| --- | --- |
| `npm run prisma -w api -- generate` | Prisma Client generated successfully. |
| `npm run prisma -w api -- migrate deploy` | Initial migration applied to both the development and test databases, using each database URL in turn. |
| `npm run seed -w api` | Created the local administrator and sample events. Repeat runs completed successfully. |
| `npm run lint` | Passed. |
| `npm run typecheck` | Passed for the API, React workspace and Playwright configuration and tests. |
| `npm test` | 14 API integration tests and 2 React Testing Library tests passed. |
| `npm test -w api -- --coverage` | 14 passed. 99.20% statements, 91.42% branches, 100% functions, 99.20% lines. |
| `npm test -w web -- --coverage` | 2 passed. 81.01% statements, 78.72% branches, 61.53% functions, 81.01% lines. |
| `npm run build` | Passed. TypeScript emitted the API and Vite built the SPA. |
| `CAPTURE_SCREENSHOTS=1 npm run test:e2e` | 3 passed. Customer, administrator and mobile keyboard flows were exercised in Chromium. Four screenshots were captured from the running app. |
| `docker compose config --quiet` | Passed with local environment variables supplied. |

API coverage includes the route modules, inventory helpers, password logic, and error middleware. The server process entry point and seed script are outside that measurement. React coverage measures the Vitest/RTL run. The admin dialog was exercised through Chromium, which is outside the React coverage measurement.

## Test-first history

| Slice | Red commit | Observed failure before implementation | Green commit |
| --- | --- | --- | --- |
| Authentication | `529acdd` | 2 tests failed on missing auth routes. | `d10afb1` |
| Admin events | `069f157` | 2 tests failed on missing protected admin routes. | `a638a13` |
| Search | `62ea547` | 2 tests failed on the missing search route. | `faba7ce` |
| Booking | `067d5b0` | 4 tests failed before booking and booking history were implemented. | `bf08047` |
| Cancellation | `433c2e4` | 3 tests failed on the missing cancellation route and 1 showed that seat additions could exceed restorable capacity. | `eadc2bb` |
| React workflows | `aee630c` | 2 tests failed because the placeholder UI had no controls for registration or booking. | `e8cb49f` |

The booking tests assert the final record and seat count after simultaneous purchases of the last seats. The rollback test forces a database constraint failure during booking creation and checks that the seats remain available. The cancellation tests assert exactly one restoration and one cancelled record under concurrent requests, and verify that a soft-deleted event retains cancellable booking history.

## Environment and limits

- The Docker daemon was unavailable on the build machine. Compose configuration was validated and all PostgreSQL-dependent tests ran on an isolated local PostgreSQL instance.
- The bundled Chromium headless shell failed to produce stable frames on this Mac. Full Chromium with software rendering passed after the tests targeted the ticket control by its accessible combobox role.
- The browser check covers Chromium at desktop and mobile viewport widths, including keyboard activation. Standalone Firefox, Safari and screen-reader checks were outside this run.
