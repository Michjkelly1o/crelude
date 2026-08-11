// Vitest replacement for the real `server-only` package.
//
// The real package's `index.js` throws at module load with an error
// instructing the developer to only use the file from a Server
// Component. Vitest has no server/client distinction, so the throw
// would fire on every test that touches a module guarded by
// `import 'server-only'` — for us, `lib/catalog/data.ts` and the
// catalog-server lookup file. This mock is an empty module so the
// import is a no-op in tests, while production builds still get the
// real package's protection.
export {};
