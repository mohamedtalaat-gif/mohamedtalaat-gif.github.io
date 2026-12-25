import snapshot from './releases.json';

// The newest tag of each public repository of the account, written by scripts/sync-releases.mjs at the start of every build and dev run
// (the deploy workflow builds every hour); the file is the snapshot that stays when GitHub cannot be reached.
export interface Release { name: string; tag: string; date: string; href: string }
export const releases: Release[] = snapshot.rows;
export const latestReleases = (n = 5): Release[] => releases.slice(0, n);
