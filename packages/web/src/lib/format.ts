export function fmtSize(n: number | null) {
  if (n === null) return "calculating...";
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)} GB`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(0)} MB`;
  return `${Math.ceil(n / 1e3)} KB`;
}

export function rel(iso: string | null) {
  if (!iso) return "never";
  const delta = Date.now() - Date.parse(iso);
  const hour = 3_600_000;
  const day = 86_400_000;
  if (delta < hour) return `${Math.max(1, Math.floor(delta / 60_000))}m ago`;
  if (delta < day) return `${Math.floor(delta / hour)}h ago`;
  return `${Math.floor(delta / day)}d ago`;
}

export function activityLabel(repo: {
  lastOpenedAt: string | null;
  lastModifiedAt: string | null;
}) {
  const newest = [repo.lastOpenedAt, repo.lastModifiedAt]
    .filter((value): value is string => value !== null)
    .map((value) => Date.parse(value))
    .sort((a, b) => b - a)[0];
  if (!newest) return "stale";
  const age = Date.now() - newest;
  if (age <= 14 * 86_400_000) return "active";
  if (age <= 90 * 86_400_000) return "warm";
  return "stale";
}

export function repoStateLabel(repo: {
  isMissing: boolean;
  gitStatus: "clean" | "dirty" | "unknown";
  lastOpenedAt: string | null;
  lastModifiedAt: string | null;
}) {
  if (repo.isMissing) return "Missing on disk";
  if (repo.gitStatus === "dirty") return "Dirty working tree";

  const activity = activityLabel(repo);
  const label = activity.charAt(0).toUpperCase() + activity.slice(1);
  if (repo.lastModifiedAt)
    return `${label} - modified ${rel(repo.lastModifiedAt)}`;
  if (repo.lastOpenedAt) return `${label} - opened ${rel(repo.lastOpenedAt)}`;
  return `${label} - never opened`;
}

export function shortPath(path: string) {
  const parts = path.split("/").filter(Boolean);
  if (parts.length <= 3) return path;
  return `.../${parts.slice(-3).join("/")}`;
}

export function repoPathContext(
  path: string,
  repoName: string,
  repos: Array<{ name: string; path: string }> = [],
) {
  const parts = path.split(/[\\/]+/u).filter(Boolean);
  const name = parts.at(-1);
  if (name !== repoName || parts.length < 2) return path;

  const parent = parts.at(-2);
  if (!parent) return path;

  const hasDuplicateName = repos.some(
    (repo) => repo.name === repoName && repo.path !== path,
  );
  if (hasDuplicateName && parts.length >= 3) {
    return `${parts.at(-3)} / ${parent}`;
  }
  return parent;
}
