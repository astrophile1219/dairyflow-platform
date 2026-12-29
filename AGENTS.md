# DairyFlow

The application uses React and Vite in `frontend` and Spring Boot with Java 25 in `backend`. MySQL schema changes belong in new Flyway migrations. The managed Windows centre and its credentials live under the ignored `.local/centre` directory. See README.md for build, startup and test commands.

Keep one immutable journal entry for each financial event. Lock the farmer row before changing the balance, honour idempotency keys and snapshot the approved rate. A receipt job and its collection must commit together. The demo provider records simulated outcomes. Use synthetic data in verification and screenshots.

Keep API authorization in Spring Security. Admin requests, operator requests and session expiry need coverage when access rules change. Run Maven tests, the frontend build and the browser workflow when changing financial or offline behaviour. Record observed results and outstanding checks in docs/evidence. Confirm production deployment and real provider activation with the owner.
