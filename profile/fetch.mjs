// Lit les données publiques (et privées agrégées si le jeton le permet) via l'API GraphQL de GitHub.
// Écrit profile/data/github.json. Sans jeton : message et sortie sans erreur.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const dir = path.dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(await readFile(path.join(dir, 'config.json'), 'utf8'));
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.log('Pas de GITHUB_TOKEN : rien à récupérer, les cartes utiliseront des données d\'exemple.');
  process.exit(0);
}

const query = `query($login: String!, $after: String, $privacy: RepositoryPrivacy) {
  user(login: $login) {
    followers { totalCount }
    repositories(ownerAffiliations: OWNER, isFork: false, first: 100, after: $after, privacy: $privacy) {
      totalCount
      pageInfo { hasNextPage endCursor }
      nodes {
        stargazerCount
        languages(first: 12, orderBy: { field: SIZE, direction: DESC }) {
          edges { size node { name color } }
        }
      }
    }
    contributionsCollection {
      totalCommitContributions
      totalPullRequestContributions
      totalIssueContributions
      restrictedContributionsCount
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount } }
      }
    }
  }
}`;

async function gql(variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors ?? json));
  return json.data.user;
}

const privacy = config.includePrivateStats ? null : 'PUBLIC';
let after = null;
let first = null;
const repos = [];
do {
  const user = await gql({ login: config.username, after, privacy });
  first ??= user;
  repos.push(...user.repositories.nodes);
  after = user.repositories.pageInfo.hasNextPage ? user.repositories.pageInfo.endCursor : null;
} while (after);

const languages = {};
for (const repo of repos) {
  for (const { size, node } of repo.languages.edges) {
    languages[node.name] ??= { size: 0, color: node.color };
    languages[node.name].size += size;
  }
}

const c = first.contributionsCollection;
const data = {
  fetchedAt: new Date().toISOString(),
  commits: c.totalCommitContributions,
  pullRequests: c.totalPullRequestContributions,
  issues: c.totalIssueContributions,
  private: c.restrictedContributionsCount,
  stars: repos.reduce((n, r) => n + r.stargazerCount, 0),
  repos: first.repositories.totalCount,
  followers: first.followers.totalCount,
  languages,
  calendar: c.contributionCalendar.weeks.flatMap((w) => w.contributionDays).map((d) => ({ date: d.date, count: d.contributionCount })),
  totalContributions: c.contributionCalendar.totalContributions,
};

await mkdir(path.join(dir, 'data'), { recursive: true });
await writeFile(path.join(dir, 'data', 'github.json'), JSON.stringify(data, null, 2));
console.log(`Données enregistrées : ${data.totalContributions} contributions, ${data.repos} dépôts.`);
