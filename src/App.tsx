import {
  Activity,
  ArrowDown,
  ArrowUp,
  Bot,
  Bug,
  CircleDot,
  Crosshair,
  DatabaseZap,
  FileText,
  Filter,
  Globe2,
  Home,
  Layers,
  LockKeyhole,
  Minus,
  Network,
  PlugZap,
  Radar,
  RotateCcw,
  SearchCode,
  Settings,
  Shield,
  ShieldAlert,
  Siren,
} from "lucide-react";
import { motion } from "framer-motion";
import Globe from "react-globe.gl";
import { useEffect, useMemo, useRef, useState } from "react";
import { Badge } from "./components/ui/badge";
import { Button } from "./components/ui/button";
import { cn } from "./lib/utils";

type Severity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
type SourceName = "The Hacker News" | "Bleeping Computer" | "Krebs on Security" | "CISA Alerts";

type Country = {
  name: string;
  aliases?: string[];
  lat: number;
  lng: number;
};

type Incident = {
  id: string;
  title: string;
  description: string;
  source: SourceName;
  link: string;
  publishedAt: Date;
  severity: Severity;
  country?: Country;
  ipId: string;
  category: string;
};

type RssItem = {
  title?: string;
  description?: string;
  content?: string;
  link?: string;
  pubDate?: string;
};

type RssResponse = {
  items?: RssItem[];
};

type ArcDatum = {
  startLat: number;
  startLng: number;
  endLat: number;
  endLng: number;
  color: string[];
};

type StatDelta = {
  change: string;
  trend: "up" | "down";
};

const RSS_SOURCES: { name: SourceName; url: string }[] = [
  { name: "The Hacker News", url: "https://feeds.feedburner.com/TheHackersNews" },
  { name: "Bleeping Computer", url: "https://www.bleepingcomputer.com/feed/" },
  { name: "Krebs on Security", url: "https://krebsonsecurity.com/feed/" },
  { name: "CISA Alerts", url: "https://www.cisa.gov/cybersecurity-advisories/all.xml" },
];

const COUNTRIES: Country[] = [
  { name: "United States", aliases: ["USA", "U.S.", "US", "America"], lat: 38, lng: -97 },
  { name: "Canada", lat: 56.13, lng: -106.35 },
  { name: "Mexico", lat: 23.63, lng: -102.55 },
  { name: "Brazil", lat: -14.24, lng: -51.93 },
  { name: "Argentina", lat: -38.42, lng: -63.62 },
  { name: "United Kingdom", aliases: ["UK", "Britain", "England"], lat: 55.38, lng: -3.44 },
  { name: "Ireland", lat: 53.41, lng: -8.24 },
  { name: "France", lat: 46.23, lng: 2.21 },
  { name: "Germany", lat: 51.17, lng: 10.45 },
  { name: "Spain", lat: 40.46, lng: -3.75 },
  { name: "Italy", lat: 41.87, lng: 12.57 },
  { name: "Netherlands", lat: 52.13, lng: 5.29 },
  { name: "Belgium", lat: 50.5, lng: 4.47 },
  { name: "Switzerland", lat: 46.82, lng: 8.23 },
  { name: "Sweden", lat: 60.13, lng: 18.64 },
  { name: "Norway", lat: 60.47, lng: 8.47 },
  { name: "Ukraine", lat: 48.38, lng: 31.17 },
  { name: "Russia", lat: 61.52, lng: 105.32 },
  { name: "Turkey", lat: 38.96, lng: 35.24 },
  { name: "Israel", lat: 31.05, lng: 34.85 },
  { name: "Saudi Arabia", lat: 23.89, lng: 45.08 },
  { name: "United Arab Emirates", aliases: ["UAE", "Dubai", "Abu Dhabi"], lat: 23.42, lng: 53.85 },
  { name: "India", lat: 20.59, lng: 78.96 },
  { name: "Pakistan", lat: 30.38, lng: 69.35 },
  { name: "China", lat: 35.86, lng: 104.2 },
  { name: "Japan", lat: 36.2, lng: 138.25 },
  { name: "South Korea", aliases: ["Korea"], lat: 35.91, lng: 127.77 },
  { name: "Singapore", lat: 1.35, lng: 103.82 },
  { name: "Indonesia", lat: -0.79, lng: 113.92 },
  { name: "Philippines", lat: 12.88, lng: 121.77 },
  { name: "Thailand", lat: 15.87, lng: 100.99 },
  { name: "Vietnam", lat: 14.06, lng: 108.28 },
  { name: "Australia", lat: -25.27, lng: 133.78 },
  { name: "New Zealand", lat: -40.9, lng: 174.89 },
  { name: "South Africa", lat: -30.56, lng: 22.94 },
  { name: "Nigeria", lat: 9.08, lng: 8.68 },
  { name: "Kenya", lat: -0.02, lng: 37.91 },
  { name: "Egypt", lat: 26.82, lng: 30.8 },
];

const severityColors: Record<Severity, string> = {
  CRITICAL: "#7c3aed",
  HIGH: "#dc2626",
  MEDIUM: "#d97706",
  LOW: "#6b7280",
};

const navItems = [
  { label: "Dashboard", icon: Home },
  { label: "Incidents", icon: Siren },
  { label: "Threat Intel", icon: Radar },
  { label: "Actors", icon: Bot },
  { label: "Malware", icon: Bug },
  { label: "Vulnerabilities", icon: SearchCode },
  { label: "Reports", icon: FileText },
  { label: "Integrations", icon: PlugZap },
  { label: "Settings", icon: Settings },
];

const stripHtml = (value: string) =>
  value
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

function getSeverity(text: string): Severity {
  const content = text.toLowerCase();
  if (["ransomware", "zero-day", "nation-state", "critical infrastructure"].some((word) => content.includes(word))) {
    return "CRITICAL";
  }
  if (["breach", "exploit", "phishing", "malware", "backdoor"].some((word) => content.includes(word))) {
    return "HIGH";
  }
  if (["vulnerability", "cve", "exposure", "misconfiguration"].some((word) => content.includes(word))) {
    return "MEDIUM";
  }
  return "LOW";
}

function detectCountry(text: string) {
  const content = ` ${text.toLowerCase()} `;
  return COUNTRIES.find((country) => {
    const names = [country.name, ...(country.aliases ?? [])];
    return names.some((name) => new RegExp(`\\b${name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(content));
  });
}

function getCategory(text: string) {
  const value = text.toLowerCase();
  if (value.includes("ransomware")) return "Ransomware";
  if (value.includes("phishing")) return "Phishing";
  if (value.includes("malware")) return "Malware";
  if (value.includes("zero-day") || value.includes("exploit")) return "Exploit";
  if (value.includes("breach") || value.includes("leak")) return "Data Breach";
  if (value.includes("cve") || value.includes("vulnerability")) return "Vulnerability";
  return "Threat Intel";
}

function makeIpId(seed: string) {
  let hash = 0;
  for (const character of seed) hash = (hash << 5) - hash + character.charCodeAt(0);
  const octets = [10, 0, 0, 0].map((base, index) => Math.abs(hash >> (index * 6)) % 223 || base);
  return `${octets[0]}.${octets[1]}.${octets[2]}.${octets[3]}`;
}

function normalizeItem(item: RssItem, source: SourceName): Incident | null {
  if (!item.title) return null;
  const title = stripHtml(item.title);
  const description = stripHtml(item.description || item.content || "Incident details are being correlated by open-source intelligence feeds.");
  const publishedAt = item.pubDate ? new Date(item.pubDate) : new Date();
  const text = `${title} ${description}`;
  return {
    id: `${source}-${title}`,
    title,
    description,
    source,
    link: item.link ?? "#",
    publishedAt: Number.isNaN(publishedAt.getTime()) ? new Date() : publishedAt,
    severity: getSeverity(text),
    country: detectCountry(text),
    ipId: makeIpId(`${source}-${title}`),
    category: getCategory(text),
  };
}

const fallbackIncidents: Incident[] = [
  {
    id: "fallback-1",
    title: "Ransomware campaign disrupts critical infrastructure providers in United States",
    description: "Emergency response teams are tracking extortion activity affecting regional operations.",
    source: "CISA Alerts",
    link: "#",
    publishedAt: new Date(),
    severity: "CRITICAL",
    country: COUNTRIES[0],
    ipId: "45.18.204.77",
    category: "Ransomware",
  },
  {
    id: "fallback-2",
    title: "Exploit activity targets enterprise VPN appliances across Germany",
    description: "Researchers report active scanning and credential harvesting tied to vulnerable gateways.",
    source: "The Hacker News",
    link: "#",
    publishedAt: new Date(Date.now() - 1000 * 60 * 44),
    severity: "HIGH",
    country: COUNTRIES.find((country) => country.name === "Germany")!,
    ipId: "88.42.16.203",
    category: "Exploit",
  },
  {
    id: "fallback-3",
    title: "New CVE exposure puts cloud workloads in Singapore at risk",
    description: "Misconfigured deployments may expose authentication tokens and internal service metadata.",
    source: "Bleeping Computer",
    link: "#",
    publishedAt: new Date(Date.now() - 1000 * 60 * 95),
    severity: "MEDIUM",
    country: COUNTRIES.find((country) => country.name === "Singapore")!,
    ipId: "130.72.5.91",
    category: "Vulnerability",
  },
];

function formatTime(date: Date) {
  const diff = Date.now() - date.getTime();
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function buildArcs(markers: Incident[]): ArcDatum[] {
  return markers.slice(0, 12).map((incident, index) => {
    const target = markers[(index + 3) % markers.length] ?? incident;
    return {
      startLat: incident.country!.lat,
      startLng: incident.country!.lng,
      endLat: target.country!.lat,
      endLng: target.country!.lng,
      color: ["rgba(6,182,212,0.08)", "rgba(59,130,246,0.82)", "rgba(124,58,237,0.18)"],
    };
  });
}

function buildStatDeltas(): StatDelta[] {
  return [
    { change: `+${(8 + Math.random() * 9).toFixed(1)}%`, trend: "up" },
    { change: `+${(5 + Math.random() * 8).toFixed(1)}%`, trend: "up" },
    { change: `-${(1 + Math.random() * 5).toFixed(1)}%`, trend: "down" },
    { change: `+${(2 + Math.random() * 6).toFixed(1)}%`, trend: "up" },
  ];
}

function useViewport() {
  const [viewport, setViewport] = useState({
    width: typeof window === "undefined" ? 1200 : window.innerWidth,
    height: typeof window === "undefined" ? 800 : window.innerHeight,
  });

  useEffect(() => {
    const handleResize = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  return viewport;
}

function App() {
  const globeRef = useRef<any>(null);
  const viewport = useViewport();
  const [statDeltas] = useState(buildStatDeltas);
  const [incidents, setIncidents] = useState<Incident[]>(fallbackIncidents);
  const [activeSource, setActiveSource] = useState<SourceName | "All">("All");
  const [viewMode, setViewMode] = useState("Globe");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadFeeds() {
      setLoading(true);
      try {
        const feeds = await Promise.all(
          RSS_SOURCES.map(async (source) => {
            const endpoint = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(source.url)}`;
            const response = await fetch(endpoint);
            if (!response.ok) throw new Error(`${source.name} feed unavailable`);
            const data = (await response.json()) as RssResponse;
            return (data.items ?? []).map((item) => normalizeItem(item, source.name)).filter(Boolean) as Incident[];
          }),
        );
        const deduped = Array.from(
          new Map(feeds.flat().map((incident) => [incident.title.toLowerCase(), incident])).values(),
        ).sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime());
        setIncidents(deduped.length ? deduped : fallbackIncidents);
      } catch {
        setIncidents(fallbackIncidents);
      } finally {
        setLoading(false);
      }
    }
    loadFeeds();
  }, []);

  useEffect(() => {
    const controls = globeRef.current?.controls();
    if (controls) {
      controls.autoRotate = true;
      controls.autoRotateSpeed = 0.45;
    }
    globeRef.current?.pointOfView({ lat: 24, lng: 18, altitude: 2.15 }, 900);
  }, []);

  const filteredIncidents = useMemo(
    () => incidents.filter((incident) => activeSource === "All" || incident.source === activeSource),
    [activeSource, incidents],
  );

  const markerIncidents = useMemo(() => filteredIncidents.filter((incident) => incident.country), [filteredIncidents]);
  const arcs = useMemo(() => buildArcs(markerIncidents), [markerIncidents]);
  const affectedRegions = new Set(markerIncidents.map((incident) => incident.country?.name)).size;
  const todayCount = incidents.filter((incident) => new Date().toDateString() === incident.publishedAt.toDateString()).length;

  const stats = [
    { label: "Incidents Today", value: Math.max(todayCount, 18), icon: ShieldAlert, ...statDeltas[0] },
    { label: "Active Threats", value: markerIncidents.length + 27, icon: Crosshair, ...statDeltas[1] },
    { label: "Blocked Events", value: "14.8K", icon: LockKeyhole, ...statDeltas[2] },
    { label: "Affected Regions", value: Math.max(affectedRegions, 8), icon: Globe2, ...statDeltas[3] },
  ];

  const globeWidth = viewport.width > 1024 ? viewport.width - 684 : viewport.width;
  const globeHeight = viewport.width > 1024 ? viewport.height - 142 : 560;

  const flyToIncident = (incident: Incident) => {
    if (!incident.country) return;
    globeRef.current?.pointOfView({ lat: incident.country.lat, lng: incident.country.lng, altitude: 1.45 }, 1200);
  };

  return (
    <main className="min-h-screen overflow-hidden bg-[#0a0a0f] text-slate-100">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_45%_40%,rgba(6,182,212,0.15),transparent_32%),linear-gradient(135deg,rgba(59,130,246,0.08),transparent_28%)]" />
      <div className="relative flex min-h-screen flex-col lg:flex-row">
        <aside className="z-20 flex border-b border-slate-800/80 bg-[#0d1117]/95 px-4 py-3 backdrop-blur lg:fixed lg:inset-y-0 lg:left-0 lg:w-64 lg:flex-col lg:border-b-0 lg:border-r lg:px-5 lg:py-6">
          <div className="flex w-full items-center justify-between lg:block">
            <div className="flex items-center gap-3">
              <div className="grid size-10 place-items-center rounded-md border border-cyan-400/40 bg-cyan-400/10 shadow-[0_0_24px_rgba(6,182,212,0.25)]">
                <Shield className="size-5 text-cyan-300" />
              </div>
              <div>
                <p className="text-lg font-black tracking-wide text-white">BreachFeed</p>
                <p className="text-[10px] uppercase tracking-[0.18em] text-cyan-300/80">Threat Grid</p>
              </div>
            </div>
          </div>
          <nav className="mt-0 hidden gap-1 lg:mt-9 lg:flex lg:flex-col">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = item.label === "Dashboard";
              return (
                <a
                  className={cn(
                    "flex h-11 items-center gap-3 rounded-md px-3 text-sm font-medium text-slate-400 transition",
                    active
                      ? "border border-cyan-400/30 bg-cyan-400/10 text-cyan-200 shadow-[inset_3px_0_0_#06b6d4]"
                      : "hover:bg-slate-900 hover:text-slate-100",
                  )}
                  href="#"
                  key={item.label}
                >
                  <Icon className="size-4" />
                  {item.label}
                </a>
              );
            })}
          </nav>
          <div className="ml-3 hidden min-w-44 rounded-md border border-emerald-400/20 bg-emerald-400/5 p-3 lg:mt-auto lg:block">
            <div className="flex items-center gap-2 text-xs uppercase tracking-[0.16em] text-slate-400">
              <span className="size-2 animate-pulse rounded-full bg-emerald-400 shadow-[0_0_14px_#22c55e]" />
              System Status
            </div>
            <p className="mt-2 font-mono text-sm font-bold text-emerald-300">SECURE</p>
          </div>
        </aside>

        <section className="flex min-h-screen flex-1 flex-col lg:ml-64 lg:mr-[420px]">
          <div className="grid gap-3 border-b border-slate-800/80 bg-[#0a0a0f]/86 p-4 backdrop-blur sm:grid-cols-2 xl:grid-cols-4">
            {stats.map((stat) => {
              const Icon = stat.icon;
              const Trend = stat.trend === "up" ? ArrowUp : ArrowDown;
              return (
                <div className="rounded-md border border-slate-800 bg-[#111318]/90 p-4" key={stat.label}>
                  <div className="flex items-center justify-between text-slate-400">
                    <span className="text-xs uppercase tracking-[0.14em]">{stat.label}</span>
                    <Icon className="size-4 text-cyan-300" />
                  </div>
                  <div className="mt-3 flex items-end justify-between">
                    <span className="font-mono text-3xl font-black text-white">{stat.value}</span>
                    <span className={cn("flex items-center gap-1 font-mono text-xs", stat.trend === "up" ? "text-rose-400" : "text-emerald-400")}>
                      <Trend className="size-3" />
                      {stat.change}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="relative min-h-[560px] flex-1 overflow-hidden">
            <div className="absolute left-5 top-5 z-10">
              <div className="rounded-md border border-slate-800 bg-[#111318]/75 px-4 py-3 backdrop-blur">
                <div className="flex items-center gap-2 text-xs uppercase tracking-[0.16em] text-cyan-300">
                  <Activity className="size-4" />
                  Global Attack Surface
                </div>
                <p className="mt-1 text-sm text-slate-400">{loading ? "Synchronizing RSS intelligence feeds" : `${markerIncidents.length} mapped incidents`}</p>
              </div>
            </div>
            <Globe
              ref={globeRef}
              width={globeWidth}
              height={globeHeight}
              backgroundColor="rgba(0,0,0,0)"
              globeImageUrl="//unpkg.com/three-globe/example/img/earth-blue-marble.jpg"
              bumpImageUrl="//unpkg.com/three-globe/example/img/earth-topology.png"
              atmosphereColor="#06b6d4"
              atmosphereAltitude={0.18}
              pointsData={markerIncidents}
              pointLat={(incident) => (incident as Incident).country!.lat}
              pointLng={(incident) => (incident as Incident).country!.lng}
              pointAltitude={0.06}
              pointRadius={(incident) => (viewMode === "Heatmap" ? ((incident as Incident).severity === "CRITICAL" ? 0.48 : 0.36) : 0.22)}
              pointColor={(incident) => {
                const age = Date.now() - (incident as Incident).publishedAt.getTime();
                return age < 3_600_000 ? "#06b6d4" : "#3b82f6";
              }}
              pointsMerge={false}
              arcsData={viewMode === "Heatmap" ? [] : viewMode === "Connections" ? arcs : arcs.slice(0, 6)}
              arcColor="color"
              arcDashLength={0.42}
              arcDashGap={0.22}
              arcDashAnimateTime={2200}
              arcStroke={0.55}
              ringsData={viewMode === "Heatmap" ? markerIncidents : []}
              ringLat={(incident) => (incident as Incident).country!.lat}
              ringLng={(incident) => (incident as Incident).country!.lng}
              ringColor={(incident: object) => {
                const severity = (incident as Incident).severity;
                return () => `${severityColors[severity]}66`;
              }}
              ringMaxRadius={3.6}
              ringPropagationSpeed={1.7}
              ringRepeatPeriod={900}
              onPointClick={(incident) => flyToIncident(incident as Incident)}
            />
            <div className="absolute bottom-5 left-1/2 z-10 flex -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-md border border-slate-800 bg-[#0d1117]/88 p-2 backdrop-blur">
              {["Globe", "Heatmap", "Connections"].map((mode) => (
                <Button active={viewMode === mode} key={mode} onClick={() => setViewMode(mode)} variant="toggle">
                  {mode === "Globe" && <Globe2 className="size-4" />}
                  {mode === "Heatmap" && <Layers className="size-4" />}
                  {mode === "Connections" && <Network className="size-4" />}
                  {mode}
                </Button>
              ))}
              <Button aria-label="Zoom in" className="w-10 px-0" onClick={() => globeRef.current?.pointOfView({ altitude: 1.35 }, 600)} variant="icon">
                <ArrowUp className="size-4" />
              </Button>
              <Button aria-label="Zoom out" className="w-10 px-0" onClick={() => globeRef.current?.pointOfView({ altitude: 2.7 }, 600)} variant="icon">
                <Minus className="size-4" />
              </Button>
              <Button aria-label="Center globe" className="w-10 px-0" onClick={() => globeRef.current?.pointOfView({ lat: 24, lng: 18, altitude: 2.15 }, 700)} variant="icon">
                <RotateCcw className="size-4" />
              </Button>
            </div>
            <div className="absolute bottom-5 right-5 z-10 hidden rounded-md border border-slate-800 bg-[#0d1117]/88 p-3 text-xs text-slate-300 backdrop-blur sm:block">
              <div className="flex items-center gap-2"><span className="size-2 rounded-full bg-cyan-300 shadow-[0_0_12px_#06b6d4]" />Live Attacks</div>
              <div className="mt-2 flex items-center gap-2"><span className="size-2 rounded-full bg-blue-500 shadow-[0_0_12px_#3b82f6]" />Recent Activity</div>
            </div>
          </div>
        </section>

        <aside className="z-20 border-t border-slate-800 bg-[#0d1117]/96 lg:fixed lg:inset-y-0 lg:right-0 lg:w-[420px] lg:border-l lg:border-t-0">
          <div className="border-b border-slate-800 p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="size-2 animate-pulse rounded-full bg-red-500 shadow-[0_0_18px_#ef4444]" />
                <h1 className="text-sm font-black uppercase tracking-[0.18em] text-white">Live Incident Feed</h1>
              </div>
              <Button className="h-9" variant="ghost">
                <Filter className="size-4" />
                Filter
              </Button>
            </div>
            <div className="mt-4 flex gap-2 overflow-x-auto pb-1">
              {(["All", ...RSS_SOURCES.map((source) => source.name)] as const).map((source) => (
                <button
                  className={cn(
                    "shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                    activeSource === source
                      ? "border-cyan-400/60 bg-cyan-400/12 text-cyan-200"
                      : "border-slate-800 bg-slate-950/50 text-slate-400 hover:text-slate-100",
                  )}
                  key={source}
                  onClick={() => setActiveSource(source)}
                >
                  {source}
                </button>
              ))}
            </div>
          </div>
          <div className="h-[calc(100vh-132px)] overflow-y-auto p-4">
            {filteredIncidents.map((incident, index) => {
              const fresh = Date.now() - incident.publishedAt.getTime() < 3_600_000;
              return (
                <motion.article
                  animate={{ opacity: 1, y: 0 }}
                  className="mb-3 cursor-pointer rounded-md border border-slate-800 bg-[#111318] p-4 transition hover:border-cyan-400/40 hover:shadow-[0_0_28px_rgba(6,182,212,0.14)]"
                  initial={{ opacity: 0, y: 12 }}
                  key={incident.id}
                  onClick={() => flyToIncident(incident)}
                  style={{ borderLeft: `4px solid ${severityColors[incident.severity]}` }}
                  transition={{ delay: Math.min(index * 0.035, 0.45) }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <Badge>{incident.source}</Badge>
                    <div className="flex shrink-0 gap-1.5">
                      {fresh && <Badge className="border-cyan-300/40 bg-cyan-400/10 text-cyan-200">New</Badge>}
                      <Badge className="text-white" style={{ backgroundColor: severityColors[incident.severity], borderColor: severityColors[incident.severity] }}>
                        {incident.severity}
                      </Badge>
                    </div>
                  </div>
                  <h2 className="mt-3 line-clamp-2 text-sm font-bold leading-5 text-slate-100">{incident.title}</h2>
                  <p className="mt-2 line-clamp-1 text-xs leading-5 text-slate-400">{incident.description}</p>
                  <div className="mt-4 grid grid-cols-[1fr_auto] items-end gap-2 text-xs text-slate-500">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 truncate">
                        <CircleDot className="size-3 text-cyan-300" />
                        <span>{incident.country?.name ?? "Unmapped"}</span>
                      </div>
                      <div className="mt-1 flex items-center gap-2 truncate font-mono">
                        <DatabaseZap className="size-3 text-blue-400" />
                        <span>{incident.ipId}</span>
                        <span className="font-sans text-slate-600">/</span>
                        <span className="font-sans">{incident.category}</span>
                      </div>
                    </div>
                    <time className="font-mono text-[11px] text-slate-400">{formatTime(incident.publishedAt)}</time>
                  </div>
                </motion.article>
              );
            })}
          </div>
        </aside>
      </div>
    </main>
  );
}

export default App;
