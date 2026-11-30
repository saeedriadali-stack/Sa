// Stand-in for the service worker registration in builds that have no service worker (the one-file preview).
export const registerSW = (_options?: unknown) => async (_reload?: boolean) => {}
