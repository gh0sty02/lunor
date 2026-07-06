import { motion } from "framer-motion";
import {
  Archive,
  ArrowRight,
  Check,
  Code2,
  Database,
  FolderSearch,
  HardDrive,
  LockKeyhole,
  Sparkles,
  Terminal,
  Trash2,
} from "lucide-react";
import type { ComponentType, ReactNode } from "react";

const features = [
  {
    icon: FolderSearch,
    title: "Scan selected folders",
    body: "Point Lunor at the roots you trust. It discovers local Git repos without walking the whole machine.",
  },
  {
    icon: Terminal,
    title: "Open where work happens",
    body: "Jump from a repo row into VS Code, terminal, or the file manager through local command templates.",
  },
  {
    icon: Trash2,
    title: "Clean dependencies safely",
    body: "Review regenerable folders and reclaim space without deleting source code or changing repo history.",
  },
  {
    icon: Database,
    title: "Keep state local",
    body: "Repo notes, action history, scan folders, and cleanup data live in a SQLite database on your machine.",
  },
];

const commandLines = [
  "git clone https://github.com/gh0sty02/lunor.git",
  "cd lunor",
  "pnpm install",
  "pnpm start",
];

const repoRows = [
  ["lunor", "~/code/lunor", "active", "418 MB", "92 MB"],
  ["agent-lab", "~/work/agent-lab", "dirty", "1.2 GB", "780 MB"],
  ["cli-notes", "~/tools/cli-notes", "idle", "76 MB", "0 B"],
  ["ui-prototype", "~/design/ui-prototype", "stale", "2.4 GB", "1.8 GB"],
];

export function Landing() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#050505] text-[#f7f7f8]">
      <LandingNav />
      <section className="relative mx-auto grid min-h-[calc(100dvh-72px)] max-w-[1180px] items-center gap-12 px-5 py-16 md:grid-cols-[minmax(0,0.9fr)_minmax(420px,1fr)] md:px-8">
        <GridWash />
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
          className="relative z-10"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-xs text-[#a1a1aa]">
            <Sparkles size={13} />
            Local-first repo command center
          </div>
          <h1 className="mt-7 max-w-3xl text-[48px] font-semibold leading-[0.98] tracking-normal text-balance md:text-[72px]">
            Every local codebase, organized.
          </h1>
          <p className="mt-6 max-w-xl text-[16px] leading-7 text-[#a1a1aa] md:text-[17px]">
            Lunor scans the folders you choose, finds Git repositories, tracks
            their state, and helps you open, annotate, archive, and clean them
            from one precise local dashboard.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <a
              href="https://github.com/gh0sty02/lunor"
              title="View Lunor on GitHub"
              className="inline-flex items-center justify-center gap-2 rounded-md bg-[#f7f7f8] px-4 py-2.5 text-sm font-medium text-[#070707] hover:bg-white"
              style={{ color: "#070707" }}
            >
              View on GitHub
              <Code2 size={15} />
            </a>
            <a
              href="#install"
              title="Jump to install commands"
              className="inline-flex items-center justify-center gap-2 rounded-md border border-white/12 bg-white/[0.03] px-4 py-2.5 text-sm font-medium text-[#f7f7f8] hover:border-white/25 hover:bg-white/[0.06]"
            >
              Install locally
              <ArrowRight size={15} />
            </a>
          </div>
          <div className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#8b8b94]">
            <TrustItem>MIT licensed</TrustItem>
            <TrustItem>No cloud account</TrustItem>
            <TrustItem>Runs on localhost</TrustItem>
          </div>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.55, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
          className="relative z-10"
        >
          <ProductPreview />
        </motion.div>
      </section>

      <section
        id="product"
        className="border-y border-white/10 bg-white/[0.015]"
      >
        <div className="mx-auto grid max-w-[1180px] gap-8 px-5 py-20 md:grid-cols-[0.75fr_1.25fr] md:px-8">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#8b8b94]">
              Designed for local work
            </p>
            <h2 className="mt-4 text-3xl font-semibold tracking-normal md:text-4xl">
              A dashboard that understands code folders.
            </h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {features.map((feature) => (
              <FeatureBlock key={feature.title} {...feature} />
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-[1180px] gap-8 px-5 py-20 md:grid-cols-3 md:px-8">
        <Principle
          icon={<LockKeyhole size={15} />}
          label="Privacy"
          title="Your machine stays the source of truth."
          body="Lunor is built around local storage and local actions. The landing page can live on Vercel, but the product belongs next to your repos."
        />
        <Principle
          icon={<Archive size={15} />}
          label="Control"
          title="Archive changes visibility, not files."
          body="Index actions are separated from disk actions, so the consequence of every control is explicit."
        />
        <Principle
          icon={<HardDrive size={15} />}
          label="Cleanup"
          title="Delete generated weight, keep source intact."
          body="Dependency cleanup focuses on folders that can be regenerated by your package manager or toolchain."
        />
      </section>

      <section
        id="install"
        className="mx-auto grid max-w-[1180px] gap-8 px-5 pb-24 md:grid-cols-[0.9fr_1.1fr] md:px-8"
      >
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#8b8b94]">
            Open source
          </p>
          <h2 className="mt-4 text-3xl font-semibold tracking-normal md:text-4xl">
            Clone, inspect, run locally.
          </h2>
          <p className="mt-4 max-w-lg text-sm leading-6 text-[#a1a1aa]">
            Lunor is MIT licensed and built as a pnpm workspace. Use the landing
            page for discovery, then run the app on localhost where it can
            access your selected folders.
          </p>
        </div>
        <div className="overflow-hidden rounded-[10px] border border-white/10 bg-[#0b0b0c] shadow-2xl shadow-black/35">
          <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
            <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#ffbd2e]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
            <span className="ml-3 text-xs text-[#8b8b94]">terminal</span>
          </div>
          <div className="space-y-3 p-4 font-mono text-[13px] text-[#dedee3]">
            {commandLines.map((line) => (
              <p key={line}>
                <span className="mr-2 text-[#6d6d75]">$</span>
                {line}
              </p>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-white/10">
        <div className="mx-auto flex max-w-[1180px] flex-col gap-4 px-5 py-8 text-xs text-[#8b8b94] md:flex-row md:items-center md:justify-between md:px-8">
          <span>Lunor. Local-first repository management.</span>
          <div className="flex gap-4">
            <a
              href="https://github.com/gh0sty02/lunor"
              title="Open GitHub repository"
              className="hover:text-[#f7f7f8]"
            >
              GitHub
            </a>
            <a href="/" title="Open local app" className="hover:text-[#f7f7f8]">
              Local app
            </a>
          </div>
        </div>
      </footer>
    </main>
  );
}

function LandingNav() {
  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-[#050505]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-[72px] max-w-[1180px] items-center justify-between px-5 md:px-8">
        <a href="/landing" title="Lunor landing page" className="font-semibold">
          Lunor
        </a>
        <nav className="hidden items-center gap-6 text-sm text-[#a1a1aa] md:flex">
          <a
            href="#product"
            title="View product features"
            className="hover:text-white"
          >
            Product
          </a>
          <a
            href="#install"
            title="View install commands"
            className="hover:text-white"
          >
            Install
          </a>
          <a
            href="https://github.com/gh0sty02/lunor"
            title="Open GitHub repository"
            className="hover:text-white"
          >
            GitHub
          </a>
        </nav>
        <a
          href="/"
          title="Open the local Lunor app"
          className="inline-flex items-center gap-2 rounded-md border border-white/12 bg-white/[0.03] px-3 py-2 text-sm text-[#f7f7f8] hover:border-white/25 hover:bg-white/[0.06]"
        >
          Open app
          <ArrowRight size={14} />
        </a>
      </div>
    </header>
  );
}

function GridWash() {
  return (
    <div className="pointer-events-none absolute inset-0 opacity-60">
      <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.035)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.035)_1px,transparent_1px)] bg-[size:48px_48px]" />
      <div className="absolute inset-0 bg-[linear-gradient(to_bottom,#050505_0%,rgba(5,5,5,0.68)_30%,#050505_100%)]" />
    </div>
  );
}

function ProductPreview() {
  return (
    <div className="rounded-[12px] border border-white/10 bg-[#0a0a0b] p-2 shadow-2xl shadow-black/40">
      <div className="overflow-hidden rounded-[8px] border border-white/10 bg-[#111113]">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div>
            <p className="text-[11px] uppercase tracking-[0.14em] text-[#71717a]">
              Dashboard
            </p>
            <p className="text-sm font-medium">All repos</p>
          </div>
          <div className="flex gap-2">
            <span className="rounded-md border border-white/10 px-2 py-1 text-[11px] text-[#a1a1aa]">
              Scan now
            </span>
            <span className="rounded-md bg-white px-2 py-1 text-[11px] text-black">
              48 repos
            </span>
          </div>
        </div>
        <div className="grid grid-cols-[1.1fr_0.8fr_0.6fr_0.7fr_0.7fr] gap-3 border-b border-white/10 px-4 py-3 text-[10px] uppercase tracking-[0.12em] text-[#71717a]">
          <span>Repo</span>
          <span>Path</span>
          <span>State</span>
          <span>Size</span>
          <span>Deps</span>
        </div>
        <div className="divide-y divide-white/10">
          {repoRows.map((row, index) => (
            <div
              key={row[0]}
              className="grid grid-cols-[1.1fr_0.8fr_0.6fr_0.7fr_0.7fr] gap-3 px-4 py-3 text-xs"
              style={{
                background: index === 1 ? "rgba(255,255,255,0.035)" : "",
              }}
            >
              <span className="flex min-w-0 items-center gap-2 font-medium">
                <span className="h-2 w-2 rounded-full bg-[#56d364]" />
                <span className="truncate">{row[0]}</span>
              </span>
              <span className="truncate font-mono text-[#8b8b94]">
                {row[1]}
              </span>
              <span className="text-[#a1a1aa]">{row[2]}</span>
              <span className="font-mono text-[#dedee3]">{row[3]}</span>
              <span className="font-mono text-[#dedee3]">{row[4]}</span>
            </div>
          ))}
        </div>
        <div className="grid gap-3 border-t border-white/10 bg-[#0b0b0c] p-4 sm:grid-cols-3">
          <PreviewAction icon={<Code2 size={14} />} label="Code" />
          <PreviewAction icon={<Terminal size={14} />} label="Terminal" />
          <PreviewAction icon={<HardDrive size={14} />} label="Cleanup" />
        </div>
      </div>
    </div>
  );
}

function PreviewAction({ icon, label }: { icon: ReactNode; label: string }) {
  return (
    <div className="flex items-center justify-center gap-2 rounded-md border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-[#dedee3]">
      {icon}
      {label}
    </div>
  );
}

function TrustItem({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <Check size={13} />
      {children}
    </span>
  );
}

function FeatureBlock({
  icon: Icon,
  title,
  body,
}: {
  icon: ComponentType<{ size?: number; className?: string }>;
  title: string;
  body: string;
}) {
  return (
    <div className="rounded-[10px] border border-white/10 bg-[#0b0b0c] p-5">
      <Icon size={17} className="text-[#dedee3]" />
      <h3 className="mt-5 text-base font-semibold">{title}</h3>
      <p className="mt-2 text-sm leading-6 text-[#a1a1aa]">{body}</p>
    </div>
  );
}

function Principle({
  icon,
  label,
  title,
  body,
}: {
  icon: ReactNode;
  label: string;
  title: string;
  body: string;
}) {
  return (
    <div>
      <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-xs text-[#a1a1aa]">
        {icon}
        {label}
      </div>
      <h3 className="mt-5 text-xl font-semibold leading-7">{title}</h3>
      <p className="mt-3 text-sm leading-6 text-[#a1a1aa]">{body}</p>
    </div>
  );
}
