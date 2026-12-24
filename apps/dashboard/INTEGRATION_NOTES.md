# Operations simulator update

Run `npm install` then `npm run dev`. The new default route is `/integration`; the original Operations dashboard remains at `/ops/dashboard` with its legacy authentication and local mock repository.

## What is implemented
- Repository interface with one state store for the new simulator screen, canonical request details, named operator fixtures, transport quote versions and customer decisions, allocation without invented acceptance, readiness/dispatch, fleet conflict protection, trip milestones, rehabilitation centre response and confirmation, doctor-replacement-only Home Care queue.
- Simulated Customer submissions (ordinary Home Care bypasses Operations), simulated Driver responses, and centre actions.

## Important integration boundary
These four uploads are independent prototypes: Flutter Customer, React Admin, React Provider, and React Operations. No shared running frontend simulator package, backend, or driver application was supplied. Therefore this build **does not** synchronize across the four apps. The simulator is a local adapter with browser persistence for demonstration only, not a serverless integration. The legacy Operations pages still use their original mock repository. To fully meet requirements 1–8, each application must use a common shared simulator service/package, map its canonical entities to this contract, and remove legacy storage in every route. Do not claim cross-app tests passed.

## Next implementation steps
1. Host a common simulator service or shared package for all apps, using one durable store and event subscription.
2. Replace Operations legacy `customerCareApi.ts` fixture persistence with an adapter, retaining the existing API contract.
3. Map Flutter Customer booking/quote actions, Admin fleet, Provider rehabilitation and Home Care, and Driver allocation/GPS to the shared contract.
4. Add integration tests across separate browser sessions and apps.
