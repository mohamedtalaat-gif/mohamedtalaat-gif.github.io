// Writes src/data/releases.json: the newest tag of each public repository of my account, with the date of the commit it points to.
// The repositories are read from the account (forks, archived repositories, the profile repository, and this site's repository are left out),
// so a new tool with a tag appears in the Dev page's "Latest releases" at the next build; the deploy workflow builds every hour.
// One GraphQL request through the GitHub command line (`gh api graphql`) reads public metadata only and downloads no files. Without `gh`,
// or without a network, the script leaves the snapshot as it is and exits with 0, so a build never fails because of it.
//   node scripts/sync-releases.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const OWNER = 'mohamedtalaat-gif';
const SKIP = new Set([OWNER, `${OWNER}.github.io`]);
const out = new URL('../src/data/releases.json', import.meta.url);

const QUERY = `query($login: String!) {
  user(login: $login) {
    repositories(first: 100, privacy: PUBLIC, isFork: false, ownerAffiliations: OWNER) {
      nodes {
        name
        isArchived
        refs(refPrefix: "refs/tags/", first: 10, orderBy: { field: TAG_COMMIT_DATE, direction: DESC }) {
          nodes { name target { ... on Commit { committedDate } ... on Tag { target { ... on Commit { committedDate } } } } }
        }
      }
    }
  }
}`;

try {
  const text = execFileSync('gh', ['api', 'graphql', '-f', `query=${QUERY}`, '-F', `login=${OWNER}`], { encoding: 'utf8', timeout: 60000 });
  const repos = JSON.parse(text).data.user.repositories.nodes;
  if (!repos.length) throw new Error('no repositories listed');
  const rows = [];
  for (const repo of repos) {
    if (repo.isArchived || SKIP.has(repo.name)) continue;
    // the newest by the date of its commit, not by name, so that 1.0.10 and 1.0.9 are not mixed up
    const tags = repo.refs.nodes
      .map((t) => ({ tag: t.name, date: (t.target.committedDate ?? t.target.target?.committedDate ?? '').slice(0, 10) }))
      .filter((t) => t.date);
    if (!tags.length) continue;
    const best = tags.reduce((a, b) => (b.date > a.date ? b : a));
    rows.push({ name: repo.name, tag: best.tag, date: best.date, href: `https://github.com/${OWNER}/${repo.name}/releases/tag/${best.tag}` });
  }
  rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.name.localeCompare(b.name)));
  const prev = existsSync(out) ? readFileSync(out, 'utf8') : '';
  const next = JSON.stringify({ source: 'GitHub tags of the public repositories of the account', rows }, null, 2) + '\n';
  if (next !== prev) writeFileSync(out, next);
  console.log(`releases: ${rows.length} repositories with a tag (${next === prev ? 'unchanged' : 'written'})`);
} catch (e) {
  console.log(`releases: kept the snapshot (${String(e.message).split('\n')[0]})`);
}
