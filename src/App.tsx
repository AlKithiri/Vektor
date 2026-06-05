import {
  Activity,
  ArrowDown,
  ArrowUp,
  Bot,
  Bug,
  CircleDot,
  Crosshair,
  DatabaseZap,
  Eye,
  ExternalLink,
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
  ShieldAlert,
  Siren,
  TriangleAlert,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Badge } from "./components/ui/badge";
import { Button } from "./components/ui/button";
import { cn } from "./lib/utils";

const Globe = lazy(() => import("react-globe.gl"));

type Severity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
type SourceName = "The Hacker News" | "Bleeping Computer" | "Krebs on Security" | "CISA Alerts";
type NavId =
  | "dashboard"
  | "incidents"
  | "intel"
  | "actors"
  | "malware"
  | "vulnerabilities"
  | "reports"
  | "integrations";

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
  category?: string | string[];
  categories?: string[];
  tags?: string | string[];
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

type SourceStatus = {
  source: SourceName;
  state: "loading" | "online" | "error";
  count: number;
  message?: string;
};

type FeedBatch = {
  incidents: Incident[];
  statuses: SourceStatus[];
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

const navItems: { id: NavId; label: string; icon: typeof Home; description: string }[] = [
  { id: "dashboard", label: "Dashboard", icon: Home, description: "All live incidents" },
  { id: "incidents", label: "Incidents", icon: Siren, description: "High-impact alerts" },
  { id: "intel", label: "Threat Intel", icon: Radar, description: "Campaign and advisory signals" },
  { id: "actors", label: "Actors", icon: Bot, description: "Nation-state and group activity" },
  { id: "malware", label: "Malware", icon: Bug, description: "Ransomware, malware, and backdoors" },
  { id: "vulnerabilities", label: "Vulnerabilities", icon: SearchCode, description: "CVEs, exploits, and exposures" },
  { id: "reports", label: "Reports", icon: FileText, description: "Advisories and breach reports" },
  { id: "integrations", label: "Integrations", icon: PlugZap, description: "RSS source health" },
];

const severityOrder: Severity[] = ["CRITICAL", "HIGH", "MEDIUM", "LOW"];
const countedNavIds: NavId[] = ["incidents", "intel", "actors", "malware", "vulnerabilities", "reports"];

const stripHtml = (value: string) =>
  value
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/\s+/g, " ")
    .trim();

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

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

function toTitleCase(value: string) {
  return value
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(" ");
}

function getRssCategory(item: RssItem) {
  const rawValues = [item.category, item.categories, item.tags].flatMap((value) => {
    if (!value) return [];
    return Array.isArray(value) ? value : value.split(",");
  });
  const ignored = new Set(["article", "blog", "cybersecurity", "general", "news", "security", "uncategorized"]);
  const meaningful = rawValues
    .map((value) => stripHtml(String(value)).trim())
    .find((value) => value.length > 2 && value.length < 48 && !ignored.has(value.toLowerCase()));

  return meaningful ? toTitleCase(meaningful) : null;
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
    category: getRssCategory(item) ?? getCategory(text),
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

function formatPublishedTime(date: Date) {
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function buildArcs(markers: Incident[]): ArcDatum[] {
  if (markers.length < 2) return [];
  return markers.slice(0, 12).map((incident, index) => {
    const target = markers[(index + 3) % markers.length] ?? markers[(index + 1) % markers.length] ?? incident;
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

function textForIncident(incident: Incident) {
  return `${incident.title} ${incident.description} ${incident.category} ${incident.source}`.toLowerCase();
}

function sectionMatches(incident: Incident, section: NavId) {
  const text = textForIncident(incident);
  switch (section) {
    case "incidents":
      return incident.severity === "CRITICAL" || incident.severity === "HIGH" || incident.category === "Data Breach";
    case "intel":
      return incident.category === "Threat Intel" || /campaign|advisory|threat|attack|spy|espionage/.test(text);
    case "actors":
      return /nation-state|apt|actor|group|gang|china|russia|iran|north korea|lazarus|sandworm|volt typhoon/.test(text);
    case "malware":
      return /malware|ransomware|backdoor|trojan|botnet|loader|stealer/.test(text);
    case "vulnerabilities":
      return incident.category === "Vulnerability" || incident.category === "Exploit" || /cve|vulnerability|exploit|zero-day|exposure|misconfiguration/.test(text);
    case "reports":
      return incident.source === "CISA Alerts" || incident.source === "Krebs on Security" || /report|advisory|breach|leak|analysis/.test(text);
    default:
      return true;
  }
}

function markerTooltip(incident: Incident) {
  return `
    <div style="max-width: 290px; border: 1px solid rgba(6,182,212,.35); border-left: 4px solid ${severityColors[incident.severity]}; background: rgba(13,17,23,.96); color: #e2e8f0; border-radius: 8px; padding: 12px; box-shadow: 0 20px 50px rgba(0,0,0,.45), 0 0 30px rgba(6,182,212,.16); font-family: Inter, system-ui, sans-serif;">
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 8px;">
        <span style="color: #67e8f9; font-size: 11px; letter-spacing: .12em; text-transform: uppercase;">${escapeHtml(incident.country?.name ?? "Unmapped")}</span>
        <span style="border-radius: 999px; background: ${severityColors[incident.severity]}; color: white; font-size: 10px; font-weight: 800; padding: 3px 7px; letter-spacing: .08em;">${incident.severity}</span>
      </div>
      <div style="font-size: 13px; line-height: 1.35; font-weight: 800; color: white;">${escapeHtml(incident.title)}</div>
      <div style="margin-top: 8px; color: #94a3b8; font-size: 11px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;">${escapeHtml(formatTime(incident.publishedAt))}</div>
    </div>
  `;
}

async function fetchIncidentBatch(): Promise<FeedBatch> {
  const feeds = await Promise.all(
    RSS_SOURCES.map(async (source) => {
      const endpoint = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(source.url)}`;
      try {
        const response = await fetch(endpoint);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = (await response.json()) as RssResponse;
        const items = (data.items ?? []).map((item) => normalizeItem(item, source.name)).filter(Boolean) as Incident[];
        return {
          status: { source: source.name, state: "online", count: items.length } satisfies SourceStatus,
          items,
        };
      } catch (error) {
        return {
          status: {
            source: source.name,
            state: "error",
            count: 0,
            message: error instanceof Error ? error.message : "Feed unavailable",
          } satisfies SourceStatus,
          items: [],
        };
      }
    }),
  );

  return {
    statuses: feeds.map((feed) => feed.status),
    incidents: Array.from(
      new Map(feeds.flatMap((feed) => feed.items).map((incident) => [incident.title.toLowerCase(), incident])).values(),
    ).sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime()),
  };
}

function App() {
  const globeRef = useRef<any>(null);
  const feedRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Record<string, HTMLElement | null>>({});
  const incidentsRef = useRef<Incident[]>([]);
  const refreshMessageTimeoutRef = useRef<number | null>(null);
  const viewport = useViewport();
  const [statDeltas] = useState(buildStatDeltas);
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [activeSource, setActiveSource] = useState<SourceName | "All">("All");
  const [activeSection, setActiveSection] = useState<NavId>("dashboard");
  const [viewMode, setViewMode] = useState("Globe");
  const [loading, setLoading] = useState(true);
  const [usingFallback, setUsingFallback] = useState(false);
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);
  const [detailIncident, setDetailIncident] = useState<Incident | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const [refreshMessage, setRefreshMessage] = useState("");
  const [enabledSeverities, setEnabledSeverities] = useState<Severity[]>(severityOrder);
  const [sourceStatus, setSourceStatus] = useState<SourceStatus[]>(
    RSS_SOURCES.map((source) => ({ source: source.name, state: "loading", count: 0 })),
  );

  useEffect(() => {
    incidentsRef.current = incidents;
  }, [incidents]);

  useEffect(() => {
    async function loadFeeds() {
      setLoading(true);
      setUsingFallback(false);
      setSourceStatus(RSS_SOURCES.map((source) => ({ source: source.name, state: "loading", count: 0 })));

      const batch = await fetchIncidentBatch();
      setSourceStatus(batch.statuses);
      setUsingFallback(batch.incidents.length === 0);
      setIncidents(batch.incidents.length ? batch.incidents : fallbackIncidents);
      setLastUpdatedAt(new Date());
      setLoading(false);
    }

    loadFeeds();
  }, []);

  useEffect(() => {
    const intervalId = window.setInterval(async () => {
      const batch = await fetchIncidentBatch();
      setSourceStatus(batch.statuses);
      setLastUpdatedAt(new Date());

      if (batch.incidents.length === 0) return;

      setUsingFallback(false);
      const currentTitles = new Set(incidentsRef.current.map((incident) => incident.title.toLowerCase()));
      const hasNewIncidents = batch.incidents.some((incident) => !currentTitles.has(incident.title.toLowerCase()));
      if (hasNewIncidents) {
        setRefreshMessage("Updated just now");
        if (refreshMessageTimeoutRef.current) window.clearTimeout(refreshMessageTimeoutRef.current);
        refreshMessageTimeoutRef.current = window.setTimeout(() => setRefreshMessage(""), 4500);
        setIncidents(batch.incidents);
      }
    }, 300_000);

    return () => {
      window.clearInterval(intervalId);
      if (refreshMessageTimeoutRef.current) window.clearTimeout(refreshMessageTimeoutRef.current);
    };
  }, []);

  const configureGlobe = () => {
    const controls = globeRef.current?.controls();
    if (controls) {
      controls.autoRotate = true;
      controls.autoRotateSpeed = 0.45;
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
    }
    globeRef.current?.pointOfView({ lat: 24, lng: 18, altitude: 2.15 }, 900);
  };

  useEffect(() => {
    configureGlobe();
  }, []);

  const activeNav = navItems.find((item) => item.id === activeSection) ?? navItems[0];
  const sourceFiltered = useMemo(
    () => incidents.filter((incident) => activeSource === "All" || incident.source === activeSource),
    [activeSource, incidents],
  );
  const navCounts = useMemo(() => {
    const countBase = sourceFiltered.filter((incident) => enabledSeverities.includes(incident.severity));
    return Object.fromEntries(countedNavIds.map((section) => [section, countBase.filter((incident) => sectionMatches(incident, section)).length])) as Partial<
      Record<NavId, number>
    >;
  }, [enabledSeverities, sourceFiltered]);
  const sectionFiltered = useMemo(
    () => sourceFiltered.filter((incident) => sectionMatches(incident, activeSection)),
    [activeSection, sourceFiltered],
  );
  const filteredIncidents = useMemo(
    () => sectionFiltered.filter((incident) => enabledSeverities.includes(incident.severity)),
    [enabledSeverities, sectionFiltered],
  );
  const markerIncidents = useMemo(() => filteredIncidents.filter((incident) => incident.country), [filteredIncidents]);
  const arcs = useMemo(() => buildArcs(markerIncidents), [markerIncidents]);
  const affectedRegions = new Set(markerIncidents.map((incident) => incident.country?.name)).size;
  const todayCount = incidents.filter((incident) => new Date().toDateString() === incident.publishedAt.toDateString()).length;
  const failedSources = sourceStatus.filter((source) => source.state === "error");

  const stats = [
    { label: "Incidents Today", value: Math.max(todayCount, loading ? 0 : 1), icon: ShieldAlert, ...statDeltas[0] },
    { label: "Active Threats", value: loading ? "--" : filteredIncidents.length, icon: Crosshair, ...statDeltas[1] },
    { label: "Blocked Events", value: "14.8K", icon: LockKeyhole, ...statDeltas[2] },
    { label: "Affected Regions", value: loading ? "--" : affectedRegions, icon: Globe2, ...statDeltas[3] },
  ];

  const globeWidth = Math.max(320, viewport.width > 1024 ? viewport.width - 684 : viewport.width);
  const globeHeight = viewport.width > 1024 ? Math.max(560, viewport.height - 142) : 560;

  const focusIncident = (incident: Incident, shouldScroll = true) => {
    setSelectedIncidentId(incident.id);
    if (incident.country) {
      globeRef.current?.pointOfView({ lat: incident.country.lat, lng: incident.country.lng, altitude: 1.35 }, 1000);
    }
    if (shouldScroll) {
      window.setTimeout(() => {
        cardRefs.current[incident.id]?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 80);
    }
  };

  const handleMarkerClick = (incident: object) => {
    const selected = incident as Incident;
    setDetailIncident(null);
    if (!filteredIncidents.some((item) => item.id === selected.id)) {
      setActiveSection("dashboard");
      setActiveSource("All");
      setEnabledSeverities(severityOrder);
    }
    focusIncident(selected);
  };

  const resetFilters = () => {
    setActiveSection("dashboard");
    setActiveSource("All");
    setEnabledSeverities(severityOrder);
    setSelectedIncidentId(null);
    setDetailIncident(null);
  };

  const toggleSeverity = (severity: Severity) => {
    setEnabledSeverities((current) => {
      if (current.includes(severity) && current.length > 1) return current.filter((item) => item !== severity);
      if (current.includes(severity)) return current;
      return severityOrder.filter((item) => item === severity || current.includes(item));
    });
  };

  const toggleAllSeverities = () => {
    setEnabledSeverities(severityOrder);
  };

  const openIncidentDetail = (incident: Incident) => {
    focusIncident(incident, false);
    setDetailIncident(incident);
  };

  return (
    <main className="min-h-screen overflow-x-hidden bg-[#0a0a0f] text-slate-100">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_45%_40%,rgba(6,182,212,0.15),transparent_32%),linear-gradient(135deg,rgba(59,130,246,0.08),transparent_28%)]" />
      <div className="relative flex min-h-screen flex-col lg:flex-row">
        <aside className="z-30 border-b border-slate-800/80 bg-[#0d1117]/95 px-4 py-3 backdrop-blur lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-64 lg:flex-col lg:border-b-0 lg:border-r lg:px-5 lg:py-6">
          <div className="flex items-center gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-md border border-cyan-400/40 bg-cyan-400/10 p-1 shadow-[0_0_24px_rgba(6,182,212,0.25)]">
              <img
                alt="BreachFeed logo"
                className="size-full rounded-sm object-contain"
                src="/BreachLogo.png"
              />
            </div>
            <div className="min-w-0">
              <p className="truncate text-lg font-black tracking-wide text-white">BreachFeed</p>
              <p className="text-[10px] uppercase tracking-[0.18em] text-cyan-300/80">Threat Grid</p>
            </div>
          </div>

          <nav className="mt-4 flex gap-2 overflow-x-auto pb-1 lg:mt-9 lg:flex-col lg:gap-1 lg:overflow-visible lg:pb-0">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = item.id === activeSection;
              return (
                <button
                  className={cn(
                    "flex h-11 shrink-0 items-center gap-3 rounded-md border px-3 text-left text-sm font-medium transition lg:w-full",
                    active
                      ? "border-cyan-400/30 bg-cyan-400/10 text-cyan-200 shadow-[inset_3px_0_0_#06b6d4]"
                      : "border-transparent text-slate-400 hover:border-slate-800 hover:bg-slate-900 hover:text-slate-100",
                  )}
                  key={item.id}
                  onClick={() => {
                    setActiveSection(item.id);
                    setSelectedIncidentId(null);
                    setDetailIncident(null);
                  }}
                  type="button"
                >
                  <Icon className="size-4 shrink-0" />
                  <span>{item.label}</span>
                  {typeof navCounts[item.id] === "number" && (
                    <span className="ml-auto rounded-full border border-slate-800 bg-slate-950/90 px-2 py-0.5 font-mono text-[10px] font-bold text-cyan-300">
                      {navCounts[item.id]}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="mt-4 hidden rounded-md border border-emerald-400/20 bg-emerald-400/5 p-3 lg:mt-auto lg:block">
            <div className="flex items-center gap-2 text-xs uppercase tracking-[0.16em] text-slate-400">
              <span className={cn("size-2 rounded-full shadow-[0_0_14px_currentColor]", failedSources.length ? "bg-amber-400 text-amber-400" : "animate-pulse bg-emerald-400 text-emerald-400")} />
              System Status
            </div>
            <p className={cn("mt-2 font-mono text-sm font-bold", failedSources.length ? "text-amber-300" : "text-emerald-300")}>
              {failedSources.length ? "DEGRADED" : "SECURE"}
            </p>
          </div>
        </aside>

        <section className="flex min-h-screen flex-1 flex-col lg:ml-64 lg:mr-[420px]">
          <div className="grid gap-3 border-b border-slate-800/80 bg-[#0a0a0f]/86 p-4 backdrop-blur sm:grid-cols-2 xl:grid-cols-4">
            {stats.map((stat) => {
              const Icon = stat.icon;
              const Trend = stat.trend === "up" ? ArrowUp : ArrowDown;
              return (
                <div className="rounded-md border border-slate-800 bg-[#111318]/90 p-4" key={stat.label}>
                  <div className="flex items-center justify-between gap-3 text-slate-400">
                    <span className="text-xs uppercase tracking-[0.14em]">{stat.label}</span>
                    <Icon className="size-4 shrink-0 text-cyan-300" />
                  </div>
                  <div className="mt-3 flex items-end justify-between gap-3">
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
            <div className="absolute left-4 right-4 top-4 z-10 max-w-xl rounded-md border border-slate-800 bg-[#111318]/80 px-4 py-3 backdrop-blur sm:left-5 sm:right-auto">
              <div className="flex flex-wrap items-center gap-2 text-xs uppercase tracking-[0.16em] text-cyan-300">
                <Activity className="size-4" />
                {activeNav.label}
                <span className="text-slate-600">/</span>
                <span className="text-slate-400">{activeNav.description}</span>
              </div>
              <p className="mt-1 text-sm text-slate-400">
                {loading
                  ? "Synchronizing RSS intelligence feeds"
                  : `${filteredIncidents.length} visible incidents, ${markerIncidents.length} mapped to the globe`}
              </p>
              {failedSources.length > 0 && (
                <div className="mt-3 flex items-start gap-2 rounded-md border border-amber-400/20 bg-amber-400/8 px-3 py-2 text-xs text-amber-200">
                  <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
                  <span>{failedSources.length} source{failedSources.length > 1 ? "s" : ""} failed to sync. Live data continues from available feeds.</span>
                </div>
              )}
              {usingFallback && (
                <div className="mt-3 flex items-start gap-2 rounded-md border border-cyan-400/20 bg-cyan-400/8 px-3 py-2 text-xs text-cyan-100">
                  <Eye className="mt-0.5 size-3.5 shrink-0" />
                  <span>RSS feeds are unavailable, so a fallback incident set is displayed for continuity.</span>
                </div>
              )}
            </div>

            <Suspense
              fallback={
                <div
                  className="grid place-items-center bg-[#0a0a0f] text-center"
                  style={{ width: globeWidth, height: globeHeight }}
                >
                  <div className="rounded-md border border-slate-800 bg-[#111318]/80 px-5 py-4 shadow-[0_0_32px_rgba(6,182,212,0.12)]">
                    <div className="mx-auto size-8 animate-pulse rounded-full border border-cyan-400/40 bg-cyan-400/10 shadow-[0_0_24px_rgba(6,182,212,0.25)]" />
                    <p className="mt-3 text-xs uppercase tracking-[0.18em] text-cyan-300">Loading globe</p>
                  </div>
                </div>
              }
            >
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
                pointRadius={(incident) => {
                  const item = incident as Incident;
                  if (item.id === selectedIncidentId) return 0.44;
                  return viewMode === "Heatmap" ? (item.severity === "CRITICAL" ? 0.48 : 0.36) : 0.22;
                }}
                pointColor={(incident) => {
                  const item = incident as Incident;
                  if (item.id === selectedIncidentId) return "#f8fafc";
                  const age = Date.now() - item.publishedAt.getTime();
                  return age < 3_600_000 ? "#06b6d4" : "#3b82f6";
                }}
                pointLabel={(incident) => markerTooltip(incident as Incident)}
                pointsMerge={false}
                arcsData={viewMode === "Heatmap" ? [] : viewMode === "Connections" ? arcs : arcs.slice(0, 6)}
                arcColor="color"
                arcDashLength={0.42}
                arcDashGap={0.22}
                arcDashAnimateTime={2200}
                arcStroke={0.55}
                ringsData={viewMode === "Heatmap" || selectedIncidentId ? markerIncidents.filter((incident) => viewMode === "Heatmap" || incident.id === selectedIncidentId) : []}
                ringLat={(incident) => (incident as Incident).country!.lat}
                ringLng={(incident) => (incident as Incident).country!.lng}
                ringColor={(incident: object) => {
                  const item = incident as Incident;
                  return () => (item.id === selectedIncidentId ? "rgba(248,250,252,.72)" : `${severityColors[item.severity]}66`);
                }}
                ringMaxRadius={3.6}
                ringPropagationSpeed={1.7}
                ringRepeatPeriod={900}
                onGlobeReady={configureGlobe}
                onPointClick={handleMarkerClick}
              />
            </Suspense>

            {activeSection === "integrations" && (
              <div className="absolute right-4 top-4 z-10 grid w-[min(92vw,360px)] gap-2 rounded-md border border-slate-800 bg-[#0d1117]/90 p-3 backdrop-blur">
                {sourceStatus.map((source) => (
                  <div className="flex items-center justify-between rounded-md border border-slate-800 bg-slate-950/60 px-3 py-2" key={source.source}>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-100">{source.source}</p>
                      <p className="font-mono text-[11px] text-slate-500">{source.state === "online" ? `${source.count} items synced` : source.message ?? "Pending sync"}</p>
                    </div>
                    <Badge
                      className={cn(
                        source.state === "online" && "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
                        source.state === "loading" && "border-cyan-400/30 bg-cyan-400/10 text-cyan-300",
                        source.state === "error" && "border-amber-400/30 bg-amber-400/10 text-amber-300",
                      )}
                    >
                      {source.state}
                    </Badge>
                  </div>
                ))}
              </div>
            )}

            <div className="absolute bottom-5 left-1/2 z-10 flex -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-md border border-slate-800 bg-[#0d1117]/88 p-2 backdrop-blur">
              {["Globe", "Heatmap", "Connections"].map((mode) => (
                <Button active={viewMode === mode} key={mode} onClick={() => setViewMode(mode)} variant="toggle">
                  {mode === "Globe" && <Globe2 className="size-4" />}
                  {mode === "Heatmap" && <Layers className="size-4" />}
                  {mode === "Connections" && <Network className="size-4" />}
                  {mode}
                </Button>
              ))}
              <Button aria-label="Zoom in" className="w-10 px-0" onClick={() => globeRef.current?.pointOfView({ altitude: 1.35 }, 600)} title="Zoom in" variant="icon">
                <ArrowUp className="size-4" />
              </Button>
              <Button aria-label="Zoom out" className="w-10 px-0" onClick={() => globeRef.current?.pointOfView({ altitude: 2.7 }, 600)} title="Zoom out" variant="icon">
                <Minus className="size-4" />
              </Button>
              <Button aria-label="Center globe" className="w-10 px-0" onClick={() => globeRef.current?.pointOfView({ lat: 24, lng: 18, altitude: 2.15 }, 700)} title="Center globe" variant="icon">
                <RotateCcw className="size-4" />
              </Button>
            </div>
            <div className="absolute bottom-5 right-5 z-10 hidden rounded-md border border-slate-800 bg-[#0d1117]/88 p-3 text-xs text-slate-300 backdrop-blur sm:block">
              <div className="flex items-center gap-2"><span className="size-2 rounded-full bg-cyan-300 shadow-[0_0_12px_#06b6d4]" />Live Attacks</div>
              <div className="mt-2 flex items-center gap-2"><span className="size-2 rounded-full bg-blue-500 shadow-[0_0_12px_#3b82f6]" />Recent Activity</div>
            </div>
          </div>
        </section>

        <aside className="z-20 overflow-hidden border-t border-slate-800 bg-[#0d1117]/96 lg:fixed lg:inset-y-0 lg:right-0 lg:w-[420px] lg:border-l lg:border-t-0">
          <AnimatePresence mode="wait">
            {detailIncident ? (
              <motion.div
                animate={{ opacity: 1, x: 0 }}
                className="flex h-full flex-col"
                exit={{ opacity: 0, x: 80 }}
                initial={{ opacity: 0, x: 420 }}
                key="detail"
                transition={{ duration: 0.28, ease: "easeOut" }}
              >
                <div className="border-b border-slate-800 p-5">
                  <Button className="h-9" onClick={() => setDetailIncident(null)} variant="ghost">
                    <ArrowDown className="size-4 rotate-90" />
                    Back to Feed
                  </Button>
                </div>
                <div className="h-auto max-h-[70vh] overflow-y-auto p-5 lg:h-[calc(100vh-73px)] lg:max-h-none">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge>{detailIncident.source}</Badge>
                    <Badge
                      className="text-white"
                      style={{ backgroundColor: severityColors[detailIncident.severity], borderColor: severityColors[detailIncident.severity] }}
                    >
                      {detailIncident.severity}
                    </Badge>
                  </div>
                  <h1 className="mt-5 text-xl font-black leading-7 text-white">{detailIncident.title}</h1>
                  <div className="mt-5 grid gap-3 rounded-md border border-slate-800 bg-[#111318] p-4 text-xs text-slate-400">
                    <div className="flex items-start gap-3">
                      <CircleDot className="mt-0.5 size-4 shrink-0 text-cyan-300" />
                      <div>
                        <p className="font-semibold uppercase tracking-[0.12em] text-slate-500">Country and Location</p>
                        <p className="mt-1 text-slate-100">{detailIncident.country?.name ?? "Unmapped"}</p>
                        <p className="mt-1 font-mono text-slate-500">
                          {detailIncident.country ? `${detailIncident.country.lat.toFixed(2)}, ${detailIncident.country.lng.toFixed(2)}` : "No globe coordinates detected"}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3">
                      <Activity className="mt-0.5 size-4 shrink-0 text-blue-400" />
                      <div>
                        <p className="font-semibold uppercase tracking-[0.12em] text-slate-500">Published</p>
                        <p className="mt-1 text-slate-100">{formatPublishedTime(detailIncident.publishedAt)}</p>
                        <p className="mt-1 font-mono text-slate-500">{formatTime(detailIncident.publishedAt)}</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3">
                      <DatabaseZap className="mt-0.5 size-4 shrink-0 text-cyan-300" />
                      <div>
                        <p className="font-semibold uppercase tracking-[0.12em] text-slate-500">Category and Identifier</p>
                        <p className="mt-1 text-slate-100">{detailIncident.category}</p>
                        <p className="mt-1 font-mono text-slate-500">{detailIncident.ipId}</p>
                      </div>
                    </div>
                  </div>
                  <section className="mt-5 rounded-md border border-slate-800 bg-[#111318] p-4">
                    <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-cyan-300">Full Summary</h2>
                    <p className="mt-3 whitespace-pre-line text-sm leading-6 text-slate-300">{detailIncident.description}</p>
                  </section>
                  <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                    <Button
                      className="w-full"
                      disabled={!detailIncident.link || detailIncident.link === "#"}
                      onClick={() => window.open(detailIncident.link, "_blank", "noopener,noreferrer")}
                    >
                      <ExternalLink className="size-4" />
                      Read Full Article
                    </Button>
                    <Button className="w-full" onClick={() => setDetailIncident(null)} variant="ghost">
                      Back to Feed
                    </Button>
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div
                animate={{ opacity: 1, x: 0 }}
                className="flex h-full flex-col"
                exit={{ opacity: 0, x: -40 }}
                initial={{ opacity: 0, x: -24 }}
                key="feed"
                transition={{ duration: 0.2, ease: "easeOut" }}
              >
                <div className="border-b border-slate-800 p-5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className={cn("size-2 shrink-0 rounded-full shadow-[0_0_18px_currentColor]", loading ? "animate-pulse bg-cyan-400 text-cyan-400" : "animate-pulse bg-red-500 text-red-500")} />
                      <div className="min-w-0">
                        <h1 className="truncate text-sm font-black uppercase tracking-[0.18em] text-white">Live Incident Feed</h1>
                        <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-500">
                          <span>{lastUpdatedAt ? `Last updated ${formatTime(lastUpdatedAt)}` : "Awaiting first sync"}</span>
                          {refreshMessage && <span className="text-cyan-300">{refreshMessage}</span>}
                        </div>
                      </div>
                    </div>
                    <Button className="h-9 shrink-0" onClick={resetFilters} title="Reset all feed filters" variant="ghost">
                      <Filter className="size-4" />
                      Reset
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
                        onClick={() => {
                          setActiveSource(source);
                          setSelectedIncidentId(null);
                          setDetailIncident(null);
                        }}
                        type="button"
                      >
                        {source}
                      </button>
                    ))}
                  </div>
                  <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                    <button
                      className={cn(
                        "shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                        enabledSeverities.length === severityOrder.length
                          ? "border-cyan-400/60 bg-cyan-400/12 text-cyan-200"
                          : "border-slate-800 bg-slate-950/50 text-slate-400 hover:text-slate-100",
                      )}
                      onClick={() => {
                        toggleAllSeverities();
                        setDetailIncident(null);
                      }}
                      type="button"
                    >
                      All
                    </button>
                    {severityOrder.map((severity) => (
                      <button
                        className={cn(
                          "shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                          enabledSeverities.includes(severity)
                            ? "border-cyan-400/60 bg-cyan-400/12 text-cyan-200"
                            : "border-slate-800 bg-slate-950/50 text-slate-400 hover:text-slate-100",
                        )}
                        key={severity}
                        onClick={() => {
                          toggleSeverity(severity);
                          setDetailIncident(null);
                        }}
                        type="button"
                      >
                        {severity.charAt(0) + severity.slice(1).toLowerCase()}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="h-auto max-h-[70vh] overflow-y-auto p-4 lg:h-[calc(100vh-190px)] lg:max-h-none" ref={feedRef}>
                  {loading && (
                    <div className="grid gap-3">
                      {[0, 1, 2, 3].map((item) => (
                        <div className="h-36 animate-pulse rounded-md border border-slate-800 bg-[#111318]" key={item} />
                      ))}
                    </div>
                  )}

                  {!loading && filteredIncidents.length === 0 && (
                    <div className="rounded-md border border-slate-800 bg-[#111318] p-6 text-center">
                      <TriangleAlert className="mx-auto size-8 text-cyan-300" />
                      <h2 className="mt-3 text-sm font-bold text-white">No incidents match this view</h2>
                      <p className="mt-2 text-xs leading-5 text-slate-400">Try another section, source, or severity setting to widen the signal window.</p>
                      <Button className="mt-4" onClick={resetFilters}>
                        Reset filters
                      </Button>
                    </div>
                  )}

                  {!loading &&
                    filteredIncidents.map((incident, index) => {
                      const fresh = Date.now() - incident.publishedAt.getTime() < 3_600_000;
                      const selected = selectedIncidentId === incident.id;
                      return (
                        <motion.article
                          animate={{ opacity: 1, y: 0 }}
                          className={cn(
                            "mb-3 cursor-pointer rounded-md border bg-[#111318] p-4 transition hover:border-cyan-400/40 hover:shadow-[0_0_28px_rgba(6,182,212,0.14)]",
                            selected ? "border-cyan-300 shadow-[0_0_32px_rgba(6,182,212,0.24)]" : "border-slate-800",
                          )}
                          initial={{ opacity: 0, y: 12 }}
                          key={incident.id}
                          onClick={() => openIncidentDetail(incident)}
                          ref={(node) => {
                            cardRefs.current[incident.id] = node;
                          }}
                          style={{ borderLeft: `4px solid ${severityColors[incident.severity]}` }}
                          transition={{ delay: Math.min(index * 0.025, 0.35) }}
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
                          <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 text-xs text-slate-500">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 truncate">
                                <CircleDot className="size-3 shrink-0 text-cyan-300" />
                                <span className="truncate">{incident.country?.name ?? "Unmapped"}</span>
                              </div>
                              <div className="mt-1 flex items-center gap-2 truncate font-mono">
                                <DatabaseZap className="size-3 shrink-0 text-blue-400" />
                                <span>{incident.ipId}</span>
                                <span className="font-sans text-slate-600">/</span>
                                <span className="truncate font-sans">{incident.category}</span>
                              </div>
                            </div>
                            <time className="font-mono text-[11px] text-slate-400">{formatTime(incident.publishedAt)}</time>
                          </div>
                        </motion.article>
                      );
                    })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </aside>
      </div>
    </main>
  );
}

export default App;
