import {
  ArrowRight,
  Check,
  Code2,
  Database,
  FolderSearch,
  Terminal,
  Trash2,
} from "lucide-react";
import type { ComponentType } from "react";

const features = [
  [
    FolderSearch,
    "Scan selected folders",
    "Discover local Git repos from the roots you trust.",
  ],
  [
    Terminal,
    "Open where work happens",
    "Jump into an editor, terminal, or file manager.",
  ],
  [
    Trash2,
    "Clean dependencies safely",
    "Reclaim generated weight without touching source.",
  ],
  [
    Database,
    "Keep state local",
    "Notes, scan folders, and cleanup data stay on your machine.",
  ],
] as const;

export function Landing() {
  return (
    <main className="landing">
      <LandingNav />
      <section className="landing-hero">
        <div>
          <h1>Every local codebase, organized.</h1>
          <p>
            Lunor scans the folders you choose, finds Git repositories, tracks
            their state, and helps you act from one precise local dashboard.
          </p>
          <div className="landing-ctas">
            <a className="btn btn-primary" href="#install">
              Install locally <ArrowRight size={14} />
            </a>
            <a
              className="btn btn-ghost"
              href="https://github.com/gh0sty02/lunor"
            >
              View on GitHub <Code2 size={14} />
            </a>
          </div>
          <div className="hero-notes">
            <span>
              <Check size={13} />
              MIT licensed
            </span>
            <span>
              <Check size={13} />
              No cloud account
            </span>
            <span>
              <Check size={13} />
              Runs on localhost
            </span>
          </div>
        </div>
        <ProductPreview />
      </section>
      <section id="product" className="landing-section features-section">
        <div>
          <h2>A dashboard that understands code folders.</h2>
          <p className="lede">
            See repository identity, location, state, and next action without
            losing the thread.
          </p>
        </div>
        <div className="feature-panel">
          {features.map(([Icon, title, body]) => (
            <div className="feature-row" key={title}>
              <span className="feature-icon">
                <Icon size={15} />
              </span>
              <div>
                <h3>{title}</h3>
                <p>{body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
      <section id="install" className="landing-section install-section">
        <div>
          <h2>Clone, inspect, run locally.</h2>
          <p className="lede">
            Install the open-source workspace and run Lunor beside your
            repositories.
          </p>
        </div>
        <div className="terminal">
          <div className="terminal-title">terminal</div>
          <pre>
            {[
              "git clone https://github.com/gh0sty02/lunor.git",
              "cd lunor",
              "pnpm install",
              "pnpm start",
            ]
              .map((line) => `$ ${line}`)
              .join("\n")}
          </pre>
        </div>
      </section>
      <footer className="landing-footer">
        <span>Lunor · Local-first repository management.</span>
        <span>
          <a href="https://github.com/gh0sty02/lunor">GitHub</a>
          <a href="/">Local app</a>
        </span>
      </footer>
    </main>
  );
}

function LandingNav() {
  return (
    <header className="landing-nav">
      <a className="wordmark" href="/landing">
        <span className="moon-dot" aria-hidden="true" />
        Lunor
      </a>
      <nav>
        <a href="#product">Product</a>
        <a href="#install">Install</a>
        <a href="https://github.com/gh0sty02/lunor">GitHub</a>
      </nav>
      <a className="btn btn-primary" href="#install">
        Install locally
      </a>
    </header>
  );
}

function ProductPreview() {
  const rows = [
    ["lunor", "~/repository/lunor", "main", "407 MB"],
    ["hiring-agent", "~/repository/hiring-agent", "feat/scoring", "150 MB"],
    ["resource-hub", "~/second-brain/resource-hub", "master", "623 KB"],
    ["concept-playground", "~/Vib/concept-playground", "main", "996 MB"],
  ];
  return (
    <div className="product-frame">
      <div className="frame-bar">
        Dashboard <span>All repos</span>
      </div>
      {rows.map(([name, path, branch, size], index) => (
        <div className="mini-row" key={name}>
          <span
            className={`status-dot ${index === 1 ? "dirty" : index === 3 ? "stale" : "active"}`}
            aria-label={
              index === 1 ? "Dirty" : index === 3 ? "Stale" : "Active"
            }
          />
          <b>{name}</b>
          <span className="mini-path">{path}</span>
          <span className="branch-chip">{branch}</span>
          <span className="mono">{size}</span>
        </div>
      ))}
    </div>
  );
}
